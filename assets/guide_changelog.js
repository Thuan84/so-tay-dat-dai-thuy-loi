/* ==========================================================================
   HƯỚNG DẪN SỬ DỤNG & NHẬT KÝ CẬP NHẬT TÍNH NĂNG MỚI (WHAT'S NEW / CHANGELOG)
   - Đọc dữ liệu từ window.HANDBOOK_CHANGELOG + thống kê trực tiếp từ HANDBOOK_MASTER
   - Tự phát hiện phiên bản mới so với localStorage["stpl_seen_changelog_ver_v1"]:
     hiện chấm "Mới" trên nút Hướng dẫn & thanh thông báo nhỏ có thể đóng
   - Bấm "Thử ngay →" trong từng mục cập nhật nhảy thẳng tới tính năng/văn bản
   ========================================================================== */
(function (global) {
  "use strict";

  const SEEN_VER_KEY = "stpl_seen_changelog_ver_v1";
  let activeTab = "changelog";
  let guideQuery = "";

  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function stripVn(s) {
    return String(s ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toLowerCase();
  }

  function getData() {
    return global.HANDBOOK_CHANGELOG || { latest_version: "2.5.0", updated_at: "", releases: [], guide_sections: [] };
  }

  function getSeenVersion() {
    try {
      return localStorage.getItem(SEEN_VER_KEY) || "";
    } catch {
      return "";
    }
  }

  function markVersionSeen() {
    const ver = getData().latest_version || "";
    if (!ver) return;
    try {
      localStorage.setItem(SEEN_VER_KEY, ver);
    } catch {}
    syncUnreadIndicators();
  }

  function hasUnreadUpdate() {
    const latest = getData().latest_version || "";
    if (!latest) return false;
    return getSeenVersion() !== latest;
  }

  function syncUnreadIndicators() {
    const unread = hasUnreadUpdate();
    const dot = document.getElementById("guideUnreadDot");
    const mobDot = document.getElementById("mobGuideUnreadDot");
    const banner = document.getElementById("whatsNewBanner");
    if (dot) dot.hidden = !unread;
    if (mobDot) mobDot.hidden = !unread;
    if (banner) banner.hidden = !unread;
  }

  function executeJump(el) {
    const jumpView = el.dataset.gcJumpView;
    const scrollId = el.dataset.gcScrollId;
    const docKey = el.dataset.gcDocKey;
    const openSync = el.dataset.gcOpenSync === "1";
    const openGuideTab = el.dataset.gcOpenTab;

    if (openGuideTab) {
      activeTab = openGuideTab;
      renderModalContent();
      return;
    }

    closeModal();

    if (openSync) {
      document.getElementById("openSyncBtn")?.click();
      return;
    }
    if (docKey && global.DOC_DETAIL?.open) {
      global.DOC_DETAIL.open(docKey, { tab: "summary" });
      return;
    }
    if (jumpView) {
      if (global.STPL_APP?.setView) {
        global.STPL_APP.setView(jumpView);
      } else {
        document.querySelector(`#mainNav .nav-tab[data-view="${jumpView}"]`)?.click();
      }
      if (scrollId) {
        setTimeout(() => {
          const target = document.getElementById(scrollId);
          if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 120);
      }
    }
  }

  function renderLiveDataSyncStrip() {
    const master = global.HANDBOOK_MASTER || {};
    const docs = master.docs || [];
    const artsByDoc = (global.HANDBOOK_ARTICLES && global.HANDBOOK_ARTICLES.by_doc) || {};
    const artCnt = Object.values(artsByDoc).reduce((s, a) => s + (Array.isArray(a) ? a.length : 0), 0);
    const rawForms = global.HANDBOOK_FORMS;
    const formCnt = Array.isArray(rawForms) ? rawForms.length : Array.isArray(rawForms?.items) ? rawForms.items.length : 0;
    const builtAt = master.meta?.built_at || getData().updated_at || "—";
    const recentDocs = [...docs]
      .filter((d) => d.ngay_ban_hanh)
      .sort((a, b) => String(b.ngay_ban_hanh || "").localeCompare(String(a.ngay_ban_hanh || "")))
      .slice(0, 4);

    return `
      <div class="gc-live-strip">
        <div class="gc-live-top">
          <div>
            <strong>📡 Dữ liệu pháp lý hiện hành trong Sổ tay</strong>
            <span class="gc-live-time">Đồng bộ gần nhất: <strong>${esc(builtAt)}</strong></span>
          </div>
          <div class="gc-live-pills">
            <span class="badge badge-verify">📚 ${docs.length} Văn bản</span>
            <span class="badge badge-verify">⚖️ ${artCnt} Điều luật</span>
            <span class="badge badge-verify">📄 ${formCnt} Biểu mẫu</span>
          </div>
        </div>
        ${
          recentDocs.length
            ? `<div class="gc-recent-row">
                <span style="font-size:0.8rem;color:var(--ink-muted);font-weight:700;">Văn bản mới ban hành gần đây:</span>
                ${recentDocs
                  .map(
                    (d) =>
                      `<button type="button" class="gc-recent-chip" data-gc-doc-key="${esc(d.key)}" title="${esc(d.ten_ngan || d.trich_yeu || "")}">${esc(d.so || d.key)}</button>`
                  )
                  .join("")}
              </div>`
            : ""
        }
      </div>
    `;
  }

  function renderChangelogTab() {
    const data = getData();
    const releases = data.releases || [];

    const cards = releases
      .map((rel, rIdx) => {
        const isFirst = rIdx === 0;
        const itemsHtml = (rel.highlights || [])
          .map((h) => {
            const tagCls =
              h.tag === "Mới"
                ? "badge-active"
                : h.tag === "Nâng cấp"
                ? "badge-upcoming"
                : "badge-verify";
            const hasAction = Boolean(h.jumpView || h.jumpDocKey || h.openSync || h.openGuideTab);
            const actionBtn = hasAction
              ? `<button type="button" class="gc-try-btn"
                  ${h.jumpView ? `data-gc-jump-view="${esc(h.jumpView)}"` : ""}
                  ${h.scrollId ? `data-gc-scroll-id="${esc(h.scrollId)}"` : ""}
                  ${h.jumpDocKey ? `data-gc-doc-key="${esc(h.jumpDocKey)}"` : ""}
                  ${h.openSync ? `data-gc-open-sync="1"` : ""}
                  ${h.openGuideTab ? `data-gc-open-tab="${esc(h.openGuideTab)}"` : ""}
                >${esc(h.actionLabel || "Mở dùng ngay →")}</button>`
              : "";
            return `
              <li class="gc-hl-item">
                <div class="gc-hl-head">
                  <span class="badge ${tagCls}" style="font-size:0.71rem;">${esc(h.tag || "Cập nhật")}</span>
                  <strong class="gc-hl-title">${esc(h.title)}</strong>
                  ${actionBtn}
                </div>
                <p class="gc-hl-desc">${esc(h.desc)}</p>
              </li>
            `;
          })
          .join("");

        return `
          <article class="gc-rel-card ${isFirst ? "is-latest" : ""}">
            <div class="gc-rel-head">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <span class="gc-ver-pill">v${esc(rel.version)}</span>
                <span class="badge ${isFirst ? "badge-active" : "badge-verify"}">${esc(rel.badge || "Cập nhật")}</span>
                <h3 class="gc-rel-title">${esc(rel.title)}</h3>
              </div>
              <span class="gc-rel-date">📅 ${esc(rel.date)}</span>
            </div>
            ${rel.summary ? `<p class="gc-rel-summary">${esc(rel.summary)}</p>` : ""}
            <ul class="gc-hl-list">${itemsHtml}</ul>
          </article>
        `;
      })
      .join("");

    return `
      ${renderLiveDataSyncStrip()}
      <div class="gc-timeline">${cards}</div>
    `;
  }

  function renderGuideTab() {
    const sections = getData().guide_sections || [];
    const qNorm = stripVn(guideQuery).trim();
    const filtered = qNorm
      ? sections.filter((s) => {
          const hay = stripVn(`${s.title} ${(s.steps || []).join(" ")}`);
          return qNorm.split(/\s+/).every((tok) => hay.includes(tok));
        })
      : sections;

    const cardsHtml = filtered.length
      ? filtered
          .map((sec) => {
            const hasJump = Boolean(sec.jumpView || sec.openSync);
            const jumpBtn = hasJump
              ? `<button type="button" class="btn btn-outline btn-sm"
                  ${sec.jumpView ? `data-gc-jump-view="${esc(sec.jumpView)}"` : ""}
                  ${sec.scrollId ? `data-gc-scroll-id="${esc(sec.scrollId)}"` : ""}
                  ${sec.openSync ? `data-gc-open-sync="1"` : ""}
                >${esc(sec.jumpLabel || "Mở phân hệ →")}</button>`
              : "";
            return `
              <article class="gc-guide-card">
                <div class="gc-guide-head">
                  <h3 class="gc-guide-title"><span>${esc(sec.icon || "📘")}</span> ${esc(sec.title)}</h3>
                  ${jumpBtn}
                </div>
                <ol class="gc-guide-steps">
                  ${(sec.steps || []).map((st) => `<li>${esc(st)}</li>`).join("")}
                </ol>
              </article>
            `;
          })
          .join("")
      : `<div class="bc-empty">Không tìm thấy mục hướng dẫn khớp với "${esc(guideQuery)}". Thử từ khóa khác (VD: căn cứ, biểu mẫu, docx, offline, vphc, phím tắt).</div>`;

    return `
      <div class="gc-guide-search-row">
        <input type="search" id="gcGuideSearchInput" class="filter-input" value="${esc(guideQuery)}" placeholder="Tìm nhanh trong hướng dẫn (VD: căn cứ, biểu mẫu, docx, offline, vphc, apk)...">
      </div>
      <div class="gc-guide-list">${cardsHtml}</div>
      <div class="gc-shortcuts-box">
        <strong>⌨️ Bảng phím tắt thao tác nhanh (trên máy tính):</strong>
        <div class="gc-shortcuts-grid">
          <div><kbd>Ctrl</kbd> + <kbd>K</kbd> — Mở tìm kiếm toàn cục</div>
          <div><kbd>←</kbd> / <kbd>→</kbd> — Lật trang Sách hoặc trang PDF</div>
          <div><kbd>Esc</kbd> — Đóng hộp thoại / cửa sổ đang mở</div>
        </div>
      </div>
    `;
  }

  function renderModalContent() {
    const body = document.getElementById("guideModalBody");
    const tabBtns = document.querySelectorAll("[data-gc-tab]");
    if (!body) return;

    tabBtns.forEach((b) => {
      const isAct = b.dataset.gcTab === activeTab;
      b.classList.toggle("active", isAct);
      b.setAttribute("aria-selected", String(isAct));
    });

    body.innerHTML = activeTab === "guide" ? renderGuideTab() : renderChangelogTab();

    body.querySelectorAll("[data-gc-jump-view], [data-gc-doc-key], [data-gc-open-sync], [data-gc-open-tab]").forEach((el) => {
      el.addEventListener("click", () => executeJump(el));
    });

    const sInp = document.getElementById("gcGuideSearchInput");
    if (sInp) {
      sInp.addEventListener("input", (e) => {
        guideQuery = e.target.value;
        const pos = sInp.selectionStart || guideQuery.length;
        renderModalContent();
        const nextInp = document.getElementById("gcGuideSearchInput");
        if (nextInp) {
          nextInp.focus();
          try { nextInp.setSelectionRange(pos, pos); } catch {}
        }
      });
    }
  }

  function openModal(tab) {
    const backdrop = document.getElementById("guideBackdrop");
    if (!backdrop) return;
    if (tab === "guide" || tab === "changelog") activeTab = tab;
    else activeTab = hasUnreadUpdate() ? "changelog" : "guide";

    const verEl = document.getElementById("guideHeaderVer");
    if (verEl) verEl.textContent = `Phiên bản v${getData().latest_version || "2.5.0"} · Cập nhật ${getData().updated_at || ""}`;

    // Đóng Mobile More Sheet nếu đang mở
    document.getElementById("mobileMoreBackdrop")?.classList.remove("open");

    renderModalContent();
    backdrop.classList.add("open");
    if (activeTab === "changelog") markVersionSeen();
  }

  function closeModal() {
    document.getElementById("guideBackdrop")?.classList.remove("open");
  }

  function initBanner() {
    const data = getData();
    const latestRel = (data.releases || [])[0];
    const textEl = document.getElementById("whatsNewText");
    if (textEl && latestRel) {
      textEl.innerHTML = `<strong>✨ Cập nhật mới v${esc(latestRel.version)} (${esc(latestRel.date)}):</strong> ${esc(latestRel.title)}`;
    }
    const openBtn = document.getElementById("whatsNewOpenBtn");
    const dismissBtn = document.getElementById("whatsNewDismissBtn");
    openBtn?.addEventListener("click", () => openModal("changelog"));
    dismissBtn?.addEventListener("click", () => markVersionSeen());
    syncUnreadIndicators();
  }

  function init() {
    initBanner();

    document.getElementById("openGuideBtn")?.addEventListener("click", () => openModal());
    document.getElementById("mobSheetGuideBtn")?.addEventListener("click", () => openModal());
    document.getElementById("footerGuideLink")?.addEventListener("click", () => openModal("changelog"));
    document.getElementById("closeGuideBtn")?.addEventListener("click", closeModal);
    document.getElementById("guideBackdrop")?.addEventListener("click", (e) => {
      if (e.target.id === "guideBackdrop") closeModal();
    });

    document.querySelectorAll("[data-gc-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeTab = btn.dataset.gcTab === "guide" ? "guide" : "changelog";
        renderModalContent();
        if (activeTab === "changelog") markVersionSeen();
      });
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeModal();
    });
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();
  }

  global.GUIDE_CHANGELOG = {
    open: openModal,
    close: closeModal,
    hasUnreadUpdate,
    markVersionSeen,
  };
})(typeof window !== "undefined" ? window : globalThis);
