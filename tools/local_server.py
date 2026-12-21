#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Máy chủ cục bộ cho Sổ tay Pháp luật Đất đai & Thủy lợi.
Phục vụ giao diện web tĩnh + 3 API Radar trực tiếp:
  GET  /api/status
  POST /api/radar-check
  POST /api/radar-sync
"""

from __future__ import annotations

import json
import os
import sys
import threading
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT_DIR / "tools"))
import auto_update_handbook as crawler  # noqa: E402

HOST = "127.0.0.1"
PORT = int(os.environ.get("PORT", "8765"))
RADAR_LOCK = threading.Lock()


class HandbookHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT_DIR), **kwargs)

    def _send_json(self, code: int, payload: dict) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self) -> None:
        if self.path.split("?")[0] == "/api/status":
            self._send_json(200, {
                "ok": True,
                "mode": "local-radar",
                "can_auto_update": True,
                "port": PORT,
            })
            return
        super().do_GET()

    def do_POST(self) -> None:
        path = self.path.split("?")[0]
        if path in ("/api/radar-check", "/api/radar-sync"):
            sync = path == "/api/radar-sync"
            if not RADAR_LOCK.acquire(blocking=False):
                self._send_json(409, {"ok": False, "error": "Radar đang chạy ở phiên khác, vui lòng đợi xong."})
                return
            try:
                report = crawler.run_radar_scan(sync=sync, limit_per_kw=6)
                self._send_json(200, {"ok": True, "report": report})
            except Exception as exc:
                self._send_json(500, {"ok": False, "error": str(exc)})
            finally:
                RADAR_LOCK.release()
            return
        self._send_json(404, {"ok": False, "error": "Endpoint không tồn tại"})


def main() -> None:
    server = ThreadingHTTPServer((HOST, PORT), HandbookHandler)
    url = f"http://{HOST}:{PORT}/"
    print(f"[OK] Sổ tay Pháp luật Đất đai & Thủy lợi đang chạy tại: {url}")
    print("     Nhấn Ctrl+C để dừng máy chủ.")
    if "--no-browser" not in sys.argv:
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nĐã dừng máy chủ.")


if __name__ == "__main__":
    main()

