# Nhật ký thay đổi

Mỗi phiên bản ghi những gì người dùng bảng hoặc Agent thấy khác đi. Phiên bản theo [SemVer](https://semver.org/lang/vi/): `patch` sửa lỗi và chỉnh giao diện, `minor` thêm tính năng, `major` đổi API, MCP hoặc dữ liệu theo cách không tương thích. Tăng bằng `pnpm bump patch|minor|major`.

## 1.23.1 · 2026-12-11

- Tiêu đề nhóm thu gọn rõ cấp hơn: chữ lớn và đậm hơn, nội dung thụt vào với đường dẫn nhẹ; thống nhất biểu mẫu công việc, thông tin phụ và cài đặt dự án.
- Hàng điều kiện lọc mở/đóng mượt để Kanban trượt theo, kể cả khi nhãn hoặc số lượng kết quả xuống dòng trên điện thoại. Giữ đúng tiêu điểm bàn phím và tôn trọng chế độ giảm chuyển động.

## 1.23.0 · 2026-12-11

- Biểu tượng Agent, ngày/đêm và đồng bộ trên header chuyển động liên tục; dừng khi ẩn tab, ra khỏi vùng nhìn hoặc bật giảm chuyển động.
- Giữ bản nháp góp ý tài liệu khi đóng, đổi bản hoặc xem thay đổi; giữ nguyên nội dung và đoạn trích trong lúc viết.
- Hiện các điều kiện đang lọc để gỡ nhanh; Danh sách có hạn chót và sắp xếp sớm/muộn, luôn đặt việc chưa có hạn ở cuối.
- Đặt Trả lại cạnh Duyệt trong chi tiết công việc, có ô lý do và bảo vệ bản nháp. Thu gọn thông tin phụ trên điện thoại và các trường bổ sung khi tạo việc.
- Cài đặt dự án tách rõ thông tin chung chờ lưu với mốc và nhãn lưu riêng; thu gọn nhập/xuất và báo đúng phần vừa lưu.

## 1.22.7 · 2026-12-11

- Header gọn hơn: một biểu tượng Iconly AI Square Spark kèm số Agent đang làm, bấm để xem đầy đủ các phiên. Biểu tượng sáng/tối dùng chuyển động Iconly; nút giữ vùng chạm rộng trên điện thoại và tôn trọng chế độ giảm chuyển động.

## 1.22.6 · 2026-12-11

- Khung góp ý gọn hơn, mở sát đoạn vừa chọn và tự đổi phía khi gần mép vùng đọc. Khi cuộn, khung đi cùng đoạn chọn, luôn nằm trong vùng nhìn thấy và giữ nội dung đang nhập.

## 1.22.5 · 2026-12-11

- Khung góp ý theo đoạn nổi trong vùng đọc và giữ bản nháp khi cuộn, kể cả ở cuối tài liệu.

## 1.22.4 · 2026-12-11

- Nhấp nhiều lần để chọn đoạn cuối tài liệu vẫn mở được Góp ý khi trình duyệt chọn thêm ngắt dòng cuối đoạn.

## 1.22.3 · 2026-12-11

- Nút Góp ý hiện phía trên vùng chọn khi đoạn cuối tài liệu nằm sát chân panel.

## 1.22.2 · 2026-12-11

- Ô góp ý cả tài liệu nằm trực tiếp trên trang đọc. Lịch sử có số phiên bản và nằm cạnh thao tác xem thay đổi. Bấm nền để đóng ảnh phóng lớn.

## 1.22.1 · 2026-12-11

- Xem thay đổi của tài liệu: vạch đỏ, xanh thẳng và nằm gọn trong khung; các đoạn cùng thêm hoặc cùng bỏ liền nhau gộp thành một.

## 1.22.0 · 2026-12-11

- Tài liệu có lịch sử phiên bản: chọn một bản để xem, xem chỗ thêm và bỏ so với bản trước, khôi phục.
- Góp ý trên tài liệu: bôi đen một đoạn rồi ghi điều cần sửa. Agent nhận kèm đúng đoạn đó, sửa xong thì đánh dấu đã xử lý.

## 1.21.0 · 2026-12-11

- Mỗi dự án nhớ bộ lọc, từ khóa tìm công việc và tài liệu, tab đang mở và thứ tự danh sách trên trình duyệt.
- Nền khi rê chuột lên tài liệu bám theo góc bo của danh sách.

## 1.20.8 · 2026-12-11

- Nút tải lại trang dùng cùng nền hổ phách với nút câu hỏi của Agent, ở cả giao diện sáng và tối.

## 1.20.7 · 2026-12-11

- Header gom phiên Agent thành dãy mascot, hiển thị số câu hỏi trên biểu tượng tin nhắn và đánh dấu bản cập nhật bằng nút tải lại màu xanh.

## 1.20.6 · 2026-12-11

- Thanh đầu trang thu gọn tên dự án thành mã và báo đồng bộ bằng ba biểu tượng mây động. Rê chuột hoặc dùng bàn phím để xem giờ đồng bộ hay lý do mất kết nối.

## 1.20.5 · 2026-12-11

- Khi có bản mới, nút tải lại với biểu tượng Iconly Pro chuyển động xuất hiện trên thanh đầu trang, giúp bảng công việc có thêm không gian.

## 1.20.4 · 2026-12-11

- Khi đổi dự án, thẻ ở mọi cột Kanban cùng trượt một đoạn ngắn trong 420 ms, kể cả khi danh sách dài.

## 1.20.3 · 2026-12-11

- Thẻ Kanban giảm tốc đến đúng vị trí khi đổi giữa tất cả công việc và một dự án, kể cả khi danh sách Chờ duyệt hoặc Hoàn tất rất dài.

## 1.20.2 · 2026-12-11

- Bối cảnh dự án ghim ở đầu tab Tài liệu, thay cho nút ở dòng tiêu đề.

## 1.20.1 · 2026-12-11

- Agent chỉ tạo tài liệu khi bạn yêu cầu, không tự tạo khi thấy kết quả dài.

## 1.20.0 · 2026-12-11

- Mỗi dự án có tab Tài liệu để xem tập trung báo cáo, kế hoạch, bài viết Agent làm ra: tìm theo tên, đọc, sao chép, tải về. Agent ghi kết quả dài vào đây và gắn với công việc, nên kết quả trong công việc chỉ còn một hai câu.

## 1.19.0 · 2026-12-11

- Mỗi dự án có trang Bối cảnh để ghi điều mọi Agent cần biết: mục tiêu, yêu cầu, điều đã chốt. Agent đọc phần này mỗi khi nhận việc, và chỉ đề xuất thêm được; bạn duyệt mới lưu.

## 1.18.4 · 2026-12-11

- Bỏ dải nền trắng sau tay kéo trong logs và khối mã, kể cả khi hệ thống luôn hiển thị thanh cuộn.

## 1.18.3 · 2026-12-11

- Thanh cuộn trong khung logs và khối mã có tay kéo bo tròn, rãnh trong suốt và khoảng lùi ở hai đầu.

## 1.18.2 · 2026-12-11

- Mục Hệ thống mở thành bảng bên phải như Dung lượng, không còn rời trang đang xem.
- Cuối thanh bên xếp lại theo mức hay dùng: Hệ thống, Dung lượng, Hướng dẫn Agent, Tài liệu API.

## 1.18.1 · 2026-12-11

- Trang Hệ thống: mục Nhật ký đổi tên thành Logs, gồm Hoạt động và Cập nhật.

## 1.18.0 · 2026-12-11

- Bảng chạy ngầm trên macOS: cài một lần bằng `pnpm board install`, từ đó tự chạy khi đăng nhập, tự bật lại khi lỗi và tự cập nhật khi có commit mới trên `main`. Bản mới bị lỗi thì bảng giữ bản cũ.
- Trang Hệ thống ở cuối thanh bên: RAM, CPU, thời gian chạy, nhật ký, nút khởi động lại và cập nhật.
- Trang đang mở báo khi bảng đã cập nhật để bạn tải lại.
- Chạy thêm một bảng khi cổng đã có bảng khác thì dừng ngay, không còn đụng vào dữ liệu của bảng đang chạy.

## 1.17.1 · 2026-12-11

- Nút trạng thái Agent và danh sách phiên dùng cùng mascot với thẻ Kanban. Agent chờ phản hồi hiển thị tĩnh và được tách khỏi số Agent đang làm.

## 1.17.0 · 2026-12-11

- Thẻ Kanban hiển thị Clawd cam, Codex xanh và robot GitHub Copilot. Mascot chuyển động khi Agent đang làm việc và đứng yên khi chờ phản hồi hoặc bật giảm chuyển động.

## 1.16.0 · 2026-12-11

- Agent chuyển được công việc sang Hoàn tất khi bạn bảo. Mặc định Agent vẫn bàn giao qua Chờ duyệt, và không hoàn tất được khi còn góp ý của bạn chưa đọc.

## 1.15.2 · 2026-12-11

- Ô tìm công việc chỉ hiển thị một nút xóa khi nhập từ khóa.

## 1.15.1 · 2026-12-11

- Ảnh đính kèm gọn hơn: khi soạn chỉ thấy ảnh nhỏ dưới ô nhập, có nút bỏ ảnh, không còn đoạn mã trong chữ. Trong công việc, bình luận và câu hỏi, ảnh hiện cùng một cỡ nhỏ; bấm vào để xem lớn.
- Bảng không còn lỗi khi máy chủ bản cũ chưa khởi động lại sau lần thêm các bước.

## 1.15.0 · 2026-12-11

- Agent chia công việc thành các bước và đánh dấu khi xong từng bước: thẻ Kanban hiện tiến độ, ví dụ 3/5, và chi tiết công việc hiện từng bước cùng bước đang làm.

## 1.14.1 · 2026-12-11

- Nút xóa và thông báo lỗi ở nền tối trở lại màu đỏ rõ, thay cho màu nâu vàng khó nhận ra. Nền sáng giữ nguyên.

## 1.14.0 · 2026-12-11

- Hỏi xong, Agent đứng chờ và tự làm tiếp ngay khi bạn trả lời trên bảng, không cần nhắn trong chat nữa. Dưới mỗi câu hỏi có dòng cho biết Agent đang chờ hay không.

## 1.13.0 · 2026-12-11

- Khi Agent hỏi, header hiện biểu tượng động kèm số câu hỏi. Bấm vào để trả lời: chọn nhanh một phương án Agent đưa ra, hoặc mở ô nhập để ghi thêm hay tự viết. Chi tiết công việc và mục Chờ tôi duyệt cũng trả lời được như vậy.

## 1.12.0 · 2026-12-11

- Mục Dung lượng ở cuối thanh bên cho biết bảng đang dùng bao nhiêu ổ cứng, từng dự án chiếm bao nhiêu, và xóa được công việc đã xong theo dự án và thời gian. Có thể bật tự động xóa sau 30, 90, 180 hoặc 365 ngày; mặc định giữ mãi.

## 1.11.0 · 2026-12-11

- Đính ảnh vào mô tả, kết quả và bình luận: dán, kéo thả hoặc bấm "Thêm ảnh". Agent xem được ảnh khi mở task và gửi lại ảnh kết quả khi bàn giao. Ảnh đi theo khi xuất, nhập dự án và bị xóa cùng task.
- Bình luận trong chi tiết công việc hiện dạng Markdown như mô tả và kết quả.

## 1.10.0 · 2026-12-11

- Agent hỏi được bạn bằng câu hỏi riêng: thẻ Kanban hiện nhãn "Cần bạn trả lời", câu hỏi nằm đầu mục Chờ tôi duyệt kèm ô trả lời ngay tại đó. Trả lời xong thì nhãn tự hết.

## 1.9.0 · 2026-12-11

- Agent hỏi việc tiếp theo thì được gợi ý trước việc bạn vừa trả lại, rồi việc đang làm hoặc chờ duyệt có bình luận mới của bạn; bạn chỉ cần nhắn "làm việc tiếp theo" mà không phải nhớ mã task.

## 1.8.0 · 2026-12-11

- Task đang có một phiên Agent làm thì Agent hoặc phiên khác không nhận hay chuyển đi được nữa, tránh hai bên sửa đè nhau. Khóa tự mở khi bàn giao, khi phiên đó đóng hoặc mất kết nối, hoặc khi bạn chuyển task khỏi Đang làm; bạn thì không bị khóa.

## 1.7.0 · 2026-12-11

- Agent không bàn giao được task khi bạn vừa bình luận, trả lại kèm góp ý hoặc sửa yêu cầu mà Agent chưa đọc. MCP server trả về đúng góp ý đó, và nhắc sớm ngay khi Agent cập nhật hay bình luận trên task.

## 1.6.9 · 2026-12-10

- Thẻ Kanban không còn nút kéo khi dùng chuột (kéo ở đâu trên thẻ cũng được); nút vẫn hiện khi đi tới bằng phím Tab để kéo bằng bàn phím (Space, phím mũi tên, Space) và trên màn hình cảm ứng.

## 1.6.8 · 2026-12-10

- Thanh bên dùng màu rê chuột thông thường, đổi ngay khi chuột vào và trở lại ngay khi chuột ra, thay cho vệt sáng động mờ dần và trượt giữa các dòng, vốn trông như nháy hai màu. Bỏ lớp nền phụ của bản 1.6.7.

## 1.6.7 · 2026-12-10

- Sửa lỗi mục đang chọn ở thanh bên nháy màu khi rê chuột lên: nền của nó giữ nguyên trong lúc vệt sáng hiện dần.

## 1.6.6 · 2026-12-10

- Tiêu đề cột Kanban cao bằng nhau dù cột trống hay có task (trước đây cột có task cao hơn 3px vì nút thêm).

## 1.6.5 · 2026-12-10

- Sửa lỗi thẻ Kanban thỉnh thoảng nhảy khi thả hoặc khi Agent đổi thẻ: một thẻ đang trượt dở mà bảng vẽ lại giờ trượt tiếp từ chỗ đang hiển thị, không còn giật về vị trí sai rồi trượt lại.

## 1.6.4 · 2026-12-10

- Icon động trong toast chạy liên tục suốt lúc toast hiện, thay vì chạy một lần rồi dừng.

## 1.6.3 · 2026-12-10

- Thanh cuộn ngang của Kanban mảnh, bo tròn, nền trong suốt thay cho thanh có nền vuông.
- Con trỏ trên thẻ Kanban luôn là mũi tên, không còn đổi qua lại với bàn tay ở góc thẻ và khe giữa các thẻ; nút kéo vẫn là bàn tay nắm.

## 1.6.2 · 2026-12-10

- Trang Chờ tôi duyệt: phần nút Duyệt, Trả lại hiện cùng lúc với thẻ, không còn cao dần lên sau khi mở trang.
- Toast nhỏ gọn hơn và rõ loại: mỗi loại (thành công, lỗi, cảnh báo, thông tin, đang xử lý) có ô màu và icon động Iconly Pro riêng; thanh thời gian cùng màu.
- Nền giao diện tối bớt ngả vàng.

## 1.6.1 · 2026-12-10

- Sửa lỗi thẻ mất viền vài giây khi Agent tạo hoặc chuyển task: hiệu ứng sáng lên giờ vẽ bằng outline bên ngoài thẻ, không còn đè lên viền.

## 1.6.0 · 2026-12-10

- Phối lại màu theo kiểu Muted Colors: mọi màu (trạng thái, ưu tiên, dự án, nhãn, viền sáng thẻ Agent) dịu hơn với độ bão hòa thấp, độ sáng giữ nguyên; nền, chữ, viền chuyển sang xám ấm; nút chính màu nâu đen ấm. Áp dụng cho cả giao diện sáng và tối, chữ vẫn đạt độ tương phản WCAG AA.

## 1.5.6 · 2026-12-10

- Sửa lỗi vùng xám quanh "Cách kiểm tra" trong hộp Chờ duyệt nhảy 4px ở cuối khi thu gọn (và ở đầu khi mở): khoảng cách giờ co giãn cùng phần nội dung.

## 1.5.5 · 2026-12-10

- Bố cục cân đối: nội dung Chờ tôi duyệt rộng bằng hàng tiêu đề (tới mép nút Thêm công việc); trang Tài liệu API có tiêu đề cùng dáng các trang khác và cột chữ khít với mục lục. Mép trái, phải của mọi trang thẳng hàng ở màn hình rộng, vừa và điện thoại.

## 1.5.4 · 2026-12-10

- Gỡ con trỏ chuột riêng (VIB-18 đến VIB-20); trang dùng lại chuột của máy ở mọi nơi.

## 1.5.3 · 2026-12-10

- Sửa lỗi chuột máy và con trỏ riêng cùng hiện khi di chuột: chuột máy giờ được ẩn bằng một lớp cố định, không còn bị bật lại mỗi khi trình duyệt báo chuột rời một phần tử vừa được vẽ lại. Chuột máy chỉ hiện lại khi chuột rời trang, cửa sổ mất focus hoặc tab bị ẩn.

## 1.5.2 · 2026-12-10

- Con trỏ chuột mới: mũi tên bo tròn, nền sáng viền đậm, bóng mờ nhẹ, vẫn xoay theo hướng di chuyển; ô nhập có con trỏ chữ I riêng, nút bị khóa có mũi tên mờ.
- Sửa lỗi thỉnh thoảng hiện lại chuột của máy: nhấn phím, nhấp chuột phải hay trỏ vào ô nhập không còn đổi về chuột máy; con trỏ chỉ nhường chỗ khi chuột rời trang, tab bị ẩn hoặc trong iframe.

## 1.5.1 · 2026-12-10

- Mũi tên dùng Cursor của Animate UI, thu nhẹ khi nhấn chuột trái và bám đúng điểm thả khi kéo thẻ Kanban.
- Giao diện dùng Google Sans Flex với độ bo chữ 100, gồm đầy đủ dấu tiếng Việt. Phông chữ được tải từ VibeBoard.

## 1.5.0 · 2026-12-10

- Con trỏ chuột xoay mượt theo hướng rê. Đầu mũi tên bám sát tọa độ thật trên nút và thẻ. Khi nhập liệu, giữ chuột kéo thẻ hoặc bật giảm chuyển động, VibeBoard dùng con trỏ hệ thống.

## 1.4.5 · 2026-12-10

- Viền nút **Thêm công việc** trong cột Kanban trống có nét dài 3 px, dày 1,5 px và cách nhau 2 px.

## 1.4.4 · 2026-12-10

- Bổ sung thanh tiến độ cạnh số công việc đã hoàn tất. Nút **Thêm công việc** trong cột Kanban trống dùng nét đứt ngắn, dài và dày 1,5 px.
- Toast hiển thị lại thanh đếm ngược của Animate UI. Khi chuyển sang tab hoặc cửa sổ khác, bộ đếm có thể tạm dừng và tiếp tục khi quay lại.

## 1.4.3 · 2026-12-10

- Tiến độ dự án gộp thành số việc đã hoàn tất trên tổng số, ví dụ **5/6 công việc**. Mỗi mức ưu tiên có một chấm màu, biểu tượng xóa dùng màu đỏ và viền nét đứt ở cột trống dày 2 px.
- Trong cài đặt dự án, mốc và nhãn hiển thị thành những dòng gọn. Chọn thêm hoặc sửa để mở các trường ngay trong danh sách.

## 1.4.2 · 2026-12-10

- Logo Agent dùng nền trong suốt, mức ưu tiên hiển thị bằng chữ. Thẻ đang làm có một nét xanh dương chạy dọc mép ngoài; bật giảm chuyển động để dùng viền tĩnh.
- Popover bỏ thay đổi gọn hơn và đóng xong trước khi đóng biểu mẫu. Hướng dẫn Agent dùng Sheet trượt từ cạnh phải.
- Dùng Animate UI để mở hướng dẫn kiểm tra, xem hoạt động cũ, cập nhật số bộ lọc và phản hồi khi sao chép Markdown có định dạng.

## 1.4.1 · 2026-12-10

- Toast tiếp tục tính thời gian khi rời cửa sổ hoặc tab. Popover xác nhận bỏ bản nháp mở ngay phía trên nút Hủy.
- Avatar dùng logo SVG của 17 công cụ Agent, có biểu tượng robot cho tên tự đặt.
- Tiêu đề dự án dùng nền trang, số công việc hiện dạng chữ. Thả thẻ giữa các cột Kanban không còn làm tiêu đề ở cột khác nhảy dòng do thanh cuộn dọc tạm thời.

## 1.4.0 · 2026-12-10

- Thông báo hoạt động Agent theo người dùng khi chuyển màn hình. Có thể bật thông báo hệ thống cho lúc đang ở tab hoặc ứng dụng khác.
- Biểu mẫu xác nhận bỏ thay đổi ngay ở chân panel. Bảng Agent tách danh sách phiên và hoạt động, mở chi tiết theo nhu cầu.
- Làm mới tiêu đề dự án và các cột Kanban. Chi tiết công việc tập trung vào trường có dữ liệu, lịch sử gần nhất và kết quả bàn giao. Trong hộp duyệt, bấm **Cách kiểm tra** để mở hướng dẫn.

## 1.3.1 · 2026-12-10

- Thẻ mà một Agent đang kết nối đang làm nổi bật trên Kanban: hai vệt sáng xanh, tím chạy quanh viền, nền và quầng nhạt, biểu tượng động cạnh tên Agent. Viền đứng yên khi bật giảm chuyển động, tắt khi Agent ngắt kết nối.

## 1.3.0 · 2026-12-10

- Kanban: kéo thẻ để sắp lại thứ tự trong cột hoặc chèn vào giữa hai thẻ của cột khác; một vạch chỉ chỗ thẻ sẽ rơi vào. Thứ tự được lưu (migration 007) và giữ nguyên sau khi tải lại.
- API: PATCH /tasks/:id nhận `placeBefore`; chỉ đổi chỗ thì không tăng phiên bản, không ghi lịch sử. Task mới và task vừa đổi cột lên đầu cột.
- Form công việc và form dự án hỏi lại trước khi đóng khi còn nội dung chưa lưu; tải lại trang cũng được trình duyệt cảnh báo.
- Khối code trong mô tả, kết quả dùng Code Block (shadcn + Animate UI): tên ngôn ngữ, nút sao chép riêng, tô màu cú pháp theo giao diện sáng, tối.
- Sao chép kết quả cho HTML sạch, dán sang nơi khác không kèm khung giao diện.
- Form công việc chia nhóm Phân loại (lưới hai cột) và Bàn giao.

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
