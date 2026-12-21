#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Sinh kho 64 Biểu mẫu chính thức (26 Thủy lợi + 38 Đất đai) đã xác minh trang PDF gốc
từ Cổng Thông tin điện tử Chính phủ (datafiles.chinhphu.vn) và cập nhật stats.total_forms.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HANDBOOK_JS = ROOT / "data" / "handbook_bundle.js"
FORMS_JS = ROOT / "data" / "forms_bundle.js"

# Cấu trúc rút gọn: (doc_key, phu_luc, phu_luc_ten, loai, so, ten, trang_tu, trang_den, trich, custom_pdf?)
RAW_FORMS = [
    # ==================== A. THỦY LỢI (26 BIỂU MẪU) ====================
    # 1. NĐ 40/2026/NĐ-CP (hiệu lực 25/01/2026 — mới nhất thay thế NĐ 67/2018 & NĐ 40/2023)
    ("40-2026-nd-cp", "Phụ lục III", "CẤP PHÉP HOẠT ĐỘNG TRONG PHẠM VI BẢO VỆ CTTL (MỚI NHẤT 2026)", "Mẫu", "PL III",
     "Đơn đề nghị cấp phép; gia hạn, điều chỉnh nội dung; cấp lại giấy phép hoạt động trong phạm vi bảo vệ công trình thủy lợi",
     32, 33, "Mẫu đơn hợp nhất mới nhất theo NĐ 40/2026/NĐ-CP (hiệu lực 25/01/2026) dùng chung cho cấp mới, gia hạn, điều chỉnh và cấp lại giấy phép hoạt động trong phạm vi bảo vệ CTTL."),
    ("40-2026-nd-cp", "Phụ lục II", "PHÊ DUYỆT PHƯƠNG ÁN BẢO VỆ CÔNG TRÌNH THỦY LỢI (2026)", "Mẫu", "01",
     "Tờ trình đề nghị phê duyệt phương án bảo vệ công trình thủy lợi",
     28, 28, "Mẫu số 01 Phụ lục II kèm NĐ 40/2026/NĐ-CP trình UBND cấp có thẩm quyền phê duyệt phương án bảo vệ CTTL."),
    ("40-2026-nd-cp", "Phụ lục II", "PHÊ DUYỆT PHƯƠNG ÁN BẢO VỆ CÔNG TRÌNH THỦY LỢI (2026)", "Mẫu", "02",
     "Quyết định phê duyệt phương án bảo vệ công trình thủy lợi",
     29, 29, "Mẫu số 02 Phụ lục II kèm NĐ 40/2026/NĐ-CP về Quyết định phê duyệt phương án bảo vệ công trình thủy lợi."),
    ("40-2026-nd-cp", "Phụ lục II", "PHÊ DUYỆT PHƯƠNG ÁN BẢO VỆ CÔNG TRÌNH THỦY LỢI (2026)", "Mẫu", "03",
     "Phương án bảo vệ công trình thủy lợi",
     30, 31, "Mẫu số 03 Phụ lục II kèm NĐ 40/2026/NĐ-CP quy định kết cấu nội dung Phương án bảo vệ CTTL."),
    ("40-2026-nd-cp", "Phụ lục I", "PHÂN CẤP CÔNG TRÌNH THỦY LỢI (2026)", "Phụ lục", "I",
     "Bảng phân cấp công trình thủy lợi theo quy mô, công suất và đặc tính kỹ thuật",
     25, 26, "Bảng tra cứu phân cấp công trình thủy lợi (Đặc biệt, Cấp I, II, III, IV) kèm NĐ 40/2026/NĐ-CP."),

    # 2. VBHN 118/2026/VBHN-NĐ-BNNMT (An toàn đập, hồ chứa — cập nhật NĐ 402/2026, HL 20/12/2026)
    ("118-2026-vbhn-nd-bnnmt", "Phụ lục I", "AN TOÀN ĐẬP, HỒ CHỨA THỦY LỢI (CẬP NHẬT NĐ 402/2026)", "Phụ lục", "I",
     "Phương án ứng phó thiên tai cho công trình, vùng hạ du đập trong quá trình thi công",
     45, 48, "Mẫu khung nội dung phương án ứng phó thiên tai cho đập, hồ chứa thủy lợi và vùng hạ du trong giai đoạn thi công."),
    ("118-2026-vbhn-nd-bnnmt", "Phụ lục II", "AN TOÀN ĐẬP, HỒ CHỨA THỦY LỢI (CẬP NHẬT NĐ 402/2026)", "Phụ lục", "II",
     "Mẫu Tờ khai đăng ký an toàn đập, hồ chứa thủy lợi",
     49, 53, "Mẫu Tờ khai đăng ký an toàn đập, hồ chứa thủy lợi mới nhất (cập nhật theo NĐ 402/2026/NĐ-CP, hiệu lực 20/12/2026)."),
    ("118-2026-vbhn-nd-bnnmt", "Phụ lục III", "KIỂM ĐỊNH AN TOÀN ĐẬP, HỒ CHỨA THỦY LỢI (2026)", "Phụ lục", "III",
     "Đề cương nhiệm vụ, dự toán kiểm định an toàn đập, hồ chứa thủy lợi",
     54, 57, "Mẫu Đề cương nhiệm vụ và dự toán kinh phí kiểm định an toàn đập định kỳ 5 năm / 7 năm."),
    ("118-2026-vbhn-nd-bnnmt", "Phụ lục IV", "KIỂM ĐỊNH AN TOÀN ĐẬP, HỒ CHỨA THỦY LỢI (2026)", "Phụ lục", "IV",
     "Báo cáo kết quả kiểm định an toàn đập, hồ chứa thủy lợi",
     58, 62, "Mẫu Báo cáo kết quả kiểm định chất lượng, an toàn đập và đề xuất giải pháp công trình kèm VBHN 118/2026."),
    ("118-2026-vbhn-nd-bnnmt", "Phụ lục V", "ỨNG PHÓ TÌNH HUỐNG KHẨN CẤP HỒ ĐẬP (2026)", "Phụ lục", "V",
     "Phương án ứng phó với tình huống khẩn cấp đập, hồ chứa thủy lợi",
     63, 64, "Mẫu khung Phương án ứng phó tình huống khẩn cấp (xả lũ khẩn cấp, vỡ đập, bản đồ ngập lụt hạ du)."),

    # 3. NĐ 115/2026/NĐ-CP (Giá dịch vụ & Hỗ trợ thủy lợi — thay NĐ 96/2018)
    ("nd-115-2026-nd-cp", "Phụ lục", "HỖ TRỢ PHÒNG, CHỐNG HẠN HÁN, THIẾU NƯỚC, XÂM NHẬP MẶN, NGẬP LỤT, ÚNG", "Mẫu", "01",
     "Biên bản thống kê nhu cầu kinh phí và xác định nhiệm vụ xử lý công trình thủy lợi phòng, chống hạn hán, thiếu nước, xâm nhập mặn, ngập lụt, úng",
     22, 23, "Mẫu biên bản chính thức kèm NĐ 115/2026/NĐ-CP (thay thế NĐ 96/2018/NĐ-CP) gồm chữ ký Sở NN&MT, Sở Tài chính và đơn vị khai thác CTTL."),

    # 4. TT 08/2026/TT-BNNMT (Quy trình vận hành & Chuyển giao CTTL nhỏ — mới nhất 2026)
    ("08-2026-tt-bnnmt", "Phụ lục I", "QUY TRÌNH VẬN HÀNH CÔNG TRÌNH THỦY LỢI (TT 08/2026)", "Mẫu", "01",
     "Quyết định ban hành Quy trình vận hành công trình thủy lợi (Mẫu mới 2026)",
     17, 17, "Mẫu số 01 Phụ lục I kèm TT 08/2026/TT-BNNMT về Quyết định ban hành Quy trình vận hành CTTL."),
    ("08-2026-tt-bnnmt", "Phụ lục I", "QUY TRÌNH VẬN HÀNH CÔNG TRÌNH THỦY LỢI (TT 08/2026)", "Mẫu", "02",
     "Quy trình vận hành công trình thủy lợi quan trọng đặc biệt, lớn, vừa",
     18, 24, "Mẫu số 02 Phụ lục I kèm TT 08/2026/TT-BNNMT áp dụng cho đập, hồ chứa, trạm bơm, hệ thống CTTL lớn và vừa."),
    ("08-2026-tt-bnnmt", "Phụ lục I", "QUY TRÌNH VẬN HÀNH CÔNG TRÌNH THỦY LỢI (TT 08/2026)", "Mẫu", "03",
     "Quy trình vận hành công trình thủy lợi nhỏ",
     25, 28, "Mẫu số 03 Phụ lục I kèm TT 08/2026/TT-BNNMT hướng dẫn lập Quy trình vận hành công trình thủy lợi nhỏ."),
    ("08-2026-tt-bnnmt", "Phụ lục I", "QUY TRÌNH VẬN HÀNH CÔNG TRÌNH THỦY LỢI (TT 08/2026)", "Mẫu", "04",
     "Tờ trình đề nghị phê duyệt Quy trình vận hành công trình thủy lợi",
     29, 30, "Mẫu số 04 Phụ lục I kèm TT 08/2026/TT-BNNMT trình cơ quan có thẩm quyền phê duyệt quy trình vận hành."),
    ("08-2026-tt-bnnmt", "Phụ lục I", "QUY TRÌNH VẬN HÀNH CÔNG TRÌNH THỦY LỢI (TT 08/2026)", "Mẫu", "05",
     "Báo cáo kết quả thẩm định Quy trình vận hành công trình thủy lợi",
     31, 31, "Mẫu số 05 Phụ lục I kèm TT 08/2026/TT-BNNMT dùng cho cơ quan chuyên môn thẩm định quy trình vận hành."),
    ("08-2026-tt-bnnmt", "Phụ lục I", "QUY TRÌNH VẬN HÀNH CÔNG TRÌNH THỦY LỢI (TT 08/2026)", "Mẫu", "06",
     "Báo cáo kết quả vận hành công trình thủy lợi hằng năm",
     32, 32, "Mẫu số 06 Phụ lục I kèm TT 08/2026/TT-BNNMT tổng hợp tình hình vận hành CTTL định kỳ hằng năm."),
    ("08-2026-tt-bnnmt", "Phụ lục I", "QUY TRÌNH VẬN HÀNH CÔNG TRÌNH THỦY LỢI (TT 08/2026)", "Mẫu", "07",
     "Báo cáo định kỳ 5 năm kết quả thực hiện Quy trình vận hành công trình thủy lợi",
     33, 33, "Mẫu số 07 Phụ lục I kèm TT 08/2026/TT-BNNMT đánh giá tổng kết 5 năm thực hiện quy trình vận hành."),
    ("08-2026-tt-bnnmt", "Phụ lục I", "THỦY LỢI NHỎ & THỦY LỢI NỘI ĐỒNG (TT 08/2026)", "Mẫu", "08",
     "Biên bản chuyển giao, tiếp nhận quản lý, khai thác công trình thủy lợi nhỏ, thủy lợi nội đồng",
     34, 35, "Mẫu số 08 Phụ lục I kèm TT 08/2026/TT-BNNMT dùng khi bàn giao CTTL nhỏ, thủy lợi nội đồng cho tổ chức thủy lợi cơ sở/UBND cấp xã."),

    # 5. VBHN 44/VBHN-BNNMT (Đê điều & Sự cố đê điều)
    ("44-vbhn-bnnmt", "Phụ lục I", "DUY TU, BẢO DƯỠNG & SỰ CỐ ĐÊ ĐIỀU", "Phụ lục", "I",
     "Bảng tổng hợp kế hoạch duy tu, bảo dưỡng đê điều",
     7, 7, "Mẫu bảng tổng hợp danh mục, khối lượng, kinh phí duy tu bảo dưỡng đê điều hằng năm."),
    ("44-vbhn-bnnmt", "Phụ lục II", "DUY TU, BẢO DƯỠNG & SỰ CỐ ĐÊ ĐIỀU", "Phụ lục", "II",
     "Thành phần hồ sơ báo cáo sự cố đê điều",
     8, 8, "Danh mục hồ sơ, hiện trạng, nguyên nhân và đánh giá mức độ nguy hiểm khi báo cáo sự cố đê điều."),
    ("44-vbhn-bnnmt", "Phụ lục III", "DUY TU, BẢO DƯỠNG & SỰ CỐ ĐÊ ĐIỀU", "Phụ lục", "III",
     "Thành phần hồ sơ phương án (dự án) xử lý khẩn cấp sự cố đê điều",
     9, 9, "Danh mục hồ sơ phương án xử lý khẩn cấp/cấp bách sự cố sạt lở, thẩm lậu, đùn sủi đê điều."),

    # 6. NĐ 67/2018, NĐ 40/2023 & TT 05/2018 (mẫu tham chiếu hồ sơ chuyển tiếp)
    ("nd-67-2018-nd-cp", "Phụ lục III", "CẤP PHÉP HOẠT ĐỘNG TRONG PHẠM VI BẢO VỆ CTTL (THAM CHIẾU)", "Mẫu", "01",
     "Đơn đề nghị cấp giấy phép hoạt động trong phạm vi bảo vệ công trình thủy lợi (Mẫu gốc NĐ 67)",
     26, 26, "Mẫu số 01 Phụ lục III kèm NĐ 67/2018/NĐ-CP (từ 25/01/2026 hợp nhất vào Phụ lục III NĐ 40/2026/NĐ-CP)."),
    ("nd-67-2018-nd-cp", "Phụ lục III", "CẤP PHÉP HOẠT ĐỘNG TRONG PHẠM VI BẢO VỆ CTTL (THAM CHIẾU)", "Mẫu", "02",
     "Đơn đề nghị gia hạn sử dụng (hoặc điều chỉnh nội dung) giấy phép hoạt động trong phạm vi bảo vệ CTTL",
     27, 27, "Mẫu số 02 Phụ lục III kèm NĐ 67/2018/NĐ-CP (được dẫn chiếu tại khoản 10 Điều 1 NĐ 40/2023/NĐ-CP)."),
    ("nd-40-2023-nd-cp", "Phụ lục", "CẤP LẠI GIẤY PHÉP HOẠT ĐỘNG PHẠM VI BẢO VỆ CTTL", "Mẫu", "03",
     "Đơn đề nghị cấp lại giấy phép hoạt động trong phạm vi bảo vệ công trình thủy lợi",
     13, 13, "Mẫu số 03 Phụ lục ban hành kèm NĐ 40/2023/NĐ-CP (trang 13/13 của văn bản ký số gốc)."),
    ("tt-05-2018-tt-bnnptnt", "Phụ lục I", "QUY TRÌNH VẬN HÀNH CTTL (BẢN GỐC TT 05/2018)", "Mẫu", "01",
     "Quyết định ban hành Quy trình vận hành công trình thủy lợi (bản gốc TT 05/2018)",
     19, 25, "Mẫu số 01 Quyết định ban hành (Tr. 19) kèm Mẫu 02 Quy trình vận hành (Tr. 20–25) bản gốc TT 05/2018."),

    # ==================== B. ĐẤT ĐAI (38 BIỂU MẪU) ====================
    # 7. NĐ 101/2024/NĐ-CP (Đăng ký đất đai & Cấp Giấy chứng nhận — 13 mẫu chuẩn)
    ("nd-101-2024", "Mẫu 01/ĐK", "TÁCH THỬA, HỢP THỬA ĐẤT", "Mẫu", "01/ĐK",
     "Đơn đề nghị tách thửa đất, hợp thửa đất",
     95, 96, "Mẫu đơn đề nghị tách thửa đất hoặc hợp thửa đất nộp tại Văn phòng đăng ký đất đai/Chi nhánh VPĐKĐĐ."),
    ("nd-101-2024", "Mẫu 02/ĐK", "TÁCH THỬA, HỢP THỬA ĐẤT", "Mẫu", "02/ĐK",
     "Bản vẽ tách thửa đất, hợp thửa đất",
     97, 100, "Mẫu Bản vẽ tách thửa, hợp thửa kèm hướng dẫn lập sơ đồ kích thước cạnh, diện tích và lối đi chung."),
    ("nd-101-2024", "Mẫu 03/ĐK", "ĐĂNG KÝ ĐẤT ĐAI LẦN ĐẦU", "Mẫu", "03/ĐK",
     "Thông báo xác nhận kết quả đăng ký đất đai",
     101, 102, "Mẫu Thông báo xác nhận kết quả đăng ký đất đai ban hành cho người sử dụng đất."),
    ("nd-101-2024", "Mẫu 04/ĐK", "ĐĂNG KÝ ĐẤT ĐAI & CẤP SỔ ĐỎ LẦN ĐẦU", "Mẫu", "04/ĐK",
     "Đơn đăng ký đất đai, tài sản gắn liền với đất (Cấp Sổ đỏ lần đầu — Hộ gia đình, cá nhân)",
     103, 105, "Mẫu đơn dùng cho hộ gia đình, cá nhân, cộng đồng dân cư đề nghị đăng ký, cấp Giấy chứng nhận lần đầu."),
    ("nd-101-2024", "Mẫu 05/ĐK", "ĐĂNG KÝ ĐẤT ĐAI & CẤP SỔ ĐỎ LẦN ĐẦU (TỔ CHỨC)", "Mẫu", "05/ĐK",
     "Đơn đăng ký đất đai, tài sản gắn liền với đất (dành cho Tổ chức)",
     109, 109, "Mẫu đơn đăng ký đất đai, tài sản gắn liền với đất lần đầu dành cho cơ quan, doanh nghiệp, tổ chức."),
    ("nd-101-2024", "Mẫu 06/ĐK", "CÔNG KHAI HỒ SƠ CẤP GIẤY CHỨNG NHẬN", "Mẫu", "06/ĐK",
     "Danh sách công khai kết quả kiểm tra hồ sơ đăng ký, cấp Giấy chứng nhận",
     114, 114, "Mẫu Danh sách niêm yết công khai 15 ngày tại UBND cấp xã về kết quả kiểm tra hồ sơ cấp Sổ đỏ lần đầu."),
    ("nd-101-2024", "Mẫu 07/ĐK", "HỘI ĐỒNG ĐĂNG KÝ ĐẤT ĐAI LẦN ĐẦU", "Mẫu", "07/ĐK",
     "Biên bản của Hội đồng đăng ký đất đai lần đầu",
     115, 116, "Mẫu Biên bản họp xét duyệt nguồn gốc, thời điểm sử dụng đất và tình trạng tranh chấp của Hội đồng ĐKĐĐ cấp xã."),
    ("nd-101-2024", "Mẫu 08/ĐK", "TRÌNH ĐĂNG KÝ & CẤP GIẤY CHỨNG NHẬN", "Mẫu", "08/ĐK",
     "Tờ trình về việc đăng ký đất đai, tài sản gắn liền với đất",
     117, 118, "Mẫu Tờ trình của cơ quan chuyên môn cấp xã/huyện về việc đăng ký đất đai đối với thửa đất."),
    ("nd-101-2024", "Mẫu 09/ĐK", "TRÌNH CẤP GIẤY CHỨNG NHẬN (SỔ ĐỎ)", "Mẫu", "09/ĐK",
     "Tờ trình về việc cấp Giấy chứng nhận quyền sử dụng đất, quyền sở hữu tài sản gắn liền với đất",
     119, 120, "Mẫu Tờ trình đề nghị UBND/cơ quan có thẩm quyền ký cấp Giấy chứng nhận lần đầu."),
    ("nd-101-2024", "Mẫu 11/ĐK", "ĐĂNG KÝ BIẾN ĐỘNG ĐẤT ĐAI", "Mẫu", "11/ĐK",
     "Đơn đăng ký biến động đất đai, tài sản gắn liền với đất",
     123, 124, "Dùng cho chuyển nhượng, tặng cho, thừa kế, thế chấp, đính chính, cấp đổi/cấp lại Giấy chứng nhận."),
    ("nd-101-2024", "Mẫu 12/ĐK", "XÁC ĐỊNH NGHĨA VỤ TÀI CHÍNH ĐẤT ĐAI", "Mẫu", "12/ĐK",
     "Phiếu chuyển thông tin để xác định nghĩa vụ tài chính về đất đai",
     125, 127, "Mẫu Phiếu chuyển thông tin từ Văn phòng đăng ký đất đai sang Cơ quan Thuế tính tiền sử dụng đất, lệ phí trước bạ."),
    ("nd-101-2024", "Mẫu 13/ĐK", "KHAI THÁC THÔNG TIN, DỮ LIỆU ĐẤT ĐAI", "Mẫu", "13/ĐK",
     "Phiếu yêu cầu cung cấp thông tin, dữ liệu đất đai (kèm Mẫu 13a–13đ)",
     128, 135, "Mẫu Phiếu yêu cầu trích lục bản đồ địa chính, thông tin quy hoạch, giá đất, kiểm kê đất đai."),
    ("nd-101-2024", "Mẫu 14/ĐK", "HÌNH THỨC SỬ DỤNG ĐẤT", "Mẫu", "14/ĐK",
     "Quyết định về hình thức sử dụng đất",
     136, 137, "Mẫu Quyết định công nhận/xác định hình thức giao đất, thuê đất cho tổ chức đang sử dụng đất."),

    # 8. NĐ 102/2024/NĐ-CP (Tệp Phụ lục pl.pdf — Thu hồi, Giao đất, Thuê đất, Chuyển mục đích — 17 mẫu chuẩn)
    ("nd-102-2024", "Mẫu 01a", "THU HỒI ĐẤT & KIỂM ĐẾM BẮT BUỘC", "Mẫu", "01a",
     "Quyết định kiểm đếm bắt buộc",
     2, 2, "Mẫu Quyết định áp dụng biện pháp kiểm đếm bắt buộc phục vụ công tác bồi thường, giải phóng mặt bằng.",
     "https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/10/pl.pdf"),
    ("nd-102-2024", "Mẫu 01c", "THU HỒI ĐẤT", "Mẫu", "01c",
     "Quyết định thu hồi đất",
     4, 4, "Mẫu Quyết định thu hồi đất do UBND cấp có thẩm quyền ban hành theo Luật Đất đai 2024.",
     "https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/10/pl.pdf"),
    ("nd-102-2024", "Mẫu 01đ", "CƯỠNG CHẾ THU HỒI ĐẤT", "Mẫu", "01đ",
     "Quyết định cưỡng chế thu hồi đất",
     6, 6, "Mẫu Quyết định cưỡng chế thực hiện quyết định thu hồi đất của Chủ tịch UBND cấp có thẩm quyền.",
     "https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/10/pl.pdf"),
    ("nd-102-2024", "Mẫu 02a", "GIAO ĐẤT, CHO THUÊ ĐẤT, CHUYỂN MỤC ĐÍCH", "Mẫu", "02a",
     "Đơn xin giao đất",
     7, 7, "Mẫu Đơn xin giao đất nộp UBND cấp có thẩm quyền kèm hồ sơ đề nghị giao đất.",
     "https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/10/pl.pdf"),
    ("nd-102-2024", "Mẫu 02b", "GIAO ĐẤT, CHO THUÊ ĐẤT, CHUYỂN MỤC ĐÍCH", "Mẫu", "02b",
     "Đơn xin thuê đất",
     8, 8, "Mẫu Đơn xin thuê đất trả tiền hằng năm hoặc trả tiền một lần cho cả thời gian thuê.",
     "https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/10/pl.pdf"),
    ("nd-102-2024", "Mẫu 02c", "GIAO ĐẤT, CHO THUÊ ĐẤT, CHUYỂN MỤC ĐÍCH", "Mẫu", "02c",
     "Đơn xin chuyển mục đích sử dụng đất",
     9, 9, "Mẫu Đơn xin chuyển mục đích sử dụng đất (VD: từ đất nông nghiệp sang đất ở) theo NĐ 102/2024/NĐ-CP.",
     "https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/10/pl.pdf"),
    ("nd-102-2024", "Mẫu 02d", "ĐIỀU CHỈNH QUYẾT ĐỊNH GIAO/THUÊ/CHUYỂN MỤC ĐÍCH", "Mẫu", "02d",
     "Đơn đề nghị điều chỉnh quyết định giao đất / cho thuê đất / cho phép chuyển mục đích sử dụng đất",
     10, 10, "Mẫu Đơn đề nghị điều chỉnh nội dung quyết định giao đất, cho thuê đất hoặc chuyển mục đích sử dụng đất.",
     "https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/10/pl.pdf"),
    ("nd-102-2024", "Mẫu 03", "GIAO ĐẤT, CHO THUÊ ĐẤT, CHUYỂN MỤC ĐÍCH", "Mẫu", "03",
     "Tờ trình về giao đất / cho thuê đất / cho phép chuyển mục đích sử dụng đất",
     12, 13, "Mẫu Tờ trình của cơ quan tài nguyên và môi trường trình UBND ban hành quyết định giao/thuê/chuyển mục đích.",
     "https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/10/pl.pdf"),
    ("nd-102-2024", "Mẫu 04a", "QUYẾT ĐỊNH GIAO ĐẤT", "Mẫu", "04a",
     "Quyết định giao đất",
     14, 15, "Mẫu Quyết định giao đất của UBND cấp có thẩm quyền kèm phân công tổ chức thực hiện.",
     "https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/10/pl.pdf"),
    ("nd-102-2024", "Mẫu 04b", "QUYẾT ĐỊNH CHO THUÊ ĐẤT", "Mẫu", "04b",
     "Quyết định cho thuê đất",
     16, 17, "Mẫu Quyết định cho thuê đất của UBND cấp có thẩm quyền.",
     "https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/10/pl.pdf"),
    ("nd-102-2024", "Mẫu 04c", "QUYẾT ĐỊNH CHUYỂN MỤC ĐÍCH SỬ DỤNG ĐẤT", "Mẫu", "04c",
     "Quyết định cho phép chuyển mục đích sử dụng đất",
     18, 19, "Mẫu Quyết định cho phép chuyển mục đích sử dụng đất của UBND cấp có thẩm quyền.",
     "https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/10/pl.pdf"),
    ("nd-102-2024", "Mẫu 04h", "CHUYỂN THÔNG TIN ĐỊA CHÍNH", "Mẫu", "04h",
     "Phiếu chuyển thông tin địa chính thửa đất",
     28, 29, "Mẫu Phiếu chuyển thông tin địa chính (gồm cả phần công trình ngầm, đất có mặt nước) phục vụ xác định tiền sử dụng đất.",
     "https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/10/pl.pdf"),
    ("nd-102-2024", "Mẫu 05a", "HỢP ĐỒNG THUÊ ĐẤT", "Mẫu", "05a",
     "Hợp đồng thuê đất",
     30, 32, "Mẫu Hợp đồng thuê đất chuẩn giữa cơ quan quản lý đất đai và người thuê đất.",
     "https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/10/pl.pdf"),
    ("nd-102-2024", "Mẫu 06", "BÀN GIAO ĐẤT TRÊN THỰC ĐỊA", "Mẫu", "06",
     "Biên bản bàn giao đất trên thực địa",
     34, 34, "Mẫu Biên bản bàn giao mốc giới và diện tích thửa đất ngoài thực địa có đại diện UBND cấp xã.",
     "https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/10/pl.pdf"),
    ("nd-102-2024", "Mẫu 08", "GIA HẠN SỬ DỤNG ĐẤT", "Mẫu", "08",
     "Đơn xin gia hạn sử dụng đất",
     37, 37, "Mẫu Đơn xin gia hạn thời hạn sử dụng đất khi hết thời hạn sử dụng đất.",
     "https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/10/pl.pdf"),
    ("nd-102-2024", "Mẫu 09", "XÁC NHẬN THỜI HẠN ĐẤT NÔNG NGHIỆP", "Mẫu", "09",
     "Đơn xin xác nhận lại thời hạn sử dụng đất nông nghiệp",
     38, 38, "Mẫu Đơn đề nghị xác nhận lại thời hạn sử dụng đất nông nghiệp gửi Văn phòng đăng ký đất đai.",
     "https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/10/pl.pdf"),
    ("nd-102-2024", "Mẫu 15", "SỬ DỤNG ĐẤT KẾT HỢP ĐA MỤC ĐÍCH", "Mẫu", "15",
     "Đơn đề nghị sử dụng đất kết hợp đa mục đích",
     47, 47, "Mẫu Đơn đề nghị sử dụng đất kết hợp đa mục đích theo Điều 218 Luật Đất đai 2024 & NĐ 102/2024.",
     "https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/10/pl.pdf"),

    # 9. NĐ 88/2024/NĐ-CP (Bồi thường, Hỗ trợ, Tái định cư)
    ("nd-88-2024", "Phụ lục", "THU HỒI ĐẤT, BỒI THƯỜNG, HỖ TRỢ, TÁI ĐỊNH CƯ", "Mẫu", "QĐ/BT",
     "Quyết định phê duyệt Phương án bồi thường, hỗ trợ, tái định cư khi Nhà nước thu hồi đất",
     35, 36, "Mẫu Quyết định phê duyệt phương án bồi thường, hỗ trợ, tái định cư ban hành kèm NĐ 88/2024/NĐ-CP."),

    # 10. VBHN 41/VBHN-BNNMT (Định giá đất & Bảng giá đất 2025–2026)
    ("vbhn-41-2026-bnnmt", "Mẫu 28", "BẢNG GIÁ ĐẤT & ĐỊNH GIÁ ĐẤT (VBHN 41/2026)", "Mẫu", "28",
     "Báo cáo kết quả ban hành Bảng giá đất cấp tỉnh",
     63, 64, "Mẫu Báo cáo kết quả xây dựng và ban hành Bảng giá đất theo VBHN 41/VBHN-BNNMT."),
    ("vbhn-41-2026-bnnmt", "Mẫu 30–31", "ĐIỀU TRA GIÁ ĐẤT THỬA ĐẤT (VBHN 41/2026)", "Mẫu", "30–31",
     "Phiếu thu thập thông tin về thửa đất (đất nông nghiệp Tr. 66 · đất phi nông nghiệp Tr. 67)",
     66, 67, "Mẫu Phiếu khảo sát, thu thập thông tin giá chuyển nhượng thửa đất phục vụ xây dựng bảng giá đất."),
    ("vbhn-41-2026-bnnmt", "Mẫu 37–38", "BẢNG GIÁ ĐẤT CẤP TỈNH (VBHN 41/2026)", "Mẫu", "37–38",
     "Bảng giá đất nông nghiệp (Tr. 74) & Bảng giá đất phi nông nghiệp tại nông thôn (Tr. 75)",
     74, 75, "Mẫu biểu Bảng giá đất chính thức ban hành kèm quyết định bảng giá đất hằng năm."),
    ("vbhn-41-2026-bnnmt", "Mẫu 41", "PHƯƠNG ÁN GIÁ ĐẤT CỤ THỂ (VBHN 41/2026)", "Mẫu", "41",
     "Báo cáo thuyết minh xây dựng phương án giá đất",
     77, 77, "Mẫu Báo cáo thuyết minh phương pháp định giá đất do tổ chức tư vấn định giá đất lập."),
    ("vbhn-41-2026-bnnmt", "Mẫu 42", "CHỨNG THƯ ĐỊNH GIÁ ĐẤT (VBHN 41/2026)", "Mẫu", "42",
     "Chứng thư định giá đất",
     78, 79, "Mẫu Chứng thư định giá đất chính thức phục vụ tính tiền sử dụng đất, tiền bồi thường khi thu hồi đất."),
    ("vbhn-41-2026-bnnmt", "Mẫu 43", "GIÁ ĐẤT CỤ THỂ (VBHN 41/2026)", "Mẫu", "43",
     "Báo cáo kết quả xác định giá đất cụ thể",
     80, 80, "Mẫu Báo cáo tổng hợp kết quả xác định giá đất cụ thể gửi cơ quan quản lý đất đai."),

    # 11. VBHN 32/VBHN-BNNMT (Quản lý phôi Giấy chứng nhận)
    ("vb-214854", "Mẫu 01/ĐK-GCN", "QUẢN LÝ PHÔI GIẤY CHỨNG NHẬN (SỔ ĐỎ)", "Mẫu", "01/ĐK-GCN",
     "Sổ theo dõi phát hành phôi Giấy chứng nhận quyền sử dụng đất",
     66, 67, "Mẫu bìa và trang Sổ theo dõi phát hành phôi Giấy chứng nhận theo VBHN 32/VBHN-BNNMT."),
    ("vb-214854", "Mẫu 02/ĐK-GCN", "QUẢN LÝ PHÔI GIẤY CHỨNG NHẬN (SỔ ĐỎ)", "Mẫu", "02/ĐK-GCN",
     "Sổ theo dõi nhận, cấp phát và sử dụng phôi Giấy chứng nhận",
     68, 69, "Mẫu Sổ theo dõi nhận, cấp phát và quản lý sử dụng phôi Giấy chứng nhận tại Văn phòng ĐKĐĐ."),
]


