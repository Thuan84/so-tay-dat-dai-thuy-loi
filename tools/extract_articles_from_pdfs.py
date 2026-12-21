#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Trình bóc tách toàn văn Điều luật tự động từ PDF gốc Cổng Chính phủ (PyMuPDF)
- Đọc toàn bộ 135+ văn bản trong data/handbook_bundle.js
- Giữ nguyên 100% các điều luật cốt lõi đã biên tập tay (curated) khi PDF là bản scan
- Với mọi văn bản có PDF lớp text (VBHN, Luật, Nghị định, Thông tư, Quyết định...),
  tự động bóc tách Chương / Điều / Khoản sạch sẽ (bỏ mục lục, bỏ watermark Cổng CP, dừng trước Phụ lục/Nơi nhận)
- Cập nhật data/articles_bundle.js & cờ co_toan_van + stats.total_articles trong data/handbook_bundle.js
"""
from __future__ import annotations

import json
import re
import ssl
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

import fitz  # PyMuPDF

ROOT = Path(__file__).resolve().parent.parent
HANDBOOK_JS = ROOT / "data" / "handbook_bundle.js"
ARTICLES_JS = ROOT / "data" / "articles_bundle.js"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
SSL_CTX = ssl.create_default_context()

# Các dòng rác tiêu đề/chân trang PDF Cổng CP
NOISE_LINE_RE = re.compile(
    r"^(?:"
    r"\d{1,3}|"
    r"[-–—_\s]{3,}|"
    r"Cổng\s+Thông\s+tin\s+điện\s+tử\s+Chính\s+phủ.*|"
    r"vanban\.chinhphu\.vn.*|"
    r"congbao\.chinhphu\.vn.*|"
    r"CÔNG\s+BÁO/Số.*|"
    r"Trang\s+\d+(?:/\d+)?|"
    r"\[\d+\]\s*$"
    r")$",
    re.I,
)

CHAPTER_RE = re.compile(r"^Chương\s+([IVXLCDM]+|\d+)\b[\s.:\-]*(.*)$", re.I)
ARTICLE_RE = re.compile(r"^Điều\s+(\d+[a-z]?)\.\s*(.*)$", re.I)
STOP_SECTION_RE = re.compile(
    r"^(?:Nơi\s+nhận:|PHỤ\s+LỤC\b|Mẫu\s+số\s+0?1\b|TM\.\s*CHÍNH\s+PHỦ|KT\.\s*BỘ\s+TRƯỞNG|BỘ\s+TRƯỞNG\s*$|CHỦ\s+TỊCH\s+QUỐC\s+HỘI\s*$|THỦ\s+TƯỚNG\s*$)",
    re.I,
)
TOC_DOTS_RE = re.compile(r"\.{4,}\s*\d+\s*$")
CLAUSE_START_RE = re.compile(r"^(?:\d+[a-z]?\.(?:⟦fn:\d+⟧)?\s+|[a-zđ]\)(?:⟦fn:\d+⟧)?\s+|[-+•]\s+)", re.I)
FN_START_PHRASE_RE = re.compile(
    r"^(?:Cụm\s+từ|Khoản|Điểm|Điều|Chương|Mục|Phần|Tên|Từ|Số|Nghị\s+định|Thông\s+tư|Luật|Quyết\s+định|Phụ\s+lục|Bãi\s+bỏ|Sửa\s+đổi|Bổ\s+sung|Thay\s+thế|Quy\s+định)\b",
    re.I,
)
FN_TAG_RE = re.compile(r"⟦fn:(\d+)⟧")


def extract_vbhn_body_and_footnotes(pdf: fitz.Document, max_pages: int) -> tuple[str, dict[str, str]]:
    """
    Bóc tách sạch thân văn bản và chú thích chân trang của Văn bản hợp nhất (VBHN) bằng cỡ chữ/tọa độ PyMuPDF.
    - Loại bỏ hoàn toàn chữ chú thích chân trang khỏi thân Điều luật.
    - Gắn nhãn chỉ số chú thích ⟦fn:N⟧ đúng vị trí chữ nhỏ (superscript), không ảnh hưởng m2/m3/km2.
    - Gom đầy đủ nội dung chú thích (kể cả chú thích kéo dài sang trang sau như [1]).
    """
    # 1. Xác định cỡ chữ thân văn bản phổ biến nhất (thường 13-14pt)
    size_hist: dict[int, int] = {}
    sample_pages = min(max_pages, 10)
    for i in range(sample_pages):
        d = pdf[i].get_text("dict")
        for b in d.get("blocks", []):
            if b.get("type") != 0:
                continue
            for ln in b.get("lines", []):
                for sp in ln.get("spans", []):
                    txt = sp.get("text", "").strip()
                    if len(txt) >= 8:
                        sz_bin = round(sp.get("size", 13.0) * 2)  # 0.5pt bins
                        size_hist[sz_bin] = size_hist.get(sz_bin, 0) + len(txt)
    body_size = (max(size_hist.items(), key=lambda x: x[1])[0] / 2.0) if size_hist else 14.0
    fn_line_max_sz = body_size - 2.0
    sup_max_sz = body_size - 2.6

    footnotes: dict[str, str] = {}
    body_lines: list[str] = []
    cur_fn: str | None = None
    last_fn_num = 0

    for pno in range(max_pages):
        page = pdf[pno]
        page_h = page.rect.height or 842.0
        d = page.get_text("dict")
        page_lines: list[tuple[float, float, list[dict[str, Any]]]] = []
        for b in d.get("blocks", []):
            if b.get("type") != 0:
                continue
            for ln in b.get("lines", []):
                spans = [s for s in ln.get("spans", []) if s.get("text")]
                if not spans:
                    continue
                sizes = [s.get("size", 0.0) for s in spans if s.get("text", "").strip()]
                if not sizes:
                    continue
                y = float(ln["bbox"][1])
                page_lines.append((y, max(sizes), spans))
        page_lines.sort(key=lambda x: x[0])

        in_fn_zone = False
        for y, max_sz, spans in page_lines:
            raw_txt = "".join(s["text"] for s in spans).strip()
            if not raw_txt:
                continue
            # Bỏ số trang đầu/cuối trang
            if (y < 55 or y > page_h - 45) and re.match(r"^\d{1,3}$", raw_txt):
                continue

            # Dòng chú thích chân trang: cỡ chữ nhỏ hơn thân văn bản rõ rệt (thường 10pt so với 14pt)
            if max_sz <= fn_line_max_sz:
                first_ne = next((s for s in spans if s["text"].strip()), None)
                first_txt = first_ne["text"].strip() if first_ne else ""
                first_sz = float(first_ne["size"]) if first_ne else max_sz

                if first_ne and first_sz <= max_sz - 1.2 and re.match(r"^\d{1,3}$", first_txt):
                    fn_i = int(first_txt)
                    if fn_i > last_fn_num or first_txt not in footnotes:
                        in_fn_zone = True
                        cur_fn = first_txt
                        last_fn_num = max(last_fn_num, fn_i)
                        idx_f = spans.index(first_ne)
                        rest = "".join(s["text"] for s in spans[idx_f + 1 :]).strip()
                        footnotes[cur_fn] = clean_ws(rest)
                        continue

                m_num_fn = re.match(r"^(\d{1,3})\s+(.+)$", raw_txt)
                if (
                    m_num_fn
                    and (in_fn_zone or y > page_h * 0.45)
                    and FN_START_PHRASE_RE.match(m_num_fn.group(2))
                    and m_num_fn.group(1) not in footnotes
                    and last_fn_num < int(m_num_fn.group(1)) <= last_fn_num + 5
                ):
                    in_fn_zone = True
                    cur_fn = m_num_fn.group(1)
                    last_fn_num = int(cur_fn)
                    footnotes[cur_fn] = clean_ws(m_num_fn.group(2))
                    continue

                # Chú thích nối tiếp từ dòng trước (hoặc từ trang trước tràn xuống cuối trang)
                if cur_fn and (in_fn_zone or y > page_h * 0.52):
                    in_fn_zone = True
                    footnotes[cur_fn] = clean_ws(footnotes.get(cur_fn, "") + " " + raw_txt)
                    continue

                # Dòng cỡ nhỏ nằm sát chân trang (header/footer rác)
                if y > page_h * 0.65:
                    continue
            else:
                in_fn_zone = False

            # Ghép dòng thân văn bản, giữ chỉ số superscript ⟦fn:N⟧
            out = ""
            for s in spans:
                t = s["text"]
                ts = t.strip()
                if s.get("size", body_size) <= sup_max_sz and re.match(r"^\d{1,3}$", ts):
                    # Giữ nguyên đơn vị đo m2, m3, km2, cm2, 10^x
                    if re.search(r"(?:m|km|cm|mm|dm|ha|10)$", out.rstrip(), re.I) and ts in ("2", "3", "4", "6"):
                        out += t
                    else:
                        out += f"⟦fn:{ts}⟧"
                else:
                    out += t
            body_lines.append(out.strip())

    # Chỉ giữ lại các thẻ ⟦fn:N⟧ thực sự tồn tại trong từ điển footnotes (tránh số lạ)
    cleaned_body = "\n".join(body_lines)
    cleaned_body = FN_TAG_RE.sub(lambda m: m.group(0) if m.group(1) in footnotes else "", cleaned_body)
    return cleaned_body, footnotes


def clean_ws(s: str) -> str:
    return re.sub(r"\s+", " ", str(s or "")).strip()


def clean_article_paragraphs(raw_lines: list[str]) -> list[str]:
    """Ghép các dòng bị ngắt cứng trong PDF thành đoạn khoản/điểm mạch lạc."""
    paras: list[str] = []
    cur = ""
    for line in raw_lines:
        ln = clean_ws(line)
        if not ln or NOISE_LINE_RE.match(ln):
            continue
        if CLAUSE_START_RE.match(ln):
            if cur:
                paras.append(cur)
            cur = ln
        else:
            if not cur:
                cur = ln
            else:
                # Nếu dòng trước kết thúc bằng dấu chấm/chấm phẩy/hai chấm và dòng mới viết hoa rõ ràng -> giữ tách nhẹ hoặc ghép
                if cur.endswith((".", ";", ":")) and len(cur) > 120 and ln[0].isupper():
                    paras.append(cur)
                    cur = ln
                else:
                    cur += " " + ln
    if cur:
        paras.append(cur)
    # Giới hạn mỗi điều tối đa 24 đoạn (tránh phụ lục bảng biểu lọt vào cuối điều cuối)
    return [p[:1800] for p in paras[:24] if len(p) >= 3]


def parse_articles_from_text(full_text: str) -> list[dict[str, Any]]:
    lines = [ln.strip() for ln in full_text.splitlines()]
    articles: list[dict[str, Any]] = []
    cur_ch = ""
    cur_ch_ten = ""
    cur_art: dict[str, Any] | None = None
    seen_nums: set[str] = set()
    expect_ch_title = False

    def flush_current() -> None:
        nonlocal cur_art
        if not cur_art:
            return
        paras = clean_article_paragraphs(cur_art["raw_lines"])
        # Bỏ điều rỗng hoặc chỉ là dòng mục lục
        if paras or len(cur_art["ten"]) >= 6:
            num_key = cur_art["so"].lower()
            if num_key not in seen_nums:
                seen_nums.add(num_key)
                articles.append(
                    {
                        "so": cur_art["so"],
                        "ten": cur_art["ten"][:220] or f"Điều {cur_art['so']}",
                        "chuong": cur_art["chuong"],
                        "chuong_ten": cur_art["chuong_ten"][:160],
                        "noi_dung": paras if paras else [cur_art["ten"]],
                    }
                )
        cur_art = None

    for ln in lines:
        if not ln or NOISE_LINE_RE.match(ln) or TOC_DOTS_RE.search(ln):
            continue

        # Dừng khi gặp phần Nơi nhận / Phụ lục sau khi đã bóc được ít nhất 2 điều
        if len(articles) >= 2 and STOP_SECTION_RE.match(ln):
            flush_current()
            break

        m_ch = CHAPTER_RE.match(ln)
        if m_ch and len(ln) < 120:
            flush_current()
            cur_ch = m_ch.group(1).upper()
            rest = clean_ws(m_ch.group(2))
            cur_ch_ten = rest
            expect_ch_title = not bool(rest)
            continue

        if expect_ch_title:
            if not ARTICLE_RE.match(ln) and len(ln) < 140 and (ln.isupper() or ln[0].isupper()):
                cur_ch_ten = clean_ws(ln)
                expect_ch_title = False
                continue
            expect_ch_title = False

        m_art = ARTICLE_RE.match(ln)
        if m_art:
            art_so = m_art.group(1)
            art_rest = clean_ws(m_art.group(2))
            # Bỏ qua nếu là số điều phi lý (> 450) hoặc trích dẫn nằm giữa câu
            num_int = int(re.match(r"^\d+", art_so).group(0))
            if num_int == 0 or num_int > 450:
                if cur_art:
                    cur_art["raw_lines"].append(ln)
                continue
            flush_current()
            # Tách tên điều khỏi nội dung nếu khoản 1 dính cùng dòng (VD: "Điều 1. Phạm vi điều chỉnh 1. Nghị định này...")
            ten = art_rest
            first_lines: list[str] = []
            m_inline = re.match(r"^([^.;:]{4,140})\s+(1\.\s+.+)$", art_rest)
            if m_inline:
                ten = m_inline.group(1).strip()
                first_lines.append(m_inline.group(2).strip())
            elif len(art_rest) > 170:
                # Nếu tiêu đề quá dài (nhiều quyết định viết nội dung ngay sau "Điều 1.")
                ten = art_rest[:110].rsplit(" ", 1)[0] + "…"
                first_lines.append(art_rest)
            cur_art = {
                "so": art_so,
                "ten": ten,
                "chuong": cur_ch,
                "chuong_ten": cur_ch_ten,
                "raw_lines": first_lines,
            }
            continue

        if cur_art:
            # Nếu tên điều bị ngắt xuống dòng 2 ngay sau "Điều X." (chưa có raw_lines và không bắt đầu bằng "1.")
            if (
                not cur_art["raw_lines"]
                and cur_art["ten"]
                and len(cur_art["ten"]) < 85
                and not cur_art["ten"].endswith((".", ":", ";"))
                and not CLAUSE_START_RE.match(ln)
                and len(ln) < 95
                and not re.match(r"^(?:Nghị định|Thông tư|Luật|Quyết định|Cơ quan|Ủy ban|Bộ|Tổ chức|Cá nhân)\b", ln)
            ):
                cur_art["ten"] = clean_ws(cur_art["ten"] + " " + ln)
            else:
                cur_art["raw_lines"].append(ln)

    flush_current()
    # Chỉ nhận kết quả hợp lệ (ít nhất 2 điều luật trở lên & không quá 260 điều/VB để giữ bundle gọn nhanh)
    if len(articles) < 2:
        return []
    return articles[:260]


def extract_doc_pdf(doc: dict[str, Any]) -> tuple[str, list[dict[str, Any]], dict[str, str], bool]:
    key = doc["key"]
    is_vbhn = bool(doc.get("is_consolidated")) or ("VBHN" in str(doc.get("so") or "").upper())
    files = doc.get("files") or []
    if not files:
        return key, [], {}, is_vbhn
    f0 = files[0]
    url = f0 if isinstance(f0, str) else str(f0.get("url") or "")
    if not url.lower().endswith(".pdf"):
        return key, [], {}, is_vbhn
    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=16, context=SSL_CTX) as resp:
            raw_bytes = resp.read(9_000_000)
        pdf = fitz.open(stream=raw_bytes, filetype="pdf")
        max_pages = min(len(pdf), 65 if is_vbhn else 45)
        footnotes: dict[str, str] = {}
        if is_vbhn:
            full_text, footnotes = extract_vbhn_body_and_footnotes(pdf, max_pages)
        else:
            chunks = [pdf[i].get_text("text") for i in range(max_pages)]
            full_text = "\n".join(chunks)
        if len(full_text.strip()) < 400:
            return key, [], {}, is_vbhn
        arts = parse_articles_from_text(full_text)
        # Chỉ giữ lại các footnotes thực sự được tham chiếu trong các Điều đã bóc tách (gọn nhẹ bundle)
        if footnotes and arts:
            used_ids = set()
            for a in arts:
                used_ids.update(FN_TAG_RE.findall(a.get("ten", "")))
                for p in a.get("noi_dung", []):
                    used_ids.update(FN_TAG_RE.findall(p))
            footnotes = {k: v[:500] for k, v in footnotes.items() if k in used_ids}
        return key, arts, footnotes, is_vbhn
    except Exception:
        return key, [], {}, is_vbhn


def main() -> None:
    # 1. Load handbook_bundle.js & articles_bundle.js hiện tại
    hb_raw = HANDBOOK_JS.read_text(encoding="utf-8")
    m_hb = re.search(r"window\.HANDBOOK_MASTER\s*=\s*(\{.*\})\s*;?\s*$", hb_raw, re.S)
    assert m_hb
    master = json.loads(m_hb.group(1))
    docs: list[dict[str, Any]] = master["docs"]

    art_raw = ARTICLES_JS.read_text(encoding="utf-8")
    m_art = re.search(r"window\.HANDBOOK_ARTICLES\s*=\s*(\{.*\})\s*;?\s*$", art_raw, re.S)
    assert m_art
    existing_articles = json.loads(m_art.group(1))
    by_doc: dict[str, list[dict[str, Any]]] = dict(existing_articles.get("by_doc") or {})
    footnotes_by_doc: dict[str, dict[str, str]] = dict(existing_articles.get("footnotes_by_doc") or {})

    # Giữ bản curated gốc cho các văn bản trọng điểm đã biên tập tay kỹ (đặc biệt các cặp so sánh mẫu)
    curated_keys = set(by_doc.keys())
    print(f"Starting with {len(curated_keys)} existing docs ({sum(len(v) for v in by_doc.values())} articles).", flush=True)

    # 2. Quét song song tất cả văn bản có PDF để bóc điều luật (+ chú thích VBHN sạch)
    extracted_docs = 0
    extracted_arts = 0
    vbhn_fn_docs = 0
    with ThreadPoolExecutor(max_workers=10) as ex:
        futs = [ex.submit(extract_doc_pdf, d) for d in docs]
        for fut in as_completed(futs):
            k, arts, footnotes, is_vbhn = fut.result()
            if not arts:
                continue
            if is_vbhn and footnotes:
                # VBHN có lớp text + chú thích chính thức: thay bằng bản sạch đã gắn ⟦fn:N⟧ (bỏ rác chân trang cũ)
                by_doc[k] = arts
                footnotes_by_doc[k] = footnotes
                vbhn_fn_docs += 1
                extracted_docs += 1
                extracted_arts += len(arts)
                print(f"  [VBHN+FN] {k}: {len(arts)} articles, {len(footnotes)} footnotes", flush=True)
            elif k in curated_keys:
                cur_list = by_doc[k]
                cur_nums = {str(a["so"]).lower() for a in cur_list}
                extra = [a for a in arts if str(a["so"]).lower() not in cur_nums]
                if extra:
                    merged = cur_list + extra
                    merged.sort(key=lambda a: (int(re.match(r"^\d+", str(a["so"])).group(0)), str(a["so"])))
                    by_doc[k] = merged
                    extracted_docs += 1
                    extracted_arts += len(extra)
                    print(f"  [MERGED] {k}: +{len(extra)} articles (total {len(merged)})", flush=True)
            else:
                by_doc[k] = arts
                extracted_docs += 1
                extracted_arts += len(arts)
                print(f"  [EXTRACTED] {k}: {len(arts)} articles", flush=True)

    # 3. Dựng lại index tìm kiếm gọn nhẹ (lọc bỏ thẻ ⟦fn:N⟧ khỏi tên điều trong index)
    index = []
    for dk, arr in by_doc.items():
        for a in arr:
            clean_ten = FN_TAG_RE.sub("", str(a.get("ten") or "")).strip()
            index.append({"doc": dk, "so": a["so"], "ten": clean_ten})

    new_bundle = {"by_doc": by_doc, "index": index, "footnotes_by_doc": footnotes_by_doc}
    total_arts = sum(len(v) for v in by_doc.values())
    total_fns = sum(len(v) for v in footnotes_by_doc.values())

    # 4. Cập nhật cờ co_toan_van & stats.total_articles trong handbook_bundle.js
    for d in docs:
        d["co_toan_van"] = d["key"] in by_doc and len(by_doc[d["key"]]) > 0
    if "stats" in master:
        master["stats"]["total_articles"] = total_arts

    ARTICLES_JS.write_text(
        "window.HANDBOOK_ARTICLES = " + json.dumps(new_bundle, ensure_ascii=False) + ";\n",
        encoding="utf-8",
    )
    HANDBOOK_JS.write_text(
        hb_raw[: m_hb.start(1)] + json.dumps(master, ensure_ascii=False, indent=2) + ";\n",
        encoding="utf-8",
    )

    size_kb = ARTICLES_JS.stat().st_size / 1024
    print(
        f"\nDONE! Total docs with articles: {len(by_doc)}/{len(docs)} | "
        f"Total articles: {total_arts} | VBHN w/ footnotes: {vbhn_fn_docs} ({total_fns} footnotes) | "
        f"articles_bundle.js = {size_kb:.1f} KB",
        flush=True,
    )


if __name__ == "__main__":
    main()

