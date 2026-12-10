# Nhật ký thay đổi

Mỗi phiên bản ghi những gì người dùng bảng hoặc Agent thấy khác đi. Phiên bản theo [SemVer](https://semver.org/lang/vi/): `patch` sửa lỗi và chỉnh giao diện, `minor` thêm tính năng, `major` đổi API, MCP hoặc dữ liệu theo cách không tương thích. Tăng bằng `pnpm bump patch|minor|major`.

## 1.2.4 · 2026-12-10

- Panel bên phải (chi tiết công việc, form, cài đặt dự án) rộng hơn trên màn hình lớn: 576px, 672px từ 1024px, 768px từ 1280px; điện thoại vẫn toàn màn hình.

## 1.2.3 · 2026-12-10

- Sửa lỗi bảng rộng hoặc dòng code dài trong mô tả, kết quả làm cả panel chi tiết và hộp Chờ duyệt phải trượt ngang; giờ chỉ bảng hoặc khối code đó tự cuộn.

## 1.2.2 · 2026-12-10

- Hướng dẫn MCP và hướng dẫn Agent dặn Agent luôn bàn giao kết quả và cách kiểm tra bằng Markdown.

## 1.2.1 · 2026-12-10

- Rà lại chữ trên giao diện: ô nhập và gợi ý ngắn gọn, trung tính ("Tên dự án", "Tên mốc", "Các bước kiểm tra kết quả"), bỏ các ví dụ chỉ hợp với một kiểu dự án.

## 1.2.0 · 2026-12-10

- Mô tả, kết quả và cách kiểm tra hiển thị dạng Markdown: tiêu đề, danh sách, bảng, code, liên kết.
- Nút Sao chép cạnh từng phần, dán sang Docs, Notion hay Mail vẫn giữ định dạng; dán vào trình soạn thảo thì ra Markdown gốc.
- Hộp Chờ tôi duyệt rút gọn kết quả dài kèm "Xem đầy đủ".

## 1.1.1 · 2026-12-10

- Dự án trên thanh bên và trong hộp Chờ duyệt hiện bằng ô thư mục tô nền màu của dự án, thay cho chấm màu dễ nhầm với thông báo.

## 1.1.0 · 2026-12-10

- Mốc, nhãn, hạn chót và trường "Cách kiểm tra" cho từng việc, có ghi trong lịch sử.
- Bộ lọc theo mốc, nhãn, hạn chót; bộ lọc và từ khoá nằm trên URL.
- Nhập và xuất JSON theo dự án.
- MCP server cho Agent: nhận việc, bàn giao, đọc góp ý, lọc theo mốc và nhãn; header hiện Agent đang kết nối.
- Hộp "Chờ tôi duyệt" duyệt hoặc trả lại ngay tại chỗ; trang Tài liệu API.
- Biểu tượng động Iconly Pro, logo động; mỗi Agent một màu riêng.
- Quy tắc phiên bản: `pnpm bump` tăng đồng loạt, `pnpm lint` báo khi mã đổi mà chưa tăng phiên bản.

## 1.0.0 · 2026-12-09

- Bảng công việc chạy trên máy cho chủ dự án và Agent: dự án, Kanban, danh sách, HTTP API và SQLite.
