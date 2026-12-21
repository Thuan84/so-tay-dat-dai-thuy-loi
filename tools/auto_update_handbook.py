#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Sổ tay Pháp luật Đất đai & Thủy lợi — Crawler & Bundle Builder
- Quét trực tiếp Cổng Thông tin điện tử Chính phủ (vanban.chinhphu.vn)
- Phân loại tự động theo 02 trụ cột (Đất đai, Thủy lợi) và 12 nhóm chuyên ngành
- Sinh/cập nhật 03 gói dữ liệu tĩnh:
    data/handbook_bundle.js
    data/articles_bundle.js
    data/forms_bundle.js

Cách dùng:
    python -X utf8 tools/auto_update_handbook.py --init            # Khởi tạo dữ liệu chuẩn + cào đợt đầu
    python -X utf8 tools/auto_update_handbook.py --check           # Quét kiểm tra văn bản mới (không ghi đè)
    python -X utf8 tools/auto_update_handbook.py --sync            # Quét & đồng bộ trực tiếp vào bundle
    python -X utf8 tools/auto_update_handbook.py --sync --limit 20
"""

from __future__ import annotations

import argparse
import datetime as dt
import html as html_lib
import json
import re
import ssl
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
TOOLS_DIR = ROOT_DIR / "tools"
HANDBOOK_JS = DATA_DIR / "handbook_bundle.js"
ARTICLES_JS = DATA_DIR / "articles_bundle.js"
FORMS_JS = DATA_DIR / "forms_bundle.js"
SEED_DATDAI_JSON = TOOLS_DIR / "seed_datdai.json"

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"
SSL_CTX = ssl.create_default_context()

# =============================================================================
# CẤU HÌNH THƯƠNG HIỆU
# =============================================================================
BRAND_CONFIG = {
    "name": "Ngọc Thuận",
    "short": "NT",
    "phone": "0839.910.108",
    "tel": "+84839910108",
    "zalo": "https://zalo.me/0839910108",
    "email": "",
    "address": "",
}

PILLARS = [
    {
        "id": "dat-dai",
        "name": "Pháp luật Đất đai",
        "short": "Đất đai",
        "footer_label": "PHÁP LUẬT ĐẤT ĐAI",
        "color": "#8b5014",
        "icon": "🗺️",
        "desc": "Chế độ sở hữu & QLNN, Quy hoạch – Kế hoạch SDĐ, Giao/Thuê/Chuyển mục đích, Thu hồi – Bồi thường – TĐC, Đăng ký & Cấp GCN (Sổ đỏ/Sổ hồng), Tài chính đất đai & Bảng giá đất.",
    },
    {
        "id": "thuy-loi",
        "name": "Pháp luật Thủy lợi",
        "short": "Thủy lợi",
        "footer_label": "PHÁP LUẬT THỦY LỢI",
        "color": "#0e637a",
        "icon": "💧",
        "desc": "Điều tra cơ bản – Quy hoạch thủy lợi, Đầu tư xây dựng & Phân loại công trình, Quản lý – Khai thác – Hành lang bảo vệ, Dịch vụ & Giá thủy lợi, Tưới tiêu – PCTT, Thủy lợi nội đồng.",
    },
]

GROUPS = [
    # --- 6 NHÓM ĐẤT ĐAI ---
    {"id": "dd-sohuu", "pillar": "dat-dai", "name": "Chế độ sở hữu và quản lý nhà nước về đất đai"},
    {"id": "dd-quyhoach", "pillar": "dat-dai", "name": "Quy hoạch và Kế hoạch sử dụng đất"},
    {"id": "dd-giaodat", "pillar": "dat-dai", "name": "Giao đất, cho thuê đất và chuyển mục đích sử dụng đất"},
    {"id": "dd-thuhoi", "pillar": "dat-dai", "name": "Thu hồi đất, bồi thường, hỗ trợ và tái định cư"},
    {"id": "dd-dangky", "pillar": "dat-dai", "name": "Đăng ký đất đai và cấp Giấy chứng nhận (Sổ đỏ/Sổ hồng)"},
    {"id": "dd-taichinh", "pillar": "dat-dai", "name": "Tài chính về đất đai và Bảng giá đất"},
    # --- 6 NHÓM THỦY LỢI ---
    {"id": "tl-dieutra", "pillar": "thuy-loi", "name": "Điều tra cơ bản, chiến lược và quy hoạch thủy lợi"},
    {"id": "tl-dautu", "pillar": "thuy-loi", "name": "Đầu tư xây dựng và phân loại công trình thủy lợi"},
    {"id": "tl-quanly", "pillar": "thuy-loi", "name": "Quản lý, khai thác và bảo vệ công trình thủy lợi"},
    {"id": "tl-dichvu", "pillar": "thuy-loi", "name": "Dịch vụ thủy lợi và chính sách giá"},
    {"id": "tl-tuoitieu", "pillar": "thuy-loi", "name": "Tưới tiêu và phòng, chống thiên tai"},
    {"id": "tl-noidong", "pillar": "thuy-loi", "name": "Thủy lợi nội đồng"},
]

SEARCH_KEYWORDS = [
    ("an toàn đập, hồ chứa", "thuy-loi"),
    ("vận hành liên hồ chứa", "thuy-loi"),
    ("hồ chứa nước", "thuy-loi"),
    ("công trình thủy lợi", "thuy-loi"),
    ("dịch vụ thủy lợi", "thuy-loi"),
    ("đê điều", "thuy-loi"),
    ("tài nguyên nước", "thuy-loi"),
    ("thủy lợi", "thuy-loi"),
    ("đất đai", "dat-dai"),
    ("bảng giá đất", "dat-dai"),
    ("thu hồi đất", "dat-dai"),
    ("giấy chứng nhận quyền sử dụng đất", "dat-dai"),
]


def unaccent(text: str) -> str:
    s = unicodedata.normalize("NFD", str(text or ""))
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    s = s.replace("đ", "d").replace("Đ", "D")
    return s.lower()


def slugify_key(so_ky_hieu: str, docid: int | str = "") -> str:
    s = unaccent(so_ky_hieu)
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    if not s:
        s = f"vb-{docid}"
    return s[:64]


def dmy_to_iso(dmy: str) -> str:
    if not dmy:
        return ""
    dmy = dmy.strip()
    if re.match(r"^\d{4}-\d{2}-\d{2}$", dmy):
        return dmy
    m = re.match(r"^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$", dmy)
    if m:
        return f"{m.group(3)}-{int(m.group(2)):02d}-{int(m.group(1)):02d}"
    return ""


def http_get(url: str, data: bytes | None = None, timeout: int = 20, retries: int = 2) -> str:
    last_err: Exception | None = None
    for attempt in range(1, retries + 1):
        try:
            req = urllib.request.Request(url, data=data, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=timeout, context=SSL_CTX) as resp:
                return resp.read().decode("utf-8", "ignore")
        except Exception as exc:
            last_err = exc
            if attempt < retries:
                time.sleep(1.5 * attempt)
    assert last_err is not None
    raise last_err


def classify_doc(text: str, hint_pillar: str = "") -> tuple[str, str]:
    """Phân loại văn bản vào đúng 1 trong 2 trụ cột và 12 nhóm chuyên ngành."""
    t = unaccent(text)

    tl_score = sum(
        1
        for kw in [
            "thuy loi", "dap", "ho chua", "kenh muong", "tuoi tieu",
            "de dieu", "phong chong thien tai", "thuy loi noi dong",
            "tai nguyen nuoc", "cong trinh thuy loi", "dich vu thuy loi",
            "hanh lang bao ve", "xa lu", "han han", "xam nhap man",
        ]
        if kw in t
    )
    dd_score = sum(
        1
        for kw in [
            "dat dai", "su dung dat", "bang gia dat", "thu hoi dat",
            "boi thuong", "tai dinh cu", "giay chung nhan", "dia chinh",
            "giao dat", "cho thue dat", "chuyen muc dich", "tien su dung dat",
            "tien thue dat", "so huu dat", "quy hoach su dung dat",
        ]
        if kw in t
    )

    if tl_score == 0 and dd_score == 0:
        pillar = hint_pillar or "dat-dai"
    elif tl_score > dd_score:
        pillar = "thuy-loi"
    elif dd_score > tl_score:
        pillar = "dat-dai"
    else:
        pillar = hint_pillar or "dat-dai"

    if pillar == "thuy-loi":
        if any(k in t for k in ["noi dong", "thuy loi nho", "tuoi tien tien", "tiet kiem nuoc", "to chuc thuy loi co so"]):
            return "thuy-loi", "tl-noidong"
        if any(k in t for k in ["gia san pham", "dich vu thuy loi", "cong ich thuy loi", "ho tro tien su dung", "thuy loi phi"]):
            return "thuy-loi", "tl-dichvu"
        if any(k in t for k in ["an toan dap", "ho chua", "lien ho chua", "van hanh ho", "tuoi tieu", "thien tai", "han han", "xam nhap man", "de dieu", "phong chong lut", "xa lu", "phong thu dan su"]):
            return "thuy-loi", "tl-tuoitieu"
        if any(k in t for k in ["dieu tra co ban", "chien luoc", "quy hoach thuy loi", "quy hoach luu vuc"]):
            return "thuy-loi", "tl-dieutra"
        if any(k in t for k in ["dau tu xay dung", "phan loai cong trinh", "phan cap cong trinh", "tieu chuan thiet ke"]):
            return "thuy-loi", "tl-dautu"
        return "thuy-loi", "tl-quanly"
    else:
        if any(k in t for k in ["bang gia dat", "dinh gia dat", "tien su dung dat", "tien thue dat", "tai chinh", "dau gia quyen su dung"]):
            return "dat-dai", "dd-taichinh"
        if any(k in t for k in ["thu hoi dat", "boi thuong", "ho tro", "tai dinh cu", "giai phong mat bang"]):
            return "dat-dai", "dd-thuhoi"
        if any(k in t for k in ["dang ky dat dai", "giay chung nhan", "ho so dia chinh", "bien dong dat", "so do", "so hong"]):
            return "dat-dai", "dd-dangky"
        if any(k in t for k in ["giao dat", "cho thue dat", "chuyen muc dich"]):
            return "dat-dai", "dd-giaodat"
        if any(k in t for k in ["quy hoach su dung dat", "ke hoach su dung dat"]):
            return "dat-dai", "dd-quyhoach"
        return "dat-dai", "dd-sohuu"


def normalize_doc_type(loai: str, so: str = "") -> str:
    l = unaccent(loai + " " + so)
    if "vbhn" in l or "hop nhat" in l:
        return "Văn bản hợp nhất"
    if "luat" in l or "bo luat" in l:
        return "Luật"
    if "nghi dinh" in l or "nd-cp" in l:
        return "Nghị định"
    if "thong tu" in l or "tt-" in l:
        return "Thông tư"
    if "nghi quyet" in l or "nq-" in l:
        return "Nghị quyết"
    return "Quyết định / Công điện"


# =============================================================================
# CRAWLER TRỰC TIẾP VANBAN.CHINHPHU.VN
# =============================================================================
_LISTING_TOKENS_CACHE: dict[str, str] | None = None


def _get_listing_tokens(force_refresh: bool = False) -> dict[str, str]:
    global _LISTING_TOKENS_CACHE
    if _LISTING_TOKENS_CACHE and not force_refresh:
        return _LISTING_TOKENS_CACHE
    listing_url = "https://vanban.chinhphu.vn/he-thong-van-ban"
    html = http_get(listing_url, timeout=30, retries=3)

    def hidden(name: str) -> str:
        m = re.search(rf'name="{re.escape(name)}"[^>]*value="([^"]*)"', html)
        return m.group(1) if m else ""

    _LISTING_TOKENS_CACHE = {
        "__VIEWSTATE": hidden("__VIEWSTATE"),
        "__VIEWSTATEGENERATOR": hidden("__VIEWSTATEGENERATOR"),
        "__EVENTVALIDATION": hidden("__EVENTVALIDATION"),
    }
    return _LISTING_TOKENS_CACHE


def search_chinhphu_docids(keyword: str, max_ids: int = 12) -> list[int]:
    """Gửi POST tìm kiếm theo từ khóa trên vanban.chinhphu.vn/he-thong-van-ban (có cache ViewState & retry)."""
    listing_url = "https://vanban.chinhphu.vn/he-thong-van-ban"
    tokens = _get_listing_tokens()
    form = {
        **tokens,
        "ctrl_191017_163$txtSearchKeyword": keyword,
        "ctrl_191017_163$btnSearch": "Tìm kiếm",
    }
    try:
        res = http_get(listing_url, data=urllib.parse.urlencode(form).encode("utf-8"), timeout=32, retries=3)
    except Exception:
        tokens = _get_listing_tokens(force_refresh=True)
        form.update(tokens)
        res = http_get(listing_url, data=urllib.parse.urlencode(form).encode("utf-8"), timeout=35, retries=2)
    ids = [int(x) for x in dict.fromkeys(re.findall(r"docid=(\d+)", res))]
    return ids[:max_ids]


def fetch_chinhphu_detail(docid: int) -> dict[str, Any] | None:
    """Bóc tách metadata + link PDF gốc từ trang chi tiết vanban.chinhphu.vn."""
    url = f"https://vanban.chinhphu.vn/?pageid=27160&docid={docid}"
    body = http_get(url)

    fields: dict[str, str] = {}
    rows = re.findall(r"<tr[^>]*>\s*<td[^>]*>(.*?)</td>\s*<td[^>]*>(.*?)</td>\s*</tr>", body, re.S)
    for k_raw, v_raw in rows:
        k = re.sub(r"\s+", " ", html_lib.unescape(re.sub(r"<[^>]+>", "", k_raw))).strip()
        v = re.sub(r"\s+", " ", html_lib.unescape(re.sub(r"<[^>]+>", " ", v_raw))).strip()
        if k and len(k) < 48:
            fields[unaccent(k)] = v

    so_ky_hieu = fields.get("so ky hieu", "") or fields.get("so ki hieu", "")
    if not so_ky_hieu:
        m_title = re.search(r"<title[^>]*>(.*?)</title>", body, re.I | re.S) or re.search(r"<h1[^>]*>(.*?)</h1>", body, re.I | re.S)
        if m_title:
            raw_t = re.sub(r"\s+", " ", html_lib.unescape(re.sub(r"<[^>]+>", "", m_title.group(1)))).strip()
            m_so = re.search(r"(?:số\s+)([^\s:]+)", raw_t, re.I) or re.search(r"(\d+/\d{4}/[A-ZĐ0-9\-]+|\d+/VBHN-[A-ZĐ0-9\-]+|\d+/QĐ-[A-ZĐ0-9\-]+)", raw_t)
            if m_so:
                so_ky_hieu = m_so.group(1).strip(" .,:;")

    trich_yeu = fields.get("trich yeu", "")
    if not so_ky_hieu and not trich_yeu:
        return None

    ngay_bh = dmy_to_iso(fields.get("ngay ban hanh", ""))
    ngay_hl = dmy_to_iso(fields.get("ngay co hieu luc", "")) or ngay_bh
    loai_raw = fields.get("loai van ban", "")
    co_quan = fields.get("co quan ban hanh", "")
    nguoi_ky = fields.get("nguoi ky", "")

    pdfs = list(dict.fromkeys(re.findall(r"https?://datafiles\.chinhphu\.vn/cpp/files/vbpq/[^\"'\s<>]+", body)))

    return {
        "docid": docid,
        "page": url,
        "so_ky_hieu": so_ky_hieu,
        "ngay_ban_hanh": ngay_bh,
        "ngay_hieu_luc": ngay_hl,
        "loai": normalize_doc_type(loai_raw, so_ky_hieu),
        "co_quan": co_quan,
        "nguoi_ky": nguoi_ky,
        "trich_yeu": trich_yeu,
        "files": pdfs,
    }


def make_doc_record(raw: dict[str, Any], hint_pillar: str = "") -> dict[str, Any]:
    so = raw.get("so_ky_hieu", "").strip()
    trich = raw.get("trich_yeu", "").strip()
    pillar, group = classify_doc(f"{so} {trich} {raw.get('co_quan','')}", hint_pillar)
    loai = raw.get("loai") or normalize_doc_type("", so)
    docid = raw.get("docid")
    ngay_bh = raw.get("ngay_ban_hanh", "")
    ngay_hl = raw.get("ngay_hieu_luc", "") or ngay_bh
    is_vbhn = loai == "Văn bản hợp nhất" or "vbhn" in unaccent(so)
    is_new_2026 = ngay_bh.startswith("2026") or ngay_hl.startswith("2026") or ngay_hl.startswith("2027")

    short_name = trich[:92] + ("…" if len(trich) > 92 else "") if trich else so
    return {
        "key": slugify_key(so, docid or ""),
        "pillar": pillar,
        "group": group,
        "loai": loai,
        "ten_ngan": short_name,
        "tom_tat": trich,
        "ghi_chu": "",
        "chuyen_tiep": "",
        "tu_khoa": unaccent(f"{so} {trich} {raw.get('co_quan','')}"),
        "is_consolidated": is_vbhn,
        "is_new_2026": is_new_2026,
        "is_new_added_to_site": True,
        "quan_he": [],
        "files": raw.get("files", []),
        "docid": docid,
        "so": so,
        "trich_yeu": trich,
        "co_quan": raw.get("co_quan", ""),
        "nguoi_ky": raw.get("nguoi_ky", ""),
        "ngay_ban_hanh": ngay_bh,
        "ngay_hieu_luc": ngay_hl,
        "het_hieu_luc": "",
        "nguon": raw.get("page") or (f"https://vanban.chinhphu.vn/?pageid=27160&docid={docid}" if docid else "vanban.chinhphu.vn"),
        "xac_minh": "chinh_thuc_cp" if docid else "da_nguon",
        "nguon_xac_minh": f"Cổng CP (vanban.chinhphu.vn · docid={docid})" if docid else "Tổng hợp đối chiếu Cổng CP / VBPL",
        "bi_sua_doi_boi": [],
        "bi_thay_the_boi": [],
        "bi_bai_bo_mot_phan": [],
        "duoc_hop_nhat_tai": "",
        "so_dieu": 0,
        "co_toan_van": False,
        "search_q": so,
    }


# =============================================================================
# DỮ LIỆU NỀN CỐT LÕI THỦY LỢI (CHUẨN HÓA THEO 6 NHÓM CHUYÊN NGÀNH)
# =============================================================================
CORE_THUYLOI_DOCS: list[dict[str, Any]] = [
    {
        "key": "luat-08-2017-qh14",
        "pillar": "thuy-loi",
        "group": "tl-quanly",
        "loai": "Luật",
        "so": "08/2017/QH14",
        "ten_ngan": "Luật Thủy lợi 2017",
        "trich_yeu": "Luật Thủy lợi quy định về điều tra cơ bản, chiến lược, quy hoạch, đầu tư xây dựng, quản lý, khai thác và bảo vệ công trình thủy lợi; dịch vụ thủy lợi; quyền và trách nhiệm của tổ chức, cá nhân.",
        "tom_tat": "Văn bản luật khung cao nhất của ngành Thủy lợi: quy định phân loại công trình thủy lợi (Điều 16), giá sản phẩm dịch vụ thủy lợi (Điều 32–36), phạm vi/hành lang bảo vệ công trình thủy lợi (Điều 40), cấp phép hoạt động trong phạm vi bảo vệ (Điều 44), thủy lợi nhỏ – thủy lợi nội đồng (Điều 49–51).",
        "co_quan": "Quốc hội",
        "nguoi_ky": "Nguyễn Thị Kim Ngân",
        "ngay_ban_hanh": "2017-06-19",
        "ngay_hieu_luc": "2018-07-01",
        "het_hieu_luc": "",
        "docid": 190309,
        "files": [
            {"label": "Toàn văn ký số Luật Thủy lợi 08/2017/QH14", "url": "https://datafiles.chinhphu.vn/cpp/files/vbpq/2017/07/08.signed.pdf"}
        ],
        "is_consolidated": False,
        "is_new_2026": False,
        "co_toan_van": True,
        "so_dieu": 6,
        "xac_minh": "chinh_thuc_pdf_goc",
        "nguon_xac_minh": "Cổng CP (vanban.chinhphu.vn · docid=190309 · PDF ký số)",
    },
    {
        "key": "luat-28-2023-qh15",
        "pillar": "thuy-loi",
        "group": "tl-dieutra",
        "loai": "Luật",
        "so": "28/2023/QH15",
        "ten_ngan": "Luật Tài nguyên nước 2023",
        "trich_yeu": "Luật Tài nguyên nước quy định về quản lý, bảo vệ, điều hòa, phân phối, phục hồi, phát triển, khai thác, sử dụng tài nguyên nước; phòng, chống và khắc phục tác hại do nước gây ra.",
        "tom_tat": "Nền tảng điều tra cơ bản tài nguyên nước, quy hoạch tổng hợp lưu vực sông liên tỉnh, dòng chảy tối thiểu, hành lang bảo vệ nguồn nước và điều hòa phân phối nước cho sản xuất nông nghiệp – thủy lợi.",
        "co_quan": "Quốc hội",
        "nguoi_ky": "Vương Đình Huệ",
        "ngay_ban_hanh": "2023-11-27",
        "ngay_hieu_luc": "2024-07-01",
        "het_hieu_luc": "",
        "docid": 209626,
        "files": [
            {"label": "Toàn văn Luật Tài nguyên nước 28/2023/QH15", "url": "https://datafiles.chinhphu.vn/cpp/files/vbpq/2024/01/luat28.pdf"}
        ],
        "is_consolidated": False,
        "is_new_2026": False,
        "xac_minh": "chinh_thuc_pdf_goc",
        "nguon_xac_minh": "Cổng CP (vanban.chinhphu.vn · docid=209626 · PDF gốc)",
    },
    {
        "key": "nd-67-2018-nd-cp",
        "pillar": "thuy-loi",
        "group": "tl-dautu",
        "loai": "Nghị định",
        "so": "67/2018/NĐ-CP",
        "ten_ngan": "NĐ 67/2018/NĐ-CP hướng dẫn Luật Thủy lợi",
        "trich_yeu": "Quy định chi tiết một số điều của Luật Thủy lợi (phân loại, phân cấp công trình thủy lợi; năng lực tổ chức khai thác; cấp phép hoạt động trong phạm vi bảo vệ công trình thủy lợi).",
        "tom_tat": "Quy định chi tiết tiêu chí phân loại công trình thủy lợi (đập, hồ chứa, trạm bơm, cống, kênh), điều kiện năng lực của tổ chức khai thác công trình thủy lợi và trình tự, hồ sơ cấp phép hoạt động trong phạm vi bảo vệ công trình thủy lợi (được sửa đổi, bổ sung bởi NĐ 40/2023/NĐ-CP).",
        "co_quan": "Chính phủ",
        "nguoi_ky": "Nguyễn Xuân Phúc",
        "ngay_ban_hanh": "2018-05-14",
        "ngay_hieu_luc": "2018-07-01",
        "het_hieu_luc": "",
        "docid": 193712,
        "files": [
            {"label": "Toàn văn ký số NĐ 67/2018/NĐ-CP", "url": "https://datafiles.chinhphu.vn/cpp/files/vbpq/2018/05/67.signed.pdf"}
        ],
        "bi_sua_doi_boi": [{"key": "nd-40-2023-nd-cp", "so": "40/2023/NĐ-CP"}],
        "xac_minh": "chinh_thuc_pdf_goc",
        "nguon_xac_minh": "Cổng CP (vanban.chinhphu.vn · docid=193712 · PDF ký số)",
    },
    {
        "key": "nd-40-2023-nd-cp",
        "pillar": "thuy-loi",
        "group": "tl-quanly",
        "loai": "Nghị định",
        "so": "40/2023/NĐ-CP",
        "ten_ngan": "NĐ 40/2023/NĐ-CP sửa đổi NĐ 67/2018 hướng dẫn Luật Thủy lợi",
        "trich_yeu": "Sửa đổi, bổ sung một số điều của Nghị định số 67/2018/NĐ-CP ngày 14/5/2018 của Chính phủ quy định chi tiết một số điều của Luật Thủy lợi.",
        "tom_tat": "Đơn giản hóa điều kiện năng lực quản lý khai thác công trình thủy lợi, cập nhật thủ tục cấp, gia hạn, điều chỉnh giấy phép hoạt động trong phạm vi bảo vệ công trình thủy lợi và phân cấp thẩm quyền.",
        "co_quan": "Chính phủ",
        "nguoi_ky": "Trần Lưu Quang",
        "ngay_ban_hanh": "2023-06-27",
        "ngay_hieu_luc": "2023-08-15",
        "het_hieu_luc": "",
        "docid": 208139,
        "files": [
            {"label": "Toàn văn ký số NĐ 40/2023/NĐ-CP", "url": "https://datafiles.chinhphu.vn/cpp/files/vbpq/2023/6/40-cp.signed.pdf"}
        ],
        "quan_he": [
            {"loai": "sua_doi", "doi_tuong": "nd-67-2018-nd-cp", "can_cu": "Sửa đổi, bổ sung một số điều NĐ 67/2018/NĐ-CP"}
        ],
        "xac_minh": "chinh_thuc_pdf_goc",
        "nguon_xac_minh": "Cổng CP (vanban.chinhphu.vn · docid=208139 · PDF ký số)",
    },
    {
        "key": "nd-114-2018-nd-cp",
        "pillar": "thuy-loi",
        "group": "tl-tuoitieu",
        "loai": "Nghị định",
        "so": "114/2018/NĐ-CP",
        "ten_ngan": "NĐ 114/2018/NĐ-CP về Quản lý an toàn đập, hồ chứa nước",
        "trich_yeu": "Nghị định về quản lý an toàn đập, hồ chứa nước.",
        "tom_tat": "Quy định phân loại đập, hồ chứa (quan trọng đặc biệt, lớn, vừa, nhỏ); kê khai đăng ký an toàn đập; quy trình vận hành hồ chứa; quan trắc, kiểm định an toàn đập định kỳ; phương án ứng phó thiên tai và tình huống khẩn cấp.",
        "co_quan": "Chính phủ",
        "nguoi_ky": "Nguyễn Xuân Phúc",
        "ngay_ban_hanh": "2018-09-04",
        "ngay_hieu_luc": "2018-09-04",
        "het_hieu_luc": "",
        "docid": 194684,
        "files": [
            {"label": "Toàn văn ký số NĐ 114/2018/NĐ-CP", "url": "https://datafiles.chinhphu.vn/cpp/files/vbpq/2018/09/114-2018-nd-cp.signed.pdf"}
        ],
        "xac_minh": "chinh_thuc_pdf_goc",
        "nguon_xac_minh": "Cổng CP (vanban.chinhphu.vn · docid=194684 · PDF ký số)",
    },
    {
        "key": "nd-115-2026-nd-cp",
        "pillar": "thuy-loi",
        "group": "tl-dichvu",
        "loai": "Nghị định",
        "so": "115/2026/NĐ-CP",
        "ten_ngan": "NĐ 115/2026/NĐ-CP về Giá sản phẩm, dịch vụ thủy lợi & Chính sách hỗ trợ (Thay NĐ 96/2018)",
        "trich_yeu": "Quy định giá sản phẩm, dịch vụ thủy lợi và chính sách hỗ trợ của Nhà nước trong quản lý, khai thác công trình thủy lợi.",
        "tom_tat": "Thay thế NĐ 96/2018/NĐ-CP kể từ ngày 02/04/2026. Quy định cách xác định giá sản phẩm, dịch vụ thủy lợi theo Luật Giá 16/2023/QH15; đối tượng, phạm vi, mức hỗ trợ 100% tiền sử dụng sản phẩm, dịch vụ công ích thủy lợi (Điều 15–16); hỗ trợ phòng, chống hạn hán, thiếu nước, xâm nhập mặn, ngập lụt, úng.",
        "chuyen_tiep": "Khoản 2 Điều 30: Kinh phí hỗ trợ sử dụng sản phẩm, dịch vụ công ích thủy lợi năm 2026 đã được cấp phát, thanh toán bằng lệnh chi tiền theo NĐ 96/2018/NĐ-CP trước ngày 02/04/2026 được tiếp tục thực hiện đến hết năm tài chính 2026.",
        "co_quan": "Chính phủ",
        "nguoi_ky": "Hồ Đức Phớc",
        "ngay_ban_hanh": "2026-04-02",
        "ngay_hieu_luc": "2026-04-02",
        "het_hieu_luc": "",
        "docid": 217692,
        "is_new_2026": True,
        "is_new_added_to_site": True,
        "files": [
            {"label": "Toàn văn ký số NĐ 115/2026/NĐ-CP", "url": "https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/4/115-ndcp.signed.pdf", "pages": 23}
        ],
        "quan_he": [
            {"loai": "thay_the", "doi_tuong": "nd-96-2018-nd-cp", "can_cu": "Khoản 2 Điều 31 NĐ 115/2026/NĐ-CP"}
        ],
        "co_toan_van": True,
        "so_dieu": 4,
        "xac_minh": "chinh_thuc_pdf_goc",
        "nguon_xac_minh": "Cổng CP (vanban.chinhphu.vn · docid=217692 · PDF ký số)",
    },
    {
        "key": "nd-96-2018-nd-cp",
        "pillar": "thuy-loi",
        "group": "tl-dichvu",
        "loai": "Nghị định",
        "so": "96/2018/NĐ-CP",
        "ten_ngan": "NĐ 96/2018/NĐ-CP về Giá sản phẩm, dịch vụ thủy lợi (Đã bị NĐ 115/2026 thay thế)",
        "trich_yeu": "Quy định chi tiết về giá sản phẩm, dịch vụ thủy lợi và hỗ trợ tiền sử dụng sản phẩm, dịch vụ công ích thủy lợi.",
        "tom_tat": "Quy định cũ về giá sản phẩm, dịch vụ thủy lợi và hỗ trợ thủy lợi phí; hết hiệu lực kể từ ngày 02/04/2026 khi NĐ 115/2026/NĐ-CP có hiệu lực.",
        "ghi_chu": "Hết hiệu lực từ ngày 02/04/2026 theo khoản 2 Điều 31 NĐ 115/2026/NĐ-CP (chỉ chuyển tiếp lệnh chi tiền năm 2026 đến hết năm tài chính 2026 theo khoản 2 Điều 30).",
        "co_quan": "Chính phủ",
        "nguoi_ky": "Nguyễn Xuân Phúc",
        "ngay_ban_hanh": "2018-06-30",
        "ngay_hieu_luc": "2018-07-01",
        "het_hieu_luc": "2026-04-01",
        "bi_thay_the_boi": [{"key": "nd-115-2026-nd-cp", "so": "115/2026/NĐ-CP", "tu_ngay": "2026-04-02"}],
        "docid": 194069,
        "files": [
            {"label": "Toàn văn ký số NĐ 96/2018/NĐ-CP", "url": "https://datafiles.chinhphu.vn/cpp/files/vbpq/2018/07/96.signed.pdf"}
        ],
        "co_toan_van": False,
        "so_dieu": 0,
        "xac_minh": "chinh_thuc_pdf_goc",
        "nguon_xac_minh": "Cổng CP (vanban.chinhphu.vn · docid=194069 · PDF ký số)",
    },
    {
        "key": "nd-77-2018-nd-cp",
        "pillar": "thuy-loi",
        "group": "tl-noidong",
        "loai": "Nghị định",
        "so": "77/2018/NĐ-CP",
        "ten_ngan": "NĐ 77/2018/NĐ-CP hỗ trợ phát triển thủy lợi nhỏ, thủy lợi nội đồng & tưới tiên tiến",
        "trich_yeu": "Quy định hỗ trợ phát triển thủy lợi nhỏ, thủy lợi nội đồng và tưới tiên tiến, tiết kiệm nước.",
        "tom_tat": "Chính sách hỗ trợ đầu tư xây dựng công trình tích trữ nước, hệ thống tưới tiên tiến tiết kiệm nước cho cây trồng cạn, kiên cố hóa kênh mương nội đồng và thành lập tổ chức thủy lợi cơ sở.",
        "co_quan": "Chính phủ",
        "nguoi_ky": "Nguyễn Xuân Phúc",
        "ngay_ban_hanh": "2018-05-16",
        "ngay_hieu_luc": "2018-07-01",
        "het_hieu_luc": "",
        "docid": 193758,
        "files": [
            {"label": "Toàn văn ký số NĐ 77/2018/NĐ-CP", "url": "https://datafiles.chinhphu.vn/cpp/files/vbpq/2018/05/77-2018-nd-cp.signed.pdf"}
        ],
        "xac_minh": "chinh_thuc_pdf_goc",
        "nguon_xac_minh": "Cổng CP (vanban.chinhphu.vn · docid=193758 · PDF ký số)",
    },
    {
        "key": "nd-03-2022-nd-cp",
        "pillar": "thuy-loi",
        "group": "tl-quanly",
        "loai": "Nghị định",
        "so": "03/2022/NĐ-CP",
        "ten_ngan": "NĐ 03/2022/NĐ-CP xử phạt VPHC phòng, chống thiên tai; thủy lợi; đê điều",
        "trich_yeu": "Quy định xử phạt vi phạm hành chính trong lĩnh vực phòng, chống thiên tai; thủy lợi; đê điều.",
        "tom_tat": "Quy định hành vi vi phạm, khung phạt tiền và biện pháp khắc phục hậu quả đối với hành vi lấn chiếm hành lang bảo vệ công trình thủy lợi, xả thải trái phép vào hệ thống thủy lợi, vận hành đập trái quy trình, vi phạm đê điều.",
        "co_quan": "Chính phủ",
        "nguoi_ky": "Lê Văn Thành",
        "ngay_ban_hanh": "2022-01-06",
        "ngay_hieu_luc": "2022-01-06",
        "het_hieu_luc": "",
        "docid": 205032,
        "files": [
            {"label": "Toàn văn ký số NĐ 03/2022/NĐ-CP", "url": "https://datafiles.chinhphu.vn/cpp/files/vbpq/2022/01/03-nd.signed.pdf"}
        ],
        "xac_minh": "chinh_thuc_pdf_goc",
        "nguon_xac_minh": "Cổng CP (vanban.chinhphu.vn · docid=205032 · PDF ký số)",
    },
    {
        "key": "tt-05-2018-tt-bnnptnt",
        "pillar": "thuy-loi",
        "group": "tl-noidong",
        "loai": "Thông tư",
        "so": "05/2018/TT-BNNPTNT",
        "ten_ngan": "TT 05/2018/TT-BNNPTNT hướng dẫn Luật Thủy lợi (Cắm mốc, Thủy lợi nội đồng)",
        "trich_yeu": "Quy định chi tiết một số điều của Luật Thủy lợi (cắm mốc chỉ giới phạm vi bảo vệ công trình thủy lợi, tổ chức thủy lợi cơ sở, thủy lợi nội đồng, quy trình vận hành).",
        "tom_tat": "Hướng dẫn kỹ thuật cắm mốc chỉ giới hành lang bảo vệ công trình thủy lợi, phân giao điểm giao nhận sản phẩm dịch vụ thủy lợi giữa công trình đầu mối và thủy lợi nội đồng, quy chế tổ chức thủy lợi cơ sở.",
        "co_quan": "Bộ Nông nghiệp và Phát triển nông thôn",
        "nguoi_ky": "Hoàng Văn Thắng",
        "ngay_ban_hanh": "2018-05-15",
        "ngay_hieu_luc": "2018-07-01",
        "het_hieu_luc": "",
        "docid": 194361,
        "files": [
            {"label": "Toàn văn ký số TT 05/2018/TT-BNNPTNT", "url": "https://datafiles.chinhphu.vn/cpp/files/vbpq/2018/08/05-bnnptnt.signed.pdf"}
        ],
        "xac_minh": "chinh_thuc_pdf_goc",
        "nguon_xac_minh": "Cổng CP (vanban.chinhphu.vn · docid=194361 · PDF ký số)",
    },
    {
        "key": "nd-129-2017-nd-cp",
        "pillar": "thuy-loi",
        "group": "tl-quanly",
        "loai": "Nghị định",
        "so": "129/2017/NĐ-CP",
        "ten_ngan": "NĐ 129/2017/NĐ-CP quản lý, sử dụng tài sản kết cấu hạ tầng thủy lợi",
        "trich_yeu": "Quy định việc quản lý, sử dụng và khai thác tài sản kết cấu hạ tầng thủy lợi.",
        "tom_tat": "Quy định giao, hạch toán, bảo trì, khai thác và xử lý tài sản kết cấu hạ tầng thủy lợi do Nhà nước đầu tư, quản lý.",
        "co_quan": "Chính phủ",
        "nguoi_ky": "Nguyễn Xuân Phúc",
        "ngay_ban_hanh": "2017-11-16",
        "ngay_hieu_luc": "2018-01-01",
        "het_hieu_luc": "",
        "docid": 192482,
        "files": [
            {"label": "Toàn văn ký số NĐ 129/2017/NĐ-CP", "url": "https://datafiles.chinhphu.vn/cpp/files/vbpq/2018/01/129.signed_01.pdf"}
        ],
        "xac_minh": "chinh_thuc_pdf_goc",
        "nguon_xac_minh": "Cổng CP (vanban.chinhphu.vn · docid=192482 · PDF ký số)",
    },
    {
        "key": "luat-79-2006-qh11",
        "pillar": "thuy-loi",
        "group": "tl-tuoitieu",
        "loai": "Luật",
        "so": "79/2006/QH11",
        "ten_ngan": "Luật Đê điều (và các Luật sửa đổi, bổ sung)",
        "trich_yeu": "Luật Đê điều quy định về quy hoạch phòng chống lũ, quy hoạch đê điều, đầu tư xây dựng, tu bổ, nâng cấp, quản lý, bảo vệ và sử dụng đê điều, hộ đê.",
        "tom_tat": "Quy định hành lang bảo vệ đê, cấp phép hoạt động liên quan đến đê điều, phối hợp vận hành công trình thủy lợi – cống dưới đê và phòng, chống lũ lụt.",
        "co_quan": "Quốc hội",
        "nguoi_ky": "Nguyễn Phú Trọng",
        "ngay_ban_hanh": "2006-11-29",
        "ngay_hieu_luc": "2007-07-01",
        "het_hieu_luc": "",
        "docid": 29595,
        "files": [],
        "xac_minh": "chinh_thuc_cp",
        "nguon_xac_minh": "Cổng CP (vanban.chinhphu.vn · docid=29595)",
    },
    {
        "key": "qd-1477-qd-btc",
        "pillar": "thuy-loi",
        "group": "tl-dichvu",
        "loai": "Quyết định / Công điện",
        "so": "1477/QĐ-BTC",
        "ten_ngan": "QĐ 1477/QĐ-BTC khung giá tối đa sản phẩm, dịch vụ công ích thủy lợi",
        "trich_yeu": "Quyết định của Bộ trưởng Bộ Tài chính về giá tối đa sản phẩm, dịch vụ công ích thủy lợi.",
        "tom_tat": "Quy định mức giá tối đa (đồng/ha/vụ) theo từng biện pháp công trình (bơm, trọng lực, kết hợp) và vùng (đồng bằng, trung du, miền núi) làm căn cứ UBND cấp tỉnh ban hành giá cụ thể và cấp bù hỗ trợ thủy lợi phí.",
        "co_quan": "Bộ Tài chính",
        "nguoi_ky": "Bộ Tài chính",
        "ngay_ban_hanh": "2021-08-05",
        "ngay_hieu_luc": "2021-08-05",
        "het_hieu_luc": "",
        "docid": None,
        "nguon": "https://vbpl.vn/TW/Pages/vbpq-timkiem.aspx?Keyword=1477%2FQ%C4%90-BTC",
        "files": [],
        "xac_minh": "da_nguon",
        "nguon_xac_minh": "Bộ Tài chính / CSDL Quốc gia VBPL",
    },
]


def build_case_topics() -> list[dict[str, Any]]:
    """12 nhóm tình huống Trợ lý Hồ sơ khớp đúng 12 mảng chuyên ngành Đất đai & Thủy lợi."""
    return [
        {
            "id": "tl-dieutra",
            "pillar": "thuy-loi",
            "title": "1. Điều tra cơ bản, chiến lược và quy hoạch thủy lợi",
            "before": "Luật Thủy lợi 08/2017/QH14 (Chương II), Luật Tài nguyên nước 28/2023/QH15 và Quy hoạch phòng, chống thiên tai và thủy lợi thời kỳ 2021–2030.",
            "after": "Áp dụng đồng bộ Luật Thủy lợi 08/2017/QH14, Luật Tài nguyên nước 28/2023/QH15 và các quyết định điều chỉnh quy hoạch lưu vực sông, quy hoạch thủy lợi cấp tỉnh giai đoạn 2026–2030.",
            "cutoff": "2027-01-01",
            "docs": ["luat-08-2017-qh14", "luat-28-2023-qh15"],
            "checklist": [
                "Đối chiếu tính phù hợp với Quy hoạch thủy lợi lưu vực sông và Quy hoạch tỉnh.",
                "Kiểm tra số liệu điều tra cơ bản nguồn nước, dòng chảy tối thiểu và kịch bản biến đổi khí hậu.",
                "Lấy ý kiến cơ quan chuyên môn thủy lợi trực thuộc Sở Nông nghiệp & Môi trường.",
            ],
        },
        {
            "id": "tl-dautu",
            "pillar": "thuy-loi",
            "title": "2. Đầu tư xây dựng và phân loại công trình thủy lợi",
            "before": "Điều 16 Luật Thủy lợi 08/2017/QH14; Nghị định 67/2018/NĐ-CP và Nghị định 40/2023/NĐ-CP về phân loại, phân cấp công trình thủy lợi.",
            "after": "Áp dụng Luật Thủy lợi 08/2017/QH14, NĐ 67/2018/NĐ-CP (sửa đổi bởi NĐ 40/2023/NĐ-CP) và phân cấp quản lý theo mô hình chính quyền địa phương 02 cấp.",
            "cutoff": "2027-01-01",
            "docs": ["luat-08-2017-qh14", "nd-67-2018-nd-cp", "nd-40-2023-nd-cp"],
            "checklist": [
                "Xác định chính xác cấp công trình (đặc biệt, cấp I–IV) theo dung tích hồ, chiều cao đập, diện tích tưới/tiêu hoặc lưu lượng kênh.",
                "Kiểm tra năng lực tổ chức tư vấn, thi công và bàn giao tài sản kết cấu hạ tầng theo NĐ 129/2017/NĐ-CP.",
                "Tích hợp hạng mục cắm mốc chỉ giới hành lang bảo vệ ngay trong dự án đầu tư.",
            ],
        },
        {
            "id": "tl-quanly",
            "pillar": "thuy-loi",
            "title": "3. Quản lý, khai thác và bảo vệ công trình thủy lợi (Hành lang bảo vệ)",
            "before": "Điều 40–44 Luật Thủy lợi 08/2017/QH14; NĐ 67/2018/NĐ-CP (sửa đổi NĐ 40/2023/NĐ-CP); TT 05/2018/TT-BNNPTNT; NĐ 03/2022/NĐ-CP.",
            "after": "Thực hiện nghiêm ranh giới hành lang bảo vệ tại Điều 40 Luật Thủy lợi, quy trình cấp phép hoạt động trong phạm vi bảo vệ (Điều 44) và xử phạt lấn chiếm theo NĐ 03/2022/NĐ-CP.",
            "cutoff": "2027-01-01",
            "docs": ["luat-08-2017-qh14", "nd-40-2023-nd-cp", "tt-05-2018-tt-bnnptnt", "nd-03-2022-nd-cp"],
            "checklist": [
                "Đo đạc xác định phạm vi vùng phụ cận tính từ chân đập / mép ngoài mái kênh theo Điều 40 Luật Thủy lợi.",
                "Kiểm tra mốc chỉ giới bảo vệ công trình trên thực địa theo TT 05/2018/TT-BNNPTNT.",
                "Các hoạt động xây dựng, khoan đào, bến bãi trong phạm vi bảo vệ bắt buộc có Giấy phép theo NĐ 40/2023/NĐ-CP.",
            ],
        },
        {
            "id": "tl-dichvu",
            "pillar": "thuy-loi",
            "title": "4. Dịch vụ thủy lợi và chính sách giá (NĐ 115/2026 thay NĐ 96/2018)",
            "before": "Điều 32–36 Luật Thủy lợi; Nghị định 96/2018/NĐ-CP (hết hiệu lực từ 02/04/2026; chuyển tiếp lệnh chi tiền năm 2026 theo khoản 2 Điều 30 NĐ 115/2026).",
            "after": "Áp dụng Nghị định 115/2026/NĐ-CP ngày 02/04/2026 (thay thế hoàn toàn NĐ 96/2018/NĐ-CP), Luật Giá 16/2023/QH15, khung giá tối đa của Bộ Tài chính và Quyết định giá cụ thể của Bộ NN&MT / UBND cấp tỉnh.",
            "cutoff": "2026-04-02",
            "docs": ["luat-08-2017-qh14", "nd-115-2026-nd-cp", "qd-1477-qd-btc", "nd-96-2018-nd-cp"],
            "checklist": [
                "Áp dụng NĐ 115/2026/NĐ-CP (hiệu lực 02/04/2026); kiểm tra chuyển tiếp lệnh chi tiền năm 2026 theo khoản 2 Điều 30.",
                "Đối chiếu đối tượng được hỗ trợ 100% tại Điều 15–16 NĐ 115/2026 và bảng kê diện tích xác nhận cùng UBND cấp xã (Điều 19).",
                "Thực hiện thanh toán rút dự toán qua KBNN (tạm ứng lần đầu 60%, đợt tiếp tối đa 30%) theo Điều 20 NĐ 115/2026.",
            ],
        },
        {
            "id": "tl-tuoitieu",
            "pillar": "thuy-loi",
            "title": "5. Tưới tiêu và phòng, chống thiên tai (An toàn đập, hồ chứa — VBHN 118/2026 & NĐ 402/2026)",
            "before": "Nghị định 114/2018/NĐ-CP (sửa đổi bởi NĐ 200/2025 & NĐ 40/2026); Luật Đê điều 79/2006/QH11; NĐ 03/2022/NĐ-CP.",
            "after": "Áp dụng NĐ 402/2026/NĐ-CP (hiệu lực 20/12/2026) và Văn bản hợp nhất 118/2026/VBHN-NĐ-BNNMT ngày 03/12/2026 về quản lý an toàn đập, hồ chứa nước cùng quy trình vận hành liên hồ chứa mới.",
            "cutoff": "2026-12-20",
            "docs": ["nd-114-2018-nd-cp", "luat-79-2006-qh11", "nd-03-2022-nd-cp"],
            "checklist": [
                "Kiểm tra hồ sơ đăng ký an toàn đập, báo cáo hiện trạng an toàn đập trước mùa lũ.",
                "Cập nhật phương án bảo vệ đập và phương án ứng phó tình huống khẩn cấp (bản đồ ngập lụt hạ du).",
                "Tuân thủ nghiêm quy trình vận hành liên hồ chứa và thông báo xả lũ cho hạ du.",
            ],
        },
        {
            "id": "tl-noidong",
            "pillar": "thuy-loi",
            "title": "6. Thủy lợi nội đồng & Tổ chức thủy lợi cơ sở",
            "before": "Điều 49–51 Luật Thủy lợi; Nghị định 77/2018/NĐ-CP; Thông tư 05/2018/TT-BNNPTNT.",
            "after": "Áp dụng chính sách hỗ trợ kiên cố hóa kênh mương, tưới tiên tiến tiết kiệm nước (NĐ 77/2018/NĐ-CP) và phân định điểm giao nhận nước với tổ chức thủy lợi cơ sở.",
            "cutoff": "2027-01-01",
            "docs": ["luat-08-2017-qh14", "nd-77-2018-nd-cp", "tt-05-2018-tt-bnnptnt"],
            "checklist": [
                "Xác định ranh giới điểm giao nhận sản phẩm dịch vụ thủy lợi giữa công ty KTCTTL và tổ chức thủy lợi cơ sở.",
                "Kiểm tra điều kiện hỗ trợ ngân sách đối với hệ thống tưới tiên tiến, tiết kiệm nước (NĐ 77/2018).",
                "Rà soát quy chế hoạt động và thu giá dịch vụ thủy lợi nội đồng theo thỏa thuận.",
            ],
        },
        {
            "id": "dd-sohuu",
            "pillar": "dat-dai",
            "title": "7. Chế độ sở hữu và quản lý nhà nước về đất đai",
            "before": "Luật Đất đai 31/2024/QH15 (44/VBHN-VPQH), các Nghị định hướng dẫn thi hành và NQ 254/2025.",
            "after": "Từ 01/07/2027 áp dụng đồng bộ Luật Đất đai 2026 (47/2026/QH16) và các Nghị định hướng dẫn chuyển tiếp về thẩm quyền quản lý đất đai 02 cấp.",
            "cutoff": "2027-07-01",
            "docs": ["luat-47-2026-qh16", "vbhn-44-2026-vpqh"],
            "checklist": [
                "Xác định đúng thẩm quyền quản lý đất đai cấp tỉnh / cấp xã theo thời điểm giải quyết hồ sơ.",
                "Đối chiếu phân loại nhóm đất (nông nghiệp, phi nông nghiệp, đất chưa sử dụng) trên bản đồ địa chính.",
                "Kiểm tra quyền và nghĩa vụ của người sử dụng đất theo hình thức giao/thuê đất.",
            ],
        },
        {
            "id": "dd-quyhoach",
            "pillar": "dat-dai",
            "title": "8. Quy hoạch và Kế hoạch sử dụng đất",
            "before": "Chương V Luật Đất đai 31/2024/QH15 và Nghị định hướng dẫn lập, thẩm định, điều chỉnh quy hoạch, kế hoạch sử dụng đất.",
            "after": "Áp dụng Luật Đất đai 2026 (từ 01/07/2027) và quy định tích hợp quy hoạch sử dụng đất với quy hoạch thủy lợi, quy hoạch tỉnh.",
            "cutoff": "2027-07-01",
            "docs": ["luat-47-2026-qh16", "vbhn-44-2026-vpqh"],
            "checklist": [
                "Kiểm tra vị trí thửa đất trong Quy hoạch sử dụng đất và Kế hoạch sử dụng đất hằng năm đã được phê duyệt.",
                "Đối chiếu chỉ tiêu đất công trình thủy lợi, đất trồng lúa và đất phi nông nghiệp.",
                "Kiểm tra thời hạn công bố công khai quy hoạch, kế hoạch sử dụng đất.",
            ],
        },
        {
            "id": "dd-giaodat",
            "pillar": "dat-dai",
            "title": "9. Giao đất, cho thuê đất và chuyển mục đích sử dụng đất",
            "before": "Chương IX Luật Đất đai 31/2024/QH15 và Nghị định 102/2024/NĐ-CP (cùng các NĐ sửa đổi 2025–2026).",
            "after": "Từ 01/07/2027 đối chiếu điều kiện giao đất, cho thuê đất (đấu giá / đấu thầu / không đấu giá) và chuyển mục đích theo Luật Đất đai 2026.",
            "cutoff": "2027-07-01",
            "docs": ["luat-47-2026-qh16", "vbhn-44-2026-vpqh"],
            "checklist": [
                "Xác định trường hợp phải xin phép chuyển mục đích sử dụng đất (đặc biệt đất trồng lúa, đất bảo vệ công trình thủy lợi).",
                "Kiểm tra điều kiện giao đất không thu tiền, giao đất có thu tiền hoặc cho thuê đất trả tiền hằng năm/một lần.",
                "Kiểm tra văn bản chấp thuận chủ trương đầu tư và kế hoạch sử dụng đất trước khi ban hành quyết định giao/thuê đất.",
            ],
        },
        {
            "id": "dd-thuhoi",
            "pillar": "dat-dai",
            "title": "10. Thu hồi đất, bồi thường, hỗ trợ và tái định cư",
            "before": "Chương VI & VII Luật Đất đai 31/2024/QH15; Nghị định 88/2024/NĐ-CP về bồi thường, hỗ trợ, tái định cư khi Nhà nước thu hồi đất.",
            "after": "Áp dụng Luật Đất đai 2026 (01/07/2027) và quy định của UBND tỉnh về đơn giá bồi thường tài sản, cây trồng, hỗ trợ ổn định đời sống khi thu hồi đất làm công trình thủy lợi/hạ tầng.",
            "cutoff": "2027-07-01",
            "docs": ["luat-47-2026-qh16", "vbhn-44-2026-vpqh"],
            "checklist": [
                "Kiểm tra đủ điều kiện thu hồi đất vì mục đích quốc phòng, an ninh hoặc phát triển KT-XH (bao gồm dự án thủy lợi).",
                "Thực hiện đúng trình tự: Thông báo thu hồi đất → Kiểm đếm → Niêm yết phương án bồi thường → Phê duyệt & chi trả/bố trí TĐC trước khi quyết định thu hồi.",
                "Kiểm tra diện tích đất trong hành lang bảo vệ công trình thủy lợi bị hạn chế khả năng sử dụng để tính bồi thường thiệt hại.",
            ],
        },
        {
            "id": "dd-dangky",
            "pillar": "dat-dai",
            "title": "11. Đăng ký đất đai và cấp Giấy chứng nhận (Sổ đỏ/Sổ hồng)",
            "before": "Chương X Luật Đất đai 31/2024/QH15; Nghị định 101/2024/NĐ-CP về điều tra cơ bản, đăng ký, cấp GCN và hệ thống thông tin đất đai.",
            "after": "Áp dụng mẫu Giấy chứng nhận mới, quy trình đăng ký biến động điện tử và cấp GCN lần đầu theo Luật Đất đai 2026 & NĐ hướng dẫn hiện hành.",
            "cutoff": "2027-07-01",
            "docs": ["luat-47-2026-qh16", "vbhn-44-2026-vpqh"],
            "checklist": [
                "Kiểm tra nguồn gốc sử dụng đất, tình trạng tranh chấp và sự phù hợp quy hoạch.",
                "Kiểm tra trích lục / trích đo địa chính thửa đất, xác định rõ phần diện tích nằm trong hành lang bảo vệ công trình thủy lợi (ghi chú trên GCN).",
                "Hoàn thành nghĩa vụ tài chính (thuế, lệ phí trước bạ, tiền sử dụng đất) trước khi trả kết quả GCN.",
            ],
        },
        {
            "id": "dd-taichinh",
            "pillar": "dat-dai",
            "title": "12. Tài chính về đất đai và Bảng giá đất",
            "before": "Chương XI Luật Đất đai 31/2024/QH15; Nghị định 71/2024/NĐ-CP (Giá đất) và Nghị định 103/2024/NĐ-CP (Tiền sử dụng đất, tiền thuê đất).",
            "after": "Từ 01/01/2027 – 01/01/2028 áp dụng Bảng giá đất mới hằng năm do HĐND cấp tỉnh quyết định theo nguyên tắc thị trường và các quy định sửa đổi về định giá đất.",
            "cutoff": "2028-01-01",
            "docs": ["luat-47-2026-qh16", "vbhn-44-2026-vpqh"],
            "checklist": [
                "Tra cứu chính xác Bảng giá đất của UBND/HĐND tỉnh đang có hiệu lực tại thời điểm tính nghĩa vụ tài chính.",
                "Phân biệt trường hợp áp dụng Bảng giá đất với trường hợp phải định giá đất cụ thể.",
                "Kiểm tra chính sách miễn, giảm tiền sử dụng đất, tiền thuê đất đối với công trình thủy lợi và nông nghiệp.",
            ],
        },
    ]


def build_core_facts() -> list[dict[str, str]]:
    return [
        {
            "label": "Hành lang bảo vệ Đập cấp Đặc biệt & Cấp I",
            "value": "300m / 200m",
            "detail": "Tính từ chân đập trở ra đối với đập cấp đặc biệt tối thiểu 300 m; đập cấp I tối thiểu 200 m (không có vật cản trong 100 m / 50 m sát chân đập).",
            "ref": "Khoản 2 Điều 40 Luật Thủy lợi 08/2017/QH14",
        },
        {
            "label": "Hành lang bảo vệ Đập cấp II, III, IV",
            "value": "100m / 50m / 20m",
            "detail": "Vùng phụ cận tính từ chân đập trở ra: đập cấp II tối thiểu 100 m; đập cấp III tối thiểu 50 m; đập cấp IV tối thiểu 20 m.",
            "ref": "Khoản 2 Điều 40 Luật Thủy lợi 08/2017/QH14",
        },
        {
            "label": "Hành lang bảo vệ Kênh (Q = 2–10 m³/s & >10 m³/s)",
            "value": "2–3m / 3–5m",
            "detail": "Kênh có lưu lượng 2–10 m³/s: từ chân mái ngoài trở ra 2–3 m (kênh đất 3 m, kênh kiên cố 2 m); kênh >10 m³/s: 3–5 m.",
            "ref": "Khoản 4 Điều 40 Luật Thủy lợi 08/2017/QH14",
        },
        {
            "label": "Khung giá tối đa dịch vụ công ích thủy lợi (Bơm)",
            "value": "1.264 – 1.811 đ/m²",
            "detail": "Tưới tiêu bằng động lực (bơm): 1.264.000 – 1.811.000 đồng/ha/vụ tùy vùng đồng bằng hay miền núi (áp dụng theo NĐ 115/2026 thay NĐ 96/2018).",
            "ref": "NĐ 115/2026/NĐ-CP & QĐ 1477/QĐ-BTC",
        },
        {
            "label": "Khung giá tối đa dịch vụ công ích thủy lợi (Trọng lực)",
            "value": "885 – 1.267 đ/m²",
            "detail": "Tưới tiêu bằng trọng lực: 885.000 – 1.267.000 đồng/ha/vụ; tưới kết hợp bơm + trọng lực: 1.074.000 – 1.539.000 đồng/ha/vụ.",
            "ref": "NĐ 115/2026/NĐ-CP & QĐ 1477/QĐ-BTC",
        },
        {
            "label": "Phân loại Đập, Hồ chứa lớn (An toàn đập)",
            "value": "H ≥ 15m hoặc W ≥ 3 triệu m³",
            "detail": "Đập lớn có chiều cao từ 15 m trở lên hoặc hồ chứa dung tích từ 3.000.000 m³ trở lên; bắt buộc kiểm định an toàn đập định kỳ.",
            "ref": "Điều 3 Nghị định 114/2018/NĐ-CP",
        },
        {
            "label": "Hiệu lực Luật Đất đai 2026 & Bảng giá đất mới",
            "value": "01/07/2027 & 01/01/2028",
            "detail": "Mốc chuyển tiếp trọng điểm của Luật Đất đai 47/2026/QH16 và chu kỳ cập nhật Bảng giá đất hằng năm của địa phương.",
            "ref": "Luật Đất đai 47/2026/QH16 & NĐ hướng dẫn",
        },
        {
            "label": "Nguyên tắc bố trí Tái định cư khi thu hồi đất",
            "value": "Hoàn thành TĐC trước",
            "detail": "Phải hoàn thành phê duyệt phương án bồi thường, hỗ trợ, tái định cư và bố trí tái định cư trước khi ban hành quyết định thu hồi đất.",
            "ref": "Điều 87 & Điều 91 Luật Đất đai 31/2024/QH15",
        },
        {
            "label": "Thời hạn cấp Giấy chứng nhận (Sổ đỏ) lần đầu",
            "value": "Không quá 20 + 3 ngày",
            "detail": "Đăng ký đất đai lần đầu không quá 20 ngày làm việc; cấp Giấy chứng nhận lần đầu không quá 03 ngày làm việc (miền núi/hải đảo tăng thêm 10 ngày).",
            "ref": "Điều 22 Nghị định 101/2024/NĐ-CP",
        },
        {
            "label": "Xử phạt lấn chiếm hành lang bảo vệ công trình thủy lợi",
            "value": "Đến 50 triệu đồng (cá nhân)",
            "detail": "Tổ chức vi phạm phạt gấp đôi (đến 100 triệu đồng), kèm biện pháp buộc tháo dỡ công trình trái phép và khôi phục tình trạng ban đầu.",
            "ref": "Nghị định 03/2022/NĐ-CP",
        },
    ]


def build_articles_bundle() -> dict[str, Any]:
    """Toàn văn các điều luật cốt lõi của Luật Thủy lợi 08/2017/QH14, NĐ 115/2026/NĐ-CP và Luật Đất đai."""
    by_doc = {
        "luat-08-2017-qh14": [
            {
                "so": "16",
                "ten": "Phân loại và phân cấp công trình thủy lợi",
                "chuong": "III",
                "chuong_ten": "ĐẦU TƯ XÂY DỰNG CÔNG TRÌNH THỦY LỢI",
                "trang": 8,
                "noi_dung": [
                    "1. Công trình thủy lợi được phân loại theo quy mô, tầm quan trọng gồm: công trình thủy lợi quan trọng đặc biệt; công trình thủy lợi lớn; công trình thủy lợi vừa; công trình thủy lợi nhỏ.",
                    "2. Công trình thủy lợi được phân cấp theo tiêu chuẩn, quy chuẩn kỹ thuật quốc gia để phục vụ thiết kế, thi công, quản lý, khai thác và bảo vệ công trình.",
                    "3. Chính phủ quy định chi tiết việc phân loại và phân cấp công trình thủy lợi (hướng dẫn tại Nghị định 67/2018/NĐ-CP và Nghị định 40/2023/NĐ-CP).",
                ],
            },
            {
                "so": "32",
                "ten": "Sản phẩm, dịch vụ thủy lợi",
                "chuong": "V",
                "chuong_ten": "DỊCH VỤ THỦY LỢI",
                "trang": 15,
                "noi_dung": [
                    "1. Sản phẩm, dịch vụ công ích thủy lợi gồm: cấp nước tưới cho cây trồng; cấp nước nuôi trồng thủy sản, làm muối; tiêu, thoát nước cho sản xuất nông nghiệp và khu vực nông thôn trừ nội thị; tiêu, thoát lũ, ngăn triều cường, đẩy mặn, rửa mặn, rửa phèn, giữ ngọt.",
                    "2. Sản phẩm, dịch vụ thủy lợi khác gồm: cấp nước cho sinh hoạt, công nghiệp; phát điện; kinh doanh du lịch; vận tải thủy và các mục đích khác.",
                ],
            },
            {
                "so": "35",
                "ten": "Giá sản phẩm, dịch vụ thủy lợi",
                "chuong": "V",
                "chuong_ten": "DỊCH VỤ THỦY LỢI",
                "trang": 16,
                "noi_dung": [
                    "1. Giá sản phẩm, dịch vụ thủy lợi được xác định theo pháp luật về giá và đặc thù của lĩnh vực thủy lợi, bảo đảm bù đắp chi phí quản lý, vận hành, bảo trì hợp lý.",
                    "2. Bộ Tài chính quy định giá tối đa sản phẩm, dịch vụ công ích thủy lợi; khung giá sản phẩm, dịch vụ thủy lợi khác.",
                    "3. Bộ Nông nghiệp và Môi trường (trước là Bộ NN&PTNT) và Ủy ban nhân dân cấp tỉnh quy định giá cụ thể sản phẩm, dịch vụ công ích thủy lợi thuộc phạm vi quản lý.",
                ],
            },
            {
                "so": "40",
                "ten": "Phạm vi bảo vệ công trình thủy lợi (Hành lang bảo vệ)",
                "chuong": "VI",
                "chuong_ten": "BẢO VỆ VÀ BẢO ĐẢM AN TOÀN CÔNG TRÌNH THỦY LỢI",
                "trang": 19,
                "noi_dung": [
                    "1. Phạm vi bảo vệ công trình thủy lợi bao gồm công trình và vùng phụ cận.",
                    "2. Vùng phụ cận của đập được quy định từ chân đập trở ra: a) Đập cấp đặc biệt tối thiểu 300 m; b) Đập cấp I tối thiểu 200 m; c) Đập cấp II tối thiểu 100 m; d) Đập cấp III tối thiểu 50 m; đ) Đập cấp IV tối thiểu 20 m.",
                    "3. Vùng phụ cận của lòng hồ chứa nước được tính từ đường biên có cao trình bằng cao trình đỉnh đập trở xuống phía lòng hồ.",
                    "4. Vùng phụ cận của kênh được quy định: a) Kênh có lưu lượng từ 02 m³/s đến 10 m³/s tính từ chân mái ngoài của kênh trở ra từ 02 m đến 03 m; b) Kênh có lưu lượng lớn hơn 10 m³/s tính từ chân mái ngoài của kênh trở ra từ 03 m đến 05 m.",
                    "5. Vùng phụ cận của cống trên sông được tính từ phần xây đúc cuối cùng trở ra mỗi phía tối thiểu 50 m.",
                    "6. Ủy ban nhân dân cấp tỉnh quy định cụ thể phạm vi vùng phụ cận đối với công trình thủy lợi khác trên địa bàn.",
                ],
            },
            {
                "so": "44",
                "ten": "Các hoạt động trong phạm vi bảo vệ công trình thủy lợi phải có giấy phép",
                "chuong": "VI",
                "chuong_ten": "BẢO VỆ VÀ BẢO ĐẢM AN TOÀN CÔNG TRÌNH THỦY LỢI",
                "trang": 21,
                "noi_dung": [
                    "Các hoạt động trong phạm vi bảo vệ công trình thủy lợi sau đây phải có giấy phép của cơ quan nhà nước có thẩm quyền:",
                    "1. Xây dựng công trình mới; 2. Lập bến, bãi tập kết nguyên liệu, nhiên liệu, vật liệu, vật tư, phương tiện; 3. Khoan, đào khảo sát địa chất; thăm dò, khai thác khoáng sản, vật liệu xây dựng, khai thác nước dưới đất; 4. Xả nước thải vào công trình thủy lợi (trừ xả nước thải quy mô nhỏ không chứa chất độc hại, phóng xạ); 5. Trồng cây lâu năm; 6. Hoạt động du lịch, thể thao, nghiên cứu khoa học, kinh doanh, dịch vụ; 7. Hoạt động của phương tiện thủy nội địa, phương tiện cơ giới; 8. Nuôi trồng thủy sản; 9. Nổ mìn và các hoạt động gây nổ khác; 10. Xây dựng công trình ngầm.",
                ],
            },
            {
                "so": "49",
                "ten": "Thủy lợi nhỏ, thủy lợi nội đồng",
                "chuong": "VII",
                "chuong_ten": "THỦY LỢI NHỎ, THỦY LỢI NỘI ĐỒNG",
                "trang": 24,
                "noi_dung": [
                    "1. Đầu tư xây dựng, quản lý, khai thác, bảo vệ thủy lợi nhỏ, thủy lợi nội đồng do tổ chức thủy lợi cơ sở hoặc cá nhân trực tiếp thực hiện theo quy hoạch và quy chuẩn kỹ thuật.",
                    "2. Nhà nước có chính sách hỗ trợ phát triển thủy lợi nhỏ, thủy lợi nội đồng, tưới tiên tiến, tiết kiệm nước (hướng dẫn chi tiết tại Nghị định 77/2018/NĐ-CP).",
                ],
            },
        ],
        "nd-115-2026-nd-cp": [
            {
                "so": "15",
                "ten": "Đối tượng được hỗ trợ tiền sử dụng sản phẩm, dịch vụ công ích thủy lợi",
                "chuong": "III",
                "chuong_ten": "HỖ TRỢ TIỀN SỬ DỤNG SẢN PHẨM, DỊCH VỤ CÔNG ÍCH THỦY LỢI",
                "trang": 7,
                "noi_dung": [
                    "1. Hộ gia đình, cá nhân sử dụng đất nông nghiệp để sản xuất cây lương thực (toàn bộ diện tích giao sản xuất cây lương thực, đất nghiên cứu/sản xuất thử nghiệm, diện tích trồng cây hàng năm có ít nhất một vụ lúa trong năm).",
                    "2. Hộ nghèo theo quy định được Nhà nước giao sử dụng đất nông nghiệp.",
                    "3. Hộ gia đình, cá nhân sử dụng đất để làm muối.",
                    "4. Hộ gia đình, cá nhân sử dụng trong hạn mức giao đất nông nghiệp theo Luật Đất đai để trồng rau, màu, mạ; cây công nghiệp lâu năm, cây hàng năm kể cả cây vụ đông; cây ăn quả; hoa; cây dược liệu; nuôi trồng thủy sản (trừ nuôi trồng tại hồ, đập, sông, suối, đầm...); chăn nuôi.",
                    "5. Hộ gia đình, cá nhân là nông trường viên đã nhận đất trong hạn mức giao khoán ổn định của công ty nông nghiệp, công ty lâm nghiệp để sản xuất nông nghiệp.",
                    "6. Tổ chức, cá nhân làm nhiệm vụ tiêu, thoát nước khu vực nông thôn và đô thị trừ vùng nội thị.",
                    "7. Tổ chức, cá nhân làm nhiệm vụ thoát lũ, ngăn lũ, ngăn triều cường, ngăn mặn, đẩy mặn, rửa mặn, rửa phèn, giữ ngọt tại địa bàn.",
                ],
            },
            {
                "so": "16",
                "ten": "Phạm vi và mức hỗ trợ tiền sử dụng sản phẩm, dịch vụ công ích thủy lợi",
                "chuong": "III",
                "chuong_ten": "HỖ TRỢ TIỀN SỬ DỤNG SẢN PHẨM, DỊCH VỤ CÔNG ÍCH THỦY LỢI",
                "trang": 8,
                "noi_dung": [
                    "1. Phạm vi hỗ trợ: tính từ vị trí công trình thủy lợi đầu mối ở vị trí khởi đầu đến điểm giao nhận sản phẩm, dịch vụ thủy lợi; các khoản chi phí từ điểm giao nhận đến khu đất canh tác thuộc trách nhiệm chi trả của tổ chức, cá nhân sử dụng sản phẩm, dịch vụ.",
                    "2. Mức hỗ trợ: a) Hỗ trợ 100% tiền sử dụng sản phẩm, dịch vụ công ích thủy lợi đối với các đối tượng tại khoản 1, 2, 3, 4, 5 Điều 15 căn cứ diện tích và giá cụ thể do Bộ Nông nghiệp và Môi trường và UBND cấp tỉnh quyết định theo khoản 5 Điều 73 Luật Giá; b) Hỗ trợ 100% đối với đối tượng tại khoản 6 Điều 15; c) Hỗ trợ kinh phí đối với đối tượng khoản 7 Điều 15 căn cứ khối lượng công việc, giá cụ thể và khả năng chi trả của ngân sách từng cấp.",
                    "3. Các đối tượng không được hỗ trợ phải nộp tiền sử dụng sản phẩm, dịch vụ công ích thủy lợi theo mức giá cụ thể do cơ quan có thẩm quyền quyết định.",
                ],
            },
            {
                "so": "20",
                "ten": "Thanh toán kinh phí hỗ trợ tiền sử dụng sản phẩm, dịch vụ công ích thủy lợi",
                "chuong": "III",
                "chuong_ten": "HỖ TRỢ TIỀN SỬ DỤNG SẢN PHẨM, DỊCH VỤ CÔNG ÍCH THỦY LỢI",
                "trang": 12,
                "noi_dung": [
                    "1. Trường hợp tổ chức khai thác công trình thủy lợi và tổ chức thủy lợi cơ sở cùng quản lý một công trình thủy lợi thì tổ chức khai thác công trình thủy lợi ký hợp đồng với các tổ chức thủy lợi cơ sở làm căn cứ thanh toán kinh phí hỗ trợ.",
                    "2. Việc thanh toán theo hình thức rút dự toán qua Kho bạc Nhà nước: lần đầu đơn vị được tạm ứng 60% kinh phí được giao dự toán trong năm; việc tạm ứng đợt tiếp theo tối đa 30% kinh phí được giao dự toán trong năm khi đã thanh toán tối thiểu bằng 50% mức kinh phí đã tạm ứng đợt trước đó; thanh toán lần cuối khi có biên bản nghiệm thu khối lượng, chất lượng công việc đã hoàn thành.",
                ],
            },
            {
                "so": "30",
                "ten": "Điều khoản chuyển tiếp",
                "chuong": "V",
                "chuong_ten": "ĐIỀU KHOẢN THI HÀNH",
                "trang": 21,
                "noi_dung": [
                    "1. Đối với tổ chức, đơn vị sự nghiệp công lập được Nhà nước giao nhiệm vụ quản lý, khai thác công trình thủy lợi (Trung tâm, Ban, Trạm quản lý, khai thác công trình thủy lợi) vẫn tiếp tục thực hiện như đối với doanh nghiệp, tổ chức thủy lợi cơ sở trong thời gian chuyển đổi phù hợp với Luật Thủy lợi.",
                    "2. Trường hợp kinh phí hỗ trợ sử dụng sản phẩm, dịch vụ công ích thủy lợi năm 2026 đã được cấp phát, thanh toán bằng lệnh chi tiền theo quy định tại Nghị định số 96/2018/NĐ-CP ngày 30/06/2018 trước ngày Nghị định này có hiệu lực thi hành được tiếp tục thực hiện cấp phát, thanh toán bằng lệnh chi tiền theo dự toán được giao đến hết năm tài chính 2026.",
                ],
            },
            {
                "so": "31",
                "ten": "Hiệu lực thi hành (Thay thế Nghị định 96/2018/NĐ-CP)",
                "chuong": "V",
                "chuong_ten": "ĐIỀU KHOẢN THI HÀNH",
                "trang": 21,
                "noi_dung": [
                    "1. Nghị định này có hiệu lực thi hành kể từ ngày ký ban hành (ngày 02/04/2026).",
                    "2. Nghị định số 96/2018/NĐ-CP ngày 30 tháng 6 năm 2018 của Chính phủ quy định chi tiết về giá sản phẩm, dịch vụ thủy lợi và hỗ trợ tiền sử dụng sản phẩm, dịch vụ công ích thủy lợi hết hiệu lực kể từ ngày Nghị định này có hiệu lực thi hành, trừ các trường hợp quy định tại khoản 2 Điều 30 Nghị định này.",
                ],
            },
        ],
        "nd-96-2018-nd-cp": [
            {
                "so": "11",
                "ten": "Đối tượng và phạm vi hỗ trợ tiền sử dụng sản phẩm, dịch vụ công ích thủy lợi",
                "chuong": "III",
                "chuong_ten": "HỖ TRỢ TIỀN SỬ DỤNG SẢN PHẨM, DỊCH VỤ CÔNG ÍCH THỦY LỢI",
                "trang": 6,
                "noi_dung": [
                    "1. Cá nhân, hộ gia đình sử dụng đất nông nghiệp trong hạn mức giao đất nông nghiệp để sản xuất cây lương thực, rau màu, mạ, cây công nghiệp, làm muối, nuôi trồng thủy sản được Nhà nước hỗ trợ tiền sử dụng sản phẩm, dịch vụ công ích thủy lợi.",
                    "2. Phạm vi hỗ trợ tính từ công trình thủy lợi đầu mối đến điểm giao nhận sản phẩm, dịch vụ thủy lợi; chi phí từ điểm giao nhận đến khu đất canh tác do người dùng nước chi trả.",
                ],
            },
            {
                "so": "12",
                "ten": "Mức hỗ trợ tiền sử dụng sản phẩm, dịch vụ công ích thủy lợi",
                "chuong": "III",
                "chuong_ten": "HỖ TRỢ TIỀN SỬ DỤNG SẢN PHẨM, DỊCH VỤ CÔNG ÍCH THỦY LỢI",
                "trang": 7,
                "noi_dung": [
                    "1. Mức hỗ trợ được tính căn cứ diện tích và mức giá cụ thể sản phẩm, dịch vụ công ích thủy lợi do Bộ trưởng Bộ Nông nghiệp và Phát triển nông thôn hoặc UBND cấp tỉnh quyết định, không vượt quá giá tối đa do Bộ trưởng Bộ Tài chính ban hành.",
                    "2. Các đối tượng không thuộc diện được hỗ trợ phải nộp tiền sử dụng sản phẩm, dịch vụ công ích thủy lợi theo mức giá cụ thể quy định.",
                ],
            },
            {
                "so": "18",
                "ten": "Cấp phát, thanh toán kinh phí hỗ trợ tiền sử dụng sản phẩm, dịch vụ công ích thủy lợi",
                "chuong": "III",
                "chuong_ten": "HỖ TRỢ TIỀN SỬ DỤNG SẢN PHẨM, DỊCH VỤ CÔNG ÍCH THỦY LỢI",
                "trang": 11,
                "noi_dung": [
                    "1. Việc cấp phát, thanh toán kinh phí hỗ trợ sử dụng sản phẩm, dịch vụ công ích thủy lợi thực hiện bằng lệnh chi tiền của cơ quan tài chính cùng cấp (tạm ứng theo tiến độ và thanh quyết toán theo biên bản nghiệm thu diện tích từng vụ).",
                    "2. Quy định cũ theo NĐ 96/2018/NĐ-CP đã hết hiệu lực kể từ ngày 02/04/2026 do bị thay thế bởi Nghị định 115/2026/NĐ-CP (chỉ chuyển tiếp lệnh chi tiền năm 2026 đến hết năm tài chính 2026).",
                ],
            },
        ],
        "nd-114-2018-nd-cp": [
            {
                "so": "3",
                "ten": "Phân loại đập, hồ chứa nước",
                "chuong": "I",
                "chuong_ten": "QUY ĐỊNH CHUNG",
                "trang": 2,
                "noi_dung": [
                    "1. Đập, hồ chứa nước quan trọng đặc biệt có chiều cao đập từ 100 m trở lên hoặc hồ chứa dung tích toàn bộ từ 1.000.000.000 m³ trở lên.",
                    "2. Đập, hồ chứa nước lớn có chiều cao đập từ 15 m đến dưới 100 m hoặc hồ chứa dung tích từ 3.000.000 m³ đến dưới 1.000.000.000 m³.",
                    "3. Đập, hồ chứa nước vừa có chiều cao từ 10 m đến dưới 15 m hoặc dung tích từ 500.000 m³ đến dưới 3.000.000 m³; đập nhỏ có chiều cao dưới 10 m và dung tích dưới 500.000 m³.",
                ],
            },
            {
                "so": "18",
                "ten": "Kiểm định an toàn đập, hồ chứa nước và thẩm quyền quản lý",
                "chuong": "III",
                "chuong_ten": "QUẢN LÝ AN TOÀN ĐẬP, HỒ CHỨA NƯỚC TRONG GIAI ĐOẠN KHAI THÁC",
                "trang": 11,
                "noi_dung": [
                    "1. Đập, hồ chứa nước lớn phải kiểm định an toàn đập định kỳ không quá 05 năm một lần; đập, hồ chứa nước vừa không quá 07 năm một lần.",
                    "2. Bộ Nông nghiệp và Phát triển nông thôn, Bộ Công Thương và Ủy ban nhân dân cấp tỉnh, cấp huyện tổ chức quản lý nhà nước về an toàn đập, hồ chứa nước theo phân cấp (đã được sửa đổi, bổ sung tại NĐ 200/2025/NĐ-CP, NĐ 40/2026/NĐ-CP và NĐ 402/2026/NĐ-CP).",
                ],
            },
        ],
        "118-2026-vbhn-nd-bnnmt": [
            {
                "so": "3",
                "ten": "Phân loại đập, hồ chứa nước (Hợp nhất 2026)",
                "chuong": "I",
                "chuong_ten": "QUY ĐỊNH CHUNG",
                "trang": 2,
                "noi_dung": [
                    "1. Đập, hồ chứa nước quan trọng đặc biệt có chiều cao đập từ 100 m trở lên hoặc hồ chứa dung tích toàn bộ từ 1.000.000.000 m³ trở lên.",
                    "2. Đập, hồ chứa nước lớn có chiều cao đập từ 15 m đến dưới 100 m hoặc hồ chứa dung tích từ 3.000.000 m³ đến dưới 1.000.000.000 m³.",
                    "3. Đập, hồ chứa nước vừa có chiều cao từ 10 m đến dưới 15 m hoặc dung tích từ 500.000 m³ đến dưới 3.000.000 m³; đập nhỏ có chiều cao dưới 10 m và dung tích dưới 500.000 m³. Danh mục đập, hồ chứa nước được cập nhật đồng bộ theo NĐ 40/2026/NĐ-CP và NĐ 402/2026/NĐ-CP.",
                ],
            },
            {
                "so": "18",
                "ten": "Kiểm định an toàn đập, hồ chứa nước và phân cấp thẩm quyền (Hợp nhất NĐ 402/2026)",
                "chuong": "III",
                "chuong_ten": "QUẢN LÝ AN TOÀN ĐẬP, HỒ CHỨA NƯỚC TRONG GIAI ĐOẠN KHAI THÁC",
                "trang": 11,
                "noi_dung": [
                    "1. Đập, hồ chứa nước lớn phải kiểm định an toàn đập định kỳ không quá 05 năm một lần; đập, hồ chứa nước vừa không quá 07 năm một lần; đồng bộ yêu cầu bản đồ ngập lụt vùng hạ du và phương án ứng phó tình huống khẩn cấp theo NĐ 200/2025/NĐ-CP về Phòng thủ dân sự và NĐ 402/2026/NĐ-CP (hiệu lực 20/12/2026).",
                    "2. Bộ Nông nghiệp và Môi trường, Bộ Công Thương và Ủy ban nhân dân cấp tỉnh, cấp xã (mô hình chính quyền địa phương 02 cấp) tổ chức quản lý nhà nước, kiểm tra, phê duyệt phương án bảo vệ đập và ứng phó thiên tai theo phân cấp mới tại 118/2026/VBHN-NĐ-BNNMT.",
                ],
            },
        ],
        "luat-47-2026-qh16": [
            {
                "so": "12",
                "ten": "Sở hữu đất đai (Luật Đất đai 2026)",
                "chuong": "I",
                "chuong_ten": "QUY ĐỊNH CHUNG",
                "trang": 4,
                "noi_dung": [
                    "Đất đai thuộc sở hữu toàn dân do Nhà nước đại diện chủ sở hữu và thống nhất quản lý. Nhà nước trao quyền sử dụng đất cho người sử dụng đất theo quy định của Luật Đất đai 47/2026/QH16 (tinh gọn 13 Chương, 112 Điều).",
                ],
            },
            {
                "so": "108",
                "ten": "Hiệu lực thi hành và sửa đổi quy định liên quan",
                "chuong": "XIII",
                "chuong_ten": "ĐIỀU KHOẢN THI HÀNH",
                "trang": 52,
                "noi_dung": [
                    "1. Luật Đất đai số 47/2026/QH16 có hiệu lực thi hành từ ngày 01/07/2027, thay thế Luật Đất đai số 31/2024/QH15 (44/VBHN-VPQH).",
                    "2. Riêng Điều 108 (sửa đổi quy định liên quan công chứng, giao dịch) có hiệu lực sớm từ ngày 01/01/2027; quy định về Bảng giá đất và hệ số điều chỉnh giá đất chu kỳ mới áp dụng từ ngày 01/01/2028.",
                ],
            },
            {
                "so": "109",
                "ten": "Quy định chuyển tiếp về thu hồi đất, bồi thường, cấp Giấy chứng nhận và giá đất",
                "chuong": "XIII",
                "chuong_ten": "ĐIỀU KHOẢN THI HÀNH",
                "trang": 53,
                "noi_dung": [
                    "1. Hồ sơ thu hồi đất, bồi thường, hỗ trợ, tái định cư, giao đất, cho thuê đất, đăng ký cấp Giấy chứng nhận đã được tiếp nhận hợp lệ trước ngày 01/07/2027 tiếp tục giải quyết theo Luật Đất đai 31/2024/QH15 (44/VBHN-VPQH) trừ trường hợp áp dụng Luật 47/2026/QH16 có lợi hơn cho người sử dụng đất.",
                    "2. Bảng giá đất năm 2026–2027 tiếp tục được áp dụng đến hết ngày 31/12/2027 trước khi chuyển sang Bảng giá đất chu kỳ mới từ ngày 01/01/2028.",
                ],
            },
        ],
        "vbhn-44-2026-vpqh": [
            {
                "so": "12",
                "ten": "Sở hữu đất đai",
                "chuong": "I",
                "chuong_ten": "QUY ĐỊNH CHUNG",
                "trang": 5,
                "noi_dung": [
                    "Đất đai thuộc sở hữu toàn dân do Nhà nước đại diện chủ sở hữu và thống nhất quản lý. Nhà nước trao quyền sử dụng đất cho người sử dụng đất theo quy định của Luật Đất đai.",
                ],
            },
            {
                "so": "60",
                "ten": "Nguyên tắc lập quy hoạch, kế hoạch sử dụng đất",
                "chuong": "V",
                "chuong_ten": "QUY HOẠCH, KẾ HOẠCH SỬ DỤNG ĐẤT",
                "trang": 28,
                "noi_dung": [
                    "1. Bảo đảm tính đặc thù, liên kết vùng; bảo đảm cân bằng giữa nhu cầu sử dụng đất của các ngành, lĩnh vực (trong đó có đất công trình thủy lợi, đất trồng lúa) và địa phương.",
                    "2. Sử dụng đất tiết kiệm, hiệu quả; bảo vệ môi trường, thích ứng với biến đổi khí hậu và bảo đảm an ninh lương thực quốc gia.",
                ],
            },
            {
                "so": "79",
                "ten": "Thu hồi đất để phát triển kinh tế - xã hội vì lợi ích quốc gia, công cộng",
                "chuong": "VI",
                "chuong_ten": "THU HỒI ĐẤT, TRƯNG DỤNG ĐẤT",
                "trang": 39,
                "noi_dung": [
                    "Nhà nước thu hồi đất trong trường hợp thật cần thiết để thực hiện dự án phát triển kinh tế - xã hội vì lợi ích quốc gia, công cộng, trong đó bao gồm: xây dựng công trình thủy lợi (đê điều, kè, cống, đập, tràn xả lũ, hồ chứa nước, đường hầm thủy công, hệ thống cấp nước, thoát nước, tưới nước, tiêu nước kể cả hành lang bảo vệ công trình thủy lợi mà phải sử dụng đất).",
                ],
            },
            {
                "so": "121",
                "ten": "Chuyển mục đích sử dụng đất",
                "chuong": "IX",
                "chuong_ten": "GIAO ĐẤT, CHO THUÊ ĐẤT, CHUYỂN MỤC ĐÍCH SỬ DỤNG ĐẤT",
                "trang": 64,
                "noi_dung": [
                    "Các trường hợp chuyển mục đích sử dụng đất phải được cơ quan nhà nước có thẩm quyền cho phép gồm: chuyển đất trồng lúa, đất rừng đặc dụng, đất rừng phòng hộ, đất rừng sản xuất sang loại đất khác; chuyển đất nông nghiệp sang đất phi nông nghiệp; chuyển đất phi nông nghiệp không phải đất ở sang đất ở...",
                ],
            },
            {
                "so": "135",
                "ten": "Nguyên tắc cấp Giấy chứng nhận quyền sử dụng đất, quyền sở hữu tài sản gắn liền với đất",
                "chuong": "X",
                "chuong_ten": "ĐĂNG KÝ ĐẤT ĐAI, CẤP GIẤY CHỨNG NHẬN",
                "trang": 72,
                "noi_dung": [
                    "Giấy chứng nhận quyền sử dụng đất, quyền sở hữu tài sản gắn liền với đất được cấp theo từng thửa đất cho người có quyền sử dụng đất, chủ sở hữu tài sản gắn liền với đất có nhu cầu và đủ điều kiện theo quy định của Luật Đất đai.",
                ],
            },
            {
                "so": "159",
                "ten": "Bảng giá đất",
                "chuong": "XI",
                "chuong_ten": "TÀI CHÍNH VỀ ĐẤT ĐAI, GIÁ ĐẤT",
                "trang": 85,
                "noi_dung": [
                    "1. Bảng giá đất được xây dựng theo khu vực, vị trí; đối với khu vực có bản đồ địa chính số và cơ sở dữ liệu giá đất thì xây dựng bảng giá đất đến từng thửa đất trên cơ sở vùng giá trị, thửa đất chuẩn.",
                    "2. Ủy ban nhân dân cấp tỉnh xây dựng, trình Hội đồng nhân dân cùng cấp quyết định bảng giá đất lần đầu để công bố và áp dụng từ ngày 01/01/2026; hằng năm trình HĐND cấp tỉnh quyết định điều chỉnh, sửa đổi, bổ sung bảng giá đất để công bố và áp dụng từ ngày 01 tháng 01 của năm tiếp theo.",
                ],
            },
        ],
    }

    index = []
    for doc_key, arr in by_doc.items():
        for a in arr:
            index.append({
                "doc_key": doc_key,
                "so": a["so"],
                "ten": a["ten"],
                "chuong": a.get("chuong", ""),
                "search": unaccent(f"dieu {a['so']} {a['ten']} " + " ".join(a["noi_dung"])),
            })
    return {"by_doc": by_doc, "index": index}


def build_forms_bundle() -> list[dict[str, Any]]:
    """Danh mục biểu mẫu chuẩn hóa cho Đất đai & Thủy lợi (trỏ đúng docid & PDF ký số vanban.chinhphu.vn)."""
    return [
        {
            "k": "nd-40-2023-nd-cp",
            "so_vb": "40/2023/NĐ-CP",
            "pillar": "thuy-loi",
            "ngay_hieu_luc": "2023-08-15",
            "het_hieu_luc": "",
            "phu_luc": "Phụ lục III",
            "phu_luc_ten": "CẤP PHÉP HOẠT ĐỘNG TRONG PHẠM VI BẢO VỆ CÔNG TRÌNH THỦY LỢI",
            "loai": "Mẫu",
            "so": "01",
            "ten": "Đơn đề nghị cấp giấy phép hoạt động trong phạm vi bảo vệ công trình thủy lợi",
            "trang_tu": 1,
            "trang_den": 2,
            "pdf": "https://datafiles.chinhphu.vn/cpp/files/vbpq/2023/6/40-cp.signed.pdf",
            "url": "https://vanban.chinhphu.vn/?pageid=27160&docid=208139",
            "trich": "Đơn đề nghị cấp/gia hạn/điều chỉnh giấy phép xây dựng, khoan đào, xả thải, bến bãi trong phạm vi bảo vệ công trình thủy lợi theo Điều 44 Luật Thủy lợi & NĐ 40/2023/NĐ-CP.",
        },
        {
            "k": "nd-40-2023-nd-cp",
            "so_vb": "40/2023/NĐ-CP",
            "pillar": "thuy-loi",
            "ngay_hieu_luc": "2023-08-15",
            "het_hieu_luc": "",
            "phu_luc": "Phụ lục III",
            "phu_luc_ten": "CẤP PHÉP HOẠT ĐỘNG TRONG PHẠM VI BẢO VỆ CÔNG TRÌNH THỦY LỢI",
            "loai": "Mẫu",
            "so": "02",
            "ten": "Giấy phép hoạt động trong phạm vi bảo vệ công trình thủy lợi",
            "trang_tu": 3,
            "trang_den": 4,
            "pdf": "https://datafiles.chinhphu.vn/cpp/files/vbpq/2023/6/40-cp.signed.pdf",
            "url": "https://vanban.chinhphu.vn/?pageid=27160&docid=208139",
            "trich": "Mẫu Giấy phép do Bộ NN&MT hoặc UBND cấp tỉnh cấp cho tổ chức/cá nhân hoạt động trong vùng phụ cận công trình thủy lợi.",
        },
        {
            "k": "nd-114-2018-nd-cp",
            "so_vb": "114/2018/NĐ-CP",
            "pillar": "thuy-loi",
            "ngay_hieu_luc": "2018-09-04",
            "het_hieu_luc": "",
            "phu_luc": "Phụ lục II",
            "phu_luc_ten": "QUẢN LÝ AN TOÀN ĐẬP, HỒ CHỨA NƯỚC",
            "loai": "Mẫu",
            "so": "01",
            "ten": "Tờ khai đăng ký an toàn đập, hồ chứa nước",
            "trang_tu": 1,
            "trang_den": 3,
            "pdf": "https://datafiles.chinhphu.vn/cpp/files/vbpq/2018/09/114-2018-nd-cp.signed.pdf",
            "url": "https://vanban.chinhphu.vn/?pageid=27160&docid=194684",
            "trich": "Tờ khai thông số kỹ thuật đập, dung tích hồ chứa, tràn xả lũ, cống lấy nước và đơn vị quản lý khai thác gửi Sở NN&MT.",
        },
        {
            "k": "nd-114-2018-nd-cp",
            "so_vb": "114/2018/NĐ-CP",
            "pillar": "thuy-loi",
            "ngay_hieu_luc": "2018-09-04",
            "het_hieu_luc": "",
            "phu_luc": "Phụ lục III",
            "phu_luc_ten": "QUẢN LÝ AN TOÀN ĐẬP, HỒ CHỨA NƯỚC",
            "loai": "Mẫu",
            "so": "02",
            "ten": "Báo cáo hiện trạng an toàn đập, hồ chứa nước trước mùa mưa lũ",
            "trang_tu": 1,
            "trang_den": 4,
            "pdf": "https://datafiles.chinhphu.vn/cpp/files/vbpq/2018/09/114-2018-nd-cp.signed.pdf",
            "url": "https://vanban.chinhphu.vn/?pageid=27160&docid=194684",
            "trich": "Báo cáo kiểm tra thân đập, thấm, cửa van, thiết bị quan trắc và kiến nghị sửa chữa trước mùa lũ hằng năm.",
        },
        {
            "k": "nd-115-2026-nd-cp",
            "so_vb": "115/2026/NĐ-CP",
            "pillar": "thuy-loi",
            "ngay_hieu_luc": "2026-04-02",
            "het_hieu_luc": "",
            "phu_luc": "Phụ lục",
            "phu_luc_ten": "HỖ TRỢ PHÒNG, CHỐNG HẠN HÁN, THIẾU NƯỚC, XÂM NHẬP MẶN, NGẬP LỤT, ÚNG",
            "loai": "Mẫu",
            "so": "01",
            "ten": "Biên bản thống kê nhu cầu kinh phí và xác định nhiệm vụ xử lý công trình thủy lợi phòng, chống hạn hán, thiếu nước, xâm nhập mặn, ngập lụt, úng",
            "trang_tu": 22,
            "trang_den": 23,
            "pdf": "https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/4/115-ndcp.signed.pdf",
            "url": "https://vanban.chinhphu.vn/?pageid=27160&docid=217692",
            "trich": "Mẫu biên bản chính thức kèm NĐ 115/2026/NĐ-CP (thay thế NĐ 96/2018/NĐ-CP) gồm chữ ký Bộ/Sở NN&MT, Sở Tài chính và chính quyền cấp xã/tổ chức khai thác CTTL.",
        },
        {
            "k": "tt-05-2018-tt-bnnptnt",
            "so_vb": "05/2018/TT-BNNPTNT",
            "pillar": "thuy-loi",
            "ngay_hieu_luc": "2018-07-01",
            "het_hieu_luc": "",
            "phu_luc": "Phụ lục",
            "phu_luc_ten": "CẮM MỐC CHỈ GIỚI & THỦY LỢI NỘI ĐỒNG",
            "loai": "Mẫu",
            "so": "01",
            "ten": "Biên bản bàn giao mốc chỉ giới phạm vi bảo vệ công trình thủy lợi",
            "trang_tu": 1,
            "trang_den": 2,
            "pdf": "https://datafiles.chinhphu.vn/cpp/files/vbpq/2018/08/05-bnnptnt.signed.pdf",
            "url": "https://vanban.chinhphu.vn/?pageid=27160&docid=194361",
            "trich": "Biên bản bàn giao mốc chỉ giới ngoài thực địa giữa chủ đầu tư/đơn vị khai thác và UBND cấp xã.",
        },
        {
            "k": "nd-101-2024",
            "so_vb": "101/2024/NĐ-CP",
            "pillar": "dat-dai",
            "ngay_hieu_luc": "2024-08-01",
            "het_hieu_luc": "",
            "phu_luc": "Mẫu 04/ĐK",
            "phu_luc_ten": "ĐĂNG KÝ ĐẤT ĐAI & CẤP GIẤY CHỨNG NHẬN",
            "loai": "Mẫu",
            "so": "04/ĐK",
            "ten": "Đơn đăng ký đất đai, tài sản gắn liền với đất (Cấp Sổ đỏ lần đầu)",
            "trang_tu": 1,
            "trang_den": 3,
            "pdf": "https://datafiles.chinhphu.vn/cpp/files/vbpq/2024/7/101-nd.signed.pdf",
            "url": "https://vanban.chinhphu.vn/?pageid=27160&docid=210791",
            "trich": "Mẫu đơn đăng ký đất đai, tài sản gắn liền với đất dùng cho hộ gia đình, cá nhân, tổ chức đề nghị cấp Giấy chứng nhận quyền sử dụng đất.",
        },
        {
            "k": "nd-101-2024",
            "so_vb": "101/2024/NĐ-CP",
            "pillar": "dat-dai",
            "ngay_hieu_luc": "2024-08-01",
            "het_hieu_luc": "",
            "phu_luc": "Mẫu 11/ĐK",
            "phu_luc_ten": "ĐĂNG KÝ BIẾN ĐỘNG ĐẤT ĐAI",
            "loai": "Mẫu",
            "so": "11/ĐK",
            "ten": "Đơn đăng ký biến động đất đai, tài sản gắn liền với đất",
            "trang_tu": 1,
            "trang_den": 2,
            "pdf": "https://datafiles.chinhphu.vn/cpp/files/vbpq/2024/7/101-nd.signed.pdf",
            "url": "https://vanban.chinhphu.vn/?pageid=27160&docid=210791",
            "trich": "Dùng cho chuyển nhượng, tặng cho, thừa kế, tách thửa, hợp thửa, thay đổi thông tin trên Giấy chứng nhận.",
        },
        {
            "k": "nd-102-2024",
            "so_vb": "102/2024/NĐ-CP",
            "pillar": "dat-dai",
            "ngay_hieu_luc": "2024-08-01",
            "het_hieu_luc": "",
            "phu_luc": "Mẫu 02c",
            "phu_luc_ten": "GIAO ĐẤT, CHO THUÊ ĐẤT, CHUYỂN MỤC ĐÍCH",
            "loai": "Mẫu",
            "so": "02c",
            "ten": "Đơn xin giao đất / cho thuê đất / chuyển mục đích sử dụng đất",
            "trang_tu": 1,
            "trang_den": 2,
            "pdf": "https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/10/pl.pdf",
            "url": "https://vanban.chinhphu.vn/?pageid=27160&docid=210795",
            "trich": "Mẫu đơn áp dụng khi xin giao đất, thuê đất hoặc xin phép chuyển mục đích sử dụng đất theo Luật Đất đai.",
        },
        {
            "k": "nd-88-2024",
            "so_vb": "88/2024/NĐ-CP",
            "pillar": "dat-dai",
            "ngay_hieu_luc": "2024-08-01",
            "het_hieu_luc": "",
            "phu_luc": "Phụ lục",
            "phu_luc_ten": "THU HỒI ĐẤT, BỒI THƯỜNG, HỖ TRỢ, TÁI ĐỊNH CƯ",
            "loai": "Mẫu",
            "so": "01/BT",
            "ten": "Bảng tổng hợp Phương án bồi thường, hỗ trợ, tái định cư khi Nhà nước thu hồi đất",
            "trang_tu": 1,
            "trang_den": 4,
            "pdf": "https://datafiles.chinhphu.vn/cpp/files/vbpq/2024/7/88nd.signed.pdf",
            "url": "https://vanban.chinhphu.vn/?pageid=27160&docid=210658",
            "trich": "Mẫu phương án tính toán chi tiết giá trị bồi thường đất, tài sản, cây trồng và suất tái định cư cho từng hộ bị thu hồi đất.",
        },
    ]


def load_existing_master() -> dict[str, Any] | None:
    if not HANDBOOK_JS.exists():
        return None
    raw = HANDBOOK_JS.read_text(encoding="utf-8")
    prefix = "window.HANDBOOK_MASTER = "
    idx = raw.find(prefix)
    if idx < 0:
        return None
    json_str = raw[idx + len(prefix):].strip()
    if json_str.endswith(";"):
        json_str = json_str[:-1]
    return json.loads(json_str)


def recompute_stats(master: dict[str, Any], articles: dict[str, Any] | None = None, forms: list[Any] | None = None) -> None:
    docs = master.get("docs", [])
    by_pillar = {"dat-dai": 0, "thuy-loi": 0}
    verified_cp = 0
    multi = 0
    vbhn = 0
    new2026 = 0
    newly = 0
    for d in docs:
        p = d.get("pillar", "dat-dai")
        by_pillar[p] = by_pillar.get(p, 0) + 1
        if d.get("xac_minh") in ("chinh_thuc_cp", "chinh_thuc_pdf_goc"):
            verified_cp += 1
        else:
            multi += 1
        if d.get("is_consolidated") or d.get("loai") == "Văn bản hợp nhất":
            vbhn += 1
        if d.get("is_new_2026"):
            new2026 += 1
        if d.get("is_new_added_to_site"):
            newly += 1

    total_articles = len(articles.get("index", [])) if articles else master.get("stats", {}).get("total_articles", 0)
    total_forms = len(forms) if forms is not None else master.get("stats", {}).get("total_forms", 0)

    master["stats"] = {
        "total_docs": len(docs),
        "verified_cp_docs": verified_cp,
        "multi_source_docs": multi,
        "consolidated_docs": vbhn,
        "new_2026_docs": new2026,
        "newly_added_vs_old_site": newly,
        "total_articles": total_articles,
        "total_forms": total_forms,
        "by_pillar": by_pillar,
    }


def write_bundles(master: dict[str, Any], articles: dict[str, Any] | None = None, forms: list[Any] | None = None) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    now_str = dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    master["meta"]["built_at"] = now_str
    master["meta"]["ref_date"] = dt.date.today().isoformat()
    # Luôn sắp xếp văn bản mới ban hành lên đầu (giảm dần theo ngày ban hành -> hiệu lực -> docid)
    master["docs"] = sorted(
        master.get("docs") or [],
        key=lambda d: (
            str(d.get("ngay_ban_hanh") or d.get("ngay_hieu_luc") or ""),
            str(d.get("ngay_hieu_luc") or ""),
            int(d.get("docid") or 0),
        ),
        reverse=True,
    )
    recompute_stats(master, articles, forms)

    HANDBOOK_JS.write_text(
        "window.HANDBOOK_MASTER = " + json.dumps(master, ensure_ascii=False) + ";\n",
        encoding="utf-8",
    )
    if articles is not None:
        ARTICLES_JS.write_text(
            "window.HANDBOOK_ARTICLES = " + json.dumps(articles, ensure_ascii=False) + ";\n",
            encoding="utf-8",
        )
    if forms is not None:
        FORMS_JS.write_text(
            "window.HANDBOOK_FORMS = " + json.dumps(forms, ensure_ascii=False) + ";\n",
            encoding="utf-8",
        )


def build_initial_master() -> dict[str, Any]:
    docs: list[dict[str, Any]] = []
    seen_so: set[str] = set()
    replacement_matrix: list[dict[str, Any]] = []

    # 1. Nạp 29 văn bản Đất đai đã xác minh (phân nhóm lại vào 6 nhóm Đất đai mới)
    if SEED_DATDAI_JSON.exists():
        seed = json.loads(SEED_DATDAI_JSON.read_text(encoding="utf-8"))
        for d in seed.get("docs", []):
            _, new_grp = classify_doc(f"{d.get('so','')} {d.get('ten_ngan','')} {d.get('trich_yeu','')} {d.get('tom_tat','')}", "dat-dai")
            d["pillar"] = "dat-dai"
            d["group"] = new_grp
            docs.append(d)
            if d.get("so"):
                seen_so.add(unaccent(d["so"]))
        replacement_matrix.extend(seed.get("replacement_matrix", []))

    # 2. Nạp hệ thống văn bản nền tảng Thủy lợi
    for raw in CORE_THUYLOI_DOCS:
        so_norm = unaccent(raw.get("so", ""))
        if so_norm in seen_so:
            continue
        seen_so.add(so_norm)
        item = {
            "ghi_chu": "",
            "chuyen_tiep": "",
            "tu_khoa": unaccent(f"{raw.get('so','')} {raw.get('ten_ngan','')} {raw.get('trich_yeu','')} {raw.get('tom_tat','')}"),
            "is_consolidated": False,
            "is_new_2026": False,
            "is_new_added_to_site": False,
            "quan_he": [],
            "bi_sua_doi_boi": [],
            "bi_thay_the_boi": [],
            "bi_bai_bo_mot_phan": [],
            "duoc_hop_nhat_tai": "",
            "so_dieu": 0,
            "co_toan_van": False,
            "nguon": f"https://vanban.chinhphu.vn/?pageid=27160&docid={raw['docid']}" if raw.get("docid") else "https://vanban.chinhphu.vn/he-thong-van-ban",
            "search_q": raw.get("so", ""),
        }
        item.update(raw)
        docs.append(item)

    # Bổ sung ma trận sửa đổi / thay thế Thủy lợi
    replacement_matrix.extend([
        {
            "pillar": "thuy-loi",
            "loai": "Thay thế toàn bộ",
            "new_so": "115/2026/NĐ-CP",
            "new_key": "nd-115-2026-nd-cp",
            "effective": "2026-04-02",
            "old_so": "96/2018/NĐ-CP",
            "old_until": "2026-04-01",
            "note": "Thay thế toàn bộ NĐ 96/2018/NĐ-CP về giá sản phẩm, dịch vụ thủy lợi & hỗ trợ thủy lợi phí (Điều 31); chuyển tiếp lệnh chi tiền năm 2026 đến hết năm tài chính 2026 (Khoản 2 Điều 30).",
        },
        {
            "pillar": "thuy-loi",
            "loai": "Sửa đổi, bổ sung",
            "new_so": "40/2023/NĐ-CP",
            "new_key": "nd-40-2023-nd-cp",
            "effective": "2023-08-15",
            "old_so": "67/2018/NĐ-CP",
            "old_until": "Sửa đổi một phần",
            "note": "Sửa đổi điều kiện năng lực quản lý khai thác & thủ tục cấp phép hoạt động trong phạm vi bảo vệ công trình thủy lợi.",
        },
        {
            "pillar": "thuy-loi",
            "loai": "Thay thế",
            "new_so": "03/2022/NĐ-CP",
            "new_key": "nd-03-2022-nd-cp",
            "effective": "2022-01-06",
            "old_so": "104/2017/NĐ-CP",
            "old_until": "2022-01-05",
            "note": "Thay thế toàn bộ quy định xử phạt VPHC lĩnh vực phòng, chống thiên tai; thủy lợi; đê điều.",
        },
    ])

    lineage_chains = [
        {
            "pillar": "dat-dai",
            "title": "Mạch Luật Đất đai 2024 → Luật Đất đai 2026 & Bảng giá đất",
            "nodes": [
                {"so": "31/2024/QH15", "label": "Luật Đất đai 2024", "key": "luat-31-2024-qh15"},
                {"so": "44/VBHN-VPQH", "label": "VBHN Luật Đất đai 2024", "key": "vbhn-44-2026-vpqh"},
                {"so": "47/2026/QH16", "label": "Luật Đất đai 2026 (HL 01/07/2027)", "key": "luat-47-2026-qh16"},
            ],
        },
        {
            "pillar": "thuy-loi",
            "title": "Mạch Luật Thủy lợi → NĐ hướng dẫn & Hành lang bảo vệ",
            "nodes": [
                {"so": "08/2017/QH14", "label": "Luật Thủy lợi 2017", "key": "luat-08-2017-qh14"},
                {"so": "67/2018/NĐ-CP", "label": "NĐ hướng dẫn chi tiết", "key": "nd-67-2018-nd-cp"},
                {"so": "40/2023/NĐ-CP", "label": "NĐ sửa đổi, bổ sung NĐ 67", "key": "nd-40-2023-nd-cp"},
                {"so": "05/2018/TT-BNNPTNT", "label": "TT cắm mốc & Thủy lợi nội đồng", "key": "tt-05-2018-tt-bnnptnt"},
            ],
        },
        {
            "pillar": "thuy-loi",
            "title": "Mạch Dịch vụ thủy lợi (NĐ 96 → NĐ 115/2026), An toàn đập & Xử phạt VPHC",
            "nodes": [
                {"so": "96/2018/NĐ-CP", "label": "Giá DV thủy lợi cũ (Hết HL 02/04/2026)", "key": "nd-96-2018-nd-cp"},
                {"so": "115/2026/NĐ-CP", "label": "Giá & Hỗ trợ DV thủy lợi (Hiện hành)", "key": "nd-115-2026-nd-cp"},
                {"so": "114/2018/NĐ-CP", "label": "Quản lý an toàn đập, hồ chứa", "key": "nd-114-2018-nd-cp"},
                {"so": "77/2018/NĐ-CP", "label": "Hỗ trợ thủy lợi nhỏ, nội đồng", "key": "nd-77-2018-nd-cp"},
                {"so": "03/2022/NĐ-CP", "label": "Xử phạt VPHC Thủy lợi & Đê điều", "key": "nd-03-2022-nd-cp"},
            ],
        },
    ]

    timeline = [
        {"date": "2026-04-02", "title": "Nghị định 115/2026/NĐ-CP có hiệu lực — Thay thế NĐ 96/2018/NĐ-CP về giá dịch vụ thủy lợi", "pillar": "thuy-loi", "tag": "Thay thế NĐ 96"},
        {"date": "2026-12-21", "title": "Mốc hiện tại — Đang áp dụng Luật Thủy lợi 08/2017, NĐ 115/2026 & Luật Đất đai 31/2024", "pillar": "dat-dai", "tag": "Hiện tại"},
        {"date": "2027-01-01", "title": "Áp dụng Bảng giá đất điều chỉnh năm 2027 & các Nghị định chuyển tiếp", "pillar": "dat-dai", "tag": "Mốc chuyển tiếp", "urgent": True},
        {"date": "2027-07-01", "title": "Luật Đất đai 2026 (47/2026/QH16) có hiệu lực thi hành", "pillar": "dat-dai", "tag": "Luật mới", "urgent": True},
        {"date": "2028-01-01", "title": "Áp dụng Bảng giá đất chu kỳ mới theo Luật Đất đai 2026", "pillar": "dat-dai", "tag": "Bảng giá đất"},
    ]

    return {
        "meta": {
            "title": "Sổ tay Pháp luật Đất đai & Thủy lợi",
            "edition": "ẤN BẢN CHUẨN HÓA 2026–2027 · TỰ ĐỘNG CẬP NHẬT",
            "ref_date": dt.date.today().isoformat(),
            "built_at": dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "brand": BRAND_CONFIG,
        },
        "stats": {},
        "pillars": PILLARS,
        "groups": GROUPS,
        "docs": docs,
        "lineage_chains": lineage_chains,
        "replacement_matrix": replacement_matrix,
        "timeline": timeline,
        "case_topics": build_case_topics(),
        "core_facts": build_core_facts(),
        "check_9_steps": [
            "1. Xác định đúng mốc ngày nộp/giải quyết hồ sơ trên thanh Thời gian hiệu lực.",
            "2. Kiểm tra hiệu lực văn bản trên Cổng Chính phủ (vanban.chinhphu.vn) và Văn bản hợp nhất.",
            "3. Đối chiếu đồng thời 2 trụ cột Đất đai và Thủy lợi khi dự án có hành lang bảo vệ công trình thủy lợi.",
            "4. Xác định cấp công trình thủy lợi (Đặc biệt / I / II / III / IV) để áp đúng phạm vi vùng phụ cận Điều 40.",
            "5. Kiểm tra giấy phép hoạt động trong phạm vi bảo vệ công trình thủy lợi trước khi xây dựng/chuyển mục đích.",
            "6. Tra cứu Bảng giá đất hiện hành và Quyết định giá dịch vụ thủy lợi cụ thể của UBND cấp tỉnh.",
            "7. Kiểm tra quy hoạch sử dụng đất, quy hoạch thủy lợi và kế hoạch sử dụng đất hằng năm.",
            "8. Đối chiếu đúng bộ biểu mẫu chuẩn hóa theo Nghị định 40/2023, 114/2018, 101/2024, 102/2024.",
            "9. Lưu vết hồ sơ chuyển tiếp vào Bảng 8 cột và xuất Excel để theo dõi thời hạn giải quyết.",
        ],
        "local_checklist": [
            "1. Bảng giá đất hiện hành do HĐND/UBND cấp tỉnh ban hành hằng năm.",
            "2. Quyết định giá cụ thể sản phẩm, dịch vụ công ích thủy lợi của UBND cấp tỉnh.",
            "3. Quy định cụ thể phạm vi vùng phụ cận công trình thủy lợi khác trên địa bàn tỉnh.",
            "4. Quyết định phân cấp quản lý, khai thác công trình thủy lợi trên địa bàn tỉnh.",
            "5. Quy định hạn mức giao đất, hạn mức công nhận đất ở và điều kiện tách/hợp thửa của tỉnh.",
            "6. Đơn giá bồi thường cây trồng, vật nuôi và tài sản gắn liền với đất khi thu hồi đất.",
            "7. Quy hoạch sử dụng đất & Kế hoạch sử dụng đất hằng năm đã được phê duyệt.",
            "8. Quy trình vận hành hồ chứa nước và bản đồ ngập lụt hạ du được cấp có thẩm quyền duyệt.",
            "9. Danh mục đập, hồ chứa nước hư hỏng, xuống cấp cần ưu tiên sửa chữa trước mùa lũ.",
            "10. Quyết định công bố thủ tục hành chính chuẩn hóa lĩnh vực Đất đai & Thủy lợi của UBND tỉnh.",
        ],
        "radar_status": {
            "last_checked": "",
            "last_new_candidates": [],
            "history": [],
        },
    }


def run_radar_scan(sync: bool = False, limit_per_kw: int = 8) -> dict[str, Any]:
    master = load_existing_master() or build_initial_master()
    existing_docids = {d.get("docid") for d in master["docs"] if d.get("docid")}
    existing_so = {unaccent(d.get("so", "")) for d in master["docs"] if d.get("so")}

    checked_at = dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    new_candidates: list[dict[str, Any]] = []
    seen_scan: set[int] = set()

    for kw, hint_pillar in SEARCH_KEYWORDS:
        try:
            docids = search_chinhphu_docids(kw, max_ids=limit_per_kw)
        except Exception as exc:
            print(f"[warn] search '{kw}' failed: {exc}", file=sys.stderr)
            continue

        for docid in docids:
            if docid in existing_docids or docid in seen_scan:
                continue
            seen_scan.add(docid)
            try:
                det = fetch_chinhphu_detail(docid)
            except Exception as exc:
                print(f"[warn] detail docid={docid} failed: {exc}", file=sys.stderr)
                continue
            if not det:
                continue
            so_norm = unaccent(det.get("so_ky_hieu", ""))
            if so_norm and so_norm in existing_so:
                continue

            # Lọc chỉ giữ văn bản thực sự liên quan Đất đai hoặc Thủy lợi / Hồ đập
            blob = unaccent(f"{det.get('so_ky_hieu','')} {det.get('trich_yeu','')}")
            if not any(
                k in blob
                for k in [
                    "thuy loi", "dap", "ho chua", "lien ho", "de dieu", "tuoi tieu",
                    "thien tai", "phong thu dan su", "dat dai", "su dung dat", "gia dat",
                    "thu hoi dat", "giay chung nhan", "dia chinh", "boi thuong", "tai nguyen nuoc",
                ]
            ):
                continue

            rec = make_doc_record(det, hint_pillar=hint_pillar)
            det["pillar"] = rec["pillar"]
            det["group"] = rec["group"]
            det["synced_at"] = checked_at
            new_candidates.append(det)

            if sync:
                master["docs"].insert(0, rec)
                existing_docids.add(docid)
                if so_norm:
                    existing_so.add(so_norm)

    if sync:
        rs = master.setdefault("radar_status", {"last_checked": "", "last_new_candidates": [], "history": []})
        rs["last_checked"] = checked_at
        rs["last_new_candidates"] = new_candidates[:20]
        rs.setdefault("history", []).append({
            "at": checked_at,
            "year": str(dt.date.today().year),
            "mode": "sync",
            "new_found": len(new_candidates),
            "codes": [x["so_ky_hieu"] for x in new_candidates[:15]],
        })
        rs["history"] = rs["history"][-20:]
        write_bundles(master)

    return {
        "checked_at": checked_at,
        "year": str(dt.date.today().year),
        "mode": "sync" if sync else "check",
        "new_count": len(new_candidates),
        "total_docs": len(master["docs"]),
        "new_candidates": new_candidates,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Sổ tay Pháp luật Đất đai & Thủy lợi — Crawler & Builder")
    parser.add_argument("--init", action="store_true", help="Khởi tạo lại toàn bộ bundle nền + đồng bộ đợt đầu")
    parser.add_argument("--check", action="store_true", help="Quét kiểm tra văn bản mới (dry-run)")
    parser.add_argument("--sync", action="store_true", help="Quét và ghi trực tiếp văn bản mới vào bundle")
    parser.add_argument("--limit", type=int, default=6, help="Số docid tối đa mỗi từ khóa (mặc định: 6)")
    parser.add_argument("--json", action="store_true", help="In kết quả dạng JSON chuẩn cho API")
    args = parser.parse_args()

    if args.init:
        master = build_initial_master()
        articles = build_articles_bundle()
        forms = build_forms_bundle()
        write_bundles(master, articles, forms)
        report = run_radar_scan(sync=True, limit_per_kw=args.limit)
        if args.json:
            print(json.dumps(report, ensure_ascii=False))
        else:
            print(f"[OK] Init + Sync xong: tổng {report['total_docs']} văn bản (mới cào thêm: {report['new_count']}).")
        return 0

    if args.sync or args.check:
        report = run_radar_scan(sync=args.sync, limit_per_kw=args.limit)
        if args.json:
            print(json.dumps(report, ensure_ascii=False))
        else:
            print(f"[OK] Radar ({report['mode']}) lúc {report['checked_at']}: phát hiện {report['new_count']} văn bản mới (tổng {report['total_docs']}).")
        return 0

    parser.print_help()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

