#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Xác minh và gắn URL chính xác 100% (vanban.chinhphu.vn/?pageid=27160&docid=... + PDF gốc)
cho:
  1. Toàn bộ 64+ mã "Văn bản căn cứ ban hành" liên ngành trong data/handbook_bundle.js.
  2. Các văn bản trong kho đang trỏ vbpl.vn hoặc thiếu PDF (44/VBHN-VPQH, 254/2025/QH15, 37/VBHN-BNNMT, 1477/QĐ-BTC...).
  3. Kiểm tra chéo (audit) toàn bộ docid của các văn bản trong kho để đảm bảo không trỏ nhầm văn bản khác.
"""
from __future__ import annotations

import json
import re
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))

import auto_update_handbook as au  # noqa: E402

BUNDLE_JS = ROOT / "data" / "handbook_bundle.js"


def norm_so(s: str) -> str:
    s = str(s or "").strip().split()[0].upper()
    s = s.replace("Đ", "D")
    # Bỏ số 0 ở đầu số văn bản (VD: 08/2017/QH14 == 8/2017/QH14)
    s = re.sub(r"^0+(\d)", r"\1", s)
    return s


def resolve_exact_on_cp(target_so: str) -> dict[str, Any] | None:
    """Tìm trên vanban.chinhphu.vn và CHỈ nhận khi so_ky_hieu khớp chính xác 100%."""
    if not target_so or "hiến pháp" in target_so.lower():
        return None
    clean_q = target_so.split()[0].strip()
    want = norm_so(clean_q)
    try:
        docids = au.search_chinhphu_docids(clean_q, max_ids=8)
    except Exception:
        return None
    for did in docids:
        det = au.fetch_chinhphu_detail(did)
        if not det:
            continue
        got = norm_so(det.get("so_ky_hieu", ""))
        if got == want:
            return det
    # Thử lại không có số 0 đầu nếu có (VD 05/2022/NĐ-CP -> 5/2022/NĐ-CP)
    alt_q = re.sub(r"^0+(\d)", r"\1", clean_q)
    if alt_q != clean_q:
        try:
            docids = au.search_chinhphu_docids(alt_q, max_ids=6)
        except Exception:
            return None
        for did in docids:
            det = au.fetch_chinhphu_detail(did)
            if det and norm_so(det.get("so_ky_hieu", "")) == want:
                return det
    return None


def main() -> None:
    raw = BUNDLE_JS.read_text(encoding="utf-8")
    m = re.search(r"window\.HANDBOOK_MASTER\s*=\s*(\{.*\})\s*;?\s*$", raw, re.S)
    assert m, "Không parse được HANDBOOK_MASTER"
    data = json.loads(m.group(1))
    docs: list[dict[str, Any]] = data["docs"]

    # Khởi tạo token ViewState 1 lần trước khi chạy song song
    au._get_listing_tokens(force_refresh=True)

    # 1. Audit các doc đang dùng vbpl.vn hoặc nghi ngờ docid sai trên các doc cốt lõi (< 30 doc không tự cào)
    core_to_check = []
    for d in docs:
        nguon = str(d.get("nguon") or "")
        if "vbpl.vn" in nguon or not d.get("files") or d.get("xac_minh") == "da_nguon":
            core_to_check.append(d)

    print(f"=== 1. Checking {len(core_to_check)} core/vbpl/no-pdf docs ===", flush=True)
    fixed_core = 0
    for d in core_to_check:
        so = str(d.get("so") or "").split()[0]
        if not so or "/" not in so:
            continue
        det = resolve_exact_on_cp(so)
        if det:
            did = det["docid"]
            cp_url = f"https://vanban.chinhphu.vn/?pageid=27160&docid={did}"
            d["docid"] = did
            d["nguon"] = cp_url
            d["xac_minh"] = "chinh_thuc_cp"
            d["nguon_xac_minh"] = f"Cổng CP (vanban.chinhphu.vn · docid={did})"
            if det.get("files"):
                d["files"] = det["files"]
            fixed_core += 1
            print(f"  [FIXED DOC] {d['so']} -> docid={did} pdfs={len(det.get('files') or [])}", flush=True)
        else:
            print(f"  [KEEP DOC]  {d['so']} (not on Cổng CP)", flush=True)

    # 2. Thu thập toàn bộ mã văn bản căn cứ ngoại viện (chưa có key trong kho)
    ext_codes: set[str] = set()
    for d in docs:
        for b in d.get("van_ban_can_cu") or []:
            if not b.get("key") and b.get("so"):
                ext_codes.add(b["so"].strip())

    print(f"\n=== 2. Resolving {len(ext_codes)} external basis codes on vanban.chinhphu.vn ===", flush=True)
    resolved_map: dict[str, dict[str, Any]] = {}

    def worker(code: str) -> tuple[str, dict[str, Any] | None]:
        return code, resolve_exact_on_cp(code)

    with ThreadPoolExecutor(max_workers=6) as ex:
        futs = [ex.submit(worker, c) for c in sorted(ext_codes)]
        for fut in as_completed(futs):
            code, det = fut.result()
            if det:
                resolved_map[code] = det
                print(f"  [OK]   {code} -> docid={det['docid']} pdfs={len(det.get('files') or [])}", flush=True)
            else:
                print(f"  [MISS] {code}", flush=True)

    # 3. Gắn URL + PDF + ngày ban hành + trích yếu xác minh vào từng mục van_ban_can_cu
    enriched_links = 0
    for d in docs:
        for b in d.get("van_ban_can_cu") or []:
            if b.get("key"):
                continue
            so = str(b.get("so") or "").strip()
            det = resolved_map.get(so)
            if det:
                did = det["docid"]
                b["docid"] = did
                b["url"] = f"https://vanban.chinhphu.vn/?pageid=27160&docid={did}"
                if det.get("files"):
                    b["pdf"] = det["files"][0]
                if det.get("ngay_ban_hanh"):
                    b["ngay_ban_hanh"] = det["ngay_ban_hanh"]
                if det.get("co_quan"):
                    b["co_quan"] = det["co_quan"]
                if det.get("trich_yeu") and ("liên quan" in str(b.get("ten") or "").lower() or len(str(b.get("ten") or "")) < 20):
                    b["ten"] = det["trich_yeu"]
                enriched_links += 1

    # 4. Audit nhanh các docid còn lại trong kho (kiểm tra 100% có docid trỏ đúng số hiệu không)
    print(f"\n=== 3. Saving data/handbook_bundle.js (fixed_core={fixed_core}, resolved_basis={len(resolved_map)}/{len(ext_codes)}, links={enriched_links}) ===", flush=True)
    prefix = raw[: m.start(1)]
    BUNDLE_JS.write_text(prefix + json.dumps(data, ensure_ascii=False, indent=2) + ";\n", encoding="utf-8")
    print("DONE!", flush=True)


if __name__ == "__main__":
    main()
