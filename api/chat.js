// Vercel Serverless Function — Tầng 2 Hybrid AI RAG cho Sổ tay Pháp luật Đất đai & Thủy lợi
// - Dùng Node.js native fetch (zero external npm dependencies)
// - Truyền API key qua header x-goog-api-key (không lộ vào URL/log)
// - Rate-limit theo IP (15 lượt / 5 phút), kiểm tra Origin, giới hạn payload 32 KB
// - Ràng buộc chống ảo giác: chỉ trả lời dựa trên Top trích đoạn gốc Tầng 1 vừa truy xuất

const RATE_WINDOW_MS = 5 * 60 * 1000;
const RATE_MAX_REQ = 15;
const MAX_BODY_BYTES = 32 * 1024;
const ALLOWED_ORIGIN_RE = /^https:\/\/so-tay-dat-dai-thuy(?:-loi|[a-z0-9\-]*)\.vercel\.app$|^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i;

const rateStore = new Map();

function getClientIp(req) {
  const xff = req.headers["x-forwarded-for"];
  if (typeof xff === "string" && xff.trim()) {
    return xff.split(",")[0].trim().slice(0, 64);
  }
  return String(req.socket?.remoteAddress || "unknown").slice(0, 64);
}

function checkRateLimit(ip) {
  const now = Date.now();
  if (rateStore.size > 2000) {
    for (const [k, arr] of rateStore.entries()) {
      const fresh = arr.filter((t) => now - t < RATE_WINDOW_MS);
      if (!fresh.length) rateStore.delete(k);
      else rateStore.set(k, fresh);
    }
  }
  const prev = (rateStore.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (prev.length >= RATE_MAX_REQ) {
    rateStore.set(ip, prev);
    return { allowed: false, remaining: 0 };
  }
  prev.push(now);
  rateStore.set(ip, prev);
  return { allowed: true, remaining: RATE_MAX_REQ - prev.length };
}

function sendJson(res, status, obj) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(obj));
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === "object") {
    const rawLen = Buffer.byteLength(JSON.stringify(req.body), "utf8");
    if (rawLen > MAX_BODY_BYTES) throw Object.assign(new Error("Payload quá lớn."), { status: 413 });
    return req.body;
  }
  const chunks = [];
  let total = 0;
  for await (const ch of req) {
    total += ch.length;
    if (total > MAX_BODY_BYTES) {
      throw Object.assign(new Error("Payload quá lớn."), { status: 413 });
    }
    chunks.push(ch);
  }
  const str = Buffer.concat(chunks).toString("utf8");
  return str ? JSON.parse(str) : {};
}

function sanitizePassages(rawList) {
  if (!Array.isArray(rawList)) return [];
  return rawList.slice(0, 6).map((p, idx) => ({
    idx: idx + 1,
    so: String(p?.so || "").slice(0, 60),
    dieu: String(p?.dieu || "").slice(0, 16),
    title: String(p?.title || "").slice(0, 180),
    statusLabel: String(p?.statusLabel || "").slice(0, 60),
    ngayHieuLuc: String(p?.ngayHieuLuc || "").slice(0, 20),
    excerpt: String(p?.excerpt || "").slice(0, 950),
  }));
}

function buildSystemInstruction(refDate, isGeneral) {
  if (isGeneral) {
    return [
      "Bạn là Trợ lý thông minh của Sổ tay Pháp luật Đất đai & Thủy lợi Việt Nam (NT · Ngọc Thuận).",
      `Ngày hiện tại: ${refDate || "hiện tại"}.`,
      "Người dùng đang trò chuyện xã giao hoặc hỏi thông tin chung. Hãy trả lời tự nhiên, thân thiện, ngắn gọn bằng tiếng Việt (tối đa 120 từ) và sẵn sàng hỗ trợ khi họ cần tra cứu pháp luật Đất đai & Thủy lợi.",
    ].join("\n");
  }
  return [
    "Bạn là Trợ lý Pháp luật chuyên ngành Đất đai & Thủy lợi Việt Nam (NT · Ngọc Thuận).",
    `Mốc ngày đối chiếu hiệu lực hiện tại: ${refDate || "hiện tại"}.`,
    "QUY TẮC BẮT BUỘC:",
    "1. CHỈ trả lời dựa trên các TRÍCH ĐOẠN GỐC được cung cấp trong ngữ cảnh. TUYỆT ĐỐI không tự bịa số Điều, Khoản, mức phạt, tỷ lệ, thời hạn hoặc văn bản ngoài trích đoạn.",
    "2. Mọi khẳng định pháp lý quan trọng phải kèm trích dẫn rõ trong ngoặc vuông theo đúng nguồn, ví dụ: **[118/2026/VBHN-NĐ-BNNMT, Điều 18]** hoặc **[115/2026/NĐ-CP, Điều 15]**.",
    "3. Lưu ý rõ trạng thái hiệu lực (Đang hiệu lực / Hết hiệu lực / Sắp hiệu lực) nếu văn bản cũ đã bị thay thế hoặc sửa đổi.",
    "4. Nếu các trích đoạn chưa đủ chi tiết để trả lời trọn vẹn, hãy trả lời phần có căn cứ và nêu rõ: 'Trích đoạn hiện có chưa nêu chi tiết phần còn lại — vui lòng bấm vào thẻ văn bản bên dưới để xem toàn văn PDF gốc.'",
    "5. Trình bày ngắn gọn, trực diện bằng tiếng Việt, dùng gạch đầu dòng và in đậm (**...**) các con số, mốc ngày, thẩm quyền; tối đa 220 từ.",
  ].join("\n");
}

