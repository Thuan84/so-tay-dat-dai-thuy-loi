/* ==========================================================================
   TRỢ LÝ TRA CỨU PHÁP LUẬT HYBRID 2 TẦNG (SỔ TAY PHÁP LUẬT ĐẤT ĐAI & THỦY LỢI)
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

    const baseSet = new Set(baseTokens);
    const bigramSet = new Set(bigrams);
    const hasDomainSignal = mentionedKeys.size > 0 || Boolean(askedDieu) || hasLegalIntentKeyword(qNorm);

    for (const e of idx.entries) {
      let score = 0;
      let matchedBase = 0;
      let matchedBg = 0;
      for (const [term, qW] of queryWeights.entries()) {
        const tf = e.tf.get(term);
        if (!tf) continue;
        if (baseSet.has(term)) matchedBase++;
        if (bigramSet.has(term)) matchedBg++;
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

      scored.push({ entry: e, score, status: st, matchedBase, matchedBg });
    }

    scored.sort((a, b) => b.score - a.score);

    // Chặn nhiễu: nếu câu không chứa tín hiệu pháp lý/chuyên ngành, đòi hỏi khớp mạnh nhiều từ/cụm từ
    if (!scored.length) {
      return { passages: [], mentionedDocs, baseTokens, askedDieu };
    }
    const top = scored[0];
    if (!hasDomainSignal && (top.matchedBg < 1 || top.score < 8.5)) {
      return { passages: [], mentionedDocs, baseTokens, askedDieu };
    }
    if (hasDomainSignal && mentionedKeys.size === 0 && top.score < 2.0) {
      return { passages: [], mentionedDocs, baseTokens, askedDieu };
    }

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

  /* -------------------- 4B. HỘI THOẠI TỰ NHIÊN, NGÀY GIỜ & THỜI TIẾT TRỰC TUYẾN -------------------- */
  const VN_CITIES = [
    { keys: ["ha noi", "hanoi", "hn"], name: "Hà Nội", lat: 21.0285, lon: 105.8542 },
    { keys: ["ho chi minh", "tp hcm", "tphcm", "sai gon", "sg", "hcm"], name: "TP. Hồ Chí Minh", lat: 10.8231, lon: 106.6297 },
    { keys: ["da nang", "danang"], name: "Đà Nẵng", lat: 16.0544, lon: 108.2022 },
    { keys: ["hai phong"], name: "Hải Phòng", lat: 20.8449, lon: 106.6881 },
    { keys: ["can tho"], name: "Cần Thơ", lat: 10.0452, lon: 105.7469 },
    { keys: ["hue", "thua thien hue"], name: "Huế", lat: 16.4637, lon: 107.5909 },
    { keys: ["nha trang", "khanh hoa"], name: "Nha Trang (Khánh Hòa)", lat: 12.2388, lon: 109.1967 },
    { keys: ["da lat", "lam dong"], name: "Đà Lạt (Lâm Đồng)", lat: 11.9404, lon: 108.4583 },
    { keys: ["buon ma thuot", "dak lak"], name: "Buôn Ma Thuột (Đắk Lắk)", lat: 12.6667, lon: 108.05 },
    { keys: ["pleiku", "gia lai"], name: "Pleiku (Gia Lai)", lat: 13.9833, lon: 108.0 },
    { keys: ["thanh hoa"], name: "Thanh Hóa", lat: 19.8067, lon: 105.7852 },
    { keys: ["nghe an", "vinh"], name: "Vinh (Nghệ An)", lat: 18.6796, lon: 105.6813 },
    { keys: ["ha tinh"], name: "Hà Tĩnh", lat: 18.3559, lon: 105.8877 },
    { keys: ["quang binh", "dong hoi"], name: "Quảng Bình", lat: 17.4689, lon: 106.6223 },
    { keys: ["quang tri"], name: "Quảng Trị", lat: 16.8163, lon: 107.1003 },
    { keys: ["quang nam", "tam ky", "hoi an"], name: "Quảng Nam", lat: 15.5736, lon: 108.474 },
    { keys: ["quang ngai"], name: "Quảng Ngãi", lat: 15.1214, lon: 108.8044 },
    { keys: ["binh dinh", "quy nhon"], name: "Quy Nhơn (Bình Định)", lat: 13.782, lon: 109.2197 },
    { keys: ["phu yen", "tuy hoa"], name: "Phú Yên", lat: 13.0955, lon: 109.3209 },
    { keys: ["vung tau", "ba ria"], name: "Vũng Tàu", lat: 10.346, lon: 107.0843 },
    { keys: ["dong nai", "bien hoa"], name: "Đồng Nai", lat: 10.9574, lon: 106.8427 },
    { keys: ["binh duong"], name: "Bình Dương", lat: 10.9804, lon: 106.6519 },
    { keys: ["tay ninh"], name: "Tây Ninh", lat: 11.3352, lon: 106.1099 },
    { keys: ["long an"], name: "Long An", lat: 10.5359, lon: 106.4137 },
    { keys: ["tien giang", "my tho"], name: "Tiền Giang", lat: 10.3601, lon: 106.3599 },
    { keys: ["ben tre"], name: "Bến Tre", lat: 10.2433, lon: 106.3756 },
    { keys: ["an giang", "long xuyen"], name: "An Giang", lat: 10.3864, lon: 105.4352 },
    { keys: ["kien giang", "rach gia", "phu quoc"], name: "Kiên Giang", lat: 10.0125, lon: 105.0809 },
    { keys: ["ca mau"], name: "Cà Mau", lat: 9.1768, lon: 105.1524 },
    { keys: ["quang ninh", "ha long"], name: "Hạ Long (Quảng Ninh)", lat: 20.9599, lon: 107.0425 },
    { keys: ["nam dinh"], name: "Nam Định", lat: 20.4388, lon: 106.1621 },
    { keys: ["thai binh"], name: "Thái Bình", lat: 20.4463, lon: 106.3366 },
    { keys: ["ninh binh"], name: "Ninh Bình", lat: 20.2506, lon: 105.9745 },
    { keys: ["lao cai", "sapa", "sa pa"], name: "Lào Cai", lat: 22.4809, lon: 103.9755 },
    { keys: ["son la"], name: "Sơn La", lat: 21.3256, lon: 103.9188 },
    { keys: ["thai nguyen"], name: "Thái Nguyên", lat: 21.5672, lon: 105.8252 },
  ];

  const WMO_VN = {
    0: "Trời quang, nắng đẹp",
    1: "Ít mây",
    2: "Mây rải rác",
    3: "Nhiều mây",
    45: "Có sương mù",
    48: "Sương mù dày",
    51: "Mưa phùn nhẹ",
    53: "Mưa phùn vừa",
    55: "Mưa phùn dày",
    61: "Mưa nhẹ",
    63: "Mưa vừa",
    65: "Mưa to",
    80: "Mưa rào nhẹ",
    81: "Mưa rào vừa",
    82: "Mưa rào to",
    95: "Có dông",
    96: "Mưa dông kèm gió giật",
    99: "Mưa dông mạnh",
  };

  function getVnDayOfWeek(d) {
    return ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"][d.getDay()];
  }

  function hasLegalIntentKeyword(qNorm) {
    return /\b(luat|nghi dinh|thong tu|quyet dinh|vbhn|hop nhat|dieu \d|khoan \d|dap|ho chua|thuy loi|dat dai|gcn|so do|so hong|kiem dinh|hanh lang|xu phat|vphc|thu hoi|boi thuong|bang gia dat|tien su dung dat|can cu|hieu luc|so sanh|thay the|sua doi|bo sung|bieu mau|cong van|tcvn|du thao)\b/.test(qNorm)
      || /\b\d{1,4}\/\d{4}\b/.test(qNorm);
  }

  function pickCityFromQuery(qNorm) {
    for (const c of VN_CITIES) {
      if (c.keys.some((k) => qNorm.includes(k))) return c;
    }
    return VN_CITIES[0]; // Mặc định Hà Nội
  }

  async function fetchLiveWeatherText(city) {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return `Hiện thiết bị đang ở chế độ **Offline** nên tôi chưa kết nối được dữ liệu thời tiết trực tuyến cho **${city.name}**. Khi có mạng 4G/Wi-Fi, bạn hỏi lại để tôi cập nhật ngay nhiệt độ, lượng mưa và sức gió nhé.`;
    }
    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m&timezone=Asia%2FBangkok`;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 7000);
      const r = await fetch(url, { signal: ctrl.signal });
      clearTimeout(timer);
      const data = await r.json();
      const cur = data?.current;
      if (!cur) throw new Error("No weather data");
      const desc = WMO_VN[cur.weather_code] || "Mây thay đổi";
      const rainNote =
        Number(cur.precipitation || 0) > 0
          ? `Lượng mưa ghi nhận **${cur.precipitation} mm** — lưu ý điều kiện an toàn nếu đi kiểm tra hiện trường công trình.`
          : "Hiện chưa ghi nhận mưa.";
      return (
        `Thời tiết hiện tại tại **${city.name}**:\n` +
        `• **Trạng thái:** ${desc}\n` +
        `• **Nhiệt độ:** **${cur.temperature_2m}°C** · **Độ ẩm:** **${cur.relative_humidity_2m}%**\n` +
        `• **Gió:** **${cur.wind_speed_10m} km/h** · **Mưa:** ${rainNote}\n` +
        `*(Bạn có thể hỏi kèm tên tỉnh/thành khác, VD: "thời tiết Đà Nẵng", "thời tiết Cần Thơ"...)*`
      );
    } catch {
      return `Hiện tại tôi tạm chưa lấy được số liệu thời tiết trực tuyến cho **${city.name}** do mạng chập chờn. Bạn thử hỏi lại sau giây lát hoặc tra cứu pháp luật Đất đai & Thủy lợi ngay nhé.`;
    }
  }

  function matchSmallTalkOrUtility(query) {
    const qNorm = unaccent(query).replace(/[!?,.;:~]+/g, " ").replace(/\s+/g, " ").trim();
    if (!qNorm) return null;

    // 1. Thời tiết (hỗ trợ cả câu có kèm tên tỉnh thành)
    if (/(thoi tiet|nhiet do|du bao thoi tiet|troi nang|troi mua|co mua khong|hom nay nang|hom nay mua|troi nong|troi lanh)/.test(qNorm) && !hasLegalIntentKeyword(qNorm)) {
      const city = pickCityFromQuery(qNorm);
      return {
        kind: "weather",
        city,
        modeLabel: "🌤️ Trợ lý Thời tiết & Hiện trường",
      };
    }

    // 2. Hỏi ngày giờ, thứ hôm nay
    if (/(hom nay ngay may|ngay may|may gio|thu may|ngay bao nhieu|bay gio la may gio|ngay gio hom nay|hom nay la thu|hom nay la ngay|gio hien tai)/.test(qNorm) && !hasLegalIntentKeyword(qNorm)) {
      const now = new Date();
      const dow = getVnDayOfWeek(now);
      const dd = String(now.getDate()).padStart(2, "0");
      const mm = String(now.getMonth() + 1).padStart(2, "0");
      const yyyy = now.getFullYear();
      const hh = String(now.getHours()).padStart(2, "0");
      const mi = String(now.getMinutes()).padStart(2, "0");
      const todayIso = `${yyyy}-${mm}-${dd}`;
      const d2027 = diffDays(todayIso, "2027-01-01");
      const dLand = diffDays(todayIso, "2027-07-01");
      const extra =
        dLand > 0
          ? `\n• **Mốc pháp lý sắp tới:** ${d2027 > 0 ? `còn **${d2027} ngày** tới Bảng giá đất 01/01/2027 · ` : ""}còn **${dLand} ngày** tới Luật Đất đai 2026 (01/07/2027).`
          : "";
      return {
        kind: "instant",
        tier: 1,
        modeLabel: "🕒 Trợ lý Sổ tay Pháp luật",
        answerText: `Hôm nay là **${dow}, ngày ${dd}/${mm}/${yyyy}** — hiện tại là **${hh}:${mi}**.${extra}\nBạn cần tra cứu văn bản hay tính toán nghiệp vụ nào hôm nay?`,
        citations: [],
        actions: [],
        passages: [],
      };
    }

    // Nếu đã chứa từ khóa pháp lý rõ ràng thì không chặn bởi chào hỏi xã giao
    if (hasLegalIntentKeyword(qNorm)) return null;

    // 3. Chào hỏi tự nhiên theo khung giờ
    if (/^(?:xin\s+)?(?:chao|hello|hi|hey|alo|helo|chao ban|chao ad|chao em|chao anh|chao chi|chao bot|chao tro ly|chao buoi sang|chao buoi trua|chao buoi chieu|chao buoi toi|ban oi|em oi|anh oi|ad oi|good morning|good afternoon|good evening)(?:\s+(?:ban|em|anh|chi|nhe|nha|a|oi|tro ly|bot))?$/.test(qNorm)) {
      const h = new Date().getHours();
      const period = h < 11 ? "buổi sáng" : h < 14 ? "buổi trưa" : h < 18 ? "buổi chiều" : "buổi tối";
      return {
        kind: "instant",
        tier: 1,
        modeLabel: "💬 Trợ lý Sổ tay Pháp luật",
        answerText:
          `Chào bạn, chúc bạn **${period}** làm việc hiệu quả!\n` +
          `Tôi là **Trợ lý Sổ tay Pháp luật Đất đai & Thủy lợi**. Bạn có thể hỏi tôi tự nhiên về:\n` +
          `• **Tra cứu điều luật & VBHN** (VD: *VBHN 118 sửa gì ở NĐ 114?*, *Điều 15 NĐ 115/2026*)\n` +
          `• **Tính nhanh nghiệp vụ** (VD: *Đập cao 18m bao lâu kiểm định?*, *Giá thủy lợi*, *Xử phạt VPHC*)\n` +
          `• **Tiện ích nhanh** (ngày giờ hôm nay, thời tiết đi hiện trường các tỉnh/thành).`,
        citations: [],
        actions: [],
        passages: [],
      };
    }

    // 4. Hỏi thăm sức khỏe / có đó không / đang làm gì
    if (/^(?:ban khoe khong|khoe khong|ban co khoe khong|co do khong|ban o do khong|dang lam gi|ban dang lam gi|an com chua|met khong)/.test(qNorm)) {
      return {
        kind: "instant",
        tier: 1,
        modeLabel: "💬 Trợ lý Sổ tay Pháp luật",
        answerText: "Tôi luôn sẵn sàng 24/7 và hoạt động rất ổn định! Bạn đang cần tra cứu hồ sơ Đất đai, Thủy lợi hay kiểm tra mốc hiệu lực văn bản nào?",
        citations: [],
        actions: [],
        passages: [],
      };
    }

    // 5. Hỏi danh tính / khả năng / liên hệ
    if (/(ban la ai|ban ten gi|ten ban la gi|ban lam duoc gi|giup duoc gi|chuc nang cua ban|ai tao ra ban|lien he)/.test(qNorm)) {
      return {
        kind: "instant",
        tier: 1,
        modeLabel: "💬 Trợ lý Sổ tay Pháp luật",
        answerText:
          `Tôi là **Trợ lý Tra cứu Pháp luật** thuộc hệ thống **Sổ tay Pháp luật Đất đai & Thủy lợi**.\n` +
          `• **Tra cứu tức thì** trên 135 văn bản, 896 điều luật toàn văn & 1.049 chú thích sửa đổi VBHN.\n` +
          `• **So sánh văn bản cũ ↔ mới** và định tuyến mở trực tiếp 5 công cụ tính nghiệp vụ.\n` +
          `• **Hỗ trợ hiện trường:** chạy được cả khi Offline, xem ngày giờ và thời tiết các tỉnh/thành.`,
        citations: [],
        actions: [],
        passages: [],
      };
    }

    // 6. Cảm ơn / khen ngợi / xác nhận ngắn
    if (/^(?:cam on|thank|thanks|tks|cam on ban|cam on nhieu|hay qua|tot qua|gioi qua|tuyet voi|chuan qua|ok|oke|okay|duoc roi|hieu roi|ro roi|da ro)(?:\s+(?:ban|nhieu|nhe|nha|a))?$/.test(qNorm)) {
      return {
        kind: "instant",
        tier: 1,
        modeLabel: "💬 Trợ lý Sổ tay Pháp luật",
        answerText: "Không có gì ạ! Khi nào cần tra cứu thêm điều luật, so sánh văn bản hoặc kiểm tra thời tiết đi hiện trường, bạn cứ nhắn cho tôi nhé.",
        citations: [],
        actions: [],
        passages: [],
      };
    }

    // 7. Tạm biệt / chúc ngủ ngon
    if (/^(?:tam biet|bye|goodbye|hen gap lai|ngu ngon|chuc ngu ngon|nghi thoi)(?:\s+(?:ban|nhe|nha))?$/.test(qNorm)) {
      return {
        kind: "instant",
        tier: 1,
        modeLabel: "💬 Trợ lý Sổ tay Pháp luật",
        answerText: "Tạm biệt bạn! Chúc bạn có thời gian nghỉ ngơi thật tốt, hẹn gặp lại khi bạn cần tra cứu nhé.",
        citations: [],
        actions: [],
        passages: [],
      };
    }

    return null;
  }

  /* -------------------- 5. TIER 1 LOCAL ANSWER ENGINE -------------------- */
  function answerLocal(query) {
    const small = matchSmallTalkOrUtility(query);
    if (small && small.kind === "instant") {
      return small;
    }

    const idx = buildIndex();
    const { passages, mentionedDocs } = retrievePassages(query, 6);
    const { blocks, actions } = runDeterministicIntents(query, idx, mentionedDocs);

    if (!blocks.length && !passages.length) {
      return {
        tier: 1,
        isUnmatched: true,
        modeLabel: "💬 Trợ lý Sổ tay Pháp luật",
        answerText:
          "Tôi chưa nhận diện rõ nội dung bạn đang cần tìm. Bạn có thể hỏi tự nhiên về:\n" +
          "• **Pháp luật Đất đai & Thủy lợi** (VD: *NĐ 115/2026 thay gì ở NĐ 96?*, *Đập cao 18m kiểm định mấy năm?*, *Luật Đất đai 2026 hiệu lực khi nào?*)\n" +
          "• **Tiện ích nhanh** (VD: *Hôm nay ngày mấy?*, *Thời tiết Hà Nội hôm nay?*).",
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
      modeLabel: "📴 Trợ lý nội bộ (Offline)",
      answerText: parts.join("\n\n"),
      citations,
      actions,
      passages,
    };
  }

  async function answerLocalAsync(query) {
    const small = matchSmallTalkOrUtility(query);
    if (small && small.kind === "weather") {
      const text = await fetchLiveWeatherText(small.city);
      return {
        tier: 1,
        modeLabel: small.modeLabel,
        answerText: text,
        citations: [],
        actions: [],
        passages: [],
      };
    }
    return answerLocal(query);
  }

  /* -------------------- 6. TIER 2 HYBRID AI RAG (/api/chat — BYOK BẮT BUỘC API KEY) -------------------- */
  const API_KEY_STORAGE = "stpl_nt_gemini_api_key";

  function getStoredApiKey() {
    try {
      return String(global.localStorage?.getItem(API_KEY_STORAGE) || "").trim();
    } catch {
      return "";
    }
  }

  function isValidGeminiKeyFormat(k) {
    return /^AIza[0-9A-Za-z_\-]{20,100}$/.test(String(k || "").trim());
  }

  function saveStoredApiKey(k) {
    const clean = String(k || "").trim();
    if (!isValidGeminiKeyFormat(clean)) return false;
    try {
      global.localStorage?.setItem(API_KEY_STORAGE, clean);
      return true;
    } catch {
      return false;
    }
  }

  function clearStoredApiKey() {
    try {
      global.localStorage?.removeItem(API_KEY_STORAGE);
    } catch {}
  }

  function maskApiKey(k) {
    const s = String(k || "");
    if (s.length < 12) return "AIza••••";
    return `${s.slice(0, 6)}••••${s.slice(-4)}`;
  }

  async function answerHybridAI(query, history) {
    const apiKey = getStoredApiKey();
    if (!apiKey || !isValidGeminiKeyFormat(apiKey)) {
      return {
        tier: 2,
        blocked: true,
        modeLabel: "🔒 Chưa gắn Gemini API Key",
        answerText:
          "Chế độ **Hybrid AI (RAG)** yêu cầu nhập **Gemini API Key** hợp lệ (`AIza...`) vào ô phía trên rồi bấm **Lưu key** mới sử dụng được.\n" +
          "Hoặc bạn có thể chuyển sang tab **📴 Tra cứu nhanh (Offline)** để tra cứu miễn phí ngay không cần key.",
        citations: [],
        actions: [],
        passages: [],
      };
    }

    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return {
        tier: 2,
        modeLabel: "🔒 Hybrid AI cần kết nối mạng",
        answerText: "Thiết bị đang ở chế độ **Offline** nên không thể gọi Gemini AI. Hãy chuyển sang **📴 Tra cứu nhanh (Offline)** để tra cứu không cần mạng.",
        citations: [],
        actions: [],
        passages: [],
      };
    }
    if (typeof location !== "undefined" && location.protocol === "file:") {
      return {
        tier: 2,
        modeLabel: "🔒 Cần mở qua HTTPS",
        answerText: "Chế độ **Hybrid AI (RAG)** chỉ hoạt động khi mở trên trang web HTTPS (`so-tay-dat-dai-thuy-loi.vercel.app`) hoặc trong ứng dụng APK.",
        citations: [],
        actions: [],
        passages: [],
      };
    }

    // Nếu người dùng hỏi thời tiết ở chế độ Hybrid AI -> lấy số liệu thời tiết thật luôn
    const small = matchSmallTalkOrUtility(query);
    if (small && small.kind === "weather") {
      return answerLocalAsync(query);
    }

    // Truy xuất Top 6 trích đoạn pháp lý từ kho nội bộ (nếu là câu hỏi pháp lý)
    const { passages } = retrievePassages(query, 6);
    const idx = buildIndex();
    const mentionedDocs = extractMentionedDocs(query, idx);
    const { actions } = runDeterministicIntents(query, idx, mentionedDocs);
    const isGeneral = passages.length === 0;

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

    try {
      const payload = {
        question: String(query || "").slice(0, 500),
        refDate: getTodayIso(),
        isGeneral,
        passages: passages.slice(0, 6).map((p) => ({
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
        headers: {
          "Content-Type": "application/json",
          "X-User-Gemini-Key": apiKey,
        },
        body: JSON.stringify(payload),
        signal: ctrl.signal,
      });
      clearTimeout(timer);

      const data = await res.json().catch(() => null);
      if (!res.ok || !data || !data.ok || !data.answer) {
        const errMsg = data?.error || "Không kết nối được dịch vụ Gemini AI. Vui lòng kiểm tra lại API Key.";
        return {
          tier: 2,
          blocked: true,
          modeLabel: "⚠️ Lỗi Hybrid AI",
          answerText: `**Không thể gọi Gemini AI:** ${errMsg}\nBạn có thể bấm **Đổi key** ở thanh phía trên hoặc chuyển sang **📴 Tra cứu nhanh (Offline)**.`,
          citations: [],
          actions: [],
          passages: [],
        };
      }

      return {
        tier: 2,
        modeLabel: isGeneral
          ? `✨ Hybrid AI (${data.model || "Gemini"})`
          : `✨ Hybrid AI RAG (${data.model || "Gemini"} · bám ${payload.passages.length} trích đoạn gốc)`,
        answerText: data.answer,
        citations,
        actions,
        passages,
      };
    } catch {
      return {
        tier: 2,
        blocked: true,
        modeLabel: "⚠️ Mất kết nối Hybrid AI",
        answerText: "Không kết nối được tới máy chủ `/api/chat`. Hãy kiểm tra mạng hoặc chuyển sang **📴 Tra cứu nhanh (Offline)**.",
        citations: [],
        actions: [],
        passages: [],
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
          <div class="chat-mode-tag">⚖️ Trợ lý Tra cứu Pháp luật</div>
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
    syncHybridLockState();
  }

  async function handleUserAsk(rawQ) {
    const q = String(rawQ || "").trim();
    if (!q || CHAT_STATE.busy) return;
    if (CHAT_STATE.mode === "hybrid" && !isValidGeminiKeyFormat(getStoredApiKey())) {
      syncHybridLockState(true);
      document.getElementById("chatApiKeyInput")?.focus();
      return;
    }
    const inp = document.getElementById("chatInput");
    if (inp) inp.value = "";

    appendMessage("user", { text: q });
    CHAT_STATE.history.push({ role: "user", text: q });
    CHAT_STATE.busy = true;

    const sendBtn = document.getElementById("chatSendBtn");
    if (sendBtn) sendBtn.disabled = true;

    let typingEl = null;
    const isWeatherQuery = matchSmallTalkOrUtility(q)?.kind === "weather";
    if (CHAT_STATE.mode === "hybrid" || isWeatherQuery) {
      const body = document.getElementById("chatMessages");
      typingEl = document.createElement("div");
      typingEl.className = "chat-msg chat-msg-bot";
      typingEl.innerHTML = `<div class="chat-bubble chat-bubble-bot"><span class="chat-typing">${isWeatherQuery ? "🌤️ Đang cập nhật thời tiết trực tuyến..." : "✨ Đang đối chiếu điều luật gốc &amp; tổng hợp bằng AI..."}</span></div>`;
      body?.appendChild(typingEl);
      scrollChatBottom();
    }

    try {
      const res =
        CHAT_STATE.mode === "hybrid"
          ? await answerHybridAI(q, CHAT_STATE.history.slice(0, -1))
          : await answerLocalAsync(q);
      if (typingEl) typingEl.remove();
      appendMessage("bot", res);
      if (!res.blocked) CHAT_STATE.history.push({ role: "assistant", text: res.answerText });
    } catch {
      if (typingEl) typingEl.remove();
      const errRes =
        CHAT_STATE.mode === "hybrid"
          ? { tier: 2, blocked: true, modeLabel: "⚠️ Lỗi kết nối", answerText: "Không thể kết nối dịch vụ AI. Vui lòng thử lại hoặc chuyển sang **📴 Tra cứu nhanh (Offline)**.", citations: [], actions: [], passages: [] }
          : answerLocal(q);
      appendMessage("bot", errRes);
    } finally {
      CHAT_STATE.busy = false;
      syncHybridLockState();
      if (!(CHAT_STATE.mode === "hybrid" && !isValidGeminiKeyFormat(getStoredApiKey()))) {
        inp?.focus();
      }
    }
  }

  function syncHybridLockState(forceShowSetup = false) {
    const keyBar = document.getElementById("chatKeyBar");
    const setupBox = document.getElementById("chatKeySetupBox");
    const savedBox = document.getElementById("chatKeySavedBox");
    const maskEl = document.getElementById("chatKeyMaskText");
    const inp = document.getElementById("chatInput");
    const sendBtn = document.getElementById("chatSendBtn");

    const isHybrid = CHAT_STATE.mode === "hybrid";
    const storedKey = getStoredApiKey();
    const hasKey = isValidGeminiKeyFormat(storedKey);
    const locked = isHybrid && !hasKey;

    if (keyBar) keyBar.hidden = !isHybrid;
    if (setupBox) setupBox.hidden = !isHybrid || (hasKey && !forceShowSetup);
    if (savedBox) savedBox.hidden = !isHybrid || !hasKey || forceShowSetup;
    if (maskEl && hasKey) maskEl.textContent = `🔑 Đã lưu API Key (${maskApiKey(storedKey)})`;

    if (inp) {
      inp.disabled = locked;
      inp.placeholder = locked
        ? "🔒 Nhập & lưu Gemini API Key phía trên để mở khóa Hybrid AI..."
        : "Hỏi điều luật, đập hồ chứa, NĐ 115, VBHN 118...";
    }
    if (sendBtn && !CHAT_STATE.busy) sendBtn.disabled = locked;
    document.querySelectorAll(".chat-starter-btn").forEach((b) => {
      b.disabled = locked;
    });
  }

  function updateModeButtons() {
    document.querySelectorAll("[data-chat-mode]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.chatMode === CHAT_STATE.mode);
    });
    syncHybridLockState();
  }

  function isMobileViewport() {
    return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(max-width: 768px)").matches;
  }

  function toggleChat(forceState) {
    const panel = document.getElementById("legalChatPanel");
    const fab = document.getElementById("legalChatFab");
    if (!panel || !fab) return;
    const next = typeof forceState === "boolean" ? forceState : !CHAT_STATE.open;
    if (next && isMobileViewport()) return;
    CHAT_STATE.open = next;
    panel.classList.toggle("open", next);
    panel.setAttribute("aria-hidden", String(!next));
    fab.classList.toggle("active", next);
    if (next) {
      buildIndex();
      syncHybridLockState();
      setTimeout(() => {
        const locked = CHAT_STATE.mode === "hybrid" && !isValidGeminiKeyFormat(getStoredApiKey());
        document.getElementById(locked ? "chatApiKeyInput" : "chatInput")?.focus();
      }, 80);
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
        if (CHAT_STATE.mode === "hybrid" && !isValidGeminiKeyFormat(getStoredApiKey())) {
          setTimeout(() => document.getElementById("chatApiKeyInput")?.focus(), 40);
        }
      });
    });

    const keyInp = document.getElementById("chatApiKeyInput");
    document.getElementById("chatToggleKeyVis")?.addEventListener("click", () => {
      if (!keyInp) return;
      keyInp.type = keyInp.type === "password" ? "text" : "password";
    });
    document.getElementById("chatSaveKeyBtn")?.addEventListener("click", () => {
      const val = String(keyInp?.value || "").trim();
      if (!isValidGeminiKeyFormat(val)) {
        appendMessage("bot", {
          tier: 2,
          blocked: true,
          modeLabel: "⚠️ API Key chưa hợp lệ",
          answerText: "Gemini API Key hợp lệ phải bắt đầu bằng **AIza** (dài ít nhất 24 ký tự). Hãy lấy key miễn phí tại `aistudio.google.com/apikey` rồi dán vào ô phía trên.",
          citations: [],
          actions: [],
          passages: [],
        });
        keyInp?.focus();
        return;
      }
      saveStoredApiKey(val);
      if (keyInp) {
        keyInp.value = "";
        keyInp.type = "password";
      }
      syncHybridLockState(false);
      appendMessage("bot", {
        tier: 2,
        modeLabel: "✅ Đã mở khóa Hybrid AI (RAG)",
        answerText: `Đã lưu **Gemini API Key** (${maskApiKey(val)}) cục bộ trên thiết bị. Bạn đã có thể đặt câu hỏi ngay bây giờ!`,
        citations: [],
        actions: [],
        passages: [],
      });
      document.getElementById("chatInput")?.focus();
    });
    keyInp?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        document.getElementById("chatSaveKeyBtn")?.click();
      }
    });
    document.getElementById("chatEditKeyBtn")?.addEventListener("click", () => {
      syncHybridLockState(true);
      if (keyInp) {
        keyInp.value = "";
        keyInp.focus();
      }
    });
    document.getElementById("chatClearKeyBtn")?.addEventListener("click", () => {
      clearStoredApiKey();
      syncHybridLockState(true);
      appendMessage("bot", {
        tier: 2,
        blocked: true,
        modeLabel: "🔒 Đã xóa API Key",
        answerText: "Đã xóa Gemini API Key khỏi máy này. Chế độ **Hybrid AI (RAG)** đã tạm khóa cho đến khi bạn nhập key mới.",
        citations: [],
        actions: [],
        passages: [],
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
    answerLocalAsync,
    answerHybridAI,
    toggleChat,
    formatAnswerHtml,
    saveStoredApiKey,
    clearStoredApiKey,
    getStoredApiKey,
    isValidGeminiKeyFormat,
  };
})(typeof window !== "undefined" ? window : globalThis);
