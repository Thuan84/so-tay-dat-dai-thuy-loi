/* ==========================================================================
   THEO DÕI SỐ NGƯỜI ĐANG TRUY CẬP THỜI GIAN THỰC (/api/presence)
   - Không dùng cookie hay thu thập dữ liệu cá nhân (chỉ sinh uid + tabId ẩn danh)
   - Heartbeat mỗi 25s khi tab hiển thị; đóng tab gửi sendBeacon("leave")
   - Hiển thị ở thanh trên cùng (#onlineCounterBtn + #onlinePopover) & Footer
   ========================================================================== */
(function (global) {
  "use strict";

  const UID_KEY = "stpl_presence_uid_v1";
  const TAB_KEY = "stpl_presence_tab_v1";
  const HEARTBEAT_MS = 25000;

  let timerId = null;
  let lastData = null;
  let popOpen = false;
  let inFlight = false;

  function genId(prefix) {
    try {
      const arr = new Uint8Array(12);
      crypto.getRandomValues(arr);
      const hex = Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
      return `${prefix}_${hex}`;
    } catch {
      return `${prefix}_${Math.random().toString(36).slice(2, 14)}${Date.now().toString(36)}`;
    }
  }

  function getIds() {
    let uid = "";
    let tabId = "";
    try {
      uid = localStorage.getItem(UID_KEY) || "";
      if (!/^[a-zA-Z0-9_-]{8,48}$/.test(uid)) {
        uid = genId("u");
        localStorage.setItem(UID_KEY, uid);
      }
    } catch {
      uid = genId("u");
    }
    try {
      tabId = sessionStorage.getItem(TAB_KEY) || "";
      if (!/^[a-zA-Z0-9_-]{8,48}$/.test(tabId)) {
        tabId = genId("t");
        sessionStorage.setItem(TAB_KEY, tabId);
      }
    } catch {
      tabId = genId("t");
    }
    return { uid, tabId };
  }

  const IDS = getIds();

  function fmtTime(ts) {
    try {
      return new Date(ts || Date.now()).toLocaleTimeString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
    } catch {
      return "";
    }
  }

  function renderUI(data, offline) {
    const topCnt = document.getElementById("topbarOnlineCount");
    const footCnt = document.getElementById("footerOnlineCount");
    const footToday = document.getElementById("footerTodayCount");
    const popOnline = document.getElementById("popOnlineVal");
    const popToday = document.getElementById("popTodayVal");
    const popPeak = document.getElementById("popPeakVal");
    const popTime = document.getElementById("popUpdatedVal");
    const btn = document.getElementById("onlineCounterBtn");

    if (offline) {
      if (topCnt) topCnt.textContent = "1";
      if (footCnt) footCnt.textContent = "1 (Offline)";
      if (btn) btn.classList.add("is-offline");
      return;
    }

    if (btn) btn.classList.remove("is-offline");
    const online = Math.max(1, Number(data?.online) || 1);
    const today = Math.max(online, Number(data?.today) || online);
    const peak = Math.max(online, Number(data?.peak) || online);

    if (topCnt) topCnt.textContent = String(online);
    if (footCnt) footCnt.textContent = String(online);
    if (footToday) footToday.textContent = String(today);
    if (popOnline) popOnline.textContent = `${online} người`;
    if (popToday) popToday.textContent = `${today} người`;
    if (popPeak) popPeak.textContent = `${peak} người`;
    if (popTime) popTime.textContent = fmtTime(data?.ts);
    if (btn) {
      btn.title = `Đang có ${online} người truy cập · Hôm nay: ${today} · Cao điểm: ${peak} (bấm xem chi tiết)`;
    }
  }

  async function sendPing() {
    if (inFlight) return;
    if (typeof location !== "undefined" && location.protocol === "file:") {
      renderUI({ online: 1, today: 1, peak: 1, ts: Date.now() }, false);
      return;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      renderUI(lastData, true);
      return;
    }

    inFlight = true;
    try {
      const res = await fetch("/api/presence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uid: IDS.uid, tabId: IDS.tabId, action: "ping" }),
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.ok) {
          lastData = data;
          renderUI(data, false);
        }
      } else if (!lastData) {
        renderUI({ online: 1, today: 1, peak: 1, ts: Date.now() }, false);
      }
    } catch {
      if (!lastData) renderUI({ online: 1, today: 1, peak: 1, ts: Date.now() }, navigator.onLine === false);
    } finally {
      inFlight = false;
    }
  }

  function sendLeave() {
    if (typeof location !== "undefined" && location.protocol === "file:") return;
    try {
      const payload = JSON.stringify({ uid: IDS.uid, tabId: IDS.tabId, action: "leave" });
      if (navigator.sendBeacon) {
        navigator.sendBeacon("/api/presence", new Blob([payload], { type: "application/json" }));
      }
    } catch {}
  }

  function setPopover(open) {
    const pop = document.getElementById("onlinePopover");
    const btn = document.getElementById("onlineCounterBtn");
    if (!pop || !btn) return;
    popOpen = Boolean(open);
    pop.classList.toggle("open", popOpen);
    btn.setAttribute("aria-expanded", String(popOpen));
  }

  function startLoop() {
    if (timerId) clearInterval(timerId);
    timerId = setInterval(() => {
      if (document.visibilityState === "visible") sendPing();
    }, HEARTBEAT_MS);
  }

  function init() {
    const btn = document.getElementById("onlineCounterBtn");
    const pop = document.getElementById("onlinePopover");
    const refreshBtn = document.getElementById("popRefreshOnlineBtn");

    if (btn && pop) {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        setPopover(!popOpen);
        if (popOpen) sendPing();
      });
      document.addEventListener("click", (e) => {
        if (popOpen && !pop.contains(e.target) && !btn.contains(e.target)) {
          setPopover(false);
        }
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && popOpen) setPopover(false);
      });
    }

    if (refreshBtn) {
      refreshBtn.addEventListener("click", () => sendPing());
    }

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") sendPing();
    });
    window.addEventListener("online", () => sendPing());
    window.addEventListener("offline", () => renderUI(lastData, true));
    window.addEventListener("pagehide", sendLeave);

    sendPing();
    startLoop();
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();
  }

  global.STPL_PRESENCE = {
    refresh: sendPing,
    getLast: () => lastData,
  };
})(typeof window !== "undefined" ? window : globalThis);
