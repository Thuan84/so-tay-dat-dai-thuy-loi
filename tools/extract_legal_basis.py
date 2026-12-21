#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Trích xuất & chuẩn hóa mục "Văn bản căn cứ ban hành" (van_ban_can_cu)
cho toàn bộ kho văn bản trong data/handbook_bundle.js:
  1. Ưu tiên nguồn chuẩn hóa xác minh từ PDF gốc ký số (đặc biệt các PDF scan).
  2. Tự động trích xuất phần "Căn cứ ...;" ở trang 1-2 của mọi PDF có lớp text từ Cổng CP.
  3. Tự động khớp liên kết (key) với các văn bản đang có trong kho.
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
BUNDLE_JS = ROOT / "data" / "handbook_bundle.js"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
SSL_CTX = ssl.create_default_context()

# Dữ liệu căn cứ chuẩn xác 100% đối chiếu trực tiếp từ PDF ký số (dành cho các văn bản cốt lõi & PDF scan)
CURATED_BASIS: dict[str, list[dict[str, str]]] = {
    "nd-115-2026-nd-cp": [
        {"so": "63/2025/QH15", "ten": "Luật Tổ chức Chính phủ số 63/2025/QH15"},
        {"so": "08/2017/QH14", "ten": "Luật Thủy lợi số 08/2017/QH14", "key": "luat-08-2017-qh14"},
        {"so": "35/2018/QH14", "ten": "Luật số 35/2018/QH14 (sửa đổi, bổ sung một số điều Luật Thủy lợi)"},
        {"so": "59/2020/QH14", "ten": "Luật Doanh nghiệp số 59/2020/QH14 (sửa đổi, bổ sung Luật Thủy lợi)"},
        {"so": "72/2020/QH14", "ten": "Luật Bảo vệ môi trường số 72/2020/QH14 (sửa đổi, bổ sung Luật Thủy lợi)"},
        {"so": "16/2023/QH15", "ten": "Luật Giá số 16/2023/QH15"},
        {"so": "28/2023/QH15", "ten": "Luật Tài nguyên nước số 28/2023/QH15 (sửa đổi, bổ sung Luật Thủy lợi)"},
        {"so": "54/2024/QH15", "ten": "Luật số 54/2024/QH15 (sửa đổi, bổ sung Luật Thủy lợi)"},
        {"so": "146/2025/QH15", "ten": "Luật số 146/2025/QH15 (sửa đổi, bổ sung các Luật nông nghiệp và môi trường)"},
        {"so": "44/2024/QH15", "ten": "Luật số 44/2024/QH15 (sửa đổi, bổ sung Luật Giá)"},
        {"so": "61/2024/QH15", "ten": "Luật số 61/2024/QH15 (sửa đổi, bổ sung Luật Giá)"},
        {"so": "95/2025/QH15", "ten": "Luật số 95/2025/QH15 (sửa đổi, bổ sung Luật Giá)"},
        {"so": "140/2025/QH15", "ten": "Luật số 140/2025/QH15 (sửa đổi, bổ sung Luật Giá)"},
    ],
    "118-2026-vbhn-nd-bnnmt": [
        {"so": "114/2018/NĐ-CP", "ten": "Nghị định 114/2018/NĐ-CP về quản lý an toàn đập, hồ chứa nước (văn bản gốc hợp nhất)", "key": "nd-114-2018-nd-cp"},
        {"so": "200/2025/NĐ-CP", "ten": "Nghị định 200/2025/NĐ-CP quy định chi tiết Luật Phòng thủ dân sự (sửa đổi NĐ 114)", "key": "200-2025-nd-cp"},
        {"so": "40/2026/NĐ-CP", "ten": "Nghị định 40/2026/NĐ-CP quy định chi tiết Luật Thủy lợi (sửa đổi NĐ 114)", "key": "40-2026-nd-cp"},
        {"so": "402/2026/NĐ-CP", "ten": "Nghị định 402/2026/NĐ-CP sửa đổi, bổ sung NĐ 114/2018/NĐ-CP", "key": "402-2026-nd-cp"},
        {"so": "76/2015/QH13", "ten": "Luật Tổ chức Chính phủ ngày 19/06/2015"},
        {"so": "08/2017/QH14", "ten": "Luật Thủy lợi ngày 19/06/2017", "key": "luat-08-2017-qh14"},
        {"so": "90/2015/QH13", "ten": "Luật Khí tượng thủy văn ngày 23/11/2015"},
        {"so": "50/2014/QH13", "ten": "Luật Xây dựng ngày 18/06/2014"},
        {"so": "33/2013/QH13", "ten": "Luật Phòng, chống thiên tai ngày 19/06/2013"},
        {"so": "17/2012/QH13", "ten": "Luật Tài nguyên nước ngày 21/06/2012"},
    ],
    "nd-114-2018-nd-cp": [
        {"so": "76/2015/QH13", "ten": "Luật Tổ chức Chính phủ ngày 19/06/2015"},
        {"so": "08/2017/QH14", "ten": "Luật Thủy lợi số 08/2017/QH14 ngày 19/06/2017", "key": "luat-08-2017-qh14"},
        {"so": "90/2015/QH13", "ten": "Luật Khí tượng thủy văn ngày 23/11/2015"},
        {"so": "50/2014/QH13", "ten": "Luật Xây dựng ngày 18/06/2014"},
        {"so": "33/2013/QH13", "ten": "Luật Phòng, chống thiên tai ngày 19/06/2013"},
        {"so": "17/2012/QH13", "ten": "Luật Tài nguyên nước ngày 21/06/2012"},
    ],
    "402-2026-nd-cp": [
        {"so": "63/2025/QH15", "ten": "Luật Tổ chức Chính phủ số 63/2025/QH15"},
        {"so": "08/2017/QH14", "ten": "Luật Thủy lợi số 08/2017/QH14 (đã sửa đổi, bổ sung)", "key": "luat-08-2017-qh14"},
        {"so": "114/2018/NĐ-CP", "ten": "Nghị định 114/2018/NĐ-CP về quản lý an toàn đập, hồ chứa nước", "key": "nd-114-2018-nd-cp"},
        {"so": "28/2023/QH15", "ten": "Luật Tài nguyên nước số 28/2023/QH15"},
    ],
    "40-2026-nd-cp": [
        {"so": "63/2025/QH15", "ten": "Luật Tổ chức Chính phủ số 63/2025/QH15"},
        {"so": "08/2017/QH14", "ten": "Luật Thủy lợi số 08/2017/QH14", "key": "luat-08-2017-qh14"},
        {"so": "146/2025/QH15", "ten": "Luật số 146/2025/QH15 sửa đổi, bổ sung các Luật nông nghiệp và môi trường"},
        {"so": "67/2018/NĐ-CP", "ten": "Nghị định 67/2018/NĐ-CP quy định chi tiết Luật Thủy lợi", "key": "nd-67-2018-nd-cp"},
        {"so": "40/2023/NĐ-CP", "ten": "Nghị định 40/2023/NĐ-CP sửa đổi, bổ sung NĐ 67/2018/NĐ-CP", "key": "nd-40-2023-nd-cp"},
    ],
    "nd-67-2018-nd-cp": [
        {"so": "76/2015/QH13", "ten": "Luật Tổ chức Chính phủ ngày 19/06/2015"},
        {"so": "08/2017/QH14", "ten": "Luật Thủy lợi số 08/2017/QH14 ngày 19/06/2017", "key": "luat-08-2017-qh14"},
    ],
    "nd-40-2023-nd-cp": [
        {"so": "76/2015/QH13", "ten": "Luật Tổ chức Chính phủ năm 2015 (sửa đổi năm 2019)"},
        {"so": "08/2017/QH14", "ten": "Luật Thủy lợi số 08/2017/QH14 ngày 19/06/2017", "key": "luat-08-2017-qh14"},
        {"so": "67/2018/NĐ-CP", "ten": "Nghị định 67/2018/NĐ-CP quy định chi tiết một số điều của Luật Thủy lợi", "key": "nd-67-2018-nd-cp"},
    ],
    "nd-96-2018-nd-cp": [
        {"so": "76/2015/QH13", "ten": "Luật Tổ chức Chính phủ ngày 19/06/2015"},
        {"so": "08/2017/QH14", "ten": "Luật Thủy lợi số 08/2017/QH14 ngày 19/06/2017", "key": "luat-08-2017-qh14"},
        {"so": "11/2012/QH13", "ten": "Luật Giá ngày 20/06/2012"},
        {"so": "83/2015/QH13", "ten": "Luật Ngân sách nhà nước ngày 25/06/2015"},
    ],
    "nd-77-2018-nd-cp": [
        {"so": "76/2015/QH13", "ten": "Luật Tổ chức Chính phủ ngày 19/06/2015"},
        {"so": "08/2017/QH14", "ten": "Luật Thủy lợi số 08/2017/QH14 ngày 19/06/2017", "key": "luat-08-2017-qh14"},
        {"so": "83/2015/QH13", "ten": "Luật Ngân sách nhà nước ngày 25/06/2015"},
    ],
    "nd-03-2022-nd-cp": [
        {"so": "76/2015/QH13", "ten": "Luật Tổ chức Chính phủ năm 2015 (sửa đổi năm 2019)"},
        {"so": "15/2012/QH13", "ten": "Luật Xử lý vi phạm hành chính năm 2012 (sửa đổi năm 2020)"},
        {"so": "08/2017/QH14", "ten": "Luật Thủy lợi số 08/2017/QH14", "key": "luat-08-2017-qh14"},
        {"so": "33/2013/QH13", "ten": "Luật Phòng, chống thiên tai (sửa đổi năm 2020)"},
        {"so": "79/2006/QH11", "ten": "Luật Đê điều (sửa đổi năm 2020)"},
    ],
    "vb-218249": [
        {"so": "63/2025/QH15", "ten": "Luật Tổ chức Chính phủ số 63/2025/QH15"},
        {"so": "15/2012/QH13", "ten": "Luật Xử lý vi phạm hành chính (sửa đổi, bổ sung năm 2020, 2025)"},
        {"so": "08/2017/QH14", "ten": "Luật Thủy lợi số 08/2017/QH14", "key": "luat-08-2017-qh14"},
        {"so": "03/2022/NĐ-CP", "ten": "Nghị định 03/2022/NĐ-CP quy định xử phạt VPHC trong lĩnh vực PCTT, thủy lợi, đê điều", "key": "nd-03-2022-nd-cp"},
    ],
    "tt-05-2018-tt-bnnptnt": [
        {"so": "08/2017/QH14", "ten": "Luật Thủy lợi số 08/2017/QH14", "key": "luat-08-2017-qh14"},
        {"so": "67/2018/NĐ-CP", "ten": "Nghị định 67/2018/NĐ-CP quy định chi tiết Luật Thủy lợi", "key": "nd-67-2018-nd-cp"},
        {"so": "15/2017/NĐ-CP", "ten": "Nghị định 15/2017/NĐ-CP quy định chức năng, nhiệm vụ Bộ NN&PTNT"},
    ],
    "tt-03-2022-tt-bnnptnt": [
        {"so": "08/2017/QH14", "ten": "Luật Thủy lợi số 08/2017/QH14", "key": "luat-08-2017-qh14"},
        {"so": "67/2018/NĐ-CP", "ten": "Nghị định 67/2018/NĐ-CP quy định chi tiết Luật Thủy lợi", "key": "nd-67-2018-nd-cp"},
        {"so": "05/2018/TT-BNNPTNT", "ten": "Thông tư 05/2018/TT-BNNPTNT quy định chi tiết Luật Thủy lợi", "key": "tt-05-2018-tt-bnnptnt"},
    ],
    "nd-102-2024": [
        {"so": "76/2015/QH13", "ten": "Luật Tổ chức Chính phủ năm 2015 (sửa đổi năm 2019)"},
        {"so": "31/2024/QH15", "ten": "Luật Đất đai số 31/2024/QH15 ngày 18/01/2024", "key": "luat-31-2024-qh15"},
        {"so": "43/2024/QH15", "ten": "Luật số 43/2024/QH15 sửa đổi, bổ sung một số điều của Luật Đất đai 31/2024/QH15"},
    ],
    "nd-88-2024": [
        {"so": "76/2015/QH13", "ten": "Luật Tổ chức Chính phủ năm 2015 (sửa đổi năm 2019)"},
        {"so": "31/2024/QH15", "ten": "Luật Đất đai số 31/2024/QH15 ngày 18/01/2024", "key": "luat-31-2024-qh15"},
        {"so": "43/2024/QH15", "ten": "Luật số 43/2024/QH15 sửa đổi, bổ sung một số điều của Luật Đất đai 31/2024/QH15"},
    ],
    "nd-71-2024": [
        {"so": "76/2015/QH13", "ten": "Luật Tổ chức Chính phủ năm 2015 (sửa đổi năm 2019)"},
        {"so": "31/2024/QH15", "ten": "Luật Đất đai số 31/2024/QH15 ngày 18/01/2024", "key": "luat-31-2024-qh15"},
        {"so": "16/2023/QH15", "ten": "Luật Giá số 16/2023/QH15"},
    ],
    "nd-101-2024": [
        {"so": "76/2015/QH13", "ten": "Luật Tổ chức Chính phủ năm 2015 (sửa đổi năm 2019)"},
        {"so": "31/2024/QH15", "ten": "Luật Đất đai số 31/2024/QH15 ngày 18/01/2024", "key": "luat-31-2024-qh15"},
        {"so": "43/2024/QH15", "ten": "Luật số 43/2024/QH15 sửa đổi hiệu lực thi hành Luật Đất đai"},
    ],
    "nd-103-2024": [
        {"so": "76/2015/QH13", "ten": "Luật Tổ chức Chính phủ năm 2015 (sửa đổi năm 2019)"},
        {"so": "31/2024/QH15", "ten": "Luật Đất đai số 31/2024/QH15 ngày 18/01/2024", "key": "luat-31-2024-qh15"},
        {"so": "38/2019/QH14", "ten": "Luật Quản lý thuế số 38/2019/QH14"},
        {"so": "83/2015/QH13", "ten": "Luật Ngân sách nhà nước số 83/2015/QH13"},
    ],
    "nd-123-2024": [
        {"so": "76/2015/QH13", "ten": "Luật Tổ chức Chính phủ năm 2015 (sửa đổi năm 2019)"},
        {"so": "15/2012/QH13", "ten": "Luật Xử lý vi phạm hành chính năm 2012 (sửa đổi năm 2020)"},
        {"so": "31/2024/QH15", "ten": "Luật Đất đai số 31/2024/QH15 ngày 18/01/2024", "key": "luat-31-2024-qh15"},
    ],
    "nd-281-2026": [
        {"so": "63/2025/QH15", "ten": "Luật Tổ chức Chính phủ số 63/2025/QH15"},
        {"so": "15/2012/QH13", "ten": "Luật Xử lý vi phạm hành chính (sửa đổi, bổ sung năm 2020, 2025)"},
        {"so": "31/2024/QH15", "ten": "Luật Đất đai số 31/2024/QH15", "key": "luat-31-2024-qh15"},
        {"so": "123/2024/NĐ-CP", "ten": "Nghị định 123/2024/NĐ-CP xử phạt VPHC trong lĩnh vực đất đai", "key": "nd-123-2024"},
    ],
    "luat-08-2017-qh14": [
        {"so": "Hiến pháp 2013", "ten": "Hiến pháp nước Cộng hòa xã hội chủ nghĩa Việt Nam năm 2013"},
    ],
    "luat-31-2024-qh15": [
        {"so": "Hiến pháp 2013", "ten": "Hiến pháp nước Cộng hòa xã hội chủ nghĩa Việt Nam năm 2013"},
    ],
    "luat-47-2026-qh16": [
        {"so": "Hiến pháp 2013", "ten": "Hiến pháp nước Cộng hòa xã hội chủ nghĩa Việt Nam (sửa đổi năm 2025)"},
        {"so": "31/2024/QH15", "ten": "Kế thừa & thay thế Luật Đất đai số 31/2024/QH15", "key": "luat-31-2024-qh15"},
    ],
    "vbhn-44-2026-vpqh": [
        {"so": "31/2024/QH15", "ten": "Luật Đất đai số 31/2024/QH15 (văn bản gốc hợp nhất)", "key": "luat-31-2024-qh15"},
        {"so": "43/2024/QH15", "ten": "Luật số 43/2024/QH15 sửa đổi hiệu lực thi hành Luật Đất đai"},
        {"so": "146/2025/QH15", "ten": "Luật số 146/2025/QH15 sửa đổi, bổ sung các Luật nông nghiệp và môi trường"},
    ],
}

