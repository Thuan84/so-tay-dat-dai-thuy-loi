// Vercel Serverless Function — Đếm người đang truy cập thời gian thực (/api/presence)
// - Không lưu cookie hay dữ liệu cá nhân (chỉ dùng uid + tabId ẩn danh)
// - Đếm đúng số NGƯỜI (distinct uid): mở nhiều tab trên cùng trình duyệt vẫn tính 1 người;
//   đóng tab cuối gửi sendBeacon("leave") giảm ngay lập tức; quá 75 giây không heartbeat tự hết hạn.
// - Tự động nâng cấp sang Redis/Upstash/Vercel KV nếu cấu hình biến môi trường
//   (UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN hoặc KV_REST_API_URL + KV_REST_API_TOKEN),
//   và chạy trực tiếp không cần cấu hình qua bộ nhớ phiên trên Vercel.

const TTL_MS = 75 * 1000;
const MAX_SESSIONS = 5000;
const MAX_BODY_BYTES = 1024;
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_REQ = 45;
const ID_RE = /^[a-zA-Z0-9_-]{8,48}$/;
const ALLOWED_ORIGIN_RE =
  /^https:\/\/so-tay-dat-dai-thuy(?:-loi|[a-z0-9\-]*)\.vercel\.app$|^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i;

const MEM =
  globalThis.__STPL_PRESENCE_STORE ||
  (globalThis.__STPL_PRESENCE_STORE = {
    tabs: new Map(), // tabId -> { uid, lastSeen }
    dayKey: "",
    todayUids: new Set(),
    peakOnline: 0,
    rate: new Map(), // ip -> timestamps[]
  });

function getVnDayKey(nowMs) {
  const vn = new Date(nowMs + 7 * 3600 * 1000);
  const y = vn.getUTCFullYear();
  const m = String(vn.getUTCMonth() + 1).padStart(2, "0");
  const d = String(vn.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getClientIp(req) {
  const xff = req.headers["x-forwarded-for"];
  if (typeof xff === "string" && xff.trim()) return xff.split(",")[0].trim().slice(0, 64);
  return String(req.socket?.remoteAddress || "unknown").slice(0, 64);
}

function checkRateLimit(ip, now) {
  if (MEM.rate.size > 3000) {
    for (const [k, arr] of MEM.rate.entries()) {
      const fresh = arr.filter((t) => now - t < RATE_WINDOW_MS);
      if (!fresh.length) MEM.rate.delete(k);
      else MEM.rate.set(k, fresh);
    }
  }
  const prev = (MEM.rate.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (prev.length >= RATE_MAX_REQ) {
    MEM.rate.set(ip, prev);
    return false;
  }
  prev.push(now);
  MEM.rate.set(ip, prev);
  return true;
}

function sendJson(res, status, obj) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(obj));
}

async function readBody(req) {
  if (req.body && typeof req.body === "object") {
    const rawLen = Buffer.byteLength(JSON.stringify(req.body), "utf8");
    if (rawLen > MAX_BODY_BYTES) throw Object.assign(new Error("Payload quá lớn."), { status: 413 });
    return req.body;
  }
  if (typeof req.body === "string") {
    if (Buffer.byteLength(req.body, "utf8") > MAX_BODY_BYTES) {
      throw Object.assign(new Error("Payload quá lớn."), { status: 413 });
    }
    return req.body ? JSON.parse(req.body) : {};
  }
  const chunks = [];
  let total = 0;
  for await (const ch of req) {
    total += ch.length;
    if (total > MAX_BODY_BYTES) throw Object.assign(new Error("Payload quá lớn."), { status: 413 });
    chunks.push(ch);
  }
  const str = Buffer.concat(chunks).toString("utf8").trim();
  return str ? JSON.parse(str) : {};
}

function getRedisConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "";
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "";
  if (url && token) return { url: url.replace(/\/+$/, ""), token };
  return null;
}