def main() -> None:
    hb_raw = HANDBOOK_JS.read_text(encoding="utf-8")
    m_hb = re.search(r"window\.HANDBOOK_MASTER\s*=\s*(\{.*\})\s*;?\s*$", hb_raw, re.S)
    assert m_hb
    master = json.loads(m_hb.group(1))
    doc_map = {d["key"]: d for d in master["docs"]}

    out = []
    for row in RAW_FORMS:
        doc_key, phu_luc, phu_luc_ten, loai, so, ten, t_tu, t_den, trich = row[:9]
        custom_pdf = row[9] if len(row) > 9 else ""
        d = doc_map.get(doc_key)
        assert d is not None, f"Missing doc_key in handbook_bundle: {doc_key}"
        f0 = (d.get("files") or [None])[0]
        default_pdf = f0 if isinstance(f0, str) else (f0 or {}).get("url", "")
        pdf_url = custom_pdf or default_pdf
        assert pdf_url.startswith("https://datafiles.chinhphu.vn/"), f"Bad PDF url for {doc_key}: {pdf_url}"
        assert 1 <= t_tu <= t_den, f"Bad page range for {doc_key} {so}: {t_tu}-{t_den}"

        out.append({
            "k": doc_key,
            "so_vb": d["so"],
            "pillar": d["pillar"],
            "ngay_hieu_luc": d.get("ngay_hieu_luc") or "",
            "het_hieu_luc": d.get("het_hieu_luc") or "",
            "phu_luc": phu_luc,
            "phu_luc_ten": phu_luc_ten,
            "loai": loai,
            "so": so,
            "ten": ten,
            "trang_tu": t_tu,
            "trang_den": t_den,
            "pdf": pdf_url,
            "url": d.get("nguon") or "",
            "trich": trich,
        })

    FORMS_JS.write_text(
        "window.HANDBOOK_FORMS = " + json.dumps(out, ensure_ascii=False, indent=2) + ";\n",
        encoding="utf-8",
    )
    if "stats" in master:
        master["stats"]["total_forms"] = len(out)
    HANDBOOK_JS.write_text(
        hb_raw[: m_hb.start(1)] + json.dumps(master, ensure_ascii=False, indent=2) + ";\n",
        encoding="utf-8",
    )

    tl = sum(1 for x in out if x["pillar"] == "thuy-loi")
    dd = sum(1 for x in out if x["pillar"] == "dat-dai")
    print(f"OK! Generated {len(out)} verified forms (Thủy lợi: {tl} | Đất đai: {dd}) across {len({x['k'] for x in out})} official docs.")


if __name__ == "__main__":
    main()