CODE_RE = re.compile(
    r"\b(\d+(?:\.\d+)?/\d{4}/(?:QH\d+|NĐ-CP|TT-[A-ZĐ]+|QĐ-[A-ZĐ]+|NQ-[A-ZĐ]+|CT-TTg|CĐ-TTg|VBHN-[A-ZĐ\-]+)|\d+/VBHN-[A-ZĐ\-]+|\d+/QĐ-[A-ZĐ]+)\b",
    re.I,
)


def clean_ws(s: str) -> str:
    return re.sub(r"\s+", " ", str(s or "")).strip()


def build_lookup(docs: list[dict[str, Any]]) -> tuple[dict[str, str], dict[str, str]]:
    exact: dict[str, str] = {}
    short: dict[str, str] = {}
    for d in docs:
        so = str(d.get("so") or "").strip()
        if not so:
            continue
        core = so.split()[0].lower()
        exact[core] = d["key"]
        m = re.match(r"^(\d+(?:\.\d+)?/\d{4})\b", core)
        if m and m.group(1) not in short:
            short[m.group(1)] = d["key"]
    return exact, short


def resolve_key(so: str, exact: dict[str, str], short: dict[str, str], self_key: str) -> str:
    if not so:
        return ""
    c = so.split()[0].lower()
    k = exact.get(c) or short.get("/".join(c.split("/")[:2])) or ""
    return "" if k == self_key else k


