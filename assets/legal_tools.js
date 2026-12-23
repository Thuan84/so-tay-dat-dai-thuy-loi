/* ==========================================================================
   BỘ 3 CÔNG CỤ NGHIỆP VỤ CHUYÊN SÂU — SỔ TAY PHÁP LUẬT ĐẤT ĐAI & THỦY LỢI
   1. Rà soát & Chuẩn hóa tự động đoạn "Căn cứ pháp lý" (chống trích VB hết hiệu lực + đọc .docx)
   2. Điền Biểu mẫu thông minh & Xuất Word (.docx) chuẩn NĐ 30/2020/NĐ-CP (hỗ trợ cả 65 biểu mẫu)
   3. Tra cứu Xử phạt VPHC nâng cao (16 hành vi, thời hiệu, phân định thẩm quyền, xuất Biên bản MBB01 .docx)
   ========================================================================== */
(function (global) {
  "use strict";

  const PROFILE_STORAGE_KEY = "stpl_nt_form_profile_v1";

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

  function app() {
    return global.STPL_APP || {};
  }

  function getAllDocs() {
    return (global.HANDBOOK_MASTER && global.HANDBOOK_MASTER.docs) || [];
  }

  function getAllForms() {
    const raw = global.HANDBOOK_FORMS;
    return Array.isArray(raw) ? raw : Array.isArray(raw?.items) ? raw.items : [];
  }

  function fmtDate(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || "—";
    const [y, m, d] = iso.split("-");
    return `${d}/${m}/${y}`;
  }

  function fmtDateLongVn(iso) {
    const use = iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : todayIso();
    const [y, m, d] = use.split("-");
    return `ngày ${d} tháng ${m} năm ${y}`;
  }

  function todayIso() {
    const dt = new Date();
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    const d = String(dt.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function toast(msg) {
    if (app().toast) app().toast(msg);
  }

  function loadProfile() {
    try {
      const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function saveProfile(patch) {
    try {
      const next = { ...loadProfile(), ...patch };
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(next));
      return next;
    } catch {
      return patch;
    }
  }

  /* ==========================================================================
     PHẦN 1: RÀ SOÁT & CHUẨN HÓA ĐOẠN "CĂN CỨ PHÁP LÝ" (NĐ 30/2020/NĐ-CP)
     ========================================================================== */
  const BASIS_SAMPLES = {
    thuy_loi: [
      "Căn cứ Luật Thủy lợi số 08/2017/QH14 ngày 19 tháng 6 năm 2017;",
      "Căn cứ Nghị định số 67/2018/NĐ-CP ngày 14 tháng 5 năm 2018 của Chính phủ quy định chi tiết một số điều của Luật Thủy lợi;",
      "Căn cứ Nghị định số 96/2018/NĐ-CP ngày 30 tháng 6 năm 2018 của Chính phủ quy định chi tiết về giá sản phẩm, dịch vụ thủy lợi và hỗ trợ tiền sử dụng sản phẩm, dịch vụ công ích thủy lợi;",
      "Căn cứ Nghị định số 114/2018/NĐ-CP ngày 04 tháng 9 năm 2018 của Chính phủ về quản lý an toàn đập, hồ chứa nước;",
      "Căn cứ Nghị định số 03/2022/NĐ-CP ngày 06 tháng 01 năm 2022 của Chính phủ quy định xử phạt vi phạm hành chính trong lĩnh vực phòng, chống thiên tai; thủy lợi; đê điều;",
    ].join("\n"),
    dat_dai: [
      "Căn cứ Luật Đất đai số 31/2024/QH15 ngày 18 tháng 01 năm 2024;",
      "Căn cứ Nghị định số 102/2024/NĐ-CP ngày 30 tháng 7 năm 2024 của Chính phủ quy định chi tiết thi hành một số điều của Luật Đất đai;",
      "Căn cứ Nghị định số 103/2024/NĐ-CP ngày 30 tháng 7 năm 2024 của Chính phủ quy định về tiền sử dụng đất, tiền thuê đất;",
      "Căn cứ Nghị định số 123/2024/NĐ-CP ngày 04 tháng 10 năm 2024 của Chính phủ quy định về xử phạt vi phạm hành chính trong lĩnh vực đất đai;",
      "Căn cứ Nghị định số 88/2024/NĐ-CP ngày 15 tháng 7 năm 2024 của Chính phủ quy định về bồi thường, hỗ trợ, tái định cư khi Nhà nước thu hồi đất;",
    ].join("\n"),
  };

  function computeStatusAt(doc, refIso) {
    const ref = refIso || todayIso();
    if (!doc) return { code: "unknown", label: "Không xác định" };
    if (doc.is_consolidated) return { code: "active", label: "Văn bản hợp nhất (hiện hành)" };
    if (doc.het_hieu_luc && doc.het_hieu_luc <= ref) {
      return { code: "expired", label: `Hết hiệu lực từ ${fmtDate(doc.het_hieu_luc)}` };
    }
    if (doc.ngay_hieu_luc && doc.ngay_hieu_luc > ref) {
      return { code: "upcoming", label: `Chưa có hiệu lực (từ ${fmtDate(doc.ngay_hieu_luc)})` };
    }
    return { code: "active", label: "Đang có hiệu lực" };
  }

  function buildDocIndex() {
    const docs = getAllDocs();
    const byNormCode = new Map();
    const byShortNum = new Map(); // e.g. "96/2018" -> [docs]
    for (const d of docs) {
      const so = String(d.so || "").trim();
      if (!so) continue;
      byNormCode.set(stripVn(so).replace(/\s+/g, ""), d);
      const m = so.match(/^(\d{1,4})\/(\d{4})\b/);
      if (m) {
        const k = `${parseInt(m[1], 10)}/${m[2]}`;
        if (!byShortNum.has(k)) byShortNum.set(k, []);
        byShortNum.get(k).push(d);
      }
    }
    return { docs, byNormCode, byShortNum };
  }

  function findDocByCitation(rawText, idx) {
    const clean = stripVn(rawText).replace(/\s+/g, "");
    // 1. Exact full code match (e.g. 96/2018/nd-cp)
    const fullM = rawText.match(/(\d{1,4}\/\d{4}\/[A-ZĐa-zđ0-9\-]+)/);
    if (fullM) {
      const k = stripVn(fullM[1]).replace(/\s+/g, "");
      if (idx.byNormCode.has(k)) return idx.byNormCode.get(k);
    }
    // 2. Short number + year match (e.g. "Nghị định 96/2018", "NĐ 114/2018", "TT 05/2018")
    const numM = rawText.match(/(\d{1,4})\/(\d{4})/);
    if (numM) {
      const sk = `${parseInt(numM[1], 10)}/${numM[2]}`;
      const cands = idx.byShortNum.get(sk) || [];
      if (cands.length === 1) return cands[0];
      if (cands.length > 1) {
        const wantsNd = /(nghi dinh|nd-cp|\bnd\b)/.test(clean);
        const wantsTt = /(thong tu|tt-|\btt\b)/.test(clean);
        const wantsLuat = /(luat|qh\d+)/.test(clean);
        const wantsVbhn = /(vbhn|hop nhat)/.test(clean);
        const wantsQd = /(quyet dinh|\bqd\b)/.test(clean);
        const picked = cands.find((c) => {
          const l = stripVn(c.loai || c.so || "");
          if (wantsVbhn) return l.includes("hop nhat") || l.includes("vbhn");
          if (wantsNd) return l.includes("nghi dinh") || l.includes("nd-cp");
          if (wantsTt) return l.includes("thong tu") || l.includes("tt-");
          if (wantsLuat) return l.includes("luat") || l.includes("qh");
          if (wantsQd) return l.includes("quyet dinh") || l.includes("qd-");
          return false;
        });
        return picked || cands[0];
      }
    }
    // 3. Named laws without number (e.g. "Luật Đất đai 2024", "Luật Đất đai 2026", "Luật Thủy lợi 2017")
    const low = stripVn(rawText);
    if (/luat\s+dat\s+dai(?:\s+nam)?\s+2024/.test(low)) return idx.docs.find((d) => (d.so || "").includes("31/2024/QH15")) || null;
    if (/luat\s+dat\s+dai(?:\s+nam)?\s+2026/.test(low)) return idx.docs.find((d) => (d.so || "").includes("47/2026/QH16")) || null;
    if (/luat\s+thuy\s+loi(?:\s+nam)?\s+2017/.test(low)) return idx.docs.find((d) => (d.so || "").includes("08/2017/QH14")) || null;
    return null;
  }

  function findReplacementAndAmendments(doc, signDate, allDocs) {
    const byKey = new Map(allDocs.map((d) => [d.key, d]));
    const replacements = [];
    const consolidations = [];
    const amendments = [];

    const pushUniq = (arr, item) => {
      if (item && item.key !== doc.key && !arr.some((x) => x.key === item.key)) arr.push(item);
    };

    // 1. Cạnh đi vào trực tiếp trên doc (schema thực của HANDBOOK_MASTER)
    for (const r of doc.bi_thay_the_boi || []) {
      const t = byKey.get(typeof r === "string" ? r : r?.key);
      if (t) pushUniq(replacements, t);
    }
    for (const r of doc.bi_sua_doi_boi || []) {
      const t = byKey.get(typeof r === "string" ? r : r?.key);
      if (t) pushUniq(amendments, t);
    }
    for (const r of doc.bi_bai_bo_mot_phan || []) {
      const t = byKey.get(typeof r === "string" ? r : r?.key);
      if (t) pushUniq(amendments, t);
    }
    if (Array.isArray(doc.duoc_hop_nhat_tai)) {
      for (const r of doc.duoc_hop_nhat_tai) {
        const t = byKey.get(typeof r === "string" ? r : r?.key);
        if (t) pushUniq(consolidations, t);
      }
    } else if (typeof doc.duoc_hop_nhat_tai === "string" && doc.duoc_hop_nhat_tai) {
      const t = byKey.get(doc.duoc_hop_nhat_tai);
      if (t) pushUniq(consolidations, t);
    }

    // 2. Quét ngược quan_he trên toàn bộ kho văn bản
    for (const other of allDocs) {
      if (other.key === doc.key) continue;
      for (const r of other.quan_he || []) {
        if (!r || r.doi_tuong !== doc.key) continue;
        if (r.loai === "thay_the") pushUniq(replacements, other);
        else if (r.loai === "hop_nhat_tu") pushUniq(consolidations, other);
        else if (r.loai === "sua_doi" || r.loai === "bai_bo_mot_phan") pushUniq(amendments, other);
      }
    }

    // Lọc bản có hiệu lực tại signDate (hoặc mới nhất)
    const activeAt = (arr) => arr.filter((x) => !x.ngay_hieu_luc || x.ngay_hieu_luc <= signDate);
    const sortNewest = (arr) => [...arr].sort((a, b) => String(b.ngay_ban_hanh || "").localeCompare(String(a.ngay_ban_hanh || "")));

    return {
      activeReplacements: sortNewest(activeAt(replacements)),
      futureReplacements: sortNewest(replacements.filter((x) => x.ngay_hieu_luc && x.ngay_hieu_luc > signDate)),
      consolidations: sortNewest(consolidations),
      activeAmendments: sortNewest(activeAt(amendments)),
    };
  }

  function docRank(doc) {
    const l = stripVn(doc?.loai || doc?.so || "");
    if (l.includes("hien phap")) return 1;
    if (l.includes("bo luat") || l.includes("luat") || /qh\d+/.test(l)) return 2;
    if (l.includes("phap lenh") || l.includes("nghi quyet")) return 3;
    if (l.includes("nghi dinh") || l.includes("nd-cp") || l.includes("vbhn-nd")) return 4;
    if (l.includes("quyet dinh") || l.includes("qd-ttg")) return 5;
    if (l.includes("thong tu") || l.includes("tt-") || l.includes("vbhn-tt")) return 6;
    return 7;
  }

  function formatFormalCitation(doc, amendments = [], vbhn = null) {
    const so = doc.so || doc.key;
    const loai = doc.loai || "Văn bản";
    const dt = doc.ngay_ban_hanh ? ` ngày ${fmtDateLongVn(doc.ngay_ban_hanh).replace(/^ngày\s+/, "")}` : "";
    const coQuan = doc.co_quan && !/quốc hội/i.test(doc.co_quan) ? ` của ${doc.co_quan}` : "";
    const trich = String(doc.trich_yeu || doc.ten_ngan || "")
      .replace(new RegExp(`^${loai}\\s+(?:số\\s+)?${so.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*`, "i"), "")
      .replace(/\.$/, "")
      .trim();

    let line = "";
    if (/luật/i.test(loai)) {
      const title = trich || doc.ten_ngan || "";
      line = `Căn cứ ${title.startsWith("Luật") ? title : `Luật ${title}`} số ${so}${dt}`;
    } else if (doc.is_consolidated) {
      line = `Căn cứ Văn bản hợp nhất số ${so}${dt}${coQuan} (${trich || doc.ten_ngan || ""})`;
    } else {
      line = `Căn cứ ${loai} số ${so}${dt}${coQuan} ${trich ? trich.charAt(0).toLowerCase() + trich.slice(1) : ""}`.trim();
    }

    if (amendments.length) {
      const amCodes = amendments.slice(0, 3).map((a) => `${a.loai || "VB"} số ${a.so}`).join(", ");
      line += ` (được sửa đổi, bổ sung tại ${amCodes}`;
      if (vbhn) line += `; hợp nhất tại Văn bản hợp nhất số ${vbhn.so}`;
      line += ")";
    } else if (vbhn) {
      line += ` (được hợp nhất tại Văn bản hợp nhất số ${vbhn.so})`;
    }
    return line.replace(/;+$/, "") + ";";
  }

  function analyzeBasisText(text, signDate) {
    const idx = buildDocIndex();
    const useDate = signDate || (app().getRefDate ? app().getRefDate() : todayIso());
    const citeRe =
      /(?:(?:Luật|Bộ luật|Nghị định|Thông tư liên tịch|Thông tư|Quyết định|Nghị quyết|Văn bản hợp nhất|NĐ|TT|QĐ|NQ|VBHN)\s+(?:số\s+)?\d{1,4}\/\d{4}(?:\/[A-ZĐa-zđ0-9\-]+)?|\b\d{1,4}\/\d{4}\/[A-ZĐa-zđ0-9\-]+\b|Luật\s+(?:Đất đai|Thủy lợi)(?:\s+năm)?\s+\d{4})/gi;

    const matches = [];
    let m;
    while ((m = citeRe.exec(text)) !== null) {
      matches.push({ raw: m[0], start: m.index, end: m.index + m[0].length });
    }

    const seenKey = new Set();
    const items = [];
    const tokens = [];

    for (const hit of matches) {
      const doc = findDocByCitation(hit.raw, idx);
      let level = "unknown";
      let badge = "Ngoài kho";
      let colorHex = "475569";
      let advice = "Văn bản ngoài kho chuyên ngành Đất đai – Thủy lợi; cần tự đối chiếu thêm trên Cổng CP / TVPL.";
      let recommendedDoc = null;
      let amendments = [];
      let vbhn = null;

      if (doc) {
        const st = computeStatusAt(doc, useDate);
        const rel = findReplacementAndAmendments(doc, useDate, idx.docs);
        amendments = rel.activeAmendments;
        vbhn = rel.consolidations[0] || null;

        if (st.code === "expired" || rel.activeReplacements.length > 0) {
          level = "expired";
          badge = "Hết hiệu lực / Bị thay thế";
          colorHex = "B91C1C";
          recommendedDoc = rel.activeReplacements[0] || null;
          advice = recommendedDoc
            ? `Đã bị thay thế bởi ${recommendedDoc.so} (hiệu lực ${fmtDate(recommendedDoc.ngay_hieu_luc)}). BẮT BUỘC thay bằng ${recommendedDoc.so}.`
            : `Văn bản đã hết hiệu lực từ ${fmtDate(doc.het_hieu_luc)}. Không dùng làm căn cứ pháp lý hiện hành.`;
        } else if (st.code === "upcoming") {
          level = "upcoming";
          badge = "Chưa có hiệu lực tại ngày ký";
          colorHex = "1D4ED8";
          advice = `Có hiệu lực từ ${fmtDate(doc.ngay_hieu_luc)} (sau ngày ký ${fmtDate(useDate)}). Chưa đủ điều kiện viện dẫn thi hành tại ngày ký này.`;
        } else if (rel.activeAmendments.length > 0 || rel.consolidations.length > 0 || rel.futureReplacements.length > 0) {
          level = "amended";
          badge = "Còn HL · Có sửa đổi / VBHN";
          colorHex = "B45309";
          const notes = [];
          if (rel.activeAmendments.length) {
            notes.push(`đã được sửa đổi, bổ sung bởi ${rel.activeAmendments.map((a) => a.so).join(", ")}`);
          }
          if (vbhn) notes.push(`đã hợp nhất tại ${vbhn.so}`);
          if (rel.futureReplacements.length) {
            const fr = rel.futureReplacements[0];
            notes.push(`lưu ý sẽ bị ${fr.so} thay thế từ ${fmtDate(fr.ngay_hieu_luc)}`);
          }
          advice = `Văn bản gốc còn hiệu lực nhưng ${notes.join("; ")}. Nên trích kèm văn bản sửa đổi / VBHN mới nhất.`;
        } else {
          level = "active";
          badge = "Hợp lệ · Còn hiệu lực";
          colorHex = "15803D";
          advice = `Đang có hiệu lực tại ngày ${fmtDate(useDate)} — trích dẫn chuẩn xác.`;
        }
      }

      tokens.push({ ...hit, doc, level, badge });
      const dedupId = doc ? doc.key : stripVn(hit.raw);
      if (!seenKey.has(dedupId)) {
        seenKey.add(dedupId);
        items.push({ raw: hit.raw, doc, level, badge, colorHex, advice, recommendedDoc, amendments, vbhn });
      }
    }

    // Sinh đoạn "Căn cứ ..." đã chuẩn hóa & sắp thứ bậc NĐ 30/2020
    const normalizedDocs = [];
    const normSeen = new Set();
    for (const it of items) {
      if (!it.doc) continue;
      let target = it.doc;
      let ams = it.amendments;
      let vbhn = it.vbhn;
      if (it.level === "expired") {
        if (it.recommendedDoc) {
          target = it.recommendedDoc;
          const r2 = findReplacementAndAmendments(target, useDate, idx.docs);
          ams = r2.activeAmendments;
          vbhn = r2.consolidations[0] || null;
        } else {
          continue; // Loại bỏ văn bản đã hết hiệu lực không có bản thay thế
        }
      }
      if (!normSeen.has(target.key)) {
        normSeen.add(target.key);
        normalizedDocs.push({ doc: target, amendments: ams, vbhn });
      }
    }
    normalizedDocs.sort((a, b) => {
      const rd = docRank(a.doc) - docRank(b.doc);
      if (rd !== 0) return rd;
      return String(a.doc.ngay_ban_hanh || "").localeCompare(String(b.doc.ngay_ban_hanh || ""));
    });

    const normalizedLines = normalizedDocs.map((x) => formatFormalCitation(x.doc, x.amendments, x.vbhn));
    // Giữ lại các dòng "Căn cứ ..." ngoài kho (như Luật Tổ chức chính quyền địa phương, Hiến pháp...) ở đầu/cuối nếu người dùng có nhập
    const unknownLines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => /^căn cứ\b/i.test(l))
      .filter((l) => {
        const hitDocs = [];
        let mm;
        const r2 = new RegExp(citeRe.source, "gi");
        while ((mm = r2.exec(l)) !== null) {
          const found = findDocByCitation(mm[0], idx);
          if (found) hitDocs.push(found);
        }
        return hitDocs.length === 0;
      })
      .map((l) => (l.endsWith(";") ? l : l.replace(/\.+$/, "") + ";"));

    const finalLines = [...unknownLines, ...normalizedLines];

    const stats = {
      total: items.length,
      expired: items.filter((x) => x.level === "expired").length,
      amended: items.filter((x) => x.level === "amended").length,
      upcoming: items.filter((x) => x.level === "upcoming").length,
      active: items.filter((x) => x.level === "active").length,
      unknown: items.filter((x) => x.level === "unknown").length,
    };

    return { signDate: useDate, text, tokens, items, finalLines, stats };
  }

  // Đọc trực tiếp text từ file .docx dự thảo 100% trên trình duyệt (zero server upload!)
  async function extractTextFromDocxFile(file) {
    const buf = await file.arrayBuffer();
    const u8 = new Uint8Array(buf);
    const dv = new DataView(buf);
    // Tìm EOCD signature 0x06054b50
    let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65558); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) throw new Error("Tệp .docx không đúng định dạng ZIP.");
    const cdSize = dv.getUint32(eocd + 12, true);
    const cdOffset = dv.getUint32(eocd + 16, true);
    const dec = new TextDecoder("utf-8");

    let pos = cdOffset;
    while (pos < cdOffset + cdSize) {
      if (dv.getUint32(pos, true) !== 0x02014b50) break;
      const compMethod = dv.getUint16(pos + 10, true);
      const compSize = dv.getUint32(pos + 20, true);
      const nameLen = dv.getUint16(pos + 28, true);
      const extraLen = dv.getUint16(pos + 30, true);
      const cmtLen = dv.getUint16(pos + 32, true);
      const localOff = dv.getUint32(pos + 42, true);
      const name = dec.decode(u8.subarray(pos + 46, pos + 46 + nameLen));
      pos += 46 + nameLen + extraLen + cmtLen;

      if (name === "word/document.xml") {
        const lNameLen = dv.getUint16(localOff + 26, true);
        const lExtraLen = dv.getUint16(localOff + 28, true);
        const dataStart = localOff + 30 + lNameLen + lExtraLen;
        const rawEntry = u8.subarray(dataStart, dataStart + compSize);
        let xmlText = "";
        if (compMethod === 0) {
          xmlText = dec.decode(rawEntry);
        } else if (compMethod === 8 && typeof DecompressionStream !== "undefined") {
          const ds = new DecompressionStream("deflate-raw");
          const stream = new Blob([rawEntry]).stream().pipeThrough(ds);
          xmlText = await new Response(stream).text();
        } else {
          throw new Error("Trình duyệt không hỗ trợ giải nén deflate-raw cho file .docx này.");
        }
        return xmlText
          .replace(/<\/w:p>/g, "\n")
          .replace(/<w:br[^>]*\/>/g, "\n")
          .replace(/<[^>]+>/g, "")
          .replace(/&amp;/g, "&")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/&quot;/g, '"')
          .replace(/&apos;/g, "'")
          .replace(/\n{2,}/g, "\n")
          .trim();
      }
    }
    throw new Error("Không tìm thấy nội dung word/document.xml trong tệp .docx.");
  }

  let _lastBasisResult = null;

  function renderBasisCheckResult(res) {
    _lastBasisResult = res;
    const out = document.getElementById("basisCheckOutput");
    if (!out) return;

    if (!res.text.trim()) {
      out.innerHTML = `<div class="bc-empty">Hãy dán đoạn <em>"Căn cứ..."</em> (hoặc bấm 1 trong 2 nút Mẫu thử phía trên / tải tệp <code>.docx</code> dự thảo) rồi bấm <strong>Rà soát ngay</strong>.</div>`;
      return;
    }

    // Dựng preview có highlight màu theo từng token
    let cursor = 0;
    let previewHtml = "";
    for (const tk of res.tokens) {
      if (tk.start < cursor) continue;
      previewHtml += esc(res.text.slice(cursor, tk.start));
      const cls = `bc-tok bc-tok-${tk.level}`;
      if (tk.doc) {
        previewHtml += `<button type="button" class="${cls}" data-lt-open-doc="${esc(tk.doc.key)}" title="${esc(tk.badge)} — Bấm để mở trang chi tiết">${esc(tk.raw)}</button>`;
      } else {
        previewHtml += `<span class="${cls}" title="${esc(tk.badge)}">${esc(tk.raw)}</span>`;
      }
      cursor = tk.end;
    }
    previewHtml += esc(res.text.slice(cursor));

    const summaryBadges = `
      <div class="bc-kpi-row">
        <span class="badge badge-verify">🔍 Phát hiện: ${res.stats.total} văn bản</span>
        ${res.stats.expired ? `<span class="badge badge-expired">🔴 Hết hiệu lực / Thay thế: ${res.stats.expired}</span>` : ""}
        ${res.stats.amended ? `<span class="badge badge-upcoming">🟡 Có sửa đổi / VBHN: ${res.stats.amended}</span>` : ""}
        ${res.stats.upcoming ? `<span class="badge badge-upcoming">🔵 Chưa hiệu lực tại ${fmtDate(res.signDate)}: ${res.stats.upcoming}</span>` : ""}
        ${res.stats.active ? `<span class="badge badge-active">🟢 Hợp lệ: ${res.stats.active}</span>` : ""}
      </div>
    `;

    const rowsHtml = res.items.length
      ? `<div class="bc-table-wrap"><table class="data-table bc-table">
          <thead>
            <tr>
              <th style="width:42px;text-align:center;">TT</th>
              <th style="width:24%;">Văn bản trích trong dự thảo</th>
              <th style="width:22%;">Trạng thái tại ${fmtDate(res.signDate)}</th>
              <th>Khuyến nghị xử lý</th>
            </tr>
          </thead>
          <tbody>
            ${res.items
              .map((it, idx) => {
                const pillCls =
                  it.level === "expired"
                    ? "badge-expired"
                    : it.level === "amended" || it.level === "upcoming"
                    ? "badge-upcoming"
                    : it.level === "active"
                    ? "badge-active"
                    : "badge-verify";
                const jumpBtns = [];
                if (it.doc) {
                  jumpBtns.push(`<button type="button" class="feed-action-link" data-lt-open-doc="${esc(it.doc.key)}">Xem ${esc(it.doc.so)}</button>`);
                }
                if (it.recommendedDoc) {
                  jumpBtns.push(`<button type="button" class="feed-action-link" data-lt-open-doc="${esc(it.recommendedDoc.key)}">Mở VB thay thế ${esc(it.recommendedDoc.so)}</button>`);
                  if (it.doc) {
                    jumpBtns.push(`<button type="button" class="feed-action-link" data-lt-cmp-old="${esc(it.doc.key)}" data-lt-cmp-new="${esc(it.recommendedDoc.key)}">So sánh cũ ↔ mới</button>`);
                  }
                } else if (it.vbhn) {
                  jumpBtns.push(`<button type="button" class="feed-action-link" data-lt-open-doc="${esc(it.vbhn.key)}">Mở VBHN ${esc(it.vbhn.so)}</button>`);
                }
                return `<tr>
                  <td style="text-align:center;font-weight:700;">${idx + 1}</td>
                  <td>
                    <strong>${esc(it.doc ? it.doc.so : it.raw)}</strong>
                    ${it.doc ? `<div style="font-size:0.79rem;color:var(--ink-muted);">${esc(it.doc.ten_ngan || "")}</div>` : ""}
                  </td>
                  <td><span class="badge ${pillCls}">${esc(it.badge)}</span></td>
                  <td>
                    <div style="font-size:0.86rem;line-height:1.5;">${esc(it.advice)}</div>
                    ${jumpBtns.length ? `<div class="feed-links-row" style="margin-top:4px;">${jumpBtns.join('<span class="feed-sep">|</span>')}</div>` : ""}
                  </td>
                </tr>`;
              })
              .join("")}
          </tbody>
        </table></div>`
      : `<div class="bc-empty">Chưa phát hiện số hiệu văn bản nào (VD: <code>96/2018/NĐ-CP</code>, <code>114/2018/NĐ-CP</code>, <code>Luật Đất đai 2024</code>).</div>`;

    const fixedText = res.finalLines.join("\n");
    const fixedBox = res.finalLines.length
      ? `<div class="bc-fixed-box">
          <div class="bc-fixed-head">
            <strong>✨ Đoạn "Căn cứ pháp lý" đã chuẩn hóa theo NĐ 30/2020/NĐ-CP (sắp xếp đúng thứ bậc hiệu lực)</strong>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" id="bcCopyFixedBtn">📋 Sao chép đoạn Căn cứ</button>
              <button type="button" class="btn btn-primary btn-sm" id="bcExportDocxBtn">📝 Xuất Word (.docx)</button>
            </div>
          </div>
          <pre class="bc-fixed-pre" id="bcFixedPre">${esc(fixedText)}</pre>
        </div>`
      : "";

    out.innerHTML = `
      ${summaryBadges}
      <div class="bc-preview-box">
        <div class="bc-preview-lbl">Văn bản dự thảo đã đánh dấu màu (bấm vào từng số hiệu để xem chi tiết):</div>
        <div class="bc-preview-body">${previewHtml.replace(/\n/g, "<br>")}</div>
      </div>
      ${rowsHtml}
      ${fixedBox}
    `;

    out.querySelectorAll("[data-lt-open-doc]").forEach((b) => {
      b.addEventListener("click", () => {
        if (global.DOC_DETAIL?.open) global.DOC_DETAIL.open(b.dataset.ltOpenDoc, { tab: "summary" });
      });
    });
    out.querySelectorAll("[data-lt-cmp-old]").forEach((b) => {
      b.addEventListener("click", () => {
        if (app().openCompare) app().openCompare(b.dataset.ltCmpOld, b.dataset.ltCmpNew);
      });
    });
    document.getElementById("bcCopyFixedBtn")?.addEventListener("click", () => {
      navigator.clipboard?.writeText(fixedText);
      toast("Đã sao chép đoạn Căn cứ pháp lý chuẩn NĐ 30/2020.");
    });
    document.getElementById("bcExportDocxBtn")?.addEventListener("click", () => {
      if (!global.DOCX_EXPORT?.exportBasisBlockDocx) return;
      global.DOCX_EXPORT.exportBasisBlockDocx({
        signDateFmt: fmtDate(res.signDate),
        lines: res.finalLines,
        auditRows: res.items.map((it) => ({
          cited: it.doc ? `${it.doc.so} (${it.doc.ten_ngan || ""})` : it.raw,
          statusText: it.badge,
          colorHex: it.colorHex,
          advice: it.advice,
        })),
      });
      toast("Đã xuất file Word (.docx) Căn cứ pháp lý chuẩn NĐ 30/2020.");
    });
  }

  function initBasisChecker() {
    const ta = document.getElementById("basisCheckInput");
    const dateEl = document.getElementById("basisCheckDate");
    const runBtn = document.getElementById("basisCheckRunBtn");
    const clearBtn = document.getElementById("basisCheckClearBtn");
    const fileInp = document.getElementById("basisDocxUpload");
    if (!ta || !runBtn) return;

    if (dateEl && !dateEl.value) {
      dateEl.value = (app().getRefDate && app().getRefDate()) || todayIso();
    }

    const execute = () => {
      const r = analyzeBasisText(ta.value, dateEl?.value || todayIso());
      renderBasisCheckResult(r);
    };

    runBtn.addEventListener("click", execute);
    dateEl?.addEventListener("change", () => {
      if (ta.value.trim()) execute();
    });
    clearBtn?.addEventListener("click", () => {
      ta.value = "";
      renderBasisCheckResult(analyzeBasisText("", dateEl?.value || todayIso()));
    });

    document.querySelectorAll("[data-basis-sample]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.basisSample;
        if (BASIS_SAMPLES[key]) {
          ta.value = BASIS_SAMPLES[key];
          execute();
        }
      });
    });

    fileInp?.addEventListener("change", async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      try {
        let txt = "";
        if (/\.docx$/i.test(f.name)) {
          txt = await extractTextFromDocxFile(f);
        } else {
          txt = await f.text();
        }
        ta.value = txt.slice(0, 18000);
        toast(`Đã trích xuất nội dung từ "${f.name}" để rà soát căn cứ.`);
        execute();
      } catch (err) {
        toast(`Không đọc được tệp: ${err.message || "định dạng không hợp lệ"}`);
      } finally {
        fileInp.value = "";
      }
    });
  }

  /* ==========================================================================
     PHẦN 2: ĐIỀN BIỂU MẪU THÔNG MINH & XUẤT WORD (.DOCX) CHUẨN NĐ 30/2020
     ========================================================================== */
  const QUICK_TEMPLATES = [
    {
      id: "tl_don_cap_phep",
      match: (f) => /40\/2023|40\/2026/i.test(f.so_vb || "") && /01/i.test(f.so || "") && /đơn đề nghị/i.test(f.ten || ""),
      shortLabel: "Đơn cấp phép hành lang TL (Mẫu 01 NĐ 40)",
      pillar: "thuy-loi",
      formCode: "Mẫu số 01",
      formSubNote: "(Ban hành kèm theo Nghị định số 40/2023/NĐ-CP & sửa đổi tại NĐ 40/2026/NĐ-CP)",
      headerStyle: "petition",
      title: "ĐƠN ĐỀ NGHỊ CẤP GIẤY PHÉP HOẠT ĐỘNG TRONG PHẠM VI BẢO VỆ CÔNG TRÌNH THỦY LỢI",
      defaultRecipient: "Sở Nông nghiệp và Môi trường tỉnh/thành phố ............",
      signerRole: "TỔ CHỨC / CÁ NHÂN ĐỀ NGHỊ CẤP PHÉP",
      fields: [
        { k: "applicant", lbl: "Tên tổ chức / cá nhân đề nghị cấp phép", req: true, profileKey: "orgName", ph: "VD: Công ty TNHH Xây dựng ABC / Ông Nguyễn Văn A" },
        { k: "applicantAddr", lbl: "Địa chỉ trụ sở / nơi cư trú", profileKey: "address", ph: "Số nhà, đường, xã/phường, tỉnh/thành phố" },
        { k: "applicantId", lbl: "Số ĐKKD / CCCD & Điện thoại liên hệ", profileKey: "phone", ph: "CCCD/MST: ... — SĐT: ..." },
        { k: "requestType", lbl: "Loại đề nghị", type: "select", opts: ["Cấp mới giấy phép", "Cấp lại giấy phép", "Gia hạn giấy phép", "Điều chỉnh nội dung giấy phép"] },
        { k: "workName", lbl: "Tên công trình thủy lợi bị tác động", req: true, ph: "VD: Kênh chính Bắc / Hồ chứa nước Sông Quao" },
        { k: "activity", lbl: "Hoạt động đề nghị cấp phép (theo Điều 44 Luật Thủy lợi)", type: "textarea", req: true, ph: "VD: Xây dựng cầu giao thông vượt kênh chính tại lý trình K3+250; lắp đặt đường ống cấp nước qua bờ kênh..." },
        { k: "location", lbl: "Vị trí / Lý trình thực hiện", ph: "Xã/phường..., tỉnh..., từ K...+... đến K...+..." },
        { k: "scale", lbl: "Quy mô, thông số kỹ thuật chủ yếu", type: "textarea", ph: "Khẩu độ, cao trình đáy dầm, khoảng cách từ chân công trình thủy lợi..." },
        { k: "duration", lbl: "Thời gian đề nghị thực hiện", ph: "VD: 24 tháng kể từ ngày được cấp phép" },
      ],
      buildSections: (v) => [
        {
          heading: "I. THÔNG TIN TỔ CHỨC, CÁ NHÂN ĐỀ NGHỊ CẤP PHÉP",
          paragraphs: [
            { label: "1. Tên tổ chức/cá nhân", value: v.applicant },
            { label: "2. Địa chỉ liên hệ", value: v.applicantAddr },
            { label: "3. Giấy ĐKKD / CCCD & Điện thoại", value: v.applicantId },
            { label: "4. Hình thức đề nghị", value: v.requestType },
          ],
        },
        {
          heading: "II. NỘI DUNG ĐỀ NGHỊ CẤP PHÉP HOẠT ĐỘNG",
          paragraphs: [
            { label: "1. Tên công trình thủy lợi", value: v.workName },
            { label: "2. Nội dung hoạt động trong phạm vi bảo vệ", value: v.activity },
            { label: "3. Vị trí, lý trình thực hiện", value: v.location },
            { label: "4. Quy mô, thông số kỹ thuật chính", value: v.scale },
            { label: "5. Thời gian đề nghị cấp phép", value: v.duration },
          ],
        },
        {
          heading: "III. CAM KẾT CỦA TỔ CHỨC, CÁ NHÂN",
          paragraphs: [
            "Tổ chức/cá nhân xin cam kết chấp hành nghiêm các quy định của Luật Thủy lợi số 08/2017/QH14, Nghị định số 40/2023/NĐ-CP (sửa đổi tại Nghị định số 40/2026/NĐ-CP), bảo đảm an toàn tuyệt đối công trình thủy lợi, không gây cản trở dòng chảy và hoàn trả nguyên trạng sau khi thi công. Kính đề nghị Quý cơ quan xem xét, cấp Giấy phép theo quy định.",
          ],
        },
      ],
    },
    {
      id: "tl_giay_phep",
      match: (f) => /40\/2023|40\/2026/i.test(f.so_vb || "") && /02/i.test(f.so || "") && /giấy phép/i.test(f.ten || ""),
      shortLabel: "Giấy phép hoạt động hành lang TL (Mẫu 02 NĐ 40)",
      pillar: "thuy-loi",
      formCode: "Mẫu số 02",
      headerStyle: "official",
      title: "GIẤY PHÉP",
      subtitle: "Hoạt động trong phạm vi bảo vệ công trình thủy lợi",
      signerRole: "THỦ TRƯỞNG CƠ QUAN CẤP PHÉP",
      basisLines: [
        "Căn cứ Luật Thủy lợi số 08/2017/QH14 ngày 19 tháng 6 năm 2017;",
        "Căn cứ Nghị định số 67/2018/NĐ-CP ngày 14 tháng 5 năm 2018 của Chính phủ (được sửa đổi, bổ sung tại Nghị định số 40/2023/NĐ-CP và Nghị định số 40/2026/NĐ-CP);",
        "Xét Đơn đề nghị và hồ sơ đề nghị cấp phép hoạt động trong phạm vi bảo vệ công trình thủy lợi;",
      ],
      fields: [
        { k: "docNo", lbl: "Số Giấy phép", ph: "VD: 12/GP-SNNMT" },
        { k: "grantee", lbl: "Tổ chức / cá nhân được cấp phép", req: true, ph: "Tên tổ chức/cá nhân được cấp phép" },
        { k: "granteeAddr", lbl: "Địa chỉ", ph: "Địa chỉ trụ sở / nơi cư trú" },
        { k: "workName", lbl: "Tên công trình thủy lợi", req: true, ph: "VD: Hệ thống kênh chính..." },
        { k: "activity", lbl: "Tên hoạt động được cấp phép", type: "textarea", req: true, ph: "Nội dung, quy mô hoạt động được phép thực hiện" },
        { k: "location", lbl: "Vị trí thực hiện", ph: "Lý trình, xã/phường, tỉnh/thành phố" },
        { k: "term", lbl: "Thời hạn Giấy phép", ph: "VD: 03 năm kể từ ngày ký" },
        { k: "conditions", lbl: "Yêu cầu kỹ thuật & điều kiện bảo đảm an toàn", type: "textarea", ph: "Thi công ngoài mùa mưa lũ; phối hợp đơn vị quản lý khai thác công trình thủy lợi giám sát..." },
      ],
      buildSections: (v) => [
        {
          heading: "Điều 1. Cho phép tổ chức/cá nhân thực hiện hoạt động sau:",
          paragraphs: [
            { label: "1. Tên tổ chức/cá nhân được cấp phép", value: v.grantee },
            { label: "2. Địa chỉ", value: v.granteeAddr },
            { label: "3. Tên công trình thủy lợi", value: v.workName },
            { label: "4. Nội dung, quy mô hoạt động", value: v.activity },
            { label: "5. Vị trí thực hiện", value: v.location },
            { label: "6. Thời hạn của Giấy phép", value: v.term },
          ],
        },
        {
          heading: "Điều 2. Yêu cầu và nghĩa vụ của tổ chức, cá nhân được cấp phép",
          paragraphs: [
            v.conditions || "Thực hiện đúng vị trí, quy mô, phương án kỹ thuật đã được thẩm định; phối hợp chặt chẽ với đơn vị quản lý khai thác công trình thủy lợi trong suốt quá trình thi công; chịu trách nhiệm bồi thường nếu gây hư hỏng công trình.",
          ],
        },
        {
          heading: "Điều 3. Hiệu lực thi hành",
          paragraphs: [
            "Giấy phép này có hiệu lực kể từ ngày ký. Tổ chức/cá nhân được cấp phép và đơn vị quản lý khai thác công trình thủy lợi chịu trách nhiệm thi hành Giấy phép này./.",
          ],
        },
      ],
      recipientsList: ["Như Điều 1", "Đơn vị quản lý khai thác CTTL", "UBND cấp xã nơi thực hiện", "Lưu: VT, QLTL"],
    },
    {
      id: "tl_to_khai_dap",
      match: (f) => /114\/2018|118\/2026/i.test(f.so_vb || "") && /01/i.test(f.so || "") && /tờ khai|đăng ký/i.test(f.ten || ""),
      shortLabel: "Tờ khai đăng ký an toàn đập (Mẫu 01 NĐ 114/VBHN 118)",
      pillar: "thuy-loi",
      formCode: "Mẫu số 01 — Phụ lục II",
      formSubNote: "(Ban hành kèm theo NĐ 114/2018/NĐ-CP & VBHN 118/2026/VBHN-NĐ-BNNMT)",
      headerStyle: "official",
      title: "TỜ KHAI ĐĂNG KÝ AN TOÀN ĐẬP, HỒ CHỨA NƯỚC",
      defaultRecipient: "Sở Nông nghiệp và Môi trường tỉnh/thành phố ............",
      signerRole: "ĐẠI DIỆN TỔ CHỨC / CÁ NHÂN KHAI THÁC ĐẬP",
      fields: [
        { k: "damName", lbl: "Tên đập, hồ chứa nước", req: true, ph: "VD: Hồ chứa nước Đá Bàn" },
        { k: "damLoc", lbl: "Vị trí xây dựng (xã, tỉnh)", req: true, ph: "Xã ..., tỉnh ..." },
        { k: "damClass", lbl: "Phân loại đập (Điều 3 NĐ 114 / VBHN 118)", type: "select", opts: ["Đập quan trọng đặc biệt", "Đập lớn (H ≥ 15m hoặc W ≥ 3 triệu m³)", "Đập vừa (10m ≤ H < 15m hoặc 0,5 ≤ W < 3 triệu m³)", "Đập nhỏ (H < 10m và W < 0,5 triệu m³)"] },
        { k: "damHeight", lbl: "Chiều cao đập lớn nhất Hmax (m)", ph: "VD: 24,5 m" },
        { k: "damLength", lbl: "Chiều dài đỉnh đập (m) & Loại đập", ph: "VD: 320 m — Đập đất đồng chất" },
        { k: "capacity", lbl: "Dung tích toàn bộ Wtb (triệu m³) & MNDBT", ph: "VD: 12,5 triệu m³ · MNDBT: +48,50 m" },
        { k: "spillway", lbl: "Tràn xả lũ (loại tràn, cửa van, Qtk)", ph: "VD: Tràn tự do rộng 35m / có 03 cửa van phẳng, Qmax = 420 m³/s" },
        { k: "yearBuilt", lbl: "Năm hoàn thành & Năm sửa chữa/kiểm định gần nhất", ph: "VD: Hoàn thành 1998 · Kiểm định gần nhất: 2022" },
        { k: "statusNote", lbl: "Hiện trạng kỹ thuật & hệ thống quan trắc", type: "textarea", ph: "Thân đập ổn định, thấm qua vai phải nhỏ; đã lắp mốc quan trắc chuyển vị & thiết bị đo mực nước tự động..." },
      ],
      buildSections: (v) => [
        {
          heading: "I. THÔNG TIN CHUNG VỀ ĐẬP, HỒ CHỨA NƯỚC",
          paragraphs: [
            { label: "1. Tên đập, hồ chứa nước", value: v.damName },
            { label: "2. Vị trí xây dựng", value: v.damLoc },
            { label: "3. Phân loại đập, hồ chứa", value: v.damClass },
            { label: "4. Năm đưa vào khai thác / kiểm định gần nhất", value: v.yearBuilt },
          ],
        },
        {
          heading: "II. BẢNG THÔNG SỐ KỸ THUẬT CHỦ YẾU",
          table: {
            headers: ["TT", "Thông số kỹ thuật", "Giá trị / Mô tả"],
            widths: [750, 3600, 5004],
            rows: [
              ["1", "Chiều cao đập lớn nhất (Hmax)", v.damHeight || "—"],
              ["2", "Chiều dài đỉnh đập & kết cấu đập", v.damLength || "—"],
              ["3", "Dung tích toàn bộ & mực nước dâng bình thường", v.capacity || "—"],
              ["4", "Tràn xả lũ & lưu lượng xả thiết kế", v.spillway || "—"],
            ],
          },
        },
        {
          heading: "III. HIỆN TRẠNG AN TOÀN ĐẬP & CAM KẾT",
          paragraphs: [
            v.statusNote || "Công trình hiện vận hành bình thường; đơn vị quản lý khai thác cam kết thông số kê khai đúng với hồ sơ hoàn công và hiện trạng thực tế công trình.",
          ],
        },
      ],
    },
    {
      id: "tl_bao_cao_dap",
      match: (f) => /114\/2018|118\/2026/i.test(f.so_vb || "") && /báo cáo/i.test(f.ten || ""),
      shortLabel: "Báo cáo hiện trạng an toàn đập trước mùa mưa lũ (NĐ 114/VBHN 118)",
      pillar: "thuy-loi",
      formCode: "Mẫu số 02 — Phụ lục III",
      headerStyle: "official",
      title: "BÁO CÁO HIỆN TRẠNG AN TOÀN ĐẬP, HỒ CHỨA NƯỚC TRƯỚC MÙA MƯA LŨ",
      defaultRecipient: "Sở Nông nghiệp và Môi trường / Ban Chỉ huy Phòng thủ dân sự tỉnh",
      signerRole: "GIÁM ĐỐC / THỦ TRƯỞNG ĐƠN VỊ KHAI THÁC",
      fields: [
        { k: "docNo", lbl: "Số Báo cáo", ph: "VD: 45/BC-KTCTTL" },
        { k: "damName", lbl: "Tên đập / Danh sách hồ chứa báo cáo", req: true, ph: "VD: Hồ chứa nước ... (hoặc 12 hồ chứa do Công ty quản lý)" },
        { k: "bodyState", lbl: "1. Hiện trạng thân đập, mái đập, thấm, lún nứt", type: "textarea", ph: "Mái thượng/hạ lưu ổn định; không phát hiện mạch sủi, sạt trượt..." },
        { k: "gateState", lbl: "2. Hiện trạng tràn xả lũ, cống lấy nước & thiết bị cơ khí–điện", type: "textarea", ph: "Đã chạy thử cửa van, máy phát điện dự phòng hoạt động tốt..." },
        { k: "monitorState", lbl: "3. Công tác quan trắc, kiểm định & phương án ứng phó thiên tai", type: "textarea", ph: "Đã phê duyệt Phương án ứng phó tình huống khẩn cấp; thiết bị đo mưa/mực nước truyền tin ổn định..." },
        { k: "proposal", lbl: "4. Đánh giá mức độ an toàn & Kiến nghị sửa chữa, kinh phí", type: "textarea", ph: "Đủ điều kiện tích nước an toàn trong mùa mưa lũ; kiến nghị bổ sung kinh phí sửa chữa..." },
      ],
      buildSections: (v) => [
        {
          heading: "I. THÔNG TIN CÔNG TRÌNH BÁO CÁO",
          paragraphs: [
            { label: "Đập, hồ chứa nước báo cáo", value: v.damName },
            "Thực hiện quy định tại Nghị định số 114/2018/NĐ-CP (hợp nhất tại Văn bản hợp nhất số 118/2026/VBHN-NĐ-BNNMT ngày 01/12/2026), đơn vị báo cáo kết quả kiểm tra hiện trạng an toàn đập, hồ chứa nước trước mùa mưa lũ như sau:",
          ],
        },
        {
          heading: "II. KẾT QUẢ KIỂM TRA HIỆN TRẠNG CÔNG TRÌNH",
          paragraphs: [
            { label: "1. Thân đập, mái đập và tình hình thấm", value: v.bodyState },
            { label: "2. Tràn xả lũ, cống lấy nước và cửa van", value: v.gateState },
            { label: "3. Quan trắc, kiểm định và phương án PCTT", value: v.monitorState },
          ],
        },
        {
          heading: "III. ĐÁNH GIÁ CHUNG VÀ KIẾN NGHỊ",
          paragraphs: [v.proposal || "Công trình bảo đảm an toàn tích nước phục vụ sản xuất và phòng, chống lũ năm nay. Kính đề nghị Sở Nông nghiệp và Môi trường tổng hợp, theo dõi."],
        },
      ],
      recipientsList: ["Như trên", "UBND cấp xã vùng hạ du", "Lưu: VT, KT"],
    },
    {
      id: "tl_ho_tro_gia",
      match: (f) => /115\/2026|96\/2018|73\/2018/i.test(f.so_vb || ""),
      shortLabel: "Bảng kê diện tích & dự toán hỗ trợ thủy lợi phí (NĐ 115/2026)",
      pillar: "thuy-loi",
      formCode: "Biểu tổng hợp theo NĐ 115/2026/NĐ-CP",
      headerStyle: "official",
      title: "BẢNG TỔNG HỢP DIỆN TÍCH VÀ KINH PHÍ HỖ TRỢ SỬ DỤNG SẢN PHẨM, DỊCH VỤ CÔNG ÍCH THỦY LỢI",
      defaultRecipient: "Sở Nông nghiệp và Môi trường / Sở Tài chính",
      signerRole: "THỦ TRƯỞNG ĐƠN VỊ KHAI THÁC",
      fields: [
        { k: "docNo", lbl: "Số hiệu văn bản", ph: "VD: 28/BK-KTCTTL" },
        { k: "period", lbl: "Kỳ / Năm dự toán quyết toán", ph: "VD: Vụ Đông Xuân và Hè Thu năm 2026" },
        { k: "areaPump", lbl: "Diện tích tưới/tiêu bằng Bơm (ha)", type: "number", ph: "120" },
        { k: "ratePump", lbl: "Đơn giá hỗ trợ Bơm (nghìn đồng/ha/vụ)", type: "number", ph: "1629" },
        { k: "areaGrav", lbl: "Diện tích tưới/tiêu bằng Trọng lực (ha)", type: "number", ph: "350" },
        { k: "rateGrav", lbl: "Đơn giá hỗ trợ Trọng lực (nghìn đồng/ha/vụ)", type: "number", ph: "1140" },
        { k: "seasons", lbl: "Số vụ / năm", type: "number", ph: "2" },
        { k: "note", lbl: "Thuyết minh căn cứ áp giá địa phương", type: "textarea", ph: "Áp dụng theo NĐ 115/2026/NĐ-CP và Quyết định giá cụ thể của UBND tỉnh..." },
      ],
      buildSections: (v) => {
        const s = Math.max(1, Number(v.seasons) || 2);
        const aP = Math.max(0, Number(v.areaPump) || 0);
        const rP = Math.max(0, Number(v.ratePump) || 0);
        const tP = aP * rP * s;
        const aG = Math.max(0, Number(v.areaGrav) || 0);
        const rG = Math.max(0, Number(v.rateGrav) || 0);
        const tG = aG * rG * s;
        const fmtN = (n) => Math.round(n).toLocaleString("vi-VN");
        return [
          {
            heading: `I. BẢNG TỔNG HỢP KINH PHÍ HỖ TRỢ (${v.period || "NĂM 2026"})`,
            table: {
              headers: ["TT", "Biện pháp công trình", "Diện tích (ha)", "Số vụ", "Đơn giá (1.000đ/ha)", "Thành tiền (1.000đ)"],
              widths: [650, 2600, 1400, 900, 1800, 2004],
              rows: [
                ["1", "Tưới, tiêu bằng động lực (Bơm)", fmtN(aP), String(s), fmtN(rP), fmtN(tP)],
                ["2", "Tưới, tiêu bằng trọng lực", fmtN(aG), String(s), fmtN(rG), fmtN(tG)],
                ["", "TỔNG CỘNG", fmtN(aP + aG), String(s), "—", fmtN(tP + tG)],
              ],
            },
          },
          {
            heading: "II. THUYẾT MINH CĂN CỨ LẬP DỰ TOÁN",
            paragraphs: [
              v.note || "Căn cứ Nghị định số 115/2026/NĐ-CP ngày 02/04/2026 của Chính phủ (thay thế NĐ 96/2018/NĐ-CP) và biên bản nghiệm thu diện tích tưới tiêu thực tế có xác nhận của UBND cấp xã.",
            ],
          },
        ];
      },
      recipientsList: ["Sở NN&MT", "Sở Tài chính", "Lưu: VT, KHTC"],
    },
    {
      id: "dd_don_dang_ky",
      match: (f) => /101\/2024|151\/2025/i.test(f.so_vb || "") && /đăng ký|biến động/i.test(f.ten || ""),
      shortLabel: "Đơn đăng ký đất đai / biến động (Mẫu 04/ĐK · 11/ĐK NĐ 101)",
      pillar: "dat-dai",
      formCode: "Mẫu số 04/ĐK (hoặc 11/ĐK)",
      formSubNote: "(Ban hành kèm theo Nghị định số 101/2024/NĐ-CP ngày 29/7/2024 của Chính phủ)",
      headerStyle: "petition",
      title: "ĐƠN ĐĂNG KÝ ĐẤT ĐAI, TÀI SẢN GẮN LIỀN VỚI ĐẤT / ĐĂNG KÝ BIẾN ĐỘNG",
      defaultRecipient: "Ủy ban nhân dân xã/phường ............ / Chi nhánh Văn phòng Đăng ký đất đai ............",
      signerRole: "NGƯỜI VIẾT ĐƠN",
      fields: [
        { k: "userName", lbl: "1. Người sử dụng đất / Chủ sở hữu tài sản", req: true, profileKey: "signerName", ph: "Họ và tên cá nhân hoặc tên tổ chức" },
        { k: "userId", lbl: "Số CCCD / ĐKKD & Ngày cấp", ph: "CCCD số ... cấp ngày ..." },
        { k: "userAddr", lbl: "Địa chỉ thường trú / trụ sở", profileKey: "address", ph: "Thôn/tổ, xã/phường, tỉnh/thành phố" },
        { k: "reqContent", lbl: "2. Nội dung đăng ký / biến động", type: "select", opts: ["Đăng ký đất đai, cấp Giấy chứng nhận lần đầu", "Đăng ký biến động do nhận chuyển nhượng / tặng cho / thừa kế", "Đăng ký chuyển mục đích sử dụng đất", "Cấp đổi / cấp lại Giấy chứng nhận QSDĐ"] },
        { k: "parcel", lbl: "3. Thửa đất số & Tờ bản đồ số", req: true, ph: "Thửa đất số: ... — Tờ bản đồ số: ..." },
        { k: "parcelAddr", lbl: "Địa chỉ thửa đất", ph: "Xã/phường ..., tỉnh/thành phố ..." },
        { k: "area", lbl: "Diện tích (m²) & Hình thức sử dụng", ph: "VD: 245,0 m² (Sử dụng riêng)" },
        { k: "purpose", lbl: "Mục đích sử dụng & Thời hạn sử dụng", ph: "VD: Đất ở tại nông thôn (ONT) — Lâu dài" },
        { k: "origin", lbl: "Nguồn gốc sử dụng đất & Giấy tờ kèm theo", type: "textarea", ph: "VD: Nhận chuyển nhượng theo Hợp đồng công chứng số ...; kèm bản gốc GCN số ..." },
      ],
      buildSections: (v) => [
        {
          heading: "I. PHẦN KÊ KHAI CỦA NGƯỜI ĐĂNG KÝ",
          paragraphs: [
            { label: "1. Người sử dụng đất, chủ sở hữu tài sản", value: v.userName },
            { label: "   Giấy tờ nhân thân / pháp nhân", value: v.userId },
            { label: "   Địa chỉ liên hệ", value: v.userAddr },
            { label: "2. Nội dung đề nghị đăng ký", value: v.reqContent },
          ],
        },
        {
          heading: "II. THÔNG TIN THỬA ĐẤT ĐĂNG KÝ",
          table: {
            headers: ["Chỉ tiêu thửa đất", "Thông tin kê khai"],
            widths: [3100, 6254],
            rows: [
              ["Thửa đất số / Tờ bản đồ số", v.parcel || "—"],
              ["Địa chỉ thửa đất", v.parcelAddr || "—"],
              ["Diện tích & Hình thức sử dụng", v.area || "—"],
              ["Mục đích & Thời hạn sử dụng", v.purpose || "—"],
              ["Nguồn gốc & Hồ sơ đính kèm", v.origin || "—"],
            ],
          },
        },
        {
          heading: "III. CAM ĐOAN CỦA NGƯỜI VIẾT ĐƠN",
          paragraphs: [
            "Tôi xin cam đoan nội dung kê khai trên đơn là đúng sự thật, thửa đất không có tranh chấp và hoàn toàn chịu trách nhiệm trước pháp luật về nội dung đã kê khai./.",
          ],
        },
      ],
    },
    {
      id: "dd_don_chuyen_md",
      match: (f) => /102\/2024/i.test(f.so_vb || "") && /giao đất|thuê đất|chuyển mục đích/i.test(f.ten || ""),
      shortLabel: "Đơn xin giao đất / thuê đất / chuyển mục đích (NĐ 102/2024)",
      pillar: "dat-dai",
      formCode: "Mẫu số 02c (NĐ 102/2024/NĐ-CP)",
      headerStyle: "petition",
      title: "ĐƠN XIN GIAO ĐẤT / CHO THUÊ ĐẤT / CHO PHÉP CHUYỂN MỤC ĐÍCH SỬ DỤNG ĐẤT",
      defaultRecipient: "Ủy ban nhân dân ............",
      signerRole: "NGƯỜI LÀM ĐƠN",
      fields: [
        { k: "userName", lbl: "1. Người xin giao / thuê / chuyển mục đích", req: true, profileKey: "signerName", ph: "Họ và tên cá nhân hoặc tên tổ chức" },
        { k: "userAddr", lbl: "Địa chỉ & CCCD/ĐKKD", profileKey: "address", ph: "Địa chỉ, số CCCD/MST, điện thoại" },
        { k: "reqType", lbl: "2. Hình thức đề nghị", type: "select", opts: ["Cho phép chuyển mục đích sử dụng đất", "Giao đất có thu tiền sử dụng đất", "Giao đất không thu tiền sử dụng đất", "Cho thuê đất trả tiền hàng năm / một lần"] },
        { k: "parcel", lbl: "3. Vị trí thửa đất (thửa, tờ BĐ, địa chỉ)", req: true, ph: "Thửa ..., tờ BĐ ..., xã/phường ..., tỉnh ..." },
        { k: "area", lbl: "4. Diện tích đề nghị (m²)", req: true, ph: "VD: 150,0 m²" },
        { k: "fromTo", lbl: "5. Chuyển từ loại đất → sang loại đất", ph: "VD: Từ đất trồng cây lâu năm (CLN) sang đất ở nông thôn (ONT)" },
        { k: "reason", lbl: "6. Mục đích & lý do sử dụng đất", type: "textarea", ph: "Xây dựng nhà ở gia đình / thực hiện dự án đầu tư phù hợp quy hoạch sử dụng đất đã được phê duyệt..." },
      ],
      buildSections: (v) => [
        {
          heading: "I. THÔNG TIN NGƯỜI ĐỀ NGHỊ",
          paragraphs: [
            { label: "1. Tên cá nhân / tổ chức", value: v.userName },
            { label: "2. Địa chỉ & thông tin liên hệ", value: v.userAddr },
            { label: "3. Nội dung đề nghị", value: v.reqType },
          ],
        },
        {
          heading: "II. THÔNG TIN KHU ĐẤT / THỬA ĐẤT",
          paragraphs: [
            { label: "1. Vị trí thửa đất", value: v.parcel },
            { label: "2. Diện tích đề nghị", value: v.area },
            { label: "3. Loại đất hiện trạng / sau chuyển mục đích", value: v.fromTo },
            { label: "4. Mục đích, lý do sử dụng đất", value: v.reason },
          ],
        },
        {
          heading: "III. CAM KẾT",
          paragraphs: [
            "Tôi cam kết sử dụng đất đúng mục đích, đúng ranh giới, chấp hành đầy đủ nghĩa vụ tài chính về đất đai theo Nghị định số 103/2024/NĐ-CP và các quy định pháp luật hiện hành./.",
          ],
        },
      ],
    },
    {
      id: "dd_phuong_an_bt",
      match: (f) => /88\/2024/i.test(f.so_vb || ""),
      shortLabel: "Phương án bồi thường, hỗ trợ, tái định cư (NĐ 88/2024)",
      pillar: "dat-dai",
      formCode: "Phương án theo NĐ 88/2024/NĐ-CP",
      headerStyle: "official",
      title: "PHƯƠNG ÁN BỒI THƯỜNG, HỖ TRỢ, TÁI ĐỊNH CƯ KHI NHÀ NƯỚC THU HỒI ĐẤT",
      defaultRecipient: "Ủy ban nhân dân ............ (phê duyệt)",
      signerRole: "ĐƠN VỊ LÀM NHIỆM VỤ BỒI THƯỜNG, GPMB",
      fields: [
        { k: "docNo", lbl: "Số Phương án", ph: "VD: 15/PA-BồiThường" },
        { k: "project", lbl: "Tên dự án / công trình thu hồi đất", req: true, ph: "VD: Dự án Nâng cấp hồ chứa và kênh tưới..." },
        { k: "owner", lbl: "Hộ gia đình / cá nhân có đất bị thu hồi", req: true, ph: "Họ tên chủ hộ, địa chỉ thửa đất" },
        { k: "landArea", lbl: "Diện tích đất thu hồi & loại đất", ph: "VD: 450 m² đất trồng lúa (LUC)" },
        { k: "landComp", lbl: "1. Kinh phí bồi thường về đất (VNĐ)", ph: "VD: 180.000.000 đồng" },
        { k: "assetComp", lbl: "2. Bồi thường tài sản, cây trồng trên đất (VNĐ)", ph: "VD: 45.000.000 đồng" },
        { k: "supportComp", lbl: "3. Hỗ trợ ổn định đời sống, đào tạo chuyển đổi nghề (VNĐ)", ph: "VD: 90.000.000 đồng" },
        { k: "resettlement", lbl: "4. Phương án bố trí tái định cư (nếu có)", type: "textarea", ph: "Không thuộc diện bố trí TĐC / Hoặc bố trí 01 lô tại Khu TĐC..." },
      ],
      buildSections: (v) => [
        {
          heading: "I. THÔNG TIN DỰ ÁN VÀ CHỦ SỬ DỤNG ĐẤT",
          paragraphs: [
            { label: "1. Tên công trình / dự án", value: v.project },
            { label: "2. Hộ gia đình / cá nhân bị thu hồi đất", value: v.owner },
            { label: "3. Diện tích và loại đất thu hồi", value: v.landArea },
          ],
        },
        {
          heading: "II. BẢNG TỔNG HỢP KINH PHÍ BỒI THƯỜNG, HỖ TRỢ",
          table: {
            headers: ["TT", "Hạng mục bồi thường, hỗ trợ", "Số tiền / Nội dung"],
            widths: [750, 4800, 3804],
            rows: [
              ["1", "Bồi thường về đất (Điều 95 Luật Đất đai & NĐ 88/2024)", v.landComp || "0 đồng"],
              ["2", "Bồi thường tài sản, nhà cửa, cây trồng, vật nuôi", v.assetComp || "0 đồng"],
              ["3", "Hỗ trợ ổn định đời sống, đào tạo chuyển đổi nghề", v.supportComp || "0 đồng"],
              ["4", "Bố trí tái định cư", v.resettlement || "Không"],
            ],
          },
        },
      ],
      recipientsList: ["UBND phê duyệt", "Hộ gia đình có đất thu hồi", "Lưu: VT, GPMB"],
    },
  ];

  function buildGenericTemplate(f) {
    const isOfficial = /giấy phép|quyết định|báo cáo|biên bản|phương án|thông báo|bảng/i.test(f.ten || "");
    return {
      id: `generic_${f.k}_${f.so}`,
      pillar: f.pillar,
      formCode: `${f.loai || "Mẫu"} ${f.so || ""}`.trim(),
      formSubNote: `(Kèm theo ${f.so_vb || "văn bản pháp luật"} · ${f.phu_luc || ""})`,
      headerStyle: isOfficial ? "official" : "petition",
      title: String(f.ten || "BIỂU MẪU PHÁP LÝ").toUpperCase(),
      defaultRecipient: "Cơ quan có thẩm quyền giải quyết ............",
      signerRole: isOfficial ? "THỦ TRƯỞNG CƠ QUAN / ĐƠN VỊ" : "NGƯỜI LÀM ĐƠN / ĐẠI DIỆN ĐƠN VỊ",
      basisLines: f.so_vb ? [`Căn cứ ${f.so_vb} (${f.phu_luc_ten || f.ten || ""});`] : [],
      fields: [
        ...(isOfficial ? [{ k: "docNo", lbl: "Số văn bản", ph: "VD: .../BC-..." }] : []),
        { k: "subject", lbl: "Tên tổ chức / cá nhân thực hiện", req: true, profileKey: "orgName", ph: "Tên cơ quan, đơn vị hoặc cá nhân" },
        { k: "addr", lbl: "Địa chỉ & Điện thoại liên hệ", profileKey: "address", ph: "Địa chỉ trụ sở / nơi cư trú, SĐT" },
        { k: "objectName", lbl: "Đối tượng / Công trình / Thửa đất liên quan", req: true, ph: "Tên công trình thủy lợi, hồ đập hoặc thửa đất/hồ sơ" },
        { k: "mainContent", lbl: "Nội dung chi tiết kê khai / đề nghị / báo cáo", type: "textarea", req: true, ph: f.trich || "Ghi rõ các thông số, căn cứ và nội dung cần trình bày..." },
        { k: "attachments", lbl: "Tài liệu đính kèm & Kiến nghị", type: "textarea", ph: "Liệt kê các giấy tờ, bản vẽ, phụ lục kèm theo..." },
      ],
      buildSections: (v) => [
        {
          heading: "I. THÔNG TIN CHUNG",
          paragraphs: [
            { label: "1. Tổ chức / cá nhân", value: v.subject },
            { label: "2. Địa chỉ & liên hệ", value: v.addr },
            { label: "3. Công trình / Thửa đất / Hồ sơ liên quan", value: v.objectName },
          ],
        },
        {
          heading: "II. NỘI DUNG CHI TIẾT",
          paragraphs: [v.mainContent || f.trich || "...................................................................................................."],
        },
        ...(v.attachments
          ? [{ heading: "III. HỒ SƠ ĐÍNH KÈM VÀ KIẾN NGHỊ", paragraphs: [v.attachments] }]
          : []),
      ],
    };
  }

  function resolveTemplateForForm(formObjOrId) {
    if (typeof formObjOrId === "string") {
      const tpl = QUICK_TEMPLATES.find((t) => t.id === formObjOrId);
      if (tpl) {
        const matchedForm = getAllForms().find((f) => tpl.match && tpl.match(f)) || null;
        return { tpl, formObj: matchedForm };
      }
      return null;
    }
    if (formObjOrId && typeof formObjOrId === "object") {
      const matchedTpl = QUICK_TEMPLATES.find((t) => t.match && t.match(formObjOrId));
      return { tpl: matchedTpl || buildGenericTemplate(formObjOrId), formObj: formObjOrId };
    }
    return null;
  }

  function openFormFiller(formObjOrId) {
    const resolved = resolveTemplateForForm(formObjOrId);
    if (!resolved) return;
    const { tpl, formObj } = resolved;
    const prof = loadProfile();

    const backdrop = document.getElementById("formFillerBackdrop");
    const titleEl = document.getElementById("ffModalTitle");
    const subEl = document.getElementById("ffModalSub");
    const bodyEl = document.getElementById("ffModalBody");
    if (!backdrop || !bodyEl) return;

    if (titleEl) titleEl.textContent = `✍️ Điền & Xuất Word (.docx) — ${tpl.formCode || "Biểu mẫu"}`;
    if (subEl) subEl.textContent = `${tpl.title}${formObj ? ` · ${formObj.so_vb} (${formObj.phu_luc}, Tr. ${formObj.trang_tu || 1})` : ""}`;

    const commonHtml = `
      <div class="ff-section-card">
        <div class="ff-section-head">🏛️ Thông tin đầu trang &amp; người ký (tự lưu để dùng lại cho mọi biểu mẫu)</div>
        <div class="form-grid" style="grid-template-columns:1fr 1fr;">
          ${
            tpl.headerStyle === "official"
              ? `<div>
                  <label class="field-lbl" for="ff_orgParent">Cơ quan chủ quản (dòng trên)</label>
                  <input type="text" class="field-ctrl" id="ff_orgParent" value="${esc(prof.orgParent || "UBND TỈNH / SỞ NÔNG NGHIỆP VÀ MÔI TRƯỜNG")}">
                </div>
                <div>
                  <label class="field-lbl" for="ff_orgName">Tên cơ quan / đơn vị ban hành</label>
                  <input type="text" class="field-ctrl" id="ff_orgName" value="${esc(prof.orgName || "ĐƠN VỊ QUẢN LÝ KHAI THÁC CTTL")}">
                </div>`
              : ""
          }
          <div>
            <label class="field-lbl" for="ff_place">Địa danh (Tỉnh / Thành phố)</label>
            <input type="text" class="field-ctrl" id="ff_place" value="${esc(prof.place || "Hà Nội")}" placeholder="VD: Nghệ An, Bình Thuận...">
          </div>
          <div>
            <label class="field-lbl" for="ff_date">Ngày lập biểu mẫu</label>
            <input type="date" class="field-ctrl" id="ff_date" value="${todayIso()}">
          </div>
          ${
            tpl.defaultRecipient
              ? `<div style="grid-column:1/-1;">
                  <label class="field-lbl" for="ff_recipient">Kính gửi</label>
                  <input type="text" class="field-ctrl" id="ff_recipient" value="${esc(tpl.defaultRecipient)}">
                </div>`
              : ""
          }
          <div>
            <label class="field-lbl" for="ff_signerRole">Chức danh người ký</label>
            <input type="text" class="field-ctrl" id="ff_signerRole" value="${esc(tpl.signerRole || prof.signerRole || "NGƯỜI LÀM ĐƠN")}">
          </div>
          <div>
            <label class="field-lbl" for="ff_signerName">Họ và tên người ký</label>
            <input type="text" class="field-ctrl" id="ff_signerName" value="${esc(prof.signerName || "")}" placeholder="Ghi rõ họ và tên">
          </div>
        </div>
      </div>
    `;

    const fieldsHtml = `
      <div class="ff-section-card">
        <div class="ff-section-head">📋 Nội dung chuyên môn của biểu mẫu</div>
        <div class="form-grid" style="grid-template-columns:1fr 1fr;">
          ${tpl.fields
            .map((fd) => {
              const initVal = (fd.profileKey && prof[fd.profileKey]) || "";
              const fullSpan = fd.type === "textarea" || tpl.fields.length <= 5 ? "grid-column:1/-1;" : "";
              let ctrl = "";
              if (fd.type === "textarea") {
                ctrl = `<textarea class="field-ctrl" id="ff_f_${esc(fd.k)}" rows="3" placeholder="${esc(fd.ph || "")}">${esc(initVal)}</textarea>`;
              } else if (fd.type === "select") {
                ctrl = `<select class="field-ctrl" id="ff_f_${esc(fd.k)}">${(fd.opts || []).map((o) => `<option value="${esc(o)}">${esc(o)}</option>`).join("")}</select>`;
              } else if (fd.type === "number") {
                ctrl = `<input type="number" class="field-ctrl" id="ff_f_${esc(fd.k)}" value="${esc(initVal || fd.ph || "")}" step="any">`;
              } else {
                ctrl = `<input type="text" class="field-ctrl" id="ff_f_${esc(fd.k)}" value="${esc(initVal)}" placeholder="${esc(fd.ph || "")}">`;
              }
              return `<div style="${fullSpan}">
                <label class="field-lbl" for="ff_f_${esc(fd.k)}">${esc(fd.lbl)}${fd.req ? ' <span style="color:#b91c1c;">*</span>' : ""}</label>
                ${ctrl}
              </div>`;
            })
            .join("")}
        </div>
      </div>
    `;

    bodyEl.innerHTML = `
      ${commonHtml}
      ${fieldsHtml}
      <div class="ff-actions-bar">
        <button type="button" class="btn btn-primary" id="ffExportDocxBtn">📝 Xuất file Word (.docx) chuẩn NĐ 30/2020</button>
        ${
          formObj && formObj.pdf
            ? `<button type="button" class="btn btn-outline" id="ffOpenOrigPdfBtn">📄 Đối chiếu trang PDF gốc (Tr. ${esc(formObj.trang_tu || 1)})</button>`
            : ""
        }
        <button type="button" class="btn btn-outline" id="ffCancelBtn">Đóng</button>
      </div>
    `;

    backdrop.classList.add("open");

    document.getElementById("ffCancelBtn")?.addEventListener("click", closeFormFiller);
    document.getElementById("ffOpenOrigPdfBtn")?.addEventListener("click", () => {
      if (formObj?.pdf && global.PDF_VIEWER?.open) {
        global.PDF_VIEWER.open(`${formObj.so_vb} · ${formObj.loai} ${formObj.so}: ${formObj.ten}`, formObj.pdf, toast, {
          startPage: Number(formObj.trang_tu) || 1,
          endPage: Number(formObj.trang_den || formObj.trang_tu) || 1,
          pageLabel: formObj.phu_luc || "",
        });
      }
    });

    document.getElementById("ffExportDocxBtn")?.addEventListener("click", () => {
      const vals = {};
      for (const fd of tpl.fields) {
        vals[fd.k] = (document.getElementById(`ff_f_${fd.k}`)?.value || "").trim();
      }
      const orgParent = (document.getElementById("ff_orgParent")?.value || "").trim();
      const orgName = (document.getElementById("ff_orgName")?.value || vals.applicant || vals.subject || "").trim();
      const place = (document.getElementById("ff_place")?.value || "").trim();
      const dateIso = document.getElementById("ff_date")?.value || todayIso();
      const recipient = (document.getElementById("ff_recipient")?.value || "").trim();
      const signerRole = (document.getElementById("ff_signerRole")?.value || tpl.signerRole || "").trim();
      const signerName = (document.getElementById("ff_signerName")?.value || "").trim();

      saveProfile({
        ...(orgParent ? { orgParent } : {}),
        ...(orgName ? { orgName } : {}),
        ...(place ? { place } : {}),
        ...(vals.applicantAddr || vals.userAddr || vals.addr ? { address: vals.applicantAddr || vals.userAddr || vals.addr } : {}),
        ...(vals.applicantId ? { phone: vals.applicantId } : {}),
        ...(signerName ? { signerName } : {}),
      });

      if (!global.DOCX_EXPORT?.exportFilledFormDocx) {
        toast("Không tìm thấy mô-đun xuất Word (.docx).");
        return;
      }

      global.DOCX_EXPORT.exportFilledFormDocx({
        formCode: tpl.formCode,
        formSubNote: tpl.formSubNote,
        headerStyle: tpl.headerStyle,
        orgParent,
        orgName,
        docNo: vals.docNo || "",
        place,
        dateVn: fmtDateLongVn(dateIso),
        title: tpl.title,
        subtitle: tpl.subtitle || "",
        recipient,
        basisLines: tpl.basisLines || [],
        sections: tpl.buildSections(vals),
        recipientsList: tpl.recipientsList || [],
        signerRole,
        signerName,
        filePrefix: `${tpl.formCode || "BieuMau"}_${tpl.id}`,
      });
      toast(`Đã xuất file Word (.docx) chuẩn NĐ 30/2020 cho ${tpl.formCode || "biểu mẫu"}.`);
    });
  }

  function closeFormFiller() {
    document.getElementById("formFillerBackdrop")?.classList.remove("open");
  }

  function renderQuickFormsStrip() {
    const host = document.getElementById("quickFormFillerStrip");
    if (!host) return;
    host.innerHTML = `
      <div class="ff-strip-head">
        <div>
          <strong>✍️ Điền biểu mẫu thông minh &amp; Xuất Word (.docx) chuẩn NĐ 30/2020/NĐ-CP</strong>
          <span style="font-size:0.82rem;color:var(--ink-muted);margin-left:6px;">Chọn nhanh 1 trong 8 mẫu phổ biến nhất (hoặc bấm nút "Điền &amp; Xuất Word" trên bất kỳ biểu mẫu nào bên dưới)</span>
        </div>
      </div>
      <div class="ff-strip-chips">
        ${QUICK_TEMPLATES.map(
          (t) => `<button type="button" class="ff-chip ${t.pillar === "thuy-loi" ? "ff-chip-tl" : "ff-chip-dd"}" data-ff-quick="${esc(t.id)}">${t.pillar === "thuy-loi" ? "💧" : "🗺️"} ${esc(t.shortLabel)}</button>`
        ).join("")}
      </div>
    `;
    host.querySelectorAll("[data-ff-quick]").forEach((btn) => {
      btn.addEventListener("click", () => openFormFiller(btn.dataset.ffQuick));
    });
  }

  /* ==========================================================================
     PHẦN 3: TRA CỨU XỬ PHẠT VPHC NÂNG CAO (16 HÀNH VI) & XUẤT BIÊN BẢN MBB01 .DOCX
     ========================================================================== */
  const VPHC_MATRIX = {
    "thuy-loi": [
      {
        id: "tl_hlbv",
        name: "Xây dựng nhà ở, công trình, lấn chiếm trái phép trong hành lang bảo vệ công trình thủy lợi",
        ref: "Điều 24 NĐ 03/2022/NĐ-CP (sửa đổi tại NĐ 183/2026/NĐ-CP & VBHN 68/VBHN-BNNMT)",
        docKey: "vb-218249",
        ranges: [[3, 5], [10, 20], [20, 40], [40, 50]],
        maxIndiv: 50,
        statuteYears: 1,
        remedy: "Buộc tháo dỡ công trình xây dựng trái phép, di dời vật cản và khôi phục lại tình trạng ban đầu của phạm vi bảo vệ công trình thủy lợi.",
      },
      {
        id: "tl_dam",
        name: "Vi phạm quy định về vận hành hồ chứa, không lập / không thực hiện kiểm định an toàn đập định kỳ",
        ref: "Điều 27–28 NĐ 03/2022/NĐ-CP (sửa đổi tại NĐ 183/2026/NĐ-CP) & VBHN 118/2026",
        docKey: "vb-218249",
        ranges: [[5, 10], [15, 25], [25, 40], [40, 50]],
        maxIndiv: 50,
        statuteYears: 1,
        remedy: "Buộc lập, trình phê duyệt quy trình vận hành, thực hiện ngay kiểm định an toàn đập & khắc phục hư hỏng bảo đảm an toàn hạ du.",
      },
      {
        id: "tl_waste",
        name: "Xả nước thải trái phép (không có giấy phép hoặc vượt quy chuẩn) vào hệ thống công trình thủy lợi",
        ref: "Điều 26 NĐ 03/2022/NĐ-CP & Luật Thủy lợi 08/2017/QH14",
        docKey: "nd-03-2022-nd-cp",
        ranges: [[5, 10], [15, 30], [30, 45], [45, 50]],
        maxIndiv: 50,
        statuteYears: 2,
        remedy: "Buộc chấm dứt ngay hành vi xả thải trái phép, thực hiện các biện pháp khắc phục tình trạng ô nhiễm nguồn nước trong công trình thủy lợi.",
      },
      {
        id: "tl_license",
        name: "Thực hiện hoạt động trong phạm vi bảo vệ CTTL không có Giấy phép (hoặc sai nội dung Giấy phép)",
        ref: "Điều 25 NĐ 03/2022/NĐ-CP · Điều 44 Luật Thủy lợi · NĐ 40/2026/NĐ-CP",
        docKey: "40-2026-nd-cp",
        ranges: [[2, 5], [5, 15], [15, 30], [30, 50]],
        maxIndiv: 50,
        statuteYears: 1,
        remedy: "Buộc dừng hoạt động không phép, làm thủ tục xin cấp phép theo đúng thẩm quyền hoặc khôi phục nguyên trạng công trình.",
      },
      {
        id: "tl_damage",
        name: "Tự ý đào bới, phá hoại thân đập, kênh mương, cống, trạm bơm hoặc xê dịch mốc chỉ giới CTTL",
        ref: "Điều 23 NĐ 03/2022/NĐ-CP (hợp nhất tại 68/VBHN-BNNMT)",
        docKey: "vb-218495",
        ranges: [[3, 5], [10, 20], [20, 35], [35, 50]],
        maxIndiv: 50,
        statuteYears: 1,
        remedy: "Buộc khôi phục lại nguyên trạng công trình, cắm lại mốc chỉ giới và bồi thường toàn bộ thiệt hại thực tế (nếu có).",
      },
      {
        id: "tl_reservoir",
        name: "Đổ chất thải, đất đá, san lấp trái phép làm thu hẹp dung tích lòng hồ chứa nước / kênh dẫn",
        ref: "Điều 24 & Điều 26 NĐ 03/2022/NĐ-CP (sửa đổi tại NĐ 183/2026/NĐ-CP)",
        docKey: "vb-218249",
        ranges: [[5, 10], [15, 25], [25, 40], [40, 50]],
        maxIndiv: 50,
        statuteYears: 1,
        remedy: "Buộc nạo vét, thu gom di dời toàn bộ đất đá/chất thải đổ trái phép và khôi phục dung tích, mặt cắt thiết kế ban đầu.",
      },
      {
        id: "tl_water_steal",
        name: "Tự ý đóng mở cửa van, trạm bơm, lấy nước trái phép hoặc gây cản trở dòng chảy hệ thống kênh",
        ref: "Điều 22 NĐ 03/2022/NĐ-CP (hợp nhất tại 68/VBHN-BNNMT)",
        docKey: "vb-218495",
        ranges: [[1, 3], [3, 5], [5, 10], [10, 20]],
        maxIndiv: 50,
        statuteYears: 1,
        remedy: "Buộc chấm dứt ngay hành vi lấy nước trái phép, tháo dỡ vật cản dòng chảy và bồi thường chi phí vận hành phát sinh.",
      },
      {
        id: "tl_no_report",
        name: "Không kê khai đăng ký an toàn đập / không báo cáo hiện trạng an toàn đập trước mùa mưa lũ đúng hạn",
        ref: "Điều 27 NĐ 03/2022/NĐ-CP · VBHN 118/2026/VBHN-NĐ-BNNMT",
        docKey: "118-2026-vbhn-nd-bnnmt",
        ranges: [[2, 5], [5, 10], [10, 15], [15, 25]],
        maxIndiv: 50,
        statuteYears: 1,
        remedy: "Buộc lập ngay Tờ khai đăng ký an toàn đập và nộp Báo cáo hiện trạng an toàn đập về Sở NN&MT theo quy định.",
      },
    ],
    "dat-dai": [
      {
        id: "dd_lan_chiem",
        name: "Lấn đất, chiếm đất nông nghiệp / đất phi nông nghiệp / đất chưa sử dụng (không thuộc đất lúa, đất rừng)",
        ref: "Điều 13 NĐ 123/2024/NĐ-CP (sửa đổi tại NĐ 281/2026/NĐ-CP & VBHN 73/2026)",
        docKey: "vbhn-73-2026-bnnmt",
        ranges: [[3, 5], [10, 30], [30, 70], [100, 200]],
        maxIndiv: 500,
        urbanDouble: true,
        statuteYears: 2,
        remedy: "Buộc khôi phục lại tình trạng ban đầu của đất trước khi vi phạm, buộc trả lại đất đã lấn/chiếm và nộp lại số lợi bất hợp pháp.",
      },
      {
        id: "dd_lua",
        name: "Chuyển đất trồng lúa sang đất ở hoặc đất phi nông nghiệp khác không được cơ quan có thẩm quyền cho phép",
        ref: "Điều 8 NĐ 123/2024/NĐ-CP (hợp nhất tại 73/2026/VBHN-NĐ-BNNMT)",
        docKey: "nd-123-2024",
        ranges: [[20, 30], [50, 100], [100, 150], [150, 200]],
        maxIndiv: 500,
        urbanDouble: true,
        statuteYears: 2,
        remedy: "Buộc khôi phục lại tình trạng ban đầu của đất trồng lúa trước khi vi phạm và nộp lại số lợi bất hợp pháp có được.",
      },
      {
        id: "dd_chuyen_md",
        name: "Chuyển đất nông nghiệp (cây lâu năm, nuôi trồng thủy sản...) sang đất phi nông nghiệp không phép",
        ref: "Điều 9–10 NĐ 123/2024/NĐ-CP & NĐ 281/2026/NĐ-CP",
        docKey: "nd-281-2026",
        ranges: [[10, 20], [20, 50], [50, 100], [100, 150]],
        maxIndiv: 500,
        urbanDouble: true,
        statuteYears: 2,
        remedy: "Buộc khôi phục tình trạng ban đầu của đất (trừ trường hợp đủ điều kiện cấp phép theo quy hoạch) và nộp lại số lợi bất hợp pháp.",
      },
      {
        id: "dd_dang_ky",
        name: "Không thực hiện đăng ký đất đai lần đầu hoặc chậm đăng ký biến động đất đai (quá 30 ngày)",
        ref: "Điều 16 NĐ 123/2024/NĐ-CP (hợp nhất tại 73/2026/VBHN-NĐ-BNNMT)",
        docKey: "nd-123-2024",
        ranges: [[1, 2], [2, 3], [3, 5], [5, 10]],
        maxIndiv: 500,
        urbanDouble: false,
        statuteYears: 2,
        remedy: "Buộc thực hiện thủ tục đăng ký đất đai, đăng ký biến động theo đúng quy định của Luật Đất đai.",
      },
      {
        id: "dd_huy_hoai",
        name: "Hủy hoại đất (làm biến dạng địa hình, suy giảm chất lượng đất, gây ô nhiễm mất khả năng sử dụng đất)",
        ref: "Điều 14 NĐ 123/2024/NĐ-CP (hợp nhất tại 73/2026/VBHN-NĐ-BNNMT)",
        docKey: "vbhn-73-2026-bnnmt",
        ranges: [[2, 5], [10, 30], [30, 60], [60, 150]],
        maxIndiv: 500,
        urbanDouble: false,
        statuteYears: 2,
        remedy: "Buộc khôi phục lại tình trạng ban đầu của đất trước khi vi phạm (san lấp, cải tạo lớp đất mặt).",
      },
      {
        id: "dd_chuyen_nhuong",
        name: "Chuyển nhượng, cho thuê, góp vốn bằng quyền sử dụng đất không đủ điều kiện theo Luật Đất đai",
        ref: "Điều 17 NĐ 123/2024/NĐ-CP (sửa đổi tại NĐ 281/2026/NĐ-CP)",
        docKey: "nd-281-2026",
        ranges: [[3, 5], [10, 20], [30, 50], [50, 100]],
        maxIndiv: 500,
        urbanDouble: false,
        statuteYears: 2,
        remedy: "Buộc hoàn trả đất hoặc thực hiện đầy đủ thủ tục đủ điều kiện giao dịch, nộp lại số lợi bất hợp pháp có được.",
      },
      {
        id: "dd_khong_sd",
        name: "Không sử dụng đất trồng cây hằng năm/lâu năm/đất rừng liên tục quá thời hạn luật định",
        ref: "Điều 15 NĐ 123/2024/NĐ-CP & Điều 81 Luật Đất đai",
        docKey: "nd-123-2024",
        ranges: [[1, 3], [3, 5], [5, 10], [10, 20]],
        maxIndiv: 500,
        urbanDouble: false,
        statuteYears: 2,
        remedy: "Buộc đưa đất vào sử dụng đúng mục đích; quá thời hạn vẫn không sử dụng bị xem xét thu hồi đất theo Điều 81 Luật Đất đai.",
      },
      {
        id: "dd_can_tro",
        name: "Gây cản trở hoặc thiệt hại cho việc sử dụng đất hợp pháp của người khác (đổ phế thải, rào lối đi...)",
        ref: "Điều 15 NĐ 123/2024/NĐ-CP (hợp nhất tại 73/2026/VBHN-NĐ-BNNMT)",
        docKey: "vbhn-73-2026-bnnmt",
        ranges: [[1, 3], [3, 5], [5, 10], [10, 20]],
        maxIndiv: 500,
        urbanDouble: false,
        statuteYears: 2,
        remedy: "Buộc khôi phục lại tình trạng ban đầu của đất trước khi vi phạm và chấm dứt hành vi cản trở.",
      },
    ],
  };

  function evaluateAuthority(maxFineIndiv, pillar, mult) {
    // Luật XLVPHC (sửa đổi 2020, 2025): mức trần thẩm quyền tính theo cá nhân (tổ chức x2 tương ứng)
    // Chủ tịch UBND xã: đến 5 triệu (cá nhân) / 10 triệu (tổ chức) — Lưu ý: Luật sửa đổi XLVPHC 2025 tăng mạnh thẩm quyền cấp xã theo tổ chức chính quyền 2 cấp, hiển thị rõ mốc đối chiếu!
    const xãCap = 5 * mult;
    const ttSởCap = (pillar === "thuy-loi" ? 25 : 50) * mult;
    const tỉnhCap = (pillar === "thuy-loi" ? 50 : 500) * mult;
    const fineMax = maxFineIndiv * mult;

    return [
      {
        role: "Chủ tịch UBND cấp xã",
        cap: `Đến ${xãCap} tr (hoặc trần mở rộng theo Luật XLVPHC sửa đổi)`,
        ok: fineMax <= xãCap,
        note: fineMax <= xãCap ? "Đủ thẩm quyền ra QĐ xử phạt" : "Vượt trần cơ bản — lập biên bản & chuyển hồ sơ trong 24h",
      },
      {
        role: "Thanh tra chuyên ngành NN&MT (Trưởng đoàn / Chánh TT Sở)",
        cap: `Đến ${ttSởCap} tr`,
        ok: fineMax <= ttSởCap,
        note: fineMax <= ttSởCap ? "Đủ thẩm quyền xử phạt & áp dụng biện pháp khắc phục" : "Vượt thẩm quyền — chuyển Chủ tịch UBND cấp tỉnh",
      },
      {
        role: "Chủ tịch UBND cấp tỉnh",
        cap: `Đến mức tối đa (${tỉnhCap} tr)`,
        ok: true,
        note: "Đủ thẩm quyền xử phạt toàn khung & cưỡng chế khắc phục hậu quả",
      },
    ];
  }

  function evaluateStatute(detectDateIso, ongoing, years) {
    if (ongoing) {
      return {
        valid: true,
        badge: "✓ Đang thực hiện — còn thời hiệu",
        cls: "badge-active",
        detail: `Hành vi đang tiếp diễn chưa chấm dứt (thời hiệu ${years} năm tính từ thời điểm phát hiện theo Điều 6 Luật XLVPHC).`,
      };
    }
    if (!detectDateIso || !/^\d{4}-\d{2}-\d{2}$/.test(detectDateIso)) {
      return {
        valid: true,
        badge: `Thời hiệu luật định: ${years} năm`,
        cls: "badge-verify",
        detail: `Nhập ngày chấm dứt hành vi để hệ thống kiểm tra tự động thời hiệu ${years} năm.`,
      };
    }
    const start = new Date(`${detectDateIso}T00:00:00`);
    const deadline = new Date(start);
    deadline.setFullYear(deadline.getFullYear() + years);
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const daysLeft = Math.ceil((deadline - now) / 86400000);
    const dlIso = `${deadline.getFullYear()}-${String(deadline.getMonth() + 1).padStart(2, "0")}-${String(deadline.getDate()).padStart(2, "0")}`;

    if (daysLeft >= 0) {
      return {
        valid: true,
        badge: `✓ Còn thời hiệu (còn ${daysLeft} ngày)`,
        cls: daysLeft <= 30 ? "badge-upcoming" : "badge-active",
        detail: `Thời hiệu xử phạt ${years} năm kết thúc vào ngày ${fmtDate(dlIso)}.`,
      };
    }
    return {
      valid: false,
      badge: `✕ Hết thời hiệu xử phạt (quá ${Math.abs(daysLeft)} ngày)`,
      cls: "badge-expired",
      detail: `Đã hết thời hiệu ra QĐ xử phạt tiền từ ngày ${fmtDate(dlIso)}. VẪN áp dụng biện pháp khắc phục hậu quả (buộc tháo dỡ / khôi phục tình trạng ban đầu theo Điều 65 Luật XLVPHC).`,
    };
  }

  let _lastVphcCtx = null;

  function openVphcMinutesModal() {
    const ctx = _lastVphcCtx;
    if (!ctx) return;
    const prof = loadProfile();
    const backdrop = document.getElementById("formFillerBackdrop");
    const titleEl = document.getElementById("ffModalTitle");
    const subEl = document.getElementById("ffModalSub");
    const bodyEl = document.getElementById("ffModalBody");
    if (!backdrop || !bodyEl) return;

    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, "0")} giờ ${String(now.getMinutes()).padStart(2, "0")} phút`;

    if (titleEl) titleEl.textContent = "📝 Lập & Xuất Dự thảo Biên bản VPHC (.docx — Mẫu MBB01)";
    if (subEl) subEl.textContent = `${ctx.act.name} · ${ctx.act.ref}`;

    bodyEl.innerHTML = `
      <div class="ff-section-card">
        <div class="ff-section-head">🏛️ Thông tin cơ quan &amp; Người lập biên bản</div>
        <div class="form-grid" style="grid-template-columns:1fr 1fr;">
          <div>
            <label class="field-lbl" for="vm_orgParent">Cơ quan cấp trên</label>
            <input type="text" class="field-ctrl" id="vm_orgParent" value="${esc(prof.orgParent || "ỦY BAN NHÂN DÂN TỈNH / SỞ NN&MT")}">
          </div>
          <div>
            <label class="field-lbl" for="vm_orgName">Cơ quan lập biên bản</label>
            <input type="text" class="field-ctrl" id="vm_orgName" value="${esc(prof.orgName || "ĐOÀN KIỂM TRA / UBND XÃ ...")}">
          </div>
          <div>
            <label class="field-lbl" for="vm_no">Số biên bản</label>
            <input type="text" class="field-ctrl" id="vm_no" placeholder="VD: 01/BB-VPHC">
          </div>
          <div>
            <label class="field-lbl" for="vm_place">Địa điểm lập biên bản</label>
            <input type="text" class="field-ctrl" id="vm_place" value="${esc(prof.place || "")}" placeholder="Thôn/tổ, xã/phường, tỉnh...">
          </div>
          <div>
            <label class="field-lbl" for="vm_date">Ngày lập biên bản</label>
            <input type="date" class="field-ctrl" id="vm_date" value="${todayIso()}">
          </div>
          <div>
            <label class="field-lbl" for="vm_time">Giờ lập</label>
            <input type="text" class="field-ctrl" id="vm_time" value="${esc(timeStr)}">
          </div>
          <div>
            <label class="field-lbl" for="vm_offName">Họ tên người lập biên bản</label>
            <input type="text" class="field-ctrl" id="vm_offName" value="${esc(prof.signerName || "")}" placeholder="Họ tên cán bộ lập biên bản">
          </div>
          <div>
            <label class="field-lbl" for="vm_offTitle">Chức vụ người lập</label>
            <input type="text" class="field-ctrl" id="vm_offTitle" placeholder="VD: Công chức địa chính / Thanh tra viên">
          </div>
        </div>
      </div>

      <div class="ff-section-card">
        <div class="ff-section-head">👤 Thông tin ${ctx.mult === 2 ? "Tổ chức" : "Cá nhân"} vi phạm &amp; Hiện trạng</div>
        <div class="form-grid" style="grid-template-columns:1fr 1fr;">
          <div>
            <label class="field-lbl" for="vm_vName">${ctx.mult === 2 ? "Tên tổ chức vi phạm" : "Họ và tên cá nhân vi phạm"}</label>
            <input type="text" class="field-ctrl" id="vm_vName" placeholder="${ctx.mult === 2 ? "Công ty TNHH ..." : "Ông/Bà ..."}">
          </div>
          <div>
            <label class="field-lbl" for="vm_vDob">${ctx.mult === 2 ? "Người đại diện theo pháp luật" : "Ngày sinh / Năm sinh"}</label>
            <input type="text" class="field-ctrl" id="vm_vDob" placeholder="${ctx.mult === 2 ? "Họ tên Giám đốc/Người đại diện" : "VD: 15/08/1982"}">
          </div>
          <div>
            <label class="field-lbl" for="vm_vId">${ctx.mult === 2 ? "Mã số doanh nghiệp / QĐ thành lập" : "Số định danh cá nhân / CCCD"}</label>
            <input type="text" class="field-ctrl" id="vm_vId" placeholder="Số CCCD / MST">
          </div>
          <div>
            <label class="field-lbl" for="vm_vAddr">Địa chỉ trụ sở / nơi cư trú</label>
            <input type="text" class="field-ctrl" id="vm_vAddr" placeholder="Địa chỉ đầy đủ">
          </div>
          <div style="grid-column:1/-1;">
            <label class="field-lbl" for="vm_detail">Mô tả hiện trạng, diện tích, tọa độ / lý trình vi phạm</label>
            <textarea class="field-ctrl" id="vm_detail" rows="3" placeholder="VD: Đã tự ý xây dựng tường rào gạch dài 18m, cao 1,8m nằm trong hành lang bảo vệ kênh chính Bắc (cách chân mái kênh 2,5m tại lý trình K4+120)..."></textarea>
          </div>
          <div style="grid-column:1/-1;">
            <label class="field-lbl" for="vm_opinion">Ý kiến trình bày của người vi phạm</label>
            <input type="text" class="field-ctrl" id="vm_opinion" placeholder="VD: Công nhận hành vi vi phạm và cam kết tự giác tháo dỡ trong 07 ngày">
          </div>
          <div>
            <label class="field-lbl" for="vm_witName">Người chứng kiến (nếu có)</label>
            <input type="text" class="field-ctrl" id="vm_witName" placeholder="Họ tên người chứng kiến / Trưởng thôn">
          </div>
          <div>
            <label class="field-lbl" for="vm_witAddr">Địa chỉ người chứng kiến</label>
            <input type="text" class="field-ctrl" id="vm_witAddr" placeholder="Địa chỉ người chứng kiến">
          </div>
        </div>
      </div>

      <div class="ff-actions-bar">
        <button type="button" class="btn btn-primary" id="vmExportBtn">📝 Xuất Biên bản VPHC (.docx — Mẫu MBB01)</button>
        <button type="button" class="btn btn-outline" id="vmCancelBtn">Đóng</button>
      </div>
    `;

    backdrop.classList.add("open");
    document.getElementById("vmCancelBtn")?.addEventListener("click", closeFormFiller);
    document.getElementById("vmExportBtn")?.addEventListener("click", () => {
      if (!global.DOCX_EXPORT?.exportVphcMinutesDocx) return;
      const orgParent = (document.getElementById("vm_orgParent")?.value || "").trim();
      const orgName = (document.getElementById("vm_orgName")?.value || "").trim();
      const place = (document.getElementById("vm_place")?.value || "").trim();
      const officerName = (document.getElementById("vm_offName")?.value || "").trim();
      saveProfile({ ...(orgParent ? { orgParent } : {}), ...(orgName ? { orgName } : {}), ...(place ? { place } : {}), ...(officerName ? { signerName: officerName } : {}) });

      global.DOCX_EXPORT.exportVphcMinutesDocx({
        orgParent,
        orgName,
        minutesNo: (document.getElementById("vm_no")?.value || "").trim(),
        place,
        dateVn: fmtDateLongVn(document.getElementById("vm_date")?.value || todayIso()),
        timeStr: (document.getElementById("vm_time")?.value || "").trim(),
        pillarLabel: ctx.pillar === "thuy-loi" ? "Thủy lợi, Đập hồ chứa & Phòng, chống thiên tai" : "Đất đai",
        officerName,
        officerTitle: (document.getElementById("vm_offTitle")?.value || "").trim(),
        officerUnit: orgName,
        violatorType: ctx.mult === 2 ? "org" : "indiv",
        violatorName: (document.getElementById("vm_vName")?.value || "").trim(),
        violatorDob: ctx.mult === 2 ? "" : (document.getElementById("vm_vDob")?.value || "").trim(),
        violatorRep: ctx.mult === 2 ? (document.getElementById("vm_vDob")?.value || "").trim() : "",
        violatorId: (document.getElementById("vm_vId")?.value || "").trim(),
        violatorAddr: (document.getElementById("vm_vAddr")?.value || "").trim(),
        actName: ctx.act.name,
        actDetail: (document.getElementById("vm_detail")?.value || "").trim(),
        legalRef: ctx.act.ref,
        penaltyRangeText: `${ctx.lo} – ${ctx.hi} triệu đồng (mức dự kiến theo tình tiết: ${ctx.suggested} triệu đồng — ${ctx.mult === 2 ? "Tổ chức" : "Cá nhân"})`,
        authText: ctx.authRows.filter((a) => a.ok).map((a) => a.role).join("; "),
        remedyText: ctx.act.remedy,
        violatorOpinion: (document.getElementById("vm_opinion")?.value || "").trim(),
        witnessName: (document.getElementById("vm_witName")?.value || "").trim(),
        witnessAddr: (document.getElementById("vm_witAddr")?.value || "").trim(),
      });
      toast("Đã xuất dự thảo Biên bản VPHC (.docx — Mẫu MBB01).");
    });
  }

  function populateVphcActs() {
    const pillar = document.getElementById("penPillar")?.value || "thuy-loi";
    const sel = document.getElementById("penAct");
    if (!sel) return;
    const list = VPHC_MATRIX[pillar] || VPHC_MATRIX["thuy-loi"];
    sel.innerHTML = list.map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join("");
  }

  function updateVphcPro() {
    const out = document.getElementById("calcPenaltyOutput");
    if (!out) return;
    const pillar = document.getElementById("penPillar")?.value || "thuy-loi";
    const mult = parseInt(document.getElementById("penTarget")?.value || "1", 10) || 1;
    const scaleIdx = Math.min(3, Math.max(0, parseInt(document.getElementById("penScale")?.value || "1", 10) || 0));
    const factor = document.getElementById("penFactor")?.value || "neutral";
    const isUrban = Boolean(document.getElementById("penUrban")?.checked);
    const ongoing = (document.getElementById("penOngoing")?.value || "ongoing") === "ongoing";
    const detectDate = document.getElementById("penEndDate")?.value || "";

    const list = VPHC_MATRIX[pillar] || VPHC_MATRIX["thuy-loi"];
    const actId = document.getElementById("penAct")?.value;
    const act = list.find((x) => x.id === actId) || list[0];
    if (!act) return;

    const [baseMin, baseMax] = act.ranges[scaleIdx];
    const urbanMult = isUrban && act.urbanDouble ? 2 : 1;
    const capTotal = act.maxIndiv * mult;
    const lo = Math.min(capTotal, baseMin * mult * urbanMult);
    const hi = Math.min(capTotal, baseMax * mult * urbanMult);

    let suggested = (lo + hi) / 2;
    let factorLabel = "Mức trung bình khung (không có tình tiết tăng nặng/giảm nhẹ)";
    if (factor === "mitigating") {
      suggested = lo + (hi - lo) * 0.25;
      factorLabel = "Có tình tiết giảm nhẹ (nửa dưới khung phạt)";
    } else if (factor === "aggravating") {
      suggested = lo + (hi - lo) * 0.75;
      factorLabel = "Có tình tiết tăng nặng (nửa trên khung phạt)";
    } else if (factor === "severe") {
      suggested = hi;
      factorLabel = "Nhiều tình tiết tăng nặng / tái phạm (mức trần khung)";
    }
    suggested = Math.round(suggested * 10) / 10;

    const authRows = evaluateAuthority(Math.min(act.maxIndiv, baseMax * urbanMult), pillar, mult);
    const statute = evaluateStatute(detectDate, ongoing, act.statuteYears || 1);
    _lastVphcCtx = { pillar, mult, act, lo, hi, suggested, authRows, statute };

    const docExists = act.docKey && app().getDoc && app().getDoc(act.docKey);
    out.innerHTML = `
      <div class="vphc-card">
        <div class="vphc-top">
          <div>
            <div class="vphc-fine">Phạt tiền: ${lo} – ${hi} triệu đồng</div>
            <div style="font-size:0.82rem;color:var(--ink-muted);">${esc(factorLabel)} → <strong>Dự kiến: ${suggested} triệu đồng</strong></div>
          </div>
          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            <span class="badge badge-upcoming">${mult === 2 ? "Tổ chức (×2)" : "Cá nhân"}</span>
            ${urbanMult === 2 ? `<span class="badge badge-expired">Nội thành TP TW (×2)</span>` : ""}
            <span class="badge ${statute.cls}">${esc(statute.badge)}</span>
          </div>
        </div>

        <div class="vphc-meta-line"><strong>📜 Căn cứ pháp lý:</strong> ${esc(act.ref)}</div>
        <div class="vphc-meta-line"><strong>⏱️ Thời hiệu xử phạt:</strong> ${esc(statute.detail)}</div>
        <div class="vphc-meta-line"><strong>🛠️ Biện pháp khắc phục hậu quả:</strong> ${esc(act.remedy)}</div>

        <div class="vphc-auth-box">
          <div style="font-weight:700;font-size:0.84rem;margin-bottom:5px;color:var(--accent-brand);">⚖️ Phân định Thẩm quyền lập biên bản &amp; ra Quyết định xử phạt:</div>
          ${authRows
            .map(
              (a) => `<div class="vphc-auth-row">
                <span class="badge ${a.ok ? "badge-active" : "badge-expired"}" style="font-size:0.72rem;">${a.ok ? "✓ Đủ thẩm quyền" : "✕ Vượt thẩm quyền"}</span>
                <span><strong>${esc(a.role)}</strong> (${esc(a.cap)}) — <span style="color:var(--ink-muted);">${esc(a.note)}</span></span>
              </div>`
            )
            .join("")}
        </div>

        <div style="display:flex;gap:7px;flex-wrap:wrap;margin-top:4px;">
          <button type="button" class="btn btn-primary btn-sm" id="vphcOpenMinutesBtn">📝 Lập &amp; Xuất Biên bản VPHC (.docx)</button>
          ${docExists ? `<button type="button" class="btn btn-outline btn-sm" data-lt-open-doc="${esc(act.docKey)}">📄 Xem Nghị định gốc</button>` : ""}
        </div>
      </div>
    `;

    document.getElementById("vphcOpenMinutesBtn")?.addEventListener("click", openVphcMinutesModal);
    out.querySelectorAll("[data-lt-open-doc]").forEach((b) => {
      b.addEventListener("click", () => {
        if (global.DOC_DETAIL?.open) global.DOC_DETAIL.open(b.dataset.ltOpenDoc, { tab: "summary" });
      });
    });
  }

  function initVphcPro() {
    const pillarEl = document.getElementById("penPillar");
    if (!pillarEl) return;
    populateVphcActs();
    updateVphcPro();

    pillarEl.addEventListener("change", () => {
      populateVphcActs();
      updateVphcPro();
    });
    ["penTarget", "penAct", "penScale", "penFactor", "penUrban", "penOngoing", "penEndDate"].forEach((id) => {
      document.getElementById(id)?.addEventListener("change", updateVphcPro);
    });
    const ongoingEl = document.getElementById("penOngoing");
    const endDateWrap = document.getElementById("penEndDateWrap");
    if (ongoingEl && endDateWrap) {
      const syncVis = () => {
        endDateWrap.style.display = ongoingEl.value === "ended" ? "" : "none";
      };
      ongoingEl.addEventListener("change", syncVis);
      syncVis();
    }
  }

  function initAll() {
    initBasisChecker();
    renderQuickFormsStrip();
    initVphcPro();

    document.getElementById("closeFormFillerBtn")?.addEventListener("click", closeFormFiller);
    document.getElementById("formFillerBackdrop")?.addEventListener("click", (e) => {
      if (e.target.id === "formFillerBackdrop") closeFormFiller();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeFormFiller();
    });
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initAll);
    else initAll();
  }

  global.LEGAL_TOOLS = {
    analyzeBasisText,
    openFormFiller,
    closeFormFiller,
    updateVphcPro,
    populateVphcActs,
    VPHC_MATRIX,
    QUICK_TEMPLATES,
  };
})(typeof window !== "undefined" ? window : globalThis);
