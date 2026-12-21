/* ==========================================================================
   TRỢ LÝ TRA CỨU PHÁP LUẬT HYBRID 2 TẦNG (NT · NGỌC THUẬN)
   - Tầng 1 (Offline 100%): BM25 + Từ đồng nghĩa Đất đai/Thủy lợi + Định tuyến
     nghiệp vụ tức thì (Phân loại/Kiểm định đập, So sánh VB, Hiệu lực/Đếm ngược,
     Công cụ tính) trên 135 VB · 896 Điều luật · 1.049 Chú thích VBHN · 10 Biểu mẫu
   - Tầng 2 (Hybrid AI RAG): Gửi Top trích đoạn gốc lên /api/chat (Vercel Serverless
     + Gemini API) kèm ràng buộc chống ảo giác; tự lùi về Tầng 1 khi offline/hết quota
   ========================================================================== */
(function (global) {
  "use strict";

  const STOPWORDS = new Set([
    "la", "va", "cua", "cac", "trong", "ve", "cho", "theo", "tai", "voi", "tu",
    "den", "duoc", "khong", "hoac", "nhung", "mot", "so", "nay", "do", "khi",
    "co", "nhu", "the", "nao", "bao", "nhieu", "gi", "sao", "thi", "se", "da",
    "dang", "bi", "phai", "can", "muon", "hoi", "xin", "toi", "ban", "cho",
    "biet", "ve", "o", "tai", "de", "ma", "con", "hay", "tren", "duoi", "ra",
    "vao", "sau", "truoc", "nha", "nuoc", "chinh", "phu", "ngay", "thang", "nam",
  ]);

  // Từ điển mở rộng chuyên ngành Đất đai & Thủy lợi (chỉ thêm trọng số nhẹ, không lấn át từ khóa gốc)
  const SYNONYMS = [
    [["so do", "so hong", "gcn", "cap so", "dang ky dat"], ["giay chung nhan", "quyen su dung dat", "dang ky dat dai"]],
    [["dap lon", "dap vua", "dap nho", "ho chua", "an toan dap", "kiem dinh dap"], ["118/2026", "114/2018", "402/2026", "kiem dinh an toan dap", "phan loai dap"]],
    [["gia thuy loi", "thuy loi phi", "ho tro tien", "cong ich thuy loi"], ["115/2026", "96/2018", "gia san pham", "dich vu thuy loi"]],
    [["hanh lang", "pham vi bao ve", "cam moc", "kenh muong", "lan chiem kenh"], ["08/2017", "05/2018", "pham vi bao ve cong trinh thuy loi", "hanh lang bao ve"]],
    [["xu phat", "phat tien", "vphc", "vi pham hanh chinh", "lan chiem"], ["123/2024", "03/2022", "281/2026", "183/2026", "xu phat vi pham hanh chinh"]],
    [["bang gia dat", "tien su dung dat", "chuyen muc dich", "thue dat"], ["103/2024", "31/2024", "47/2026", "bang gia dat", "tien su dung dat"]],
    [["thu hoi dat", "boi thuong", "tai dinh cu", "giai phong mat bang"], ["88/2024", "31/2024", "47/2026", "boi thuong ho tro tai dinh cu"]],
    [["tuoi tieu", "phong chong thien tai", "de dieu", "han han", "xam nhap man"], ["thuy loi", "phong chong thien tai", "ho tro"]],
  ];

  const DOC_CODE_RE = /\b(\d+(?:\.\d+)?\/\d{4}(?:\/(?:QH\d+|NĐ-CP|TT-[A-ZĐ]+|QĐ-[A-ZĐ]+|NQ-[A-ZĐ]+|VBHN-[A-ZĐ\-]+))?|\d+\/VBHN-[A-ZĐ\-]+)\b/gi;
  const SHORT_CODE_RE = /\b(?:nd|nghi dinh|tt|thong tu|luat|qd|quyet dinh|nq|nghi quyet|vbhn)\s*(?:so\s*)?(\d{1,4})(?:\/(\d{4}))?\b/gi;
  const ART_NUM_RE = /\bdieu\s+(\d+[a-z]?)\b/i;

  function unaccent(s) {
    return String(s ?? "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  function cleanFn(s) {
    return String(s ?? "").replace(/⟦fn:\d+⟧/g, "");
  }

  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function tokenize(text) {
    const clean = unaccent(cleanFn(text))
      .replace(/[^a-z0-9\/\-.\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!clean) return [];
    const raw = clean.split(" ");
    const out = [];
    for (const tok of raw) {
      const t = tok.replace(/^[.\-\/]+|[.\-\/]+$/g, "");
      if (!t) continue;
      if (t.length === 1 && !/^\d$/.test(t)) continue;
      if (STOPWORDS.has(t)) continue;
      out.push(t);
    }
    return out;
  }

  function buildBigrams(tokens) {
    const bg = [];
    for (let i = 0; i < tokens.length - 1; i++) {
      bg.push(`${tokens[i]}_${tokens[i + 1]}`);
    }
    return bg;
  }

  /* -------------------- 1. BM25 INDEXER (LAZY, ~20ms) -------------------- */
  let _index = null;

  function buildIndex() {
    if (_index) return _index;
    const master = global.HANDBOOK_MASTER || { docs: [] };
    const articles = global.HANDBOOK_ARTICLES || { by_doc: {}, footnotes_by_doc: {} };
    const forms = global.HANDBOOK_FORMS || [];
    const docs = master.docs || [];
    const docMap = new Map(docs.map((d) => [d.key, d]));

    const entries = [];
    const df = new Map();

    const addEntry = (entry, titleText, bodyText, codeText) => {
      const tTitle = tokenize(titleText);
      const tCode = tokenize(codeText);
      const tBody = tokenize(bodyText);
      const tf = new Map();
      const addTok = (tok, w) => tf.set(tok, (tf.get(tok) || 0) + w);

      for (const t of tCode) addTok(t, 3.6);
      for (const t of tTitle) addTok(t, 2.4);
      for (const b of buildBigrams(tTitle)) addTok(b, 2.6);
      for (const t of tBody) addTok(t, 1.0);
      for (const b of buildBigrams(tBody)) addTok(b, 0.8);

      let dl = 0;
      for (const [term, weight] of tf.entries()) {
        dl += weight;
        df.set(term, (df.get(term) || 0) + 1);
      }
      entry.tf = tf;
      entry.dl = Math.max(1, dl);
      entries.push(entry);
    };

    // 1.1 Index 135 văn bản (summary + transition + keywords)
    for (const d of docs) {
      const code = d.so || d.key;
      const title = `${code} ${d.ten_ngan || ""} ${d.trich_yeu || ""}`;
      const body = `${d.tom_tat || ""} ${d.chuyen_tiep || ""} ${d.tu_khoa || ""} ${d.co_quan || ""}`;
      addEntry(
        {
          kind: "doc",
          docKey: d.key,
          so: code,
          title: d.ten_ngan || d.trich_yeu || code,
          dieu: "",
          excerpt: [d.tom_tat, d.chuyen_tiep ? `Chuyển tiếp: ${d.chuyen_tiep}` : ""].filter(Boolean).join(" ") || d.trich_yeu || "",
          doc: d,
        },
        title,
        body,
        code
      );
    }

    // 1.2 Index 896 điều luật toàn văn (đã lọc thẻ ⟦fn:N⟧)
    for (const [docKey, arr] of Object.entries(articles.by_doc || {})) {
      const d = docMap.get(docKey);
      const code = d ? (d.so || d.key) : docKey;
      for (const a of arr || []) {
        const cleanTen = cleanFn(a.ten || "");
        const cleanParas = (a.noi_dung || []).map((p) => cleanFn(p)).filter(Boolean);
        const body = cleanParas.join("\n");
        const title = `${code} Điều ${a.so} ${cleanTen} ${a.chuong_ten || ""}`;
        addEntry(
          {
            kind: "article",
            docKey,
            so: code,
            title: `Điều ${a.so}. ${cleanTen}`,
            dieu: String(a.so || ""),
            excerpt: body,
            doc: d || null,
          },
          title,
          body,
          `${code} dieu ${a.so}`
        );
      }
    }

    // 1.3 Index 1.049 chú thích sửa đổi hợp nhất (gom theo VB để tra nhanh)
    for (const [docKey, fnObj] of Object.entries(articles.footnotes_by_doc || {})) {
      const d = docMap.get(docKey);
      const code = d ? (d.so || d.key) : docKey;
      const uniqNotes = [...new Set(Object.values(fnObj || {}).map((v) => String(v || "").trim()).filter(Boolean))];
      if (!uniqNotes.length) continue;
      // Gom các chú thích tiêu biểu (khác nhau) thành tối đa 8 cụm / VBHN để tránh làm loãng BM25
      const sampleNotes = uniqNotes.slice(0, 12).join(" | ");
      addEntry(
        {
          kind: "footnote",
          docKey,
          so: code,
          title: `Chú thích sửa đổi, bổ sung tại ${code} (${Object.keys(fnObj).length} điểm)`,
          dieu: "",
          excerpt: sampleNotes.slice(0, 900),
          doc: d || null,
        },
        `${code} sua doi bo sung thay the bai bo hop nhat`,
        sampleNotes,
        code
      );
    }

    // 1.4 Index 10 biểu mẫu
    for (const f of forms) {
      const code = f.so_vb || f.so || "";
      addEntry(
        {
          kind: "form",
          docKey: f.k || "",
          so: code,
          title: `Biểu mẫu ${f.so || ""}: ${f.ten || ""}`,
          dieu: "",
          excerpt: `${f.phu_luc || ""} ${f.phu_luc_ten || ""} — ${f.trich || ""}`.trim(),
          doc: f.k ? docMap.get(f.k) || null : null,
        },
        `bieu mau ${f.so || ""} ${f.ten || ""} ${code}`,
        `${f.phu_luc_ten || ""} ${f.trich || ""}`,
        code
      );
    }

    const totalLen = entries.reduce((acc, e) => acc + e.dl, 0);
    const avgdl = totalLen / Math.max(1, entries.length);

    // Tạo bảng tra nhanh số hiệu văn bản (115/2026, 118, 114, 96, 47/2026...)
    const byExactCode = new Map();
    const byShortCode = new Map();
    const byNumOnly = new Map();
    for (const d of docs) {
      const core = unaccent(String(d.so || "").split(/\s+/)[0]);
      if (!core) continue;
      byExactCode.set(core, d);
      const mShort = core.match(/^(\d+(?:\.\d+)?\/\d{4})/);
      if (mShort && !byShortCode.has(mShort[1])) byShortCode.set(mShort[1], d);
      const mNum = core.match(/^(\d+)/);
      if (mNum) {
        if (!byNumOnly.has(mNum[1])) byNumOnly.set(mNum[1], []);
        byNumOnly.get(mNum[1]).push(d);
      }
    }

    _index = {
      docs,
      docMap,
      entries,
      df,
      N: Math.max(1, entries.length),
      avgdl,
      byExactCode,
      byShortCode,
      byNumOnly,
      footnotesByDoc: articles.footnotes_by_doc || {},
      articlesByDoc: articles.by_doc || {},
    };
    return _index;
  }

  /* -------------------- 2. ENTITY & INTENT DETECTION -------------------- */
  function extractMentionedDocs(query, idx) {
    const found = [];
    const seen = new Set();
    const addDoc = (d) => {
      if (d && !seen.has(d.key)) {
        seen.add(d.key);
        found.push(d);
      }
    };

    const qNorm = unaccent(query);

    // 1. Dò số hiệu đầy đủ hoặc số/năm (VD: 115/2026/NĐ-CP, 114/2018, 47/2026)
    DOC_CODE_RE.lastIndex = 0;
    let m;
    while ((m = DOC_CODE_RE.exec(query)) !== null) {
      const c = unaccent(m[1]);
      if (idx.byExactCode.has(c)) addDoc(idx.byExactCode.get(c));
      else {
        const s = c.split("/").slice(0, 2).join("/");
        if (idx.byShortCode.has(s)) addDoc(idx.byShortCode.get(s));
      }
    }

    // 2. Dò viết tắt kiểu "NĐ 115", "NĐ 96", "VBHN 118", "NĐ 114", "Luật 47", "TT 05"
    SHORT_CODE_RE.lastIndex = 0;
    while ((m = SHORT_CODE_RE.exec(qNorm)) !== null) {
      const rawPrefix = m[0];
      const num = m[1];
      const yr = m[2] || "";
      if (yr && idx.byShortCode.has(`${num}/${yr}`)) {
        addDoc(idx.byShortCode.get(`${num}/${yr}`));
        continue;
      }
      const cands = idx.byNumOnly.get(num) || [];
      if (!cands.length) continue;
      // Lọc theo loại văn bản nếu có prefix rõ ràng
      const wantVbhn = /\bvbhn\b/.test(rawPrefix);
      const wantNd = /\b(nd|nghi dinh)\b/.test(rawPrefix);
      const wantTt = /\b(tt|thong tu)\b/.test(rawPrefix);
      const wantLuat = /\bluat\b/.test(rawPrefix);
      const filtered = cands.filter((d) => {
        const loai = unaccent(`${d.loai || ""} ${d.so || ""}`);
        if (wantVbhn) return d.is_consolidated || loai.includes("vbhn");
        if (wantNd) return loai.includes("nd-cp") || loai.includes("nghi dinh");
        if (wantTt) return loai.includes("tt-") || loai.includes("thong tu");
        if (wantLuat) return loai.includes("luat") || loai.includes("qh");
        return true;
      });
      const pickList = filtered.length ? filtered : cands;
      // Ưu tiên văn bản mới nhất
      pickList.sort((a, b) => String(b.ngay_ban_hanh || "").localeCompare(String(a.ngay_ban_hanh || "")));
      addDoc(pickList[0]);
    }

    // 3. Tên luật quen thuộc không ghi số
    if (/luat dat dai 2026/.test(qNorm)) addDoc(idx.docMap.get("luat-47-2026-qh16"));
    else if (/luat dat dai 2024/.test(qNorm)) addDoc(idx.docMap.get("luat-31-2024-qh15"));
    if (/luat thuy loi/.test(qNorm)) addDoc(idx.docMap.get("luat-08-2017-qh14"));

    return found;
  }

  function getDocStatus(doc) {
    if (!doc) return { code: "active", label: "Đang hiệu lực" };
    if (global.STPL_APP && typeof global.STPL_APP.computeStatus === "function") {
      return global.STPL_APP.computeStatus(doc);
    }
    return { code: doc.is_consolidated ? "vbhn" : "active", label: doc.is_consolidated ? "Văn bản hợp nhất" : "Đang hiệu lực" };
  }

  function getTodayIso() {
    if (global.STPL_APP && typeof global.STPL_APP.getRefDate === "function") {
      return global.STPL_APP.getRefDate();
    }
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function fmtDateVn(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "—";
    const [y, m, d] = iso.split("-");
    return `${d}/${m}/${y}`;
  }

  function diffDays(fromIso, toIso) {
    const a = new Date(fromIso + "T00:00:00Z");
    const b = new Date(toIso + "T00:00:00Z");
    return Math.round((b - a) / 86400000);
  }

  function buildSnippet(text, queryTokens, maxLen = 320) {
    const clean = cleanFn(text).replace(/\s+/g, " ").trim();
    if (clean.length <= maxLen) return clean;
    const norm = unaccent(clean);
    let bestPos = 0;
    let bestHits = -1;
    const step = 80;
    for (let pos = 0; pos < clean.length; pos += step) {
      const win = norm.slice(pos, pos + maxLen);
      let hits = 0;
      for (const t of queryTokens) {
        if (win.includes(t)) hits++;
      }
      if (hits > bestHits) {
        bestHits = hits;
        bestPos = pos;
      }
    }
    const start = bestPos > 0 ? Math.max(0, clean.lastIndexOf(" ", bestPos) + 1) : 0;
    const slice = clean.slice(start, start + maxLen).trim();
    return (start > 0 ? "…" : "") + slice + (start + maxLen < clean.length ? "…" : "");
  }

  /* -------------------- 3. BM25 RETRIEVER -------------------- */
  function retrievePassages(query, topK = 6) {
    const idx = buildIndex();
    const qNorm = unaccent(query);
    const baseTokens = tokenize(query);
    const bigrams = buildBigrams(baseTokens);
    const mentionedDocs = extractMentionedDocs(query, idx);
    const mentionedKeys = new Set(mentionedDocs.map((d) => d.key));
    const mArt = qNorm.match(ART_NUM_RE);
    const askedDieu = mArt ? mArt[1].toLowerCase() : "";
    const askingCompare = /(so sanh|thay the|sua doi|bo sung|khac gi|thay gi|cu|moi)/.test(qNorm);

    // Mở rộng từ đồng nghĩa có trọng số thấp hơn từ gốc
    const queryWeights = new Map();
    for (const t of baseTokens) queryWeights.set(t, (queryWeights.get(t) || 0) + 1.0);
    for (const b of bigrams) queryWeights.set(b, (queryWeights.get(b) || 0) + 1.25);

    for (const [triggers, expansions] of SYNONYMS) {
      if (triggers.some((tr) => qNorm.includes(tr))) {
        for (const exp of expansions) {
          for (const et of tokenize(exp)) {
            if (!queryWeights.has(et)) queryWeights.set(et, 0.45);
          }
        }
      }
    }

    const k1 = 1.4;
    const b = 0.65;
    const scored = [];

    for (const e of idx.entries) {
      let score = 0;
      for (const [term, qW] of queryWeights.entries()) {
        const tf = e.tf.get(term);
        if (!tf) continue;
        const df = idx.df.get(term) || 1;
        const idf = Math.log(1 + (idx.N - df + 0.5) / (df + 0.5));
        score += qW * idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * e.dl) / idx.avgdl)));
      }

      // Boost mạnh khi khớp đúng văn bản & đúng số Điều được hỏi
      if (mentionedKeys.has(e.docKey)) {
        score += e.kind === "article" ? 26.0 : e.kind === "footnote" && askingCompare ? 24.0 : 20.0;
        if (askedDieu && e.kind === "article" && e.dieu.toLowerCase() === askedDieu) {
          score += 36.0;
        }
      } else if (askedDieu && e.kind === "article" && e.dieu.toLowerCase() === askedDieu && score > 2) {
        score += 5.0;
      }

      if (score <= 0.6) continue;

      // Điều chỉnh nhẹ theo trạng thái hiệu lực (trừ khi user hỏi đích danh văn bản cũ)
      const st = getDocStatus(e.doc);
      if (!mentionedKeys.has(e.docKey) && !askingCompare) {
        if (st.code === "active" || st.code === "vbhn") score *= 1.18;
        else if (st.code === "expired") score *= 0.8;
      }

      // Ưu tiên toàn văn điều luật hơn tóm tắt khi điểm gần nhau
      if (e.kind === "article") score *= 1.12;

      scored.push({ entry: e, score, status: st });
    }

    scored.sort((a, b) => b.score - a.score);

    // Đa dạng hóa kết quả (không quá 3 điều cùng 1 văn bản trừ khi user chỉ hỏi 1 văn bản)
    const maxPerDoc = mentionedKeys.size === 1 ? 4 : 2;
    const perDocCount = new Map();
    const picked = [];
    for (const item of scored) {
      const dk = item.entry.docKey || item.entry.so;
      const cnt = perDocCount.get(dk) || 0;
      if (cnt >= maxPerDoc && picked.length >= 2) continue;
      perDocCount.set(dk, cnt + 1);
      picked.push({
        kind: item.entry.kind,
        docKey: item.entry.docKey,
        so: item.entry.so,
        title: item.entry.title,
        dieu: item.entry.dieu,
        statusLabel: item.status.label,
        statusCode: item.status.code,
        ngayHieuLuc: item.entry.doc?.ngay_hieu_luc || "",
        excerpt: buildSnippet(item.entry.excerpt, baseTokens, 360),
        fullExcerpt: cleanFn(item.entry.excerpt).slice(0, 900),
        score: Number(item.score.toFixed(2)),
      });
      if (picked.length >= topK) break;
    }

    return { passages: picked, mentionedDocs, baseTokens, askedDieu };
  }

  /* -------------------- 4. DETERMINISTIC INTENT ROUTER (TẦNG 1 — 0% HALLUCINATION) -------------------- */
  function runDeterministicIntents(query, idx, mentionedDocs) {
    const qNorm = unaccent(query);
    const todayIso = getTodayIso();
    const blocks = [];
    const actions = [];

    // INTENT A: Phân loại đập & chu kỳ kiểm định an toàn đập (VBHN 118/2026 / NĐ 114/2018 + NĐ 402/2026)
    const mHeight = qNorm.match(/(?:dap|chieu cao)[^\d]{0,18}(\d+(?:[.,]\d+)?)\s*m\b/);
    const mVolMil = qNorm.match(/(?:dung tich|ho chua)[^\d]{0,18}(\d+(?:[.,]\d+)?)\s*(?:trieu|tr)\s*m/);
    const mVolRaw = !mVolMil && qNorm.match(/(?:dung tich|ho chua)[^\d]{0,18}(\d[\d.,]*)\s*m3/);
    if ((mHeight || mVolMil || mVolRaw) && /(dap|ho chua|kiem dinh|phan loai)/.test(qNorm)) {
      const H = mHeight ? parseFloat(mHeight[1].replace(",", ".")) : 0;
      let V = 0;
      if (mVolMil) V = parseFloat(mVolMil[1].replace(",", ".")) * 1_000_000;
      else if (mVolRaw) V = parseFloat(mVolRaw[1].replace(/\./g, "").replace(",", "."));

      let cls = "Đập, hồ chứa nhỏ";
      let cycle = "Kiểm định khi có dấu hiệu hư hỏng, xuống cấp hoặc trước khi sửa chữa/nâng cấp";
      if (H >= 100 || V >= 1_000_000_000) {
        cls = "Đập, hồ chứa quan trọng đặc biệt";
        cycle = "Định kỳ không quá 05 năm một lần (kể từ ngày kiểm định lần gần nhất)";
      } else if (H >= 15 || V >= 3_000_000) {
        cls = "Đập, hồ chứa lớn";
        cycle = "Định kỳ không quá 05 năm một lần";
      } else if (H >= 10 || V >= 500_000) {
        cls = "Đập, hồ chứa vừa";
        cycle = "Định kỳ không quá 07 năm một lần";
      }

      const paramDesc = [H ? `chiều cao H = ${H} m` : "", V ? `dung tích V = ${V.toLocaleString("vi-VN")} m³` : ""].filter(Boolean).join(", ");
      blocks.push(
        `• **Kết quả tính nhanh (${paramDesc}):** thuộc nhóm **${cls}**.\n` +
        `• **Chu kỳ kiểm định an toàn đập:** **${cycle}**.\n` +
        `• **Căn cứ pháp lý:** Điều 3 & Điều 18 **118/2026/VBHN-NĐ-BNNMT** (hợp nhất NĐ 114/2018/NĐ-CP và NĐ 402/2026/NĐ-CP, hiệu lực 20/12/2026).`
      );
      actions.push({ type: "advisor", label: "🧮 Mở công cụ Kiểm định đập" });
      actions.push({ type: "doc", key: "118-2026-vbhn-nd-bnnmt", label: "📄 Mở VBHN 118/2026" });
    }

    // INTENT B: So sánh / Thay thế / Sửa đổi giữa 2 văn bản
    const isCompareAsk = /(so sanh|thay the|thay gi|sua doi gi|sua gi|bo sung gi|khac gi|hop nhat)/.test(qNorm);
    if (isCompareAsk && mentionedDocs.length >= 1) {
      let oldDoc = null;
      let newDoc = null;
      if (mentionedDocs.length >= 2) {
        const sorted = [...mentionedDocs].sort((a, b) => String(a.ngay_ban_hanh || "").localeCompare(String(b.ngay_ban_hanh || "")));
        oldDoc = sorted[0];
        newDoc = sorted[sorted.length - 1];
      } else {
        const d = mentionedDocs[0];
        if (Array.isArray(d.bi_thay_the_boi) && d.bi_thay_the_boi[0]?.key) {
          oldDoc = d;
          newDoc = idx.docMap.get(d.bi_thay_the_boi[0].key);
        } else if (Array.isArray(d.duoc_hop_nhat_tai) && d.duoc_hop_nhat_tai[0]?.key) {
          oldDoc = d;
          newDoc = idx.docMap.get(d.duoc_hop_nhat_tai[0].key);
        } else if (Array.isArray(d.quan_he) && d.quan_he[0]?.doi_tuong) {
          newDoc = d;
          oldDoc = idx.docMap.get(d.quan_he[0].doi_tuong);
        }
      }

      if (oldDoc && newDoc && oldDoc.key !== newDoc.key) {
        const oldSt = getDocStatus(oldDoc);
        const newSt = getDocStatus(newDoc);
        const fnCnt = Object.keys(idx.footnotesByDoc[newDoc.key] || {}).length;
        const relNote = (newDoc.quan_he || [])
          .filter((r) => r.doi_tuong === oldDoc.key)
          .map((r) => r.can_cu)
          .filter(Boolean)
          .join("; ");
        let msg =
          `• **Đối chiếu trực tiếp:** **${oldDoc.so}** (${oldSt.label}) → **${newDoc.so}** (${newSt.label}, hiệu lực **${fmtDateVn(newDoc.ngay_hieu_luc)}**).\n`;
        if (relNote) msg += `• **Quan hệ pháp lý:** ${relNote}.\n`;
        if (newDoc.tom_tat) msg += `• **Điểm thay đổi trọng tâm:** ${newDoc.tom_tat}\n`;
        if (newDoc.chuyen_tiep) msg += `• **Quy định chuyển tiếp:** ${newDoc.chuyen_tiep}\n`;
        if (fnCnt > 0) msg += `• **Chú thích hợp nhất đã bóc tách:** **${fnCnt} vị trí** sửa đổi/thay thế cụm từ & điều khoản đã bôi vàng sẵn trong tab Toàn văn Điều luật.`;
        blocks.push(msg.trim());
        actions.push({ type: "compare", oldKey: oldDoc.key, newKey: newDoc.key, label: `⚖️ So sánh ${oldDoc.so} ↔ ${newDoc.so}` });
      }
    }

    // INTENT C: Hỏi mốc hiệu lực / đếm ngược ngày
    if (/(khi nao|ngay nao|hieu luc|con bao nhieu ngay|het hieu luc|moc 2027|ap dung)/.test(qNorm) && mentionedDocs.length >= 1) {
      const lines = mentionedDocs.slice(0, 3).map((d) => {
        const st = getDocStatus(d);
        let extra = "";
        if (d.ngay_hieu_luc && d.ngay_hieu_luc > todayIso) {
          extra = ` (còn **${diffDays(todayIso, d.ngay_hieu_luc)} ngày** tính từ ${fmtDateVn(todayIso)})`;
        } else if (d.het_hieu_luc) {
          extra = ` · hết hiệu lực: **${fmtDateVn(d.het_hieu_luc)}**`;
        }
        return `• **${d.so}**: trạng thái **${st.label}** · ban hành ${fmtDateVn(d.ngay_ban_hanh)} · hiệu lực **${fmtDateVn(d.ngay_hieu_luc)}**${extra}.`;
      });
      blocks.push(lines.join("\n"));
    }

    // INTENT D: Gợi ý mở công cụ tính chuyên ngành nếu khớp chủ đề
    if (/(hanh lang bao ve|pham vi bao ve|cam moc)/.test(qNorm) && !actions.some((a) => a.type === "advisor")) {
      actions.push({ type: "advisor", label: "🧮 Mở công cụ Hành lang bảo vệ" });
    } else if (/(gia thuy loi|thuy loi phi|dich vu cong ich|ho tro tien)/.test(qNorm) && !actions.some((a) => a.type === "advisor")) {
      actions.push({ type: "advisor", label: "🧮 Mở công cụ Giá thủy lợi (NĐ 115)" });
    } else if (/(xu phat|phat tien|vphc|lan chiem)/.test(qNorm) && !actions.some((a) => a.type === "advisor")) {
      actions.push({ type: "advisor", label: "🧮 Mở công cụ Tra cứu xử phạt VPHC" });
    } else if (/(tien su dung dat|chuyen muc dich|bang gia dat|le phi truoc ba)/.test(qNorm) && !actions.some((a) => a.type === "advisor")) {
      actions.push({ type: "advisor", label: "🧮 Mở công cụ Tính tiền sử dụng đất" });
    }

    return { blocks, actions };
  }

  /* -------------------- 5. TIER 1 LOCAL ANSWER ENGINE -------------------- */
  function answerLocal(query) {
    const idx = buildIndex();
    const { passages, mentionedDocs } = retrievePassages(query, 6);
    const { blocks, actions } = runDeterministicIntents(query, idx, mentionedDocs);

    if (!blocks.length && !passages.length) {
      return {
        tier: 1,
        modeLabel: "📴 Tra cứu nội bộ (Offline)",
        answerText:
          "Chưa tìm thấy điều khoản khớp trực tiếp trong kho 135 văn bản & 896 điều luật. Hãy thử ghi rõ số hiệu (VD: **115/2026**, **118/2026**, **47/2026**, **123/2024**) hoặc từ khóa nghiệp vụ (VD: **kiểm định đập**, **hành lang bảo vệ**, **giá thủy lợi**, **thu hồi đất**).",
        citations: [],
        actions: [],
        passages: [],
      };
    }

    const parts = [];
    if (blocks.length) {
      parts.push(blocks.join("\n\n"));
    }

    if (passages.length) {
      const topShow = passages.slice(0, blocks.length ? 3 : 4);
      const listLines = topShow.map((p, i) => {
        const ref = p.dieu ? `**${p.so} — Điều ${p.dieu}**` : `**${p.so}**`;
        const sub = p.dieu ? ` (${p.title.replace(/^Điều\s+\d+[a-z]?\.\s*/i, "")})` : ` — ${p.title}`;
        return `${i + 1}. ${ref}${sub} *[${p.statusLabel}]*:\n   ${p.excerpt}`;
      });
      parts.push((blocks.length ? "**Trích đoạn căn cứ liên quan trong kho:**\n" : "**Kết quả tra cứu trực tiếp từ kho văn bản chuẩn hóa:**\n") + listLines.join("\n"));
    }

    const seenCite = new Set();
    const citations = [];
    for (const p of passages) {
      const ck = `${p.docKey}|${p.dieu}`;
      if (!p.docKey || seenCite.has(ck)) continue;
      seenCite.add(ck);
      citations.push({
        docKey: p.docKey,
        so: p.so,
        dieu: p.dieu,
        label: p.dieu ? `${p.so} · Điều ${p.dieu}` : p.so,
        statusCode: p.statusCode,
      });
      if (citations.length >= 5) break;
    }

    return {
      tier: 1,
      modeLabel: "📴 Nguồn nội bộ (Offline · 0% bịa điều luật)",
      answerText: parts.join("\n\n"),
      citations,
      actions,
      passages,
    };
  }

  /* -------------------- 6. TIER 2 HYBRID AI RAG (/api/chat) -------------------- */
  async function answerHybridAI(query, history) {
    const localRes = answerLocal(query);
    if (!localRes.passages.length && !localRes.actions.length) {
      return localRes;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return { ...localRes, fallbackNote: "Đang Offline — tự động dùng kết quả tra cứu cục bộ (Tầng 1)." };
    }
    if (typeof location !== "undefined" && location.protocol === "file:") {
      return { ...localRes, fallbackNote: "Đang mở file cục bộ — dùng Tầng 1 Offline." };
    }

    try {
      const payload = {
        question: String(query || "").slice(0, 500),
        refDate: getTodayIso(),
        passages: localRes.passages.slice(0, 6).map((p) => ({
          docKey: p.docKey,
          so: p.so,
          title: p.title,
          dieu: p.dieu,
          statusLabel: p.statusLabel,
          ngayHieuLuc: p.ngayHieuLuc,
          excerpt: p.fullExcerpt,
        })),
        history: (history || []).slice(-4).map((h) => ({
          role: h.role === "user" ? "user" : "assistant",
          text: String(h.text || "").slice(0, 350),
        })),
      };

      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 16000);
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: ctrl.signal,
      });
      clearTimeout(timer);

      const data = await res.json().catch(() => null);
      if (!res.ok || !data || !data.ok || !data.answer) {
        const note =
          data && data.code === "AI_NOT_CONFIGURED"
            ? "Tầng 2 AI chưa gắn GEMINI_API_KEY trên Vercel — đang trả lời bằng Tầng 1 nội bộ (0% bịa điều luật)."
            : data && data.error
            ? `${data.error} — tự động chuyển sang Tầng 1 nội bộ.`
            : "Tầng 2 AI tạm không phản hồi — tự động dùng Tầng 1 nội bộ.";
        return { ...localRes, fallbackNote: note };
      }

      return {
        tier: 2,
        modeLabel: `✨ Hybrid AI RAG (${data.model || "Gemini"} · bám ${payload.passages.length} trích đoạn gốc)`,
        answerText: data.answer,
        citations: localRes.citations,
        actions: localRes.actions,
        passages: localRes.passages,
      };
    } catch {
      return {
        ...localRes,
        fallbackNote: "Không kết nối được /api/chat — tự động dùng Tầng 1 nội bộ.",
      };
    }
  }

  /* -------------------- 7. SAFE MARKDOWN-LITE FORMATTER (100% XSS-SAFE) -------------------- */
  function formatAnswerHtml(rawText) {
    const safe = esc(rawText);
    return safe
      .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*\n]+)\*/g, "<em>$1</em>")
      .replace(/\n/g, "<br>");
  }

  /* -------------------- 8. FLOATING CHATBOT UI WIDGET -------------------- */
  const CHAT_STATE = {
    open: false,
    mode: "local", // "local" (Tầng 1) | "hybrid" (Tầng 2 AI RAG + tự lùi Tầng 1)
    busy: false,
    history: [],
  };

  const STARTER_QUESTIONS = [
    "Đập cao 18m bao lâu phải kiểm định?",
    "NĐ 115/2026 thay thế gì ở NĐ 96/2018?",
    "VBHN 118 sửa đổi gì ở NĐ 114/2018?",
    "Luật Đất đai 2026 khi nào có hiệu lực?",
    "Phạm vi bảo vệ công trình thủy lợi quy định ở đâu?",
  ];

  function scrollChatBottom() {
    const body = document.getElementById("chatMessages");
    if (body) body.scrollTop = body.scrollHeight;
  }

  function appendMessage(role, resObj) {
    const body = document.getElementById("chatMessages");
    if (!body) return;
    const msg = document.createElement("div");
    msg.className = `chat-msg chat-msg-${role}`;

    if (role === "user") {
      msg.innerHTML = `<div class="chat-bubble chat-bubble-user">${esc(resObj.text)}</div>`;
    } else {
      const citesHtml = (resObj.citations || []).length
        ? `<div class="chat-cites">
            ${resObj.citations
              .filter((c) => c.docKey)
              .map(
                (c) =>
                  `<button type="button" class="chat-cite-chip" data-chat-doc="${esc(c.docKey)}" data-chat-dieu="${esc(c.dieu || "")}">📄 ${esc(c.label)}</button>`
              )
              .join("")}
          </div>`
        : "";

      const actionsHtml = (resObj.actions || []).length
        ? `<div class="chat-actions">
            ${resObj.actions
              .map((a) => {
                if (a.type === "compare") {
                  return `<button type="button" class="btn btn-primary btn-sm" data-chat-cmp-old="${esc(a.oldKey)}" data-chat-cmp-new="${esc(a.newKey)}">${esc(a.label)}</button>`;
                }
                if (a.type === "advisor") {
                  return `<button type="button" class="btn btn-gold btn-sm" data-chat-advisor="1">${esc(a.label)}</button>`;
                }
                if (a.type === "doc") {
                  return `<button type="button" class="btn btn-outline btn-sm" data-chat-doc="${esc(a.key)}">${esc(a.label)}</button>`;
                }
                return "";
              })
              .join("")}
          </div>`
        : "";

      const fbHtml = resObj.fallbackNote
        ? `<div class="chat-fallback-note">ℹ️ ${esc(resObj.fallbackNote)}</div>`
        : "";

      msg.innerHTML = `
        <div class="chat-bubble chat-bubble-bot">
          <div class="chat-mode-tag">${esc(resObj.modeLabel || "📴 Nguồn nội bộ")}</div>
          <div class="chat-text">${formatAnswerHtml(resObj.answerText || "")}</div>
          ${fbHtml}
          ${citesHtml}
          ${actionsHtml}
        </div>
      `;

      msg.querySelectorAll("[data-chat-doc]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const dk = btn.dataset.chatDoc;
          const dieu = btn.dataset.chatDieu;
          if (!global.STPL_APP) return;
          if (dieu && typeof global.STPL_APP.openArticleDoc === "function") {
            global.STPL_APP.openArticleDoc(dk);
            toggleChat(false);
          } else if (typeof global.STPL_APP.openDocDrawer === "function") {
            global.STPL_APP.openDocDrawer(dk);
          }
        });
      });

      msg.querySelectorAll("[data-chat-cmp-old]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (global.STPL_APP && typeof global.STPL_APP.openCompare === "function") {
            global.STPL_APP.openCompare(btn.dataset.chatCmpOld, btn.dataset.chatCmpNew);
            toggleChat(false);
          }
        });
      });

      msg.querySelectorAll("[data-chat-advisor]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (global.STPL_APP && typeof global.STPL_APP.setView === "function") {
            global.STPL_APP.setView("advisor");
            toggleChat(false);
          }
        });
      });
    }

    body.appendChild(msg);
    scrollChatBottom();
  }

  function renderWelcome() {
    const body = document.getElementById("chatMessages");
    if (!body) return;
    body.innerHTML = `
      <div class="chat-msg chat-msg-bot">
        <div class="chat-bubble chat-bubble-bot">
          <div class="chat-mode-tag">⚖️ Trợ lý Tra cứu Pháp luật — NT · Ngọc Thuận</div>
          <div class="chat-text">
            Tôi tra cứu trực tiếp trên <strong>135 văn bản, 896 điều luật &amp; 1.049 chú thích VBHN</strong>. Bấm vào câu gợi ý hoặc gõ câu hỏi bên dưới:
          </div>
          <div class="chat-starters">
            ${STARTER_QUESTIONS.map((q) => `<button type="button" class="chat-starter-btn" data-starter="${esc(q)}">${esc(q)}</button>`).join("")}
          </div>
        </div>
      </div>
    `;
    body.querySelectorAll("[data-starter]").forEach((btn) => {
      btn.addEventListener("click", () => handleUserAsk(btn.dataset.starter));
    });
  }

  async function handleUserAsk(rawQ) {
    const q = String(rawQ || "").trim();
    if (!q || CHAT_STATE.busy) return;
    const inp = document.getElementById("chatInput");
    if (inp) inp.value = "";

    appendMessage("user", { text: q });
    CHAT_STATE.history.push({ role: "user", text: q });
    CHAT_STATE.busy = true;

    const sendBtn = document.getElementById("chatSendBtn");
    if (sendBtn) sendBtn.disabled = true;

    let typingEl = null;
    if (CHAT_STATE.mode === "hybrid") {
      const body = document.getElementById("chatMessages");
      typingEl = document.createElement("div");
      typingEl.className = "chat-msg chat-msg-bot";
      typingEl.innerHTML = `<div class="chat-bubble chat-bubble-bot"><span class="chat-typing">✨ Đang đối chiếu điều luật gốc &amp; tổng hợp bằng AI...</span></div>`;
      body?.appendChild(typingEl);
      scrollChatBottom();
    }

    try {
      const res =
        CHAT_STATE.mode === "hybrid"
          ? await answerHybridAI(q, CHAT_STATE.history.slice(0, -1))
          : answerLocal(q);
      if (typingEl) typingEl.remove();
      appendMessage("bot", res);
      CHAT_STATE.history.push({ role: "assistant", text: res.answerText });
    } catch {
      if (typingEl) typingEl.remove();
      const fallback = answerLocal(q);
      appendMessage("bot", fallback);
    } finally {
      CHAT_STATE.busy = false;
      if (sendBtn) sendBtn.disabled = false;
      inp?.focus();
    }
  }

  function updateModeButtons() {
    document.querySelectorAll("[data-chat-mode]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.chatMode === CHAT_STATE.mode);
    });
  }

  function toggleChat(forceState) {
    const panel = document.getElementById("legalChatPanel");
    const fab = document.getElementById("legalChatFab");
    if (!panel || !fab) return;
    const next = typeof forceState === "boolean" ? forceState : !CHAT_STATE.open;
    CHAT_STATE.open = next;
    panel.classList.toggle("open", next);
    panel.setAttribute("aria-hidden", String(!next));
    fab.classList.toggle("active", next);
    if (next) {
      buildIndex();
      setTimeout(() => document.getElementById("chatInput")?.focus(), 80);
    }
  }

  function initChatUI() {
    const fab = document.getElementById("legalChatFab");
    const panel = document.getElementById("legalChatPanel");
    if (!fab || !panel) return;

    renderWelcome();
    updateModeButtons();

    fab.addEventListener("click", () => toggleChat());
    document.getElementById("chatCloseBtn")?.addEventListener("click", () => toggleChat(false));
    document.getElementById("chatClearBtn")?.addEventListener("click", () => {
      CHAT_STATE.history = [];
      renderWelcome();
    });

    document.querySelectorAll("[data-chat-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        CHAT_STATE.mode = btn.dataset.chatMode === "hybrid" ? "hybrid" : "local";
        updateModeButtons();
      });
    });

    document.getElementById("chatForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      handleUserAsk(document.getElementById("chatInput")?.value || "");
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && CHAT_STATE.open) toggleChat(false);
    });
  }

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", initChatUI);
  }

  global.LEGAL_CHATBOT = {
    buildIndex,
    retrievePassages,
    answerLocal,
    answerHybridAI,
    toggleChat,
    formatAnswerHtml,
  };
})(typeof window !== "undefined" ? window : globalThis);