def parse_can_cu_text(txt: str, self_key: str, exact: dict[str, str], short: dict[str, str]) -> list[dict[str, str]]:
    # Chỉ lấy phần mở đầu trước "Điều 1" / "Chương I" / "Theo đề nghị"
    head = re.split(r"\b(?:Theo đề nghị|Chương\s+I\b|Điều\s+1\.)", txt, maxsplit=1, flags=re.I)[0]
    clauses = re.findall(r"Căn cứ\s+([^;]{8,520});", head, flags=re.I | re.S)
    if not clauses:
        # Một số văn bản không dùng dấu chấm phẩy mà xuống dòng
        clauses = re.findall(r"Căn cứ\s+([^\n]{10,260})", head, flags=re.I)

    items: list[dict[str, str]] = []
    seen: set[str] = set()

    for raw_clause in clauses[:16]:
        cl = clean_ws(raw_clause).rstrip(".;,")
        if not cl or len(cl) < 8:
            continue
        codes = CODE_RE.findall(cl)
        if codes:
            # Nếu 1 câu Căn cứ liệt kê nhiều số hiệu (VD: Luật 08/2017 sửa đổi theo Luật 35/2018, 59/2020...)
            first_code = codes[0]
            # Lấy tên chính trước phần "đã được sửa đổi"
            main_ten = re.split(r"\bđã được sửa đổi|\bđược sửa đổi", cl, maxsplit=1, flags=re.I)[0].strip(" ,;")
            if not main_ten:
                main_ten = cl[:160]
            sig = first_code.lower()
            if sig not in seen:
                seen.add(sig)
                k = resolve_key(first_code, exact, short, self_key)
                entry = {"so": first_code, "ten": main_ten[:180]}
                if k:
                    entry["key"] = k
                items.append(entry)
            # Các luật/NĐ sửa đổi liệt kê tiếp trong cùng câu Căn cứ
            for extra_code in codes[1:10]:
                esig = extra_code.lower()
                if esig not in seen:
                    seen.add(esig)
                    ek = resolve_key(extra_code, exact, short, self_key)
                    e_entry = {"so": extra_code, "ten": f"Văn bản sửa đổi, bổ sung liên quan ({extra_code})"}
                    if ek:
                        e_entry["key"] = ek
                    items.append(e_entry)
        else:
            # Văn bản chỉ ghi tên + ngày ban hành (VD: "Luật Thủy lợi ngày 19 tháng 6 năm 2017")
            norm_ten = cl[:180]
            sig = norm_ten.lower()[:60]
            if sig not in seen:
                seen.add(sig)
                low = norm_ten.lower()
                guess_so = ""
                guess_key = ""
                if "luật thủy lợi" in low:
                    guess_so, guess_key = "08/2017/QH14", "luat-08-2017-qh14"
                elif "luật đất đai" in low and "2024" in low:
                    guess_so, guess_key = "31/2024/QH15", "luat-31-2024-qh15"
                elif "luật đất đai" in low and "2026" in low:
                    guess_so, guess_key = "47/2026/QH16", "luat-47-2026-qh16"
                elif "luật tổ chức chính phủ" in low and "2025" in low:
                    guess_so = "63/2025/QH15"
                elif "luật tổ chức chính phủ" in low and "2015" in low:
                    guess_so = "76/2015/QH13"
                elif "luật giá" in low and "2023" in low:
                    guess_so = "16/2023/QH15"
                elif "luật tài nguyên nước" in low and "2023" in low:
                    guess_so = "28/2023/QH15"
                elif "luật xây dựng" in low and "2014" in low:
                    guess_so = "50/2014/QH13"
                elif "luật khí tượng thủy văn" in low:
                    guess_so = "90/2015/QH13"
                elif "luật phòng, chống thiên tai" in low:
                    guess_so = "33/2013/QH13"
                elif "hiến pháp" in low:
                    guess_so = "Hiến pháp 2013"
                entry = {"so": guess_so, "ten": norm_ten}
                if guess_key and guess_key != self_key:
                    entry["key"] = guess_key
                items.append(entry)
    return items


