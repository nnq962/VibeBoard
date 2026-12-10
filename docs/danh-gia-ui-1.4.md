# Đánh giá giao diện VibeBoard 1.4

Ngày 10/12/2026 · So sánh 1.3.1 và 1.4.0 · Dành cho chủ dự án duyệt VIB-10 đến VIB-13.

**Điểm tổng thể từ 6,1 lên 8,4/10.** Mức cải thiện rõ nhất nằm ở hai thao tác ngắn thường gặp: nhìn xem Agent đang làm gì và quyết định có bỏ bản nháp hay không. Bản cũ buộc người dùng đọc cả lịch sử hoặc chuyển sự chú ý sang một hộp thoại khác. Bản mới đưa công việc đang làm lên hàng đầu và giữ quyết định về bản nháp ở ngay biểu mẫu.

## Cách chấm

Tám tiêu chí có trọng số bằng nhau. Điểm 5 nghĩa là làm được nhưng dễ bỏ lỡ thông tin hoặc mất phương hướng; 7 là luồng chính rõ, còn tốn công khi có nhiều dữ liệu; 9 là hoàn thành rõ ràng cả ở trạng thái thông thường và tình huống biên đã thử. Điểm là nhận định chuyên môn. Các số đo chiều cao, số từ và kết quả kiểm thử là bằng chứng riêng. Chưa có nghiên cứu với người dùng thật.

| Tiêu chí | 1.3.1 | 1.4.0 | Quan sát và tác động |
| --- | ---: | ---: | --- |
| Nhận biết hoạt động khi rời bảng | 5 | 8 | Trước đây tab ẩn dừng đọc dữ liệu và tín hiệu thẻ chỉ xuất hiện trên Kanban. Bây giờ thông báo về bàn giao, bình luận, chuyển trạng thái theo người dùng sang màn hình khác trong app. Khi bật báo ngoài tab, ứng dụng còn kiểm tra trong nền. |
| An toàn khi rời biểu mẫu | 5 | 9 | Bản cũ có lựa chọn giữ bản nháp nhưng đặt hộp xác nhận ở giữa một panel đã mở. Bản mới thay hàng nút ở chân form bằng quyết định hai lựa chọn, đưa focus đến **Tiếp tục sửa**. Escape đưa người dùng về ô nhập. |
| Quan sát các phiên Agent | 5 | 9 | Trước đây tên, công cụ, thư mục, trạng thái và lịch sử cùng chiếm màn hình. Nay mỗi Agent có một hàng; Agent đang bận xếp trước, mã task mở được ngay. Chi tiết kết nối và dòng thời gian có lối mở riêng. |
| Định hướng trên bảng | 7 | 8 | Bốn cột và màu trạng thái vốn đã dễ hiểu. Trước đây tiêu đề dự án nằm trên cùng nền với thanh công cụ, nhãn cột và nhãn thẻ cạnh tranh nhau. Dải tiêu đề mới gom tên, tiến độ và nút thêm. Đầu cột có biểu tượng trạng thái, số lượng và đường phân cách. |
| Đọc chi tiết công việc | 6 | 9 | Một task chưa phân loại từng dành ba hàng để nói chưa có mốc, hạn, nhãn. Thuộc tính có giá trị nay nằm trong lưới. Task chưa cần bàn giao cũng bỏ được khung kết quả rỗng; task đang chờ duyệt vẫn nêu rõ nếu thiếu kết quả. |
| Duyệt bàn giao và đọc lịch sử | 6 | 8 | Trước đây mỗi thẻ duyệt có thể hiện cả hai khối Markdown dài; lịch sử cũ đẩy ô bình luận xuống dưới. Nay kết quả hiện trước, **Cách kiểm tra** mở tại chỗ. Chi tiết hiện bốn hoạt động gần nhất và cho xem phần trước đó. |
| Bàn phím và chuyển động | 8 | 8 | Bản cũ đã có nhãn điều khiển, focus và chế độ giảm chuyển động. Bản mới bảo toàn luồng mở task bằng bàn phím, thêm điều hướng tab trong popup và khôi phục focus khi tiếp tục sửa bản nháp. Chưa đánh giá trực tiếp bằng trình đọc màn hình. |
| Sử dụng trên màn hình hẹp | 7 | 8 | Bản cũ cho cuộn Kanban theo chiều ngang nhưng popup nhiều phiên vượt đáy màn hình. Bản mới giới hạn vùng cuộn bên trong popup, giữ được header và hai tab. Kanban vẫn cần vuốt ngang để xem các cột sau; chế độ Danh sách phù hợp khi cần quét nhiều trạng thái cùng lúc. |

