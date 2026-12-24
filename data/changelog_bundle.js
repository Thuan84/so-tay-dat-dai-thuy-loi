/* ==========================================================================
   DỮ LIỆU NHẬT KÝ CẬP NHẬT (CHANGELOG) & HƯỚNG DẪN SỬ DỤNG SỔ TAY
   - Mỗi lần bổ sung tính năng mới, chỉ cần tăng `latest_version` và thêm 1 mục
     vào đầu mảng `releases`: người dùng vào web sẽ tự thấy thông báo "Có cập nhật mới"
     và dấu chấm đỏ trên nút "Hướng dẫn".
   ========================================================================== */
window.HANDBOOK_CHANGELOG = {
  latest_version: "2.5.0",
  updated_at: "24/12/2026",
  releases: [
    {
      version: "2.5.0",
      date: "24/12/2026",
      badge: "Mới nhất",
      title: "Hướng dẫn sử dụng, Nhật ký cập nhật & Bộ 3 công cụ tác nghiệp (.docx NĐ 30/2020)",
      summary:
        "Bổ sung trung tâm Hướng dẫn sử dụng & Nhật ký cập nhật tự báo tính năng mới, công cụ Rà soát Căn cứ pháp lý (đọc được file .docx), Điền biểu mẫu xuất Word cho cả 65 mẫu, và nâng cấp Xử phạt VPHC + xuất Biên bản MBB01.",
      highlights: [
        {
          tag: "Mới",
          title: "Trung tâm Hướng dẫn sử dụng & Nhật ký cập nhật tính năng",
          desc: "Xem nhanh cách dùng từng phân hệ, phím tắt, dữ liệu văn bản vừa đồng bộ và tự động thông báo mỗi khi Sổ tay có tính năng mới.",
          actionLabel: "Đọc Hướng dẫn →",
          openGuideTab: "guide",
        },
        {
          tag: "Mới",
          title: "Rà soát & Chuẩn hóa tự động đoạn \"Căn cứ pháp lý\" (đọc tệp .docx cục bộ)",
          desc: "Dán đoạn \"Căn cứ...\" hoặc nạp file Word dự thảo → tự bôi đỏ văn bản hết hiệu lực (VD: NĐ 96/2018 → thay NĐ 115/2026), bôi vàng văn bản đã có VBHN, sắp thứ bậc và xuất lại .docx chuẩn NĐ 30/2020.",
          actionLabel: "Mở công cụ Rà soát →",
          jumpView: "advisor",
          scrollId: "basisCheckerBox",
        },
        {
          tag: "Mới",
          title: "Điền Biểu mẫu thông minh & Xuất Word (.docx) chuẩn NĐ 30/2020 cho 65 mẫu",
          desc: "8 mẫu điền chuyên sâu (Đơn/Giấy phép hành lang NĐ 40, Tờ khai/Báo cáo an toàn đập VBHN 118, Bảng kê thủy lợi phí NĐ 115, Đơn đất đai NĐ 101/102, Phương án BT-TĐC NĐ 88) + tự điền cho toàn bộ 65 mẫu và nhớ sẵn thông tin đơn vị.",
          actionLabel: "Mở Kho Biểu mẫu →",
          jumpView: "forms",
        },
        {
          tag: "Nâng cấp",
          title: "Tra cứu Xử phạt VPHC nâng cao (16 hành vi) + Xuất Biên bản MBB01 (.docx)",
          desc: "Tính mức phạt theo tình tiết tăng nặng/giảm nhẹ, khu vực nội thành TP trực thuộc TW (×2), kiểm tra Thời hiệu xử phạt (1–2 năm), phân định rõ cấp Đủ/Vượt thẩm quyền và xuất dự thảo Biên bản VPHC chuẩn NĐ 118/2021.",
          actionLabel: "Mở Tra cứu VPHC →",
          jumpView: "advisor",
          scrollId: "penPillar",
        },
        {
          tag: "Mới",
          title: "Theo dõi số người đang truy cập trực tuyến thời gian thực",
          desc: "Hiển thị số người đang mở Sổ tay ngay trên thanh đầu trang và chân trang (đếm chuẩn theo người, không nhân đôi tab, không dùng cookie).",
        },
      ],
    },
    {
      version: "2.4.0",
      date: "23/12/2026",
      badge: "Nâng cấp lớn",
      title: "Trang chi tiết văn bản toàn màn hình 8 Tab chuẩn TVPL",
      summary:
        "Thay thế popup bằng trang chi tiết toàn màn hình chuyên nghiệp với 8 tab độc lập, hỗ trợ liên kết chia sẻ trực tiếp (#doc=...) và nút Quay lại theo lịch sử xem.",
      highlights: [
        {
          tag: "Mới",
          title: "8 Tab đầy đủ chuẩn nghiệp vụ pháp lý",
          desc: "Tóm tắt nội dung (có bố cục Chương/Điều, tác động hiệu lực & biểu mẫu kèm theo) · Nội dung (có Mục lục cuộn mượt & bôi vàng VBHN) · Văn bản gốc/PDF nhúng inline · Văn bản căn cứ · Lược đồ 3 cột · Liên quan hiệu lực · Liên quan nội dung · Tải về (.pdf / .docx / .txt).",
          actionLabel: "Xem thử VBHN 118 →",
          jumpDocKey: "118-2026-vbhn-nd-bnnmt",
        },
        {
          tag: "Cải tiến",
          title: "Làm gọn nguồn xác minh & tối ưu giao diện Mobile",
          desc: "Chỉ hiển thị tên nguồn lấy chính thức (Cổng TTĐT Chính phủ / TVPL), ẩn nút bot nổi trên điện thoại để không che nội dung đọc.",
        },
      ],
    },
    {
      version: "2.3.0",
      date: "21/12/2026",
      badge: "Tính năng mới",
      title: "Kho 65 Biểu mẫu mở đúng số trang PDF & Trợ lý AI Tra cứu 2 tầng",
      summary:
        "Chuẩn hóa 65 biểu mẫu chính thức (26 Thủy lợi + 39 Đất đai) nhảy thẳng đúng trang biểu mẫu trong PDF ký số; tích hợp Trợ lý tra cứu 2 tầng (Offline nhanh + Hybrid Gemini dùng API Key cá nhân).",
      highlights: [
        {
          tag: "Mới",
          title: "65 Biểu mẫu xác minh trực tiếp từ 13 PDF gốc Cổng Chính phủ",
          desc: "Bấm \"Xem biểu mẫu\" tự động nhảy thẳng tới đúng số trang phụ lục/mẫu đơn kèm thanh điều hướng trong phạm vi trang biểu mẫu.",
          actionLabel: "Mở 65 Biểu mẫu →",
          jumpView: "forms",
        },
        {
          tag: "Mới",
          title: "Trợ lý Tra cứu Pháp luật 2 tầng (trên PC) & Nâng cấp bảo mật CSP",
          desc: "Tầng 1 chạy Offline tức thì trên 137 VB, 896 điều luật & 1.049 chú thích VBHN; Tầng 2 dùng Gemini API Key riêng của người dùng lưu cục bộ trên trình duyệt.",
        },
      ],
    },
    {
      version: "2.2.0",
      date: "20/12/2026",
      badge: "Dữ liệu & Thuật toán",
      title: "Bóc tách 896 Điều luật toàn văn, 1.049 chú thích VBHN & Đối chiếu LCS",
      summary:
        "Tự động đối chiếu nội dung sửa đổi/bổ sung/thay thế giữa văn bản cũ và mới theo từng từ; rê chuột hoặc bấm vào đoạn bôi vàng hiện ngay nội dung cũ (NĐ 114) đối sánh với nội dung mới (VBHN 118 / NĐ 402).",
      highlights: [
        {
          tag: "Nâng cấp",
          title: "Bôi vàng chuẩn TVPL & Bảng so sánh 2 cột có đường kẻ dọc",
          desc: "Cho phép đối chiếu trực tiếp NĐ 96/2018 ↔ NĐ 115/2026, NĐ 114/2018 ↔ VBHN 118/2026, Luật Đất đai 2024 ↔ 2026 và xuất bảng đối chiếu sang Word (.docx).",
          actionLabel: "Mở So sánh Văn bản →",
          jumpView: "compare",
        },
      ],
    },
    {
      version: "2.1.0",
      date: "19/12/2026",
      badge: "Mobile & Offline",
      title: "Chế độ Offline đi hiện trường, Đồng bộ PC ↔ Điện thoại & App Android APK",
      summary:
        "Cho phép tải sẵn toàn bộ gói dữ liệu (~2,6 MB) để tra cứu không cần 4G khi đi kiểm tra hồ đập, đồng bộ ghi chú/hồ sơ qua Link Zalo hoặc mã STPLNT1 và cài trực tiếp ứng dụng Android APK v1.0.5.",
      highlights: [
        {
          tag: "Mới",
          title: "Offline 100% + Đồng bộ 1 chạm qua Zalo/JSON + App Android APK",
          desc: "Tự động cập nhật văn bản mới định kỳ hằng ngày từ vanban.chinhphu.vn mà không cần cài lại APK.",
          actionLabel: "Mở Offline / Đồng bộ →",
          openSync: true,
        },
      ],
    },
  ],

  guide_sections: [
    {
      id: "search_detail",
      icon: "🔍",
      title: "1. Tra cứu văn bản & Đọc trang chi tiết 8 Tab chuẩn TVPL",
      jumpView: "library",
      jumpLabel: "Mở Kho Văn bản",
      steps: [
        "Bấm ô tìm kiếm trên đầu trang (hoặc nhấn phím tắt Ctrl+K) để tìm nhanh theo số hiệu (VD: 115/2026, 118, 123/2024), tên văn bản, điều luật hoặc biểu mẫu — hỗ trợ gõ không dấu.",
        "Chọn bất kỳ văn bản nào để mở trang chi tiết toàn màn hình gồm 8 tab: Tóm tắt nội dung · Nội dung · Văn bản gốc/PDF · Văn bản căn cứ · Lược đồ · Liên quan hiệu lực · Liên quan nội dung · Tải về.",
        "Trong tab Nội dung: bấm dòng đỏ \"MỤC LỤC VĂN BẢN\" để nhảy nhanh tới từng Điều; bấm vào các đoạn bôi màu vàng ở Văn bản hợp nhất (VD: VBHN 118/2026) để xem nội dung gốc cũ bị sửa đổi và nhảy thẳng sang nghị định sửa đổi.",
        "Bấm \"☆ Lưu văn bản\" ở góc phải để đánh dấu và viết \"Ghi chú nghiệp vụ cá nhân\" (tự lưu trên thiết bị).",
      ],
    },
    {
      id: "basis_compare",
      icon: "⚖️",
      title: "2. Rà soát đoạn \"Căn cứ pháp lý\" & So sánh văn bản cũ ↔ mới",
      jumpView: "advisor",
      scrollId: "basisCheckerBox",
      jumpLabel: "Mở Rà soát Căn cứ",
      steps: [
        "Tại đầu tab \"Trợ lý & Công cụ tính\", dán đoạn \"Căn cứ...\" của Tờ trình/Quyết định (hoặc bấm \"📂 Nạp tệp .docx / .txt\" để đọc trực tiếp dự thảo Word cục bộ trên máy).",
        "Chọn \"Ngày ký dự kiến\" rồi bấm \"⚡ Rà soát & Chuẩn hóa ngay\": hệ thống bôi đỏ văn bản hết hiệu lực/bị thay thế, bôi vàng văn bản đã sửa đổi/có VBHN và tự tạo lại đoạn Căn cứ chuẩn thứ bậc NĐ 30/2020 để sao chép hoặc xuất .docx.",
        "Để đối chiếu chi tiết từng Điều/từ giữa 2 văn bản (VD: NĐ 96/2018 ↔ NĐ 115/2026 hoặc Luật Đất đai 2024 ↔ 2026), vào tab \"🔍 So sánh Văn bản\" và xuất báo cáo so sánh ra Word.",
      ],
    },
    {
      id: "forms_docx",
      icon: "✍️",
      title: "3. Xem 65 Biểu mẫu PDF đúng trang & Điền xuất Word (.docx) NĐ 30/2020",
      jumpView: "forms",
      jumpLabel: "Mở Kho Biểu mẫu",
      steps: [
        "Vào tab \"📄 Biểu mẫu\", lọc theo lĩnh vực (Thủy lợi / Đất đai) hoặc văn bản ban hành.",
        "Bấm \"📄 Xem biểu mẫu (Tr. X)\" để mở trực tiếp đúng số trang của mẫu đơn trong bản PDF ký số gốc Cổng Chính phủ.",
        "Bấm \"✍️ Điền & Xuất Word (.docx)\" (hoặc chọn nhanh 1 trong 8 mẫu phổ biến ở thanh vàng trên cùng), điền các thông số rồi xuất file .docx đúng lề NĐ 30/2020 (Times New Roman, Quốc hiệu–Tiêu ngữ, bảng ký). Thông tin cơ quan/người ký tự nhớ cho lần sau.",
      ],
    },
    {
      id: "calculators_vphc",
      icon: "🧮",
      title: "4. 5 Công cụ tính nghiệp vụ & Tra cứu Xử phạt VPHC + Biên bản MBB01",
      jumpView: "advisor",
      jumpLabel: "Mở Công cụ tính",
      steps: [
        "Trợ lý chọn căn cứ theo 12 chuyên đề Đất đai – Thủy lợi: chọn nhóm việc, trạng thái hồ sơ và ngày nộp để nhận ngay danh mục văn bản áp dụng + xuất Phiếu rà soát hồ sơ (.docx).",
        "Tính nhanh Giá dịch vụ công ích thủy lợi (NĐ 115/2026), Hành lang bảo vệ công trình thủy lợi (Điều 40 Luật Thủy lợi), Phân cấp đập & Chu kỳ kiểm định an toàn đập (VBHN 118/2026) và Tiền sử dụng đất chuyển mục đích (NĐ 103/2024).",
        "Công cụ Xử phạt VPHC (16 hành vi): chọn hành vi, đối tượng (tự ×2 với tổ chức), tình tiết tăng nặng/giảm nhẹ, kiểm tra Thời hiệu xử phạt, xem cấp Đủ/Vượt thẩm quyền và bấm \"📝 Lập & Xuất Biên bản VPHC (.docx)\" theo Mẫu MBB01.",
      ],
    },
    {
      id: "timemachine_radar",
      icon: "📡",
      title: "5. Chế độ Mốc hiệu lực (Time Machine) & Tự động cập nhật văn bản",
      jumpView: "radar",
      jumpLabel: "Mở Mốc & Cập nhật",
      steps: [
        "Trên thanh đầu trang, đổi \"Mốc hiệu lực\" (VD: 01/01/2027 Bảng giá đất hoặc 01/07/2027 Luật Đất đai 2026) để xem toàn bộ kho văn bản tự tính lại trạng thái Đang hiệu lực / Sắp hiệu lực / Hết hiệu lực tại mốc tương lai đó.",
        "Hệ thống tự động rà soát văn bản mới từ Cổng TTĐT Chính phủ (vanban.chinhphu.vn) theo lịch định kỳ hằng ngày và hiển thị các văn bản, công văn, dự thảo mới nhất ngay trên Trang chủ và tab Mốc & Tự động Cập nhật.",
      ],
    },
    {
      id: "offline_sync_apk",
      icon: "☁️",
      title: "6. Chế độ Offline đi hiện trường, Đồng bộ PC ↔ Điện thoại & Cài APK",
      openSync: true,
      jumpLabel: "Mở Offline / Đồng bộ",
      steps: [
        "Bấm nút \"☁️ Offline/ĐB\" trên thanh trên cùng (hoặc trong menu ☰ Thêm trên điện thoại) → bấm \"📥 Tải sẵn gói Offline (~2,6 MB)\" để tra cứu 100% không cần mạng 4G khi đi kiểm tra hồ đập vùng sâu.",
        "Để đồng bộ văn bản đã lưu, ghi chú cá nhân và bảng theo dõi hồ sơ giữa PC và điện thoại: bấm \"🔗 Tạo & Chép Link đồng bộ\" gửi qua Zalo Cloud của tôi rồi mở trên máy kia (hoặc xuất tệp .json sao lưu).",
        "Trên điện thoại Android, bấm \"📲 Cài APK\" để tải ứng dụng Android cài ra màn hình chính; dữ liệu văn bản mới & giao diện tự đồng bộ khi mở app có mạng.",
      ],
    },
    {
      id: "chatbot_shortcuts",
      icon: "💬",
      title: "7. Trợ lý AI Tra cứu Pháp luật (PC) & Các phím tắt hữu ích",
      steps: [
        "Trên màn hình máy tính, bấm nút nổi \"💬 Hỏi Pháp luật\" ở góc dưới bên phải: chế độ \"Tra cứu nhanh (Offline)\" miễn phí không cần API key; chế độ \"Hybrid AI (RAG)\" cho phép nhập Gemini API Key cá nhân (lưu riêng trong trình duyệt của bạn) để AI tổng hợp câu trả lời bám sát trích đoạn gốc.",
        "Phím tắt nhanh: nhấn Ctrl+K để mở tìm kiếm toàn cục bất kỳ lúc nào; dùng phím ← / → khi ở chế độ Đọc Sách 2 Trang hoặc xem PDF; nhấn Esc để đóng nhanh các hộp thoại.",
      ],
    },
  ],
};