def fetch_pdf_basis(doc: dict[str, Any], exact: dict[str, str], short: dict[str, str]) -> tuple[str, list[dict[str, str]]]:
    key = doc["key"]
    files = doc.get("files") or []
    if not files:
        return key, []
    f0 = files[0]
    url = f0 if isinstance(f0, str) else str(f0.get("url") or "")
    if not url.lower().endswith(".pdf"):
        return key, []
    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=10, context=SSL_CTX) as resp:
            raw_bytes = resp.read(3_500_000)
        pdf = fitz.open(stream=raw_bytes, filetype="pdf")
        txt = "\n".join(pdf[i].get_text() for i in range(min(3, len(pdf))))
        if len(txt.strip()) < 220:
            return key, []
        return key, parse_can_cu_text(txt, key, exact, short)
    except Exception:
        return key, []


def main() -> None:
    raw = BUNDLE_JS.read_text(encoding="utf-8")
    m = re.search(r"window\.HANDBOOK_MASTER\s*=\s*(\{.*\})\s*;?\s*$", raw, re.S)
    assert m, "Không parse được HANDBOOK_MASTER"
    data = json.loads(m.group(1))
    docs: list[dict[str, Any]] = data["docs"]
    exact, short = build_lookup(docs)

    # 1. Áp dụng danh mục curated trước
    curated_hits = 0
    to_fetch: list[dict[str, Any]] = []
    for d in docs:
        k = d["key"]
        if k in CURATED_BASIS:
            enriched = []
            for item in CURATED_BASIS[k]:
                row = dict(item)
                if not row.get("key") and row.get("so"):
                    rk = resolve_key(row["so"], exact, short, k)
                    if rk:
                        row["key"] = rk
                enriched.append(row)
            d["van_ban_can_cu"] = enriched
            curated_hits += 1
        else:
            to_fetch.append(d)

    # 2. Quét song song PDF gốc Cổng CP cho các văn bản còn lại
    pdf_hits = 0
    with ThreadPoolExecutor(max_workers=10) as ex:
        futs = [ex.submit(fetch_pdf_basis, d, exact, short) for d in to_fetch]
        by_key = {d["key"]: d for d in docs}
        for fut in as_completed(futs):
            k, basis = fut.result()
            if basis:
                by_key[k]["van_ban_can_cu"] = basis
                pdf_hits += 1

    # 3. Ghi lại data/handbook_bundle.js
    prefix = raw[: m.start(1)]
    BUNDLE_JS.write_text(prefix + json.dumps(data, ensure_ascii=False, indent=2) + ";\n", encoding="utf-8")
    total_with_basis = sum(1 for d in docs if d.get("van_ban_can_cu"))
    print(f"Done: curated={curated_hits}, pdf_extracted={pdf_hits}, total_with_basis={total_with_basis}/{len(docs)}")


if __name__ == "__main__":
    main()