## Bằng chứng và cách duyệt

### VIB-10 · Thông báo

- Từ trang dự án, chuyển sang **Tài liệu API**. Cho một Agent bàn giao việc hoặc bình luận. Thông báo trong app vẫn xuất hiện trên màn hình đang xem.
- Để nhận tin khi dùng ứng dụng khác, mở **Chờ tôi duyệt → Báo ngoài tab** và cho phép thông báo trong trình duyệt. Giữ tab VibeBoard mở, chuyển sang cửa sổ khác rồi cho Agent bàn giao.
- Khi quay lại, các cập nhật chờ được gộp theo công việc. Bảng đối chiếu 20 sự kiện gần nhất và danh sách việc còn chờ duyệt. Một bàn giao vẫn đang chờ có thể được phát hiện dù đã trôi khỏi 20 sự kiện; bình luận cũ hơn vẫn đọc được trong lịch sử task. Không phát lại lịch sử ở lần đầu mở bảng. Thử nghiệm tự động mô phỏng quyền và việc chuyển trạng thái tab; việc hiển thị banner hệ thống thực tế còn phụ thuộc trình duyệt, hệ điều hành và chế độ tập trung.

### VIB-11 · Bản nháp

- Nhập một tiêu đề rồi nhấn Escape. Nội dung vẫn ở nguyên vị trí; hai hành động hiện ở chân biểu mẫu. Nhấn Escape lần nữa để sửa tiếp. Sau đó thử **Hủy → Bỏ thay đổi**.
- Thử cả form công việc và dự án, nút đóng và nhấp ra ngoài. Ở 320 px, có thể dùng cả hai nút trong khung nhìn. Xác nhận đóng tab hoặc tải lại trang dùng giao diện gốc của trình duyệt.

### VIB-12 · Phiên Agent

- Với cùng 4 Agent, 5 phiên và 5 sự kiện, ở khung 320 × 568, popup mặc định giảm từ **801 xuống 333 px**. Nội dung giảm từ **154 xuống 42 từ** theo cách đếm bằng khoảng trắng. Mở hai phiên của một Agent đưa chiều cao lên 437 px.
- Mở **Phiên** để xem ai đang xử lý việc nào. Bấm mã việc để đọc task, hoặc số phiên để đối chiếu đường dẫn, công cụ và thời điểm kết nối. Mở **Hoạt động** để xem lịch sử.
- Ở chế độ tối 320 × 400 với 24 Agent, popup nằm trong khoảng y = 50–386 px. Phần danh sách cuộn độc lập. Khi tên task bị cắt trên điện thoại, người dùng vẫn mở được task để đọc toàn bộ.

### VIB-13 · Phân cấp và nội dung

- Trên bảng dự án, đối chiếu tổng công việc và số hoàn tất ở đầu trang với số ở mỗi cột. Màu thư mục nhận diện dự án, còn màu trong tiêu đề cột dành cho trạng thái.
- Mở task chưa có mốc, hạn, nhãn. Chỉ các thuộc tính đã điền xuất hiện. Mở một task có đủ dữ liệu để kiểm tra các giá trị, hoặc bấm **Chỉnh sửa** để bổ sung.
- Với task có hơn bốn hoạt động, bấm **Xem … hoạt động trước** để mở toàn bộ lịch sử theo thứ tự thời gian. Ở hộp duyệt, mở **Cách kiểm tra** khi cần tái hiện kết quả, rồi thu gọn để trở lại danh sách.
- Trong cài đặt dự án, tiêu đề **Mốc** và **Nhãn** dẫn thẳng đến danh sách và thao tác. Hướng dẫn nhập JSON vẫn nêu điều kiện dự án chưa có việc. Hướng dẫn Agent giữ nguyên lệnh có thể sao chép và đường đến tài liệu cho Codex hoặc Cursor.