function buildUserPrompt(question, passages, history) {
  const ctxLines = passages.map((p) => {
    const head = `[Nguồn ${p.idx}] ${p.so}${p.dieu ? ` — Điều ${p.dieu}` : ""} | ${p.title} | Trạng thái: ${p.statusLabel}${p.ngayHieuLuc ? ` | Hiệu lực: ${p.ngayHieuLuc}` : ""}`;
    return `${head}\nNội dung: ${p.excerpt}`;
  });
  const histLines = (Array.isArray(history) ? history.slice(-4) : [])
    .filter((h) => h && typeof h.text === "string" && h.text.trim())
    .map((h) => `${h.role === "user" ? "Người dùng" : "Trợ lý"}: ${h.text.trim().slice(0, 300)}`);

  return [
    histLines.length ? `LỊCH SỬ GẦN ĐÂY:\n${histLines.join("\n")}\n` : "",
    `TRÍCH ĐOẠN GỐC TỪ KHO VĂN BẢN:\n${ctxLines.join("\n\n")}\n`,
    `CÂU HỎI HIỆN TẠI: ${question}`,
  ]
    .filter(Boolean)
    .join("\n");
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return sendJson(res, 405, { ok: false, error: "Chỉ hỗ trợ phương thức POST." });
  }

  const origin = String(req.headers.origin || "").trim();
  if (origin && !ALLOWED_ORIGIN_RE.test(origin)) {
    return sendJson(res, 403, { ok: false, error: "Origin không được phép truy cập." });
  }

  const ip = getClientIp(req);
  const rl = checkRateLimit(ip);
  if (!rl.allowed) {
    return sendJson(res, 429, {
      ok: false,
      code: "RATE_LIMITED",
      error: "Bạn hỏi quá nhanh (tối đa 15 lượt AI / 5 phút)",
    });
  }

  const userKey = String(req.headers["x-user-gemini-key"] || "").trim();
  const envKey = String(process.env.GEMINI_API_KEY || "").trim();
  const apiKey = userKey || envKey;
  if (!apiKey) {
    return sendJson(res, 401, {
      ok: false,
      code: "API_KEY_REQUIRED",
      error: "Vui lòng nhập Gemini API Key để sử dụng chế độ Hybrid AI.",
    });
  }
  if (userKey && (!/^AIza[0-9A-Za-z_\-]{20,100}$/.test(userKey))) {
    return sendJson(res, 400, {
      ok: false,
      code: "INVALID_API_KEY",
      error: "Định dạng Gemini API Key không hợp lệ (cần bắt đầu bằng AIza...).",
    });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, err.status || 400, { ok: false, error: "Dữ liệu JSON không hợp lệ." });
  }

  const question = String(body.question || "").trim().slice(0, 500);
  const refDate = String(body.refDate || "").trim().slice(0, 20);
  const passages = sanitizePassages(body.passages);
  const isGeneral = Boolean(body.isGeneral) && passages.length === 0;

  if (!question || (!passages.length && !isGeneral)) {
    return sendJson(res, 400, { ok: false, error: "Thiếu câu hỏi hoặc trích đoạn nguồn." });
  }

  const model = String(process.env.GEMINI_MODEL || "gemini-2.5-flash").replace(/[^a-zA-Z0-9._\-]/g, "");
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 14000);
    const resp = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: buildSystemInstruction(refDate, isGeneral) }] },
        contents: [{ role: "user", parts: [{ text: isGeneral ? `CÂU HỎI: ${question}` : buildUserPrompt(question, passages, body.history) }] }],
        generationConfig: {
          temperature: isGeneral ? 0.6 : 0.15,
          topP: 0.85,
          maxOutputTokens: isGeneral ? 400 : 900,
        },
      }),
      signal: ctrl.signal,
    });
    clearTimeout(timer);

    const data = await resp.json().catch(() => null);
    if (!resp.ok || !data) {
      const upstreamMsg = String(data?.error?.message || "");
      if (resp.status === 400 || resp.status === 401 || resp.status === 403 || /api key/i.test(upstreamMsg)) {
        return sendJson(res, 401, {
          ok: false,
          code: "INVALID_API_KEY",
          error: "Gemini API Key không đúng, bị vô hiệu hóa hoặc chưa bật Generative Language API.",
        });
      }
      if (resp.status === 429) {
        return sendJson(res, 429, {
          ok: false,
          code: "QUOTA_EXCEEDED",
          error: "Gemini API Key đã chạm hạn mức gọi miễn phí. Hãy thử lại sau ít phút hoặc đổi key khác.",
        });
      }
      return sendJson(res, 502, {
        ok: false,
        code: "UPSTREAM_ERROR",
        error: "Dịch vụ AI tạm quá tải, vui lòng thử lại.",
      });
    }

    const parts = data.candidates?.[0]?.content?.parts || [];
    const answer = parts.map((p) => p.text || "").join("").trim();
    if (!answer) {
      return sendJson(res, 502, { ok: false, code: "EMPTY_ANSWER", error: "AI không trả về nội dung." });
    }

    return sendJson(res, 200, {
      ok: true,
      model,
      answer,
      remainingQuota: rl.remaining,
    });
  } catch (err) {
    const isTimeout = err && err.name === "AbortError";
    return sendJson(res, isTimeout ? 504 : 502, {
      ok: false,
      code: isTimeout ? "TIMEOUT" : "NETWORK_ERROR",
      error: isTimeout ? "AI phản hồi quá thời gian" : "Không kết nối được dịch vụ AI",
    });
  }
};

