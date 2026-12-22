/* ==========================================================================
   TRÌNH XEM & TÌM CHỮ TRONG PDF NHÚNG TRỰC TIẾP (PDF.JS VIEWER)
   - Hỗ trợ đọc PDF gốc từ datafiles.chinhphu.vn ngay trong App/Web & APK
   - Tìm kiếm toàn văn trong PDF, nhảy trang nhanh, zoom +/-/vừa ngang
   - 1 bấm sao chép trích dẫn [Số hiệu, trang X/Y]
   ========================================================================== */
(function (global) {
  "use strict";

  const PDFJS_CDN = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
  const PDFJS_SRI = "sha384-/1qUCSGwTur9vjf/z9lmu/eCUYbpOTgSjmpbMQZ1/CtX2v/WcAIKqRv+U1DUCG6e";
  const PDFJS_WORKER = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

  function isSafePdfUrl(u) {
    const s = String(u || "").trim();
    if (!s) return false;
    if (/^https:\/\//i.test(s)) return true;
    if (/^\/(?!\/)/.test(s) && !s.includes("..")) return true;
    return false;
  }

  let _loadPromise = null;
  let _pdfDoc = null;
  let _curPage = 1;
  let _scale = 1.25;
  let _fitMode = true;
  let _renderTask = null;
  let _pageTexts = new Map();
  let _searchHits = [];
  let _hitIdx = -1;
  let _activeUrl = "";
  let _activeTitle = "";

  function unaccent(s) {
    return String(s ?? "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function loadPdfJs() {
    if (global.pdfjsLib) {
      global.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
      return Promise.resolve(global.pdfjsLib);
    }
    if (_loadPromise) return _loadPromise;
    _loadPromise = new Promise((resolve, reject) => {
      const sc = document.createElement("script");
      sc.src = PDFJS_CDN;
      sc.integrity = PDFJS_SRI;
      sc.crossOrigin = "anonymous";
      sc.referrerPolicy = "no-referrer";
      sc.async = true;
      sc.onload = () => {
        if (global.pdfjsLib) {
          global.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
          resolve(global.pdfjsLib);
        } else {
          reject(new Error("Không nạp được PDF.js"));
        }
      };
      sc.onerror = () => reject(new Error("Lỗi mạng khi tải thư viện xem PDF"));
      document.head.appendChild(sc);
    });
    return _loadPromise;
  }

  async function renderPage(num) {
    if (!_pdfDoc) return;
    _curPage = Math.max(1, Math.min(num, _pdfDoc.numPages));
    const canvas = document.getElementById("pdfCanvas");
    const stage = document.getElementById("pdfCanvasStage");
    const pageInp = document.getElementById("pdfPageNum");
    const totalEl = document.getElementById("pdfPageTotal");
    if (!canvas || !stage) return;

    if (pageInp) pageInp.value = String(_curPage);
    if (totalEl) totalEl.textContent = `/ ${_pdfDoc.numPages}`;

    if (_renderTask) {
      try { _renderTask.cancel(); } catch {}
    }

    try {
      const page = await _pdfDoc.getPage(_curPage);
      const baseVp = page.getViewport({ scale: 1 });
      if (_fitMode) {
        const availW = Math.max(280, stage.clientWidth - 24);
        _scale = Math.min(2.2, Math.max(0.55, availW / baseVp.width));
      }
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const vp = page.getViewport({ scale: _scale * dpr });

      canvas.width = Math.floor(vp.width);
      canvas.height = Math.floor(vp.height);
      canvas.style.width = `${Math.floor(vp.width / dpr)}px`;
      canvas.style.height = `${Math.floor(vp.height / dpr)}px`;

      const ctx = canvas.getContext("2d");
      _renderTask = page.render({ canvasContext: ctx, viewport: vp });
      await _renderTask.promise;
      stage.scrollTop = 0;
    } catch (err) {
      if (err && err.name !== "RenderingCancelledException") {
        console.warn("PDF render err:", err);
      }
    }
  }

  async function getPageText(pageNum) {
    if (_pageTexts.has(pageNum)) return _pageTexts.get(pageNum);
    if (!_pdfDoc) return "";
    const page = await _pdfDoc.getPage(pageNum);
    const tc = await page.getTextContent();
    const text = tc.items.map((it) => it.str).join(" ").replace(/\s+/g, " ").trim();
    _pageTexts.set(pageNum, text);
    return text;
  }

  async function runPdfSearch(rawQuery) {
    const resBar = document.getElementById("pdfSearchResultBar");
    if (!resBar || !_pdfDoc) return;
    const q = unaccent(rawQuery).trim();
    if (!q || q.length < 2) {
      resBar.style.display = "none";
      resBar.innerHTML = "";
      _searchHits = [];
      _hitIdx = -1;
      return;
    }

    resBar.style.display = "flex";
    resBar.innerHTML = `<span style="color:var(--ink-muted);">⏳ Đang quét chữ trên ${_pdfDoc.numPages} trang PDF...</span>`;

    const scanUrl = _activeUrl;
    const hits = [];
    let totalTextLen = 0;
    const maxScan = Math.min(_pdfDoc.numPages, 120);
    for (let p = 1; p <= maxScan; p++) {
      if (!_pdfDoc || _activeUrl !== scanUrl) return;
      if (p % 5 === 0 || p === 1) {
        resBar.innerHTML = `<span style="color:var(--ink-muted);">⏳ Đang quét chữ trang ${p}/${maxScan}...</span>`;
      }
      const txt = await getPageText(p);
      totalTextLen += txt.length;
      const norm = unaccent(txt);
      const idx = norm.indexOf(q);
      if (idx !== -1) {
        const snippet = txt.slice(Math.max(0, idx - 40), Math.min(txt.length, idx + q.length + 75)).trim();
        hits.push({ page: p, snippet });
      }
    }
    if (!_pdfDoc || _activeUrl !== scanUrl) return;

    _searchHits = hits;
    _hitIdx = hits.length ? 0 : -1;

    if (!hits.length) {
      const scanHint = totalTextLen < 350 ? " (PDF này là bản scan ảnh ký số không có lớp text chọn chữ)" : "";
      resBar.innerHTML = `<span style="color:var(--accent-pccc);">Không tìm thấy "${esc(rawQuery)}" trong PDF${scanHint}.</span>`;
      return;
    }

    const pills = hits
      .slice(0, 12)
      .map((h, i) => `<button type="button" class="chip ${i === 0 ? "active" : ""}" style="padding:2px 8px;font-size:0.75rem;" data-pdf-hit="${i}" title="${esc(h.snippet)}">Tr.${h.page}</button>`)
      .join("");

    resBar.innerHTML = `
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;width:100%;">
        <strong style="font-size:0.8rem;color:var(--accent-water);">✓ Tìm thấy trên ${hits.length} trang:</strong>
        ${pills}
        ${hits.length > 12 ? `<span style="font-size:0.75rem;color:var(--ink-muted);">+${hits.length - 12} trang</span>` : ""}
      </div>
      <div id="pdfHitSnippet" style="font-size:0.78rem;color:var(--ink-2);width:100%;margin-top:4px;padding:4px 8px;background:var(--accent-gold-soft);border-radius:6px;">
        <strong>Trang ${hits[0].page}:</strong> …${esc(hits[0].snippet)}…
      </div>
    `;

    resBar.querySelectorAll("[data-pdf-hit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const i = Number(btn.dataset.pdfHit);
        _hitIdx = i;
        resBar.querySelectorAll("[data-pdf-hit]").forEach((b) => b.classList.toggle("active", Number(b.dataset.pdfHit) === i));
        const sn = document.getElementById("pdfHitSnippet");
        if (sn) sn.innerHTML = `<strong>Trang ${hits[i].page}:</strong> …${esc(hits[i].snippet)}…`;
        renderPage(hits[i].page);
      });
    });

    renderPage(hits[0].page);
  }

  async function open(title, pdfUrl, onToast, opts = {}) {
    const titleEl = document.getElementById("viewerTitle");
    const extEl = document.getElementById("viewerExtLink");
    const bodyEl = document.getElementById("viewerBody");
    const backdrop = document.getElementById("viewerBackdrop");
    if (!bodyEl || !backdrop || !isSafePdfUrl(pdfUrl)) return;

    const reqStartPage = Math.max(1, parseInt(opts.startPage, 10) || 1);
    const reqEndPage = Math.max(reqStartPage, parseInt(opts.endPage, 10) || reqStartPage);
    const hasTargetRange = Boolean(opts.startPage && reqStartPage >= 1);

    _activeUrl = pdfUrl;
    _activeTitle = title || "Tài liệu PDF";
    _pdfDoc = null;
    _curPage = reqStartPage;
    _fitMode = true;
    _pageTexts.clear();
    _searchHits = [];
    _hitIdx = -1;

    if (titleEl) titleEl.textContent = _activeTitle;
    if (extEl) {
      extEl.href = reqStartPage > 1 && !pdfUrl.includes("#") ? `${pdfUrl}#page=${reqStartPage}` : pdfUrl;
      extEl.textContent = "⬇️ Tải / Mở tab mới ↗";
      extEl.style.display = "inline-flex";
    }

    const rangeLabel = reqEndPage > reqStartPage ? `Trang ${reqStartPage}–${reqEndPage}` : `Trang ${reqStartPage}`;
    const rangeBarHtml = hasTargetRange
      ? `<div class="pdf-range-bar" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:7px 12px;background:var(--accent-brand-soft);border-bottom:1px solid var(--border);font-size:0.82rem;color:var(--accent-brand);">
          <span>📌 Đang mở đúng vị trí biểu mẫu: <strong>${esc(rangeLabel)}</strong></span>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="pdfJumpFormPageBtn" style="padding:3px 9px;font-size:0.76rem;">↺ Về đúng biểu mẫu (Tr. ${reqStartPage})</button>
            ${reqStartPage > 1 ? `<button type="button" class="btn btn-outline btn-sm" id="pdfJumpFirstPageBtn" style="padding:3px 9px;font-size:0.76rem;">📄 Đầu văn bản (Tr. 1)</button>` : ""}
          </div>
        </div>`
      : "";

    bodyEl.innerHTML = `
      <div class="pdf-toolbar">
        <div class="pdf-tb-group">
          <button type="button" class="btn btn-outline btn-sm" id="pdfPrevBtn" title="Trang trước">←</button>
          <input type="number" id="pdfPageNum" value="${reqStartPage}" min="1" class="field-ctrl" style="width:58px;padding:4px 6px;text-align:center;font-size:0.84rem;" aria-label="Số trang">
          <span id="pdfPageTotal" style="font-size:0.82rem;font-weight:700;color:var(--ink-muted);">/ —</span>
          <button type="button" class="btn btn-outline btn-sm" id="pdfNextBtn" title="Trang sau">→</button>
        </div>
        <div class="pdf-tb-group" style="flex:1 1 200px;">
          <input type="search" id="pdfSearchInput" class="field-ctrl" style="padding:5px 9px;font-size:0.84rem;min-width:130px;flex:1;" placeholder="🔍 Tìm chữ trong PDF (VD: Điều 15, đập lớn)...">
          <button type="button" class="btn btn-primary btn-sm" id="pdfSearchBtn">Tìm</button>
        </div>
        <div class="pdf-tb-group">
          <button type="button" class="btn btn-outline btn-sm" id="pdfZoomOut" title="Thu nhỏ">−</button>
          <button type="button" class="btn btn-outline btn-sm" id="pdfZoomFit" title="Vừa chiều ngang">Vừa</button>
          <button type="button" class="btn btn-outline btn-sm" id="pdfZoomIn" title="Phóng to">+</button>
          <button type="button" class="btn btn-outline btn-sm" id="pdfCopyCiteBtn" title="Chép trích dẫn trang đang xem">📋 Trích dẫn</button>
        </div>
      </div>
      ${rangeBarHtml}
      <div class="pdf-search-bar" id="pdfSearchResultBar" style="display:none;"></div>
      <div class="pdf-canvas-stage" id="pdfCanvasStage">
        <div id="pdfLoadingMsg" style="padding:36px 16px;text-align:center;color:var(--ink-muted);font-weight:600;">⏳ Đang tải PDF gốc từ Cổng Thông tin điện tử Chính phủ${reqStartPage > 1 ? ` (nhảy thẳng tới trang ${reqStartPage})` : ""}...</div>
        <canvas id="pdfCanvas" style="display:none;margin:0 auto;box-shadow:0 4px 20px rgba(0,0,0,0.18);background:#fff;"></canvas>
      </div>
    `;

    backdrop.classList.add("open");

    document.getElementById("pdfPrevBtn")?.addEventListener("click", () => renderPage(_curPage - 1));
    document.getElementById("pdfNextBtn")?.addEventListener("click", () => renderPage(_curPage + 1));
    document.getElementById("pdfJumpFormPageBtn")?.addEventListener("click", () => renderPage(reqStartPage));
    document.getElementById("pdfJumpFirstPageBtn")?.addEventListener("click", () => renderPage(1));
    document.getElementById("pdfPageNum")?.addEventListener("change", (e) => renderPage(parseInt(e.target.value, 10) || 1));
    document.getElementById("pdfZoomOut")?.addEventListener("click", () => { _fitMode = false; _scale = Math.max(0.5, _scale - 0.2); renderPage(_curPage); });
    document.getElementById("pdfZoomIn")?.addEventListener("click", () => { _fitMode = false; _scale = Math.min(3.0, _scale + 0.2); renderPage(_curPage); });
    document.getElementById("pdfZoomFit")?.addEventListener("click", () => { _fitMode = true; renderPage(_curPage); });
    document.getElementById("pdfSearchBtn")?.addEventListener("click", () => runPdfSearch(document.getElementById("pdfSearchInput")?.value || ""));
    document.getElementById("pdfSearchInput")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); runPdfSearch(e.target.value); }
    });
    document.getElementById("pdfCopyCiteBtn")?.addEventListener("click", () => {
      const total = _pdfDoc ? _pdfDoc.numPages : "?";
      const cite = `[${_activeTitle}, trang ${_curPage}/${total} — Nguồn chính thức: ${_activeUrl}]`;
      navigator.clipboard?.writeText(cite);
      if (onToast) onToast(`Đã sao chép trích dẫn trang ${_curPage}/${total}.`);
    });

    try {
      const pdfjsLib = await loadPdfJs();
      const task = pdfjsLib.getDocument({ url: pdfUrl, withCredentials: false });
      _pdfDoc = await task.promise;
      const loadMsg = document.getElementById("pdfLoadingMsg");
      const canvas = document.getElementById("pdfCanvas");
      if (loadMsg) loadMsg.style.display = "none";
      if (canvas) canvas.style.display = "block";
      const initPage = Math.min(reqStartPage, _pdfDoc.numPages);
      await renderPage(initPage);
    } catch (err) {
      const stage = document.getElementById("pdfCanvasStage");
      if (stage) {
        stage.innerHTML = `<div style="padding:24px;text-align:center;">
          <p style="color:var(--ink-2);margin-bottom:12px;">Không thể nhúng trực tiếp tệp PDF này (${esc(err.message || "lỗi mạng/CORS")}).</p>
          <a href="${esc(pdfUrl)}" target="_blank" rel="noopener" class="btn btn-primary">📄 Mở tệp PDF gốc ở tab mới ↗</a>
        </div>`;
      }
    }
  }

  async function mountInline(containerEl, title, pdfUrl, onToast, opts = {}) {
    if (!containerEl || !isSafePdfUrl(pdfUrl)) return;
    close();
    const reqStartPage = Math.max(1, parseInt(opts.startPage, 10) || 1);
    _activeUrl = pdfUrl;
    _activeTitle = title || "Văn bản gốc PDF";
    _pdfDoc = null;
    _curPage = reqStartPage;
    _fitMode = true;
    _pageTexts.clear();
    _searchHits = [];
    _hitIdx = -1;

    containerEl.innerHTML = `
      <div class="pdf-toolbar">
        <div class="pdf-tb-group">
          <button type="button" class="btn btn-outline btn-sm" id="pdfPrevBtn" title="Trang trước">←</button>
          <input type="number" id="pdfPageNum" value="${reqStartPage}" min="1" class="field-ctrl" style="width:58px;padding:4px 6px;text-align:center;font-size:0.84rem;" aria-label="Số trang">
          <span id="pdfPageTotal" style="font-size:0.82rem;font-weight:700;color:var(--ink-muted);">/ —</span>
          <button type="button" class="btn btn-outline btn-sm" id="pdfNextBtn" title="Trang sau">→</button>
        </div>
        <div class="pdf-tb-group" style="flex:1 1 200px;">
          <input type="search" id="pdfSearchInput" class="field-ctrl" style="padding:5px 9px;font-size:0.84rem;min-width:130px;flex:1;" placeholder="🔍 Tìm chữ trong PDF gốc...">
          <button type="button" class="btn btn-primary btn-sm" id="pdfSearchBtn">Tìm</button>
        </div>
        <div class="pdf-tb-group">
          <button type="button" class="btn btn-outline btn-sm" id="pdfZoomOut" title="Thu nhỏ">−</button>
          <button type="button" class="btn btn-outline btn-sm" id="pdfZoomFit" title="Vừa chiều ngang">Vừa</button>
          <button type="button" class="btn btn-outline btn-sm" id="pdfZoomIn" title="Phóng to">+</button>
          <button type="button" class="btn btn-outline btn-sm" id="pdfCopyCiteBtn" title="Chép trích dẫn trang đang xem">📋 Trích dẫn</button>
          <a href="${esc(pdfUrl)}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">⬇️ Tải PDF ↗</a>
        </div>
      </div>
      <div class="pdf-search-bar" id="pdfSearchResultBar" style="display:none;"></div>
      <div class="pdf-canvas-stage pdf-inline-stage" id="pdfCanvasStage">
        <div id="pdfLoadingMsg" style="padding:48px 16px;text-align:center;color:var(--ink-muted);font-weight:600;">⏳ Đang tải bản PDF ký số gốc từ Cổng Thông tin điện tử Chính phủ...</div>
        <canvas id="pdfCanvas" style="display:none;margin:0 auto;box-shadow:0 4px 20px rgba(0,0,0,0.18);background:#fff;"></canvas>
      </div>
    `;

    document.getElementById("pdfPrevBtn")?.addEventListener("click", () => renderPage(_curPage - 1));
    document.getElementById("pdfNextBtn")?.addEventListener("click", () => renderPage(_curPage + 1));
    document.getElementById("pdfPageNum")?.addEventListener("change", (e) => renderPage(parseInt(e.target.value, 10) || 1));
    document.getElementById("pdfZoomOut")?.addEventListener("click", () => { _fitMode = false; _scale = Math.max(0.5, _scale - 0.2); renderPage(_curPage); });
    document.getElementById("pdfZoomIn")?.addEventListener("click", () => { _fitMode = false; _scale = Math.min(3.0, _scale + 0.2); renderPage(_curPage); });
    document.getElementById("pdfZoomFit")?.addEventListener("click", () => { _fitMode = true; renderPage(_curPage); });
    document.getElementById("pdfSearchBtn")?.addEventListener("click", () => runPdfSearch(document.getElementById("pdfSearchInput")?.value || ""));
    document.getElementById("pdfSearchInput")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); runPdfSearch(e.target.value); }
    });
    document.getElementById("pdfCopyCiteBtn")?.addEventListener("click", () => {
      const total = _pdfDoc ? _pdfDoc.numPages : "?";
      const cite = `[${_activeTitle}, trang ${_curPage}/${total} — Nguồn chính thức: ${_activeUrl}]`;
      navigator.clipboard?.writeText(cite);
      if (onToast) onToast(`Đã sao chép trích dẫn trang ${_curPage}/${total}.`);
    });

    try {
      const pdfjsLib = await loadPdfJs();
      const task = pdfjsLib.getDocument({ url: pdfUrl, withCredentials: false });
      _pdfDoc = await task.promise;
      if (_activeUrl !== pdfUrl) return; // User switched tab/file while loading
      const loadMsg = document.getElementById("pdfLoadingMsg");
      const canvas = document.getElementById("pdfCanvas");
      if (loadMsg) loadMsg.style.display = "none";
      if (canvas) canvas.style.display = "block";
      await renderPage(Math.min(reqStartPage, _pdfDoc.numPages));
    } catch (err) {
      const stage = document.getElementById("pdfCanvasStage");
      if (stage) {
        stage.innerHTML = `<div style="padding:30px;text-align:center;">
          <p style="color:var(--ink-2);margin-bottom:12px;">Không thể hiển thị trực tiếp tệp PDF này (${esc(err.message || "lỗi mạng/CORS")}).</p>
          <a href="${esc(pdfUrl)}" target="_blank" rel="noopener" class="btn btn-primary">📄 Mở tệp PDF gốc ở tab mới ↗</a>
        </div>`;
      }
    }
  }

  function close() {
    if (_renderTask) { try { _renderTask.cancel(); } catch {} _renderTask = null; }
    if (_pdfDoc) { try { _pdfDoc.destroy(); } catch {} _pdfDoc = null; }
    _activeUrl = "";
    _pageTexts.clear();
  }

  // Hỗ trợ phím ← / → lật trang khi đang mở trình xem PDF (modal hoặc inline) & tự căn lại khi xoay màn hình
  document.addEventListener("keydown", (e) => {
    if (!_pdfDoc) return;
    if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
    const bd = document.getElementById("viewerBackdrop");
    const detailPanel = document.getElementById("view-doc-detail");
    const isModalOpen = Boolean(bd && bd.classList.contains("open"));
    const isInlineOpen = Boolean(detailPanel && detailPanel.classList.contains("active") && document.getElementById("pdfCanvas"));
    if (!isModalOpen && !isInlineOpen) return;
    if (e.key === "ArrowLeft") { e.preventDefault(); renderPage(_curPage - 1); }
    else if (e.key === "ArrowRight") { e.preventDefault(); renderPage(_curPage + 1); }
  });
  let _resizeT = null;
  window.addEventListener("resize", () => {
    if (!_pdfDoc || !_fitMode) return;
    clearTimeout(_resizeT);
    _resizeT = setTimeout(() => { if (_pdfDoc && _fitMode) renderPage(_curPage); }, 180);
  });

  global.PDF_VIEWER = { open, mountInline, close };
})(window);