async function redisPipeline(cfg, commands) {
  const resp = await fetch(`${cfg.url}/pipeline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(commands),
  });
  if (!resp.ok) throw new Error(`Redis HTTP ${resp.status}`);
  return resp.json();
}

async function handleWithRedis(cfg, now, dayKey, action, uid, tabId) {
  const zTabsKey = "stpl:presence:tabs";
  const sDayKey = `stpl:presence:day:${dayKey}`;
  const peakKey = `stpl:presence:peak:${dayKey}`;
  const member = uid && tabId ? `${uid}:${tabId}` : "";
  const cutoff = now - TTL_MS;

  const cmds = [["ZREMRANGEBYSCORE", zTabsKey, "-inf", String(cutoff)]];
  if (action === "ping" && member) {
    cmds.push(["ZADD", zTabsKey, String(now), member]);
    cmds.push(["EXPIRE", zTabsKey, "300"]);
    cmds.push(["SADD", sDayKey, uid]);
    cmds.push(["EXPIRE", sDayKey, "172800"]);
  } else if (action === "leave" && member) {
    cmds.push(["ZREM", zTabsKey, member]);
  }
  cmds.push(["ZRANGE", zTabsKey, "0", "-1"]);
  cmds.push(["SCARD", sDayKey]);
  cmds.push(["GET", peakKey]);

  const out = await redisPipeline(cfg, cmds);
  const members = Array.isArray(out[out.length - 3]?.result) ? out[out.length - 3].result : [];
  const today = Number(out[out.length - 2]?.result) || 0;
  let peak = Number(out[out.length - 1]?.result) || 0;

  const distinctUids = new Set();
  for (const m of members) {
    const colon = String(m).indexOf(":");
    distinctUids.add(colon > 0 ? m.slice(0, colon) : m);
  }
  const online = distinctUids.size;
  if (online > peak) {
    peak = online;
    await redisPipeline(cfg, [
      ["SET", peakKey, String(peak)],
      ["EXPIRE", peakKey, "172800"],
    ]).catch(() => {});
  }
  return {
    ok: true,
    online,
    today: Math.max(today, online),
    peak: Math.max(peak, online),
    day: dayKey,
    storage: "redis",
    ts: now,
  };
}

function handleWithMemory(now, dayKey, action, uid, tabId) {
  if (MEM.dayKey !== dayKey) {
    MEM.dayKey = dayKey;
    MEM.todayUids.clear();
    MEM.peakOnline = 0;
  }

  // Dọn các tab hết hạn heartbeat (> 75s)
  for (const [k, v] of MEM.tabs.entries()) {
    if (!v || now - v.lastSeen > TTL_MS) MEM.tabs.delete(k);
  }

  if (action === "ping" && uid && tabId) {
    if (MEM.tabs.size < MAX_SESSIONS || MEM.tabs.has(tabId)) {
      MEM.tabs.set(tabId, { uid, lastSeen: now });
    }
    if (MEM.todayUids.size < MAX_SESSIONS * 4) {
      MEM.todayUids.add(uid);
    }
  } else if (action === "leave" && tabId) {
    MEM.tabs.delete(tabId);
  }

  const distinctUids = new Set();
  for (const v of MEM.tabs.values()) {
    if (v && v.uid) distinctUids.add(v.uid);
  }
  const online = distinctUids.size;
  if (online > MEM.peakOnline) MEM.peakOnline = online;

  return {
    ok: true,
    online,
    today: Math.max(MEM.todayUids.size, online),
    peak: Math.max(MEM.peakOnline, online),
    day: dayKey,
    storage: "memory",
    ts: now,
  };
}

module.exports = async function handler(req, res) {
  const origin = req.headers.origin || "";
  if (origin && !ALLOWED_ORIGIN_RE.test(origin)) {
    return sendJson(res, 403, { ok: false, error: "Origin không được phép." });
  }
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    return res.end();
  }
  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return sendJson(res, 405, { ok: false, error: "Method Not Allowed" });
  }

  const now = Date.now();
  const ip = getClientIp(req);
  if (!checkRateLimit(ip, now)) {
    return sendJson(res, 429, { ok: false, error: "Too Many Requests" });
  }

  let action = "stats";
  let uid = "";
  let tabId = "";

  if (req.method === "POST") {
    let body = {};
    try {
      body = await readBody(req);
    } catch (e) {
      return sendJson(res, e.status || 400, { ok: false, error: "Payload không hợp lệ." });
    }
    action = body.action === "leave" ? "leave" : "ping";
    uid = typeof body.uid === "string" && ID_RE.test(body.uid) ? body.uid : "";
    tabId = typeof body.tabId === "string" && ID_RE.test(body.tabId) ? body.tabId : "";
    if (!uid || !tabId) {
      return sendJson(res, 400, { ok: false, error: "Thiếu mã phiên hợp lệ." });
    }
  }

  const dayKey = getVnDayKey(now);
  const redisCfg = getRedisConfig();
  if (redisCfg) {
    try {
      const data = await handleWithRedis(redisCfg, now, dayKey, action, uid, tabId);
      return sendJson(res, 200, data);
    } catch {
      // Fallback sang memory nếu Redis tạm gián đoạn
    }
  }

  const data = handleWithMemory(now, dayKey, action, uid, tabId);
  return sendJson(res, 200, data);
};
