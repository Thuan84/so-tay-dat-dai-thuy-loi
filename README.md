# Sổ tay Pháp luật Đất đai & Thủy lợi

Ứng dụng web tra cứu pháp luật chuyên ngành **Đất đai & Thủy lợi**, gồm 8 phân hệ, 12 mảng chuyên đề nghiệp vụ, 2 công cụ tính nhanh (**Giá dịch vụ công ích thủy lợi** & **Hành lang bảo vệ công trình thủy lợi Điều 40**) và **Radar tự động cào văn bản từ `vanban.chinhphu.vn`**.

## 1. Cấu trúc dự án
- `index.html`, `assets/styles.css`, `assets/app.js`: Giao diện SPA thuần HTML/CSS/JS (3 theme: Giấy ngà / Sáng / Tối, in A4, `Ctrl+K`, Sách 2 trang).
- `data/handbook_bundle.js`, `data/articles_bundle.js`, `data/forms_bundle.js`: Dữ liệu chuẩn hóa (chạy mượt cả `file://`, local server và Vercel).
- `tools/auto_update_handbook.py`: Crawler Python quét trực tiếp `vanban.chinhphu.vn`, phân loại tự động vào 2 trụ cột & 12 nhóm chuyên ngành, sinh lại bundle.
- `tools/local_server.py` + `start.bat`: Máy chủ cục bộ phục vụ web + 3 API Radar trực tiếp (`/api/status`, `/api/radar-check`, `/api/radar-sync`).
- `.github/workflows/auto-radar-sync.yml`: Cron GitHub Actions chạy lúc 06:30 hằng ngày → tự cào văn bản mới → commit → Vercel tự động deploy.

## 2. Chạy máy cục bộ (có Radar live 1 bấm)
Nhấp đúp `start.bat` hoặc chạy:
```powershell
python -X utf8 tools/local_server.py
```
Mở trình duyệt tại `http://127.0.0.1:8765/`.

## 3. Chạy crawler cập nhật dữ liệu thủ công (CLI)
```powershell
python -X utf8 tools/auto_update_handbook.py --check
python -X utf8 tools/auto_update_handbook.py --sync --limit 8
```

## 4. Cập nhật tên thương hiệu / đơn vị sau này
Sửa block `BRAND_CONFIG` ở đầu file `tools/auto_update_handbook.py` rồi chạy lại `--sync` (hoặc sửa trực tiếp `meta.brand` trong `data/handbook_bundle.js`), và thay `assets/brand_emblem.svg` bằng logo riêng.

## 5. Deploy lên Vercel (tự động cập nhật mỗi ngày)
1. Push thư mục `D:\WebApp\so-tay-dat-dai-thuy-loi` lên GitHub repository.
2. Kết nối repository đó vào Vercel (Framework Preset: `Other`, Output Directory: `.`).
3. Bật GitHub Actions (`auto-radar-sync.yml`) để hệ thống tự quét `vanban.chinhphu.vn` mỗi sáng và tự cập nhật bản web.

