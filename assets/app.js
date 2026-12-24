/* ==========================================================================
   SỔ TAY PHÁP LUẬT ĐẤT ĐAI & THỦY LỢI — ENGINE GIAO DIỆN & NGHIỆP VỤ
   ========================================================================== */
(function () {
  "use strict";

  const MASTER = window.HANDBOOK_MASTER || {
    meta: { title: "Sổ tay Pháp luật Đất đai & Thủy lợi", ref_date: "2026-12-21", built_at: "", brand: {} },
    stats: {},
    pillars: [],
    groups: [],
    docs: [],
    lineage_chains: [],
    replacement_matrix: [],
    timeline: [],
    case_topics: [],
    core_facts: [],
    check_9_steps: [],
    local_checklist: [],
    radar_status: { last_checked: "", last_new_candidates: [], history: [] },
  };
  const ARTICLES = window.HANDBOOK_ARTICLES || { by_doc: {}, index: [] };
  const FORMS = window.HANDBOOK_FORMS || [];
  const FEEDS = window.HANDBOOK_FEEDS || { cong_van_extra: [], tcvn: [], du_thao: [] };

  const HOT_VBPL_KEYS = new Set([
    "luat-47-2026-qh16",
    "nd-115-2026-nd-cp",
    "118-2026-vbhn-nd-bnnmt",
    "402-2026-nd-cp",
  ]);

  const DOC_MAP = new Map((MASTER.docs || []).map((d) => [d.key, d]));
  const LEGAL_DIFF = window.LEGAL_DIFF || null;
  const DOC_LOOKUP = LEGAL_DIFF ? LEGAL_DIFF.buildDocLookup(MASTER.docs || []) : null;

  const COMPARE_PRESETS = [
    { label: "NĐ 96/2018 ↔ NĐ 115/2026 (Giá thủy lợi)", oldKey: "nd-96-2018-nd-cp", newKey: "nd-115-2026-nd-cp" },
    { label: "NĐ 114/2018 ↔ VBHN 118/2026 (An toàn đập)", oldKey: "nd-114-2018-nd-cp", newKey: "118-2026-vbhn-nd-bnnmt" },
    { label: "NĐ 114/2018 ↔ NĐ 402/2026 (Sửa đổi an toàn đập)", oldKey: "nd-114-2018-nd-cp", newKey: "402-2026-nd-cp" },
    { label: "NĐ 67/2018 ↔ NĐ 40/2026 (Chi tiết Luật Thủy lợi)", oldKey: "nd-67-2018-nd-cp", newKey: "40-2026-nd-cp" },
    { label: "VBHN 44/2026 ↔ Luật Đất đai 47/2026", oldKey: "vbhn-44-2026-vpqh", newKey: "luat-47-2026-qh16" },
    { label: "NĐ 03/2022 ↔ NĐ 183/2026 (Xử phạt Thủy lợi)", oldKey: "nd-03-2022-nd-cp", newKey: "vb-218249" },
    { label: "NĐ 123/2024 ↔ VBHN 73/2026 (Xử phạt Đất đai)", oldKey: "nd-123-2024", newKey: "vbhn-73-2026-bnnmt" },
  ];

  const STORAGE_KEYS = {
    theme: "stpl_ddtl_theme_v2",
    font: "stpl_ddtl_font",
    bookmarks: "stpl_ddtl_bookmarks",
    notes: "stpl_ddtl_notes",
    tracker: "stpl_ddtl_tracker",
  };

  const THEMES = [
    { id: "light", icon: "☀️", label: "Sáng" },
    { id: "ivory", icon: "📜", label: "Giấy ngà" },
    { id: "dark", icon: "🌙", label: "Tối" },
  ];

  function getTodayIso() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  const TODAY_ISO = getTodayIso();

  const STATE = {
    view: "overview",
    refDate: TODAY_ISO,
    themeIdx: 0,
    fontScale: 1,
    pillar: "all",
    group: "",
    type: "",
    status: "",
    search: "",
    matrixPillar: "all",
    tlPillar: "all",
    cmpOld: "nd-96-2018-nd-cp",
    cmpNew: "nd-115-2026-nd-cp",
    cmpMode: "split",
    homeFeedTab: "vbpl",
    homeFeedPillar: "all",
    homeFeedGroup: "",
    homeFeedSearch: "",
    homeFeedLimit: 12,
    artDoc: Object.keys(ARTICLES.by_doc || {})[0] || "",
    artDocFilter: "",
    artSearch: "",
    formSearch: "",
    formPillar: "",
    formDoc: "",
    bookSpreadIdx: 0,
    bookPages: [],
    liveServer: false,
    bookmarks: loadLS(STORAGE_KEYS.bookmarks, []),
    notes: loadLS(STORAGE_KEYS.notes, {}),
    tracker: loadLS(STORAGE_KEYS.tracker, [
      {
        code: "TL-2026-01",
        topic: "Cấp phép hoạt động trong phạm vi bảo vệ công trình thủy lợi",
        date: "2026-12-10",
        status: "Đang thẩm định",
        clause: "Đ40, Đ44 Luật Thủy lợi; NĐ 40/2023",
        form: "Mẫu 01 PL III NĐ 40/2023",
        owner: "Phòng Thủy lợi",
        due: "2026-12-30",
      },
      {
        code: "DD-2026-02",
        topic: "Thu hồi đất, bồi thường GPMB kênh tưới chính",
        date: "2026-12-15",
        status: "Niêm yết PA bồi thường",
        clause: "Đ79, Đ87, Đ91 Luật Đất đai; NĐ 88/2024",
        form: "Mẫu 01/BT",
        owner: "Ban GPMB",
        due: "2027-01-15",
      },
    ]),
  };

  /* ==================== HELPERS ==================== */
  function loadLS(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveLS(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {}
  }

  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function unaccent(s) {
    return String(s ?? "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  }

  const SEARCH_PHRASE_ALIASES = [
    ["nghi dinh", "nd"],
    ["thong tu", "tt"],
    ["quyet dinh", "qd"],
    ["nghi quyet", "nq"],
    ["chi thi", "ct"],
    ["cong dien", "cd"],
    ["van ban hop nhat", "vbhn"],
    ["giay chung nhan", "gcn"],
    ["so do", "gcn"],
  ];

  function normalizeSearchText(s) {
    return unaccent(s)
      .replace(/[\/\-.,:;()[\]"'`–—]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function expandLegalHaystack(s) {
    const base = normalizeSearchText(s);
    const extras = [];
    for (const [full, abbr] of SEARCH_PHRASE_ALIASES) {
      const hasFull = base.includes(full);
      const hasAbbr = new RegExp(`(^|\\s)${abbr}(\\s|$)`).test(base);
      if (hasFull && !hasAbbr) extras.push(abbr);
      if (hasAbbr && !hasFull) extras.push(full);
    }
    return extras.length ? `${base} ${extras.join(" ")}` : base;
  }

  function parseSearchQuery(raw) {
    const clean = normalizeSearchText(raw)
      .replace(/\b(nd|tt|qd|nq|ct|cd|vbhn)(\d+)\b/g, "$1 $2")
      .replace(/\bd(\d+)\b/g, "dieu $1");
    if (!clean) return { rawNorm: "", groups: [] };

    let rest = ` ${clean} `;
    const groups = [];
    for (const [full, abbr] of SEARCH_PHRASE_ALIASES) {
      const rxFull = new RegExp(`\\s${full}\\s`, "g");
      if (rxFull.test(rest)) {
        groups.push([full, abbr]);
        rest = rest.replace(rxFull, " ");
      }
    }
    const tokens = rest.trim().split(/\s+/).filter(Boolean);
    for (const tok of tokens) {
      const pair = SEARCH_PHRASE_ALIASES.find(([, abbr]) => abbr === tok);
      if (pair) groups.push([pair[0], pair[1]]);
      else groups.push([tok]);
    }
    return { rawNorm: clean, groups };
  }

  function matchScore(haystack, parsedQuery, primaryBoostText = "", codeBoostText = "") {
    if (!parsedQuery.groups.length) return 1;
    const hay = expandLegalHaystack(haystack);
    for (const alts of parsedQuery.groups) {
      if (!alts.some((a) => hay.includes(a))) return 0;
    }
    let score = 1;
    if (parsedQuery.rawNorm && hay.includes(parsedQuery.rawNorm)) score += 5;
    if (primaryBoostText) {
      const pri = expandLegalHaystack(primaryBoostText);
      let priHits = 0;
      for (const alts of parsedQuery.groups) {
        if (alts.some((a) => pri.includes(a))) priHits++;
      }
      score += priHits * 2;
      if (priHits === parsedQuery.groups.length) score += 10;
    }
    if (codeBoostText) {
      const codeNorm = normalizeSearchText(codeBoostText);
      const codeToks = codeNorm.split(" ").filter(Boolean);
      for (const alts of parsedQuery.groups) {
        if (alts.some((a) => /^\d+$/.test(a) && codeToks.includes(a))) score += 8;
      }
    }
    return score;
  }

  function docSearchFields(d) {
    return {
      code: d.so || "",
      primary: `${d.loai || ""} ${d.so || ""} ${d.ten_ngan || ""}`,
      full: `${d.loai || ""} ${d.so || ""} ${d.ten_ngan || ""} ${d.trich_yeu || ""} ${d.tom_tat || ""} ${d.ghi_chu || ""} ${d.chuyen_tiep || ""} ${d.co_quan || ""} ${d.nguoi_ky || ""} ${d.tu_khoa || ""} ${groupName(d.group)} ${d.pillar === "thuy-loi" ? "thuy loi" : "dat dai"} ${d.is_consolidated ? "van ban hop nhat vbhn" : ""} ${d.docid || ""}`,
    };
  }

  function cleanFn(s) {
    return String(s ?? "").replace(/⟦fn:\d+⟧/g, "");
  }

  function articleSearchFields(docKey, a) {
    const d = DOC_MAP.get(docKey);
    const cleanTen = cleanFn(a.ten || "");
    const cleanBody = cleanFn((a.noi_dung || []).join(" "));
    return {
      primary: `${d ? `${d.loai || ""} ${d.so || ""} ${d.ten_ngan || ""}` : docKey} dieu ${a.so} ${cleanTen}`,
      full: `${d ? `${d.loai || ""} ${d.so || ""} ${d.ten_ngan || ""} ${d.trich_yeu || ""}` : docKey} dieu ${a.so} ${cleanTen} chuong ${a.chuong || ""} ${a.chuong_ten || ""} ${cleanBody}`,
    };
  }

  function formSearchFields(f) {
    const parent = f.k ? DOC_MAP.get(f.k) : null;
    return {
      primary: `${f.loai || ""} ${f.so || ""} ${f.so_vb || ""} ${parent ? `${parent.loai || ""} ${parent.ten_ngan || ""}` : ""} ${f.ten || ""}`,
      full: `${f.loai || ""} ${f.so || ""} ${f.so_vb || ""} ${parent ? `${parent.loai || ""} ${parent.so || ""} ${parent.ten_ngan || ""}` : ""} ${f.ten || ""} ${f.phu_luc || ""} ${f.phu_luc_ten || ""} ${f.trich || ""} ${f.pillar === "thuy-loi" ? "thuy loi" : "dat dai"}`,
    };
  }

  function fmtDate(iso) {
    if (!iso) return "—";
    const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso);
  }

  function nextDay(iso) {
    const parts = String(iso).split("-").map(Number);
    if (parts.length !== 3) return iso;
    return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + 1)).toISOString().slice(0, 10);
  }

  function fmtMoney(n) {
    return Math.round(n || 0).toLocaleString("vi-VN") + " đ";
  }

  function daysDiff(fromIso, toIso) {
    const a = new Date(fromIso + "T00:00:00");
    const b = new Date(toIso + "T00:00:00");
    return Math.round((b - a) / 86400000);
  }

  function toast(msg) {
    const wrap = document.getElementById("toastWrap");
    if (!wrap) return;
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  }

  function docCode(d) {
    if (!d) return "";
    const s = String(d.so || "").trim();
    if (s) return s;
    if (d.docid) return `${d.loai || "Văn bản"} · Cổng CP #${d.docid}`;
    return d.key || "Văn bản";
  }

  function docHeading(d) {
    if (!d) return "";
    const s = String(d.so || "").trim();
    const title = String(d.ten_ngan || d.trich_yeu || "").trim();
    return s ? `${s} — ${title}` : title || docCode(d);
  }

  function tvplUrl(d) {
    if (!d) return "https://thuvienphapluat.vn/";
    if (d.tvpl_url && String(d.tvpl_url).trim()) return String(d.tvpl_url).trim();
    const q = String(d.so || d.ten_ngan || d.trich_yeu || "").trim().slice(0, 120);
    return `https://thuvienphapluat.vn/page/tim-van-ban.aspx?keyword=${encodeURIComponent(q)}`;
  }

  function getDocArticleCount(docKey) {
    return ((ARTICLES.by_doc || {})[docKey] || []).length;
  }

  function computeStatus(doc, ref = STATE.refDate) {
    if (doc.is_consolidated) {
      return { code: "vbhn", label: "Văn bản hợp nhất", cls: "badge-vbhn" };
    }
    const start = doc.ngay_hieu_luc || doc.ngay_ban_hanh || "";
    const end = doc.het_hieu_luc || "";
    if (end && ref > end) {
      return { code: "expired", label: `Hết hiệu lực (từ ${fmtDate(nextDay(end))})`, cls: "badge-expired" };
    }
    if (start && ref < start) {
      return { code: "upcoming", label: `Sắp hiệu lực (${fmtDate(start)})`, cls: "badge-upcoming" };
    }
    if (end && ref <= end) {
      return { code: "active", label: `Đang áp dụng (đến ${fmtDate(end)})`, cls: "badge-active" };
    }
    return { code: "active", label: "Đang hiệu lực", cls: "badge-active" };
  }

  function pillarBadge(pillarId) {
    if (pillarId === "thuy-loi") {
      return `<span class="badge" style="background:var(--accent-water-soft);color:var(--accent-water);">💧 Thủy lợi</span>`;
    }
    return `<span class="badge badge-pillar-dd">🗺️ Đất đai</span>`;
  }

  function groupName(gid) {
    const g = (MASTER.groups || []).find((x) => x.id === gid);
    return g ? g.name : "";
  }

  function cleanSourceLabel(s) {
    return String(s || "")
      .replace(/\s*\(\s*docid\s*=\s*\d+\s*\)/gi, "")
      .replace(/\s*[·•\-–]?\s*docid\s*=\s*\d+/gi, "")
      .replace(/\(\s*[·•]\s*/g, "(")
      .replace(/\s*[·•]\s*\)/g, ")")
      .replace(/\s{2,}/g, " ")
      .trim();
  }

  function verifyBadge(doc) {
    const src = cleanSourceLabel(doc.nguon_xac_minh);
    if (doc.xac_minh === "chinh_thuc_pdf_goc") {
      return `<span class="badge badge-verify" title="${esc(src || "PDF gốc Cổng CP")}">✓ PDF gốc Cổng CP</span>`;
    }
    if (doc.xac_minh === "chinh_thuc_cp") {
      return `<span class="badge badge-verify" title="${esc(src || "vanban.chinhphu.vn")}">✓ Cổng CP</span>`;
    }
    return `<span class="badge badge-verify" title="${esc(src || "Đối chiếu đa nguồn")}">◎ Đối chiếu</span>`;
  }

  function setView(viewName) {
    STATE.view = viewName;
    hideLegalPopover();
    if (viewName !== "doc-detail") {
      if (window.PDF_VIEWER && typeof window.PDF_VIEWER.close === "function") {
        window.PDF_VIEWER.close();
      }
      if (typeof location !== "undefined" && location.hash && location.hash.startsWith("#doc=")) {
        try { history.replaceState(null, "", location.pathname + location.search); } catch {}
      }
    }
    document.querySelectorAll(".view-panel").forEach((p) => {
      p.classList.toggle("active", p.id === `view-${viewName}`);
    });
    document.querySelectorAll("#mainNav .nav-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.view === viewName);
    });
    const moreViews = new Set(["lineage", "book", "articles", "forms", "radar"]);
    document.querySelectorAll("#mobileBottomNav .mob-nav-btn").forEach((b) => {
      if (b.dataset.mobView) b.classList.toggle("active", b.dataset.mobView === viewName);
      else if (b.id === "mobMoreBtn") b.classList.toggle("active", moreViews.has(viewName));
    });
    if (viewName === "library") renderLibrary();
    if (viewName === "lineage") renderLineage();
    if (viewName === "compare") renderCompareView();
    if (viewName === "advisor") renderAdvisorView();
    if (viewName === "book") renderBookSpread();
    if (viewName === "articles") renderArticlesView();
    if (viewName === "forms") renderForms();
    if (viewName === "radar") renderRadarView();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function applyTheme() {
    const t = THEMES[STATE.themeIdx] || THEMES[0];
    document.documentElement.setAttribute("data-theme", t.id);
    const icon = document.getElementById("themeIcon");
    const lbl = document.getElementById("themeLabel");
    if (icon) icon.textContent = t.icon;
    if (lbl) lbl.textContent = t.label;
    saveLS(STORAGE_KEYS.theme, STATE.themeIdx);
  }

  function applyFontScale() {
    document.documentElement.style.setProperty("--font-scale", String(STATE.fontScale));
    saveLS(STORAGE_KEYS.font, STATE.fontScale);
  }

  /* ==================== 1. TỔNG QUAN ==================== */
  function renderOverview() {
    const docs = MASTER.docs || [];
    const total = docs.length;
    const ddCnt = docs.filter((d) => d.pillar === "dat-dai").length;
    const tlCnt = docs.filter((d) => d.pillar === "thuy-loi").length;
    const activeCnt = docs.filter((d) => computeStatus(d).code === "active").length;
    const upcomingCnt = docs.filter((d) => computeStatus(d).code === "upcoming").length;
    const expiredCnt = docs.filter((d) => computeStatus(d).code === "expired").length;
    const vbhnCnt = docs.filter((d) => d.is_consolidated).length;
    const newAddedCnt = docs.filter((d) => d.is_new_added_to_site).length;
    const verifiedCpCnt = docs.filter((d) => d.xac_minh === "chinh_thuc_cp" || d.xac_minh === "chinh_thuc_pdf_goc").length;
    const multiSrcCnt = Math.max(0, total - verifiedCpCnt);
    const artCnt = Object.values(ARTICLES.by_doc || {}).reduce((acc, arr) => acc + arr.length, 0);
    const formCnt = FORMS.length;

    const setTxt = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(val);
    };
    setTxt("cntDocs", total);
    setTxt("cntArts", artCnt);
    setTxt("cntForms", formCnt);
    setTxt("heroRefDateLabel", fmtDate(STATE.refDate));
    setTxt("heroBtnDocs", `📚 Tra cứu ${total} Văn bản`);

    // Countdown mốc hiệu lực (khớp CSS .countdown-item / .countdown-meta / .countdown-days)
    const milestones = [
      { date: "2027-01-01", title: "Bảng giá đất 2027 & Điều 108 Luật Đất đai 2026", sub: "Hiệu lực sớm & rà soát bảng giá đất hằng năm", urgent: true },
      { date: "2027-07-01", title: "Luật Đất đai 2026 (47/2026/QH16)", sub: "Hiệu lực thi hành chung (13 Chương, 112 Điều)", urgent: false },
      { date: "2028-01-01", title: "Bảng giá đất chu kỳ mới 2028", sub: "Áp dụng hệ số & bảng giá đất theo Luật 47/2026", urgent: false },
    ];
    const cdBox = document.getElementById("countdownList");
    if (cdBox) {
      cdBox.innerHTML = milestones
        .map((m) => {
          const diff = daysDiff(STATE.refDate, m.date);
          const tag = diff > 0 ? `Còn ${diff} ngày` : diff === 0 ? "Hôm nay!" : `Đã qua ${Math.abs(diff)} ngày`;
          return `<div class="countdown-item ${m.urgent ? "urgent" : ""}">
            <div class="countdown-meta">
              <strong>${esc(m.title)}</strong>
              <span>${fmtDate(m.date)} · ${esc(m.sub)}</span>
            </div>
            <div class="countdown-days">${esc(tag)}</div>
          </div>`;
        })
        .join("");
    }

    // 6 KPI Cards chuẩn bố cục 1 hàng ngang (click nhảy đúng bộ lọc Kho Văn bản / Điều luật / Biểu mẫu)
    const kpiBox = document.getElementById("overviewKpis");
    if (kpiBox) {
      const jumpLib = (statusVal) => {
        STATE.pillar = "all";
        STATE.group = "";
        STATE.type = "";
        STATE.search = "";
        STATE.status = statusVal;
        setView("library");
      };
      const kpis = [
        {
          val: total,
          lbl: "Văn bản đã xác minh",
          sub: `${verifiedCpCnt} trực tiếp từ Cổng CP · ${multiSrcCnt} đa nguồn`,
          jump: () => jumpLib(""),
        },
        {
          val: vbhnCnt,
          lbl: "Văn bản hợp nhất (VBHN)",
          sub: "Gồm 44–46/VBHN, 73/2026, 118/2026/VBHN...",
          jump: () => jumpLib("vbhn"),
        },
        {
          val: newAddedCnt,
          lbl: "Bổ sung mới đợt 12/2026",
          sub: "Cập nhật Radar Cổng CP (NĐ 115, VBHN 118, NĐ 402...)",
          jump: () => jumpLib("new_added"),
        },
        {
          val: artCnt,
          lbl: "Điều luật toàn văn",
          sub: `${Object.keys(ARTICLES.by_doc || {}).length} văn bản bóc từ PDF gốc · bôi vàng sửa đổi & chép 1 bấm`,
          jump: () => setView("articles"),
        },
        {
          val: formCnt,
          lbl: "Biểu mẫu PDF chính thức",
          sub: "Mẫu cấp phép thủy lợi, bồi thường & đăng ký đất đai",
          jump: () => setView("forms"),
        },
        {
          val: `${activeCnt} / ${upcomingCnt}`,
          lbl: "Hiệu lực / Sắp hiệu lực",
          sub: `Tính tại ngày ${fmtDate(STATE.refDate)} (${expiredCnt} hết HL)`,
          jump: () => jumpLib("upcoming"),
        },
      ];
      kpiBox.innerHTML = kpis
        .map(
          (k, idx) => `<div class="kpi-card" data-kpi="${idx}">
          <div class="kpi-val">${esc(k.val)}</div>
          <div class="kpi-lbl">${esc(k.lbl)}</div>
          <div class="kpi-sub">${esc(k.sub)}</div>
        </div>`
        )
        .join("");
      kpiBox.querySelectorAll("[data-kpi]").forEach((el) => {
        el.addEventListener("click", () => kpis[Number(el.dataset.kpi)].jump());
      });
    }

    // 2 Pillar cards + 6 sub-groups each
    const pBox = document.getElementById("pillarCards");
    if (pBox) {
      pBox.innerHTML = (MASTER.pillars || [])
        .map((p) => {
          const pDocs = docs.filter((d) => d.pillar === p.id);
          const grps = (MASTER.groups || []).filter((g) => g.pillar === p.id);
          const grpHtml = grps
            .map((g) => {
              const c = pDocs.filter((d) => d.group === g.id).length;
              return `<button type="button" class="chip" data-jump-group="${esc(g.id)}" data-jump-pillar="${esc(p.id)}" style="font-size:0.78rem;padding:4px 9px;">${esc(g.name)} (${c})</button>`;
            })
            .join("");
          return `<div class="pillar-card ${p.id === "dat-dai" ? "land" : ""}" style="border-top-color:${esc(p.color)};">
            <div>
              <div class="pillar-badge-row">
                ${pillarBadge(p.id)}
                <strong>${pDocs.length} văn bản</strong>
              </div>
              <h3 class="pillar-name">${esc(p.icon)} ${esc(p.name)}</h3>
              <p class="pillar-desc" style="margin-bottom:12px;">${esc(p.desc)}</p>
              <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">${grpHtml}</div>
            </div>
            <div class="pillar-actions">
              <button type="button" class="btn btn-primary btn-sm" data-open-pillar="${esc(p.id)}">Mở toàn bộ ${esc(p.short)} →</button>
              <button type="button" class="btn btn-outline btn-sm" data-open-lineage="${esc(p.id)}">Xem cây phả hệ</button>
            </div>
          </div>`;
        })
        .join("");

      pBox.querySelectorAll("[data-open-pillar]").forEach((btn) => {
        btn.addEventListener("click", () => {
          STATE.pillar = btn.dataset.openPillar;
          STATE.group = "";
          STATE.status = "";
          setView("library");
        });
      });
      pBox.querySelectorAll("[data-open-lineage]").forEach((btn) => {
        btn.addEventListener("click", () => {
          STATE.matrixPillar = btn.dataset.openLineage;
          setView("lineage");
        });
      });
      pBox.querySelectorAll("[data-jump-group]").forEach((btn) => {
        btn.addEventListener("click", () => {
          STATE.pillar = btn.dataset.jumpPillar;
          STATE.group = btn.dataset.jumpGroup;
          STATE.status = "";
          setView("library");
        });
      });
    }

    // Bảng tin 4 tab Trang chủ (Văn bản Pháp luật mới | Công văn mới | Tiêu chuẩn TCVN mới | Dự thảo mới)
    renderHomeFeed();

    // 10 Core facts (khớp CSS .fact-label / .fact-value / .fact-source)
    const factsGrid = document.getElementById("coreFactsGrid");
    if (factsGrid) {
      factsGrid.innerHTML = (MASTER.core_facts || [])
        .map(
          (f) => `<div class="fact-card">
          <div class="fact-label">${esc(f.label)}</div>
          <div class="fact-value">${esc(f.value)}</div>
          ${f.detail ? `<p style="margin:4px 0 6px;font-size:0.84rem;color:var(--ink-2);line-height:1.5;">${esc(f.detail)}</p>` : ""}
          <div class="fact-source">Căn cứ: ${esc(f.ref || f.source || "")}</div>
        </div>`
        )
        .join("");
    }
  }

  /* ==================== 1B. BẢNG TIN 4 TAB TRANG CHỦ (CHUẨN TVPL) ==================== */
  function isCongVanDoc(d) {
    if (!d) return false;
    const so = String(d.so || "");
    const ty = String(d.trich_yeu || "");
    return (/VPCP|TTg-|CĐ-|CT-|TB-VPCP|BNNMT-|BTNMT-/i.test(so) && !/QĐ-|TT-|NĐ-|NQ-|VBHN|QH/i.test(so)) || /^v\/v\b/i.test(ty);
  }

  function getHomeFeedDataset(tab) {
    const docs = MASTER.docs || [];
    if (tab === "vbpl") {
      return [...docs]
        .sort((a, b) => {
          const ha = HOT_VBPL_KEYS.has(a.key) ? 1 : 0;
          const hb = HOT_VBPL_KEYS.has(b.key) ? 1 : 0;
          if (hb !== ha) return hb - ha;
          return compareDocsNewest(a, b);
        })
        .map((d) => ({ kind: "doc", hot: HOT_VBPL_KEYS.has(d.key), doc: d, pillar: d.pillar, group: d.group, date: d.ngay_ban_hanh || d.ngay_hieu_luc || "" }));
    }
    if (tab === "congvan") {
      const fromMaster = docs
        .filter(isCongVanDoc)
        .map((d) => ({ kind: "doc", hot: false, doc: d, pillar: d.pillar, group: d.group, date: d.ngay_ban_hanh || d.ngay_hieu_luc || "" }));
      const extras = (FEEDS.cong_van_extra || []).map((item) => ({
        kind: "feed",
        feedType: "Công văn hướng dẫn",
        hot: Boolean(item.hot),
        item,
        pillar: item.pillar,
        group: item.group,
        date: item.ngay_ban_hanh || "",
      }));
      return [...extras, ...fromMaster].sort((a, b) => {
        const ha = a.hot ? 1 : 0;
        const hb = b.hot ? 1 : 0;
        if (hb !== ha) return hb - ha;
        return (b.date || "").localeCompare(a.date || "");
      });
    }
    if (tab === "tcvn") {
      return [...(FEEDS.tcvn || [])]
        .sort((a, b) => {
          const ha = a.hot ? 1 : 0;
          const hb = b.hot ? 1 : 0;
          if (hb !== ha) return hb - ha;
          return (b.ngay_ban_hanh || "").localeCompare(a.ngay_ban_hanh || "");
        })
        .map((item) => ({ kind: "feed", feedType: "Tiêu chuẩn / Quy chuẩn (TCVN)", hot: Boolean(item.hot), item, pillar: item.pillar, group: item.group, date: item.ngay_ban_hanh || "" }));
    }
    return [...(FEEDS.du_thao || [])]
      .sort((a, b) => {
        const ha = a.hot ? 1 : 0;
        const hb = b.hot ? 1 : 0;
        if (hb !== ha) return hb - ha;
        return (b.ngay_ban_hanh || "").localeCompare(a.ngay_ban_hanh || "");
      })
      .map((item) => ({ kind: "feed", feedType: "Dự thảo văn bản QPPL", hot: Boolean(item.hot), item, pillar: item.pillar, group: item.group, date: item.ngay_ban_hanh || "" }));
  }

  function filterFeedList(rows) {
    const pq = parseSearchQuery(STATE.homeFeedSearch);
    return rows.filter((r) => {
      if (STATE.homeFeedPillar !== "all" && r.pillar !== STATE.homeFeedPillar) return false;
      if (STATE.homeFeedGroup && r.group !== STATE.homeFeedGroup) return false;
      if (pq.groups.length) {
        if (r.kind === "doc") {
          const f = docSearchFields(r.doc);
          return matchScore(f.full, pq, f.primary, f.code) > 0;
        }
        const it = r.item;
        const full = unaccent(`${it.so} ${it.ten} ${it.tom_tat} ${it.co_quan} ${groupName(it.group)}`);
        const primary = unaccent(`${it.so} ${it.ten}`);
        return matchScore(full, pq, primary, unaccent(it.so)) > 0;
      }
      return true;
    });
  }

  function openFeedItemDrawer(item, feedType, opts = {}) {
    if (!item) return;
    if (!opts.forceDrawer && window.DOC_DETAIL && typeof window.DOC_DETAIL.open === "function" && item.id) {
      if (window.DOC_DETAIL.open(`feed:${item.id}`, { tab: opts.tab || "summary" })) return;
    }
    DRAWER_HISTORY.length = 0;
    _currentDrawerKey = null;
    const relDoc = item.related_key ? DOC_MAP.get(item.related_key) : null;
    const stCls = item.status_code === "upcoming" ? "badge-upcoming" : "badge-active";

    document.getElementById("drawerBadges").innerHTML =
      `${pillarBadge(item.pillar)} <span class="badge ${stCls}">${esc(item.tinh_trang || "Đang áp dụng")}</span> <span class="badge badge-verify">${esc(feedType)}</span>`;
    document.getElementById("drawerTitle").textContent = item.ten || item.so;

    const grp = groupName(item.group);
    const bodyEl = document.getElementById("drawerBody");
    bodyEl.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;">
        ${item.url_cp ? `<a href="${esc(item.url_cp)}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">🌐 Mở nguồn chính thức ↗</a>` : ""}
        ${item.url_tvpl ? `<a href="${esc(item.url_tvpl)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">📚 Xem trên Thư Viện Pháp Luật ↗</a>` : ""}
        ${relDoc ? `<button type="button" class="btn btn-outline btn-sm" id="feedJumpRelBtn">📄 Xem VB pháp lý liên quan (${esc(docCode(relDoc))})</button>` : ""}
      </div>

      <div style="padding:13px 15px;border-radius:11px;background:var(--bg-surface);border:1px solid var(--border);margin-bottom:14px;font-size:0.88rem;">
        <div style="font-weight:700;margin-bottom:8px;color:var(--ink);line-height:1.45;">${esc(item.ten)}</div>
        <div class="drawer-meta-grid">
          <div><strong>Số hiệu:</strong> ${esc(item.so || "—")}</div>
          <div><strong>Cơ quan:</strong> ${esc(item.co_quan || "—")}</div>
          <div><strong>Ban hành / Công bố:</strong> ${fmtDate(item.ngay_ban_hanh)}</div>
          <div><strong>Hiệu lực / Dự kiến:</strong> ${/^\d{4}-\d{2}-\d{2}$/.test(item.ngay_hieu_luc || "") ? fmtDate(item.ngay_hieu_luc) : esc(item.ngay_hieu_luc || "—")}</div>
          ${grp ? `<div style="grid-column:1/-1;"><strong>Nhóm chuyên ngành:</strong> ${esc(grp)}</div>` : ""}
        </div>
      </div>

      ${item.tom_tat ? `<div style="margin-bottom:14px;"><strong style="display:block;margin-bottom:4px;">📌 Nội dung trọng tâm &amp; phạm vi áp dụng</strong><div style="font-size:0.9rem;color:var(--ink-2);line-height:1.6;">${annotateHtml(item.tom_tat, relDoc)}</div></div>` : ""}

      ${
        relDoc
          ? `<div class="basis-box">
              <div class="basis-head"><strong style="font-size:0.9rem;">🔗 Văn bản pháp lý gốc liên quan trong Sổ tay</strong></div>
              <div class="basis-list">
                <button type="button" class="basis-item in-kho" data-doc-key="${esc(relDoc.key)}">
                  <div class="basis-item-main">
                    <div class="basis-item-top">
                      <span class="basis-item-code">${esc(docCode(relDoc))}</span>
                      <span class="badge ${computeStatus(relDoc).cls}">${esc(computeStatus(relDoc).label)}</span>
                    </div>
                    <div class="basis-item-name">${esc(relDoc.ten_ngan || relDoc.trich_yeu)}</div>
                  </div>
                  <span class="basis-item-arrow">→</span>
                </button>
              </div>
            </div>`
          : ""
      }
    `;
    bodyEl.scrollTop = 0;
    bindDocCards(bodyEl);
    document.getElementById("feedJumpRelBtn")?.addEventListener("click", () => {
      if (relDoc) openDocDrawer(relDoc.key);
    });
    document.getElementById("drawerBackdrop")?.classList.add("open");
  }

  function renderHomeFeed() {
    const tbody = document.getElementById("homeFeedBody");
    if (!tbody) return;

    // Cập nhật số đếm trên 4 tab (theo đúng bộ lọc lĩnh vực/nhóm đang chọn)
    const setTabCnt = (id, tab) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(filterFeedList(getHomeFeedDataset(tab)).length);
    };
    setTabCnt("cntFeedVbpl", "vbpl");
    setTabCnt("cntFeedCv", "congvan");
    setTabCnt("cntFeedTcvn", "tcvn");
    setTabCnt("cntFeedDuthao", "duthao");

    document.querySelectorAll("#homeFeedTabs .feed-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.ftab === STATE.homeFeedTab);
    });
    document.querySelectorAll("#homeFeedPillarChips .chip").forEach((c) => {
      c.classList.toggle("active", c.dataset.fpillar === STATE.homeFeedPillar);
    });

    const filtered = filterFeedList(getHomeFeedDataset(STATE.homeFeedTab));
    const shown = filtered.slice(0, STATE.homeFeedLimit);

    let seqNum = 0;
    tbody.innerHTML = shown.length
      ? shown
          .map((row, idx) => {
            const rankHtml = row.hot
              ? `<span class="feed-badge-hot">HOT</span>`
              : `<span class="feed-rank-num">${++seqNum}</span>`;

            if (row.kind === "doc") {
              const d = row.doc;
              const st = computeStatus(d);
              const stClass =
                st.code === "active"
                  ? "feed-st-active"
                  : st.code === "upcoming"
                  ? "feed-st-upcoming"
                  : st.code === "vbhn"
                  ? "feed-st-vbhn"
                  : "feed-st-expired";
              const grp = groupName(d.group);
              const firstPdf = (d.files || []).length
                ? typeof d.files[0] === "string"
                  ? d.files[0]
                  : d.files[0].url || ""
                : "";
              const dateLabel2 = d.is_consolidated ? "Hợp nhất:" : "Hiệu lực:";
              const dateVal2 = d.is_consolidated ? fmtDate(d.ngay_ban_hanh) : fmtDate(d.ngay_hieu_luc);

              return `<tr class="feed-row">
                <td class="feed-rank-cell">${rankHtml}</td>
                <td class="feed-main-cell">
                  <button type="button" class="feed-title-btn" data-doc-key="${esc(d.key)}">${esc(docHeading(d))}</button>
                  <div class="feed-meta-tags">
                    ${pillarBadge(d.pillar)}
                    ${grp ? `<span class="badge badge-verify">${esc(grp)}</span>` : ""}
                    ${d.loai ? `<span class="badge" style="background:var(--bg-surface-2);color:var(--ink-2);">${esc(d.loai)}</span>` : ""}
                  </div>
                  <div class="feed-links-row">
                    <button type="button" class="feed-action-link" data-doc-key="${esc(d.key)}" data-doc-tab="content">Nội dung</button>
                    <span class="feed-sep">|</span>
                    <button type="button" class="feed-action-link" data-doc-key="${esc(d.key)}" data-doc-tab="pdf">Văn bản gốc</button>
                    <span class="feed-sep">|</span>
                    <button type="button" class="feed-action-link" data-doc-key="${esc(d.key)}" data-doc-tab="diagram">Lược đồ</button>
                    <span class="feed-sep">|</span>
                    <button type="button" class="feed-action-link" data-doc-key="${esc(d.key)}" data-doc-tab="effect">Liên quan hiệu lực</button>
                    <span class="feed-sep">|</span>
                    <button type="button" class="feed-action-link" data-doc-key="${esc(d.key)}" data-doc-tab="download">Tải về</button>
                    <span class="feed-sep">|</span>
                    <button type="button" class="feed-action-link" data-feed-cmp="${esc(d.key)}">So sánh</button>
                  </div>
                </td>
                <td class="feed-date-cell">
                  <div class="feed-date-line"><span class="feed-date-lbl">Ban hành:</span> <strong>${fmtDate(d.ngay_ban_hanh)}</strong></div>
                  <div class="feed-date-line"><span class="feed-date-lbl">${dateLabel2}</span> <strong>${dateVal2}</strong></div>
                  <div class="feed-date-line"><span class="feed-date-lbl">Tình trạng:</span> <span class="${stClass}">${esc(st.label)}</span></div>
                  <div class="feed-date-line"><span class="feed-date-lbl">Cơ quan:</span> <span title="${esc(d.co_quan || "")}">${esc(String(d.co_quan || "—").slice(0, 24))}</span></div>
                </td>
              </tr>`;
            }

            // Feed item (Công văn bổ sung / TCVN / Dự thảo)
            const it = row.item;
            const grp = groupName(it.group);
            const stClass = it.status_code === "upcoming" ? "feed-st-upcoming" : "feed-st-active";
            const effText = /^\d{4}-\d{2}-\d{2}$/.test(it.ngay_hieu_luc || "") ? fmtDate(it.ngay_hieu_luc) : it.ngay_hieu_luc || "—";
            const relDoc = it.related_key ? DOC_MAP.get(it.related_key) : null;

            return `<tr class="feed-row">
              <td class="feed-rank-cell">${rankHtml}</td>
              <td class="feed-main-cell">
                <button type="button" class="feed-title-btn" data-feed-idx="${idx}">${esc(it.ten)}</button>
                <div class="feed-meta-tags">
                  ${pillarBadge(it.pillar)}
                  ${grp ? `<span class="badge badge-verify">${esc(grp)}</span>` : ""}
                  <span class="badge" style="background:var(--bg-surface-2);color:var(--ink-2);">${esc(it.so)}</span>
                </div>
                <div class="feed-links-row">
                  <button type="button" class="feed-action-link" data-feed-idx="${idx}" data-feed-tab="content">Nội dung</button>
                  <span class="feed-sep">|</span>
                  <button type="button" class="feed-action-link" data-feed-idx="${idx}" data-feed-tab="pdf">Văn bản gốc</button>
                  <span class="feed-sep">|</span>
                  <button type="button" class="feed-action-link" data-feed-idx="${idx}" data-feed-tab="basis">Văn bản căn cứ</button>
                  <span class="feed-sep">|</span>
                  <button type="button" class="feed-action-link" data-feed-idx="${idx}" data-feed-tab="diagram">Lược đồ</button>
                  <span class="feed-sep">|</span>
                  <button type="button" class="feed-action-link" data-feed-idx="${idx}" data-feed-tab="download">Tải về</button>
                  ${relDoc ? `<span class="feed-sep">|</span><button type="button" class="feed-action-link" data-doc-key="${esc(relDoc.key)}">VB liên quan (${esc(docCode(relDoc))})</button>` : ""}
                </div>
              </td>
              <td class="feed-date-cell">
                <div class="feed-date-line"><span class="feed-date-lbl">${STATE.homeFeedTab === "duthao" ? "Công bố:" : "Ban hành:"}</span> <strong>${fmtDate(it.ngay_ban_hanh)}</strong></div>
                <div class="feed-date-line"><span class="feed-date-lbl">${STATE.homeFeedTab === "duthao" ? "Dự kiến:" : "Hiệu lực:"}</span> <strong>${esc(effText)}</strong></div>
                <div class="feed-date-line"><span class="feed-date-lbl">Tình trạng:</span> <span class="${stClass}">${esc(it.tinh_trang || "Đang áp dụng")}</span></div>
                <div class="feed-date-line"><span class="feed-date-lbl">Cơ quan:</span> <span title="${esc(it.co_quan || "")}">${esc(String(it.co_quan || "—").slice(0, 24))}</span></div>
              </td>
            </tr>`;
          })
          .join("")
      : `<tr><td colspan="3" style="padding:26px;text-align:center;color:var(--ink-muted);">Không có văn bản nào khớp bộ lọc hiện tại trong mục này.</td></tr>`;

    bindDocCards(tbody);
    tbody.querySelectorAll("[data-feed-cmp]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        openCompare(btn.dataset.feedCmp);
      });
    });
    tbody.querySelectorAll("[data-open-pdf]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        openPdfViewer(btn.dataset.pdfTitle, btn.dataset.openPdf);
      });
    });
    tbody.querySelectorAll("[data-feed-idx]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const r = shown[Number(btn.dataset.feedIdx)];
        if (r && r.kind === "feed") openFeedItemDrawer(r.item, r.feedType, { tab: btn.dataset.feedTab || "summary" });
      });
    });

    const infoEl = document.getElementById("homeFeedCountInfo");
    if (infoEl) infoEl.textContent = `Hiển thị ${shown.length} / ${filtered.length} mục (mới nhất lên đầu)`;
    const moreBtn = document.getElementById("homeFeedMoreBtn");
    if (moreBtn) {
      if (filtered.length > shown.length) {
        moreBtn.style.display = "inline-flex";
        moreBtn.textContent = `Xem thêm ${Math.min(15, filtered.length - shown.length)} mục ↓`;
      } else {
        moreBtn.style.display = "none";
      }
    }
  }

  /* ==================== 2. KHO VĂN BẢN ==================== */
  function compareDocsNewest(a, b) {
    const da = a?.ngay_ban_hanh || a?.ngay_hieu_luc || "";
    const db = b?.ngay_ban_hanh || b?.ngay_hieu_luc || "";
    if (db !== da) return db.localeCompare(da);
    const ea = a?.ngay_hieu_luc || "";
    const eb = b?.ngay_hieu_luc || "";
    if (eb !== ea) return eb.localeCompare(ea);
    return (Number(b?.docid) || 0) - (Number(a?.docid) || 0);
  }

  function renderDocCard(d) {
    const st = computeStatus(d);
    const isSaved = STATE.bookmarks.includes(d.key);
    const grp = groupName(d.group);
    const artCount = getDocArticleCount(d.key);
    return `<article class="doc-card" data-doc-key="${esc(d.key)}">
      <div class="doc-card-top">
        <div style="min-width:0;">
          <div class="doc-code">${esc(docCode(d))}</div>
          <h3 class="doc-title" style="margin:3px 0 0;">${esc(d.ten_ngan || d.trich_yeu)}</h3>
        </div>
        <button type="button" class="doc-bm-btn ${isSaved ? "saved" : ""}" data-bm="${esc(d.key)}" title="${isSaved ? "Bỏ đánh dấu" : "Đánh dấu văn bản"}">${isSaved ? "★" : "☆"}</button>
      </div>
      <div class="doc-tags">
        ${pillarBadge(d.pillar)}
        <span class="badge ${st.cls}">${esc(st.label)}</span>
        ${artCount > 0 ? `<span class="badge badge-verify">⚖️ ${artCount} điều toàn văn</span>` : ""}
        ${verifyBadge(d)}
      </div>
      ${grp ? `<div style="font-size:0.78rem;color:var(--accent-water);font-weight:600;">📂 ${esc(grp)}</div>` : ""}
      <p class="doc-summary" style="margin:0;">${esc(d.tom_tat || d.trich_yeu || "")}</p>
      <div class="doc-meta-line">
        <span>Ban hành: <strong>${fmtDate(d.ngay_ban_hanh)}</strong></span>
        <span>Hiệu lực: <strong>${fmtDate(d.ngay_hieu_luc)}</strong></span>
        ${(d.files || []).length ? `<span>📎 ${d.files.length} tệp PDF</span>` : ""}
      </div>
    </article>`;
  }

  function getFilteredDocs() {
    const pq = parseSearchQuery(STATE.search);
    const matched = [];
    for (const d of MASTER.docs || []) {
      if (STATE.pillar !== "all" && d.pillar !== STATE.pillar) continue;
      if (STATE.group && d.group !== STATE.group) continue;
      if (STATE.type) {
        if (STATE.type === "Luật") {
          if (d.loai !== "Luật" && d.loai !== "Bộ luật") continue;
        } else if (d.loai !== STATE.type) continue;
      }
      if (STATE.status) {
        const st = computeStatus(d).code;
        if (STATE.status === "vbhn" && !d.is_consolidated) continue;
        else if (STATE.status === "new_added" && !d.is_new_added_to_site) continue;
        else if (STATE.status === "fulltext" && getDocArticleCount(d.key) === 0 && !d.co_toan_van) continue;
        else if (STATE.status === "verified_cp" && d.xac_minh !== "chinh_thuc_cp" && d.xac_minh !== "chinh_thuc_pdf_goc") continue;
        else if (["active", "upcoming", "expired"].includes(STATE.status) && st !== STATE.status) continue;
      }
      if (pq.groups.length) {
        const f = docSearchFields(d);
        const sc = matchScore(f.full, pq, f.primary, f.code);
        if (!sc) continue;
        matched.push({ d, sc });
      } else {
        matched.push({ d, sc: 1 });
      }
    }
    if (pq.groups.length) {
      matched.sort((a, b) => (b.sc !== a.sc ? b.sc - a.sc : compareDocsNewest(a.d, b.d)));
    } else {
      matched.sort((a, b) => compareDocsNewest(a.d, b.d));
    }
    return matched.map((x) => x.d);
  }

  function renderLibrary() {
    const sub = document.getElementById("libSubtitle");
    if (sub) sub.textContent = `Đang hiển thị trạng thái hiệu lực tính tại mốc ngày ${fmtDate(STATE.refDate)}`;

    document.querySelectorAll("#libPillarChips .chip").forEach((c) => {
      c.classList.toggle("active", c.dataset.pillar === STATE.pillar);
    });
    document.querySelectorAll("#libStatusChips .chip").forEach((c) => {
      c.classList.toggle("active", c.dataset.st === STATE.status);
    });
    const setVal = (id, v) => {
      const el = document.getElementById(id);
      if (el && el.value !== v) el.value = v;
    };
    setVal("libSearch", STATE.search);
    setVal("libGroupFilter", STATE.group);
    setVal("libTypeFilter", STATE.type);
    setVal("libStatusFilter", STATE.status);

    const list = getFilteredDocs();
    const bar = document.getElementById("libCountBar");
    if (bar) bar.textContent = `Hiển thị ${list.length} / ${(MASTER.docs || []).length} văn bản (bấm vào thẻ văn bản để mở chi tiết, toàn văn & tệp PDF gốc)`;

    const grid = document.getElementById("libraryGrid");
    if (grid) {
      grid.innerHTML = list.length
        ? list.map(renderDocCard).join("")
        : `<div class="panel-box" style="grid-column:1/-1;text-align:center;">Không tìm thấy văn bản phù hợp bộ lọc hiện tại.</div>`;
      bindDocCards(grid);
    }
  }

  function bindDocCards(container) {
    if (!container) return;
    container.querySelectorAll("[data-doc-key]").forEach((card) => {
      card.addEventListener("click", (e) => {
        const bmBtn = e.target.closest("[data-bm]");
        if (bmBtn) {
          e.stopPropagation();
          toggleBookmark(bmBtn.dataset.bm);
          return;
        }
        e.preventDefault();
        openDocDrawer(card.dataset.docKey, { tab: card.dataset.docTab || "summary" });
      });
    });
  }

  function toggleBookmark(key) {
    const idx = STATE.bookmarks.indexOf(key);
    if (idx >= 0) {
      STATE.bookmarks.splice(idx, 1);
      toast("Đã bỏ đánh dấu văn bản.");
    } else {
      STATE.bookmarks.push(key);
      toast("Đã lưu văn bản vào danh mục ★ Đã lưu.");
    }
    saveLS(STORAGE_KEYS.bookmarks, STATE.bookmarks);
    updateBookmarkBadge();
    if (STATE.view === "library") renderLibrary();
    if (STATE.view === "overview") renderOverview();
  }

  /* ==================== 3. CÂY PHẢ HỆ & MA TRẬN ==================== */
  function renderLineage() {
    const grid = document.getElementById("lineageGrid");
    if (grid) {
      grid.innerHTML = (MASTER.lineage_chains || [])
        .map(
          (ch) => `<div class="lineage-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <h3 class="lineage-title">${esc(ch.title)}</h3>
            ${pillarBadge(ch.pillar)}
          </div>
          ${ch.summary ? `<p class="lineage-sub">${esc(ch.summary)}</p>` : ""}
          <div class="lineage-flow">
            ${(ch.nodes || [])
              .map((n, i) => {
                const doc = DOC_MAP.get(n.key);
                const code = n.so || (doc ? docCode(doc) : n.key);
                const role = n.label || n.role || (doc ? doc.ten_ngan : "");
                return `<button type="button" class="lineage-node ${i === (ch.nodes.length - 1) ? "highlight" : ""}" data-doc-key="${esc(n.key)}">
                  <span class="lineage-node-code">${esc(code)}</span>
                  <span class="lineage-node-role">${esc(role)}</span>
                </button>`;
              })
              .join("")}
          </div>
        </div>`
        )
        .join("");

      bindDocCards(grid);
    }

    document.querySelectorAll("#matrixPillarChips .chip").forEach((c) => {
      c.classList.toggle("active", c.dataset.mp === STATE.matrixPillar);
    });

    const tbody = document.getElementById("replacementTableBody");
    if (tbody) {
      const rows = (MASTER.replacement_matrix || []).filter(
        (r) => STATE.matrixPillar === "all" || r.pillar === STATE.matrixPillar
      );
      tbody.innerHTML = rows.length
        ? rows
            .map((r) => {
              const impactType = r.loai_td || r.loai || "Sửa đổi / Thay thế";
              const newTitle = r.new_so || r.moi || "";
              const newKey = r.new_key || "";
              const eff = fmtDate(r.effective || r.moc || "");
              const oldText = r.old_so || r.cu || "—";
              const oldUntil = fmtDate(r.old_until || r.het_cu || "");
              const canCu = r.can_cu || "";
              const note = r.ghi_chu || r.note || "";
              const oldKey = r.old_key || resolveDocKeyFromText(oldText) || "";
              const canCompare = Boolean(newKey && DOC_MAP.has(newKey));
              return `<tr>
                <td>${pillarBadge(r.pillar)}<div style="font-size:0.8rem;margin-top:4px;font-weight:700;">${esc(impactType)}</div></td>
                <td>
                  ${newKey && DOC_MAP.has(newKey) ? `<button type="button" class="btn btn-outline btn-sm" data-doc-key="${esc(newKey)}">${esc(newTitle)}</button>` : `<strong>${esc(newTitle)}</strong>`}
                  ${canCompare ? `<div style="margin-top:5px;"><button type="button" class="btn btn-outline btn-sm" style="font-size:0.75rem;padding:2px 8px;" data-cmp-old="${esc(oldKey)}" data-cmp-new="${esc(newKey)}">⚖️ So sánh</button></div>` : ""}
                </td>
                <td><span class="badge badge-upcoming">${esc(eff)}</span></td>
                <td>${oldKey && DOC_MAP.has(oldKey) ? `<button type="button" class="btn btn-outline btn-sm" data-doc-key="${esc(oldKey)}">${esc(oldText)}</button>` : annotateHtml(oldText, DOC_MAP.get(newKey))}</td>
                <td>${esc(oldUntil)}</td>
                <td style="font-size:0.84rem;">
                  ${canCu ? `<strong>${esc(canCu)}</strong>` : ""}
                  ${note ? `<div style="color:var(--ink-2);margin-top:${canCu ? "3px" : "0"};">${annotateHtml(note, DOC_MAP.get(newKey))}</div>` : ""}
                </td>
              </tr>`;
            })
            .join("")
        : `<tr><td colspan="6" style="text-align:center;">Chưa có dữ liệu đối chiếu cho bộ lọc này.</td></tr>`;

      bindDocCards(tbody);
      tbody.querySelectorAll("[data-cmp-new]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const ok = btn.dataset.cmpOld;
          const nk = btn.dataset.cmpNew;
          if (ok && DOC_MAP.has(ok)) openCompare(ok, nk);
          else openCompare(nk);
        });
      });
    }
  }

  /* ==================== 3B. SO SÁNH & ĐỐI CHIẾU VĂN BẢN (CHUẨN TVPL) ==================== */
  function resolveDocKeyFromText(text) {
    if (!text || !DOC_LOOKUP) return "";
    const s = String(text);
    const mFull = s.match(/(\d+(?:\.\d+)?\/\d{4}\/[A-Za-zÀ-ỹĐđ0-9\-]+|\d+\/VBHN-[A-Za-zÀ-ỹĐđ\-]+)/i);
    if (mFull) {
      const k = mFull[1].toLowerCase();
      const d = DOC_LOOKUP.exact.get(k) || DOC_LOOKUP.shortNum.get(k.split("/").slice(0, 2).join("/"));
      if (d) return d.key;
    }
    const mShort = s.match(/(\d+(?:\.\d+)?\/\d{4})/);
    if (mShort) {
      const d = DOC_LOOKUP.shortNum.get(mShort[1].toLowerCase());
      if (d) return d.key;
    }
    return "";
  }

  function annotateHtml(text, sourceDoc) {
    const raw = String(text ?? "");
    if (!raw) return "";
    if (!LEGAL_DIFF) return esc(raw);
    return LEGAL_DIFF.annotateLegalText(raw, sourceDoc || null, MASTER.docs || [], DOC_LOOKUP);
  }

  function findSupersedingDoc(doc) {
    if (!doc) return null;
    if (Array.isArray(doc.bi_thay_the_boi) && doc.bi_thay_the_boi.length) {
      for (const r of doc.bi_thay_the_boi) {
        if (r?.key && DOC_MAP.has(r.key)) {
          return { doc: DOC_MAP.get(r.key), type: "Bị thay thế bởi", note: r.tu_ngay ? `Thay thế từ ${fmtDate(r.tu_ngay)}` : "Thay thế toàn bộ" };
        }
      }
    }
    if (Array.isArray(doc.duoc_hop_nhat_tai) && doc.duoc_hop_nhat_tai.length) {
      for (const r of doc.duoc_hop_nhat_tai) {
        if (r?.key && DOC_MAP.has(r.key)) {
          return { doc: DOC_MAP.get(r.key), type: "Được hợp nhất tại", note: "Bản hợp nhất cập nhật mới nhất" };
        }
      }
    }
    if (Array.isArray(doc.bi_sua_doi_boi) && doc.bi_sua_doi_boi.length) {
      for (let i = doc.bi_sua_doi_boi.length - 1; i >= 0; i--) {
        const r = doc.bi_sua_doi_boi[i];
        if (r?.key && DOC_MAP.has(r.key)) {
          return { doc: DOC_MAP.get(r.key), type: "Bị sửa đổi, bổ sung bởi", note: "Sửa đổi, bổ sung trực tiếp" };
        }
      }
    }
    for (const other of MASTER.docs || []) {
      if (other.key === doc.key) continue;
      for (const r of other.quan_he || []) {
        if (r.doi_tuong === doc.key && (r.loai === "thay_the" || r.loai === "hop_nhat_tu" || r.loai === "sua_doi")) {
          const lbl = { thay_the: "Bị thay thế bởi", hop_nhat_tu: "Được hợp nhất tại", sua_doi: "Bị sửa đổi, bổ sung bởi" };
          return { doc: other, type: lbl[r.loai] || "Văn bản tác động", note: r.can_cu || "" };
        }
      }
    }
    return null;
  }

  function findBaseOldDoc(doc) {
    if (!doc) return null;
    for (const r of doc.quan_he || []) {
      if (r.doi_tuong && DOC_MAP.has(r.doi_tuong)) {
        const lbl = { thay_the: "Thay thế văn bản", hop_nhat_tu: "Hợp nhất từ", sua_doi: "Sửa đổi, bổ sung", bai_bo_mot_phan: "Bãi bỏ một phần" };
        return { doc: DOC_MAP.get(r.doi_tuong), type: lbl[r.loai] || "Liên quan tới", note: r.can_cu || "" };
      }
    }
    return null;
  }

  function openCompare(oldKey, newKey) {
    let kOld = oldKey && DOC_MAP.has(oldKey) ? oldKey : STATE.cmpOld;
    let kNew = newKey && DOC_MAP.has(newKey) ? newKey : "";

    if (!kNew) {
      const d = DOC_MAP.get(kOld);
      const sup = findSupersedingDoc(d);
      const base = findBaseOldDoc(d);
      if (sup && sup.doc) {
        kNew = sup.doc.key;
      } else if (base && base.doc) {
        kNew = kOld;
        kOld = base.doc.key;
      } else if (LEGAL_DIFF && d) {
        const rels = LEGAL_DIFF.findRelatedDocs(d, MASTER.docs || [], computeStatus, 3);
        if (rels.length) kNew = rels[0].doc.key;
      }
    }
    if (!kNew || kNew === kOld) {
      kNew = (MASTER.docs || []).find((x) => x.key !== kOld)?.key || kOld;
    }

    STATE.cmpOld = kOld;
    STATE.cmpNew = kNew;
    closeDrawer();
    hideLegalPopover();
    setView("compare");
  }

  function renderCompareView() {
    const presetBox = document.getElementById("comparePresets");
    const selOld = document.getElementById("cmpDocOld");
    const selNew = document.getElementById("cmpDocNew");
    const sumBar = document.getElementById("compareSummaryBar");
    const diffBox = document.getElementById("compareDiffContainer");
    const relBox = document.getElementById("compareRelatedBox");
    if (!selOld || !selNew || !diffBox) return;

    // 1. Presets
    if (presetBox) {
      presetBox.innerHTML = COMPARE_PRESETS.filter((p) => DOC_MAP.has(p.oldKey) && DOC_MAP.has(p.newKey))
        .map((p) => {
          const active = STATE.cmpOld === p.oldKey && STATE.cmpNew === p.newKey;
          return `<button type="button" class="chip ${active ? "active" : ""}" data-preset-old="${esc(p.oldKey)}" data-preset-new="${esc(p.newKey)}">${esc(p.label)}</button>`;
        })
        .join("");
      presetBox.querySelectorAll("[data-preset-old]").forEach((btn) => {
        btn.addEventListener("click", () => {
          STATE.cmpOld = btn.dataset.presetOld;
          STATE.cmpNew = btn.dataset.presetNew;
          renderCompareView();
        });
      });
    }

    // 2. Populate dropdowns once (grouped cleanly: docs with full articles first)
    if (!selOld.options.length || selOld.options.length !== (MASTER.docs || []).length) {
      const sortedDocs = [...(MASTER.docs || [])].sort((a, b) => {
        const aArt = getDocArticleCount(a.key) > 0 ? 1 : 0;
        const bArt = getDocArticleCount(b.key) > 0 ? 1 : 0;
        if (aArt !== bArt) return bArt - aArt;
        return (b.ngay_ban_hanh || "").localeCompare(a.ngay_ban_hanh || "");
      });
      const optsHtml = sortedDocs
        .map((d) => {
          const cnt = getDocArticleCount(d.key);
          const tag = cnt > 0 ? ` [${cnt} điều]` : "";
          const icon = d.pillar === "thuy-loi" ? "💧" : "🗺️";
          const title = String(d.ten_ngan || d.trich_yeu || "").slice(0, 72);
          return `<option value="${esc(d.key)}">${icon} ${esc(docCode(d))}${tag} — ${esc(title)}</option>`;
        })
        .join("");
      selOld.innerHTML = optsHtml;
      selNew.innerHTML = optsHtml;
    }
    if (!DOC_MAP.has(STATE.cmpOld)) STATE.cmpOld = (MASTER.docs || [])[0]?.key || "";
    if (!DOC_MAP.has(STATE.cmpNew)) STATE.cmpNew = (MASTER.docs || [])[1]?.key || STATE.cmpOld;
    selOld.value = STATE.cmpOld;
    selNew.value = STATE.cmpNew;

    document.querySelectorAll("#cmpModeChips .chip").forEach((c) => {
      c.classList.toggle("active", c.dataset.cmode === STATE.cmpMode);
    });

    const oldDoc = DOC_MAP.get(STATE.cmpOld);
    const newDoc = DOC_MAP.get(STATE.cmpNew);
    if (!oldDoc || !newDoc || !LEGAL_DIFF) {
      diffBox.innerHTML = `<div class="panel-box">Chưa tải được dữ liệu so sánh văn bản.</div>`;
      return;
    }

    const oldSt = computeStatus(oldDoc);
    const newSt = computeStatus(newDoc);
    const oldArts = (ARTICLES.by_doc || {})[oldDoc.key] || [];
    const newArts = (ARTICLES.by_doc || {})[newDoc.key] || [];
    const aligned = oldArts.length || newArts.length ? LEGAL_DIFF.alignArticles(oldArts, newArts) : [];

    // Also compute diff on core metadata/summary so EVERY doc pair has real yellow highlights
    const oldSummaryText = [oldDoc.trich_yeu, oldDoc.tom_tat, oldDoc.chuyen_tiep ? `Quy định chuyển tiếp: ${oldDoc.chuyen_tiep}` : ""].filter(Boolean).join("\n");
    const newSummaryText = [newDoc.trich_yeu, newDoc.tom_tat, newDoc.chuyen_tiep ? `Quy định chuyển tiếp: ${newDoc.chuyen_tiep}` : ""].filter(Boolean).join("\n");
    const summaryDiff = LEGAL_DIFF.diffTokens(oldSummaryText, newSummaryText);

    // Aggregate statistics
    let totalReplaced = summaryDiff.stats.replaced;
    let totalAdded = summaryDiff.stats.added;
    let totalRemoved = summaryDiff.stats.removed;
    let avgChangePct = summaryDiff.stats.changePct;
    let modClauses = 0, addClauses = 0, remClauses = 0, eqClauses = 0;

    if (aligned.length) {
      totalReplaced = 0; totalAdded = 0; totalRemoved = 0;
      let pctSum = 0;
      for (const p of aligned) {
        if (p.status === "modified") modClauses++;
        else if (p.status === "added") addClauses++;
        else if (p.status === "removed") remClauses++;
        else eqClauses++;
        totalReplaced += p.diff.stats.replaced;
        totalAdded += p.diff.stats.added;
        totalRemoved += p.diff.stats.removed;
        pctSum += p.status === "added" || p.status === "removed" ? 100 : p.diff.stats.changePct;
      }
      avgChangePct = Math.round(pctSum / aligned.length);
    }

    // Determine relationship between oldDoc and newDoc
    let relDesc = "So sánh chuyên đề / đối chiếu chéo";
    const directRel = (newDoc.quan_he || []).find((r) => r.doi_tuong === oldDoc.key);
    if (directRel) {
      const m = { thay_the: "Thay thế trực tiếp", sua_doi: "Sửa đổi, bổ sung", hop_nhat_tu: "Hợp nhất từ văn bản gốc", bai_bo_mot_phan: "Bãi bỏ một phần" };
      relDesc = `${m[directRel.loai] || "Tác động trực tiếp"}${directRel.can_cu ? ` (${directRel.can_cu})` : ""}`;
    } else if ((oldDoc.bi_thay_the_boi || []).some((x) => x?.key === newDoc.key)) {
      relDesc = "Văn bản mới thay thế toàn bộ văn bản cũ";
    } else if ((oldDoc.duoc_hop_nhat_tai || []).some((x) => x?.key === newDoc.key)) {
      relDesc = "Văn bản hợp nhất cập nhật đầy đủ các sửa đổi";
    } else if ((oldDoc.bi_sua_doi_boi || []).some((x) => x?.key === newDoc.key)) {
      relDesc = "Văn bản mới sửa đổi, bổ sung văn bản cũ";
    }

    // 3. Summary KPI Bar
    if (sumBar) {
      sumBar.innerHTML = `<div class="kpi-grid" style="margin-bottom:16px;">
        <div class="kpi-card">
          <div class="kpi-val" style="color:#b45309;">${avgChangePct}%</div>
          <div class="kpi-label">Mức độ biến đổi nội dung</div>
          <div class="kpi-sub">${aligned.length ? `${aligned.length} điều khoản đã căn hàng tự động` : "So sánh trích yếu, phạm vi & chuyển tiếp"}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-val">${totalReplaced} / +${totalAdded} / -${totalRemoved}</div>
          <div class="kpi-label">Cụm Sửa / Bổ sung / Lược bỏ</div>
          <div class="kpi-sub">${aligned.length ? `${modClauses} điều sửa · ${addClauses} điều mới · ${remClauses} điều bãi bỏ` : "Bấm vào vùng bôi vàng để nhảy văn bản"}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-val" style="font-size:1.05rem;line-height:1.35;">${esc(docCode(oldDoc))} → ${esc(docCode(newDoc))}</div>
          <div class="kpi-label">Quan hệ pháp lý</div>
          <div class="kpi-sub">${esc(relDesc)}</div>
        </div>
        <div class="kpi-card">
          <div style="display:flex;flex-direction:column;gap:5px;">
            <div><span style="font-size:0.75rem;color:var(--ink-muted);">Cũ:</span> <span class="badge ${oldSt.cls}">${esc(oldSt.label)}</span></div>
            <div><span style="font-size:0.75rem;color:var(--ink-muted);">Mới:</span> <span class="badge ${newSt.cls}">${esc(newSt.label)}</span></div>
          </div>
          <div class="kpi-sub" style="margin-top:6px;">Hiệu lực mới: <strong>${fmtDate(newDoc.ngay_hieu_luc)}</strong></div>
        </div>
      </div>`;
    }

    // 4. Metadata Diff Table + Clause-by-Clause LCS Diff + Summary Diff
    const metaFields = [
      { label: "Số hiệu", oldVal: docCode(oldDoc), newVal: docCode(newDoc) },
      { label: "Cơ quan ban hành", oldVal: oldDoc.co_quan || "—", newVal: newDoc.co_quan || "—" },
      { label: "Ngày ban hành", oldVal: fmtDate(oldDoc.ngay_ban_hanh), newVal: fmtDate(newDoc.ngay_ban_hanh) },
      { label: "Ngày hiệu lực", oldVal: fmtDate(oldDoc.ngay_hieu_luc), newVal: fmtDate(newDoc.ngay_hieu_luc) },
      { label: "Hết hiệu lực", oldVal: fmtDate(oldDoc.het_hieu_luc), newVal: fmtDate(newDoc.het_hieu_luc) },
      { label: "Trạng thái (tại " + fmtDate(STATE.refDate) + ")", oldVal: oldSt.label, newVal: newSt.label },
    ];

    const metaRowsHtml = metaFields
      .map((f) => {
        const changed = f.oldVal !== f.newVal;
        if (STATE.cmpMode === "changes" && !changed) return "";
        const newCell = changed
          ? `<mark class="legal-hl hl-change" tabindex="0" data-target-key="${esc(oldDoc.key)}" data-source-key="${esc(newDoc.key)}" data-target-role="old" data-cmp-old="${esc(oldDoc.key)}" data-cmp-new="${esc(newDoc.key)}" data-change-type="Thay đổi thuộc tính so với VB cũ" data-old-snippet="${esc(f.oldVal)}" data-new-snippet="${esc(f.newVal)}" data-note="${esc(f.label + " thay đổi so với " + docCode(oldDoc))}">${esc(f.newVal)}</mark>`
          : esc(f.newVal);
        return `<tr>
          <td style="font-weight:700;width:22%;">${esc(f.label)}</td>
          <td style="width:39%;">${changed ? `<del class="legal-del" tabindex="0" data-target-key="${esc(newDoc.key)}" data-source-key="${esc(oldDoc.key)}" data-target-role="new" data-cmp-old="${esc(oldDoc.key)}" data-cmp-new="${esc(newDoc.key)}" data-change-type="Thông tin cũ đã thay đổi" data-old-snippet="${esc(f.oldVal)}" data-new-snippet="${esc(f.newVal)}" data-note="${esc("Đã thay đổi tại " + docCode(newDoc))}">${esc(f.oldVal)}</del>` : esc(f.oldVal)}</td>
          <td style="width:39%;">${newCell}</td>
        </tr>`;
      })
      .join("");

    let html = `<div class="cmp-clause-card">
      <div class="cmp-clause-head">
        <div>
          <strong>📊 Bảng đối chiếu Thuộc tính &amp; Hiệu lực</strong>
          <span style="font-size:0.8rem;color:var(--ink-muted);margin-left:8px;">(Rê chuột lên vùng bôi vàng để xem văn bản thay thế · Bấm để nhảy thẳng đến văn bản)</span>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn btn-gold btn-sm" id="cmpExportDocxBtn">📝 Xuất Word (.docx)</button>
          <button type="button" class="btn btn-outline btn-sm" data-doc-key="${esc(oldDoc.key)}">📄 Mở ${esc(docCode(oldDoc))}</button>
          <button type="button" class="btn btn-primary btn-sm" data-doc-key="${esc(newDoc.key)}">📄 Mở ${esc(docCode(newDoc))}</button>
        </div>
      </div>
      <div class="table-wrap" style="border:none;border-radius:0;">
        <table class="data-table">
          <thead>
            <tr>
              <th>Tiêu chí</th>
              <th>Văn bản cũ (${esc(docCode(oldDoc))})</th>
              <th>Văn bản mới (${esc(docCode(newDoc))})</th>
            </tr>
          </thead>
          <tbody>${metaRowsHtml || `<tr><td colspan="3" style="text-align:center;color:var(--ink-muted);">Không có thay đổi thuộc tính.</td></tr>`}</tbody>
        </table>
      </div>
    </div>`;

    // Render Clause-by-Clause Diff if articles exist
    if (aligned.length) {
      const visiblePairs = STATE.cmpMode === "changes" ? aligned.filter((p) => p.status !== "unchanged") : aligned;
      html += `<div style="margin:16px 0 10px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
        <h3 style="margin:0;font-family:var(--ff-serif);font-size:1.12rem;">⚖️ Đối chiếu chi tiết từng Điều khoản (Thuật toán LCS + Khớp đổi số Điều)</h3>
        <span class="badge badge-verify">Hiển thị ${visiblePairs.length} / ${aligned.length} điều khoản</span>
      </div>`;

      if (!visiblePairs.length) {
        html += `<div class="panel-box">Không có sự khác biệt ở các điều khoản cốt lõi giữa 2 văn bản này.</div>`;
      } else {
        html += visiblePairs
          .map((p) => {
            const stBadge =
              p.status === "modified"
                ? `<span class="badge badge-upcoming">✏️ Sửa đổi (${p.diff.stats.changePct}%)</span>`
                : p.status === "added"
                ? `<span class="badge badge-active">✨ Điều khoản bổ sung mới</span>`
                : p.status === "removed"
                ? `<span class="badge badge-expired">🗑️ Bãi bỏ / Không còn trong VB mới</span>`
                : `<span class="badge badge-verify">✓ Giữ nguyên</span>`;

            const renumberedNote =
              p.oldArt && p.newArt && String(p.oldArt.so) !== String(p.newArt.so)
                ? `<span class="badge badge-vbhn">🔀 Đổi số điều: Điều ${esc(p.oldArt.so)} → Điều ${esc(p.newArt.so)}</span>`
                : "";

            const oldTenClean = p.oldArt ? cleanFn(p.oldArt.ten || "") : "";
            const newTenClean = p.newArt ? cleanFn(p.newArt.ten || "") : "";
            const headTitle =
              p.oldArt && p.newArt
                ? `Điều ${esc(p.oldArt.so)} (cũ) ↔ Điều ${esc(p.newArt.so)} (mới): ${esc(newTenClean || oldTenClean)}`
                : p.newArt
                ? `Điều ${esc(p.newArt.so)} (Bổ sung mới): ${esc(newTenClean)}`
                : `Điều ${esc(p.oldArt.so)} (Bị bãi bỏ): ${esc(oldTenClean)}`;

            const diffOpts = {
              oldDoc,
              newDoc,
              oldArtSo: p.oldArt?.so || "",
              newArtSo: p.newArt?.so || "",
              allDocs: MASTER.docs || [],
              lookup: DOC_LOOKUP,
              changeNote:
                p.oldArt && p.newArt
                  ? `${docCode(newDoc)} (Điều ${p.newArt.so}) sửa đổi, thay thế Điều ${p.oldArt.so} của ${docCode(oldDoc)}`
                  : p.newArt
                  ? `Quy định mới bổ sung tại Điều ${p.newArt.so} của ${docCode(newDoc)}`
                  : `Điều ${p.oldArt.so} của ${docCode(oldDoc)} không còn hiệu lực theo ${docCode(newDoc)}`,
            };

            let bodyHtml = "";
            if (STATE.cmpMode === "unified") {
              const uniHtml = LEGAL_DIFF.renderDiffOpsHtml(p.diff.ops, { ...diffOpts, side: "unified" }).replace(/\n/g, "<br>");
              bodyHtml = `<div class="cmp-unified">${uniHtml}</div>`;
            } else {
              const oldHtml = p.oldArt
                ? LEGAL_DIFF.renderDiffOpsHtml(p.diff.ops, { ...diffOpts, side: "old" }).replace(/\n/g, "<br>")
                : `<em style="color:var(--ink-muted);">— Không có quy định tương ứng trong ${esc(docCode(oldDoc))} —</em>`;
              const newHtml = p.newArt
                ? LEGAL_DIFF.renderDiffOpsHtml(p.diff.ops, { ...diffOpts, side: "new" }).replace(/\n/g, "<br>")
                : `<em style="color:var(--ink-muted);">— Đã bị bãi bỏ / không tiếp tục quy định tại ${esc(docCode(newDoc))} —</em>`;

              bodyHtml = `<div class="cmp-split">
                <div class="cmp-col cmp-col-old">
                  <div class="cmp-col-label">
                    <span>📜 ${esc(docCode(oldDoc))}${p.oldArt ? ` · Điều ${esc(p.oldArt.so)}` : ""}</span>
                    ${p.oldArt ? `<button type="button" class="btn btn-outline btn-sm" style="padding:1px 7px;font-size:0.72rem;" data-doc-key="${esc(oldDoc.key)}">Mở VB cũ</button>` : ""}
                  </div>
                  ${p.oldArt ? `<div style="font-weight:700;margin-bottom:5px;">${esc(oldTenClean)}</div>` : ""}
                  <div>${oldHtml}</div>
                </div>
                <div class="cmp-col cmp-col-new">
                  <div class="cmp-col-label">
                    <span>✨ ${esc(docCode(newDoc))}${p.newArt ? ` · Điều ${esc(p.newArt.so)}` : ""}</span>
                    ${p.newArt ? `<button type="button" class="btn btn-outline btn-sm" style="padding:1px 7px;font-size:0.72rem;" data-doc-key="${esc(newDoc.key)}">Mở VB mới</button>` : ""}
                  </div>
                  ${p.newArt ? `<div style="font-weight:700;margin-bottom:5px;">${esc(newTenClean)}</div>` : ""}
                  <div>${newHtml}</div>
                </div>
              </div>`;
            }

            return `<div class="cmp-clause-card">
              <div class="cmp-clause-head">
                <div style="font-weight:700;font-family:var(--ff-serif);font-size:0.98rem;">${headTitle}</div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">${stBadge} ${renumberedNote}</div>
              </div>
              ${bodyHtml}
            </div>`;
          })
          .join("");
      }
    }

    // Always render Summary / Scope / Transition LCS Diff (works for all 114 x 114 pairs)
    const sumOpts = {
      oldDoc,
      newDoc,
      allDocs: MASTER.docs || [],
      lookup: DOC_LOOKUP,
      changeNote: `Đối chiếu phạm vi điều chỉnh & quy định chuyển tiếp giữa ${docCode(oldDoc)} và ${docCode(newDoc)}`,
    };
    const sumBodyHtml =
      STATE.cmpMode === "unified"
        ? `<div class="cmp-unified">${LEGAL_DIFF.renderDiffOpsHtml(summaryDiff.ops, { ...sumOpts, side: "unified" }).replace(/\n/g, "<br>")}</div>`
        : `<div class="cmp-split">
            <div class="cmp-col cmp-col-old">
              <div class="cmp-col-label"><span>📜 Trích yếu &amp; Phạm vi (${esc(docCode(oldDoc))})</span></div>
              <div>${LEGAL_DIFF.renderDiffOpsHtml(summaryDiff.ops, { ...sumOpts, side: "old" }).replace(/\n/g, "<br>")}</div>
            </div>
            <div class="cmp-col cmp-col-new">
              <div class="cmp-col-label"><span>✨ Trích yếu &amp; Phạm vi (${esc(docCode(newDoc))})</span></div>
              <div>${LEGAL_DIFF.renderDiffOpsHtml(summaryDiff.ops, { ...sumOpts, side: "new" }).replace(/\n/g, "<br>")}</div>
            </div>
          </div>`;

    html += `<div class="cmp-clause-card">
      <div class="cmp-clause-head">
        <div><strong>📌 Đối chiếu Trích yếu, Phạm vi điều chỉnh &amp; Quy định chuyển tiếp</strong></div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <span class="badge badge-upcoming">Thay đổi ${summaryDiff.stats.changePct}%</span>
          ${!aligned.length ? `<a href="${esc(tvplUrl(newDoc))}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">📚 Xem toàn văn trên TVPL ↗</a>` : ""}
        </div>
      </div>
      ${sumBodyHtml}
    </div>`;

    diffBox.innerHTML = html;
    bindDocCards(diffBox);
    document.getElementById("cmpExportDocxBtn")?.addEventListener("click", () => {
      if (!window.DOCX_EXPORT) return toast("Chưa nạp bộ xuất Word.");
      window.DOCX_EXPORT.exportCompareDocx({
        oldDoc,
        newDoc,
        oldCode: docCode(oldDoc),
        newCode: docCode(newDoc),
        oldSt,
        newSt,
        aligned,
        summaryDiff,
        relDesc,
        refDateFmt: fmtDate(STATE.refDate),
        fmtDateFn: fmtDate,
      });
      toast("Đã xuất file Word (.docx) Bảng đối chiếu chuẩn NĐ 30/2020/NĐ-CP.");
    });

    // 5. Related Currently-Active Documents Panel (Graph + TF-IDF)
    if (relBox) {
      const related = LEGAL_DIFF.findRelatedDocs(newDoc, MASTER.docs || [], computeStatus, 8);
      relBox.innerHTML = related.length
        ? related
            .map((item) => {
              const rd = item.doc;
              const rst = item.status;
              return `<article class="doc-card">
                <div class="doc-card-head">
                  <div class="doc-code">${esc(docCode(rd))}</div>
                  <span class="badge ${item.isDirect ? "badge-upcoming" : "badge-verify"}">${esc(item.relationLabel)} · ${item.similarity}%</span>
                </div>
                <div class="doc-title">${esc(rd.ten_ngan || rd.trich_yeu)}</div>
                <div style="display:flex;gap:5px;flex-wrap:wrap;">
                  ${pillarBadge(rd.pillar)}
                  <span class="badge ${rst.cls}">${esc(rst.label)}</span>
                </div>
                ${item.relationReason ? `<div style="font-size:0.8rem;color:var(--ink-2);"><em>${esc(item.relationReason)}</em></div>` : ""}
                <div class="doc-meta">
                  <span>Ban hành: ${fmtDate(rd.ngay_ban_hanh)}</span>
                  <span>Hiệu lực: ${fmtDate(rd.ngay_hieu_luc)}</span>
                </div>
                <div style="display:flex;gap:7px;flex-wrap:wrap;margin-top:6px;">
                  <button type="button" class="btn btn-primary btn-sm" data-rel-cmp="${esc(rd.key)}">⚖️ So sánh với ${esc(docCode(newDoc))}</button>
                  <button type="button" class="btn btn-outline btn-sm" data-doc-key="${esc(rd.key)}">Xem chi tiết</button>
                </div>
              </article>`;
            })
            .join("")
        : `<div class="panel-box" style="grid-column:1/-1;">Chưa tìm thấy văn bản liên quan.</div>`;

      bindDocCards(relBox);
      relBox.querySelectorAll("[data-rel-cmp]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          STATE.cmpOld = btn.dataset.relCmp;
          STATE.cmpNew = newDoc.key;
          renderCompareView();
          window.scrollTo({ top: 0, behavior: "smooth" });
        });
      });
    }
  }

  function runCustomTextCompare() {
    const oldTxt = document.getElementById("cmpCustomOld")?.value || "";
    const newTxt = document.getElementById("cmpCustomNew")?.value || "";
    const out = document.getElementById("cmpCustomOutput");
    if (!out || !LEGAL_DIFF) return;
    if (!oldTxt.trim() && !newTxt.trim()) {
      out.innerHTML = `<div style="color:var(--ink-muted);font-size:0.85rem;">Hãy dán 2 đoạn điều khoản cũ và mới để hệ thống phân tích khác biệt.</div>`;
      return;
    }
    const diff = LEGAL_DIFF.diffTokens(oldTxt, newTxt);
    const opts = { oldDoc: null, newDoc: null, allDocs: MASTER.docs || [], lookup: DOC_LOOKUP, changeNote: "So sánh trực tiếp 2 đoạn điều khoản" };
    const oldHtml = LEGAL_DIFF.renderDiffOpsHtml(diff.ops, { ...opts, side: "old" }).replace(/\n/g, "<br>");
    const newHtml = LEGAL_DIFF.renderDiffOpsHtml(diff.ops, { ...opts, side: "new" }).replace(/\n/g, "<br>");
    out.innerHTML = `<div class="cmp-clause-card" style="margin-bottom:0;">
      <div class="cmp-clause-head">
        <strong>Kết quả đối chiếu tự do</strong>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <span class="badge badge-upcoming">Thay đổi ${diff.stats.changePct}%</span>
          <span class="badge badge-verify">Sửa: ${diff.stats.replaced} · Thêm: ${diff.stats.added} · Bỏ: ${diff.stats.removed}</span>
        </div>
      </div>
      <div class="cmp-split">
        <div class="cmp-col cmp-col-old"><div class="cmp-col-label"><span>Đoạn cũ</span></div><div>${oldHtml}</div></div>
        <div class="cmp-col cmp-col-new"><div class="cmp-col-label"><span>Đoạn mới (bôi vàng điểm sửa/thêm)</span></div><div>${newHtml}</div></div>
      </div>
    </div>`;
  }

  /* -------------------- TVPL FLOATING HOVER POPOVER & CLICK-TO-JUMP -------------------- */
  let _popHideTimer = null;
  let _popActiveEl = null;
  let _lastTouchEl = null;

  function hideLegalPopover() {
    clearTimeout(_popHideTimer);
    const pop = document.getElementById("legalPopover");
    if (pop) {
      pop.classList.remove("open");
      pop.setAttribute("aria-hidden", "true");
    }
    _popActiveEl = null;
  }

  function positionLegalPopover(anchorEl, popEl) {
    const rect = anchorEl.getBoundingClientRect();
    const popW = Math.min(390, window.innerWidth - 24);
    popEl.style.width = `${popW}px`;
    // Render temporarily offscreen to measure real height
    popEl.style.left = "-9999px";
    popEl.style.top = "-9999px";
    popEl.classList.add("open");
    const popH = popEl.offsetHeight || 220;

    let left = rect.left + rect.width / 2 - popW / 2;
    left = Math.max(12, Math.min(left, window.innerWidth - popW - 12));

    let top = rect.bottom + 8;
    if (top + popH > window.innerHeight - 12) {
      top = Math.max(12, rect.top - popH - 8);
    }

    popEl.style.left = `${Math.round(left)}px`;
    popEl.style.top = `${Math.round(top)}px`;
  }

  function showLegalPopover(el) {
    const pop = document.getElementById("legalPopover");
    if (!pop || !el) return;
    const targetKey = el.dataset.targetKey || "";
    const sourceKey = el.dataset.sourceKey || "";
    const targetRole = el.dataset.targetRole || "";
    const amendKey = el.dataset.amendKey || "";
    const cmpOld = el.dataset.cmpOld || (targetRole === "old" ? targetKey : sourceKey);
    const cmpNew = el.dataset.cmpNew || (targetRole === "old" ? sourceKey : targetKey);
    const changeType = el.dataset.changeType || "Nội dung liên quan / thay đổi";
    const oldSnip = el.dataset.oldSnippet || "";
    const newSnip = el.dataset.newSnippet || "";
    const note = el.dataset.note || "";
    const targetDoc = targetKey ? DOC_MAP.get(targetKey) : null;
    const amendDoc = amendKey && amendKey !== targetKey && amendKey !== sourceKey ? DOC_MAP.get(amendKey) : null;

    if (!targetDoc && !oldSnip && !newSnip && !note) return;

    clearTimeout(_popHideTimer);
    _popActiveEl = el;

    const st = targetDoc ? computeStatus(targetDoc) : null;
    const isOldTarget = targetRole === "old";
    const roleBanner =
      targetDoc && isOldTarget
        ? `<div class="legal-pop-role">📜 Văn bản gốc được sửa đổi / thay thế:</div>`
        : targetDoc && targetRole === "new"
        ? `<div class="legal-pop-role">✨ Văn bản thay thế / sửa đổi mới:</div>`
        : "";

    const oldLabel = isOldTarget && targetDoc ? `Nội dung cũ (${docCode(targetDoc)})` : "Nội dung cũ";
    const newLabel = isOldTarget ? "Nội dung mới sau sửa đổi" : "Nội dung mới thay thế";

    const snippetHtml =
      oldSnip || newSnip
        ? `<div class="legal-pop-snippet">
            ${oldSnip ? `<div class="legal-pop-old"><span class="legal-pop-tag">− ${esc(oldLabel)}:</span> <span style="text-decoration:line-through;">${esc(oldSnip)}</span></div>` : ""}
            ${newSnip ? `<div class="legal-pop-new"><span class="legal-pop-tag">+ ${esc(newLabel)}:</span> ${esc(newSnip)}</div>` : ""}
          </div>`
        : "";

    const jumpBtnText =
      targetDoc && isOldTarget
        ? `→ Xem ${docCode(targetDoc)}`
        : targetDoc && targetRole === "new"
        ? `→ Nhảy tới ${docCode(targetDoc)}`
        : "→ Nhảy tới văn bản này";

    const canCmp = Boolean(cmpOld && cmpNew && cmpOld !== cmpNew && DOC_MAP.has(cmpOld) && DOC_MAP.has(cmpNew));

    pop.innerHTML = `
      <div class="legal-pop-head">
        <span class="badge badge-upcoming">${esc(changeType)}</span>
        ${st ? `<span class="badge ${st.cls}">${esc(st.label)}</span>` : ""}
      </div>
      ${roleBanner}
      ${
        targetDoc
          ? `<div class="legal-pop-title" data-pop-jump="${esc(targetDoc.key)}">${esc(docCode(targetDoc))} — ${esc(targetDoc.ten_ngan || targetDoc.trich_yeu)}</div>
             <div style="font-size:0.78rem;color:var(--ink-muted);margin-bottom:5px;">
               Ban hành: ${fmtDate(targetDoc.ngay_ban_hanh)} · Hiệu lực: <strong>${fmtDate(targetDoc.ngay_hieu_luc)}</strong>${targetDoc.co_quan ? ` · ${esc(targetDoc.co_quan)}` : ""}
             </div>`
          : ""
      }
      ${snippetHtml}
      ${note ? `<div class="legal-pop-note"><strong>Căn cứ:</strong> ${esc(note)}</div>` : ""}
      ${
        targetDoc || amendDoc
          ? `<div class="legal-pop-actions">
              ${targetDoc ? `<button type="button" class="btn btn-primary btn-sm" data-pop-jump="${esc(targetDoc.key)}">${esc(jumpBtnText)}</button>` : ""}
              ${amendDoc ? `<button type="button" class="btn btn-gold btn-sm" data-pop-jump="${esc(amendDoc.key)}">→ Xem ${esc(docCode(amendDoc))}</button>` : ""}
              ${canCmp ? `<button type="button" class="btn btn-outline btn-sm" data-pop-cmp-old="${esc(cmpOld)}" data-pop-cmp-new="${esc(cmpNew)}">⚖️ So sánh 2 văn bản</button>` : ""}
            </div>`
          : ""
      }
    `;

    pop.setAttribute("aria-hidden", "false");
    positionLegalPopover(el, pop);

    pop.querySelectorAll("[data-pop-jump]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const k = btn.dataset.popJump;
        hideLegalPopover();
        if (k && DOC_MAP.has(k)) openDocDrawer(k);
      });
    });
    pop.querySelectorAll("[data-pop-cmp-new]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const ok = btn.dataset.popCmpOld;
        const nk = btn.dataset.popCmpNew;
        hideLegalPopover();
        openCompare(ok, nk);
      });
    });
  }

  function initLegalPopover() {
    const pop = document.getElementById("legalPopover");
    if (!pop) return;

    const matchEl = (target) => target && target.closest ? target.closest("mark.legal-hl[data-target-key], del.legal-del[data-target-key]") : null;

    document.addEventListener("mouseover", (e) => {
      const el = matchEl(e.target);
      if (el) {
        if (_popActiveEl !== el) showLegalPopover(el);
        else clearTimeout(_popHideTimer);
      }
    });

    document.addEventListener("focusin", (e) => {
      const el = matchEl(e.target);
      if (el) showLegalPopover(el);
    });

    document.addEventListener("mouseout", (e) => {
      const el = matchEl(e.target);
      if (el) {
        const to = e.relatedTarget;
        if (to && (pop.contains(to) || el.contains(to))) return;
        clearTimeout(_popHideTimer);
        _popHideTimer = setTimeout(hideLegalPopover, 200);
      }
    });

    pop.addEventListener("mouseenter", () => clearTimeout(_popHideTimer));
    pop.addEventListener("mouseleave", () => {
      clearTimeout(_popHideTimer);
      _popHideTimer = setTimeout(hideLegalPopover, 180);
    });

    // Click trực tiếp vào vùng bôi vàng -> nhảy đến văn bản thay thế / liên quan
    document.addEventListener("click", (e) => {
      const el = matchEl(e.target);
      if (el) {
        e.preventDefault();
        e.stopPropagation();
        const targetKey = el.dataset.targetKey || "";
        const isTouch = window.matchMedia && window.matchMedia("(hover: none)").matches;
        if (isTouch && _lastTouchEl !== el) {
          _lastTouchEl = el;
          showLegalPopover(el);
          return;
        }
        _lastTouchEl = null;
        hideLegalPopover();
        if (targetKey && DOC_MAP.has(targetKey)) {
          openDocDrawer(targetKey);
        }
        return;
      }
      if (!pop.contains(e.target)) {
        _lastTouchEl = null;
        hideLegalPopover();
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        const el = matchEl(document.activeElement);
        if (el && el.dataset.targetKey && DOC_MAP.has(el.dataset.targetKey)) {
          e.preventDefault();
          hideLegalPopover();
          openDocDrawer(el.dataset.targetKey);
        }
      }
    });

    window.addEventListener("scroll", () => {
      if (_popActiveEl && pop.classList.contains("open")) {
        positionLegalPopover(_popActiveEl, pop);
      }
    }, { passive: true });
  }

  /* ==================== 4. TRỢ LÝ HỒ SƠ & 2 CÔNG CỤ TÍNH ==================== */
  function renderAdvisorView() {
    const sel = document.getElementById("advTopic");
    if (sel && !sel.options.length) {
      sel.innerHTML = (MASTER.case_topics || [])
        .map((t) => `<option value="${esc(t.id)}">${esc(t.title || t.name)}</option>`)
        .join("");
    }
    updateAdvisorOutput();
    updateIrrigationServiceCalc();
    updateCorridorCalc();
    updateDamSafetyCalc();
    if (window.LEGAL_TOOLS?.updateVphcPro) {
      window.LEGAL_TOOLS.updateVphcPro();
    } else {
      populatePenaltyActs();
      updatePenaltyCalc();
    }
    updateLandFeeCalc();
    renderTracker();

    const c9 = document.getElementById("check9List");
    if (c9 && !c9.children.length) {
      c9.innerHTML = (MASTER.check_9_steps || [])
        .map((s) => `<div style="padding:8px 11px;border-radius:8px;background:var(--bg-surface-2);font-size:0.86rem;">${esc(s)}</div>`)
        .join("");
    }
    const lc = document.getElementById("localChecklist");
    if (lc && !lc.children.length) {
      lc.innerHTML = (MASTER.local_checklist || [])
        .map(
          (s) => `<label style="display:flex;gap:8px;align-items:flex-start;padding:7px 10px;border-radius:8px;border:1px solid var(--border);font-size:0.85rem;cursor:pointer;">
            <input type="checkbox" style="margin-top:3px;"> <span>${esc(s)}</span>
          </label>`
        )
        .join("");
    }
  }

  function updateAdvisorOutput() {
    const topicId = document.getElementById("advTopic")?.value;
    const stage = document.getElementById("advStage")?.value || "new";
    const dateVal = document.getElementById("advDate")?.value || STATE.refDate;
    const topic = (MASTER.case_topics || []).find((t) => t.id === topicId) || (MASTER.case_topics || [])[0];
    const out = document.getElementById("advisorResult");
    if (!topic || !out) return;

    const isAfter = topic.cutoff && dateVal >= topic.cutoff;
    const guidance = isAfter ? topic.after : topic.before;
    const stageNote =
      stage === "submitted"
        ? "Hồ sơ đã tiếp nhận trước mốc: áp dụng điều khoản chuyển tiếp giải quyết theo quy định tại thời điểm tiếp nhận (trừ trường hợp có lợi hơn cho người dân/doanh nghiệp)."
        : stage === "approved"
        ? "Hồ sơ đã phê duyệt trước mốc: tiếp tục thực hiện theo quyết định đã duyệt; chỉ áp quy định mới khi điều chỉnh nội dung cốt lõi."
        : stage === "adjusted"
        ? "Điều chỉnh hồ sơ/dự toán sau mốc: phần điều chỉnh phải tuân thủ quy định có hiệu lực tại ngày phê duyệt điều chỉnh."
        : "Hồ sơ lập mới: áp dụng đầy đủ quy định hiện hành tại ngày nộp hồ sơ.";

    const docBtns = (topic.docs || [])
      .map((k) => {
        const d = DOC_MAP.get(k);
        return d ? `<button type="button" class="btn btn-outline btn-sm" data-doc-key="${esc(k)}">${esc(docCode(d))}</button>` : "";
      })
      .join("");

    out.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
        <h4 style="margin:0;">${esc(topic.title || topic.name)}</h4>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${pillarBadge(topic.pillar)}
          <span class="badge ${isAfter ? "badge-upcoming" : "badge-active"}">Đối chiếu: ${fmtDate(dateVal)} (Cắt mốc: ${fmtDate(topic.cutoff)})</span>
        </div>
      </div>
      <div style="padding:9px 12px;border-radius:9px;background:var(--accent-gold-soft);font-size:0.86rem;font-weight:600;margin-bottom:10px;">
        ⚡ ${esc(stageNote)}
      </div>
      <div class="advisor-grid">
        <div class="advisor-col">
          <strong style="color:var(--accent-forest);display:block;margin-bottom:4px;">📌 Trước mốc ${fmtDate(topic.cutoff)}</strong>
          <div>${esc(topic.before)}</div>
        </div>
        <div class="advisor-col">
          <strong style="color:var(--accent-brand);display:block;margin-bottom:4px;">🚀 Từ mốc ${fmtDate(topic.cutoff)}</strong>
          <div>${esc(topic.after)}</div>
        </div>
      </div>
      <div style="font-size:0.86rem;margin-bottom:8px;"><strong>Khuyến nghị áp dụng hiện tại:</strong> ${esc(guidance)}</div>
      <div style="font-weight:700;font-size:0.85rem;margin-bottom:5px;">Danh mục kiểm tra nhanh:</div>
      <ul style="margin:0 0 10px;padding-left:18px;font-size:0.85rem;line-height:1.55;">
        ${(topic.checklist || []).map((c) => `<li>${esc(c)}</li>`).join("")}
      </ul>
      <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:space-between;">
        <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">${docBtns ? `<span style="font-size:0.8rem;font-weight:700;color:var(--ink-muted);">Văn bản gốc:</span>${docBtns}` : ""}</div>
        <button type="button" class="btn btn-gold btn-sm" id="advExportDocxBtn">📝 Xuất Phiếu thẩm định (.docx)</button>
      </div>
    `;

    bindDocCards(out);
    document.getElementById("advExportDocxBtn")?.addEventListener("click", () => {
      if (!window.DOCX_EXPORT) return toast("Chưa nạp bộ xuất Word.");
      const refDocs = (topic.docs || []).map((k) => DOC_MAP.get(k)).filter(Boolean);
      window.DOCX_EXPORT.exportAdvisorDocx({
        topic,
        stageNote,
        dateFmt: fmtDate(dateVal),
        cutoffFmt: fmtDate(topic.cutoff),
        guidance,
        docs: refDocs,
        refDateFmt: fmtDate(STATE.refDate),
      });
      toast("Đã xuất Phiếu thẩm định căn cứ pháp lý (.docx) chuẩn NĐ 30/2020/NĐ-CP.");
    });
  }

  // CÔNG CỤ 1: Tính Giá sản phẩm, dịch vụ công ích thủy lợi (NĐ 115/2026/NĐ-CP thay NĐ 96/2018 & QĐ 1477/QĐ-BTC)
  function updateIrrigationServiceCalc() {
    const out = document.getElementById("calcServiceOutput");
    if (!out) return;
    const method = document.getElementById("calcMethod")?.value || "gravity";
    const region = document.getElementById("calcRegion")?.value || "delta_north";
    const scope = parseFloat(document.getElementById("calcScope")?.value || "1") || 1;
    const crop = parseFloat(document.getElementById("calcCrop")?.value || "1") || 1;
    const area = Math.max(0, parseFloat(document.getElementById("calcArea")?.value || "0") || 0);
    const seasons = Math.max(1, parseInt(document.getElementById("calcSeasons")?.value || "2", 10) || 1);

    const BASE_RATES = {
      mountain: { pump: 1811000, gravity: 1267000, hybrid: 1539000 },
      delta_north: { pump: 1629000, gravity: 1140000, hybrid: 1385000 },
      central: { pump: 1413000, gravity: 989000, hybrid: 1201000 },
      south: { pump: 1264000, gravity: 885000, hybrid: 1074000 },
    };

    const baseRate = (BASE_RATES[region] || BASE_RATES.delta_north)[method] || 1140000;
    const unitRate = baseRate * scope * crop;
    const totalPerSeason = unitRate * area;
    const totalPerYear = totalPerSeason * seasons;

    out.innerHTML = `
      <div class="calc-kpi">
        <strong>${fmtMoney(unitRate)}</strong>
        <span>Đơn giá áp dụng / ha / vụ (gốc ${fmtMoney(baseRate)} × ${scope} × ${crop})</span>
      </div>
      <div class="calc-kpi">
        <strong>${fmtMoney(totalPerSeason)}</strong>
        <span>Tổng kinh phí 01 vụ (${area} ha)</span>
      </div>
      <div class="calc-kpi">
        <strong style="color:var(--accent-land);">${fmtMoney(totalPerYear)}</strong>
        <span>Tổng dự toán cả năm (${seasons} vụ)</span>
      </div>
    `;
  }

  // CÔNG CỤ 2: Tra cứu Hành lang bảo vệ công trình thủy lợi (Điều 40 Luật Thủy lợi)
  function updateCorridorCalc() {
    const out = document.getElementById("calcCorridorOutput");
    if (!out) return;
    const type = document.getElementById("corridorType")?.value || "dam_2";
    const dist = Math.max(0, parseFloat(document.getElementById("corridorDist")?.value || "0") || 0);
    const lining = document.getElementById("corridorLining")?.value || "earth";

    const RULES = {
      dam_special: { min: 300, noObstacle: 100, label: "Đập cấp Đặc biệt", ref: "Điểm a Khoản 2 Điều 40 Luật Thủy lợi" },
      dam_1: { min: 200, noObstacle: 50, label: "Đập cấp I", ref: "Điểm b Khoản 2 Điều 40 Luật Thủy lợi" },
      dam_2: { min: 100, noObstacle: 30, label: "Đập cấp II", ref: "Điểm c Khoản 2 Điều 40 Luật Thủy lợi" },
      dam_3: { min: 50, noObstacle: 20, label: "Đập cấp III", ref: "Điểm d Khoản 2 Điều 40 Luật Thủy lợi" },
      dam_4: { min: 20, noObstacle: 10, label: "Đập cấp IV", ref: "Điểm đ Khoản 2 Điều 40 Luật Thủy lợi" },
      canal_large: { min: lining === "earth" ? 5 : 3, noObstacle: 0, label: `Kênh Q > 10 m³/s (${lining === "earth" ? "kênh đất" : "kênh kiên cố"})`, ref: "Điểm b Khoản 4 Điều 40 Luật Thủy lợi" },
      canal_med: { min: lining === "earth" ? 3 : 2, noObstacle: 0, label: `Kênh Q = 2–10 m³/s (${lining === "earth" ? "kênh đất" : "kênh kiên cố"})`, ref: "Điểm a Khoản 4 Điều 40 Luật Thủy lợi" },
      sluice: { min: 50, noObstacle: 0, label: "Cống trên sông (mỗi phía từ phần xây đúc cuối cùng)", ref: "Khoản 5 Điều 40 Luật Thủy lợi" },
      reservoir: { min: 0, noObstacle: 0, label: "Lòng hồ chứa nước (từ đường biên cao trình đỉnh đập trở xuống)", ref: "Khoản 3 Điều 40 Luật Thủy lợi" },
    };

    const r = RULES[type] || RULES.dam_2;
    let verdict = "";
    let badgeCls = "badge-active";
    if (type === "reservoir") {
      verdict = "Xác định theo cao trình đỉnh đập trở xuống phía lòng hồ — mọi hoạt động xây dựng, nuôi trồng, bến bãi đều phải xin phép Điều 44.";
      badgeCls = "badge-upcoming";
    } else if (r.noObstacle > 0 && dist < r.noObstacle) {
      verdict = `NẰM TRONG VÙNG CẤM VẬT CẢN (${dist}m < ${r.noObstacle}m): Tuyệt đối không được xây dựng công trình, trồng cây lâu năm, cản trở kiểm tra/ứng cứu đập.`;
      badgeCls = "badge-expired";
    } else if (dist < r.min) {
      verdict = `NẰM TRONG HÀNH LANG BẢO VỆ (${dist}m < ${r.min}m): Bắt buộc xin Giấy phép hoạt động trong phạm vi bảo vệ công trình thủy lợi theo Điều 44 & NĐ 40/2023/NĐ-CP.`;
      badgeCls = "badge-upcoming";
    } else {
      verdict = `NGOÀI PHẠM VI VÙNG PHỤ CẬN TỐI THIỂU (${dist}m ≥ ${r.min}m): Vẫn cần kiểm tra quy định cụ thể của UBND tỉnh và mốc chỉ giới thực địa (TT 05/2018).`;
      badgeCls = "badge-active";
    }

    out.innerHTML = `<div style="grid-column:1/-1;display:grid;gap:8px;padding:13px 15px;border-radius:10px;background:var(--bg-surface-2);border:1px solid var(--border);">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
        <strong>${esc(r.label)}</strong>
        <span class="badge ${badgeCls}">${type === "reservoir" ? "Theo cao trình đỉnh đập" : `Hành lang tối thiểu: ${r.min} m`}</span>
      </div>
      ${r.noObstacle > 0 ? `<div style="font-size:0.85rem;">Vùng không có vật cản sát chân đập: <strong>tối thiểu ${r.noObstacle} m</strong></div>` : ""}
      <div style="font-size:0.88rem;line-height:1.55;font-weight:600;">${esc(verdict)}</div>
      <div style="font-size:0.78rem;color:var(--ink-muted);">Căn cứ: ${esc(r.ref)} · Chế tài lấn chiếm: NĐ 03/2022/NĐ-CP &amp; NĐ 183/2026/NĐ-CP.</div>
    </div>`;
  }

  // CÔNG CỤ 3: Phân cấp Đập, Hồ chứa nước & Chu kỳ Kiểm định An toàn đập (Điều 3 & Điều 18 VBHN 118/2026)
  function updateDamSafetyCalc() {
    const out = document.getElementById("calcDamOutput");
    if (!out) return;
    const h = Math.max(0, parseFloat(document.getElementById("damHeight")?.value || "0") || 0);
    const w = Math.max(0, parseFloat(document.getElementById("damVolume")?.value || "0") || 0);
    const isSec = document.getElementById("damSecurity")?.value === "yes";
    const lastYr = parseInt(document.getElementById("damLastInspect")?.value || "2022", 10) || 2022;
    const curYr = parseInt(String(STATE.refDate || "2026-12-21").slice(0, 4), 10) || 2026;

    let clsName = "";
    let qcvnGrade = "";
    let authority = "";
    let cycleYears = 0;
    let badgeCls = "badge-active";
    let docsReq = "";

    if (isSec || h >= 100 || w >= 1000) {
      clsName = "Đập, hồ chứa quan trọng đặc biệt";
      qcvnGrade = "Cấp Đặc biệt (QCVN 04-05:2022)";
      authority = "Bộ Nông nghiệp & Môi trường thẩm định/phê duyệt (Hội đồng tư vấn đánh giá an toàn đập TW)";
      cycleYears = 5;
      badgeCls = "badge-expired";
      docsReq = "Đăng ký an toàn đập, Quy trình vận hành, Phương án ứng phó khẩn cấp, Bản đồ ngập lụt hạ du, Quan trắc tự động (TCVN 14178:2024), Kiểm định 5 năm/lần (TCVN 13972:2024).";
    } else if (h >= 15 || w >= 3) {
      clsName = "Đập, hồ chứa nước LỚN";
      qcvnGrade = h >= 50 || w >= 100 ? "Cấp I / Cấp II (QCVN 04-05:2022)" : "Cấp II / Cấp III (QCVN 04-05:2022)";
      authority = "UBND cấp tỉnh (hoặc Bộ NN&MT nếu liên tỉnh) phê duyệt Quy trình vận hành & Phương án bảo vệ, ứng phó khẩn cấp";
      cycleYears = 5;
      badgeCls = "badge-upcoming";
      docsReq = "Đăng ký an toàn đập, Quy trình vận hành, Phương án bảo vệ đập, Phương án ứng phó tình huống khẩn cấp, Quan trắc đập, Kiểm định an toàn đập định kỳ 5 năm/lần.";
    } else if (h >= 10 || w >= 0.5) {
      clsName = "Đập, hồ chứa nước VỪA";
      qcvnGrade = "Cấp III / Cấp IV (QCVN 04-05:2022)";
      authority = "UBND cấp tỉnh phê duyệt (hoặc phân cấp cơ quan chuyên môn / UBND cấp cơ sở theo NĐ 402/2026)";
      cycleYears = 7;
      badgeCls = "badge-vbhn";
      docsReq = "Đăng ký an toàn đập, Phương án bảo vệ & ứng phó khẩn cấp, Quan trắc mực nước/thấm, Kiểm định an toàn đập định kỳ 7 năm/lần.";
    } else {
      clsName = "Đập, hồ chứa nước NHỎ";
      qcvnGrade = "Cấp IV (QCVN 04-05:2022)";
      authority = "UBND cấp xã / Tổ chức thủy lợi cơ sở quản lý, báo cáo Sở NN&MT định kỳ trước mùa mưa lũ";
      cycleYears = 0;
      badgeCls = "badge-active";
      docsReq = "Kê khai đăng ký an toàn đập, kiểm tra thường xuyên trước & sau mùa lũ (chỉ kiểm định đột xuất khi có dấu hiệu mất an toàn).";
    }

    const nextYr = cycleYears > 0 ? lastYr + cycleYears : null;
    const inspectStatus =
      cycleYears === 0
        ? "Không bắt buộc định kỳ (kiểm tra thường xuyên trước/sau mùa lũ)"
        : nextYr <= curYr
        ? `⚠️ ĐÃ ĐẾN / QUÁ HẠN KIỂM ĐỊNH (Hạn: năm ${nextYr} · Quá ${curYr - nextYr} năm)`
        : `Đến hạn kiểm định kế tiếp: năm ${nextYr} (còn ${nextYr - curYr} năm)`;

    out.innerHTML = `<div style="grid-column:1/-1;display:grid;gap:8px;padding:13px 15px;border-radius:10px;background:var(--bg-surface-2);border:1px solid var(--border);">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
        <strong style="font-size:0.95rem;color:var(--accent-water);">${esc(clsName)}</strong>
        <span class="badge ${badgeCls}">${esc(qcvnGrade)}</span>
      </div>
      <div style="font-size:0.85rem;"><strong>Chu kỳ kiểm định (Đ18):</strong> <span style="${nextYr && nextYr <= curYr ? "color:var(--accent-pccc);font-weight:700;" : "font-weight:700;"}">${esc(inspectStatus)}</span></div>
      <div style="font-size:0.84rem;color:var(--ink-2);"><strong>Thẩm quyền quản lý:</strong> ${esc(authority)}</div>
      <div style="font-size:0.82rem;color:var(--ink-2);"><strong>Hồ sơ bắt buộc:</strong> ${esc(docsReq)}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:2px;">
        <button type="button" class="btn btn-outline btn-sm" data-doc-key="118-2026-vbhn-nd-bnnmt">📄 Mở VBHN 118/2026</button>
        <button type="button" class="btn btn-outline btn-sm" data-doc-key="402-2026-nd-cp">📄 Mở NĐ 402/2026</button>
      </div>
    </div>`;
    bindDocCards(out);
  }

  // CÔNG CỤ 4: Tra cứu Khung Xử phạt VPHC Đất đai (NĐ 123/2024 & NĐ 281/2026) & Thủy lợi (NĐ 03/2022 & NĐ 183/2026)
  const PENALTY_MATRIX = {
    "thuy-loi": [
      {
        id: "tl_hlbv",
        name: "Xây dựng nhà ở, công trình, lấn chiếm trái phép trong hành lang bảo vệ công trình thủy lợi",
        ref: "Điều 24 NĐ 03/2022/NĐ-CP (sửa đổi tại NĐ 183/2026/NĐ-CP & VBHN 68/VBHN-BNNMT)",
        docKey: "vb-218249",
        ranges: [[3, 5], [10, 20], [20, 40], [40, 50]],
        auth: "Chủ tịch UBND cấp xã (đến 5 tr), Thanh tra NN&MT / Trưởng đoàn TT chuyên ngành, Chủ tịch UBND cấp tỉnh (đến mức tối đa 50 tr cá nhân / 100 tr tổ chức)",
        remedy: "Buộc tháo dỡ công trình xây dựng trái phép, di dời vật cản và khôi phục lại tình trạng ban đầu của phạm vi bảo vệ công trình thủy lợi.",
      },
      {
        id: "tl_dam",
        name: "Vi phạm quy định về vận hành hồ chứa, không lập/không thực hiện kiểm định an toàn đập định kỳ",
        ref: "Điều 27–28 NĐ 03/2022/NĐ-CP (sửa đổi tại NĐ 183/2026/NĐ-CP)",
        docKey: "vb-218249",
        ranges: [[5, 10], [15, 25], [25, 40], [40, 50]],
        auth: "Thanh tra chuyên ngành NN&MT, Chủ tịch UBND cấp tỉnh; Trường hợp gây sự cố nghiêm trọng chuyển cơ quan điều tra.",
        remedy: "Buộc lập, trình phê duyệt quy trình vận hành, thực hiện ngay kiểm định an toàn đập & khắc phục hư hỏng bảo đảm an toàn hạ du.",
      },
      {
        id: "tl_waste",
        name: "Xả nước thải trái phép (chưa có giấy phép hoặc vượt quy chuẩn) vào hệ thống công trình thủy lợi",
        ref: "Điều 26 NĐ 03/2022/NĐ-CP & Luật Thủy lợi 08/2017/QH14",
        docKey: "nd-03-2022-nd-cp",
        ranges: [[5, 10], [15, 30], [30, 45], [45, 50]],
        auth: "Thanh tra chuyên ngành NN&MT, Cảnh sát môi trường, Chủ tịch UBND cấp tỉnh.",
        remedy: "Buộc chấm dứt ngay hành vi xả thải trái phép, thực hiện các biện pháp khắc phục ô nhiễm nguồn nước trong công trình thủy lợi.",
      },
      {
        id: "tl_license",
        name: "Thực hiện hoạt động trong phạm vi bảo vệ công trình thủy lợi không có Giấy phép (hoặc sai nội dung GP)",
        ref: "Điều 25 NĐ 03/2022/NĐ-CP · Điều 44 Luật Thủy lợi · NĐ 40/2026/NĐ-CP",
        docKey: "40-2026-nd-cp",
        ranges: [[2, 5], [5, 15], [15, 30], [30, 50]],
        auth: "Chủ tịch UBND cấp xã, Thanh tra chuyên ngành NN&MT, Chủ tịch UBND cấp tỉnh.",
        remedy: "Buộc dừng hoạt động không phép, làm thủ tục xin cấp phép theo đúng thẩm quyền hoặc khôi phục nguyên trạng công trình.",
      },
      {
        id: "tl_damage",
        name: "Tự ý đào bới, phá hoại thân đập, kênh mương, cống, trạm bơm hoặc mốc chỉ giới công trình thủy lợi",
        ref: "Điều 23 NĐ 03/2022/NĐ-CP (hợp nhất tại 68/VBHN-BNNMT)",
        docKey: "vb-218495",
        ranges: [[3, 5], [10, 20], [20, 35], [35, 50]],
        auth: "Chủ tịch UBND các cấp, Thanh tra chuyên ngành NN&MT, Công an nhân dân.",
        remedy: "Buộc khôi phục lại nguyên trạng công trình, cắm lại mốc chỉ giới và bồi thường toàn bộ thiệt hại thực tế (nếu có).",
      },
    ],
    "dat-dai": [
      {
        id: "dd_lan_chiem",
        name: "Lấn đất, chiếm đất nông nghiệp / đất phi nông nghiệp / đất chưa sử dụng (không thuộc đất trồng lúa, đất rừng)",
        ref: "Điều 13 NĐ 123/2024/NĐ-CP (sửa đổi tại NĐ 281/2026/NĐ-CP & VBHN 73/2026)",
        docKey: "vbhn-73-2026-bnnmt",
        ranges: [[3, 5], [10, 30], [30, 70], [100, 200]],
        auth: "Chủ tịch UBND cấp xã (mức nhẹ), Thanh tra đất đai, Chủ tịch UBND cấp tỉnh (mức phạt lớn đến 500 tr cá nhân / 1 tỷ tổ chức).",
        remedy: "Buộc khôi phục lại tình trạng ban đầu của đất trước khi vi phạm, buộc trả lại đất đã lấn/chiếm và nộp lại số lợi bất hợp pháp.",
      },
      {
        id: "dd_lua",
        name: "Chuyển đất trồng lúa sang đất ở hoặc đất phi nông nghiệp khác không được cơ quan có thẩm quyền cho phép",
        ref: "Điều 8 NĐ 123/2024/NĐ-CP (hợp nhất tại 73/2026/VBHN-NĐ-BNNMT)",
        docKey: "nd-123-2024",
        ranges: [[20, 30], [50, 100], [100, 150], [150, 200]],
        auth: "Chủ tịch UBND cấp tỉnh / Thanh tra chuyên ngành đất đai (Chủ tịch UBND xã lập biên bản và chuyển vượt thẩm quyền).",
        remedy: "Buộc khôi phục lại tình trạng ban đầu của đất trồng lúa trước khi vi phạm và nộp lại số lợi bất hợp pháp có được.",
      },
      {
        id: "dd_chuyen_md",
        name: "Chuyển đất nông nghiệp (cây lâu năm, nuôi trồng thủy sản...) sang đất phi nông nghiệp không phép",
        ref: "Điều 9–10 NĐ 123/2024/NĐ-CP & NĐ 281/2026/NĐ-CP",
        docKey: "nd-281-2026",
        ranges: [[10, 20], [20, 50], [50, 100], [100, 150]],
        auth: "Thanh tra chuyên ngành đất đai, Chủ tịch UBND cấp tỉnh.",
        remedy: "Buộc khôi phục tình trạng ban đầu của đất (trừ trường hợp đủ điều kiện cấp phép theo quy hoạch) và nộp lại số lợi bất hợp pháp.",
      },
      {
        id: "dd_dang_ky",
        name: "Không thực hiện đăng ký đất đai lần đầu hoặc chậm đăng ký biến động đất đai (quá 30 ngày)",
        ref: "Điều 16 NĐ 123/2024/NĐ-CP",
        docKey: "nd-123-2024",
        ranges: [[1, 2], [2, 3], [3, 5], [5, 10]],
        auth: "Chủ tịch UBND cấp xã, Thanh tra chuyên ngành đất đai.",
        remedy: "Buộc thực hiện thủ tục đăng ký đất đai, đăng ký biến động theo đúng quy định của Luật Đất đai.",
      },
      {
        id: "dd_huy_hoai",
        name: "Hủy hoại đất (làm biến dạng địa hình, suy giảm chất lượng đất, gây ô nhiễm mất khả năng sử dụng đất)",
        ref: "Điều 14 NĐ 123/2024/NĐ-CP (hợp nhất tại 73/2026/VBHN-NĐ-BNNMT)",
        docKey: "vbhn-73-2026-bnnmt",
        ranges: [[2, 5], [10, 30], [30, 60], [60, 150]],
        auth: "Chủ tịch UBND cấp xã (mức nhỏ), Thanh tra chuyên ngành, Chủ tịch UBND cấp tỉnh.",
        remedy: "Buộc khôi phục lại tình trạng ban đầu của đất trước khi vi phạm (san lấp, cải tạo lớp đất mặt).",
      },
    ],
  };

  function populatePenaltyActs() {
    const pillar = document.getElementById("penPillar")?.value || "thuy-loi";
    const sel = document.getElementById("penAct");
    if (!sel) return;
    const list = PENALTY_MATRIX[pillar] || PENALTY_MATRIX["thuy-loi"];
    sel.innerHTML = list.map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join("");
  }

  function updatePenaltyCalc() {
    const out = document.getElementById("calcPenaltyOutput");
    if (!out) return;
    const pillar = document.getElementById("penPillar")?.value || "thuy-loi";
    const mult = parseInt(document.getElementById("penTarget")?.value || "1", 10) || 1;
    const scaleIdx = Math.min(3, Math.max(0, parseInt(document.getElementById("penScale")?.value || "1", 10) || 0));
    const list = PENALTY_MATRIX[pillar] || PENALTY_MATRIX["thuy-loi"];
    const actId = document.getElementById("penAct")?.value;
    const act = list.find((x) => x.id === actId) || list[0];
    if (!act) return;

    const [minM, maxM] = act.ranges[scaleIdx];
    const lo = minM * mult;
    const hi = maxM * mult;
    const avg = (lo + hi) / 2;

    out.innerHTML = `<div style="grid-column:1/-1;display:grid;gap:8px;padding:13px 15px;border-radius:10px;background:var(--bg-surface-2);border:1px solid var(--border);">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
        <strong style="font-size:1.05rem;color:var(--accent-pccc);">Phạt tiền: ${lo} – ${hi} triệu đồng</strong>
        <span class="badge badge-upcoming">${mult === 2 ? "Tổ chức (×2 cá nhân)" : "Cá nhân"} · TB khung: ${avg} tr</span>
      </div>
      <div style="font-size:0.84rem;"><strong>Căn cứ pháp lý:</strong> ${esc(act.ref)}</div>
      <div style="font-size:0.83rem;color:var(--ink-2);"><strong>Thẩm quyền xử phạt:</strong> ${esc(act.auth)}</div>
      <div style="font-size:0.83rem;color:var(--ink-2);"><strong>Biện pháp khắc phục hậu quả:</strong> ${esc(act.remedy)}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:2px;">
        ${act.docKey && DOC_MAP.has(act.docKey) ? `<button type="button" class="btn btn-outline btn-sm" data-doc-key="${esc(act.docKey)}">📄 Mở Nghị định gốc</button>` : ""}
        <span style="font-size:0.75rem;color:var(--ink-muted);align-self:center;">* Mức phạt thực tế xét tình tiết tăng nặng/giảm nhẹ &amp; khu vực nội thành (có thể ×2).</span>
      </div>
    </div>`;
    bindDocCards(out);
  }

  // CÔNG CỤ 5: Ước tính Tiền sử dụng đất chuyển mục đích & Lệ phí trước bạ (NĐ 103/2024/NĐ-CP)
  function updateLandFeeCalc() {
    const out = document.getElementById("calcLandFeeOutput");
    if (!out) return;
    const area = Math.max(0, parseFloat(document.getElementById("landArea")?.value || "0") || 0);
    const rate = parseFloat(document.getElementById("landCase")?.value || "1") || 1;
    const pNew = Math.max(0, parseFloat(document.getElementById("landNewPrice")?.value || "0") || 0);
    const pOld = Math.max(0, parseFloat(document.getElementById("landOldPrice")?.value || "0") || 0);
    const k = Math.max(0.1, parseFloat(document.getElementById("landK")?.value || "1") || 1);

    const diffPerM2 = Math.max(0, pNew * k - pOld);
    const landUseFee = diffPerM2 * area * rate;
    const regFee = pNew * k * area * 0.005; // 0.5% lệ phí trước bạ theo NĐ 10/2022/NĐ-CP
    const total = landUseFee + regFee;

    out.innerHTML = `
      <div class="calc-kpi">
        <strong>${fmtMoney(landUseFee)}</strong>
        <span>Tiền sử dụng đất ước tính (${Math.round(rate * 100)}% × chênh lệch ${fmtMoney(diffPerM2)}/m²)</span>
      </div>
      <div class="calc-kpi">
        <strong>${fmtMoney(regFee)}</strong>
        <span>Lệ phí trước bạ nhà đất (0,5% × giá đất mới)</span>
      </div>
      <div class="calc-kpi">
        <strong style="color:var(--accent-land);">${fmtMoney(total)}</strong>
        <span>Tổng nghĩa vụ tài chính dự kiến (${area} m²)</span>
      </div>
      <div style="grid-column:1/-1;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;font-size:0.77rem;color:var(--ink-muted);padding-top:4px;">
        <span>Căn cứ: Điều 8 NĐ 103/2024/NĐ-CP · Lệ phí trước bạ 0,5% NĐ 10/2022 · Chú ý mốc Bảng giá đất 01/01/2027 &amp; Luật 47/2026.</span>
        <button type="button" class="btn btn-outline btn-sm" data-doc-key="nd-103-2024">📄 Mở NĐ 103/2024</button>
      </div>
    `;
    bindDocCards(out);
  }

  function renderTracker() {
    const tbody = document.getElementById("trackerTbody");
    if (!tbody) return;
    tbody.innerHTML = STATE.tracker
      .map(
        (r, i) => `<tr>
        <td><input class="field-ctrl" data-ti="${i}" data-tf="code" value="${esc(r.code)}" style="padding:4px 6px;font-size:0.82rem;min-width:90px;"></td>
        <td><input class="field-ctrl" data-ti="${i}" data-tf="topic" value="${esc(r.topic)}" style="padding:4px 6px;font-size:0.82rem;min-width:140px;"></td>
        <td><input type="date" class="field-ctrl" data-ti="${i}" data-tf="date" value="${esc(r.date)}" style="padding:4px 6px;font-size:0.82rem;"></td>
        <td><input class="field-ctrl" data-ti="${i}" data-tf="status" value="${esc(r.status)}" style="padding:4px 6px;font-size:0.82rem;min-width:115px;"></td>
        <td><input class="field-ctrl" data-ti="${i}" data-tf="clause" value="${esc(r.clause)}" style="padding:4px 6px;font-size:0.82rem;min-width:130px;"></td>
        <td><input class="field-ctrl" data-ti="${i}" data-tf="form" value="${esc(r.form)}" style="padding:4px 6px;font-size:0.82rem;min-width:110px;"></td>
        <td><input class="field-ctrl" data-ti="${i}" data-tf="owner" value="${esc(r.owner)}" style="padding:4px 6px;font-size:0.82rem;min-width:100px;"></td>
        <td><input type="date" class="field-ctrl" data-ti="${i}" data-tf="due" value="${esc(r.due)}" style="padding:4px 6px;font-size:0.82rem;"></td>
        <td><button type="button" class="btn btn-outline btn-sm" data-tdel="${i}" title="Xóa dòng">✕</button></td>
      </tr>`
      )
      .join("");

    tbody.querySelectorAll("[data-ti]").forEach((inp) => {
      inp.addEventListener("change", () => {
        const idx = Number(inp.dataset.ti);
        STATE.tracker[idx][inp.dataset.tf] = inp.value;
        saveLS(STORAGE_KEYS.tracker, STATE.tracker);
      });
    });
    tbody.querySelectorAll("[data-tdel]").forEach((btn) => {
      btn.addEventListener("click", () => {
        STATE.tracker.splice(Number(btn.dataset.tdel), 1);
        saveLS(STORAGE_KEYS.tracker, STATE.tracker);
        renderTracker();
      });
    });
  }

  /* ==================== 5. ĐỌC SÁCH 2 TRANG ==================== */
  function buildBookPages() {
    const pages = [];
    const add = (pillar, section, title, html) => {
      pages.push({
        num: pages.length + 1,
        pillar,
        footer: pillar === "thuy-loi" ? "PHÁP LUẬT THỦY LỢI" : pillar === "dat-dai" ? "PHÁP LUẬT ĐẤT ĐAI" : "SỔ TAY PHÁP LUẬT ĐẤT ĐAI & THỦY LỢI",
        section,
        title,
        html,
      });
    };

    const totalDocs = (MASTER.docs || []).length;
    const totalArts = Object.values(ARTICLES.by_doc || {}).reduce((acc, arr) => acc + arr.length, 0);

    // Trang 1: Bìa Sổ tay
    add(
      "all",
      "Bìa ấn bản",
      "Sổ tay Pháp luật Đất đai & Thủy lợi",
      `<div style="text-align:center;padding:10px 6px;">
        <img src="assets/logo_ngocthuan_full.svg?v=2" alt="Sổ tay Pháp luật Đất đai &amp; Thủy lợi" style="height:66px;width:auto;margin:0 auto 14px;border-radius:12px;">
        <div style="font-size:0.8rem;letter-spacing:0.08em;color:var(--accent-gold);font-weight:700;text-transform:uppercase;">Ấn bản chuẩn hóa 2026–2027</div>
        <p style="font-size:0.94rem;color:var(--ink-2);line-height:1.65;margin:12px 0;">
          Tổng hợp <strong>${totalDocs} văn bản quy phạm pháp luật</strong>, 12 chuyên đề nghiệp vụ, <strong>${totalArts} điều luật cốt lõi</strong>, <strong>${FORMS.length} biểu mẫu</strong> cùng 2 công cụ tính nhanh Giá dịch vụ thủy lợi &amp; Hành lang bảo vệ công trình.
        </p>
        <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;margin-top:12px;">
          ${pillarBadge("dat-dai")}
          ${pillarBadge("thuy-loi")}
        </div>
        <p style="font-size:0.8rem;color:var(--ink-muted);margin-top:12px;">
          Đối chiếu trực tiếp từ <code>vanban.chinhphu.vn</code> · Mốc rà soát: <strong>${fmtDate(MASTER.meta?.ref_date || STATE.refDate)}</strong>
        </p>
      </div>`
    );

    // Trang 2: Mở đầu — Trình tự 03 bước tra cứu (để 14 trang = 7 đôi hoàn chỉnh)
    add(
      "all",
      "Mở đầu",
      "Trình tự 03 bước tra cứu Sổ tay theo hồ sơ",
      `<p style="margin-top:0;">Sổ tay phục vụ cán bộ địa chính, thủy lợi, Ban GPMB, chủ đầu tư và đơn vị quản lý khai thác công trình thủy lợi.</p>
      <h3>Bước 1 · Xác định trụ cột &amp; nhóm chuyên đề</h3>
      <p>Chọn 1 trong 12 nhóm chuyên đề tại <strong>Mục lục Sách</strong> hoặc thẻ <strong>Kho Văn bản</strong> (6 nhóm Đất đai · 6 nhóm Thủy lợi). Bấm trực tiếp vào từng văn bản trong trang sách để mở hồ sơ chi tiết &amp; tệp PDF gốc.</p>
      <h3>Bước 2 · Kiểm tra mốc hiệu lực (Cỗ máy thời gian)</h3>
      <p>Đối chiếu 3 mốc trọng điểm: <strong>01/01/2027</strong> (Bảng giá đất 2027 &amp; Điều 108 Luật Đất đai 2026), <strong>01/07/2027</strong> (Luật Đất đai 47/2026/QH16) và <strong>01/01/2028</strong> (Bảng giá đất chu kỳ mới).</p>
      <h3>Bước 3 · Áp dụng công cụ nghiệp vụ &amp; biểu mẫu</h3>
      <p>Dùng phân hệ <strong>Trợ lý &amp; Công cụ tính</strong> để ước tính giá dịch vụ công ích thủy lợi (NĐ 115/2026/NĐ-CP &amp; QĐ 1477/QĐ-BTC) và kiểm tra hành lang bảo vệ công trình theo Điều 40 Luật Thủy lợi.</p>`
    );

    // Trang 3–14: 12 nhóm chuyên đề
    (MASTER.groups || []).forEach((g) => {
      const gDocs = (MASTER.docs || []).filter((d) => d.group === g.id);
      const secLabel = g.pillar === "thuy-loi" ? "Chuyên đề Thủy lợi" : "Chuyên đề Đất đai";
      const listHtml = gDocs.length
        ? `<div style="display:grid;gap:7px;">` +
          gDocs
            .map((d) => {
              const st = computeStatus(d);
              const heading = d.so && d.so.trim()
                ? `<strong>${esc(d.so)}</strong> — ${esc(d.ten_ngan || d.trich_yeu)}`
                : `<strong>${esc(d.ten_ngan || d.trich_yeu)}</strong>`;
              return `<button type="button" class="book-doc-item" data-doc-key="${esc(d.key)}">
                <div>${heading}</div>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;font-size:0.78rem;color:var(--ink-muted);margin-top:3px;">
                  <span>HL: ${fmtDate(d.ngay_hieu_luc)} · ${esc(d.co_quan || "—")}</span>
                  <span class="badge ${st.cls}" style="font-size:0.7rem;padding:1px 7px;">${esc(st.label)}</span>
                </div>
              </button>`;
            })
            .join("") +
          `</div>`
        : `<p style="font-size:0.88rem;color:var(--ink-muted);">Nhóm chuyên đề sẵn sàng đồng bộ văn bản qua Radar tự động.</p>`;

      add(
        g.pillar,
        secLabel,
        g.name,
        `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
          ${pillarBadge(g.pillar)}
          <span style="font-size:0.8rem;color:var(--ink-muted);font-weight:600;">${gDocs.length} văn bản</span>
        </div>
        ${listHtml}`
      );
    });

    STATE.bookPages = pages;
    const sel = document.getElementById("bookJumpSelect");
    if (sel) {
      sel.innerHTML = pages
        .map((p, i) => {
          const shortTitle = p.title.length > 42 ? p.title.slice(0, 42) + "…" : p.title;
          return `<option value="${i}">Trang ${p.num} · ${esc(shortTitle)}</option>`;
        })
        .join("");
    }
  }

  function renderBookSpread() {
    if (!STATE.bookPages.length) buildBookPages();
    const pages = STATE.bookPages;
    const isSingle = window.innerWidth < 960;
    const step = isSingle ? 1 : 2;
    const maxIdx = Math.max(0, pages.length - step);
    if (!isSingle && STATE.bookSpreadIdx % 2 === 1) STATE.bookSpreadIdx--;
    STATE.bookSpreadIdx = Math.max(0, Math.min(STATE.bookSpreadIdx, maxIdx));

    const left = pages[STATE.bookSpreadIdx];
    const right = !isSingle ? pages[STATE.bookSpreadIdx + 1] : null;

    const pageHtml = (pg) =>
      `<article class="book-page">
        <div>
          <div class="book-page-head"><span>${esc(pg.section)}</span><span>Trang ${pg.num}</span></div>
          <div class="book-page-body">
            <h2>${esc(pg.title)}</h2>
            ${pg.html}
          </div>
        </div>
        <div class="book-page-foot"><span>${esc(pg.footer)}</span><span>${pg.num} / ${pages.length}</span></div>
      </article>`;

    const spread = document.getElementById("bookSpread");
    if (spread && left) {
      spread.innerHTML = pageHtml(left) + (right ? pageHtml(right) : "");
      bindDocCards(spread);
    }

    const ind = document.getElementById("bookPageIndicator");
    if (ind && left) {
      ind.textContent = right ? `Trang ${left.num}–${right.num} / ${pages.length}` : `Trang ${left.num} / ${pages.length}`;
    }

    const prevBtn = document.getElementById("bookPrevBtn");
    const nextBtn = document.getElementById("bookNextBtn");
    if (prevBtn) prevBtn.disabled = STATE.bookSpreadIdx <= 0;
    if (nextBtn) nextBtn.disabled = STATE.bookSpreadIdx >= maxIdx;

    const sel = document.getElementById("bookJumpSelect");
    if (sel) sel.value = String(STATE.bookSpreadIdx);
  }

  function openBookTocModal() {
    if (!STATE.bookPages.length) buildBookPages();
    const titleEl = document.getElementById("viewerTitle");
    const extEl = document.getElementById("viewerExtLink");
    const bodyEl = document.getElementById("viewerBody");
    const backdrop = document.getElementById("viewerBackdrop");
    if (!bodyEl || !backdrop) return;

    if (titleEl) titleEl.textContent = `Mục lục Sổ tay Pháp luật (${STATE.bookPages.length} trang)`;
    if (extEl) extEl.style.display = "none";

    bodyEl.innerHTML =
      `<div style="padding:16px 20px;display:grid;gap:7px;">` +
      STATE.bookPages
        .map((p, idx) => {
          const badge =
            p.pillar === "dat-dai" || p.pillar === "thuy-loi"
              ? pillarBadge(p.pillar)
              : `<span class="badge badge-vbhn">📖 Tổng quát</span>`;
          return `<button type="button" class="cmd-item" data-toc-idx="${idx}" style="border:1px solid var(--border);">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;width:100%;">
              <strong>Trang ${p.num} · ${esc(p.title)}</strong>
              ${badge}
            </div>
            <span style="font-size:0.8rem;color:var(--ink-muted);">${esc(p.section)}</span>
          </button>`;
        })
        .join("") +
      `</div>`;

    bodyEl.querySelectorAll("[data-toc-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        STATE.bookSpreadIdx = Number(btn.dataset.tocIdx);
        closeViewerModal();
        renderBookSpread();
      });
    });

    backdrop.classList.add("open");
  }

  function closeViewerModal() {
    if (window.PDF_VIEWER) window.PDF_VIEWER.close();
    const backdrop = document.getElementById("viewerBackdrop");
    const bodyEl = document.getElementById("viewerBody");
    if (backdrop) backdrop.classList.remove("open");
    if (bodyEl) bodyEl.innerHTML = "";
  }

  function isSafeHttpUrl(u) {
    const s = String(u || "").trim();
    if (!s) return false;
    if (/^https:\/\//i.test(s)) return true;
    if (/^\/(?!\/)/.test(s) && !s.includes("..")) return true;
    return false;
  }

  function openPdfViewer(title, relUrl, opts = {}) {
    if (!isSafeHttpUrl(relUrl)) {
      toast("Liên kết tài liệu không hợp lệ (chỉ cho phép nguồn HTTPS an toàn).");
      return;
    }
    if (window.PDF_VIEWER) {
      window.PDF_VIEWER.open(title, relUrl, toast, opts);
      return;
    }
    const titleEl = document.getElementById("viewerTitle");
    const extEl = document.getElementById("viewerExtLink");
    const bodyEl = document.getElementById("viewerBody");
    const backdrop = document.getElementById("viewerBackdrop");
    if (!bodyEl || !backdrop) return;
    const startP = parseInt(opts.startPage, 10) || 1;
    const pageUrl = startP > 1 && !relUrl.includes("#") ? `${relUrl}#page=${startP}` : relUrl;
    if (titleEl) titleEl.textContent = title;
    if (extEl) {
      extEl.href = pageUrl;
      extEl.style.display = "inline-flex";
    }
    bodyEl.innerHTML = `<iframe src="${esc(pageUrl)}" title="${esc(title)}" style="width:100%;height:100%;border:none;flex:1;min-height:65vh;"></iframe>`;
    backdrop.classList.add("open");
  }

  /* ==================== 6. TOÀN VĂN ĐIỀU LUẬT ==================== */
  function renderArticlesView() {
    const listBox = document.getElementById("artDocList");
    const allKeys = Object.keys(ARTICLES.by_doc || {});
    const totalArts = allKeys.reduce((acc, k) => acc + (ARTICLES.by_doc[k] || []).length, 0);

    const subEl = document.getElementById("artViewSubtitle");
    if (subEl) {
      subEl.textContent = `${allKeys.length} văn bản toàn văn (${totalArts} điều luật bóc từ PDF gốc Cổng CP) — tự động bôi vàng nội dung sửa đổi kiểu TVPL và đối chiếu từng từ`;
    }
    const titleEl = document.getElementById("artDocListTitle");
    if (titleEl) titleEl.textContent = `Danh sách văn bản toàn văn (${allKeys.length})`;

    const fQ = unaccent(STATE.artDocFilter || "");
    const sortedKeys = [...allKeys].sort((a, b) => {
      const da = DOC_MAP.get(a);
      const db = DOC_MAP.get(b);
      return compareDocsNewest(da, db);
    });
    const visibleKeys = fQ
      ? sortedKeys.filter((k) => {
          const d = DOC_MAP.get(k);
          const blob = unaccent(`${k} ${d ? docCode(d) : ""} ${d?.ten_ngan || ""} ${d?.trich_yeu || ""}`);
          return blob.includes(fQ);
        })
      : sortedKeys;

    if (listBox) {
      listBox.innerHTML = visibleKeys.length
        ? visibleKeys
            .map((k) => {
              const d = DOC_MAP.get(k);
              const cnt = (ARTICLES.by_doc[k] || []).length;
              const isActive = STATE.artDoc === k && !STATE.artSearch.trim();
              return `<button type="button" class="doc-pick-btn ${isActive ? "active" : ""}" data-art-doc="${esc(k)}" title="${esc(d ? d.ten_ngan || d.trich_yeu : k)}">
                <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(d ? docCode(d) : k)}</span>
                <span class="badge badge-verify" style="flex-shrink:0;">${cnt} điều</span>
              </button>`;
            })
            .join("")
        : `<div style="font-size:0.82rem;color:var(--ink-muted);padding:6px;">Không tìm thấy văn bản khớp bộ lọc.</div>`;
      listBox.querySelectorAll("[data-art-doc]").forEach((b) => {
        b.addEventListener("click", () => {
          STATE.artDoc = b.dataset.artDoc;
          STATE.artSearch = "";
          const inp = document.getElementById("artGlobalSearch");
          if (inp) inp.value = "";
          renderArticlesView();
        });
      });
    }
    renderArticlesContent();
  }

  function renderArticlesContent() {
    const hdr = document.getElementById("artHeaderBar");
    const box = document.getElementById("artListContainer");
    if (!box) return;
    const pq = parseSearchQuery(STATE.artSearch);
    let items = [];

    if (pq.groups.length) {
      const scored = [];
      for (const [docKey, arr] of Object.entries(ARTICLES.by_doc || {})) {
        for (const a of arr) {
          const f = articleSearchFields(docKey, a);
          const sc = matchScore(f.full, pq, f.primary);
          if (sc > 0) scored.push({ docKey, a, sc });
        }
      }
      scored.sort((x, y) => y.sc - x.sc);
      const totalMatched = scored.length;
      items = scored.slice(0, 60).map(({ docKey, a }) => ({ docKey, a }));
      if (hdr) {
        hdr.innerHTML = `<div class="panel-box" style="margin-bottom:0;padding:12px 16px;">
          Kết quả tìm kiếm toàn văn cho "<strong>${esc(STATE.artSearch)}</strong>": tìm thấy <strong>${totalMatched}</strong> điều luật${totalMatched > 60 ? " (hiển thị 60 điều khớp nhất)" : ""}.
        </div>`;
      }
    } else {
      const arr = (ARTICLES.by_doc || {})[STATE.artDoc] || [];
      items = arr.map((a) => ({ docKey: STATE.artDoc, a }));
      const d = DOC_MAP.get(STATE.artDoc);
      const st = d ? computeStatus(d) : null;
      const supInfo = d ? findSupersedingDoc(d) : null;
      const baseInfo = !supInfo && d ? findBaseOldDoc(d) : null;
      if (hdr) {
        const bannerHtml = supInfo
          ? `<div class="cmp-amend-banner" style="margin-top:10px;margin-bottom:0;">
              <div>
                <strong>⚠️ Lưu ý hiệu lực (${esc(supInfo.type)}):</strong>
                Văn bản này có nội dung đã thay đổi bởi
                <mark class="legal-hl hl-change" tabindex="0" data-target-key="${esc(supInfo.doc.key)}" data-source-key="${esc(d.key)}" data-change-type="${esc(supInfo.type)}" data-note="${esc(supInfo.note)}">${esc(docCode(supInfo.doc))}</mark>.
                Các đoạn thay đổi bên dưới đã được tự động bôi màu vàng — rê chuột xem chi tiết, bấm để nhảy tới văn bản thay thế.
              </div>
              <button type="button" class="btn btn-primary btn-sm" id="artCompareNowBtn">⚖️ So sánh trực tiếp</button>
            </div>`
          : baseInfo
          ? `<div class="cmp-amend-banner" style="margin-top:10px;margin-bottom:0;">
              <div>
                <strong>✨ Văn bản cập nhật (${esc(baseInfo.type)}):</strong>
                <mark class="legal-hl hl-cite" tabindex="0" data-target-key="${esc(baseInfo.doc.key)}" data-source-key="${esc(d.key)}" data-change-type="${esc(baseInfo.type)}" data-note="${esc(baseInfo.note)}">${esc(docCode(baseInfo.doc))}</mark>.
                Bấm để đối chiếu từng từ những điểm đã sửa đổi, bổ sung.
              </div>
              <button type="button" class="btn btn-primary btn-sm" id="artCompareNowBtn">⚖️ So sánh với văn bản cũ</button>
            </div>`
          : "";

        hdr.innerHTML = d
          ? `<div class="panel-box" style="margin-bottom:0;padding:14px 18px;">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:10px;">
                <div>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
                    ${pillarBadge(d.pillar)} <span class="badge ${st.cls}">${esc(st.label)}</span> ${verifyBadge(d)}
                  </div>
                  <h3 style="margin:0;font-family:var(--ff-serif);font-size:1.15rem;">${esc(docHeading(d))}</h3>
                  <p style="margin:4px 0 0;font-size:0.84rem;color:var(--ink-muted);">${items.length} điều luật cốt lõi · ${esc(d.trich_yeu || "")}</p>
                </div>
                <div style="display:flex;gap:7px;flex-wrap:wrap;">
                  <button type="button" class="btn btn-primary btn-sm" id="artCompareHeaderBtn">⚖️ So sánh văn bản</button>
                  <button type="button" class="btn btn-outline btn-sm" id="artOpenDocBtn">Xem hồ sơ &amp; PDF gốc</button>
                  <a href="${esc(tvplUrl(d))}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">📚 Xem trên TVPL ↗</a>
                </div>
              </div>
              ${bannerHtml}
            </div>`
          : "";
        document.getElementById("artOpenDocBtn")?.addEventListener("click", () => openDocDrawer(STATE.artDoc));
        document.getElementById("artCompareHeaderBtn")?.addEventListener("click", () => openCompare(STATE.artDoc));
        document.getElementById("artCompareNowBtn")?.addEventListener("click", () => {
          if (supInfo) openCompare(STATE.artDoc, supInfo.doc.key);
          else if (baseInfo) openCompare(baseInfo.doc.key, STATE.artDoc);
        });
      }
    }

    // Tự động tính diff điều khoản & chú thích hợp nhất VBHN
    const artDiffMap = new Map();
    const curDocForArt = !pq.groups.length ? DOC_MAP.get(STATE.artDoc) : null;
    const curSupInfo = curDocForArt ? findSupersedingDoc(curDocForArt) : null;
    const curBaseInfo = !curSupInfo && curDocForArt ? findBaseOldDoc(curDocForArt) : null;
    const curFootnotes = !pq.groups.length && STATE.artDoc ? (ARTICLES.footnotes_by_doc || {})[STATE.artDoc] || null : null;
    const hasVbhnFootnotes = Boolean(curFootnotes && Object.keys(curFootnotes).length > 0);
    const oldArtByNum = new Map();
    if (curBaseInfo && ((ARTICLES.by_doc || {})[curBaseInfo.doc.key] || []).length) {
      for (const oa of ARTICLES.by_doc[curBaseInfo.doc.key]) {
        oldArtByNum.set(String(oa.so).toLowerCase(), oa);
      }
    }

    if (!pq.groups.length && LEGAL_DIFF && curDocForArt) {
      if (curSupInfo && ((ARTICLES.by_doc || {})[curSupInfo.doc.key] || []).length) {
        const curArr = (ARTICLES.by_doc || {})[STATE.artDoc] || [];
        const supArr = ARTICLES.by_doc[curSupInfo.doc.key];
        const supIsPartial = supArr.length < curArr.length * 0.45 && supArr.length < 10;
        const pairs = LEGAL_DIFF.alignArticles(curArr, supArr);
        for (const p of pairs) {
          if (p.oldArt && p.status !== "unchanged") {
            if (supIsPartial && p.status === "removed") continue;
            artDiffMap.set(String(p.oldArt.so), { pair: p, targetDoc: curSupInfo.doc, mode: "superseded" });
          }
        }
      } else if (!hasVbhnFootnotes && curBaseInfo && ((ARTICLES.by_doc || {})[curBaseInfo.doc.key] || []).length) {
        const oldArr = ARTICLES.by_doc[curBaseInfo.doc.key];
        const newArr = (ARTICLES.by_doc || {})[STATE.artDoc] || [];
        const oldIsPartial = oldArr.length < newArr.length * 0.45 && oldArr.length < 10;
        const pairs = LEGAL_DIFF.alignArticles(oldArr, newArr);
        for (const p of pairs) {
          if (p.newArt && p.status !== "unchanged") {
            // Không bôi vàng oan toàn bộ điều là "Bổ sung mới" nếu văn bản cũ chỉ có bản trích rút vài điều cốt lõi
            if (oldIsPartial && p.status === "added") continue;
            artDiffMap.set(String(p.newArt.so), { pair: p, targetDoc: curBaseInfo.doc, mode: "updated" });
          }
        }
      }
    }

    box.innerHTML = items.length
      ? items
          .map(({ docKey, a }) => {
            const d = DOC_MAP.get(docKey);
            const soVb = d ? docCode(d) : docKey;
            const cleanTen = cleanFn(a.ten || "");
            const cleanNoiDung = (a.noi_dung || []).map((p) => cleanFn(p));
            const citation = `[${soVb}, Điều ${a.so}. ${cleanTen}]\n${cleanNoiDung.join("\n")}`;
            const diffEntry = !pq.groups.length && docKey === STATE.artDoc ? artDiffMap.get(String(a.so)) : null;

            let titleHtml = `Điều ${esc(a.so)}. ${esc(cleanTen)}`;
            let bodyHtml = "";
            let diffTagHtml = "";

            if (!pq.groups.length && docKey === STATE.artDoc && hasVbhnFootnotes && LEGAL_DIFF?.annotateVbhnParagraph) {
              const baseDoc = curBaseInfo ? curBaseInfo.doc : null;
              const oldArt = oldArtByNum.get(String(a.so).toLowerCase()) || null;
              const titleRes = LEGAL_DIFF.annotateVbhnParagraph(
                a.ten || "",
                curFootnotes,
                d,
                baseDoc,
                MASTER.docs || [],
                DOC_LOOKUP,
                oldArt
              );
              let anyChanged = titleRes.hasChanges;
              if (titleRes.hasChanges) titleHtml = `Điều ${esc(a.so)}. ${titleRes.html}`;
              bodyHtml = (a.noi_dung || [])
                .map((p) => {
                  const res = LEGAL_DIFF.annotateVbhnParagraph(
                    p,
                    curFootnotes,
                    d,
                    baseDoc,
                    MASTER.docs || [],
                    DOC_LOOKUP,
                    oldArt
                  );
                  if (res.hasChanges) anyChanged = true;
                  return `<p>${res.html}</p>`;
                })
                .join("");
              if (anyChanged) {
                diffTagHtml = `<span class="badge badge-upcoming" style="margin-left:6px;">✨ Có sửa đổi / bổ sung${baseDoc ? ` so với ${esc(docCode(baseDoc))}` : ""}</span>`;
              }
            } else if (diffEntry && LEGAL_DIFF) {
              const { pair, targetDoc, mode } = diffEntry;
              if (mode === "superseded") {
                diffTagHtml = `<span class="badge badge-upcoming" style="margin-left:6px;">⚠️ Đã sửa đổi / thay thế bởi ${esc(docCode(targetDoc))}</span>`;
                // Highlight các đoạn cũ bị sửa/bãi bỏ bằng màu vàng (trỏ tới văn bản thay thế giống TVPL)
                const rendered = pair.diff.ops
                  .map((op) => {
                    if (op.type === "eq") return annotateHtml(op.text, d);
                    if (op.type === "del") {
                      return `<mark class="legal-hl hl-change" tabindex="0" data-target-key="${esc(targetDoc.key)}" data-source-key="${esc(d.key)}" data-target-role="new" data-cmp-old="${esc(d.key)}" data-cmp-new="${esc(targetDoc.key)}" data-change-type="Bị bãi bỏ / thay thế" data-old-snippet="${esc(op.text.trim().slice(0, 220))}" data-note="${esc("Đã bị thay thế bởi " + docCode(targetDoc))}">${esc(op.text)}</mark>`;
                    }
                    if (op.type === "replace") {
                      return `<mark class="legal-hl hl-change" tabindex="0" data-target-key="${esc(targetDoc.key)}" data-source-key="${esc(d.key)}" data-target-role="new" data-cmp-old="${esc(d.key)}" data-cmp-new="${esc(targetDoc.key)}" data-change-type="Bị sửa đổi, thay thế" data-old-snippet="${esc(op.oldText.trim().slice(0, 220))}" data-new-snippet="${esc(op.newText.trim().slice(0, 220))}" data-note="${esc("Sửa đổi tại " + docCode(targetDoc) + (pair.newArt ? " (Điều " + pair.newArt.so + ")" : ""))}">${esc(op.oldText)}</mark>`;
                    }
                    return "";
                  })
                  .join("");
                bodyHtml = rendered
                  .split("\n")
                  .filter((line) => line.trim())
                  .map((line) => `<p>${line}</p>`)
                  .join("");
              } else {
                diffTagHtml = `<span class="badge badge-upcoming" style="margin-left:6px;">✨ Sửa đổi / bổ sung so với ${esc(docCode(targetDoc))}</span>`;
                const rendered = LEGAL_DIFF.renderDiffOpsHtml(pair.diff.ops, {
                  side: "new",
                  oldDoc: targetDoc,
                  newDoc: d,
                  oldArtSo: pair.oldArt?.so || "",
                  newArtSo: pair.newArt?.so || a.so,
                  allDocs: MASTER.docs || [],
                  lookup: DOC_LOOKUP,
                  changeNote: pair.oldArt
                    ? `Sửa đổi, thay thế Điều ${pair.oldArt.so} của ${docCode(targetDoc)}`
                    : `Bổ sung mới so với ${docCode(targetDoc)}`,
                });
                bodyHtml = rendered
                  .split("\n")
                  .filter((line) => line.trim())
                  .map((line) => `<p>${line}</p>`)
                  .join("");
              }
            } else {
              bodyHtml = cleanNoiDung.map((p) => `<p>${annotateHtml(p, d)}</p>`).join("");
            }

            return `<article class="article-card">
              <div class="article-card-head">
                <div>
                  <div style="font-size:0.78rem;color:var(--ink-muted);font-weight:700;">${esc(soVb)}${a.chuong ? ` · Chương ${esc(a.chuong)}${a.chuong_ten ? ": " + esc(a.chuong_ten) : ""}` : ""}${diffTagHtml}</div>
                  <h4 class="article-card-title">${titleHtml}</h4>
                </div>
                <button type="button" class="btn btn-outline btn-sm" style="flex-shrink:0;" data-copy-art="${esc(citation)}">📋 Chép trích dẫn</button>
              </div>
              <div class="article-body">
                ${bodyHtml}
              </div>
            </article>`;
          })
          .join("")
      : `<div class="panel-box">Không tìm thấy điều luật phù hợp.</div>`;

    box.querySelectorAll("[data-copy-art]").forEach((btn) => {
      btn.addEventListener("click", () => {
        navigator.clipboard?.writeText(btn.dataset.copyArt);
        toast("Đã sao chép nguyên văn trích dẫn điều luật.");
      });
    });
  }

  /* ==================== 7. KHO BIỂU MẪU ==================== */
  function renderForms() {
    const docSel = document.getElementById("formDocFilter");
    if (docSel) {
      const counts = new Map();
      const labels = new Map();
      for (const f of FORMS) {
        if (STATE.formPillar && f.pillar !== STATE.formPillar) continue;
        counts.set(f.k, (counts.get(f.k) || 0) + 1);
        labels.set(f.k, `${f.pillar === "thuy-loi" ? "💧" : "🗺️"} ${f.so_vb}`);
      }
      if (STATE.formDoc && !counts.has(STATE.formDoc)) STATE.formDoc = "";
      docSel.innerHTML =
        `<option value="">Tất cả văn bản (${counts.size} VB)</option>` +
        [...counts.entries()]
          .map(([k, cnt]) => `<option value="${esc(k)}">${esc(labels.get(k))} (${cnt} mẫu)</option>`)
          .join("");
      docSel.value = STATE.formDoc;
    }

    const pq = parseSearchQuery(STATE.formSearch);
    const scored = [];
    for (const f of FORMS) {
      if (STATE.formPillar && f.pillar !== STATE.formPillar) continue;
      if (STATE.formDoc && f.k !== STATE.formDoc) continue;
      if (pq.groups.length) {
        const sf = formSearchFields(f);
        const sc = matchScore(sf.full, pq, sf.primary);
        if (!sc) continue;
        scored.push({ f, sc });
      } else {
        scored.push({ f, sc: 1 });
      }
    }
    if (pq.groups.length) scored.sort((a, b) => b.sc - a.sc);
    const list = scored.map((x) => x.f);

    const bar = document.getElementById("formsCountBar");
    if (bar) bar.textContent = `Hiển thị ${list.length} / ${FORMS.length} biểu mẫu`;

    const grid = document.getElementById("formsGrid");
    if (grid) {
      grid.innerHTML = list.length
        ? list
            .map((f) => {
              const parentDoc = f.k ? DOC_MAP.get(f.k) : null;
              const st = parentDoc ? computeStatus(parentDoc) : { cls: "badge-active", label: "Đang hiệu lực" };
              return `<article class="doc-card" style="cursor:default;">
                <div class="doc-card-top">
                  <div>
                    <div class="doc-code">${esc(f.loai)} ${esc(f.so)} · ${esc(f.so_vb)}</div>
                    <h3 class="doc-title" style="margin:3px 0 0;">${esc(f.ten)}</h3>
                  </div>
                </div>
                <div class="doc-tags">
                  ${pillarBadge(f.pillar)}
                  <span class="badge ${st.cls}">${esc(st.label)}</span>
                  <span class="badge badge-verify">${esc(f.phu_luc)}</span>
                  ${f.trang_tu ? `<span class="badge badge-verify">Trang ${f.trang_tu}${f.trang_den && f.trang_den !== f.trang_tu ? "–" + f.trang_den : ""}</span>` : ""}
                </div>
                <div style="font-size:0.8rem;color:var(--ink-muted);">${esc(f.phu_luc_ten)}</div>
                <p class="doc-summary" style="margin:0;">${esc(f.trich)}</p>
                <div style="display:flex;flex-wrap:wrap;gap:7px;padding-top:8px;border-top:1px dashed var(--border);">
                  ${f.pdf ? `<button type="button" class="btn btn-primary btn-sm" data-open-pdf="${esc(f.pdf)}" data-pdf-title="${esc(f.so_vb + " · " + f.loai + " " + f.so + ": " + f.ten)}" data-pdf-start="${esc(f.trang_tu || 1)}" data-pdf-end="${esc(f.trang_den || f.trang_tu || 1)}">📄 Xem biểu mẫu (Tr. ${esc(f.trang_tu || 1)})</button>` : ""}
                  <button type="button" class="btn btn-gold btn-sm" data-fill-form-idx="${list.indexOf(f)}">✍️ Điền &amp; Xuất Word (.docx)</button>
                  ${f.url ? `<a href="${esc(f.url)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">Nguồn Cổng CP ↗</a>` : ""}
                  ${parentDoc ? `<button type="button" class="btn btn-outline btn-sm" data-doc-key="${esc(parentDoc.key)}">Xem văn bản gốc</button>` : ""}
                  <a href="${esc(tvplUrl(parentDoc || { so: f.so_vb, ten_ngan: f.ten }))}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">📚 TVPL ↗</a>
                </div>
              </article>`;
            })
            .join("")
        : `<div class="panel-box" style="grid-column:1/-1;text-align:center;">Không tìm thấy biểu mẫu phù hợp.</div>`;

      grid.querySelectorAll("[data-fill-form-idx]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const item = list[Number(btn.dataset.fillFormIdx)];
          if (item && window.LEGAL_TOOLS?.openFormFiller) window.LEGAL_TOOLS.openFormFiller(item);
        });
      });

      grid.querySelectorAll("[data-open-pdf]").forEach((btn) => {
        btn.addEventListener("click", () =>
          openPdfViewer(btn.dataset.pdfTitle, btn.dataset.openPdf, {
            startPage: Number(btn.dataset.pdfStart) || 1,
            endPage: Number(btn.dataset.pdfEnd) || 1,
          })
        );
      });
      bindDocCards(grid);
    }
  }

  /* ==================== 8. RADAR TỰ ĐỘNG CẬP NHẬT ==================== */
  function renderRadarView() {
    const rs = MASTER.radar_status || { last_checked: "", history: [] };
    const histBox = document.getElementById("radarHistoryBox");
    if (histBox) {
      const hist = (rs.history || []).slice().reverse();
      histBox.innerHTML =
        `<h3 style="font-size:0.98rem;margin:0 0 8px;">Lịch sử đồng bộ gần nhất (${esc(rs.last_checked || "Chưa chạy")})</h3>` +
        (hist.length
          ? `<div style="display:grid;gap:8px;">${hist
              .map(
                (h) => `<div style="padding:10px 12px;border-radius:10px;background:var(--bg-surface-2);font-size:0.85rem;">
              <strong>${esc(h.at)}</strong> · Chế độ: <code>${esc(h.mode)}</code> · Phát hiện: <strong>+${h.new_found}</strong> văn bản
              ${(h.codes || []).length ? `<div style="margin-top:4px;color:var(--ink-muted);">${esc(h.codes.join(", "))}</div>` : ""}
            </div>`
              )
              .join("")}</div>`
          : `<div style="font-size:0.86rem;color:var(--ink-muted);">Chưa có lịch sử đồng bộ.</div>`);
    }

    const tlBox = document.getElementById("radarTimelineBox");
    if (tlBox) {
      const rows = (MASTER.timeline || []).filter((t) => STATE.tlPillar === "all" || t.pillar === STATE.tlPillar);
      tlBox.innerHTML = rows.length
        ? rows
            .map(
              (t) => `<div class="tl-item ${t.urgent ? "urgent" : ""}">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
                <span class="tl-date">${fmtDate(t.date)}</span>
                <div style="display:flex;gap:5px;">${pillarBadge(t.pillar)}${t.tag ? `<span class="badge ${t.urgent ? "badge-expired" : "badge-verify"}">${esc(t.tag)}</span>` : ""}</div>
              </div>
              <div style="font-size:0.88rem;font-weight:600;">${esc(t.title)}</div>
            </div>`
            )
            .join("")
        : `<div style="font-size:0.86rem;color:var(--ink-muted);">Không có mốc thời gian cho bộ lọc này.</div>`;
    }
  }

  async function checkLiveServerStatus() {
    const badge = document.getElementById("radarServerBadge");
    try {
      const r = await fetch("/api/status", { cache: "no-store" });
      if (r.ok) {
        const j = await r.json();
        if (j.can_auto_update) {
          STATE.liveServer = true;
          if (badge) {
            badge.className = "badge badge-active";
            badge.textContent = "● Máy chủ Radar Trực tiếp: Sẵn sàng";
          }
          return;
        }
      }
    } catch {}
    STATE.liveServer = false;
    if (badge) {
      badge.className = "badge badge-vbhn";
      badge.textContent = "◎ Bản Web Tĩnh (Đồng bộ qua GitHub Actions / Local Radar)";
    }
  }

  async function triggerRadar(sync) {
    const out = document.getElementById("radarOutputBox");
    if (!out) return;
    if (!STATE.liveServer) {
      out.innerHTML = `<div style="padding:12px 14px;border-radius:10px;background:var(--st-upcoming-bg);color:var(--st-upcoming-fg);font-size:0.88rem;line-height:1.55;">
        <strong>Đang chạy trên bản Web tĩnh:</strong> Trình duyệt không thể quét chéo tên miền trực tiếp tới <code>vanban.chinhphu.vn</code>.<br>
        • Trên <strong>GitHub + Vercel</strong>: workflow <code>.github/workflows/auto-radar-sync.yml</code> tự động quét lúc 06:30 mỗi ngày và rebuild web.<br>
        • Trên <strong>máy cá nhân</strong>: chạy <code>start.bat</code> (hoặc <code>python -X utf8 tools/auto_update_handbook.py --sync</code>) để quét trực tiếp 1 bấm.
      </div>`;
      toast("Chế độ Web tĩnh — chạy start.bat trên máy cá nhân để quét trực tiếp.");
      return;
    }

    out.innerHTML = `<div style="padding:12px 14px;border-radius:10px;background:var(--accent-brand-soft);color:var(--accent-brand);font-weight:600;">
      ⏳ Đang kết nối trực tiếp vanban.chinhphu.vn để quét văn bản Đất đai &amp; Thủy lợi mới... (khoảng 15–40 giây)
    </div>`;
    try {
      const res = await fetch(sync ? "/api/radar-sync" : "/api/radar-check", { method: "POST" });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "Lỗi không xác định");
      const rep = data.report;
      const itemsHtml = (rep.new_candidates || [])
        .map((x) => `<li><strong>${esc(x.so_ky_hieu)}</strong> (${esc(x.ngay_ban_hanh)}) — ${esc(x.trich_yeu)}</li>`)
        .join("");
      out.innerHTML = `<div style="padding:12px 14px;border-radius:10px;background:var(--st-active-bg);color:var(--st-active-fg);">
        <strong>✓ Hoàn tất quét lúc ${esc(rep.checked_at)}:</strong> Phát hiện <strong>${rep.new_count}</strong> văn bản mới (Tổng kho: ${rep.total_docs}).
        ${itemsHtml ? `<ul style="margin:8px 0 0;padding-left:18px;">${itemsHtml}</ul>` : ""}
        ${sync && rep.new_count > 0 ? `<div style="margin-top:10px;"><button type="button" class="btn btn-primary btn-sm" id="radarReloadBtn">↻ Tải lại trang để xem văn bản mới</button></div>` : ""}
      </div>`;
      document.getElementById("radarReloadBtn")?.addEventListener("click", () => location.reload());
      toast(`Radar hoàn tất: +${rep.new_count} văn bản mới.`);
    } catch (err) {
      out.innerHTML = `<div style="padding:12px;border-radius:10px;background:var(--st-expired-bg);color:var(--st-expired-fg);">Lỗi Radar: ${esc(err.message)}</div>`;
    }
  }

  /* ==================== DRAWER / MODAL / CMD+K / CSV ==================== */
  const DRAWER_HISTORY = [];
  let _currentDrawerKey = null;

  function cpGoogleUrl(query) {
    const q = String(query || "").trim();
    return `https://www.google.com/search?q=${encodeURIComponent(`site:vanban.chinhphu.vn "${q}"`)}`;
  }

  function getLegalBasisList(doc) {
    if (!doc) return [];
    const list = [];
    const seen = new Set();
    const pushItem = (rawItem) => {
      if (!rawItem) return;
      const so = String(rawItem.so || "").trim();
      const ten = String(rawItem.ten || "").trim();
      let resolvedKey = rawItem.key && DOC_MAP.has(rawItem.key) ? rawItem.key : "";
      if (!resolvedKey && so) {
        const k = resolveDocKeyFromText(so);
        if (k && k !== doc.key && DOC_MAP.has(k)) resolvedKey = k;
      }
      if (!resolvedKey && ten) {
        const k = resolveDocKeyFromText(ten);
        if (k && k !== doc.key && DOC_MAP.has(k)) resolvedKey = k;
      }
      const sig = (resolvedKey || so || ten.slice(0, 50)).toLowerCase();
      if (!sig || sig === doc.key.toLowerCase() || seen.has(sig)) return;
      seen.add(sig);
      const targetDoc = resolvedKey ? DOC_MAP.get(resolvedKey) : null;
      list.push({
        so: so || (targetDoc ? docCode(targetDoc) : ""),
        ten: ten || (targetDoc ? targetDoc.ten_ngan || targetDoc.trich_yeu : ""),
        key: resolvedKey,
        targetDoc,
        docid: rawItem.docid || null,
        url: rawItem.url || "",
        pdf: rawItem.pdf || "",
        ngay_ban_hanh: rawItem.ngay_ban_hanh || "",
        co_quan: rawItem.co_quan || "",
        inferred: Boolean(rawItem.inferred),
      });
    };

    // 1. Nguồn căn cứ trích xuất trực tiếp từ PDF gốc / chuẩn hóa
    if (Array.isArray(doc.van_ban_can_cu) && doc.van_ban_can_cu.length) {
      for (const item of doc.van_ban_can_cu) pushItem(item);
    }

    // 2. Bổ sung tự động từ quan hệ hợp nhất / sửa đổi / trích yếu nếu PDF scan chưa tách được text
    if (!list.length) {
      for (const r of doc.quan_he || []) {
        if (r.doi_tuong && DOC_MAP.has(r.doi_tuong) && (r.loai === "hop_nhat_tu" || r.loai === "sua_doi")) {
          const td = DOC_MAP.get(r.doi_tuong);
          pushItem({ so: docCode(td), ten: td.ten_ngan || td.trich_yeu, key: td.key, inferred: true });
        }
      }
      const blob = `${doc.trich_yeu || ""} ${doc.tom_tat || ""}`;
      const re = /(\d+(?:\.\d+)?\/\d{4}\/(?:QH\d+|NĐ-CP|TT-[A-ZĐ]+|QĐ-[A-ZĐ]+|NQ-[A-ZĐ]+)|\d+\/VBHN-[A-ZĐ\-]+)/gi;
      let m;
      while ((m = re.exec(blob)) !== null) {
        const code = m[1];
        const k = resolveDocKeyFromText(code);
        if (k && k !== doc.key && DOC_MAP.has(k)) {
          const td = DOC_MAP.get(k);
          pushItem({ so: docCode(td), ten: td.ten_ngan || td.trich_yeu, key: td.key, inferred: true });
        } else if (code.toLowerCase() !== String(doc.so || "").split(/\s+/)[0].toLowerCase()) {
          pushItem({ so: code, ten: `Văn bản liên quan dẫn chiếu (${code})`, inferred: true });
        }
      }
      // Gắn Luật gốc chuyên ngành nếu là Nghị định / Thông tư / Quyết định / VBHN
      const isSubLaw = doc.loai && doc.loai !== "Luật" && doc.loai !== "Bộ luật";
      if (isSubLaw) {
        if (doc.pillar === "thuy-loi" && DOC_MAP.has("luat-08-2017-qh14")) {
          const lt = DOC_MAP.get("luat-08-2017-qh14");
          pushItem({ so: docCode(lt), ten: `${lt.ten_ngan || lt.trich_yeu} (Luật gốc ngành Thủy lợi)`, key: lt.key, inferred: true });
        } else if (doc.pillar === "dat-dai" && DOC_MAP.has("luat-31-2024-qh15")) {
          const ld = DOC_MAP.get("luat-31-2024-qh15");
          pushItem({ so: docCode(ld), ten: `${ld.ten_ngan || ld.trich_yeu} (Luật gốc ngành Đất đai)`, key: ld.key, inferred: true });
        }
      }
    }
    return list;
  }

  function openExternalBasisDrawer(item, fromKey) {
    if (fromKey && DOC_MAP.has(fromKey)) {
      if (DRAWER_HISTORY[DRAWER_HISTORY.length - 1] !== fromKey) DRAWER_HISTORY.push(fromKey);
    }
    _currentDrawerKey = null;
    const prevKey = DRAWER_HISTORY.length ? DRAWER_HISTORY[DRAWER_HISTORY.length - 1] : "";
    const prevDoc = prevKey ? DOC_MAP.get(prevKey) : null;
    const query = item.so || item.ten || "";
    const tvplLink = `https://thuvienphapluat.vn/page/tim-van-ban.aspx?keyword=${encodeURIComponent(query)}`;
    const hasVerifiedCp = Boolean(item.url && item.url.includes("docid="));
    const cpDirectLink = hasVerifiedCp ? item.url : cpGoogleUrl(query);

    document.getElementById("drawerBadges").innerHTML =
      `<span class="badge badge-upcoming">📜 Văn bản căn cứ liên ngành</span> ${hasVerifiedCp ? `<span class="badge badge-active">✓ Nguồn: Cổng TTĐT Chính phủ</span>` : `<span class="badge badge-verify">Tra cứu nguồn chính thức</span>`}`;
    document.getElementById("drawerTitle").textContent = item.so ? `${item.so} · ${item.ten}` : item.ten;

    const bodyEl = document.getElementById("drawerBody");
    bodyEl.innerHTML = `
      ${
        prevDoc
          ? `<div class="drawer-back-bar">
              <span>Đang xem văn bản căn cứ của <strong>${esc(docCode(prevDoc))}</strong></span>
              <button type="button" class="btn btn-primary btn-sm" id="drawerBackBtn">← Quay lại ${esc(docCode(prevDoc))}</button>
            </div>`
          : ""
      }
      <div style="padding:14px 16px;border-radius:11px;background:var(--bg-surface);border:1px solid var(--border);margin-bottom:14px;">
        <div style="font-size:0.8rem;font-weight:700;color:var(--ink-muted);text-transform:uppercase;margin-bottom:4px;">Thông tin văn bản căn cứ</div>
        <div style="font-size:1.02rem;font-weight:700;color:var(--accent-brand);margin-bottom:6px;">${esc(item.so || "Văn bản quy phạm pháp luật")}</div>
        <div style="font-size:0.92rem;color:var(--ink);line-height:1.55;margin-bottom:${item.ngay_ban_hanh || item.co_quan ? "8px" : "0"};">${esc(item.ten)}</div>
        ${
          item.ngay_ban_hanh || item.co_quan
            ? `<div class="drawer-meta-grid">
                ${item.co_quan ? `<div><strong>Cơ quan:</strong> ${esc(item.co_quan)}</div>` : ""}
                ${item.ngay_ban_hanh ? `<div><strong>Ban hành:</strong> ${fmtDate(item.ngay_ban_hanh)}</div>` : ""}
              </div>`
            : ""
        }
      </div>

      <div style="display:grid;gap:9px;">
        ${
          item.pdf
            ? `<button type="button" class="btn btn-primary" id="extBasisViewPdfBtn">👁️ Xem &amp; tìm chữ trong PDF gốc ngay trong App</button>
               <a href="${esc(item.pdf)}" target="_blank" rel="noopener" class="btn btn-outline">⬇️ Tải toàn văn PDF gốc Cổng Chính phủ ↗</a>`
            : ""
        }
        ${
          hasVerifiedCp
            ? `<a href="${esc(cpDirectLink)}" target="_blank" rel="noopener" class="btn ${item.pdf ? "btn-outline" : "btn-primary"}">🌐 Mở trang văn bản trên Cổng Chính phủ (vanban.chinhphu.vn) ↗</a>`
            : `<a href="${esc(tvplLink)}" target="_blank" rel="noopener" class="btn btn-primary">📚 Xem toàn văn trên Thư Viện Pháp Luật (TVPL) ↗</a>`
        }
        ${
          hasVerifiedCp
            ? `<a href="${esc(tvplLink)}" target="_blank" rel="noopener" class="btn btn-outline">📚 Xem toàn văn &amp; lược đồ trên Thư Viện Pháp Luật (TVPL) ↗</a>`
            : `<a href="${esc(cpDirectLink)}" target="_blank" rel="noopener" class="btn btn-outline">🔍 Tìm chính xác trên vanban.chinhphu.vn qua Google ↗</a>`
        }
      </div>
    `;
    bodyEl.scrollTop = 0;

    document.getElementById("extBasisViewPdfBtn")?.addEventListener("click", () => {
      openPdfViewer(`${item.so || "Văn bản căn cứ"} — ${item.ten || ""}`, item.pdf);
    });

    document.getElementById("drawerBackBtn")?.addEventListener("click", () => {
      const k = DRAWER_HISTORY.pop();
      if (k && DOC_MAP.has(k)) openDocDrawer(k, { isBack: true });
    });
    document.getElementById("drawerBackdrop")?.classList.add("open");
  }

  function openDocDrawer(key, opts = {}) {
    const d = DOC_MAP.get(key);
    if (!d) return;
    // Mở trang chi tiết văn bản toàn trang 7 tab (thay thế popup drawer cũ)
    if (window.DOC_DETAIL && typeof window.DOC_DETAIL.open === "function" && !opts.forceDrawer) {
      window.DOC_DETAIL.open(key, opts);
      return;
    }
    if (opts.fromKey && opts.fromKey !== key && DOC_MAP.has(opts.fromKey)) {
      if (DRAWER_HISTORY[DRAWER_HISTORY.length - 1] !== opts.fromKey) DRAWER_HISTORY.push(opts.fromKey);
    } else if (!opts.isBack && _currentDrawerKey && _currentDrawerKey !== key && document.getElementById("drawerBackdrop")?.classList.contains("open")) {
      if (DRAWER_HISTORY[DRAWER_HISTORY.length - 1] !== _currentDrawerKey) DRAWER_HISTORY.push(_currentDrawerKey);
    } else if (!opts.isBack && !document.getElementById("drawerBackdrop")?.classList.contains("open")) {
      DRAWER_HISTORY.length = 0;
    }
    _currentDrawerKey = key;

    const st = computeStatus(d);
    const note = STATE.notes[key] || "";
    const isSaved = STATE.bookmarks.includes(key);
    const artCount = getDocArticleCount(key);

    document.getElementById("drawerBadges").innerHTML =
      `${pillarBadge(d.pillar)} <span class="badge ${st.cls}">${esc(st.label)}</span> <span class="badge badge-verify">${esc(d.loai || "Văn bản")}</span> ${verifyBadge(d)}`;
    document.getElementById("drawerTitle").textContent = `${docCode(d)} · ${d.ten_ngan || d.trich_yeu}`;

    const relHtml = [];
    if (Array.isArray(d.duoc_hop_nhat_tai) && d.duoc_hop_nhat_tai.length) {
      relHtml.push(
        `<div><strong>📘 Được hợp nhất tại:</strong> ${d.duoc_hop_nhat_tai
          .map((r) => `<button type="button" class="btn btn-outline btn-sm" data-doc-key="${esc(r.key)}">${esc(r.so)}</button>`)
          .join(" ")}</div>`
      );
    } else if (typeof d.duoc_hop_nhat_tai === "string" && d.duoc_hop_nhat_tai.trim()) {
      relHtml.push(`<div><strong>📘 Được hợp nhất tại:</strong> ${esc(d.duoc_hop_nhat_tai)}</div>`);
    }
    if (Array.isArray(d.bi_sua_doi_boi) && d.bi_sua_doi_boi.length) {
      relHtml.push(
        `<div><strong>✏️ Bị sửa đổi, bổ sung bởi:</strong> ${d.bi_sua_doi_boi
          .map((r) => (r.key ? `<button type="button" class="btn btn-outline btn-sm" data-doc-key="${esc(r.key)}">${esc(r.so)}</button>` : esc(r)))
          .join(" ")}</div>`
      );
    }
    if (Array.isArray(d.bi_bai_bo_mot_phan) && d.bi_bai_bo_mot_phan.length) {
      relHtml.push(
        `<div><strong>⚠️ Bị bãi bỏ một phần:</strong> ${d.bi_bai_bo_mot_phan
          .map((r) => (typeof r === "string" ? esc(r) : `${esc(r.so)} (${esc(r.phan || r.can_cu || "")})`))
          .join("; ")}</div>`
      );
    }
    if (Array.isArray(d.bi_thay_the_boi) && d.bi_thay_the_boi.length) {
      relHtml.push(
        `<div><strong>🔄 Bị thay thế / bãi bỏ bởi:</strong> ${d.bi_thay_the_boi
          .map((r) => (r.key ? `<button type="button" class="btn btn-outline btn-sm" data-doc-key="${esc(r.key)}">${esc(r.so)}${r.tu_ngay ? ` (từ ${fmtDate(r.tu_ngay)})` : ""}</button>` : esc(r)))
          .join(" ")}</div>`
      );
    }
    if (Array.isArray(d.quan_he) && d.quan_he.length) {
      const labelMap = { sua_doi: "Sửa đổi", thay_the: "Thay thế/Bãi bỏ", bai_bo_mot_phan: "Bãi bỏ 1 phần", hop_nhat_tu: "Hợp nhất từ" };
      relHtml.push(
        `<div><strong>🔗 Tác động lên văn bản khác:</strong><ul style="margin:5px 0 0;padding-left:18px;">${d.quan_he
          .map((r) => {
            const td = DOC_MAP.get(r.doi_tuong);
            return `<li><strong>${labelMap[r.loai] || esc(r.loai)}:</strong> ${td ? `<a href="#" data-doc-key="${esc(r.doi_tuong)}">${esc(docCode(td))}</a>` : esc(r.doi_tuong)} ${r.phan ? `(${esc(r.phan)})` : ""}${r.can_cu ? ` — <em>${esc(r.can_cu)}</em>` : ""}</li>`;
          })
          .join("")}</ul></div>`
      );
    }

    const filesHtml = (d.files || []).length
      ? d.files
          .map((f, i) => {
            const u = typeof f === "string" ? f : f.url || "";
            const lbl = typeof f === "object" && f.label ? f.label : (d.files.length === 1 ? "Toàn văn (PDF Cổng CP)" : `Toàn văn / Phụ lục #${i + 1} (PDF Cổng CP)`);
            const pgs = typeof f === "object" && f.pages ? ` (${f.pages} tr)` : "";
            if (!u) return "";
            if (u.toLowerCase().endsWith(".pdf")) {
              return `<div style="display:inline-flex;gap:4px;align-items:center;">
                <button type="button" class="btn btn-primary btn-sm" data-open-pdf="${esc(u)}" data-pdf-title="${esc(docCode(d) + " — " + lbl)}">👁️ Xem PDF: ${esc(lbl)}${pgs}</button>
                <a href="${esc(u)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm" title="Tải / mở PDF ở tab mới">↗</a>
              </div>`;
            }
            return `<a href="${esc(u)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">📄 ${esc(lbl)}${pgs} ↗</a>`;
          })
          .join("")
      : d.nguon
      ? `<a href="${esc(d.nguon)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">Mở trang nguồn công bố ↗</a>`
      : "";

    const grpName = groupName(d.group);
    const supInfo = findSupersedingDoc(d);
    const prevKey = DRAWER_HISTORY.length ? DRAWER_HISTORY[DRAWER_HISTORY.length - 1] : "";
    const prevDoc = prevKey ? DOC_MAP.get(prevKey) : null;
    const backBarHtml = prevDoc
      ? `<div class="drawer-back-bar">
          <span>Đang xem từ liên kết của <strong>${esc(docCode(prevDoc))}</strong></span>
          <button type="button" class="btn btn-primary btn-sm" id="drawerBackBtn">← Quay lại ${esc(docCode(prevDoc))}</button>
        </div>`
      : "";

    const basisItems = getLegalBasisList(d);
    const basisBoxHtml = basisItems.length
      ? `<div class="basis-box">
          <div class="basis-head">
            <strong style="font-size:0.9rem;">📜 Văn bản căn cứ ban hành (${basisItems.length})</strong>
            <span style="font-size:0.76rem;color:var(--ink-muted);">Bấm vào từng văn bản để xem trực tiếp</span>
          </div>
          <div class="basis-list">
            ${basisItems
              .map((b, idx) => {
                if (b.targetDoc) {
                  const bst = computeStatus(b.targetDoc);
                  return `<button type="button" class="basis-item in-kho" data-basis-doc="${esc(b.targetDoc.key)}">
                    <div class="basis-item-main">
                      <div class="basis-item-top">
                        <span class="basis-item-code">${esc(b.so || docCode(b.targetDoc))}</span>
                        <span class="badge ${bst.cls}">${esc(bst.label)}</span>
                        <span class="badge badge-verify">✓ Trong Sổ tay</span>
                      </div>
                      <div class="basis-item-name">${esc(b.ten)}</div>
                    </div>
                    <span class="basis-item-arrow">→</span>
                  </button>`;
                }
                return `<button type="button" class="basis-item ext-law" data-basis-ext="${idx}">
                  <div class="basis-item-main">
                    <div class="basis-item-top">
                      <span class="basis-item-code">${esc(b.so || "Văn bản căn cứ")}</span>
                      ${b.pdf ? `<span class="badge badge-active">✓ Có PDF Cổng CP</span>` : b.url ? `<span class="badge badge-vbhn">✓ Cổng CP</span>` : `<span class="badge badge-upcoming">📚 Tra cứu TVPL</span>`}
                    </div>
                    <div class="basis-item-name">${esc(b.ten)}</div>
                  </div>
                  <span class="basis-item-arrow">→</span>
                </button>`;
              })
              .join("")}
          </div>
        </div>`
      : "";

    const drawerBannerHtml = supInfo
      ? `<div class="cmp-amend-banner">
          <div>
            <strong>⚠️ ${esc(supInfo.type)}:</strong>
            <mark class="legal-hl hl-change" tabindex="0" data-target-key="${esc(supInfo.doc.key)}" data-source-key="${esc(d.key)}" data-change-type="${esc(supInfo.type)}" data-note="${esc(supInfo.note)}">${esc(docCode(supInfo.doc))}</mark>
            ${supInfo.note ? ` — <span>${esc(supInfo.note)}</span>` : ""}
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="drawerQuickCmpBtn">⚖️ So sánh ngay</button>
        </div>`
      : "";

    const bodyEl = document.getElementById("drawerBody");
    bodyEl.innerHTML = `
      ${backBarHtml}
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;">
        <button type="button" class="btn ${isSaved ? "btn-gold" : "btn-outline"} btn-sm" id="drawerBmBtn">${isSaved ? "★ Đã lưu vào mục đánh dấu" : "☆ Lưu văn bản"}</button>
        <button type="button" class="btn btn-primary btn-sm" id="drawerCompareBtn">⚖️ So sánh văn bản</button>
        <button type="button" class="btn btn-gold btn-sm" id="drawerExportDocxBtn">📝 Xuất Word (.docx)</button>
        ${artCount > 0 ? `<button type="button" class="btn btn-outline btn-sm" id="drawerReadArtsBtn">📖 Đọc toàn văn ${artCount} điều luật</button>` : ""}
        ${d.nguon ? `<a href="${esc(d.nguon)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">${d.nguon.includes("vbpl.vn") ? "🌐 CSDL Quốc gia VBPL ↗" : "🌐 Cổng nguồn gốc ↗"}</a>` : ""}
        <a href="${esc(tvplUrl(d))}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">📚 Tra cứu TVPL ↗</a>
      </div>

      ${drawerBannerHtml}

      <div style="padding:13px 15px;border-radius:11px;background:var(--bg-surface);border:1px solid var(--border);margin-bottom:14px;font-size:0.88rem;">
        <div style="font-weight:700;margin-bottom:8px;color:var(--ink);line-height:1.45;">${esc(d.trich_yeu || d.ten_ngan || "")}</div>
        <div class="drawer-meta-grid">
          <div><strong>Cơ quan:</strong> ${esc(d.co_quan || "—")}</div>
          <div><strong>Người ký:</strong> ${esc(d.nguoi_ky || "—")}</div>
          <div><strong>Ban hành:</strong> ${fmtDate(d.ngay_ban_hanh)}</div>
          <div><strong>Hiệu lực:</strong> ${fmtDate(d.ngay_hieu_luc)}</div>
          <div><strong>Hết hiệu lực:</strong> ${fmtDate(d.het_hieu_luc)}</div>
          <div><strong>Xác minh:</strong> ${esc(cleanSourceLabel(d.nguon_xac_minh) || "vanban.chinhphu.vn")}</div>
          ${grpName ? `<div style="grid-column:1/-1;"><strong>Nhóm chuyên ngành:</strong> ${esc(grpName)}</div>` : ""}
        </div>
      </div>

      ${d.tom_tat ? `<div style="margin-bottom:14px;"><strong style="display:block;margin-bottom:4px;">📌 Tóm tắt nghiệp vụ &amp; phạm vi áp dụng</strong><div style="font-size:0.9rem;color:var(--ink-2);line-height:1.6;">${annotateHtml(d.tom_tat, d)}</div></div>` : ""}
      ${d.chuyen_tiep ? `<div style="padding:11px 13px;border-radius:10px;background:var(--st-upcoming-bg);color:var(--st-upcoming-fg);font-size:0.86rem;margin-bottom:14px;"><strong>⏱️ Quy định chuyển tiếp:</strong> ${annotateHtml(d.chuyen_tiep, d)}</div>` : ""}
      ${d.ghi_chu ? `<div style="padding:10px 12px;border-radius:9px;background:var(--bg-surface-2);font-size:0.84rem;color:var(--ink-2);margin-bottom:14px;"><strong>Lưu ý:</strong> ${annotateHtml(d.ghi_chu, d)}</div>` : ""}

      ${basisBoxHtml}

      ${relHtml.length ? `<div style="display:grid;gap:9px;padding:13px 15px;border-radius:11px;border:1px solid var(--border);margin-bottom:14px;font-size:0.85rem;">${relHtml.join("")}</div>` : ""}

      <div style="margin-bottom:16px;">
        <strong style="display:block;margin-bottom:7px;font-size:0.88rem;">📎 Tệp PDF &amp; Phụ lục chính thức</strong>
        <div style="display:flex;flex-wrap:wrap;gap:7px;">${filesHtml}</div>
      </div>

      <div style="border-top:1px solid var(--border);padding-top:12px;">
        <label class="field-lbl" for="drawerNoteInput">📝 Ghi chú nghiệp vụ cá nhân (tự lưu trên thiết bị)</label>
        <textarea id="drawerNoteInput" class="field-ctrl" rows="3" placeholder="Ghi chú số quyết định tỉnh, đơn giá địa phương hoặc điểm cần lưu ý cho hồ sơ...">${esc(note)}</textarea>
      </div>
    `;
    bodyEl.scrollTop = 0;

    bindDocCards(bodyEl);
    document.getElementById("drawerBackBtn")?.addEventListener("click", () => {
      const k = DRAWER_HISTORY.pop();
      if (k && DOC_MAP.has(k)) openDocDrawer(k, { isBack: true });
    });
    bodyEl.querySelectorAll("[data-basis-doc]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        openDocDrawer(btn.dataset.basisDoc, { fromKey: key });
      });
    });
    bodyEl.querySelectorAll("[data-basis-ext]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const item = basisItems[Number(btn.dataset.basisExt)];
        if (item) openExternalBasisDrawer(item, key);
      });
    });
    document.getElementById("drawerBmBtn")?.addEventListener("click", () => {
      toggleBookmark(key);
      openDocDrawer(key, { isBack: true });
    });
    document.getElementById("drawerCompareBtn")?.addEventListener("click", () => openCompare(key));
    document.getElementById("drawerExportDocxBtn")?.addEventListener("click", () => {
      if (!window.DOCX_EXPORT) return toast("Chưa nạp bộ xuất Word.");
      window.DOCX_EXPORT.exportDocProfileDocx({
        doc: d,
        code: docCode(d),
        statusLabel: st.label,
        grpName,
        basisItems,
        note: STATE.notes[key] || "",
        refDateFmt: fmtDate(STATE.refDate),
        fmtDateFn: fmtDate,
      });
      toast("Đã xuất Phiếu hồ sơ văn bản (.docx) chuẩn NĐ 30/2020/NĐ-CP.");
    });
    bodyEl.querySelectorAll("[data-open-pdf]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        openPdfViewer(btn.dataset.pdfTitle, btn.dataset.openPdf);
      });
    });
    document.getElementById("drawerQuickCmpBtn")?.addEventListener("click", () => {
      if (supInfo) openCompare(key, supInfo.doc.key);
    });
    document.getElementById("drawerReadArtsBtn")?.addEventListener("click", () => {
      closeDrawer();
      STATE.artDoc = key;
      STATE.artSearch = "";
      const inp = document.getElementById("artGlobalSearch");
      if (inp) inp.value = "";
      setView("articles");
    });
    document.getElementById("drawerNoteInput")?.addEventListener("input", (e) => {
      STATE.notes[key] = e.target.value;
      saveLS(STORAGE_KEYS.notes, STATE.notes);
    });
    document.getElementById("drawerBackdrop")?.classList.add("open");
  }

  function openBookmarksDrawer() {
    document.getElementById("drawerBadges").innerHTML = `<span class="badge badge-new">★ Đã lưu (${STATE.bookmarks.length})</span>`;
    document.getElementById("drawerTitle").textContent = "Danh mục Văn bản Đã đánh dấu";
    const items = STATE.bookmarks.map((k) => DOC_MAP.get(k)).filter(Boolean);
    const bodyEl = document.getElementById("drawerBody");
    bodyEl.innerHTML = items.length
      ? items
          .map(
            (d) => `<div class="panel-box" style="margin-bottom:8px;cursor:pointer;padding:13px 15px;" data-doc-key="${esc(d.key)}">
          <strong style="color:var(--accent-brand);">${esc(docCode(d))}</strong> — ${esc(d.ten_ngan || d.trich_yeu)}
          ${STATE.notes[d.key] ? `<div style="font-size:0.8rem;color:var(--ink-2);background:var(--accent-gold-soft);padding:6px 8px;border-radius:6px;margin-top:6px;">📝 ${esc(STATE.notes[d.key])}</div>` : ""}
        </div>`
          )
          .join("")
      : `<p style="color:var(--ink-muted);">Chưa có văn bản nào được đánh dấu ★.</p>`;
    bindDocCards(bodyEl);
    document.getElementById("drawerBackdrop")?.classList.add("open");
  }

  function closeDrawer() {
    DRAWER_HISTORY.length = 0;
    _currentDrawerKey = null;
    document.getElementById("drawerBackdrop")?.classList.remove("open");
  }

  function updateBookmarkBadge() {
    const el = document.getElementById("bookmarkCount");
    if (el) el.textContent = String(STATE.bookmarks.length);
  }

  function openCmdModal() {
    document.getElementById("cmdBackdrop")?.classList.add("open");
    const inp = document.getElementById("cmdInput");
    if (inp) {
      inp.value = "";
      renderCmdResults("");
      setTimeout(() => inp.focus(), 40);
    }
  }

  function closeCmdModal() {
    document.getElementById("cmdBackdrop")?.classList.remove("open");
  }

  function renderCmdResults(raw) {
    const box = document.getElementById("cmdResults");
    if (!box) return;
    const pq = parseSearchQuery(raw);

    const docMatches = (MASTER.docs || [])
      .map((d) => {
        if (!pq.groups.length) return { d, sc: 1 };
        const f = docSearchFields(d);
        return { d, sc: matchScore(f.full, pq, f.primary, f.code) };
      })
      .filter((x) => x.sc > 0)
      .sort((a, b) => (b.sc !== a.sc ? b.sc - a.sc : compareDocsNewest(a.d, b.d)))
      .slice(0, 10)
      .map((x) => x.d);

    const artScored = [];
    if (pq.groups.length) {
      for (const [docKey, arr] of Object.entries(ARTICLES.by_doc || {})) {
        const d = DOC_MAP.get(docKey);
        for (const a of arr) {
          const f = articleSearchFields(docKey, a);
          const sc = matchScore(f.full, pq, f.primary);
          if (sc > 0) artScored.push({ docKey, soVb: d ? docCode(d) : docKey, a, sc });
        }
      }
      artScored.sort((x, y) => y.sc - x.sc);
    }
    const artMatches = artScored.slice(0, 8);

    const formMatches = FORMS
      .map((f) => {
        if (!pq.groups.length) return { f, sc: 1 };
        const sf = formSearchFields(f);
        return { f, sc: matchScore(sf.full, pq, sf.primary) };
      })
      .filter((x) => x.sc > 0)
      .sort((a, b) => b.sc - a.sc)
      .slice(0, 6)
      .map((x) => x.f);

    let html = "";
    if (docMatches.length) {
      html += `<div style="font-size:0.78rem;font-weight:700;color:var(--accent-forest);margin:4px 0 6px;">📚 VĂN BẢN (${docMatches.length})</div>`;
      html += docMatches
        .map(
          (d) => `<button type="button" class="cmd-item" data-cmd-doc="${esc(d.key)}">
          <strong>${esc(docHeading(d))}</strong>
          <span style="font-size:0.8rem;color:var(--ink-muted);">${d.pillar === "thuy-loi" ? "💧 Thủy lợi" : "🗺️ Đất đai"} · ${esc(groupName(d.group))}</span>
        </button>`
        )
        .join("");
    }
    if (artMatches.length) {
      html += `<div style="font-size:0.78rem;font-weight:700;color:var(--accent-brand);margin:10px 0 6px;">⚖️ ĐIỀU LUẬT TOÀN VĂN (${artMatches.length})</div>`;
      html += artMatches
        .map(
          ({ docKey, soVb, a }) => `<button type="button" class="cmd-item" data-cmd-art="${esc(docKey)}" data-cmd-q="${esc(raw)}">
          <strong>${esc(soVb)} · Điều ${esc(a.so)}. ${esc(cleanFn(a.ten))}</strong>
          <span style="font-size:0.8rem;color:var(--ink-muted);">${esc(cleanFn((a.noi_dung || [])[0] || "").slice(0, 120))}…</span>
        </button>`
        )
        .join("");
    }
    if (formMatches.length) {
      html += `<div style="font-size:0.78rem;font-weight:700;color:var(--accent-land);margin:10px 0 6px;">📄 BIỂU MẪU (${formMatches.length})</div>`;
      html += formMatches
        .map(
          (f) => `<button type="button" class="cmd-item" data-cmd-form="${esc(raw)}">
          <strong>${esc(f.loai)} ${esc(f.so)} (${esc(f.so_vb)}) · ${esc(f.ten)}</strong>
          <span style="font-size:0.8rem;color:var(--ink-muted);">${esc(f.phu_luc)} · ${esc(f.phu_luc_ten)}</span>
        </button>`
        )
        .join("");
    }
    if (!html) {
      html = `<p style="color:var(--ink-muted);text-align:center;">Không tìm thấy kết quả phù hợp cho "${esc(raw)}".</p>`;
    }

    box.innerHTML = html;

    box.querySelectorAll("[data-cmd-doc]").forEach((b) => {
      b.addEventListener("click", () => {
        closeCmdModal();
        openDocDrawer(b.dataset.cmdDoc);
      });
    });
    box.querySelectorAll("[data-cmd-art]").forEach((b) => {
      b.addEventListener("click", () => {
        closeCmdModal();
        STATE.artDoc = b.dataset.cmdArt;
        STATE.artSearch = b.dataset.cmdQ;
        const inp = document.getElementById("artGlobalSearch");
        if (inp) inp.value = b.dataset.cmdQ;
        setView("articles");
      });
    });
    box.querySelectorAll("[data-cmd-form]").forEach((b) => {
      b.addEventListener("click", () => {
        closeCmdModal();
        STATE.formSearch = b.dataset.cmdForm;
        const inp = document.getElementById("formSearch");
        if (inp) inp.value = b.dataset.cmdForm;
        setView("forms");
      });
    });
  }

  function downloadFileBlob(blob, filename, mimeType) {
    if (window.AndroidBridge && typeof window.AndroidBridge.saveBase64File === "function") {
      const reader = new FileReader();
      reader.onloadend = () => {
        const res = String(reader.result || "");
        const b64 = res.includes(",") ? res.split(",")[1] : res;
        window.AndroidBridge.saveBase64File(filename, mimeType || "application/octet-stream", b64);
      };
      reader.readAsDataURL(blob);
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 1200);
  }

  function downloadCsv(filename, headers, rows) {
    const bom = "\uFEFF";
    const csv =
      bom +
      [headers, ...rows]
        .map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(","))
        .join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    downloadFileBlob(blob, filename, "text/csv");
    toast("Đã xuất tệp Excel (.CSV): " + filename);
  }

  function populateGroupSelect() {
    const optsHtml =
      `<option value="">Tất cả 12 nhóm chuyên ngành</option>` +
      (MASTER.groups || [])
        .map((g) => `<option value="${esc(g.id)}">${g.pillar === "thuy-loi" ? "💧" : "🗺️"} ${esc(g.name)}</option>`)
        .join("");
    const sel = document.getElementById("libGroupFilter");
    if (sel) sel.innerHTML = optsHtml;
    const homeSel = document.getElementById("homeFeedGroupFilter");
    if (homeSel) homeSel.innerHTML = optsHtml;
  }

  function applyBrandMeta() {
    const refEl = document.getElementById("footerRefDate");
    if (refEl) refEl.textContent = fmtDate(STATE.refDate);
    const buildEl = document.getElementById("footerBuildTime");
    if (buildEl) buildEl.textContent = MASTER.meta?.built_at || "—";
  }

  /* ==================== PWA / ANDROID APK INSTALL & MOBILE NAV ==================== */
  let _deferredInstallPrompt = null;

  function openInstallModal() {
    closeMobMoreSheet();
    document.getElementById("installModalBackdrop")?.classList.add("open");
  }

  function closeInstallModal() {
    document.getElementById("installModalBackdrop")?.classList.remove("open");
  }

  function openMobMoreSheet() {
    document.getElementById("mobileMoreBackdrop")?.classList.add("open");
  }

  function closeMobMoreSheet() {
    document.getElementById("mobileMoreBackdrop")?.classList.remove("open");
  }

  function initAppInstall() {
    const isStandalone =
      (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
      window.navigator.standalone === true ||
      new URLSearchParams(window.location.search).get("source") === "apk";

    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const banner = document.getElementById("installBanner");
    const openBtn = document.getElementById("openInstallBtn");
    const ua = navigator.userAgent || "";
    const isIOS = /iPhone|iPad|iPod/i.test(ua);
    const isAndroid = /Android/i.test(ua);

    if (isStandalone) {
      if (banner) banner.classList.remove("open");
      if (openBtn) openBtn.style.display = "none";
      return;
    }

    // Hiện banner tự động khi mở link (ẩn 24h nếu người dùng chủ động đóng)
    const dismissKey = "stpl_install_dismiss_until";
    const dismissedUntil = Number(loadLS(dismissKey, 0)) || 0;
    if (banner && Date.now() > dismissedUntil) {
      if (isIOS) {
        const apkBtn = document.getElementById("bannerApkBtn");
        if (apkBtn) apkBtn.style.display = "none";
      }
      setTimeout(() => banner.classList.add("open"), 450);
    }

    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      _deferredInstallPrompt = e;
      if (banner && Date.now() > dismissedUntil) banner.classList.add("open");
    });

    window.addEventListener("appinstalled", () => {
      _deferredInstallPrompt = null;
      if (banner) banner.classList.remove("open");
      closeInstallModal();
      toast("Đã cài đặt ứng dụng Sổ tay Pháp luật NT thành công!");
    });

    const triggerPwaInstall = async () => {
      if (_deferredInstallPrompt) {
        _deferredInstallPrompt.prompt();
        try {
          const choice = await _deferredInstallPrompt.userChoice;
          if (choice && choice.outcome === "accepted") {
            toast("Đang cài đặt ứng dụng lên màn hình chính...");
          }
        } catch {}
        _deferredInstallPrompt = null;
        return;
      }
      openInstallModal();
      const hint = document.getElementById("modalPwaHint");
      if (hint) {
        hint.style.display = "block";
        hint.innerHTML = isIOS
          ? "Trên iPhone/iPad: bấm nút <strong>Chia sẻ (⬆)</strong> ở Safari → chọn <strong>Thêm vào Màn hình chính</strong>."
          : isAndroid
          ? "Trình duyệt chưa bật cài PWA tự động: anh bấm <strong>⬇️ Tải file APK Android</strong> ở Cách 1 phía trên, hoặc bấm menu <strong>⋮ (3 chấm) → Cài đặt ứng dụng</strong> trên Chrome."
          : "Trên máy tính: bấm biểu tượng <strong>Cài đặt (⊕)</strong> bên phải thanh địa chỉ Chrome/Edge, hoặc tải file APK ở trên để gửi sang điện thoại Android.";
      }
    };

    openBtn?.addEventListener("click", openInstallModal);
    document.getElementById("mobSheetInstallBtn")?.addEventListener("click", openInstallModal);
    document.getElementById("closeInstallModalBtn")?.addEventListener("click", closeInstallModal);
    document.getElementById("installModalBackdrop")?.addEventListener("click", (e) => {
      if (e.target.id === "installModalBackdrop") closeInstallModal();
    });
    document.getElementById("bannerPwaBtn")?.addEventListener("click", triggerPwaInstall);
    document.getElementById("modalPwaInstallBtn")?.addEventListener("click", triggerPwaInstall);
    document.getElementById("bannerCloseBtn")?.addEventListener("click", () => {
      if (banner) banner.classList.remove("open");
      saveLS(dismissKey, Date.now() + 24 * 3600 * 1000);
    });
  }

  /* ==================== OFFLINE HIỆN TRƯỜNG & ĐỒNG BỘ PC ↔ ĐIỆN THOẠI ==================== */
  function buildPersonalBackupObj() {
    return {
      app: "so-tay-dat-dai-thuy-loi",
      version: 1,
      exported_at: new Date().toISOString(),
      bookmarks: Array.isArray(STATE.bookmarks) ? STATE.bookmarks : [],
      notes: STATE.notes && typeof STATE.notes === "object" ? STATE.notes : {},
      tracker: Array.isArray(STATE.tracker) ? STATE.tracker : [],
      themeIdx: STATE.themeIdx,
      fontScale: STATE.fontScale,
    };
  }

  function encodeSyncCode(obj) {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const b64 = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    return "STPLNT1:" + b64;
  }

  const MAX_SYNC_CHARS = 512 * 1024;
  const FORBIDDEN_OBJ_KEYS = new Set(["__proto__", "constructor", "prototype"]);
  const TRACKER_FIELDS = ["code", "topic", "date", "status", "clause", "form", "owner", "due"];

  function sanitizeTrackerRow(raw) {
    const clean = {};
    for (const f of TRACKER_FIELDS) {
      clean[f] = typeof raw[f] === "string" ? raw[f].slice(0, 400) : "";
    }
    return clean;
  }

  function decodeSyncCode(rawStr) {
    const clean = String(rawStr || "").trim();
    if (!clean) throw new Error("Mã đồng bộ trống.");
    if (clean.length > MAX_SYNC_CHARS) throw new Error("Gói đồng bộ vượt quá giới hạn an toàn (512 KB).");
    // Hỗ trợ dán cả nguyên link chứa #sync=STPLNT1:... hoặc dán nguyên mã STPLNT1:... hoặc dán JSON thuần
    let body = clean;
    const hashIdx = body.indexOf("#sync=");
    if (hashIdx !== -1) body = decodeURIComponent(body.slice(hashIdx + 6));
    if (body.length > MAX_SYNC_CHARS) throw new Error("Gói đồng bộ vượt quá giới hạn an toàn (512 KB).");
    if (body.startsWith("{")) return JSON.parse(body);
    if (!body.startsWith("STPLNT1:")) throw new Error("Định dạng mã đồng bộ không hợp lệ (cần bắt đầu bằng STPLNT1:).");
    const b64 = body.slice(8).replace(/-/g, "+").replace(/_/g, "/");
    const pad = b64.length % 4 ? "=".repeat(4 - (b64.length % 4)) : "";
    const bin = atob(b64 + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  function applyPersonalBackup(payload, mode = "merge") {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("Gói dữ liệu không hợp lệ.");
    const inBm = Array.isArray(payload.bookmarks)
      ? payload.bookmarks.filter((k) => typeof k === "string" && k.length > 0 && k.length <= 120 && !FORBIDDEN_OBJ_KEYS.has(k)).slice(0, 500)
      : [];
    const rawNotes = payload.notes && typeof payload.notes === "object" && !Array.isArray(payload.notes) ? payload.notes : {};
    const safeInNotes = Object.create(null);
    let nCount = 0;
    for (const [k, v] of Object.entries(rawNotes)) {
      if (nCount >= 500) break;
      if (!k || k.length > 120 || FORBIDDEN_OBJ_KEYS.has(k)) continue;
      const val = String(v ?? "").slice(0, 8000);
      if (val.trim()) {
        safeInNotes[k] = val;
        nCount++;
      }
    }
    const inTracker = Array.isArray(payload.tracker)
      ? payload.tracker.filter((r) => r && typeof r === "object" && !Array.isArray(r)).slice(0, 300).map(sanitizeTrackerRow)
      : [];

    if (mode === "replace") {
      STATE.bookmarks = [...new Set(inBm)];
      STATE.notes = Object.assign({}, safeInNotes);
      STATE.tracker = inTracker;
    } else {
      STATE.bookmarks = [...new Set([...(STATE.bookmarks || []), ...inBm])].slice(0, 500);
      const mergedNotes = Object.assign({}, STATE.notes || {});
      for (const [k, v] of Object.entries(safeInNotes)) {
        if (!FORBIDDEN_OBJ_KEYS.has(k)) mergedNotes[k] = v;
      }
      STATE.notes = mergedNotes;
      const existingTracker = [...(STATE.tracker || [])];
      const seenT = new Set(existingTracker.map((r) => `${r.code || ""}|${r.topic || ""}`.toLowerCase()));
      for (const r of inTracker) {
        if (existingTracker.length >= 300) break;
        const sig = `${r.code || ""}|${r.topic || ""}`.toLowerCase();
        if (!seenT.has(sig)) {
          existingTracker.push(r);
          seenT.add(sig);
        }
      }
      STATE.tracker = existingTracker;
    }

    if (typeof payload.themeIdx === "number" && THEMES[payload.themeIdx]) {
      STATE.themeIdx = payload.themeIdx;
      applyTheme();
    }
    if (typeof payload.fontScale === "number" && payload.fontScale >= 0.85 && payload.fontScale <= 1.25) {
      STATE.fontScale = payload.fontScale;
      applyFontScale();
    }

    saveLS(STORAGE_KEYS.bookmarks, STATE.bookmarks);
    saveLS(STORAGE_KEYS.notes, STATE.notes);
    saveLS(STORAGE_KEYS.tracker, STATE.tracker);
    updateBookmarkBadge();
    renderSyncSummary();
    if (STATE.view === "advisor") renderTracker();
    if (STATE.view === "library") renderLibrary();
    if (STATE.view === "overview") renderOverview();

    const noteCnt = Object.values(STATE.notes).filter((v) => String(v || "").trim()).length;
    toast(`Đồng bộ thành công (${mode === "replace" ? "ghi đè" : "gộp"}): ★ ${STATE.bookmarks.length} VB · 📝 ${noteCnt} ghi chú · 📋 ${STATE.tracker.length} hồ sơ.`);
  }

  function renderSyncSummary() {
    const el = document.getElementById("syncPersonalSummary");
    if (!el) return;
    const noteCnt = Object.values(STATE.notes || {}).filter((v) => String(v || "").trim()).length;
    el.innerHTML = `Dữ liệu hiện có trên máy này: <strong>★ ${STATE.bookmarks.length} văn bản đã lưu</strong> · <strong>📝 ${noteCnt} ghi chú</strong> · <strong>📋 ${STATE.tracker.length} hồ sơ theo dõi</strong>`;
  }

  function updateNetworkIndicator() {
    const online = navigator.onLine !== false;
    const bar = document.getElementById("offlineBar");
    const badge = document.getElementById("syncNetBadge");
    if (bar) bar.classList.toggle("open", !online);
    if (badge) {
      badge.className = `badge ${online ? "badge-active" : "badge-upcoming"}`;
      badge.textContent = online ? "🌐 Trực tuyến" : "📴 Đang Offline (dùng dữ liệu máy)";
    }
  }

  function requestOfflineStatus() {
    const info = document.getElementById("offlineCacheInfo");
    if (!("serviceWorker" in navigator) || !navigator.serviceWorker.controller) {
      if (info) info.textContent = "Mở qua HTTPS (Vercel/APK) để kích hoạt bộ nhớ đệm Offline.";
      return;
    }
    navigator.serviceWorker.controller.postMessage({ type: "GET_OFFLINE_STATUS" });
  }

  function openSyncModal() {
    closeMobMoreSheet();
    renderSyncSummary();
    updateNetworkIndicator();
    requestOfflineStatus();
    document.getElementById("syncModalBackdrop")?.classList.add("open");
  }

  function closeSyncModal() {
    document.getElementById("syncModalBackdrop")?.classList.remove("open");
  }

  function initOfflineAndSync() {
    updateNetworkIndicator();
    window.addEventListener("online", () => {
      updateNetworkIndicator();
      toast("🌐 Đã kết nối lại Internet.");
    });
    window.addEventListener("offline", () => {
      updateNetworkIndicator();
      toast("📴 Mất kết nối mạng — đã tự động chuyển sang Chế độ Offline hiện trường.");
    });

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", (event) => {
        const msg = event.data || {};
        const info = document.getElementById("offlineCacheInfo");
        const btn = document.getElementById("btnCacheOffline");
        if (msg.type === "OFFLINE_STATUS" && info) {
          info.textContent =
            msg.cachedCount >= msg.totalCore
              ? `✓ Đã lưu đầy đủ ${msg.cachedCount} tệp — Sẵn sàng đi hiện trường không cần 4G`
              : `Đã lưu ${msg.cachedCount} / ${msg.totalCore} tệp lõi (bấm nút bên cạnh để tải đủ)`;
        } else if (msg.type === "OFFLINE_PACK_READY") {
          const st = msg.stats || {};
          const mb = ((st.totalBytes || 0) / (1024 * 1024)).toFixed(2);
          if (info) info.textContent = `✓ Đã tải xong ${st.okCount}/${st.totalCount} tệp (${mb} MB) — Sẵn sàng chạy Offline 100%!`;
          if (btn) { btn.disabled = false; btn.textContent = "✓ Đã cập nhật gói Offline"; }
          toast(`Đã lưu xong gói Offline hiện trường (${mb} MB).`);
        }
      });
    }

    document.getElementById("openSyncBtn")?.addEventListener("click", openSyncModal);
    document.getElementById("mobSheetSyncBtn")?.addEventListener("click", openSyncModal);
    document.getElementById("closeSyncModalBtn")?.addEventListener("click", closeSyncModal);
    document.getElementById("syncModalBackdrop")?.addEventListener("click", (e) => {
      if (e.target.id === "syncModalBackdrop") closeSyncModal();
    });

    document.getElementById("btnCacheOffline")?.addEventListener("click", async () => {
      const btn = document.getElementById("btnCacheOffline");
      const info = document.getElementById("offlineCacheInfo");
      if (!("serviceWorker" in navigator)) {
        return toast("Trình duyệt không hỗ trợ lưu Offline.");
      }
      if (btn) { btn.disabled = true; btn.textContent = "⏳ Đang tải gói Offline..."; }
      if (info) info.textContent = "Đang tải toàn bộ 135 văn bản & 806 điều luật vào bộ nhớ máy...";
      try {
        const reg = await navigator.serviceWorker.ready;
        const worker = reg.active || navigator.serviceWorker.controller;
        if (worker) {
          worker.postMessage({ type: "CACHE_OFFLINE_PACK" });
        } else {
          if (btn) { btn.disabled = false; btn.textContent = "📥 Tải sẵn gói Offline (~2,6 MB)"; }
          toast("Hãy tải lại trang 1 lần để kích hoạt Service Worker.");
        }
      } catch (err) {
        if (btn) { btn.disabled = false; btn.textContent = "📥 Tải sẵn gói Offline (~2,6 MB)"; }
        toast("Lỗi tải gói Offline: " + err.message);
      }
    });

    document.getElementById("btnCopySyncCode")?.addEventListener("click", () => {
      const code = encodeSyncCode(buildPersonalBackupObj());
      navigator.clipboard?.writeText(code);
      const inp = document.getElementById("syncCodeInput");
      if (inp) inp.value = code;
      toast("Đã tạo & sao chép Mã đồng bộ (dán gửi qua Zalo sang máy kia).");
    });

    document.getElementById("btnCopySyncLink")?.addEventListener("click", () => {
      const code = encodeSyncCode(buildPersonalBackupObj());
      if (code.length > 4500) {
        navigator.clipboard?.writeText(code);
        toast("Dữ liệu ghi chú khá lớn — đã chép Mã đồng bộ thay vì Link (hoặc dùng Xuất file .json).");
        return;
      }
      const syncUrl = `${location.origin}${location.pathname}#sync=${encodeURIComponent(code)}`;
      navigator.clipboard?.writeText(syncUrl);
      toast("Đã sao chép Link đồng bộ 1 bấm! Gửi link này qua Zalo rồi bấm mở trên điện thoại/PC.");
    });

    document.getElementById("btnApplySyncCode")?.addEventListener("click", () => {
      const raw = document.getElementById("syncCodeInput")?.value || "";
      const mode = document.getElementById("syncImportMode")?.value || "merge";
      try {
        const obj = decodeSyncCode(raw);
        applyPersonalBackup(obj, mode);
        const inp = document.getElementById("syncCodeInput");
        if (inp) inp.value = "";
      } catch (err) {
        toast("Lỗi mã đồng bộ: " + err.message);
      }
    });

    document.getElementById("btnExportBackupJson")?.addEventListener("click", () => {
      const obj = buildPersonalBackupObj();
      const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json;charset=utf-8;" });
      const fname = `SoTayPhapLuat_Backup_${STATE.refDate}.json`;
      downloadFileBlob(blob, fname, "application/json");
      toast("Đã xuất file sao lưu: " + fname);
    });

    const fileInp = document.getElementById("inputImportBackupJson");
    document.getElementById("btnImportBackupJson")?.addEventListener("click", () => fileInp?.click());
    fileInp?.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const mode = document.getElementById("syncImportMode")?.value || "merge";
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const obj = JSON.parse(String(reader.result || "{}"));
          applyPersonalBackup(obj, mode);
        } catch (err) {
          toast("File sao lưu không hợp lệ: " + err.message);
        } finally {
          fileInp.value = "";
        }
      };
      reader.readAsText(file, "utf-8");
    });

    // Tự động nhận diện Link đồng bộ 1 bấm (#sync=STPLNT1:...) khi mở từ Zalo
    if (location.hash && location.hash.startsWith("#sync=")) {
      try {
        const payload = decodeSyncCode(location.hash);
        const noteCnt = Object.values(payload.notes || {}).filter((v) => String(v || "").trim()).length;
        const ok = window.confirm(
          `Phát hiện gói đồng bộ từ thiết bị khác:\n• ★ ${(payload.bookmarks || []).length} văn bản đã lưu\n• 📝 ${noteCnt} ghi chú cá nhân\n• 📋 ${(payload.tracker || []).length} hồ sơ theo dõi\n\nBấm OK để GỘP thông minh vào máy này (không mất dữ liệu cũ).`
        );
        if (ok) applyPersonalBackup(payload, "merge");
      } catch (err) {
        toast("Link đồng bộ không hợp lệ: " + err.message);
      } finally {
        try { history.replaceState(null, "", location.pathname + location.search); } catch {}
      }
    }
  }

  /* ==================== INIT & EVENTS ==================== */
  function init() {
    STATE.themeIdx = loadLS(STORAGE_KEYS.theme, 0);
    STATE.fontScale = Number(loadLS(STORAGE_KEYS.font, 1)) || 1;
    applyTheme();
    applyFontScale();
    applyBrandMeta();
    populateGroupSelect();
    updateBookmarkBadge();
    renderOverview();
    checkLiveServerStatus();
    initAppInstall();
    initOfflineAndSync();

    // Mobile Bottom Nav & More Sheet
    document.querySelectorAll("#mobileBottomNav [data-mob-view]").forEach((b) => {
      b.addEventListener("click", () => {
        closeMobMoreSheet();
        setView(b.dataset.mobView);
      });
    });
    document.getElementById("mobMoreBtn")?.addEventListener("click", openMobMoreSheet);
    document.getElementById("closeMobMoreBtn")?.addEventListener("click", closeMobMoreSheet);
    document.getElementById("mobileMoreBackdrop")?.addEventListener("click", (e) => {
      if (e.target.id === "mobileMoreBackdrop") closeMobMoreSheet();
    });
    document.querySelectorAll("[data-mob-jump]").forEach((b) => {
      b.addEventListener("click", () => {
        closeMobMoreSheet();
        setView(b.dataset.mobJump);
      });
    });

    document.querySelectorAll("#mainNav .nav-tab").forEach((b) => {
      b.addEventListener("click", () => setView(b.dataset.view));
    });
    document.querySelectorAll("[data-jump]").forEach((b) => {
      b.addEventListener("click", () => setView(b.dataset.jump));
    });
    document.getElementById("brandHomeBtn")?.addEventListener("click", (e) => {
      e.preventDefault();
      setView("overview");
    });

    // Time Machine (luôn tự động đồng bộ ngày hôm nay theo đồng hồ thực tế)
    const tp = document.getElementById("timePreset");
    const cd = document.getElementById("customRefDate");
    if (tp && tp.options.length > 0) {
      tp.options[0].value = TODAY_ISO;
      tp.options[0].textContent = `${fmtDate(TODAY_ISO)} (Hôm nay)`;
      tp.value = TODAY_ISO;
    }
    const advDateEl = document.getElementById("advDate");
    if (advDateEl) advDateEl.value = TODAY_ISO;
    tp?.addEventListener("change", () => {
      if (tp.value === "custom") {
        if (cd) {
          cd.style.display = "inline-block";
          cd.value = STATE.refDate;
          cd.focus();
        }
      } else {
        if (cd) cd.style.display = "none";
        STATE.refDate = tp.value;
        onRefDateChanged();
      }
    });
    cd?.addEventListener("change", () => {
      if (cd.value) {
        STATE.refDate = cd.value;
        onRefDateChanged();
      }
    });

    // Topbar actions
    document.getElementById("cycleThemeBtn")?.addEventListener("click", () => {
      STATE.themeIdx = (STATE.themeIdx + 1) % THEMES.length;
      applyTheme();
    });
    document.getElementById("fontDownBtn")?.addEventListener("click", () => {
      STATE.fontScale = Math.max(0.85, +(STATE.fontScale - 0.05).toFixed(2));
      applyFontScale();
    });
    document.getElementById("fontUpBtn")?.addEventListener("click", () => {
      STATE.fontScale = Math.min(1.25, +(STATE.fontScale + 0.05).toFixed(2));
      applyFontScale();
    });
    document.getElementById("openBookmarksBtn")?.addEventListener("click", openBookmarksDrawer);
    document.getElementById("closeDrawerBtn")?.addEventListener("click", closeDrawer);
    document.getElementById("drawerBackdrop")?.addEventListener("click", (e) => {
      if (e.target.id === "drawerBackdrop") closeDrawer();
    });

    // Cmd+K
    document.getElementById("openCmdSearch")?.addEventListener("click", openCmdModal);
    document.getElementById("closeCmdBtn")?.addEventListener("click", closeCmdModal);
    document.getElementById("cmdBackdrop")?.addEventListener("click", (e) => {
      if (e.target.id === "cmdBackdrop") closeCmdModal();
    });
    document.getElementById("cmdInput")?.addEventListener("input", (e) => renderCmdResults(e.target.value));

    // Homepage 4-tab Feed Table events
    document.querySelectorAll("#homeFeedTabs .feed-tab").forEach((b) => {
      b.addEventListener("click", () => {
        STATE.homeFeedTab = b.dataset.ftab;
        STATE.homeFeedLimit = 12;
        renderHomeFeed();
      });
    });
    document.querySelectorAll("#homeFeedPillarChips .chip").forEach((c) => {
      c.addEventListener("click", () => {
        STATE.homeFeedPillar = c.dataset.fpillar;
        STATE.homeFeedGroup = "";
        const gSel = document.getElementById("homeFeedGroupFilter");
        if (gSel) gSel.value = "";
        STATE.homeFeedLimit = 12;
        renderHomeFeed();
      });
    });
    document.getElementById("homeFeedGroupFilter")?.addEventListener("change", (e) => {
      STATE.homeFeedGroup = e.target.value;
      STATE.homeFeedLimit = 12;
      renderHomeFeed();
    });
    document.getElementById("homeFeedSearch")?.addEventListener("input", (e) => {
      STATE.homeFeedSearch = e.target.value;
      STATE.homeFeedLimit = 12;
      renderHomeFeed();
    });
    document.getElementById("homeFeedMoreBtn")?.addEventListener("click", () => {
      STATE.homeFeedLimit += 15;
      renderHomeFeed();
    });

    // Library filters
    document.getElementById("libSearch")?.addEventListener("input", (e) => {
      STATE.search = e.target.value;
      renderLibrary();
    });
    document.getElementById("libGroupFilter")?.addEventListener("change", (e) => {
      STATE.group = e.target.value;
      renderLibrary();
    });
    document.getElementById("libTypeFilter")?.addEventListener("change", (e) => {
      STATE.type = e.target.value;
      renderLibrary();
    });
    document.getElementById("libStatusFilter")?.addEventListener("change", (e) => {
      STATE.status = e.target.value;
      renderLibrary();
    });
    document.querySelectorAll("#libPillarChips .chip").forEach((c) => {
      c.addEventListener("click", () => {
        STATE.pillar = c.dataset.pillar;
        renderLibrary();
      });
    });
    document.querySelectorAll("#libStatusChips .chip").forEach((c) => {
      c.addEventListener("click", () => {
        STATE.status = c.dataset.st;
        renderLibrary();
      });
    });
    document.getElementById("resetLibFiltersBtn")?.addEventListener("click", () => {
      STATE.pillar = "all";
      STATE.group = "";
      STATE.type = "";
      STATE.status = "";
      STATE.search = "";
      renderLibrary();
    });
    document.getElementById("btnFilterNewlyAdded")?.addEventListener("click", () => {
      STATE.pillar = "all";
      STATE.group = "";
      STATE.type = "";
      STATE.status = "new_added";
      setView("library");
    });
    document.getElementById("exportDocsCsvBtn")?.addEventListener("click", () => {
      const rows = getFilteredDocs().map((d) => [
        docCode(d),
        d.pillar === "thuy-loi" ? "Thủy lợi" : "Đất đai",
        groupName(d.group),
        d.loai,
        d.ten_ngan,
        fmtDate(d.ngay_ban_hanh),
        fmtDate(d.ngay_hieu_luc),
        computeStatus(d).label,
        d.nguon || "",
      ]);
      downloadCsv(
        `danh_muc_dat_dai_thuy_loi_${STATE.refDate}.csv`,
        ["Số hiệu", "Lĩnh vực", "Nhóm chuyên ngành", "Loại", "Tên văn bản", "Ban hành", "Hiệu lực", "Trạng thái", "Nguồn"],
        rows
      );
    });

    // Matrix filter
    document.querySelectorAll("#matrixPillarChips .chip").forEach((c) => {
      c.addEventListener("click", () => {
        STATE.matrixPillar = c.dataset.mp;
        renderLineage();
      });
    });

    // Compare view & TVPL yellow highlight popover
    initLegalPopover();
    document.getElementById("cmpDocOld")?.addEventListener("change", (e) => {
      STATE.cmpOld = e.target.value;
      renderCompareView();
    });
    document.getElementById("cmpDocNew")?.addEventListener("change", (e) => {
      STATE.cmpNew = e.target.value;
      renderCompareView();
    });
    document.getElementById("cmpSwapBtn")?.addEventListener("click", () => {
      const tmp = STATE.cmpOld;
      STATE.cmpOld = STATE.cmpNew;
      STATE.cmpNew = tmp;
      renderCompareView();
    });
    document.querySelectorAll("#cmpModeChips .chip").forEach((c) => {
      c.addEventListener("click", () => {
        STATE.cmpMode = c.dataset.cmode;
        renderCompareView();
      });
    });
    document.getElementById("cmpCustomRunBtn")?.addEventListener("click", runCustomTextCompare);
    document.getElementById("cmpCustomClearBtn")?.addEventListener("click", () => {
      const o = document.getElementById("cmpCustomOld");
      const n = document.getElementById("cmpCustomNew");
      const out = document.getElementById("cmpCustomOutput");
      if (o) o.value = "";
      if (n) n.value = "";
      if (out) out.innerHTML = "";
    });

    // Advisor & 2 Calculators
    ["advTopic", "advStage", "advDate"].forEach((id) => {
      document.getElementById(id)?.addEventListener("change", updateAdvisorOutput);
    });
    ["calcMethod", "calcRegion", "calcScope", "calcCrop", "calcArea", "calcSeasons"].forEach((id) => {
      document.getElementById(id)?.addEventListener("input", updateIrrigationServiceCalc);
      document.getElementById(id)?.addEventListener("change", updateIrrigationServiceCalc);
    });
    ["corridorType", "corridorDist", "corridorLining"].forEach((id) => {
      document.getElementById(id)?.addEventListener("input", updateCorridorCalc);
      document.getElementById(id)?.addEventListener("change", updateCorridorCalc);
    });
    ["damHeight", "damVolume", "damSecurity", "damLastInspect"].forEach((id) => {
      document.getElementById(id)?.addEventListener("input", updateDamSafetyCalc);
      document.getElementById(id)?.addEventListener("change", updateDamSafetyCalc);
    });
    document.getElementById("penPillar")?.addEventListener("change", () => {
      if (window.LEGAL_TOOLS?.updateVphcPro) return;
      populatePenaltyActs();
      updatePenaltyCalc();
    });
    ["penAct", "penTarget", "penScale"].forEach((id) => {
      document.getElementById(id)?.addEventListener("change", () => {
        if (window.LEGAL_TOOLS?.updateVphcPro) return;
        updatePenaltyCalc();
      });
    });
    ["landArea", "landNewPrice", "landOldPrice", "landCase", "landK"].forEach((id) => {
      document.getElementById(id)?.addEventListener("input", updateLandFeeCalc);
      document.getElementById(id)?.addEventListener("change", updateLandFeeCalc);
    });

    // Tracker buttons
    document.getElementById("addTrackerRowBtn")?.addEventListener("click", () => {
      STATE.tracker.push({ code: `HS-${STATE.tracker.length + 1}`, topic: "", date: STATE.refDate, status: "Đang xử lý", clause: "", form: "", owner: "", due: "" });
      saveLS(STORAGE_KEYS.tracker, STATE.tracker);
      renderTracker();
    });
    document.getElementById("exportTrackerCsvBtn")?.addEventListener("click", () => {
      const rows = STATE.tracker.map((r) => [r.code, r.topic, r.date, r.status, r.clause, r.form, r.owner, r.due]);
      downloadCsv(
        `theo_doi_ho_so_dat_dai_thuy_loi_${STATE.refDate}.csv`,
        ["Mã hồ sơ", "Nhóm việc", "Ngày TN/Duyệt", "Trạng thái", "Điều khoản", "Biểu mẫu", "Người xử lý", "Hạn"],
        rows
      );
    });

    // Book controls (TOC modal + Prev/Next + Jump + Speak + Resize)
    document.getElementById("bookTocBtn")?.addEventListener("click", openBookTocModal);
    document.getElementById("bookPrevBtn")?.addEventListener("click", () => {
      const step = window.innerWidth < 960 ? 1 : 2;
      STATE.bookSpreadIdx = Math.max(0, STATE.bookSpreadIdx - step);
      renderBookSpread();
    });
    document.getElementById("bookNextBtn")?.addEventListener("click", () => {
      const step = window.innerWidth < 960 ? 1 : 2;
      STATE.bookSpreadIdx = Math.min(Math.max(0, STATE.bookPages.length - 1), STATE.bookSpreadIdx + step);
      renderBookSpread();
    });
    document.getElementById("bookJumpSelect")?.addEventListener("change", (e) => {
      STATE.bookSpreadIdx = Number(e.target.value);
      renderBookSpread();
    });
    document.getElementById("bookSpeakBtn")?.addEventListener("click", () => {
      if (!("speechSynthesis" in window)) return toast("Trình duyệt không hỗ trợ đọc giọng nói.");
      if (window.speechSynthesis.speaking) {
        window.speechSynthesis.cancel();
        toast("Đã dừng đọc trang.");
        return;
      }
      const txt = document.getElementById("bookSpread")?.innerText || "";
      const u = new SpeechSynthesisUtterance(txt.slice(0, 2000));
      u.lang = "vi-VN";
      const viVoice = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith("vi"));
      if (viVoice) u.voice = viVoice;
      window.speechSynthesis.speak(u);
      toast(viVoice ? "Đang đọc nội dung trang sách..." : "Đang đọc bằng giọng mặc định của hệ thống.");
    });
    window.addEventListener("resize", () => {
      if (STATE.view === "book") renderBookSpread();
    });

    // Articles & Forms search
    document.getElementById("artGlobalSearch")?.addEventListener("input", (e) => {
      STATE.artSearch = e.target.value;
      renderArticlesView();
    });
    document.getElementById("artDocFilter")?.addEventListener("input", (e) => {
      STATE.artDocFilter = e.target.value;
      renderArticlesView();
    });
    document.getElementById("formSearch")?.addEventListener("input", (e) => {
      STATE.formSearch = e.target.value;
      renderForms();
    });
    document.getElementById("formPillarFilter")?.addEventListener("change", (e) => {
      STATE.formPillar = e.target.value;
      STATE.formDoc = "";
      renderForms();
    });
    document.getElementById("formDocFilter")?.addEventListener("change", (e) => {
      STATE.formDoc = e.target.value;
      renderForms();
    });

    // Radar & Timeline
    document.getElementById("tlPillarFilter")?.addEventListener("change", (e) => {
      STATE.tlPillar = e.target.value;
      renderRadarView();
    });
    document.getElementById("btnRadarCheck")?.addEventListener("click", () => triggerRadar(false));
    document.getElementById("btnRadarSync")?.addEventListener("click", () => triggerRadar(true));

    // Viewer modal close (button + backdrop click)
    document.getElementById("closeViewerBtn")?.addEventListener("click", closeViewerModal);
    document.getElementById("viewerBackdrop")?.addEventListener("click", (e) => {
      if (e.target.id === "viewerBackdrop") closeViewerModal();
    });

    // Global keyboard shortcuts
    document.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openCmdModal();
      } else if (e.key === "Escape") {
        closeCmdModal();
        closeDrawer();
        closeViewerModal();
        closeInstallModal();
        closeSyncModal();
        closeMobMoreSheet();
        hideLegalPopover();
      } else if (STATE.view === "book" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) {
        if (e.key === "ArrowLeft") document.getElementById("bookPrevBtn")?.click();
        if (e.key === "ArrowRight") document.getElementById("bookNextBtn")?.click();
      }
    });
  }

  function onRefDateChanged() {
    const refEl = document.getElementById("footerRefDate");
    if (refEl) refEl.textContent = fmtDate(STATE.refDate);
    renderOverview();
    if (STATE.view === "library") renderLibrary();
    if (STATE.view === "compare") renderCompareView();
    if (STATE.view === "forms") renderForms();
    if (STATE.view === "articles") renderArticlesContent();
    if (STATE.view === "doc-detail" && window.DOC_DETAIL) window.DOC_DETAIL.renderDetailView();
    if (STATE.view === "book") {
      buildBookPages();
      renderBookSpread();
    }
    toast(`Đã chuyển mốc đối chiếu hiệu lực sang ${fmtDate(STATE.refDate)}.`);
  }

  // Bridge an toàn cho Trợ lý Tra cứu Pháp luật (legal_chatbot.js) & Trang Chi tiết 7 Tab (doc_detail.js)
  window.STPL_APP = {
    openDocDrawer,
    openCompare,
    setView,
    getView: () => STATE.view,
    computeStatus,
    getRefDate: () => STATE.refDate,
    getDoc: (k) => DOC_MAP.get(k) || null,
    docCode,
    docHeading,
    fmtDate,
    groupName,
    tvplUrl,
    annotateHtml,
    findSupersedingDoc,
    findBaseOldDoc,
    getDocLookup: () => DOC_LOOKUP,
    getNote: (k) => STATE.notes[k] || "",
    saveNote: (k, val) => {
      STATE.notes[k] = val;
      saveLS(STORAGE_KEYS.notes, STATE.notes);
    },
    isBookmarked: (k) => STATE.bookmarks.includes(k),
    toggleBookmark,
    openExternalBasisDrawer,
    closeOverlays: () => {
      closeDrawer();
      closeCmdModal();
      closeViewerModal();
      hideLegalPopover();
    },
    toast,
    openArticleDoc: (docKey) => {
      if (!docKey) return;
      if (window.DOC_DETAIL && DOC_MAP.has(docKey)) {
        window.DOC_DETAIL.open(docKey, { tab: "content" });
      } else if ((ARTICLES.by_doc || {})[docKey]?.length) {
        STATE.artDoc = docKey;
        STATE.artSearch = "";
        const inp = document.getElementById("artGlobalSearch");
        if (inp) inp.value = "";
        setView("articles");
      } else if (DOC_MAP.has(docKey)) {
        openDocDrawer(docKey);
      }
    },
  };

  document.addEventListener("DOMContentLoaded", init);
})();
