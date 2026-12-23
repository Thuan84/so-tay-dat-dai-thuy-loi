/* ==========================================================================
   PURE-JS OOXML (.DOCX) EXPORTER — CHUẨN THỂ THỨC NGHỊ ĐỊNH 30/2020/NĐ-CP
   - Không phụ thuộc thư viện ngoài, chạy 100% offline trên trình duyệt & APK
   - Khổ A4 (210x297mm), Lề chuẩn NĐ 30: Trên 20mm, Dưới 20mm, Trái 30mm, Phải 15mm
   - Font Times New Roman 13pt, hỗ trợ bôi vàng (Word highlight) & gạch ngang đỏ
   ========================================================================== */
(function (global) {
  "use strict";

  const encUtf8 = (str) => new TextEncoder().encode(String(str ?? ""));

  /* -------------------- 1. PURE-JS CRC32 & ZIP (STORE) -------------------- */
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function buildZipBlob(entries) {
    // entries: [{ name: string, data: string | Uint8Array }]
    const locals = [];
    const centrals = [];
    let offset = 0;
    const now = new Date();
    const dosTime = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) | ((now.getSeconds() >> 1) & 31);
    const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 127) << 9) | (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);

    for (const ent of entries) {
      const nameBytes = encUtf8(ent.name);
      const dataBytes = typeof ent.data === "string" ? encUtf8(ent.data) : ent.data;
      const crc = crc32(dataBytes);
      const sz = dataBytes.length;

      // Local File Header (30 + nameLen)
      const lh = new Uint8Array(30 + nameBytes.length);
      const ldv = new DataView(lh.buffer);
      ldv.setUint32(0, 0x04034b50, true);
      ldv.setUint16(4, 20, true); // version 2.0
      ldv.setUint16(6, 0x0800, true); // UTF-8 flag
      ldv.setUint16(8, 0, true); // store (no compression)
      ldv.setUint16(10, dosTime, true);
      ldv.setUint16(12, dosDate, true);
      ldv.setUint32(14, crc, true);
      ldv.setUint32(18, sz, true);
      ldv.setUint32(22, sz, true);
      ldv.setUint16(26, nameBytes.length, true);
      ldv.setUint16(28, 0, true);
      lh.set(nameBytes, 30);

      // Central Directory Header (46 + nameLen)
      const ch = new Uint8Array(46 + nameBytes.length);
      const cdv = new DataView(ch.buffer);
      cdv.setUint32(0, 0x02014b50, true);
      cdv.setUint16(4, 20, true);
      cdv.setUint16(6, 20, true);
      cdv.setUint16(8, 0x0800, true);
      cdv.setUint16(10, 0, true);
      cdv.setUint16(12, dosTime, true);
      cdv.setUint16(14, dosDate, true);
      cdv.setUint32(16, crc, true);
      cdv.setUint32(20, sz, true);
      cdv.setUint32(24, sz, true);
      cdv.setUint16(28, nameBytes.length, true);
      cdv.setUint16(30, 0, true);
      cdv.setUint16(32, 0, true);
      cdv.setUint16(34, 0, true);
      cdv.setUint16(36, 0, true);
      cdv.setUint32(38, 0, true);
      cdv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);

      locals.push(lh, dataBytes);
      centrals.push(ch);
      offset += lh.length + dataBytes.length;
    }

    const centralSize = centrals.reduce((acc, b) => acc + b.length, 0);
    const eocd = new Uint8Array(22);
    const edv = new DataView(eocd.buffer);
    edv.setUint32(0, 0x06054b50, true);
    edv.setUint16(4, 0, true);
    edv.setUint16(6, 0, true);
    edv.setUint16(8, entries.length, true);
    edv.setUint16(10, entries.length, true);
    edv.setUint32(12, centralSize, true);
    edv.setUint32(16, offset, true);
    edv.setUint16(20, 0, true);

    return new Blob([...locals, ...centrals, eocd], {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
  }

  /* -------------------- 2. OOXML WORDPROCESSINGML BUILDERS -------------------- */
  function xmlEsc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;")
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "");
  }

  function wRun(text, opts = {}) {
    const { bold = false, italic = false, underline = false, strike = false, size = 26, color = "", highlight = "" } = opts;
    const rPr = [
      `<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>`,
      `<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>`,
      bold ? `<w:b/>` : "",
      italic ? `<w:i/>` : "",
      underline ? `<w:u w:val="single"/>` : "",
      strike ? `<w:strike/>` : "",
      color ? `<w:color w:val="${color}"/>` : "",
      highlight ? `<w:highlight w:val="${highlight}"/>` : "",
    ].join("");
    const parts = String(text ?? "").split("\n");
    const inner = parts.map((p, idx) => `${idx > 0 ? "<w:br/>" : ""}<w:t xml:space="preserve">${xmlEsc(p)}</w:t>`).join("");
    return `<w:r><w:rPr>${rPr}</w:rPr>${inner}</w:r>`;
  }

  function wPara(runsXml, opts = {}) {
    const { align = "both", before = 60, after = 80, line = 276, indent = 0 } = opts;
    const ind = indent ? `<w:ind w:firstLine="${indent}"/>` : "";
    return `<w:p><w:pPr><w:jc w:val="${align}"/><w:spacing w:before="${before}" w:after="${after}" w:line="${line}" w:lineRule="auto"/>${ind}</w:pPr>${runsXml}</w:p>`;
  }

  function wCell(contentXml, opts = {}) {
    const { widthDxa = 4600, fill = "", borders = true, vAlign = "top" } = opts;
    const tcBorders = borders
      ? `<w:tcBorders>
          <w:top w:val="single" w:sz="4" w:space="0" w:color="94A3B8"/>
          <w:left w:val="single" w:sz="4" w:space="0" w:color="94A3B8"/>
          <w:bottom w:val="single" w:sz="4" w:space="0" w:color="94A3B8"/>
          <w:right w:val="single" w:sz="4" w:space="0" w:color="94A3B8"/>
        </w:tcBorders>`
      : `<w:tcBorders>
          <w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/>
        </w:tcBorders>`;
    const shd = fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : "";
    return `<w:tc><w:tcPr><w:tcW w:w="${widthDxa}" w:type="dxa"/>${tcBorders}${shd}<w:vAlign w:val="${vAlign}"/><w:tcMar><w:top w:w="90" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:bottom w:w="90" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tcMar></w:tcPr>${contentXml}</w:tc>`;
  }

  function wTable(rowsXml, colWidths = [], borders = true) {
    const grid = colWidths.map((w) => `<w:gridCol w:w="${w}"/>`).join("");
    const tblBorders = borders
      ? `<w:tblBorders>
          <w:top w:val="single" w:sz="6" w:space="0" w:color="475569"/>
          <w:left w:val="single" w:sz="6" w:space="0" w:color="475569"/>
          <w:bottom w:val="single" w:sz="6" w:space="0" w:color="475569"/>
          <w:right w:val="single" w:sz="6" w:space="0" w:color="475569"/>
          <w:insideH w:val="single" w:sz="4" w:space="0" w:color="94A3B8"/>
          <w:insideV w:val="single" w:sz="4" w:space="0" w:color="94A3B8"/>
        </w:tblBorders>`
      : `<w:tblBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/></w:tblBorders>`;
    return `<w:tbl><w:tblPr><w:tblW w:w="9354" w:type="dxa"/>${tblBorders}</w:tblPr><w:tblGrid>${grid}</w:tblGrid>${rowsXml}</w:tbl>`;
  }

  function buildOfficialHeader(dateText) {
    // Tổng bề rộng khả dụng A4 theo NĐ 30 (Trái 30mm + Phải 15mm => còn 165mm = 9354 dxa)
    const leftCell = wCell(
      wPara(wRun("SỔ TAY PHÁP LUẬT ĐẤT ĐAI & THỦY LỢI", { bold: true, size: 22 }), { align: "center", before: 0, after: 20 }) +
        wPara(wRun("ẤN BẢN CHUẨN HÓA 2026–2027", { bold: true, size: 22, underline: true }), { align: "center", before: 0, after: 20 }),
      { widthDxa: 4100, borders: false }
    );
    const rightCell = wCell(
      wPara(wRun("CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", { bold: true, size: 22 }), { align: "center", before: 0, after: 20 }) +
        wPara(wRun("Độc lập - Tự do - Hạnh phúc", { bold: true, size: 24, underline: true }), { align: "center", before: 0, after: 40 }) +
        wPara(wRun(`Ngày đối chiếu: ${dateText}`, { italic: true, size: 24 }), { align: "center", before: 20, after: 0 }),
      { widthDxa: 5254, borders: false }
    );
    return wTable(`<w:tr>${leftCell}${rightCell}</w:tr>`, [4100, 5254], false);
  }

  function buildDocxXml(bodyXml) {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyXml}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1134" w:right="851" w:bottom="1134" w:left="1701" w:header="708" w:footer="708" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;
  }

  function makeDocxBlob(bodyXml) {
    const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

    const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

    const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

    const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
        <w:sz w:val="26"/><w:szCs w:val="26"/>
      </w:rPr>
    </w:rPrDefault>
  </w:docDefaults>
</w:styles>`;

    return buildZipBlob([
      { name: "[Content_Types].xml", data: contentTypes },
      { name: "_rels/.rels", data: rels },
      { name: "word/_rels/document.xml.rels", data: docRels },
      { name: "word/styles.xml", data: styles },
      { name: "word/document.xml", data: buildDocxXml(bodyXml) },
    ]);
  }

  function safeFilename(raw) {
    return (
      String(raw ?? "TaiLieu")
        .replace(/đ/g, "d")
        .replace(/Đ/g, "D")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-zA-Z0-9_\-]+/g, "_")
        .replace(/_+/g, "_")
        .replace(/^_|_$/g, "") + ".docx"
    );
  }

  function triggerDownload(blob, filename) {
    if (global.AndroidBridge && typeof global.AndroidBridge.saveBase64File === "function") {
      const reader = new FileReader();
      reader.onloadend = () => {
        const res = String(reader.result || "");
        const b64 = res.includes(",") ? res.split(",")[1] : res;
        global.AndroidBridge.saveBase64File(
          filename,
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          b64
        );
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
    }, 1500);
  }

  function diffOpsToRuns(ops, side) {
    return (ops || [])
      .map((op) => {
        if (op.type === "eq") return wRun(op.text, { size: 24 });
        if (op.type === "add") {
          if (side === "old") return "";
          return wRun(op.text, { size: 24, bold: true, highlight: "yellow" });
        }
        if (op.type === "del") {
          if (side === "new") return "";
          return wRun(op.text, { size: 24, strike: true, color: "991B1B" });
        }
        if (op.type === "replace") {
          if (side === "old") return wRun(op.oldText, { size: 24, strike: true, color: "991B1B" });
          return wRun(op.newText, { size: 24, bold: true, highlight: "yellow" });
        }
        return "";
      })
      .join("");
  }

  /* -------------------- 3. EXPORT 1: BẢNG ĐỐI CHIẾU VĂN BẢN -------------------- */
  function exportCompareDocx(ctx) {
    const { oldDoc, newDoc, oldCode, newCode, oldSt, newSt, aligned, summaryDiff, relDesc, refDateFmt, fmtDateFn } = ctx;
    let body = buildOfficialHeader(refDateFmt);

    body += wPara(wRun("BÁO CÁO ĐỐI CHIẾU & SO SÁNH VĂN BẢN PHÁP LUẬT", { bold: true, size: 28 }), { align: "center", before: 220, after: 60 });
    body += wPara(wRun(`Giữa ${oldCode} và ${newCode}`, { bold: true, italic: true, size: 26 }), { align: "center", before: 0, after: 120 });
    body += wPara(wRun(`Quan hệ pháp lý: `, { bold: true }) + wRun(relDesc || "Đối chiếu chuyên đề"), { before: 40, after: 100 });

    // Bảng 1: Thuộc tính
    body += wPara(wRun("I. ĐỐI CHIẾU THUỘC TÍNH & HIỆU LỰC", { bold: true, size: 26 }), { before: 120, after: 80 });
    const metaRows = [
      ["Tiêu chí", `Văn bản cũ (${oldCode})`, `Văn bản mới (${newCode})`],
      ["Tên / Trích yếu", oldDoc.trich_yeu || oldDoc.ten_ngan || "—", newDoc.trich_yeu || newDoc.ten_ngan || "—"],
      ["Cơ quan ban hành", oldDoc.co_quan || "—", newDoc.co_quan || "—"],
      ["Ngày ban hành", fmtDateFn(oldDoc.ngay_ban_hanh), fmtDateFn(newDoc.ngay_ban_hanh)],
      ["Ngày hiệu lực", fmtDateFn(oldDoc.ngay_hieu_luc), fmtDateFn(newDoc.ngay_hieu_luc)],
      ["Trạng thái hiện hành", oldSt.label, newSt.label],
    ];
    const mXml = metaRows
      .map((r, idx) => {
        const isHdr = idx === 0;
        const changed = !isHdr && r[1] !== r[2];
        return `<w:tr>${wCell(wPara(wRun(r[0], { bold: true, size: 23 }), { align: "left", before: 20, after: 20 }), { widthDxa: 2054, fill: isHdr ? "DBEAFE" : "F8FAFC" })}${wCell(wPara(wRun(r[1], { bold: isHdr, size: 23, strike: changed, color: changed ? "991B1B" : "" }), { align: "left", before: 20, after: 20 }), { widthDxa: 3650, fill: isHdr ? "DBEAFE" : "" })}${wCell(wPara(wRun(r[2], { bold: isHdr || changed, size: 23, highlight: changed ? "yellow" : "" }), { align: "left", before: 20, after: 20 }), { widthDxa: 3650, fill: isHdr ? "DBEAFE" : "" })}</w:tr>`;
      })
      .join("");
    body += wTable(mXml, [2054, 3650, 3650], true);

    // Bảng 2: Điều khoản chi tiết (nếu có)
    if (aligned && aligned.length) {
      body += wPara(wRun(`II. ĐỐI CHIẾU CHI TIẾT ĐIỀU KHOẢN (${aligned.length} điều — bôi vàng điểm sửa đổi/bổ sung)`, { bold: true, size: 26 }), { before: 180, after: 80 });
      const headerRow = `<w:tr>${wCell(wPara(wRun(`Văn bản cũ (${oldCode})`, { bold: true, size: 23 }), { align: "center", before: 20, after: 20 }), { widthDxa: 4677, fill: "FEE2E2" })}${wCell(wPara(wRun(`Văn bản mới (${newCode})`, { bold: true, size: 23 }), { align: "center", before: 20, after: 20 }), { widthDxa: 4677, fill: "FEF9C3" })}</w:tr>`;
      const clauseRows = aligned
        .map((p) => {
          const cleanT = (s) => String(s || "").replace(/⟦fn:\d+⟧/g, "");
          const oldHead = p.oldArt ? wPara(wRun(`Điều ${p.oldArt.so}. ${cleanT(p.oldArt.ten)}`, { bold: true, size: 24 }), { align: "left", before: 20, after: 40 }) : wPara(wRun("— Không có quy định tương ứng —", { italic: true, size: 23, color: "64748B" }), { align: "left" });
          const newHead = p.newArt ? wPara(wRun(`Điều ${p.newArt.so}. ${cleanT(p.newArt.ten)}`, { bold: true, size: 24 }), { align: "left", before: 20, after: 40 }) : wPara(wRun("— Đã bãi bỏ / không tiếp tục quy định —", { italic: true, size: 23, color: "991B1B" }), { align: "left" });
          const oldBody = p.oldArt ? wPara(diffOpsToRuns(p.diff.ops, "old"), { align: "both", before: 20, after: 20 }) : "";
          const newBody = p.newArt ? wPara(diffOpsToRuns(p.diff.ops, "new"), { align: "both", before: 20, after: 20 }) : "";
          return `<w:tr>${wCell(oldHead + oldBody, { widthDxa: 4677 })}${wCell(newHead + newBody, { widthDxa: 4677 })}</w:tr>`;
        })
        .join("");
      body += wTable(headerRow + clauseRows, [4677, 4677], true);
    }

    // Bảng 3: Đối chiếu Tóm tắt & Chuyển tiếp
    if (summaryDiff) {
      body += wPara(wRun(`${aligned?.length ? "III" : "II"}. ĐỐI CHIẾU PHẠM VI ĐIỀU CHỈNH & QUY ĐỊNH CHUYỂN TIẾP`, { bold: true, size: 26 }), { before: 180, after: 80 });
      const sRow = `<w:tr>${wCell(wPara(diffOpsToRuns(summaryDiff.ops, "old"), { align: "both" }), { widthDxa: 4677 })}${wCell(wPara(diffOpsToRuns(summaryDiff.ops, "new"), { align: "both" }), { widthDxa: 4677 })}</w:tr>`;
      body += wTable(sRow, [4677, 4677], true);
    }

    body += wPara(wRun("Xuất tự động từ Sổ tay Pháp luật Đất đai & Thủy lợi", { italic: true, size: 22, color: "475569" }), { align: "right", before: 200, after: 0 });

    const safeName = safeFilename(`DoiChieu_${oldCode}_${newCode}`);
    triggerDownload(makeDocxBlob(body), safeName);
  }

  /* -------------------- 4. EXPORT 2: PHIẾU THẨM ĐỊNH HỒ SƠ -------------------- */
  function exportAdvisorDocx(ctx) {
    const { topic, stageNote, dateFmt, cutoffFmt, guidance, docs, refDateFmt } = ctx;
    let body = buildOfficialHeader(refDateFmt);

    body += wPara(wRun("PHIẾU RÀ SOÁT CĂN CỨ PHÁP LÝ HỒ SƠ", { bold: true, size: 28 }), { align: "center", before: 220, after: 60 });
    body += wPara(wRun(topic.title || topic.name || "", { bold: true, italic: true, size: 26 }), { align: "center", before: 0, after: 140 });

    // Phần Căn cứ (in nghiêng chuẩn NĐ 30/2020/NĐ-CP)
    for (const d of docs || []) {
      body += wPara(wRun(`Căn cứ ${d.so || ""} (${d.ten_ngan || d.trich_yeu || ""});`, { italic: true, size: 25 }), { indent: 567, before: 30, after: 40 });
    }

    body += wPara(wRun("1. Thông tin đối chiếu hiệu lực:", { bold: true }), { before: 120, after: 50 });
    body += wPara(wRun(`- Ngày nộp / giải quyết hồ sơ: ${dateFmt} (Mốc cắt hiệu lực: ${cutoffFmt}).`), { indent: 280 });
    body += wPara(wRun(`- Nguyên tắc áp dụng theo trạng thái: ${stageNote}`), { indent: 280 });
    body += wPara(wRun(`- Khuyến nghị áp dụng hiện tại: `, { bold: true }) + wRun(guidance || ""), { indent: 280, after: 120 });

    body += wPara(wRun("2. Danh mục kiểm tra thành phần & điều kiện hồ sơ:", { bold: true }), { before: 100, after: 80 });
    const chkHdr = `<w:tr>${wCell(wPara(wRun("TT", { bold: true, size: 23 }), { align: "center" }), { widthDxa: 700, fill: "DBEAFE" })}${wCell(wPara(wRun("Nội dung kiểm tra pháp lý", { bold: true, size: 23 }), { align: "center" }), { widthDxa: 6454, fill: "DBEAFE" })}${wCell(wPara(wRun("Kết quả / Ghi chú", { bold: true, size: 23 }), { align: "center" }), { widthDxa: 2200, fill: "DBEAFE" })}</w:tr>`;
    const chkRows = (topic.checklist || [])
      .map((c, i) => `<w:tr>${wCell(wPara(wRun(String(i + 1), { size: 23 }), { align: "center" }), { widthDxa: 700 })}${wCell(wPara(wRun(c, { size: 24 }), { align: "left" }), { widthDxa: 6454 })}${wCell(wPara(wRun("☐ Đạt   ☐ Chưa đạt", { size: 22 }), { align: "left" }), { widthDxa: 2200 })}</w:tr>`)
      .join("");
    body += wTable(chkHdr + chkRows, [700, 6454, 2200], true);

    // Khối chữ ký chuẩn NĐ 30
    const sigLeft = wCell(wPara(wRun("NGƯỜI LẬP PHIẾU", { bold: true, size: 24 }), { align: "center" }) + wPara(wRun("(Ký, ghi rõ họ tên)", { italic: true, size: 22 }), { align: "center", after: 600 }), { widthDxa: 4677, borders: false });
    const sigRight = wCell(wPara(wRun("LÃNH ĐẠO PHÊ DUYỆT", { bold: true, size: 24 }), { align: "center" }) + wPara(wRun("(Ký, ghi rõ họ tên)", { italic: true, size: 22 }), { align: "center", after: 600 }), { widthDxa: 4677, borders: false });
    body += wPara("", { before: 160, after: 0 }) + wTable(`<w:tr>${sigLeft}${sigRight}</w:tr>`, [4677, 4677], false);

    const safeName = safeFilename(`PhieuThamDinh_${topic.id || "HoSo"}`);
    triggerDownload(makeDocxBlob(body), safeName);
  }

  /* -------------------- 5. EXPORT 3: PHIẾU HỒ SƠ VĂN BẢN -------------------- */
  function exportDocProfileDocx(ctx) {
    const { doc, code, statusLabel, grpName, basisItems, note, refDateFmt, fmtDateFn } = ctx;
    let body = buildOfficialHeader(refDateFmt);

    body += wPara(wRun("PHIẾU THÔNG TIN & CĂN CỨ VĂN BẢN PHÁP LUẬT", { bold: true, size: 28 }), { align: "center", before: 200, after: 60 });
    body += wPara(wRun(`${code} — ${doc.ten_ngan || doc.trich_yeu || ""}`, { bold: true, size: 25 }), { align: "center", before: 0, after: 140 });

    const infoRows = [
      ["Số hiệu văn bản", code],
      ["Trích yếu", doc.trich_yeu || doc.ten_ngan || "—"],
      ["Cơ quan ban hành / Người ký", `${doc.co_quan || "—"} · ${doc.nguoi_ky || "—"}`],
      ["Ngày ban hành / Hiệu lực", `Ban hành: ${fmtDateFn(doc.ngay_ban_hanh)} · Hiệu lực: ${fmtDateFn(doc.ngay_hieu_luc)} · Hết HL: ${fmtDateFn(doc.het_hieu_luc)}`],
      ["Trạng thái hiện hành", statusLabel],
      ["Nhóm chuyên ngành", grpName || "—"],
      ["Nguồn xác minh", `${String(doc.nguon_xac_minh || "vanban.chinhphu.vn").replace(/\s*\(\s*docid\s*=\s*\d+\s*\)/gi, "").replace(/\s*[·•\-–]?\s*docid\s*=\s*\d+/gi, "").replace(/\s*[·•]\s*\)/g, ")").trim()}`],
    ];
    const iXml = infoRows
      .map((r) => `<w:tr>${wCell(wPara(wRun(r[0], { bold: true, size: 23 }), { align: "left" }), { widthDxa: 2600, fill: "F8FAFC" })}${wCell(wPara(wRun(r[1], { size: 23 }), { align: "left" }), { widthDxa: 6754 })}</w:tr>`)
      .join("");
    body += wTable(iXml, [2600, 6754], true);

    if (doc.tom_tat) {
      body += wPara(wRun("1. Tóm tắt nghiệp vụ & phạm vi áp dụng:", { bold: true }), { before: 140, after: 40 });
      body += wPara(wRun(doc.tom_tat), { indent: 567 });
    }
    if (doc.chuyen_tiep) {
      body += wPara(wRun("2. Quy định chuyển tiếp:", { bold: true }), { before: 100, after: 40 });
      body += wPara(wRun(doc.chuyen_tiep, { highlight: "yellow" }), { indent: 567 });
    }
    if (basisItems && basisItems.length) {
      body += wPara(wRun(`3. Văn bản căn cứ ban hành (${basisItems.length} văn bản):`, { bold: true }), { before: 120, after: 60 });
      for (const b of basisItems) {
        body += wPara(wRun(`- ${b.so ? b.so + ": " : ""}${b.ten}${b.docid ? " (Nguồn: Cổng TTĐT Chính phủ)" : ""}`, { italic: true, size: 24 }), { indent: 280, before: 20, after: 30 });
      }
    }
    if (note && note.trim()) {
      body += wPara(wRun("4. Ghi chú nghiệp vụ cá nhân:", { bold: true }), { before: 120, after: 40 });
      body += wPara(wRun(note), { indent: 567 });
    }

    body += wPara(wRun("Xuất từ Sổ tay Pháp luật Đất đai & Thủy lợi", { italic: true, size: 22, color: "475569" }), { align: "right", before: 180, after: 0 });

    const safeName = safeFilename(`HoSo_${code}`);
    triggerDownload(makeDocxBlob(body), safeName);
  }

  /* -------------------- 6. EXPORT 4: TOÀN VĂN VĂN BẢN TIẾNG VIỆT (.DOCX) -------------------- */
  function exportFullDocTextDocx(ctx) {
    const { doc, code, articles, statusLabel, basisItems, refDateFmt, fmtDateFn } = ctx;
    if (!articles || !articles.length) {
      return exportDocProfileDocx(ctx);
    }
    const cleanT = (s) => String(s || "").replace(/⟦fn:\d+⟧/g, "");
    let body = buildOfficialHeader(refDateFmt);

    const loaiUpper = String(doc.loai || "VĂN BẢN PHÁP LUẬT").toUpperCase();
    body += wPara(wRun(`Số: ${code}`, { size: 24 }), { align: "left", before: 80, after: 20 });
    body += wPara(wRun(`Ban hành: ${fmtDateFn(doc.ngay_ban_hanh)} · Hiệu lực: ${fmtDateFn(doc.ngay_hieu_luc)} · Tình trạng: ${statusLabel}`, { italic: true, size: 22, color: "475569" }), { align: "left", before: 0, after: 100 });
    body += wPara(wRun(loaiUpper, { bold: true, size: 28 }), { align: "center", before: 120, after: 40 });
    body += wPara(wRun(doc.trich_yeu || doc.ten_ngan || code, { bold: true, size: 25 }), { align: "center", before: 0, after: 120 });

    if (basisItems && basisItems.length) {
      for (const b of basisItems) {
        body += wPara(wRun(`Căn cứ ${b.ten || b.so};`, { italic: true, size: 24 }), { indent: 567, before: 20, after: 30 });
      }
    }

    let lastCh = "";
    for (const a of articles) {
      if (a.chuong && a.chuong !== lastCh) {
        lastCh = a.chuong;
        body += wPara(wRun(`Chương ${a.chuong}${a.chuong_ten ? "\n" + a.chuong_ten : ""}`, { bold: true, size: 26 }), { align: "center", before: 160, after: 60 });
      }
      body += wPara(wRun(`Điều ${a.so}. ${cleanT(a.ten || "")}`, { bold: true, size: 25 }), { align: "left", before: 100, after: 40 });
      for (const p of a.noi_dung || []) {
        const txt = cleanT(p).trim();
        if (txt) body += wPara(wRun(txt, { size: 25 }), { align: "both", indent: 567, before: 20, after: 40 });
      }
    }

    body += wPara(wRun(`Xuất toàn văn từ Sổ tay Pháp luật Đất đai & Thủy lợi · Nguồn: ${doc.nguon || "vanban.chinhphu.vn"}`, { italic: true, size: 21, color: "475569" }), { align: "right", before: 200, after: 0 });
    const safeName = safeFilename(`ToanVan_${code}`);
    triggerDownload(makeDocxBlob(body), safeName);
  }

  /* -------------------- 7. EXPORT 5: ĐOẠN CĂN CỨ PHÁP LÝ CHUẨN HÓA (NĐ 30/2020) -------------------- */
  function buildCustomHeader(orgParent, orgName, docNo, place, dateVn, formCode) {
    const leftCell = wCell(
      (orgParent ? wPara(wRun(String(orgParent).toUpperCase(), { size: 22 }), { align: "center", before: 0, after: 10 }) : "") +
        wPara(wRun(String(orgName || "CƠ QUAN / ĐƠN VỊ BAN HÀNH").toUpperCase(), { bold: true, size: 22, underline: true }), { align: "center", before: 0, after: 30 }) +
        (docNo ? wPara(wRun(`Số: ${docNo}`, { size: 24 }), { align: "center", before: 20, after: 0 }) : ""),
      { widthDxa: 4100, borders: false }
    );
    const rightCell = wCell(
      (formCode ? wPara(wRun(formCode, { bold: true, italic: true, size: 21 }), { align: "right", before: 0, after: 20 }) : "") +
        wPara(wRun("CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", { bold: true, size: 22 }), { align: "center", before: 0, after: 10 }) +
        wPara(wRun("Độc lập - Tự do - Hạnh phúc", { bold: true, size: 24, underline: true }), { align: "center", before: 0, after: 35 }) +
        wPara(wRun(`${place || "......"}, ${dateVn || "ngày ... tháng ... năm ..."}`, { italic: true, size: 24 }), { align: "center", before: 20, after: 0 }),
      { widthDxa: 5254, borders: false }
    );
    return wTable(`<w:tr>${leftCell}${rightCell}</w:tr>`, [4100, 5254], false);
  }

  function exportBasisBlockDocx(ctx) {
    const { signDateFmt, lines = [], auditRows = [], docTitle = "PHẦN CĂN CỨ PHÁP LÝ ĐÃ CHUẨN HÓA" } = ctx;
    let body = buildOfficialHeader(signDateFmt || "");
    body += wPara(wRun(docTitle.toUpperCase(), { bold: true, size: 28 }), { align: "center", before: 200, after: 40 });
    body += wPara(wRun(`(Rà soát hiệu lực theo mốc ngày ký: ${signDateFmt || "hiện tại"} · Sắp xếp thứ bậc chuẩn NĐ 30/2020/NĐ-CP)`, { italic: true, size: 22, color: "475569" }), { align: "center", before: 0, after: 140 });

    for (const ln of lines) {
      if (String(ln || "").trim()) {
        body += wPara(wRun(String(ln).trim(), { italic: true, size: 26 }), { align: "both", indent: 567, before: 30, after: 50 });
      }
    }

    if (auditRows.length) {
      body += wPara(wRun("PHỤ LỤC: BẢNG ĐỐI CHIẾU HIỆU LỰC CÁC VĂN BẢN ĐƯỢC RÀ SOÁT", { bold: true, size: 24 }), { align: "left", before: 200, after: 80 });
      const hdr = `<w:tr>
        ${wCell(wPara(wRun("TT", { bold: true, size: 22 }), { align: "center" }), { widthDxa: 650, fill: "DBEAFE" })}
        ${wCell(wPara(wRun("Văn bản trích trong dự thảo", { bold: true, size: 22 }), { align: "center" }), { widthDxa: 2600, fill: "DBEAFE" })}
        ${wCell(wPara(wRun("Kết quả kiểm tra", { bold: true, size: 22 }), { align: "center" }), { widthDxa: 2100, fill: "DBEAFE" })}
        ${wCell(wPara(wRun("Khuyến nghị chuẩn hóa", { bold: true, size: 22 }), { align: "center" }), { widthDxa: 4004, fill: "DBEAFE" })}
      </w:tr>`;
      const rows = auditRows
        .map(
          (r, i) => `<w:tr>
            ${wCell(wPara(wRun(String(i + 1), { size: 22 }), { align: "center" }), { widthDxa: 650 })}
            ${wCell(wPara(wRun(r.cited || "", { bold: true, size: 22 }), { align: "left" }), { widthDxa: 2600 })}
            ${wCell(wPara(wRun(r.statusText || "", { bold: true, size: 22, color: r.colorHex || "0F172A" }), { align: "left" }), { widthDxa: 2100 })}
            ${wCell(wPara(wRun(r.advice || "", { size: 22 }), { align: "left" }), { widthDxa: 4004 })}
          </w:tr>`
        )
        .join("");
      body += wTable(hdr + rows, [650, 2600, 2100, 4004], true);
    }

    body += wPara(wRun("Xuất tự động từ công cụ Rà soát Căn cứ Pháp lý — Sổ tay Pháp luật Đất đai & Thủy lợi", { italic: true, size: 21, color: "475569" }), { align: "right", before: 180, after: 0 });
    triggerDownload(makeDocxBlob(body), safeFilename(`CanCuPhapLy_ChuanHoa_${signDateFmt || "ND30"}`));
  }

  /* -------------------- 8. EXPORT 6: ĐIỀN BIỂU MẪU PHÁP LÝ CHUẨN NĐ 30/2020 (.DOCX) -------------------- */
  function exportFilledFormDocx(ctx) {
    const {
      formCode,
      formSubNote,
      headerStyle = "petition", // "petition" (Đơn/Tờ khai: chỉ Quốc hiệu) | "official" (Báo cáo/Giấy phép/Phương án: 2 cột)
      orgParent,
      orgName,
      docNo,
      place,
      dateVn,
      title,
      subtitle,
      recipient,
      basisLines = [],
      sections = [], // [{ heading, paragraphs: [], table: { headers: [], rows: [], widths: [] } }]
      recipientsList = [],
      signerRole,
      signerNote,
      signerName,
      filePrefix = "BieuMau",
    } = ctx;

    let body = "";
    if (headerStyle === "official") {
      body += buildCustomHeader(orgParent, orgName, docNo, place, dateVn, formCode);
    } else {
      if (formCode) {
        body += wPara(wRun(formCode, { bold: true, size: 22 }), { align: "right", before: 0, after: 10 });
      }
      if (formSubNote) {
        body += wPara(wRun(formSubNote, { italic: true, size: 20, color: "475569" }), { align: "right", before: 0, after: 40 });
      }
      body += wPara(wRun("CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", { bold: true, size: 26 }), { align: "center", before: 0, after: 15 });
      body += wPara(wRun("Độc lập - Tự do - Hạnh phúc", { bold: true, size: 28, underline: true }), { align: "center", before: 0, after: 60 });
      body += wPara(wRun(`${place || "......"}, ${dateVn || "ngày ... tháng ... năm ..."}`, { italic: true, size: 25 }), { align: "right", before: 20, after: 80 });
    }

    body += wPara(wRun(String(title || "BIỂU MẪU PHÁP LÝ").toUpperCase(), { bold: true, size: 28 }), { align: "center", before: 140, after: subtitle ? 30 : 100 });
    if (subtitle) {
      body += wPara(wRun(subtitle, { bold: true, size: 25 }), { align: "center", before: 0, after: 100 });
    }
    if (recipient) {
      body += wPara(wRun("Kính gửi: ", { bold: true, size: 26 }) + wRun(recipient, { bold: true, size: 26 }), { align: "center", before: 40, after: 120 });
    }

    for (const bl of basisLines) {
      if (String(bl || "").trim()) {
        body += wPara(wRun(String(bl).trim(), { italic: true, size: 25 }), { align: "both", indent: 567, before: 20, after: 40 });
      }
    }

    for (const sec of sections) {
      if (sec.heading) {
        body += wPara(wRun(sec.heading, { bold: true, size: 26 }), { align: "left", before: 120, after: 50 });
      }
      for (const p of sec.paragraphs || []) {
        if (typeof p === "string") {
          body += wPara(wRun(p, { size: 26 }), { align: "both", indent: 567, before: 25, after: 45 });
        } else if (p && p.label) {
          body += wPara(wRun(`${p.label}: `, { bold: true, size: 26 }) + wRun(p.value || "........................................", { size: 26 }), { align: "both", indent: p.noIndent ? 0 : 280, before: 25, after: 45 });
        }
      }
      if (sec.table && sec.table.rows && sec.table.rows.length) {
        const cols = sec.table.headers ? sec.table.headers.length : sec.table.rows[0].length;
        const widths = sec.table.widths && sec.table.widths.length === cols
          ? sec.table.widths
          : Array.from({ length: cols }, () => Math.floor(9354 / cols));
        let rowsXml = "";
        if (sec.table.headers && sec.table.headers.length) {
          rowsXml += `<w:tr>${sec.table.headers
            .map((h, i) => wCell(wPara(wRun(h, { bold: true, size: 23 }), { align: "center" }), { widthDxa: widths[i], fill: "E0F2FE" }))
            .join("")}</w:tr>`;
        }
        for (const row of sec.table.rows) {
          rowsXml += `<w:tr>${row
            .map((val, i) =>
              wCell(wPara(wRun(String(val ?? ""), { size: 23, bold: i === 0 && !sec.table.headers }), { align: i === 0 && sec.table.headers && widths[i] <= 900 ? "center" : "left" }), { widthDxa: widths[i] })
            )
            .join("")}</w:tr>`;
        }
        body += wTable(rowsXml, widths, true);
        body += wPara("", { before: 40, after: 0 });
      }
    }

    const leftSig = recipientsList.length
      ? wCell(
          wPara(wRun("Nơi nhận:", { bold: true, italic: true, size: 22 }), { align: "left", before: 0, after: 20 }) +
            recipientsList.map((r) => wPara(wRun(`- ${r};`, { size: 21 }), { align: "left", before: 0, after: 15 })).join(""),
          { widthDxa: 4500, borders: false }
        )
      : wCell(wPara("", { before: 0, after: 0 }), { widthDxa: 4500, borders: false });

    const rightSig = wCell(
      wPara(wRun(String(signerRole || "NGƯỜI LÀM ĐƠN / ĐẠI DIỆN ĐƠN VỊ").toUpperCase(), { bold: true, size: 24 }), { align: "center", before: 0, after: 20 }) +
        wPara(wRun(signerNote || "(Ký, ghi rõ họ tên và đóng dấu nếu có)", { italic: true, size: 22 }), { align: "center", before: 0, after: 700 }) +
        (signerName ? wPara(wRun(signerName, { bold: true, size: 25 }), { align: "center", before: 0, after: 0 }) : ""),
      { widthDxa: 4854, borders: false }
    );

    body += wPara("", { before: 140, after: 0 }) + wTable(`<w:tr>${leftSig}${rightSig}</w:tr>`, [4500, 4854], false);
    triggerDownload(makeDocxBlob(body), safeFilename(filePrefix));
  }

  /* -------------------- 9. EXPORT 7: BIÊN BẢN VI PHẠM HÀNH CHÍNH (MẪU MBB01 · NĐ 118/2021) -------------------- */
  function exportVphcMinutesDocx(ctx) {
    const {
      orgParent,
      orgName,
      minutesNo,
      place,
      dateVn,
      timeStr,
      pillarLabel,
      officerName,
      officerTitle,
      officerUnit,
      violatorType,
      violatorName,
      violatorDob,
      violatorId,
      violatorAddr,
      violatorRep,
      actName,
      actDetail,
      legalRef,
      penaltyRangeText,
      authText,
      remedyText,
      violatorOpinion,
      witnessName,
      witnessAddr,
      hearingDate,
    } = ctx;

    let body = buildCustomHeader(orgParent, orgName, minutesNo || "....../BB-VPHC", place, dateVn, "Mẫu biên bản số 01 (NĐ 118/2021/NĐ-CP)");
    body += wPara(wRun("BIÊN BẢN VI PHẠM HÀNH CHÍNH", { bold: true, size: 30 }), { align: "center", before: 180, after: 30 });
    body += wPara(wRun(`Về lĩnh vực ${pillarLabel || "Đất đai / Thủy lợi"}`, { bold: true, italic: true, size: 25 }), { align: "center", before: 0, after: 120 });

    body += wPara(wRun("Căn cứ Luật Xử lý vi phạm hành chính năm 2012 (được sửa đổi, bổ sung năm 2020, 2025);", { italic: true, size: 25 }), { indent: 567, before: 20, after: 30 });
    body += wPara(wRun(`Căn cứ ${legalRef || "Nghị định xử phạt vi phạm hành chính hiện hành"};`, { italic: true, size: 25 }), { indent: 567, before: 20, after: 60 });

    body += wPara(
      wRun(`Hôm nay, hồi ${timeStr || "... giờ ... phút"}, ${dateVn || "ngày ... tháng ... năm ..."}, tại ${place || "........................................"}, chúng tôi gồm:`, { size: 26 }),
      { indent: 567, before: 40, after: 60 }
    );

    body += wPara(wRun("1. Người lập biên bản:", { bold: true, size: 26 }), { before: 60, after: 30 });
    body += wPara(wRun(`Họ và tên: ${officerName || "........................................"}   Chức vụ: ${officerTitle || "........................................"}`, { size: 26 }), { indent: 280, before: 15, after: 30 });
    body += wPara(wRun(`Đơn vị công tác: ${officerUnit || orgName || "........................................"}`, { size: 26 }), { indent: 280, before: 15, after: 50 });

    body += wPara(wRun(`2. Tiến hành lập biên bản vi phạm hành chính đối với ${violatorType === "org" ? "tổ chức" : "cá nhân"} có tên sau đây:`, { bold: true, size: 26 }), { before: 60, after: 30 });
    body += wPara(wRun(`${violatorType === "org" ? "Tên tổ chức" : "Họ và tên"}: ${violatorName || "........................................"}${violatorDob ? `   Ngày sinh / Năm thành lập: ${violatorDob}` : ""}`, { size: 26 }), { indent: 280, before: 15, after: 30 });
    body += wPara(wRun(`${violatorType === "org" ? "Mã số doanh nghiệp / QĐ thành lập" : "Số định danh cá nhân / CCCD"}: ${violatorId || "........................................"}`, { size: 26 }), { indent: 280, before: 15, after: 30 });
    body += wPara(wRun(`Địa chỉ trụ sở / Nơi ở hiện tại: ${violatorAddr || "........................................"}`, { size: 26 }), { indent: 280, before: 15, after: 30 });
    if (violatorType === "org" && violatorRep) {
      body += wPara(wRun(`Người đại diện theo pháp luật: ${violatorRep}`, { size: 26 }), { indent: 280, before: 15, after: 30 });
    }

    body += wPara(wRun("3. Đã có hành vi vi phạm hành chính:", { bold: true, size: 26 }), { before: 80, after: 40 });
    body += wPara(wRun(actName || "", { bold: true, size: 26 }), { indent: 280, before: 15, after: 40 });
    body += wPara(wRun(`Mô tả hiện trạng / quy mô vi phạm: ${actDetail || "...................................................................................................."}`, { size: 26 }), { indent: 280, before: 15, after: 40 });
    body += wPara(wRun(`4. Quy định tại: `, { bold: true, size: 26 }) + wRun(legalRef || "", { size: 26 }), { before: 50, after: 40 });
    body += wPara(wRun(`   Khung tiền phạt tham chiếu: `, { bold: true, size: 25 }) + wRun(penaltyRangeText || "", { size: 25 }), { before: 15, after: 35 });
    body += wPara(wRun(`   Thẩm quyền xử phạt dự kiến: `, { bold: true, size: 25 }) + wRun(authText || "", { size: 25 }), { before: 15, after: 35 });
    body += wPara(wRun(`   Biện pháp khắc phục hậu quả dự kiến: `, { bold: true, size: 25 }) + wRun(remedyText || "", { size: 25 }), { before: 15, after: 50 });

    body += wPara(wRun("5. Ý kiến trình bày của người vi phạm / đại diện tổ chức vi phạm:", { bold: true, size: 26 }), { before: 60, after: 30 });
    body += wPara(wRun(violatorOpinion || "....................................................................................................................................", { size: 26 }), { indent: 280, before: 15, after: 50 });

    if (witnessName) {
      body += wPara(wRun("6. Người chứng kiến / Người bị thiệt hại (nếu có):", { bold: true, size: 26 }), { before: 50, after: 30 });
      body += wPara(wRun(`Họ và tên: ${witnessName}${witnessAddr ? ` · Địa chỉ: ${witnessAddr}` : ""}`, { size: 26 }), { indent: 280, before: 15, after: 50 });
    }

    body += wPara(
      wRun(`Yêu cầu cá nhân/tổ chức vi phạm chấm dứt ngay hành vi vi phạm. Trong thời hạn 02 ngày làm việc (hoặc 05 ngày làm việc nếu giải trình bằng văn bản), cá nhân/tổ chức vi phạm có quyền gửi văn bản giải trình tới người có thẩm quyền xử phạt${hearingDate ? ` trước ngày ${hearingDate}` : ""}.`, { size: 25 }),
      { indent: 567, before: 60, after: 50 }
    );
    body += wPara(
      wRun("Biên bản lập xong hồi ...... giờ ...... phút cùng ngày, gồm ...... trang, được lập thành 02 bản có nội dung và giá trị pháp lý như nhau; đã đọc lại cho những người có tên trên cùng nghe, công nhận đúng sự thật và cùng ký tên dưới đây.", { size: 25 }),
      { indent: 567, before: 20, after: 100 }
    );

    const c1 = wCell(
      wPara(wRun("CÁ NHÂN / ĐẠI DIỆN TỔ CHỨC VI PHẠM", { bold: true, size: 21 }), { align: "center", before: 0, after: 20 }) +
        wPara(wRun("(Ký, ghi rõ họ tên)", { italic: true, size: 20 }), { align: "center", before: 0, after: 650 }) +
        (violatorName ? wPara(wRun(violatorName, { bold: true, size: 22 }), { align: "center" }) : ""),
      { widthDxa: 3118, borders: false }
    );
    const c2 = wCell(
      wPara(wRun("NGƯỜI CHỨNG KIẾN", { bold: true, size: 21 }), { align: "center", before: 0, after: 20 }) +
        wPara(wRun("(Ký, ghi rõ họ tên)", { italic: true, size: 20 }), { align: "center", before: 0, after: 650 }) +
        (witnessName ? wPara(wRun(witnessName, { bold: true, size: 22 }), { align: "center" }) : ""),
      { widthDxa: 3118, borders: false }
    );
    const c3 = wCell(
      wPara(wRun("NGƯỜI LẬP BIÊN BẢN", { bold: true, size: 21 }), { align: "center", before: 0, after: 20 }) +
        wPara(wRun("(Ký, ghi rõ họ tên)", { italic: true, size: 20 }), { align: "center", before: 0, after: 650 }) +
        (officerName ? wPara(wRun(officerName, { bold: true, size: 22 }), { align: "center" }) : ""),
      { widthDxa: 3118, borders: false }
    );
    body += wTable(`<w:tr>${c1}${c2}${c3}</w:tr>`, [3118, 3118, 3118], false);

    triggerDownload(makeDocxBlob(body), safeFilename(`BienBan_VPHC_${violatorName || "DuThao"}`));
  }

  global.DOCX_EXPORT = {
    exportCompareDocx,
    exportAdvisorDocx,
    exportDocProfileDocx,
    exportFullDocTextDocx,
    exportBasisBlockDocx,
    exportFilledFormDocx,
    exportVphcMinutesDocx,
  };
})(window);

