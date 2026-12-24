/* ==========================================================================
   TRANG CHI TIẾT VĂN BẢN TOÀN TRANG 8 TAB (CHUẨN TVPL — SỔ TAY PHÁP LUẬT)
   - Thay thế popup drawer bằng trang chi tiết riêng (#view-doc-detail) + URL hash #doc=<key>&tab=<tab>
   - 8 Tab: Tóm tắt nội dung | Nội dung | Văn bản gốc/PDF | Văn bản căn cứ | Lược đồ | Liên quan hiệu lực | Liên quan nội dung | Tải về
   - Tích hợp: Mục lục văn bản, Bôi vàng chú thích VBHN + Popover cũ/mới, PDF.js nhúng inline, Xuất .docx NĐ 30/2020
   ========================================================================== */
(function (global) {
  "use strict";

  const VALID_TABS = ["summary", "content", "pdf", "basis", "diagram", "effect", "related", "download"];
  const TAB_META = [
    { id: "summary", label: "Tóm tắt nội dung" },
    { id: "content", label: "Nội dung" },
    { id: "pdf", label: "Văn bản gốc/PDF" },
    { id: "basis", label: "Văn bản căn cứ" },
    { id: "diagram", label: "Lược đồ" },
    { id: "effect", label: "Liên quan hiệu lực" },
    { id: "related", label: "Liên quan nội dung" },
    { id: "download", label: "Tải về" },
  ];

  const DETAIL_STATE = {
    docKey: "",
    tab: "summary",
    prevView: "overview",
    historyStack: [],
    tocOpen: false,
    pdfFileIdx: 0,
  };

  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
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

  function cleanFn(s) {
    return String(s ?? "").replace(/⟦fn:\d+⟧/g, "");
  }

  function app() {
    return global.STPL_APP || {};
  }

  function adaptFeedItem(item, feedType) {
    if (!item) return null;
    const relDoc = item.related_key && app().getDoc ? app().getDoc(item.related_key) : null;
    const isTcvn = /tiêu chuẩn|tcvn|qcvn/i.test(feedType || item.so || "");
    const isDraft = /dự thảo/i.test(feedType || "");
    const srcLabel = isTcvn
      ? "Bộ Khoa học & Công nghệ / Tiêu chuẩn Quốc gia (TCVN)"
      : isDraft
      ? "Cổng lấy ý kiến Dự thảo văn bản QPPL"
      : "Cổng TTĐT Chính phủ / Bộ Nông nghiệp & Môi trường";

    return {
      key: `feed:${item.id}`,
      so: item.so || item.id,
      loai: feedType || "Công văn hướng dẫn",
      ten_ngan: item.ten || item.so,
      trich_yeu: item.ten || item.so,
      pillar: item.pillar || "thuy-loi",
      group: item.group || "",
      co_quan: item.co_quan || "—",
      nguoi_ky: item.nguoi_ky || "",
      ngay_ban_hanh: item.ngay_ban_hanh || "",
      ngay_hieu_luc: item.ngay_hieu_luc || "",
      het_hieu_luc: "",
      tom_tat: item.tom_tat || "",
      ghi_chu: item.ghi_chu || "",
      chuyen_tiep: "",
      nguon: item.url_cp || "",
      url_tvpl: item.url_tvpl || "",
      nguon_xac_minh: srcLabel,
      files: item.files || [],
      quan_he: relDoc
        ? [{ loai: "huong_dan", doi_tuong: relDoc.key, can_cu: "Văn bản pháp lý gốc liên quan trực tiếp" }]
        : [],
      van_ban_can_cu: relDoc
        ? [{ key: relDoc.key, so: relDoc.so, ten: relDoc.ten_ngan || relDoc.trich_yeu || relDoc.so }]
        : [],
      _isFeed: true,
      _feedType: feedType || "Công văn hướng dẫn",
      _feedStatusCode: item.status_code || "active",
      _feedStatusLabel: item.tinh_trang || "Đang áp dụng",
      _relatedKey: relDoc ? relDoc.key : "",
      _sections: Array.isArray(item.sections) ? item.sections : [],
      _isTcvn: isTcvn,
    };
  }

  function findFeedDoc(key) {
    if (!key || !String(key).startsWith("feed:")) return null;
    const id = String(key).slice(5);
    const feeds = global.HANDBOOK_FEEDS || {};
    const buckets = [
      { list: feeds.cong_van_extra || [], label: "Công văn hướng dẫn" },
      { list: feeds.tcvn || [], label: "Tiêu chuẩn Việt Nam (TCVN/QCVN)" },
      { list: feeds.du_thao || [], label: "Dự thảo văn bản" },
    ];
    for (const b of buckets) {
      const hit = b.list.find((x) => x && x.id === id);
      if (hit) return adaptFeedItem(hit, b.label);
    }
    return null;
  }

  function getDoc(key) {
    if (!key) return null;
    if (String(key).startsWith("feed:")) return findFeedDoc(key);
    return app().getDoc ? app().getDoc(key) : null;
  }

  function getAllDocs() {
    return (global.HANDBOOK_MASTER && global.HANDBOOK_MASTER.docs) || [];
  }

  function getArticles(key) {
    if (key && String(key).startsWith("feed:")) {
      const fd = findFeedDoc(key);
      return fd && Array.isArray(fd._sections) ? fd._sections : [];
    }
    return ((global.HANDBOOK_ARTICLES && global.HANDBOOK_ARTICLES.by_doc) || {})[key] || [];
  }

  function getFootnotes(key) {
    return ((global.HANDBOOK_ARTICLES && global.HANDBOOK_ARTICLES.footnotes_by_doc) || {})[key] || null;
  }

  function docCode(d) {
    return app().docCode ? app().docCode(d) : d?.so || d?.key || "";
  }

  function docHeading(d) {
    const code = docCode(d);
    const title = String(d?.ten_ngan || d?.trich_yeu || "").trim();
    if (code && title && (title.toLowerCase().startsWith(code.toLowerCase()) || title.toLowerCase().includes(code.toLowerCase()))) {
      return title;
    }
    return app().docHeading ? app().docHeading(d) : `${code} — ${title}`;
  }

  function fmtDate(iso) {
    return app().fmtDate ? app().fmtDate(iso) : iso || "—";
  }

  function fmtDateLongVn(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "ngày ... tháng ... năm ...";
    const [y, m, d] = iso.split("-");
    return `ngày ${d} tháng ${m} năm ${y}`;
  }

  function computeStatus(d) {
    if (d && d._isFeed) {
      const code = d._feedStatusCode === "upcoming" ? "upcoming" : "active";
      return {
        code,
        label: d._feedStatusLabel || "Đang áp dụng",
        cls: code === "upcoming" ? "badge-upcoming" : "badge-active",
      };
    }
    return app().computeStatus ? app().computeStatus(d) : { code: "active", label: "Đang hiệu lực", cls: "badge-active" };
  }

  function groupName(gid) {
    return app().groupName ? app().groupName(gid) : gid || "—";
  }

  function tvplUrl(d) {
    if (d && d.url_tvpl && /^https?:\/\//i.test(d.url_tvpl)) return d.url_tvpl;
    return app().tvplUrl ? app().tvplUrl(d) : "https://thuvienphapluat.vn/";
  }

  function normalizeFiles(d) {
    return (d.files || [])
      .map((f, i) => {
        const url = typeof f === "string" ? f : f?.url || "";
        const label = typeof f === "string" ? `Bản PDF ký số #${i + 1} (${docCode(d)})` : f?.label || `Tệp đính kèm #${i + 1}`;
        const pages = typeof f === "object" && f?.pages ? f.pages : 0;
        return { url, label, pages };
      })
      .filter((x) => x.url);
  }

  /* -------------------- PHÂN TÍCH QUAN HỆ CHO LƯỢC ĐỒ & LIÊN QUAN HIỆU LỰC -------------------- */
  function buildDiagramGroups(d) {
    const allDocs = getAllDocs();
    const byKey = new Map(allDocs.map((x) => [x.key, x]));
    const out = {
      duocHuongDan: [],   // Left: VB mà văn bản đang xem hướng dẫn chi tiết
      duocHopNhat: [],    // Left: VB gốc được hợp nhất thành VBHN này
      biSuaDoi: [],       // Left: VB mà văn bản đang xem sửa đổi, bổ sung
      biThayThe: [],      // Left: VB bị văn bản đang xem thay thế
      duocCanCu: [],      // Left: Văn bản căn cứ ban hành (trong kho + ngoài kho)
      huongDan: [],       // Right: VB hướng dẫn thi hành văn bản đang xem
      hopNhat: [],        // Right: VBHN hợp nhất văn bản đang xem
      suaDoi: [],         // Right: VB sửa đổi, bổ sung văn bản đang xem
      thayThe: [],        // Right: VB thay thế văn bản đang xem
      danChieuToi: [],    // Right: Các VB khác căn cứ/dẫn chiếu tới văn bản đang xem
    };

    const pushUniq = (arr, item) => {
      const id = item.key || item.so || item.ten;
      if (!id || id === d.key) return;
      if (!arr.some((x) => (x.key || x.so || x.ten) === id)) arr.push(item);
    };

    const docItem = (doc, relLabel, reason = "") => ({
      key: doc.key,
      so: docCode(doc),
      ten: doc.ten_ngan || doc.trich_yeu || docCode(doc),
      doc,
      relLabel,
      reason,
    });

    // 1. Cạnh đi ra từ d.quan_he
    for (const r of d.quan_he || []) {
      const t = byKey.get(r.doi_tuong);
      if (!t) continue;
      if (r.loai === "thay_the") pushUniq(out.biThayThe, docItem(t, "Bị thay thế bởi VB này", r.can_cu || ""));
      else if (r.loai === "sua_doi" || r.loai === "bai_bo_mot_phan") pushUniq(out.biSuaDoi, docItem(t, "Được sửa đổi, bổ sung bởi VB này", r.can_cu || ""));
      else if (r.loai === "hop_nhat_tu") pushUniq(out.duocHopNhat, docItem(t, "Văn bản gốc được hợp nhất", r.can_cu || ""));
      else if (r.loai === "huong_dan") pushUniq(out.duocHuongDan, docItem(t, "Văn bản được hướng dẫn", r.can_cu || ""));
    }

    // 2. Cạnh đi vào trực tiếp trên d
    for (const r of d.bi_thay_the_boi || []) {
      const t = byKey.get(r?.key);
      if (t) pushUniq(out.thayThe, docItem(t, "Thay thế VB này", r.tu_ngay ? `Thay thế từ ${fmtDate(r.tu_ngay)}` : ""));
    }
    for (const r of d.bi_sua_doi_boi || []) {
      const t = byKey.get(r?.key);
      if (t) pushUniq(out.suaDoi, docItem(t, "Sửa đổi, bổ sung VB này", ""));
    }
    for (const r of d.duoc_hop_nhat_tai || []) {
      const t = byKey.get(r?.key);
      if (t) pushUniq(out.hopNhat, docItem(t, "Văn bản hợp nhất mới nhất", ""));
    }

    // 3. Quét ngược toàn bộ kho để bổ sung đầy đủ cả 2 chiều
    const isLawOrDecree = (x) => /luật|nghị định/i.test(x?.loai || "");
    for (const other of allDocs) {
      if (other.key === d.key) continue;
      for (const r of other.quan_he || []) {
        if (r.doi_tuong !== d.key) continue;
        if (r.loai === "thay_the") pushUniq(out.thayThe, docItem(other, "Thay thế VB này", r.can_cu || ""));
        else if (r.loai === "sua_doi" || r.loai === "bai_bo_mot_phan") pushUniq(out.suaDoi, docItem(other, "Sửa đổi, bổ sung VB này", r.can_cu || ""));
        else if (r.loai === "hop_nhat_tu") pushUniq(out.hopNhat, docItem(other, "Hợp nhất từ VB này", r.can_cu || ""));
        else if (r.loai === "huong_dan") pushUniq(out.huongDan, docItem(other, "Hướng dẫn thi hành VB này", r.can_cu || ""));
      }
      // Nếu other có d.key trong van_ban_can_cu -> other dẫn chiếu/hướng dẫn d
      const hasBasis = (other.van_ban_can_cu || []).some((b) => b && b.key === d.key);
      if (hasBasis) {
        if (isLawOrDecree(d) && /nghị định|thông tư|quyết định/i.test(other.loai || "")) {
          pushUniq(out.huongDan, docItem(other, "Quy định chi tiết / hướng dẫn", `Căn cứ ${docCode(d)}`));
        } else {
          pushUniq(out.danChieuToi, docItem(other, "Dẫn chiếu làm căn cứ ban hành", ""));
        }
      }
    }

    // 4. Văn bản căn cứ ban hành của d
    for (const b of d.van_ban_can_cu || []) {
      if (!b) continue;
      const target = b.key ? byKey.get(b.key) : null;
      if (target) {
        pushUniq(out.duocCanCu, docItem(target, "Văn bản căn cứ ban hành", ""));
        if (/luật/i.test(target.loai || "") && /nghị định|thông tư/i.test(d.loai || "")) {
          pushUniq(out.duocHuongDan, docItem(target, "Luật gốc được hướng dẫn", ""));
        }
      } else {
        pushUniq(out.duocCanCu, {
          key: "",
          so: b.so || "",
          ten: b.ten || b.so || "",
          extBasis: b,
          relLabel: "Văn bản căn cứ ban hành (ngoài kho)",
        });
      }
    }

    return out;
  }

  function getDocForms(d) {
    const raw = global.HANDBOOK_FORMS;
    const list = Array.isArray(raw) ? raw : Array.isArray(raw?.items) ? raw.items : [];
    const codeLower = String(d.so || "").toLowerCase();
    return list.filter((f) => f && (f.k === d.key || (codeLower && String(f.so_vb || "").toLowerCase() === codeLower)));
  }

  function splitKeyPoints(text) {
    const raw = cleanFn(text || "").trim();
    if (!raw) return [];
    const bySemi = raw.split(/\s*;\s+/).map((x) => x.trim()).filter((x) => x.length >= 12);
    if (bySemi.length >= 2) return bySemi;
    const byDot = raw.split(/(?<=[.!?])\s+(?=[A-ZĐÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚĂĨŨƠƯẠ-Ỹ0-9])/).map((x) => x.trim()).filter((x) => x.length >= 12);
    return byDot.length >= 2 ? byDot : [raw];
  }

  function trimSnippet(s, maxLen = 190) {
    const t = cleanFn(s || "").replace(/\s+/g, " ").trim();
    if (t.length <= maxLen) return t;
    return t.slice(0, maxLen).replace(/\s+\S*$/, "") + "…";
  }

  /* -------------------- RENDER TỪNG TAB (8 TAB CHUẨN TVPL) -------------------- */
  function renderSummaryTab(d) {
    const st = computeStatus(d);
    const supInfo = app().findSupersedingDoc ? app().findSupersedingDoc(d) : null;
    const baseInfo = !supInfo && app().findBaseOldDoc ? app().findBaseOldDoc(d) : null;
    const basisList = d.van_ban_can_cu || [];
    const noteVal = app().getNote ? app().getNote(d.key) : "";
    const arts = getArticles(d.key);
    const artCnt = arts.length;
    const footnotes = getFootnotes(d.key);
    const fnCnt = footnotes ? Object.keys(footnotes).length : 0;
    const docForms = getDocForms(d);
    const diag = buildDiagramGroups(d);

    const statusColor = st.code === "expired" ? "#b91c1c" : st.code === "upcoming" ? "#b45309" : "#15803d";

    const alertBanner = supInfo
      ? `<div class="cmp-amend-banner" style="margin:0 0 14px;">
          <div>
            <strong>⚠️ ${esc(supInfo.type)}:</strong>
            <button type="button" class="tvpl-inline-doc-btn" data-dd-open="${esc(supInfo.doc.key)}">${esc(docCode(supInfo.doc))} — ${esc(supInfo.doc.ten_ngan || supInfo.doc.trich_yeu)}</button>
            ${supInfo.note ? ` · <span>${esc(supInfo.note)}</span>` : ""}
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-dd-cmp-old="${esc(d.key)}" data-dd-cmp-new="${esc(supInfo.doc.key)}">⚖️ So sánh ngay</button>
        </div>`
      : baseInfo
      ? `<div class="cmp-amend-banner" style="margin:0 0 14px;">
          <div>
            <strong>✨ ${esc(baseInfo.type)}:</strong>
            <button type="button" class="tvpl-inline-doc-btn" data-dd-open="${esc(baseInfo.doc.key)}">${esc(docCode(baseInfo.doc))} — ${esc(baseInfo.doc.ten_ngan || baseInfo.doc.trich_yeu)}</button>
            ${baseInfo.note ? ` · <span>${esc(baseInfo.note)}</span>` : ""}
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-dd-cmp-old="${esc(baseInfo.doc.key)}" data-dd-cmp-new="${esc(d.key)}">⚖️ So sánh với văn bản cũ</button>
        </div>`
      : "";

    // 1. Nhóm chương & điều luật cốt lõi để dựng mục "Bố cục & các quy định chính"
    const chapters = [];
    const chMap = new Map();
    for (const a of arts) {
      const chKey = a.chuong ? String(a.chuong) : "_";
      if (!chMap.has(chKey)) {
        const entry = {
          chuong: a.chuong || "",
          chuongTen: cleanFn(a.chuong_ten || ""),
          items: [],
        };
        chMap.set(chKey, entry);
        chapters.push(entry);
      }
      chMap.get(chKey).items.push(a);
    }
    const namedChapters = chapters.filter((c) => c.chuong);

    // Đoạn mở đầu chuẩn TVPL: "Văn bản ... có hiệu lực từ khi nào?"
    const docDisplayName = d.ten_ngan || d.trich_yeu || docCode(d);
    const introParts = [];
    if (d.ngay_ban_hanh && d.co_quan) {
      introParts.push(`Ngày <strong>${fmtDate(d.ngay_ban_hanh)}</strong>, <strong>${esc(d.co_quan)}</strong>${d.nguoi_ky ? ` (người ký: ${esc(d.nguoi_ky)})` : ""} đã ban hành <strong>${esc(docCode(d))}</strong> — ${esc(d.trich_yeu || docDisplayName)}.`);
    } else {
      introParts.push(`<strong>${esc(docCode(d))}</strong> — ${esc(d.trich_yeu || docDisplayName)}.`);
    }
    if (d.ngay_hieu_luc) {
      introParts.push(
        `Văn bản có hiệu lực từ ngày <strong>${fmtDate(d.ngay_hieu_luc)}</strong>${d.het_hieu_luc ? ` và hết hiệu lực từ ngày <strong style="color:#b91c1c;">${fmtDate(d.het_hieu_luc)}</strong>` : ""}; tình trạng hiện hành: <strong style="color:${statusColor};">${esc(st.label)}</strong>.`
      );
    }
    if (artCnt > 0 || docForms.length > 0) {
      const bits = [];
      if (namedChapters.length > 0) bits.push(`<strong>${namedChapters.length} Chương</strong>`);
      if (artCnt > 0) bits.push(`<strong>${artCnt} Điều</strong> toàn văn đã số hóa`);
      if (fnCnt > 0) bits.push(`<strong>${fnCnt} chú thích sửa đổi VBHN</strong>`);
      if (docForms.length > 0) bits.push(`<strong>${docForms.length} biểu mẫu</strong> chính thức kèm theo`);
      if (bits.length) introParts.push(`Cấu trúc dữ liệu hiện có trong sổ tay gồm ${bits.join(", ")}.`);
    }

    // 2. Danh sách các nội dung chính trích từ tóm tắt + ghi chú
    const keyPoints = splitKeyPoints(d.tom_tat);
    const annotate = (txt) => (app().annotateHtml ? app().annotateHtml(txt, d) : esc(txt));
    const keyPointsHtml = keyPoints.length
      ? `<div class="tvpl-sum-block">
          <h3 class="tvpl-sum-subh">1. Các nội dung trọng tâm của văn bản</h3>
          <ul class="tvpl-sum-bullets">
            ${keyPoints.map((pt) => `<li>${annotate(pt)}</li>`).join("")}
          </ul>
          ${
            d.ghi_chu
              ? `<div class="tvpl-note-callout"><strong>💡 Lưu ý nghiệp vụ:</strong> ${annotate(d.ghi_chu)}</div>`
              : ""
          }
          ${
            d.chuyen_tiep
              ? `<div class="tvpl-transition-box"><strong>⏱️ Quy định chuyển tiếp:</strong> ${annotate(d.chuyen_tiep)}</div>`
              : ""
          }
        </div>`
      : d.chuyen_tiep || d.ghi_chu
      ? `<div class="tvpl-sum-block">
          ${d.ghi_chu ? `<div class="tvpl-note-callout"><strong>💡 Lưu ý nghiệp vụ:</strong> ${annotate(d.ghi_chu)}</div>` : ""}
          ${d.chuyen_tiep ? `<div class="tvpl-transition-box"><strong>⏱️ Quy định chuyển tiếp:</strong> ${annotate(d.chuyen_tiep)}</div>` : ""}
        </div>`
      : "";

    // 3. Bố cục Chương / Điều & nội dung cốt lõi (nếu có toàn văn điều luật)
    let sectionIdx = keyPointsHtml ? 2 : 1;
    let structureHtml = "";
    if (arts.length > 0) {
      let excerptBudget = 5;
      const chCards = chapters
        .map((ch) => {
          const chHead = ch.chuong
            ? `<div class="tvpl-sum-ch-head">Chương ${esc(ch.chuong)}${ch.chuongTen ? ` — ${esc(ch.chuongTen)}` : ""} <span class="tvpl-sum-ch-cnt">(${ch.items.length} Điều)</span></div>`
            : `<div class="tvpl-sum-ch-head">Các điều khoản chính <span class="tvpl-sum-ch-cnt">(${ch.items.length} Điều)</span></div>`;

          const shown = ch.items.slice(0, 8);
          const hiddenCnt = Math.max(0, ch.items.length - shown.length);
          const rows = shown
            .map((a) => {
              const titleClean = cleanFn(a.ten || "");
              const firstPara = (a.noi_dung || []).find((p) => cleanFn(p).trim().length >= 25) || "";
              const isCore = /^(1|2|3|4)$/.test(String(a.so)) || /phạm vi|đối tượng|nguyên tắc|phân loại|hiệu lực|thẩm quyền|giá|kiểm định/i.test(titleClean);
              let snippetHtml = "";
              if (firstPara && excerptBudget > 0 && (isCore || shown.length <= 3)) {
                excerptBudget--;
                snippetHtml = `<div class="tvpl-sum-art-snip">${esc(trimSnippet(firstPara, 185))}</div>`;
              }
              return `<li class="tvpl-sum-art-item">
                <button type="button" class="tvpl-sum-art-link" data-dd-jump-art="dd-art-${esc(a.so)}"><strong>Điều ${esc(a.so)}.</strong> ${esc(titleClean || "Xem nội dung chi tiết")}</button>
                ${snippetHtml}
              </li>`;
            })
            .join("");

          const moreRow = hiddenCnt
            ? `<li class="tvpl-sum-art-more"><button type="button" class="tvpl-inline-doc-btn" data-dd-tab="content">+ Xem thêm ${hiddenCnt} điều khác trong tab Nội dung →</button></li>`
            : "";

          return `<div class="tvpl-sum-ch-card">${chHead}<ul class="tvpl-sum-art-list">${rows}${moreRow}</ul></div>`;
        })
        .join("");

      const vbhnSummaryHtml =
        d.is_consolidated && (diag.duocHopNhat.length || fnCnt > 0)
          ? `<div class="tvpl-note-callout" style="margin-bottom:10px;">
              <strong>📑 Phạm vi hợp nhất VBHN:</strong> Hợp nhất ${diag.duocHopNhat.length ? `<strong>${diag.duocHopNhat.length} văn bản</strong> (${diag.duocHopNhat.map((x) => esc(x.so)).join(", ")})` : "văn bản gốc và các nghị định/thông tư sửa đổi"}${fnCnt > 0 ? `, ghi nhận <strong>${fnCnt} chú thích sửa đổi, bổ sung</strong> (được bôi vàng trực tiếp tại tab <strong>Nội dung</strong>)` : ""}.
            </div>`
          : "";

      structureHtml = `<div class="tvpl-sum-block">
        <h3 class="tvpl-sum-subh">${sectionIdx++}. Bố cục &amp; các điều khoản chính</h3>
        ${vbhnSummaryHtml}
        <div class="tvpl-sum-ch-grid">${chCards}</div>
      </div>`;
    }

    // 4. Tác động hiệu lực chính (thay thế / sửa đổi / hợp nhất / hướng dẫn — KHÔNG lặp văn bản căn cứ)
    const impactGroups = [
      { label: "Thay thế văn bản", items: diag.biThayThe },
      { label: "Bị thay thế bởi", items: diag.thayThe },
      { label: "Hợp nhất từ các văn bản", items: diag.duocHopNhat },
      { label: "Được hợp nhất tại", items: diag.hopNhat },
      { label: "Sửa đổi, bổ sung", items: diag.biSuaDoi },
      { label: "Được sửa đổi, bổ sung bởi", items: diag.suaDoi },
      { label: "Văn bản hướng dẫn thi hành", items: diag.huongDan },
      { label: "Hướng dẫn chi tiết cho", items: diag.duocHuongDan },
    ].filter((g) => g.items.length > 0);

    const impactHtml = impactGroups.length
      ? `<div class="tvpl-sum-block">
          <h3 class="tvpl-sum-subh">${sectionIdx++}. Tác động hiệu lực &amp; quan hệ pháp lý chính</h3>
          <div class="tvpl-sum-impact-list">
            ${impactGroups
              .map(
                (grp) => `<div class="tvpl-sum-impact-row">
                  <span class="tvpl-sum-impact-lbl">${esc(grp.label)}:</span>
                  <span class="tvpl-sum-impact-vals">
                    ${grp.items
                      .slice(0, 6)
                      .map((it) =>
                        it.key
                          ? `<button type="button" class="tvpl-inline-doc-btn" data-dd-open="${esc(it.key)}">${esc(it.so)}${it.ten ? ` (${esc(trimSnippet(it.ten, 60))})` : ""}</button>`
                          : `<span>${esc(it.so || it.ten)}</span>`
                      )
                      .join(" · ")}
                    ${grp.items.length > 6 ? ` <button type="button" class="tvpl-inline-doc-btn" data-dd-tab="effect">(+${grp.items.length - 6} khác)</button>` : ""}
                  </span>
                </div>`
              )
              .join("")}
          </div>
        </div>`
      : "";

    // 5. Biểu mẫu chính thức kèm theo (nếu có trong HANDBOOK_FORMS)
    const formsHtml = docForms.length
      ? `<div class="tvpl-sum-block">
          <h3 class="tvpl-sum-subh">${sectionIdx++}. Biểu mẫu chính thức kèm theo (${docForms.length} mẫu)</h3>
          <div class="tvpl-sum-forms-list">
            ${docForms
              .map(
                (f, idx) => `<div class="tvpl-sum-form-row">
                  <div class="tvpl-sum-form-main">
                    <strong>${esc(f.so || `Mẫu #${idx + 1}`)}</strong> — ${esc(f.ten || "")}
                    <span class="tvpl-sum-form-meta">${f.phu_luc ? esc(f.phu_luc) : ""}${f.trang_tu ? ` · Trang ${f.trang_tu}${f.trang_den && f.trang_den !== f.trang_tu ? `–${f.trang_den}` : ""}` : ""}</span>
                  </div>
                  ${f.pdf ? `<button type="button" class="btn btn-outline btn-sm" data-dd-open-form="${idx}">👁️ Xem PDF mẫu</button>` : ""}
                </div>`
              )
              .join("")}
          </div>
        </div>`
      : "";

    return `
      ${alertBanner}
      <div class="tvpl-attr-wrap">
        <table class="tvpl-attr-table">
          <tbody>
            <tr>
              <th>Số hiệu:</th>
              <td><strong>${esc(docCode(d))}</strong></td>
              <th>Loại văn bản:</th>
              <td>${esc(d.loai || "Văn bản pháp luật")}</td>
            </tr>
            <tr>
              <th>Nơi ban hành:</th>
              <td>${esc(d.co_quan || "—")}</td>
              <th>Người ký:</th>
              <td>${esc(d.nguoi_ky || "Đang cập nhật")}</td>
            </tr>
            <tr>
              <th>Ngày ban hành:</th>
              <td>${fmtDate(d.ngay_ban_hanh)}</td>
              <th>Ngày hiệu lực:</th>
              <td><strong style="color:var(--accent-brand);">${fmtDate(d.ngay_hieu_luc)}</strong></td>
            </tr>
            <tr>
              <th>Lĩnh vực, ngành:</th>
              <td>${d.pillar === "thuy-loi" ? "💧 Thủy lợi" : "🗺️ Đất đai"} — ${esc(groupName(d.group))}</td>
              <th>Hết hiệu lực:</th>
              <td>${d.het_hieu_luc ? `<strong style="color:#b91c1c;">${fmtDate(d.het_hieu_luc)}</strong>` : "—"}</td>
            </tr>
            <tr>
              <th>Nguồn xác minh:</th>
              <td>${esc(cleanSourceLabel(d.nguon_xac_minh) || "Cổng TTĐT Chính phủ (vanban.chinhphu.vn)")}</td>
              <th>Tình trạng:</th>
              <td><strong style="color:${statusColor};">${esc(st.label)}</strong></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="tvpl-summary-article">
        <h2 class="tvpl-summary-title">${esc(docDisplayName)} có hiệu lực từ khi nào?</h2>
        <p class="tvpl-summary-lead">${introParts.join(" ")}</p>

        ${keyPointsHtml}
        ${structureHtml}
        ${impactHtml}
        ${formsHtml}

        <div class="tvpl-quick-jump-row">
          ${artCnt > 0 ? `<button type="button" class="btn btn-primary btn-sm" data-dd-tab="content">📖 Đọc toàn văn Nội dung (${artCnt} Điều)</button>` : ""}
          ${normalizeFiles(d).length ? `<button type="button" class="btn btn-gold btn-sm" data-dd-tab="pdf">📄 Xem Văn bản gốc / PDF ký số</button>` : ""}
          ${basisList.length ? `<button type="button" class="btn btn-outline btn-sm" data-dd-tab="basis">📜 Văn bản căn cứ (${basisList.length})</button>` : ""}
          <button type="button" class="btn btn-outline btn-sm" data-dd-tab="diagram">🌳 Xem Lược đồ văn bản</button>
          <button type="button" class="btn btn-outline btn-sm" data-dd-tab="download">⬇️ Tải về (.pdf / .docx)</button>
        </div>
      </div>

      <div class="tvpl-section-box">
        <label class="tvpl-section-h" for="ddPersonalNote" style="display:block;">📝 Ghi chú nghiệp vụ cá nhân (tự lưu trên thiết bị)</label>
        <textarea id="ddPersonalNote" class="field-ctrl" rows="3" placeholder="Ghi chú quyết định địa phương, đơn giá tỉnh hoặc lưu ý xử lý hồ sơ cho văn bản này...">${esc(noteVal)}</textarea>
      </div>
    `;
  }

  function renderBasisTab(d) {
    const basisList = d.van_ban_can_cu || [];
    if (!basisList.length) {
      return `<div class="tvpl-no-text-box"><p>Văn bản <strong>${esc(docCode(d))}</strong> chưa có danh mục văn bản căn cứ ban hành được trích xuất.</p></div>`;
    }
    const inKhoCnt = basisList.filter((b) => b && b.key && getDoc(b.key)).length;
    const extCnt = basisList.length - inKhoCnt;

    const rowsHtml = basisList
      .map((b, idx) => {
        const target = b && b.key ? getDoc(b.key) : null;
        if (target) {
          const st = computeStatus(target);
          const stCls = st.code === "expired" ? "feed-st-expired" : st.code === "upcoming" ? "feed-st-upcoming" : "feed-st-active";
          return `<div class="tvpl-rel-row">
            <div class="tvpl-rel-num">${idx + 1}</div>
            <div class="tvpl-rel-main">
              <button type="button" class="tvpl-rel-title" data-dd-open="${esc(target.key)}">${esc(docHeading(target))}</button>
              <div class="tvpl-rel-sub">
                <span class="badge badge-verify" style="font-size:0.73rem;">📘 Có sẵn trong sổ tay</span>
                ${b.ten ? `<span style="font-size:0.8rem;color:var(--ink-muted);margin-left:6px;"><em>Căn cứ ${esc(b.ten)}</em></span>` : ""}
              </div>
              <div class="feed-links-row" style="margin-top:6px;">
                <button type="button" class="feed-action-link" data-dd-open="${esc(target.key)}" data-dd-target-tab="content">Nội dung</button>
                <span class="feed-sep">|</span>
                <button type="button" class="feed-action-link" data-dd-open="${esc(target.key)}" data-dd-target-tab="pdf">Văn bản gốc</button>
                <span class="feed-sep">|</span>
                <button type="button" class="feed-action-link" data-dd-open="${esc(target.key)}" data-dd-target-tab="diagram">Lược đồ</button>
                <span class="feed-sep">|</span>
                <button type="button" class="feed-action-link" data-dd-open="${esc(target.key)}" data-dd-target-tab="effect">Liên quan hiệu lực</button>
                <span class="feed-sep">|</span>
                <button type="button" class="feed-action-link" data-dd-cmp-old="${esc(target.key)}" data-dd-cmp-new="${esc(d.key)}">So sánh</button>
                <span class="feed-sep">|</span>
                <button type="button" class="feed-action-link" data-dd-open="${esc(target.key)}" data-dd-target-tab="download">Tải về</button>
              </div>
            </div>
            <div class="tvpl-rel-dates">
              <div><span>Ban hành:</span> <strong>${fmtDate(target.ngay_ban_hanh)}</strong></div>
              <div><span>Hiệu lực:</span> <strong style="color:#9d174d;">${fmtDate(target.ngay_hieu_luc)}</strong></div>
              <div><span>Tình trạng:</span> <span class="${stCls}">${esc(st.label)}${target.het_hieu_luc ? ` (hết: ${fmtDate(target.het_hieu_luc)})` : ""}</span></div>
              <div><span>Cơ quan:</span> ${esc(String(target.co_quan || "—").slice(0, 26))}</div>
            </div>
          </div>`;
        }

        const q = b?.so || b?.ten || "";
        const tvplLink = `https://thuvienphapluat.vn/page/tim-van-ban.aspx?keyword=${encodeURIComponent(q)}`;
        const cpLink = b?.url && /^https?:\/\//i.test(b.url) ? b.url : "";
        return `<div class="tvpl-rel-row">
          <div class="tvpl-rel-num">${idx + 1}</div>
          <div class="tvpl-rel-main">
            <button type="button" class="tvpl-rel-title" data-dd-ext-basis="${idx}">${esc(b?.so ? `${b.so} — ` : "")}${esc(b?.ten || "Văn bản căn cứ")}</button>
            <div class="tvpl-rel-sub">
              <span class="badge badge-upcoming" style="font-size:0.73rem;">🔗 Căn cứ liên ngành</span>
              <span style="font-size:0.8rem;color:var(--ink-muted);margin-left:6px;">${b?.docid ? "✓ Nguồn: Cổng TTĐT Chính phủ (vanban.chinhphu.vn)" : "Nguồn: Cổng Chính phủ / TVPL"}</span>
            </div>
            <div class="feed-links-row" style="margin-top:6px;">
              <button type="button" class="feed-action-link" data-dd-ext-basis="${idx}">Xem chi tiết${b?.pdf ? " &amp; PDF gốc" : ""}</button>
              ${cpLink ? `<span class="feed-sep">|</span><a href="${esc(cpLink)}" target="_blank" rel="noopener" class="feed-action-link">Cổng Chính phủ ↗</a>` : ""}
              <span class="feed-sep">|</span>
              <a href="${esc(tvplLink)}" target="_blank" rel="noopener" class="feed-action-link">Tra cứu TVPL ↗</a>
            </div>
          </div>
          <div class="tvpl-rel-dates">
            ${b?.ngay_ban_hanh ? `<div><span>Ban hành:</span> <strong>${fmtDate(b.ngay_ban_hanh)}</strong></div>` : ""}
            ${b?.co_quan ? `<div><span>Cơ quan:</span> ${esc(String(b.co_quan).slice(0, 26))}</div>` : ""}
            <div><span>Nguồn:</span> <strong>${b?.docid ? "Cổng Chính phủ" : "Đối chiếu TVPL"}</strong></div>
          </div>
        </div>`;
      })
      .join("");

    return `
      <div class="tvpl-basis-headbar">
        <div>
          <strong>📜 Danh mục Văn bản căn cứ ban hành của ${esc(docCode(d))}</strong>
          <span class="tvpl-basis-counts">(${basisList.length} văn bản · ${inKhoCnt} có sẵn trong kho · ${extCnt} liên ngành từ Cổng Chính phủ)</span>
        </div>
      </div>
      <div class="tvpl-rel-list">${rowsHtml}</div>
    `;
  }

  function renderContentTab(d) {
    const arts = getArticles(d.key);
    const st = computeStatus(d);
    const files = normalizeFiles(d);
    const footnotes = getFootnotes(d.key);
    const hasVbhnFn = Boolean(footnotes && Object.keys(footnotes).length > 0);
    const supInfo = app().findSupersedingDoc ? app().findSupersedingDoc(d) : null;
    const baseInfo = !supInfo && app().findBaseOldDoc ? app().findBaseOldDoc(d) : null;
    const LD = global.LEGAL_DIFF;
    const allDocs = getAllDocs();
    const lookup = app().getDocLookup ? app().getDocLookup() : null;

    // Chuẩn bị map đối chiếu nếu có VB cũ / thay thế
    const oldArtByNum = new Map();
    if (baseInfo) {
      for (const oa of getArticles(baseInfo.doc.key)) oldArtByNum.set(String(oa.so).toLowerCase(), oa);
    }

    const artDiffMap = new Map();
    if (LD && arts.length) {
      if (supInfo && getArticles(supInfo.doc.key).length) {
        const supArts = getArticles(supInfo.doc.key);
        const supPartial = supArts.length < arts.length * 0.45 && supArts.length < 10;
        for (const p of LD.alignArticles(arts, supArts)) {
          if (p.oldArt && p.status !== "unchanged" && !(supPartial && p.status === "removed")) {
            artDiffMap.set(String(p.oldArt.so), { pair: p, targetDoc: supInfo.doc, mode: "superseded" });
          }
        }
      } else if (!hasVbhnFn && baseInfo && getArticles(baseInfo.doc.key).length) {
        const oldArts = getArticles(baseInfo.doc.key);
        const oldPartial = oldArts.length < arts.length * 0.45 && oldArts.length < 10;
        for (const p of LD.alignArticles(oldArts, arts)) {
          if (p.newArt && p.status !== "unchanged" && !(oldPartial && p.status === "added")) {
            artDiffMap.set(String(p.newArt.so), { pair: p, targetDoc: baseInfo.doc, mode: "updated" });
          }
        }
      }
    }

    // Mục lục văn bản
    const itemUnit = d._isFeed ? "Mục" : "Điều";
    const tocItems = arts
      .map((a) => `<button type="button" class="tvpl-toc-item" data-dd-scroll="dd-art-${esc(a.so)}"><strong>${itemUnit} ${esc(a.so)}.</strong> ${esc(cleanFn(a.ten || ""))}</button>`)
      .join("");

    // Phần căn cứ ban hành in nghiêng kiểu TVPL
    const basisLinesHtml = (d.van_ban_can_cu || []).length
      ? `<div class="tvpl-doc-basis">
          ${(d.van_ban_can_cu || [])
            .map((b, idx) => {
              const target = b.key ? getDoc(b.key) : null;
              const txt = b.ten || b.so || "";
              if (target) {
                return `<p><em>Căn cứ <button type="button" class="tvpl-doc-basis-link" data-dd-open="${esc(target.key)}">${esc(txt)}</button>;</em></p>`;
              }
              return `<p><em>Căn cứ <button type="button" class="tvpl-doc-basis-link" data-dd-ext-basis="${idx}">${esc(txt)}</button>;</em></p>`;
            })
            .join("")}
        </div>`
      : "";

    let lastCh = "";
    const articlesHtml = arts.length
      ? arts
          .map((a) => {
            let chHtml = "";
            if (a.chuong && a.chuong !== lastCh) {
              lastCh = a.chuong;
              chHtml = `<div class="tvpl-doc-chapter">
                <div>${d._isFeed ? `Phần ${esc(a.chuong)}` : `Chương ${esc(a.chuong)}`}</div>
                ${a.chuong_ten ? `<div class="tvpl-doc-chapter-name">${esc(cleanFn(a.chuong_ten))}</div>` : ""}
              </div>`;
            }

            const cleanTen = cleanFn(a.ten || "");
            const cleanBody = (a.noi_dung || []).map((p) => cleanFn(p));
            const citation = `[${docCode(d)}, ${itemUnit} ${a.so}. ${cleanTen}]\n${cleanBody.join("\n")}`;
            let titleHtml = `${itemUnit} ${esc(a.so)}. ${esc(cleanTen)}`;
            let parasHtml = "";
            let diffTag = "";

            if (hasVbhnFn && LD?.annotateVbhnParagraph) {
              const baseDoc = baseInfo ? baseInfo.doc : null;
              const oldArt = oldArtByNum.get(String(a.so).toLowerCase()) || null;
              const tRes = LD.annotateVbhnParagraph(a.ten || "", footnotes, d, baseDoc, allDocs, lookup, oldArt);
              let changed = tRes.hasChanges;
              if (tRes.hasChanges) titleHtml = `Điều ${esc(a.so)}. ${tRes.html}`;
              parasHtml = (a.noi_dung || [])
                .map((p) => {
                  const r = LD.annotateVbhnParagraph(p, footnotes, d, baseDoc, allDocs, lookup, oldArt);
                  if (r.hasChanges) changed = true;
                  return `<p>${r.html}</p>`;
                })
                .join("");
              if (changed) {
                diffTag = `<span class="badge badge-upcoming" style="font-size:0.72rem;margin-left:6px;">✨ Có sửa đổi${baseDoc ? ` so với ${esc(docCode(baseDoc))}` : ""}</span>`;
              }
            } else if (artDiffMap.has(String(a.so)) && LD) {
              const { pair, targetDoc, mode } = artDiffMap.get(String(a.so));
              if (mode === "superseded") {
                diffTag = `<span class="badge badge-upcoming" style="font-size:0.72rem;margin-left:6px;">⚠️ Sửa đổi bởi ${esc(docCode(targetDoc))}</span>`;
                const rendered = LD.renderDiffOpsHtml(pair.diff.ops, {
                  side: "old",
                  oldDoc: d,
                  newDoc: targetDoc,
                  oldArtSo: a.so,
                  newArtSo: pair.newArt?.so || "",
                  allDocs,
                  lookup,
                });
                parasHtml = rendered.split("\n").filter((x) => x.trim()).map((x) => `<p>${x}</p>`).join("");
              } else {
                diffTag = `<span class="badge badge-upcoming" style="font-size:0.72rem;margin-left:6px;">✨ Sửa đổi so với ${esc(docCode(targetDoc))}</span>`;
                const rendered = LD.renderDiffOpsHtml(pair.diff.ops, {
                  side: "new",
                  oldDoc: targetDoc,
                  newDoc: d,
                  oldArtSo: pair.oldArt?.so || "",
                  newArtSo: a.so,
                  allDocs,
                  lookup,
                });
                parasHtml = rendered.split("\n").filter((x) => x.trim()).map((x) => `<p>${x}</p>`).join("");
              }
            } else {
              parasHtml = cleanBody.map((p) => `<p>${app().annotateHtml ? app().annotateHtml(p, d) : esc(p)}</p>`).join("");
            }

            return `${chHtml}
              <div class="tvpl-doc-article" id="dd-art-${esc(a.so)}">
                <div class="tvpl-doc-article-head">
                  <h4>${titleHtml}${diffTag}</h4>
                  <button type="button" class="btn btn-outline btn-sm tvpl-copy-art-btn" data-dd-copy="${esc(citation)}" title="Chép trích dẫn điều luật">📋 Chép</button>
                </div>
                <div class="tvpl-doc-article-body">${parasHtml}</div>
              </div>`;
          })
          .join("")
      : d._isFeed
      ? (() => {
          const relDoc = d._relatedKey ? getDoc(d._relatedKey) : null;
          return `<div class="tvpl-no-text-box" style="text-align:left;">
            <p style="margin:0 0 8px;"><strong>📌 Nội dung trọng tâm &amp; phạm vi áp dụng:</strong></p>
            <p style="margin:0 0 14px;color:var(--ink-2);line-height:1.72;">${app().annotateHtml ? app().annotateHtml(d.tom_tat || d.trich_yeu || "", relDoc) : esc(d.tom_tat || d.trich_yeu || "")}</p>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              ${d.nguon ? `<a href="${esc(d.nguon)}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">🌐 Mở nguồn chính thức ↗</a>` : ""}
              <a href="${esc(tvplUrl(d))}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">📚 Xem toàn văn trên TVPL ↗</a>
              ${relDoc ? `<button type="button" class="btn btn-gold btn-sm" data-dd-open="${esc(relDoc.key)}">📄 Mở VB pháp lý gốc liên quan (${esc(docCode(relDoc))})</button>` : ""}
            </div>
          </div>`;
        })()
      : `<div class="tvpl-no-text-box">
          <p><strong>📄 Văn bản này là bản scan ký số hình ảnh trên Cổng Chính phủ</strong> (chưa có lớp chữ thuần để hiển thị dạng text).</p>
          <p style="margin:6px 0 14px;color:var(--ink-2);">Tóm tắt nội dung: ${esc(d.tom_tat || d.trich_yeu || "")}</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;">
            ${files.length ? `<button type="button" class="btn btn-primary" data-dd-tab="pdf">📄 Mở ngay tab Văn bản gốc/PDF ký số</button>` : ""}
            <a href="${esc(tvplUrl(d))}" target="_blank" rel="noopener" class="btn btn-outline">📚 Xem toàn văn dạng chữ trên TVPL ↗</a>
          </div>
        </div>`;

    const loaiHead = d.is_consolidated ? "VĂN BẢN HỢP NHẤT" : String(d.loai || "VĂN BẢN PHÁP LUẬT").toUpperCase();
    const orgHead = String(d.co_quan || "CƠ QUAN BAN HÀNH").toUpperCase();

    return `
      ${
        arts.length
          ? `<div class="tvpl-toc-bar">
              <button type="button" class="tvpl-toc-toggle" id="ddTocToggleBtn">MỤC LỤC VĂN BẢN (${arts.length} ${itemUnit}) ${DETAIL_STATE.tocOpen ? "▴" : "▾"}</button>
              <span style="font-size:0.78rem;color:var(--ink-muted);">${d._isFeed ? "Nội dung trọng tâm theo từng phần/mục — hỗ trợ sao chép trích dẫn và xuất .docx" : "Rê chuột lên cụm bôi vàng để xem nội dung gốc &amp; văn bản sửa đổi"}</span>
            </div>
            <div class="tvpl-toc-panel" id="ddTocPanel" ${DETAIL_STATE.tocOpen ? "" : "hidden"}>
              ${tocItems}
            </div>`
          : ""
      }

      <div class="tvpl-paper">
        <div class="tvpl-stamp tvpl-stamp-${esc(st.code)}" aria-hidden="true">
          <div class="tvpl-stamp-top">SỔ TAY PHÁP LUẬT</div>
          <div class="tvpl-stamp-mid">Hiệu lực: ${esc(fmtDate(d.ngay_hieu_luc))}</div>
          <div class="tvpl-stamp-mid">Tình trạng: ${esc(st.label)}</div>
          <div class="tvpl-stamp-bot">vanban.chinhphu.vn</div>
        </div>

        <div class="tvpl-doc-header-grid">
          <div class="tvpl-doc-org">
            <div class="tvpl-doc-org-name">${esc(orgHead)}</div>
            <div class="tvpl-doc-rule">-------</div>
            <div class="tvpl-doc-num">Số: ${esc(docCode(d))}</div>
          </div>
          <div class="tvpl-doc-nation">
            <div class="tvpl-doc-nation-1">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
            <div class="tvpl-doc-nation-2">Độc lập - Tự do - Hạnh phúc</div>
            <div class="tvpl-doc-rule">---------------</div>
            <div class="tvpl-doc-date">Hà Nội, ${esc(fmtDateLongVn(d.ngay_ban_hanh))}</div>
          </div>
        </div>

        <div class="tvpl-doc-title-block">
          <div class="tvpl-doc-loai">${esc(loaiHead)}</div>
          <div class="tvpl-doc-trich">${esc(d.trich_yeu || d.ten_ngan || "")}</div>
        </div>

        ${basisLinesHtml}
        <div class="tvpl-doc-body-content">
          ${articlesHtml}
        </div>
      </div>
    `;
  }

  function renderPdfTab(d) {
    const files = normalizeFiles(d);
    if (!files.length) {
      const relDoc = d._relatedKey ? getDoc(d._relatedKey) : null;
      return `<div class="tvpl-no-text-box">
        <p><strong>Chưa có tệp PDF ký số đính kèm trực tiếp cho ${d._isFeed ? esc(d._feedType || "mục này") : "văn bản này"}.</strong></p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:12px;">
          ${d.nguon ? `<a href="${esc(d.nguon)}" target="_blank" rel="noopener" class="btn btn-primary">🌐 Mở nguồn chính thức ↗</a>` : ""}
          <a href="${esc(tvplUrl(d))}" target="_blank" rel="noopener" class="btn btn-outline">📚 Xem trên Thư Viện Pháp Luật ↗</a>
          ${relDoc ? `<button type="button" class="btn btn-gold" data-dd-open="${esc(relDoc.key)}" data-dd-target-tab="pdf">📄 Xem PDF văn bản gốc liên quan (${esc(docCode(relDoc))})</button>` : ""}
        </div>
      </div>`;
    }
    if (DETAIL_STATE.pdfFileIdx >= files.length) DETAIL_STATE.pdfFileIdx = 0;

    const switcherHtml =
      files.length > 1
        ? `<div class="tvpl-pdf-switcher">
            <span style="font-weight:700;font-size:0.82rem;color:var(--ink-muted);">Chọn tệp gốc (${files.length}):</span>
            ${files
              .map(
                (f, i) =>
                  `<button type="button" class="chip ${i === DETAIL_STATE.pdfFileIdx ? "active" : ""}" data-dd-pdf-idx="${i}">📄 ${esc(f.label)}${f.pages ? ` (${f.pages} tr)` : ""}</button>`
              )
              .join("")}
          </div>`
        : "";

    const tcvnNotice =
      d._isTcvn && !/^QCVN/i.test(docCode(d))
        ? `<div class="tvpl-note-callout" style="margin:0 0 10px;">
            <strong>ℹ️ Lưu ý bản quyền xuất bản TCVN:</strong> Tiêu chuẩn quốc gia (TCVN) do Bộ KH&amp;CN công bố tại Cổng Tiêu chuẩn Quốc gia (<a href="${esc(d.nguon || "https://tieuchuan.vsqi.gov.vn")}" target="_blank" rel="noopener">tieuchuan.vsqi.gov.vn ↗</a>) không phát hành PDF toàn văn miễn phí trên Cổng Chính phủ. Bên dưới đang nhúng trực tiếp <strong>PDF ký số của Quy chuẩn / Văn bản pháp lý quy định áp dụng tương ứng</strong>, đồng thời bạn có thể đọc nội dung kỹ thuật tóm lược tại tab <strong>Nội dung</strong> hoặc tra cứu trên <a href="${esc(tvplUrl(d))}" target="_blank" rel="noopener">TVPL ↗</a>.
          </div>`
        : d._isFeed && !d._isTcvn
        ? `<div class="tvpl-note-callout" style="margin:0 0 10px;">
            <strong>ℹ️ Tài liệu PDF đối chiếu:</strong> Bên dưới đang nhúng trực tiếp <strong>PDF ký số văn bản pháp lý gốc liên quan</strong> để đối chiếu tức thì; xem trang chính thức tại <a href="${esc(d.nguon || "https://vanban.chinhphu.vn")}" target="_blank" rel="noopener">Cổng Chính phủ ↗</a> hoặc <a href="${esc(tvplUrl(d))}" target="_blank" rel="noopener">TVPL ↗</a>.
          </div>`
        : "";

    return `
      ${tcvnNotice}
      ${switcherHtml}
      <div class="tvpl-pdf-mount" id="ddPdfInlineMount"></div>
    `;
  }

  function renderDiagramBox(title, items, opts = {}) {
    const blueTitle = opts.blueTitle ? " tvpl-diag-head-blue" : "";
    const uid = `diag-${Math.random().toString(36).slice(2, 8)}`;
    const limit = 3;
    const hasMore = items.length > limit;
    const rowsHtml = items.length
      ? items
          .map((it, idx) => {
            const hiddenAttr = idx >= limit ? ` data-diag-extra="${uid}" hidden` : "";
            const label = it.so ? `${it.so} — ${it.ten}` : it.ten;
            if (it.key) {
              return `<div class="tvpl-diag-item"${hiddenAttr}><button type="button" class="tvpl-diag-link" data-dd-open="${esc(it.key)}">${esc(label)}</button></div>`;
            }
            if (it.extBasis) {
              const extIdx = opts.basisAll ? opts.basisAll.indexOf(it.extBasis) : -1;
              return `<div class="tvpl-diag-item"${hiddenAttr}><button type="button" class="tvpl-diag-link" data-dd-ext-basis="${extIdx}">${esc(label)} ↗</button></div>`;
            }
            return `<div class="tvpl-diag-item"${hiddenAttr}>${esc(label)}</div>`;
          })
          .join("")
      : `<div class="tvpl-diag-empty">...</div>`;

    return `
      <div class="tvpl-diag-box">
        <div class="tvpl-diag-head${blueTitle}">${esc(title)} - <span class="tvpl-diag-cnt">[${items.length}]</span></div>
        <div class="tvpl-diag-body">
          ${rowsHtml}
          ${hasMore ? `<button type="button" class="tvpl-diag-more" data-diag-toggle="${uid}" data-expanded="0">Xem thêm (${items.length - limit})...</button>` : ""}
        </div>
      </div>
    `;
  }

  function renderDiagramTab(d) {
    const st = computeStatus(d);
    const g = buildDiagramGroups(d);
    const LD = global.LEGAL_DIFF;
    const related = LD ? LD.findRelatedDocs(d, getAllDocs(), computeStatus, 8) : [];
    const sameContentItems = related.map((x) => ({
      key: x.doc.key,
      so: docCode(x.doc),
      ten: x.doc.ten_ngan || x.doc.trich_yeu || docCode(x.doc),
    }));
    const basisAll = d.van_ban_can_cu || [];

    return `
      <div class="tvpl-diagram-grid">
        <!-- Cột trái: Văn bản bị tác động / Văn bản gốc -->
        <div class="tvpl-diag-col">
          ${renderDiagramBox("Văn bản được hướng dẫn", g.duocHuongDan)}
          ${renderDiagramBox("Văn bản được hợp nhất", g.duocHopNhat, { blueTitle: true })}
          ${renderDiagramBox("Văn bản bị sửa đổi bổ sung", g.biSuaDoi)}
          ${renderDiagramBox("Văn bản bị thay thế", g.biThayThe)}
          ${renderDiagramBox("Văn bản được căn cứ", g.duocCanCu, { basisAll })}
        </div>

        <!-- Cột giữa: Văn bản đang xem + Liên quan cùng nội dung -->
        <div class="tvpl-diag-col tvpl-diag-col-center">
          <div class="tvpl-diag-center-card">
            <div class="tvpl-diag-center-head">Văn bản đang xem</div>
            <div class="tvpl-diag-center-title">${esc(d.ten_ngan || d.trich_yeu || docCode(d))}</div>
            <table class="tvpl-diag-meta-tbl">
              <tbody>
                <tr><th>Số hiệu:</th><td><strong>${esc(docCode(d))}</strong></td></tr>
                <tr><th>Loại văn bản:</th><td>${esc(d.loai || "—")}</td></tr>
                <tr><th>Lĩnh vực, ngành:</th><td>${d.pillar === "thuy-loi" ? "Thủy lợi" : "Đất đai"} · ${esc(groupName(d.group))}</td></tr>
                <tr><th>Nơi ban hành:</th><td>${esc(d.co_quan || "—")}</td></tr>
                <tr><th>Người ký:</th><td>${esc(d.nguoi_ky || "Đang cập nhật")}</td></tr>
                <tr><th>Ngày ban hành:</th><td>${fmtDate(d.ngay_ban_hanh)}</td></tr>
                <tr><th>Ngày hiệu lực:</th><td><strong>${fmtDate(d.ngay_hieu_luc)}</strong></td></tr>
                <tr><th>Hết hiệu lực:</th><td>${fmtDate(d.het_hieu_luc)}</td></tr>
                <tr><th>Nguồn xác minh:</th><td>${esc(cleanSourceLabel(d.nguon_xac_minh) || "vanban.chinhphu.vn")}</td></tr>
                <tr><th>Tình trạng:</th><td><strong>${esc(st.label)}</strong></td></tr>
              </tbody>
            </table>
          </div>

          ${renderDiagramBox("Văn bản liên quan cùng nội dung", sameContentItems)}
        </div>

        <!-- Cột phải: Văn bản tác động / hướng dẫn / hợp nhất -->
        <div class="tvpl-diag-col">
          ${renderDiagramBox("Văn bản hướng dẫn", g.huongDan)}
          ${renderDiagramBox("Văn bản hợp nhất", g.hopNhat, { blueTitle: true })}
          ${renderDiagramBox("Văn bản sửa đổi bổ sung", g.suaDoi)}
          ${renderDiagramBox("Văn bản thay thế", g.thayThe)}
          ${renderDiagramBox("Văn bản dẫn chiếu tới", g.danChieuToi)}
        </div>
      </div>
    `;
  }

  function renderNumberedDocRows(currentDoc, rows, emptyMsg) {
    if (!rows.length) {
      return `<div class="tvpl-no-text-box"><p>${esc(emptyMsg)}</p></div>`;
    }
    return `<div class="tvpl-rel-list">
      ${rows
        .map((r, i) => {
          const td = r.doc;
          const st = computeStatus(td);
          const stCls = st.code === "expired" ? "feed-st-expired" : st.code === "upcoming" ? "feed-st-upcoming" : "feed-st-active";
          return `<div class="tvpl-rel-row">
            <div class="tvpl-rel-num">${i + 1}</div>
            <div class="tvpl-rel-main">
              <button type="button" class="tvpl-rel-title" data-dd-open="${esc(td.key)}">${esc(docHeading(td))}</button>
              <div class="tvpl-rel-sub">
                ${r.relLabel ? `<span class="badge ${r.isDirect ? "badge-upcoming" : "badge-verify"}" style="font-size:0.73rem;">${esc(r.relLabel)}${r.similarity ? ` · ${r.similarity}%` : ""}</span>` : ""}
                ${r.reason ? `<span style="font-size:0.79rem;color:var(--ink-muted);margin-left:6px;">${esc(r.reason)}</span>` : ""}
              </div>
              <div class="feed-links-row" style="margin-top:6px;">
                <button type="button" class="feed-action-link" data-dd-open="${esc(td.key)}" data-dd-target-tab="content">Nội dung</button>
                <span class="feed-sep">|</span>
                <button type="button" class="feed-action-link" data-dd-open="${esc(td.key)}" data-dd-target-tab="pdf">Văn bản gốc</button>
                <span class="feed-sep">|</span>
                <button type="button" class="feed-action-link" data-dd-open="${esc(td.key)}" data-dd-target-tab="diagram">Lược đồ</button>
                <span class="feed-sep">|</span>
                <button type="button" class="feed-action-link" data-dd-open="${esc(td.key)}" data-dd-target-tab="effect">Liên quan hiệu lực</button>
                <span class="feed-sep">|</span>
                <button type="button" class="feed-action-link" data-dd-cmp-old="${esc(td.key)}" data-dd-cmp-new="${esc(currentDoc.key)}">So sánh</button>
                <span class="feed-sep">|</span>
                <button type="button" class="feed-action-link" data-dd-open="${esc(td.key)}" data-dd-target-tab="download">Tải về</button>
              </div>
            </div>
            <div class="tvpl-rel-dates">
              <div><span>Ban hành:</span> <strong>${fmtDate(td.ngay_ban_hanh)}</strong></div>
              <div><span>Hiệu lực:</span> <strong style="color:#9d174d;">${fmtDate(td.ngay_hieu_luc)}</strong></div>
              <div><span>Tình trạng:</span> <span class="${stCls}">${esc(st.label)}${td.het_hieu_luc ? ` (hết: ${fmtDate(td.het_hieu_luc)})` : ""}</span></div>
              <div><span>Cơ quan:</span> ${esc(String(td.co_quan || "—").slice(0, 26))}</div>
            </div>
          </div>`;
        })
        .join("")}
    </div>`;
  }

  function renderEffectTab(d) {
    const g = buildDiagramGroups(d);
    const merged = [];
    const seen = new Set();
    const pushList = (arr) => {
      for (const it of arr) {
        if (it.doc && !seen.has(it.doc.key)) {
          seen.add(it.doc.key);
          merged.push({ doc: it.doc, relLabel: it.relLabel, reason: it.reason, isDirect: true });
        }
      }
    };
    pushList(g.thayThe);
    pushList(g.hopNhat);
    pushList(g.suaDoi);
    pushList(g.biThayThe);
    pushList(g.duocHopNhat);
    pushList(g.biSuaDoi);
    pushList(g.huongDan);
    pushList(g.duocHuongDan);
    pushList(g.duocCanCu);
    pushList(g.danChieuToi);

    return renderNumberedDocRows(d, merged, "Chưa ghi nhận văn bản tác động hiệu lực trực tiếp trong kho dữ liệu.");
  }

  function renderRelatedTab(d) {
    const LD = global.LEGAL_DIFF;
    const related = LD ? LD.findRelatedDocs(d, getAllDocs(), computeStatus, 14) : [];
    const rows = related.map((x) => ({
      doc: x.doc,
      relLabel: x.relationLabel,
      reason: x.relationReason,
      similarity: x.similarity,
      isDirect: x.isDirect,
    }));
    return renderNumberedDocRows(d, rows, "Chưa tìm thấy văn bản liên quan cùng nội dung.");
  }

  function renderDownloadTab(d) {
    const files = normalizeFiles(d);
    const arts = getArticles(d.key);
    const pdfLinks = files.length
      ? files
          .map(
            (f, i) =>
              `<a href="${esc(f.url)}" target="_blank" rel="noopener" class="tvpl-dl-link">📥 Tải bản PDF${files.length > 1 ? ` #${i + 1}: ${esc(f.label)}` : " (Bản ký số gốc Cổng Chính phủ)"} ${f.pages ? `(${f.pages} trang)` : ""} ↗</a>`
          )
          .join("")
      : `<div style="color:var(--ink-muted);font-size:0.9rem;">(Chưa có file PDF ký số trực tiếp — vui lòng tải từ Cổng Chính phủ bên dưới)</div>`;

    return `
      <div class="tvpl-dl-box">
        <h2 class="tvpl-dl-heading">${esc(docCode(d))} — ${esc(d.ten_ngan || d.trich_yeu || "")}</h2>
        <div class="tvpl-dl-list">
          ${pdfLinks}
          <button type="button" class="tvpl-dl-link" id="ddDlDocxFullBtn">📝 Tải Văn bản tiếng Việt (.docx)${arts.length ? ` — Toàn văn ${arts.length} Điều chuẩn NĐ 30/2020` : " — Phiếu thông tin & căn cứ"}</button>
          ${arts.length ? `<button type="button" class="tvpl-dl-link" id="ddDlDocxProfileBtn">📋 Tải Phiếu tóm tắt &amp; Văn bản căn cứ (.docx)</button>` : ""}
          <button type="button" class="tvpl-dl-link" id="ddDlTxtBtn">📄 Tải Văn bản tiếng Việt (.txt)</button>
          ${d.nguon ? `<a href="${esc(d.nguon)}" target="_blank" rel="noopener" class="tvpl-dl-link">🌐 Tải Văn bản gốc trên Cổng TTĐT Chính phủ ↗</a>` : ""}
          <a href="${esc(tvplUrl(d))}" target="_blank" rel="noopener" class="tvpl-dl-link">📚 Mở tải trên Thư Viện Pháp Luật (TVPL) ↗</a>
        </div>
      </div>
    `;
  }

  /* -------------------- MAIN RENDER & NAVIGATION -------------------- */
  function renderDetailView() {
    const d = getDoc(DETAIL_STATE.docKey);
    const root = document.getElementById("docDetailRoot");
    if (!d || !root) return;

    const st = computeStatus(d);
    const isBm = app().isBookmarked ? app().isBookmarked(d.key) : false;
    const prevDoc = DETAIL_STATE.historyStack.length ? getDoc(DETAIL_STATE.historyStack[DETAIL_STATE.historyStack.length - 1]) : null;
    const backLbl = prevDoc ? `← Quay lại ${docCode(prevDoc)}` : "← Quay lại danh sách";

    const basisCnt = (d.van_ban_can_cu || []).length;
    const tabsHtml = TAB_META.map((t) => {
      const lbl = t.id === "basis" && basisCnt > 0 ? `${t.label} (${basisCnt})` : t.label;
      return `<button type="button" class="tvpl-tab-btn ${DETAIL_STATE.tab === t.id ? "active" : ""}" data-dd-tab="${t.id}" role="tab" aria-selected="${DETAIL_STATE.tab === t.id}">${esc(lbl)}</button>`;
    }).join("");

    let bodyHtml = "";
    if (DETAIL_STATE.tab === "summary") bodyHtml = renderSummaryTab(d);
    else if (DETAIL_STATE.tab === "content") bodyHtml = renderContentTab(d);
    else if (DETAIL_STATE.tab === "pdf") bodyHtml = renderPdfTab(d);
    else if (DETAIL_STATE.tab === "basis") bodyHtml = renderBasisTab(d);
    else if (DETAIL_STATE.tab === "diagram") bodyHtml = renderDiagramTab(d);
    else if (DETAIL_STATE.tab === "effect") bodyHtml = renderEffectTab(d);
    else if (DETAIL_STATE.tab === "related") bodyHtml = renderRelatedTab(d);
    else if (DETAIL_STATE.tab === "download") bodyHtml = renderDownloadTab(d);

    root.innerHTML = `
      <div class="tvpl-topbar">
        <div class="tvpl-topbar-left">
          <button type="button" class="btn btn-outline btn-sm" id="ddBackBtn">${esc(backLbl)}</button>
          <span class="tvpl-crumb">${d.pillar === "thuy-loi" ? "💧 Thủy lợi" : "🗺️ Đất đai"} / ${esc(groupName(d.group))} / <strong>${esc(docCode(d))}</strong></span>
        </div>
        <div class="tvpl-topbar-actions">
          <button type="button" class="btn btn-outline btn-sm" id="ddBookmarkBtn">${isBm ? "★ Đã lưu" : "☆ Lưu văn bản"}</button>
          <button type="button" class="btn btn-primary btn-sm" id="ddCompareBtn">⚖️ So sánh</button>
          <a href="${esc(tvplUrl(d))}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">📚 TVPL ↗</a>
        </div>
      </div>

      <div class="tvpl-page-card">
        <div class="tvpl-page-head">
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
            <span class="badge ${d.pillar === "thuy-loi" ? "badge-water" : "badge-land"}">${d.pillar === "thuy-loi" ? "💧 Thủy lợi" : "🗺️ Đất đai"}</span>
            <span class="badge ${st.cls}">${esc(st.label)}</span>
            ${d.loai ? `<span class="badge badge-verify">${esc(d.loai)}</span>` : ""}
          </div>
          <h1 class="tvpl-page-title">${esc(docHeading(d))}</h1>
        </div>

        <div class="tvpl-tabs-bar" role="tablist">
          ${tabsHtml}
        </div>

        <div class="tvpl-tab-body" id="ddTabBody">
          ${bodyHtml}
        </div>
      </div>
    `;

    bindDetailEvents(d, root);

    // Mount inline PDF viewer when on Tab 3 ("pdf")
    if (DETAIL_STATE.tab === "pdf") {
      const files = normalizeFiles(d);
      const targetFile = files[DETAIL_STATE.pdfFileIdx];
      const mount = document.getElementById("ddPdfInlineMount");
      if (targetFile && mount && global.PDF_VIEWER?.mountInline) {
        global.PDF_VIEWER.mountInline(mount, `${docCode(d)} — ${targetFile.label}`, targetFile.url, app().toast);
      }
    } else if (global.PDF_VIEWER?.close) {
      global.PDF_VIEWER.close();
    }
  }

  function bindDetailEvents(d, root) {
    document.getElementById("ddBackBtn")?.addEventListener("click", goBack);
    document.getElementById("ddBookmarkBtn")?.addEventListener("click", () => {
      if (app().toggleBookmark) {
        app().toggleBookmark(d.key);
        renderDetailView();
      }
    });
    document.getElementById("ddCompareBtn")?.addEventListener("click", () => {
      if (app().openCompare) app().openCompare(d._isFeed ? d._relatedKey || "" : d.key);
    });

    // Switch tab
    root.querySelectorAll("[data-dd-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextTab = btn.dataset.ddTab;
        if (VALID_TABS.includes(nextTab)) {
          DETAIL_STATE.tab = nextTab;
          updateUrlHash(d.key, nextTab, true);
          renderDetailView();
        }
      });
    });

    // Jump to another document in full-page detail view
    root.querySelectorAll("[data-dd-open]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const k = btn.dataset.ddOpen;
        const targetTab = btn.dataset.ddTargetTab || "summary";
        if (k && getDoc(k)) {
          open(k, { tab: targetTab, fromKey: d.key });
        }
      });
    });

    // External basis click -> open external basis helper
    root.querySelectorAll("[data-dd-ext-basis]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = (d.van_ban_can_cu || [])[Number(btn.dataset.ddExtBasis)];
        if (item && app().openExternalBasisDrawer) {
          app().openExternalBasisDrawer(item, d);
        }
      });
    });

    // Compare pair buttons
    root.querySelectorAll("[data-dd-cmp-old]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (app().openCompare) app().openCompare(btn.dataset.ddCmpOld, btn.dataset.ddCmpNew);
      });
    });

    // Personal note auto-save
    document.getElementById("ddPersonalNote")?.addEventListener("input", (e) => {
      if (app().saveNote) app().saveNote(d.key, e.target.value);
    });

    // TOC toggle & smooth scroll
    document.getElementById("ddTocToggleBtn")?.addEventListener("click", () => {
      DETAIL_STATE.tocOpen = !DETAIL_STATE.tocOpen;
      const p = document.getElementById("ddTocPanel");
      const b = document.getElementById("ddTocToggleBtn");
      if (p) p.hidden = !DETAIL_STATE.tocOpen;
      if (b) b.textContent = `MỤC LỤC VĂN BẢN (${getArticles(d.key).length} Điều) ${DETAIL_STATE.tocOpen ? "▴" : "▾"}`;
    });
    root.querySelectorAll("[data-dd-scroll]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const el = document.getElementById(btn.dataset.ddScroll);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });

    // Jump from Summary tab to exact article in Content tab
    root.querySelectorAll("[data-dd-jump-art]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetId = btn.dataset.ddJumpArt;
        DETAIL_STATE.tab = "content";
        updateUrlHash(d.key, "content", true);
        renderDetailView();
        setTimeout(() => {
          const el = document.getElementById(targetId);
          if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 40);
      });
    });

    // Open attached official form directly at its verified PDF page
    const docForms = getDocForms(d);
    root.querySelectorAll("[data-dd-open-form]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const f = docForms[Number(btn.dataset.ddOpenForm)];
        if (f && f.pdf && global.PDF_VIEWER?.open) {
          global.PDF_VIEWER.open(`${f.so || "Biểu mẫu"} · ${docCode(d)} — ${f.ten || ""}`, f.pdf, app().toast, {
            startPage: f.trang_tu || 1,
            endPage: f.trang_den || f.trang_tu || 0,
            pageLabel: f.phu_luc || "",
          });
        }
      });
    });

    // Copy article citation
    root.querySelectorAll("[data-dd-copy]").forEach((btn) => {
      btn.addEventListener("click", () => {
        navigator.clipboard?.writeText(btn.dataset.ddCopy);
        if (app().toast) app().toast("Đã sao chép nguyên văn trích dẫn điều luật.");
      });
    });

    // PDF file switcher
    root.querySelectorAll("[data-dd-pdf-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        DETAIL_STATE.pdfFileIdx = Number(btn.dataset.ddPdfIdx) || 0;
        renderDetailView();
      });
    });

    // Diagram "Xem thêm..." toggle
    root.querySelectorAll("[data-diag-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const uid = btn.dataset.diagToggle;
        const expanded = btn.dataset.expanded === "1";
        root.querySelectorAll(`[data-diag-extra="${uid}"]`).forEach((el) => {
          el.hidden = expanded;
        });
        btn.dataset.expanded = expanded ? "0" : "1";
        btn.textContent = expanded ? "Xem thêm..." : "Thu gọn";
      });
    });

    // Download tab handlers
    const st = computeStatus(d);
    document.getElementById("ddDlDocxFullBtn")?.addEventListener("click", () => {
      if (!global.DOCX_EXPORT?.exportFullDocTextDocx) return;
      global.DOCX_EXPORT.exportFullDocTextDocx({
        doc: d,
        code: docCode(d),
        articles: getArticles(d.key),
        statusLabel: st.label,
        grpName: groupName(d.group),
        basisItems: d.van_ban_can_cu || [],
        note: app().getNote ? app().getNote(d.key) : "",
        refDateFmt: fmtDate(app().getRefDate ? app().getRefDate() : ""),
        fmtDateFn: fmtDate,
      });
      if (app().toast) app().toast(`Đã tải file Word (.docx) cho ${docCode(d)}.`);
    });

    document.getElementById("ddDlDocxProfileBtn")?.addEventListener("click", () => {
      if (!global.DOCX_EXPORT?.exportDocProfileDocx) return;
      global.DOCX_EXPORT.exportDocProfileDocx({
        doc: d,
        code: docCode(d),
        statusLabel: st.label,
        grpName: groupName(d.group),
        basisItems: d.van_ban_can_cu || [],
        note: app().getNote ? app().getNote(d.key) : "",
        refDateFmt: fmtDate(app().getRefDate ? app().getRefDate() : ""),
        fmtDateFn: fmtDate,
      });
      if (app().toast) app().toast(`Đã tải Phiếu thông tin (.docx) cho ${docCode(d)}.`);
    });

    document.getElementById("ddDlTxtBtn")?.addEventListener("click", () => {
      const arts = getArticles(d.key);
      const lines = [
        `${docCode(d)} — ${d.trich_yeu || d.ten_ngan || ""}`,
        `Cơ quan ban hành: ${d.co_quan || "—"} | Ban hành: ${fmtDate(d.ngay_ban_hanh)} | Hiệu lực: ${fmtDate(d.ngay_hieu_luc)} | Tình trạng: ${st.label}`,
        `Nguồn xác minh: ${d.nguon || "vanban.chinhphu.vn"}`,
        "",
        d.tom_tat ? `TÓM TẮT:\n${d.tom_tat}\n` : "",
        ...arts.map((a) => `Điều ${a.so}. ${cleanFn(a.ten || "")}\n${(a.noi_dung || []).map((p) => cleanFn(p)).join("\n")}\n`),
      ];
      const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${docCode(d).replace(/[^a-zA-Z0-9._\-]/g, "_")}.txt`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      if (app().toast) app().toast(`Đã tải tệp văn bản (.txt) cho ${docCode(d)}.`);
    });
  }

  function updateUrlHash(key, tab, replace = false) {
    try {
      const hash = `#doc=${encodeURIComponent(key)}&tab=${encodeURIComponent(tab)}`;
      if (location.hash === hash) return;
      if (replace) history.replaceState({ docKey: key, tab }, "", hash);
      else history.pushState({ docKey: key, tab }, "", hash);
    } catch {}
  }

  function open(key, opts = {}) {
    const d = getDoc(key);
    if (!d) return false;

    const currentView = app().getView ? app().getView() : "overview";
    if (currentView !== "doc-detail") {
      DETAIL_STATE.prevView = currentView || "overview";
      DETAIL_STATE.historyStack = [];
    } else if (!opts.isBack && DETAIL_STATE.docKey && DETAIL_STATE.docKey !== key) {
      if (DETAIL_STATE.historyStack[DETAIL_STATE.historyStack.length - 1] !== DETAIL_STATE.docKey) {
        DETAIL_STATE.historyStack.push(DETAIL_STATE.docKey);
      }
    }

    DETAIL_STATE.docKey = key;
    DETAIL_STATE.tab = VALID_TABS.includes(opts.tab) ? opts.tab : "summary";
    DETAIL_STATE.tocOpen = false;
    DETAIL_STATE.pdfFileIdx = 0;

    if (app().closeOverlays) app().closeOverlays();
    if (app().setView) app().setView("doc-detail");
    if (!opts.skipHash) updateUrlHash(key, DETAIL_STATE.tab, Boolean(opts.replaceHash));
    renderDetailView();
    window.scrollTo({ top: 0, behavior: "smooth" });
    return true;
  }

  function goBack() {
    if (global.PDF_VIEWER?.close) global.PDF_VIEWER.close();
    if (DETAIL_STATE.historyStack.length) {
      const prevKey = DETAIL_STATE.historyStack.pop();
      open(prevKey, { isBack: true, tab: "summary" });
      return;
    }
    try {
      if (location.hash.startsWith("#doc=")) {
        history.replaceState(null, "", location.pathname + location.search);
      }
    } catch {}
    if (app().setView) app().setView(DETAIL_STATE.prevView || "overview");
  }

  function checkInitialHash() {
    if (!location.hash || !location.hash.startsWith("#doc=")) return;
    const params = new URLSearchParams(location.hash.slice(1));
    const k = params.get("doc");
    const t = params.get("tab") || "summary";
    if (k && getDoc(k)) {
      open(k, { tab: t, skipHash: true });
    }
  }

  if (typeof window !== "undefined") {
    window.addEventListener("popstate", () => {
      if (location.hash && location.hash.startsWith("#doc=")) {
        const params = new URLSearchParams(location.hash.slice(1));
        const k = params.get("doc");
        const t = params.get("tab") || "summary";
        if (k && getDoc(k)) open(k, { tab: t, skipHash: true, isBack: true });
      } else if (app().getView && app().getView() === "doc-detail") {
        if (global.PDF_VIEWER?.close) global.PDF_VIEWER.close();
        if (app().setView) app().setView(DETAIL_STATE.prevView || "overview");
      }
    });
    document.addEventListener("DOMContentLoaded", () => {
      setTimeout(checkInitialHash, 20);
    });
  }

  global.DOC_DETAIL = {
    open,
    goBack,
    renderDetailView,
    buildDiagramGroups,
    getCurrentKey: () => DETAIL_STATE.docKey,
  };
})(typeof window !== "undefined" ? window : globalThis);

