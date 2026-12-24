/* Service Worker — Sổ tay Pháp luật Đất đai & Thủy lợi
   Hỗ trợ chế độ Offline đi hiện trường đầy đủ (135 VB, 896 điều luật, 5 công cụ tính, so sánh LCS) */
const CACHE_NAME = "stpl-nt-v42";
const OFFLINE_CORE_URLS = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/assets/styles.css",
  "/assets/legal_diff.js",
  "/assets/docx_export.js",
  "/assets/pdf_viewer.js",
  "/assets/app.js",
  "/assets/doc_detail.js",
  "/assets/legal_tools.js",
  "/assets/guide_changelog.js",
  "/assets/legal_chatbot.js",
  "/assets/presence.js",
  "/data/handbook_bundle.js",
  "/data/articles_bundle.js",
  "/data/forms_bundle.js",
  "/data/feeds_bundle.js",
  "/data/changelog_bundle.js",
  "/assets/app_icon_192.png",
  "/assets/app_icon_512.png",
  "/assets/app_touch_180.png",
  "/assets/icon-192.png",
  "/assets/icon-512.png",
  "/assets/apple-touch-icon.png",
  "/assets/brand_emblem.svg",
  "/assets/logo_ngocthuan_full.svg",
  "/assets/cover_hydro_land.svg"
];

async function precacheOfflinePack() {
  const cache = await caches.open(CACHE_NAME);
  let okCount = 0;
  let totalBytes = 0;
  for (const url of OFFLINE_CORE_URLS) {
    try {
      const res = await fetch(url, { cache: "reload" });
      if (res && res.ok) {
        const clone = res.clone();
        const buf = await clone.arrayBuffer();
        totalBytes += buf.byteLength;
        await cache.put(url, res);
        okCount++;
      }
    } catch {
      // Bỏ qua lỗi mạng từng tệp khi đang offline
    }
  }
  return { okCount, totalCount: OFFLINE_CORE_URLS.length, totalBytes };
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(OFFLINE_CORE_URLS).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "CACHE_OFFLINE_PACK") {
    event.waitUntil(
      precacheOfflinePack().then((stats) => {
        if (event.source && event.source.postMessage) {
          event.source.postMessage({ type: "OFFLINE_PACK_READY", stats });
        }
      })
    );
  } else if (data.type === "GET_OFFLINE_STATUS") {
    event.waitUntil(
      caches.open(CACHE_NAME).then((c) => c.keys()).then((keys) => {
        if (event.source && event.source.postMessage) {
          event.source.postMessage({
            type: "OFFLINE_STATUS",
            cachedCount: keys.length,
            totalCore: OFFLINE_CORE_URLS.length,
            cacheName: CACHE_NAME,
          });
        }
      })
    );
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  // Network-first để luôn lấy dữ liệu văn bản mới nhất khi có mạng;
  // Khi mất sóng 4G đi hiện trường: fallback sang cache (bỏ qua ?v=... query) để chạy Offline 100%
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && res.type === "basic") {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(async () => {
        const hitExact = await caches.match(req);
        if (hitExact) return hitExact;
        const hitNoQuery = await caches.match(req, { ignoreSearch: true });
        if (hitNoQuery) return hitNoQuery;
        if (req.mode === "navigate") {
          const idx = await caches.match("/index.html", { ignoreSearch: true });
          if (idx) return idx;
        }
        return new Response("Offline", { status: 503, statusText: "Offline" });
      })
  );
});
