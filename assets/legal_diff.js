/* ==========================================================================
   ENGINE SO SÁNH & ĐỐI CHIẾU PHÁP LUẬT (VIETNAMESE LEGAL DIFF + CITATION GRAPH)
   - Word-level LCS Diff (Myers/DP + Prefix/Suffix Trimming)
   - Bipartite Article Alignment (số điều + TF-IDF cosine + bigram similarity)
   - Related Active Documents Discovery (Graph + TF-IDF)
   - Automatic Legal Citation & Amendment Highlighting (TVPL-style)
   ========================================================================== */
(function (global) {
  "use strict";

  const STOPWORDS = new Set([
    "cua", "va", "cac", "trong", "ve", "cho", "theo", "tai", "voi", "tu", "den",
    "la", "duoc", "khong", "hoac", "nhung", "mot", "so", "dieu", "khoan", "diem",
    "nay", "do", "khi", "co", "ban", "hanh", "quy", "dinh", "chi", "tiet", "thi",
    "nha", "nuoc", "chinh", "phu", "bo", "ngay", "thang", "nam", "so", "theo",
  ]);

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
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /* -------------------- 1. TOKENIZER & WORD-LEVEL LCS DIFF -------------------- */
  // Giữ nguyên số hiệu văn bản (115/2026/NĐ-CP), ngày (02/04/2026), tỷ lệ (100%), chữ tiếng Việt & dấu câu
  const TOKEN_RE = /\d+(?:\.\d+)*(?:\/\d{2,4})*(?:\/[A-Za-zÀ-ỹĐđ0-9\-]+)?|\d+(?:[.,]\d+)?%?|[\p{L}\p{N}_]+|\s+|[^\s\p{L}\p{N}_]/gu;

  function tokenizeWords(text) {
    const raw = String(text ?? "").match(TOKEN_RE) || [];
    // Tách token có nghĩa (bỏ khoảng trắng thuần khi tính LCS, giữ lại khi tái dựng)
    const words = [];
    for (let i = 0; i < raw.length; i++) {
      const t = raw[i];
      if (/^\s+$/.test(t)) {
        if (words.length) words[words.length - 1].trail += t;
      } else {
        words.push({ text: t, norm: unaccent(t), trail: "" });
      }
    }
    return words;
  }

  function diffTokens(oldText, newText) {
    const a = tokenizeWords(oldText);
    const b = tokenizeWords(newText);

    // 1. Cắt phần đầu & phần cuối giống nhau O(n)
    let start = 0;
    const minLen = Math.min(a.length, b.length);
    while (start < minLen && a[start].norm === b[start].norm) start++;

    let endA = a.length - 1;
    let endB = b.length - 1;
    while (endA >= start && endB >= start && a[endA].norm === b[endB].norm) {
      endA--;
      endB--;
    }

    const prefix = a.slice(0, start);
    const midA = a.slice(start, endA + 1);
    const midB = b.slice(start, endB + 1);
    const suffix = a.slice(endA + 1);

    const rawOps = [];
    for (const tok of prefix) rawOps.push({ type: "eq", text: tok.text + tok.trail });

    const m = midA.length;
    const n = midB.length;

    if (m === 0 && n > 0) {
      for (const tok of midB) rawOps.push({ type: "add", text: tok.text + tok.trail });
    } else if (n === 0 && m > 0) {
      for (const tok of midA) rawOps.push({ type: "del", text: tok.text + tok.trail });
    } else if (m > 0 && n > 0) {
      // Bảo vệ hiệu năng nếu 2 đoạn quá dài (> 500 từ khác nhau): fallback so theo câu trước
      if (m * n > 260000) {
        const sOps = diffBySentenceFallback(
          midA.map((x) => x.text + x.trail).join(""),
          midB.map((x) => x.text + x.trail).join("")
        );
        rawOps.push(...sOps);
      } else {
        // LCS DP với TypedArray phẳng tốc độ cao
        const cols = n + 1;
        const dp = new Uint16Array((m + 1) * cols);
        for (let i = m - 1; i >= 0; i--) {
          const rowOff = i * cols;
          const nextRow = (i + 1) * cols;
          const ai = midA[i].norm;
          for (let j = n - 1; j >= 0; j--) {
            if (ai === midB[j].norm) {
              dp[rowOff + j] = dp[nextRow + j + 1] + 1;
            } else {
              const down = dp[nextRow + j];
              const right = dp[rowOff + j + 1];
              dp[rowOff + j] = down >= right ? down : right;
            }
          }
        }
        // Truy vết đường đi LCS
        let i = 0;
        let j = 0;
        while (i < m && j < n) {
          if (midA[i].norm === midB[j].norm) {
            rawOps.push({ type: "eq", text: midB[j].text + midB[j].trail });
            i++;
            j++;
          } else if (dp[(i + 1) * cols + j] >= dp[i * cols + j + 1]) {
            rawOps.push({ type: "del", text: midA[i].text + midA[i].trail });
            i++;
          } else {
            rawOps.push({ type: "add", text: midB[j].text + midB[j].trail });
            j++;
          }
        }
        while (i < m) {
          rawOps.push({ type: "del", text: midA[i].text + midA[i].trail });
          i++;
        }
        while (j < n) {
          rawOps.push({ type: "add", text: midB[j].text + midB[j].trail });
          j++;
        }
      }
    }

    for (const tok of suffix) rawOps.push({ type: "eq", text: tok.text + tok.trail });

    // 2. Gom các token liên tiếp cùng loại và ghép cụm del+add liền kề thành "replace"
    const coalesced = [];
    for (const op of rawOps) {
      const prev = coalesced[coalesced.length - 1];
      if (prev && prev.type === op.type) {
        prev.text += op.text;
      } else {
        coalesced.push({ type: op.type, text: op.text });
      }
    }

    // Gom "del" + "add" (hoặc "add" + "del") thành 1 cặp "replace" gọn mắt
    const ops = [];
    for (let k = 0; k < coalesced.length; k++) {
      const cur = coalesced[k];
      const nxt = coalesced[k + 1];
      if (cur.type === "del" && nxt && nxt.type === "add") {
        ops.push({ type: "replace", oldText: cur.text, newText: nxt.text });
        k++;
      } else if (cur.type === "add" && nxt && nxt.type === "del") {
        ops.push({ type: "replace", oldText: nxt.text, newText: cur.text });
        k++;
      } else {
        ops.push(cur);
      }
    }

    // Thống kê thay đổi theo số từ
    let eqW = 0, addW = 0, delW = 0, repCount = 0, addCount = 0, delCount = 0;
    for (const op of ops) {
      if (op.type === "eq") eqW += countWords(op.text);
      else if (op.type === "add") { addW += countWords(op.text); addCount++; }
      else if (op.type === "del") { delW += countWords(op.text); delCount++; }
      else if (op.type === "replace") {
        delW += countWords(op.oldText);
        addW += countWords(op.newText);
        repCount++;
      }
    }
    const denom = Math.max(1, eqW + Math.max(addW, delW));
    const changePct = Math.min(100, Math.round(((Math.max(addW, delW)) / denom) * 100));

    return {
      ops,
      stats: {
        added: addCount,
        removed: delCount,
        replaced: repCount,
        unchangedWords: eqW,
        changedWords: addW + delW,
        changePct,
      },
    };
  }

  function diffBySentenceFallback(oldText, newText) {
    const sA = String(oldText).split(/(?<=[.;!?])\s+/).filter(Boolean);
    const sB = String(newText).split(/(?<=[.;!?])\s+/).filter(Boolean);
    const ops = [];
    const setB = new Set(sB.map(unaccent));
    const setA = new Set(sA.map(unaccent));
    for (const s of sA) {
      if (!setB.has(unaccent(s))) ops.push({ type: "del", text: s + " " });
    }
    for (const s of sB) {
      ops.push({ type: setA.has(unaccent(s)) ? "eq" : "add", text: s + " " });
    }
    return ops;
  }

  function countWords(s) {
    const m = String(s || "").trim().match(/[\p{L}\p{N}]+/gu);
    return m ? m.length : 0;
  }

  /* -------------------- 2. SIMILARITY & ARTICLE ALIGNMENT -------------------- */
  function extractFeatureTerms(text) {
    const clean = unaccent(text).replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
    const toks = clean.split(" ").filter((w) => w.length >= 2 && !STOPWORDS.has(w));
    const terms = [...toks];
    // Thêm bigram pháp lý để tăng độ chính xác khớp ngữ nghĩa
    for (let i = 0; i < toks.length - 1; i++) {
      terms.push(`${toks[i]}_${toks[i + 1]}`);
    }
    return terms;
  }

  function jaccardTerms(textA, textB) {
    const setA = new Set(extractFeatureTerms(textA));
    const setB = new Set(extractFeatureTerms(textB));
    if (!setA.size || !setB.size) return 0;
    let inter = 0;
    for (const t of setA) if (setB.has(t)) inter++;
    return inter / (setA.size + setB.size - inter);
  }

  /**
   * Tự động căn hàng các điều khoản giữa Văn bản cũ & Văn bản mới.
   * Khớp cả trường hợp đổi số Điều (VD: Điều 11 NĐ 96/2018 <-> Điều 15 NĐ 115/2026)
   */
  function alignArticles(oldArts = [], newArts = []) {
    const usedNew = new Set();
    const pairs = [];

    // Ma trận điểm tương đồng giữa mọi cặp (i, j)
    const candidates = [];
    for (let i = 0; i < oldArts.length; i++) {
      const a = oldArts[i];
      const aBody = `${a.ten || ""} ${(a.noi_dung || []).join(" ")}`;
      for (let j = 0; j < newArts.length; j++) {
        const b = newArts[j];
        const bBody = `${b.ten || ""} ${(b.noi_dung || []).join(" ")}`;
        const titleSim = jaccardTerms(a.ten || "", b.ten || "");
        const bodySim = jaccardTerms(aBody, bBody);
        const numMatch = String(a.so).trim().toLowerCase() === String(b.so).trim().toLowerCase() ? 0.35 : 0;
        const score = titleSim * 0.52 + bodySim * 0.48 + numMatch;
        if (score >= 0.16) {
          candidates.push({ i, j, score });
        }
      }
    }
    candidates.sort((x, y) => y.score - x.score);

    const matchedOld = new Map();
    for (const c of candidates) {
      if (!matchedOld.has(c.i) && !usedNew.has(c.j)) {
        matchedOld.set(c.i, { j: c.j, score: c.score });
        usedNew.add(c.j);
      }
    }

    for (let i = 0; i < oldArts.length; i++) {
      const a = oldArts[i];
      if (matchedOld.has(i)) {
        const { j, score } = matchedOld.get(i);
        const b = newArts[j];
        const oldFull = (a.noi_dung || []).join("\n");
        const newFull = (b.noi_dung || []).join("\n");
        const diff = diffTokens(oldFull, newFull);
        const titleDiff = diffTokens(a.ten || "", b.ten || "");
        const status =
          diff.stats.changedWords === 0 && titleDiff.stats.changedWords === 0 && String(a.so) === String(b.so)
            ? "unchanged"
            : "modified";
        pairs.push({
          status,
          similarity: Math.min(1, score),
          oldArt: a,
          newArt: b,
          diff,
          titleDiff,
        });
      } else {
        pairs.push({
          status: "removed",
          similarity: 0,
          oldArt: a,
          newArt: null,
          diff: diffTokens((a.noi_dung || []).join("\n"), ""),
          titleDiff: null,
        });
      }
    }

    for (let j = 0; j < newArts.length; j++) {
      if (!usedNew.has(j)) {
        const b = newArts[j];
        pairs.push({
          status: "added",
          similarity: 0,
          oldArt: null,
          newArt: b,
          diff: diffTokens("", (b.noi_dung || []).join("\n")),
          titleDiff: null,
        });
      }
    }

    return pairs;
  }

  /* -------------------- 3. TF-IDF CORPUS INDEX & RELATED ACTIVE DOCS -------------------- */
  let _corpusCache = null;

  function buildCorpusIndex(docs) {
    if (_corpusCache && _corpusCache.size === docs.length) return _corpusCache;
    const df = new Map();
    const docVecs = new Map();

    for (const d of docs) {
      const blob = `${d.so || ""} ${d.ten_ngan || ""} ${d.trich_yeu || ""} ${d.tom_tat || ""} ${d.tu_khoa || ""} ${d.group || ""}`;
      const terms = extractFeatureTerms(blob);
      const tf = new Map();
      for (const t of terms) tf.set(t, (tf.get(t) || 0) + 1);
      for (const t of tf.keys()) df.set(t, (df.get(t) || 0) + 1);
      docVecs.set(d.key, tf);
    }

    const N = Math.max(1, docs.length);
    const tfidf = new Map();
    const norms = new Map();

    for (const [key, tf] of docVecs.entries()) {
      const vec = new Map();
      let sq = 0;
      for (const [t, c] of tf.entries()) {
        const w = (1 + Math.log(c)) * Math.log(1 + N / (df.get(t) || 1));
        vec.set(t, w);
        sq += w * w;
      }
      tfidf.set(key, vec);
      norms.set(key, Math.sqrt(sq) || 1);
    }

    _corpusCache = { size: docs.length, tfidf, norms };
    return _corpusCache;
  }

  function cosineSim(idx, keyA, keyB) {
    const vA = idx.tfidf.get(keyA);
    const vB = idx.tfidf.get(keyB);
    if (!vA || !vB) return 0;
    const [small, big] = vA.size <= vB.size ? [vA, vB] : [vB, vA];
    let dot = 0;
    for (const [t, w] of small.entries()) {
      const wb = big.get(t);
      if (wb) dot += w * wb;
    }
    return dot / (idx.norms.get(keyA) * idx.norms.get(keyB));
  }

  /**
   * Tìm các văn bản liên quan (đặc biệt ưu tiên văn bản đang hiệu lực / thay thế / sửa đổi / hợp nhất)
   */
  function findRelatedDocs(doc, allDocs, computeStatusFn, topN = 8) {
    if (!doc || !allDocs?.length) return [];
    const idx = buildCorpusIndex(allDocs);
    const byKey = new Map(allDocs.map((d) => [d.key, d]));

    // 1. Thu thập cạnh trực tiếp từ đồ thị quan hệ
    const graphRel = new Map();
    const addRel = (targetKey, label, reason, boost) => {
      if (!targetKey || targetKey === doc.key || !byKey.has(targetKey)) return;
      const prev = graphRel.get(targetKey);
      if (!prev || boost > prev.boost) {
        graphRel.set(targetKey, { label, reason, boost });
      }
    };

    for (const r of doc.quan_he || []) {
      const mapLbl = {
        thay_the: "Thay thế",
        sua_doi: "Sửa đổi, bổ sung",
        bai_bo_mot_phan: "Bãi bỏ một phần",
        hop_nhat_tu: "Hợp nhất từ",
      };
      addRel(r.doi_tuong, mapLbl[r.loai] || "Liên quan trực tiếp", r.can_cu || "", 1.0);
    }
    if (Array.isArray(doc.bi_thay_the_boi)) {
      for (const r of doc.bi_thay_the_boi) {
        if (r?.key) addRel(r.key, "Văn bản thay thế", `Thay thế từ ${r.tu_ngay || ""}`, 1.25);
      }
    }
    if (Array.isArray(doc.bi_sua_doi_boi)) {
      for (const r of doc.bi_sua_doi_boi) {
        if (r?.key) addRel(r.key, "Văn bản sửa đổi, bổ sung", "Sửa đổi trực tiếp", 1.15);
      }
    }
    if (Array.isArray(doc.duoc_hop_nhat_tai)) {
      for (const r of doc.duoc_hop_nhat_tai) {
        if (r?.key) addRel(r.key, "Văn bản hợp nhất", "Hợp nhất đầy đủ", 1.2);
      }
    }
    // Chiều ngược: các văn bản khác có nhắc tới doc.key
    for (const other of allDocs) {
      if (other.key === doc.key) continue;
      for (const r of other.quan_he || []) {
        if (r.doi_tuong === doc.key) {
          const revLbl = {
            thay_the: "Bị thay thế bởi",
            sua_doi: "Bị sửa đổi bởi",
            bai_bo_mot_phan: "Bị bãi bỏ 1 phần bởi",
            hop_nhat_tu: "Được hợp nhất tại",
          };
          addRel(other.key, revLbl[r.loai] || "Tác động trực tiếp", r.can_cu || "", 1.18);
        }
      }
    }

    // Tự động suy luận cạnh đồ thị từ dẫn chiếu số hiệu trong trích yếu / tóm tắt (cho cả văn bản mới tự cào)
    const lookup = buildDocLookup(allDocs);
    const extractCitedKeys = (d) => {
      const blob = `${d.trich_yeu || ""} ${d.tom_tat || ""} ${d.chuyen_tiep || ""}`;
      const found = new Set();
      CITATION_RE.lastIndex = 0;
      let m;
      while ((m = CITATION_RE.exec(blob)) !== null) {
        const c1 = (m[1] || "").toLowerCase();
        const c2 = (m[2] || "").toLowerCase();
        const t =
          (c1 && lookup.exact.get(c1)) ||
          (c1 && lookup.shortNum.get(c1.split("/").slice(0, 2).join("/"))) ||
          (c2 && lookup.shortNum.get(c2)) ||
          null;
        if (t && t.key !== d.key) found.add(t.key);
      }
      return found;
    };
    const inferEdgeLabel = (fromDoc, toDoc) => {
      const txt = unaccent(`${fromDoc.trich_yeu || ""} ${fromDoc.tom_tat || ""}`);
      if (fromDoc.is_consolidated || txt.includes("hop nhat")) return { out: "Hợp nhất từ", rev: "Được hợp nhất tại", boost: 1.08 };
      if (txt.includes("thay the")) return { out: "Thay thế", rev: "Bị thay thế bởi", boost: 1.05 };
      if (txt.includes("sua doi") || txt.includes("bo sung")) return { out: "Sửa đổi, bổ sung", rev: "Bị sửa đổi bởi", boost: 1.02 };
      if (txt.includes("bai bo")) return { out: "Bãi bỏ", rev: "Bị bãi bỏ bởi", boost: 1.0 };
      return { out: "Dẫn chiếu trực tiếp", rev: "Được dẫn chiếu bởi", boost: 0.85 };
    };
    for (const tk of extractCitedKeys(doc)) {
      const lbl = inferEdgeLabel(doc, byKey.get(tk));
      addRel(tk, lbl.out, `Dẫn chiếu trong nội dung ${doc.so || doc.key}`, lbl.boost);
    }
    for (const other of allDocs) {
      if (other.key === doc.key) continue;
      if (extractCitedKeys(other).has(doc.key)) {
        const lbl = inferEdgeLabel(other, doc);
        addRel(other.key, lbl.rev, `Được nhắc tới trong ${other.so || other.key}`, lbl.boost);
      }
    }

    const scored = [];
    for (const other of allDocs) {
      if (other.key === doc.key) continue;
      const sim = cosineSim(idx, doc.key, other.key);
      const rel = graphRel.get(other.key);
      const sameGroup = doc.group && other.group === doc.group ? 0.14 : 0;
      const samePillar = doc.pillar === other.pillar ? 0.05 : 0;
      const st = computeStatusFn ? computeStatusFn(other) : { code: "active", label: "Đang hiệu lực" };
      const activeBoost = st.code === "active" || st.code === "vbhn" ? 0.06 : 0;
      const totalScore = (rel ? rel.boost : 0) + sim + sameGroup + samePillar + activeBoost;

      if (rel || sim >= 0.09) {
        scored.push({
          doc: other,
          status: st,
          similarity: Math.min(99, Math.round((rel ? Math.max(sim, 0.72) : sim) * 100)),
          relationLabel: rel ? rel.label : sameGroup ? "Cùng chuyên đề" : "Liên quan nội dung",
          relationReason: rel ? rel.reason : "",
          isDirect: Boolean(rel),
          totalScore,
        });
      }
    }

    scored.sort((a, b) => b.totalScore - a.totalScore);
    return scored.slice(0, topN);
  }

  /* -------------------- 4. AUTO CITATION & AMENDMENT HIGHLIGHTER (TVPL STYLE) -------------------- */
  // Nhận diện số hiệu văn bản chuẩn Việt Nam + dạng viết tắt phổ biến (NĐ 114/2018, TT 05/2018, Luật 08/2017...)
  const CITATION_RE = /(?:(?:Luật|Bộ luật|Nghị định|Nghị quyết|Thông tư|Quyết định|Chỉ thị|Công điện|Văn bản hợp nhất|VBHN|NĐ|NQ|TT|QĐ|CT|CĐ)\s+(?:số\s+)?)?\b(\d+(?:\.\d+)?\/\d{4}\/(?:QH\d+|NĐ-CP|TT-[A-ZĐ]+|QĐ-[A-ZĐ]+|NQ-[A-ZĐ]+|CT-TTg|CĐ-TTg|VBHN-[A-ZĐ\-]+)|\d+\/VBHN-[A-ZĐ\-]+|\d+\/QĐ-[A-ZĐ]+|\d+\/CT-TTg)\b|(?:Nghị định|NĐ|Thông tư|TT|Nghị quyết|NQ|Quyết định|QĐ|Luật)\s+(?:số\s+)?(\d+(?:\.\d+)?\/\d{4})\b/gi;

  function buildDocLookup(allDocs) {
    const exact = new Map();
    const shortNum = new Map();
    for (const d of allDocs || []) {
      const so = String(d.so || "").trim();
      if (!so) continue;
      const core = so.split(/\s+/)[0].toLowerCase();
      exact.set(core, d);
      const m = core.match(/^(\d+(?:\.\d+)?\/\d{4})\b/);
      if (m && !shortNum.has(m[1])) shortNum.set(m[1], d);
      const mVbhn = core.match(/^(\d+\/vbhn-[a-zđ\-]+)/i);
      if (mVbhn) exact.set(mVbhn[1].toLowerCase(), d);
    }
    return { exact, shortNum };
  }

  /**
   * Bôi vàng mọi dẫn chiếu văn bản trong một đoạn text (trừ tự dẫn chiếu chính nó).
   * Khi hover hiện popover thông tin văn bản đích; khi click nhảy thẳng đến văn bản đích.
   */
  function annotateLegalText(text, sourceDoc, allDocs, lookupCache) {
    const raw = String(text ?? "");
    if (!raw) return "";
    const lookup = lookupCache || buildDocLookup(allDocs);

    // Xác định quan hệ giữa sourceDoc và targetDoc để hiển thị đúng nhãn thay thế / sửa đổi / liên quan
    const relReasonFor = (targetKey) => {
      if (!sourceDoc) return { type: "Liên quan", note: "" };
      if (Array.isArray(sourceDoc.bi_thay_the_boi)) {
        const f = sourceDoc.bi_thay_the_boi.find((x) => x?.key === targetKey);
        if (f) return { type: "Văn bản thay thế", note: `Thay thế từ ${f.tu_ngay || ""}` };
      }
      if (Array.isArray(sourceDoc.bi_sua_doi_boi)) {
        const f = sourceDoc.bi_sua_doi_boi.find((x) => x?.key === targetKey);
        if (f) return { type: "Sửa đổi, bổ sung", note: "Sửa đổi, bổ sung trực tiếp văn bản này" };
      }
      if (Array.isArray(sourceDoc.duoc_hop_nhat_tai)) {
        const f = sourceDoc.duoc_hop_nhat_tai.find((x) => x?.key === targetKey);
        if (f) return { type: "Văn bản hợp nhất", note: "Bản hợp nhất mới nhất" };
      }
      for (const r of sourceDoc.quan_he || []) {
        if (r.doi_tuong === targetKey) {
          const mapLbl = { thay_the: "Văn bản bị thay thế", sua_doi: "Văn bản được sửa đổi", hop_nhat_tu: "Văn bản gốc hợp nhất" };
          return { type: mapLbl[r.loai] || "Văn bản liên quan", note: r.can_cu || "" };
        }
      }
      return { type: "Văn bản liên quan", note: "" };
    };

    let out = "";
    let lastIdx = 0;
    CITATION_RE.lastIndex = 0;
    let m;
    while ((m = CITATION_RE.exec(raw)) !== null) {
      const fullMatch = m[0];
      const code1 = (m[1] || "").toLowerCase();
      const code2 = (m[2] || "").toLowerCase();
      const target =
        (code1 && lookup.exact.get(code1)) ||
        (code1 && lookup.shortNum.get(code1.split("/").slice(0, 2).join("/"))) ||
        (code2 && lookup.shortNum.get(code2)) ||
        null;

      out += esc(raw.slice(lastIdx, m.index));
      if (target && (!sourceDoc || target.key !== sourceDoc.key)) {
        const info = relReasonFor(target.key);
        out += `<mark class="legal-hl hl-cite" tabindex="0" data-target-key="${esc(target.key)}" data-source-key="${esc(sourceDoc?.key || "")}" data-change-type="${esc(info.type)}" data-note="${esc(info.note)}">${esc(fullMatch)}</mark>`;
      } else {
        out += esc(fullMatch);
      }
      lastIdx = m.index + fullMatch.length;
    }
    out += esc(raw.slice(lastIdx));
    return out;
  }

  /**
   * Render diff ops thành HTML bôi vàng chuẩn TVPL (có data-target-key để hover hiện popup & click nhảy văn bản).
   * side: "old" | "new" | "unified"
   */
  function renderDiffOpsHtml(ops, opts = {}) {
    const {
      side = "unified",
      oldDoc = null,
      newDoc = null,
      allDocs = [],
      lookup = null,
      changeNote = "",
    } = opts;

    const targetForChange = newDoc || oldDoc;
    const sourceForCompare = oldDoc || newDoc;

    return ops
      .map((op) => {
        if (op.type === "eq") {
          const ctxDoc = side === "old" ? oldDoc : newDoc;
          return annotateLegalText(op.text, ctxDoc, allDocs, lookup);
        }
        if (op.type === "add") {
          if (side === "old") return "";
          const note = changeNote || (newDoc ? `Nội dung bổ sung mới tại ${newDoc.so || newDoc.key}` : "Nội dung bổ sung mới");
          return `<mark class="legal-hl hl-add" tabindex="0" data-target-key="${esc(targetForChange?.key || "")}" data-source-key="${esc(sourceForCompare?.key || "")}" data-change-type="Bổ sung mới" data-note="${esc(note)}">${esc(op.text)}</mark>`;
        }
        if (op.type === "del") {
          if (side === "new") return "";
          const note = changeNote || (newDoc ? `Đã bị bãi bỏ / lược bỏ bởi ${newDoc.so || newDoc.key}` : "Nội dung bị lược bỏ");
          return `<del class="legal-del" tabindex="0" data-target-key="${esc(targetForChange?.key || "")}" data-source-key="${esc(sourceForCompare?.key || "")}" data-change-type="Bị bãi bỏ / lược bỏ" data-note="${esc(note)}">${esc(op.text)}</del>`;
        }
        if (op.type === "replace") {
          const oldTrim = op.oldText.trim();
          const newTrim = op.newText.trim();
          const note = changeNote || (newDoc ? `Sửa đổi, thay thế bởi ${newDoc.so || newDoc.key}` : "Nội dung đã sửa đổi");
          if (side === "old") {
            return `<del class="legal-del" tabindex="0" data-target-key="${esc(targetForChange?.key || "")}" data-source-key="${esc(sourceForCompare?.key || "")}" data-change-type="Bị sửa đổi, thay thế" data-old-snippet="${esc(oldTrim.slice(0, 180))}" data-new-snippet="${esc(newTrim.slice(0, 180))}" data-note="${esc(note)}">${esc(op.oldText)}</del>`;
          }
          if (side === "new") {
            return `<mark class="legal-hl hl-change" tabindex="0" data-target-key="${esc(targetForChange?.key || "")}" data-source-key="${esc(sourceForCompare?.key || "")}" data-change-type="Sửa đổi, thay thế" data-old-snippet="${esc(oldTrim.slice(0, 180))}" data-new-snippet="${esc(newTrim.slice(0, 180))}" data-note="${esc(note)}">${esc(op.newText)}</mark>`;
          }
          // unified
          return `<del class="legal-del" tabindex="0" data-target-key="${esc(targetForChange?.key || "")}" data-source-key="${esc(sourceForCompare?.key || "")}" data-change-type="Bị sửa đổi, thay thế" data-old-snippet="${esc(oldTrim.slice(0, 180))}" data-new-snippet="${esc(newTrim.slice(0, 180))}" data-note="${esc(note)}">${esc(op.oldText)}</del><mark class="legal-hl hl-change" tabindex="0" data-target-key="${esc(targetForChange?.key || "")}" data-source-key="${esc(sourceForCompare?.key || "")}" data-change-type="Sửa đổi, thay thế" data-old-snippet="${esc(oldTrim.slice(0, 180))}" data-new-snippet="${esc(newTrim.slice(0, 180))}" data-note="${esc(note)}">${esc(op.newText)}</mark>`;
        }
        return "";
      })
      .join("");
  }

  global.LEGAL_DIFF = {
    diffTokens,
    alignArticles,
    buildCorpusIndex,
    findRelatedDocs,
    buildDocLookup,
    annotateLegalText,
    renderDiffOpsHtml,
  };
})(window);
