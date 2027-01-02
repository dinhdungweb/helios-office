## 02/01/2027 · LV-07 / CT-02 / CT-07 / WP-06 · Tự cuộn trên mobile

- Trên production a816afc, sau khi có 7 bình luận, ô soạn ở cuối nhưng bình luận mới ở đầu danh sách. Trên màn hình 390 và 320 px, dòng mới nằm ngoài vùng nhìn thấy ở phía trên. Cả 7 bình luận đã được xác nhận lưu một lần và đã dọn cùng đơn thử.
- Đã mở lại trên Chrome ở 390 px các trang 1Office Trial [đơn 340](https://trial.1office.vn/apps/approval-absence-absence/view?ID=340), [hợp đồng 351](https://trial.1office.vn/apps/personnel-contract-contract/view?ID=351), [phụ lục 7317](https://trial.1office.vn/apps/personnel-contract-appendix/view?ID=7317) và [bài 2680](https://trial.1office.vn/social/detail?ID=2680). Đã đối chiếu tab bên cạnh, ô nhập và chỗ trả lời. Ba hồ sơ trống, bài có một bình luận. Không ghi vào Trial. Cách tự cuộn theo mã đã lưu thực hiện theo yêu cầu của người dùng.
- Đã thử bản dựng web cục bộ trên Google Chrome với 10 bình luận chính và 7 phản hồi mồi ở mỗi phân hệ. Tại 320 và 390 px, gửi mới và trả lời trong luồng dài đều cuộn một lần tới đúng dòng. Thử thêm khung xem nhanh và chia đôi Đơn từ, Hợp đồng ở 320 px. Đổi tab, mở lại và tải lại không cuộn thêm. Ở 1.440 px, không có lượt tự cuộn nào.
- Trên đơn thử 320 px, đã kiểm tra gửi thất bại giữ nháp, đổi tab khi chờ phản hồi, hai bình luận trùng nội dung và bình luận dài hơn màn hình. Đã qua 297 kiểm thử giao diện, kiểm tra lint tệp thay đổi và dựng web. Mobile dùng mô phỏng cảm ứng, chưa kiểm tra điện thoại vật lý.

## 02/01/2027 · LV-07 · Bình luận trên đơn không phải đợi lịch sử

- Nhật ký production của lượt thử desktop cho thấy lúc 10:31:08 API trả 201, đọc lại đơn và lịch sử trả 200, máy chủ web cũng trả 200 trong cùng giây. Thời điểm ghi nhật ký bình luận là 10:31:08.252. Công cụ kiểm tra không thấy dòng mới trong 20 giây, mở lại thấy đúng một bản. Chưa có dữ liệu phía trình duyệt để kết luận nguyên nhân duy nhất của lượt đó.
- Trên Chrome HELIOSOFFICIAL, đã mở đơn vắng mặt 340 ở 1Office Trial, đối chiếu vị trí Thảo luận, Liên quan và ô nhập. Đã gửi trên đơn QA cục bộ cùng hồ sơ Chrome, thấy nội dung ngay và còn đúng một dòng sau khi tải lại. Không ghi dữ liệu trên Trial hay production trong lần sửa này.
- Trên bản dựng cục bộ, đặt độ trễ mạng 2,4 giây và giữ phản hồi lịch sử sau khi lưu trong 22 giây. Bản cũ lưu trong 25 ms nhưng mất 22,19 giây mới thấy bình luận. Bản sửa dùng dữ liệu đã lưu từ API, không tải lại cả trang trong thao tác gửi. Trên desktop 1.440 px, chi tiết, xem nhanh và chia đôi đều hiện sau khoảng 2,50 giây. Trang chi tiết ở 390 và 320 px mất lần lượt 2,54 và 2,53 giây. Kiểm tra cảm ứng bằng Chrome mô phỏng.
- Thử nhập tiếp, chuyển tab, gửi phản hồi, đợi hơn 22 giây và tải lại. Mỗi nội dung đã gửi còn một dòng, bản nháp tiếp theo giữ nguyên trước khi tải lại. Đã thử thêm gửi, sửa, trả lời nhiều cấp, hủy xóa và xóa tại ba cách mở trên cả ba kích thước. Kiểm tra hồi quy Hợp đồng, Phụ lục và Bảng tin trên desktop cũng đạt.
- Đạt 3.221 kiểm thử đơn vị API, 165 kiểm thử tích hợp, 296 kiểm thử giao diện, build API và web, lint tệp thay đổi và kiểm tra phạm vi chức năng. Chưa triển khai production.

## 02/01/2027 · WP-06 / LV-07 / CT-02 / CT-07 · Nhập bình luận khi mạng chậm

- Trên Chrome HELIOSOFFICIAL, đã mở đơn 340, hợp đồng 351, phụ lục 7317 và bài 2680 ở 1Office Trial. Hợp đồng và phụ lục hiển thị khung chờ trước khi ô thảo luận xuất hiện. Đã mở hợp đồng HOFF đang có bình luận cũ. Không ghi dữ liệu trên Trial hay hồ sơ thật.
- Trên bản HOFF 1df6773 với dữ liệu QA, giữ các tệp JavaScript, nhập 7 ký tự rồi tiếp tục tải. Cả 8 lượt ở 1.440 và 390 px đều mất chữ khi React khởi tạo. Bản sửa chỉ hiển thị khung chờ trong HTML ban đầu. Ô nhập và bộ chọn tệp xuất hiện khi React sẵn sàng. Ô trả lời và sửa mở trực tiếp sau thao tác của người dùng.
- Kiểm thử HTML ban đầu đã bắt được lỗi cũ. Trên bản build cục bộ, Chrome đạt 12/12 lượt cho Đơn từ, Hợp đồng, Phụ lục và Bảng tin ở 1.440, 390 và 320 px. Khi tạm ngừng tải JavaScript, khung chờ không nhận chữ. Gõ ngay lúc ô xuất hiện giữ đủ chữ tiếng Việt và bật Gửi. Đã thử gửi, trả lời, giữ nháp khi đổi tab, sửa, tải lại, hủy xóa, xóa và đếm bình luận. Hai chiều rộng nhỏ dùng chế độ mô phỏng cảm ứng.
- Đạt 295 kiểm thử giao diện, kiểm tra kiểu dữ liệu web, lint hai tệp mã đã sửa và build web. Thay đổi chỉ ở giao diện, không cần migration.

## 02/01/2027 · LV-07 / LV-04 / CT-02 / CT-07 / WP-06 / ST-03 · Trả lời, sửa và xóa bình luận

- Chrome HELIOSOFFICIAL đã mở đơn vắng mặt 340, hợp đồng 351, phụ lục 7317 và bài 2680 trên 1Office Trial. Đã đối chiếu vị trí thảo luận, tab cạnh bên và ô soạn với HOFF local. Không ghi dữ liệu trên Trial trong đợt này. Thao tác trên bình luận của chính mình theo lần đối chiếu Bảng tin ngày 01/01.
- Dùng chung danh sách thảo luận và menu tác vụ trên desktop và mobile. Trả lời một phản hồi vẫn nằm dưới bình luận gốc. Xóa gốc ẩn cả luồng và chặn tải tệp của luồng. Sửa chỉ cập nhật nội dung đã được máy chủ xác nhận. Bản cũ bị từ chối và giữ nội dung đang soạn.
- PostgreSQL QA giữ nguyên 5 bình luận trên đơn, 3 trên hợp đồng và 2 trên phụ lục khi thêm quan hệ phản hồi và phiên bản. Kiểm tra lại phạm vi hồ sơ, tác giả, phiên bản và hạn sửa ở API. Nhật ký chỉ lưu mã bình luận và mã tệp liên quan.
- Chrome local ở 1.440, 390 và 320 px đã thử trả lời, phản hồi tiếp, sửa, chuyển tab, tải lại, hủy xóa và xóa ở bốn loại thảo luận. Kiểm tra bộ đếm Bảng tin và cả ba chế độ xem Đơn từ. Khung Chia đôi trên điện thoại đã cuộn được đến nút gửi. Đã thử thay tệp, kiểm tra đường dẫn tệp sau khi xóa, sửa đồng thời từ hai tab và mô phỏng lệch giờ máy khách.
- Thử chuyển đơn sang cấu hình khóa thảo luận sau duyệt trong khi đang soạn. Gửi bị từ chối, giữ bản nháp, mở lại chỉ còn quyền đọc. Thử giới hạn 1 giờ và 0 giờ trên hợp đồng, kiểm tra nút sửa và xóa tự ẩn đúng hạn trên tab đang mở.
- Khung xem nhanh hợp đồng từng giữ danh sách cũ sau khi lưu. Đã thử lại hai kiểu xem nhanh và cửa sổ xem hợp đồng từ Cảnh báo. Mô phỏng lỗi tải sau khi lưu trên máy cục bộ, bấm **Tải lại** và đếm đúng một lần ghi. Tổng cộng 27 lượt thử cho 9 cách mở ở 3 chiều rộng bằng Chrome, gồm hai kích thước mô phỏng điện thoại.
- Đạt 3.208 kiểm thử API, 291 kiểm thử giao diện, build API và web, kiểm tra kiểu dữ liệu và kiểm tra phạm vi chức năng. Lint có 83 cảnh báo, không có lỗi. Chưa triển khai production.

## 01/01/2027 · AT-22 / LV-20 / AT-27 / AT-18 · Quên cả hai chốt một ca đêm

- Trên Chrome HELIOSOFFICIAL, tạo lịch Trial 1110, gửi một đơn 333 có hai dòng qua hai bước duyệt, xem chi tiết ngày và mục Phạt, tính lại, xuất Excel và hoàn duyệt. Trên HOFF QA cùng hồ sơ Chrome, thử sửa đơn, xem chi tiết, lưu nháp với dữ liệu mô phỏng, bỏ và thêm lại dòng Vào, chọn ngày Ra sai và sửa lại. Luồng gửi, duyệt và hủy được thử độc lập bằng dịch vụ thật và PostgreSQL tạm.
- Đã sửa hai điểm. Biểu mẫu hiển thị Vào ngày 21 và Ra ngày 22/12 cho ca ngày 21. OFF_TIME của ca thiếu cả hai chốt là 0 khi không có đơn vắng không lương. Giữ nguyên 1 ngày nghỉ không lý do trước khi duyệt đủ. Không tính trùng sang sáng hôm sau.
- [Báo cáo 6 mốc](test-reports/2027-01-01-at22-both-overnight.md) ghi 832/832 giá trị khớp cả trước và sau khi Calc tính lại bản sao HOFF. Mẫu mặc định 0 ₫, mẫu công ty chuyển từ 200.000 ₫ sang 68.000 ₫ khi duyệt đủ.

## 01/01/2027 · AT-22 / LV-20 / AT-27 / AT-18 · Bổ sung một chốt ca đêm

- Chrome HELIOSOFFICIAL, đối chiếu lịch 1109, chốt, đơn 331 và 332, hai bước duyệt, công, phạt, Excel và hoàn duyệt trên bảng 553 của Trial. Trên HOFF kiểm tra biểu mẫu và chi tiết QA với dữ liệu mô phỏng, thêm và bỏ dòng Vào, lưu nháp vào bộ nhận cục bộ. Kiểm tra luồng duyệt thực bằng dịch vụ và PostgreSQL tách biệt.
- Ngày chốt Ra 24/12 ánh xạ vào ca 23/12. Kiểm tra trùng, khóa kỳ, hạn mức theo ca và giữ ngày thực khi mở lại đơn. Đơn duyệt đủ ghi 460 phút, 0,9583 công, muộn 9 phút, sớm 11 phút mỗi ca. Không nhân đôi công hay phạt ở ngày kế tiếp.
- [Báo cáo 9 mốc](test-reports/2027-01-01-at22-overnight.md) ghi 2.404/2.404 giá trị khớp giữa Trial và HOFF mặc định trước và sau khi Calc tính lại bản sao HOFF. Tách riêng kết quả mẫu công ty trên dữ liệu giả, 68.000 ₫ mỗi ca đã duyệt. Không đổi cấu hình phạt.

## 01/01/2027 · WP-06 · Bình luận Bảng tin

### Cập nhật nhãn Đã sửa

- Đã mở lại bài 2680 và 2608 của 1Office Trial trong Chrome HELIOSOFFICIAL, kiểm tra vị trí bình luận, phản hồi và bố cục hẹp. Hai bài hiện không có nhãn sửa. Giữ vị trí cạnh Trả lời và thời gian đến giây theo lần trực tiếp sửa trên Trial đã ghi bên dưới.
- Khi sửa bình luận hoặc phản hồi, HOFF hiển thị **Đang lưu…** trong lúc chờ. API xác nhận nội dung đã lọc, tệp còn hiệu lực và thời gian sửa. Web cập nhật đúng dòng cùng với nhãn **Đã sửa**, giữ số đếm và kiểm tra phiên bản. Không chờ tải lại toàn bộ thảo luận. Tab và API cũ vẫn dùng luồng đọc lại.
- QA local cùng hồ sơ Chrome, cố ý làm chậm 3,4 giây lượt đọc danh sách sau khi sửa. Trước khi sửa mã, ô soạn đóng và nhãn xuất hiện sau 3.556 ms. Với bản mới, quan sát nội dung và thời gian mới cùng xuất hiện sau 75 ms trên desktop 1.920 × 791 và 69 ms với phản hồi trên khung 390 × 844. Các số đo tính từ lúc bấm cập nhật trong từng lần thử.
- Khi làm chậm phản hồi ghi 750 ms trên mobile, trạng thái đang lưu hiện trong lúc chờ, thời gian đổi cùng nội dung sau 866 ms. Tải lại vẫn đúng hai dòng và hai thời điểm. Với 5.010 ký tự, API từ chối, ô soạn giữ nguyên và dòng chưa có nhãn sửa. Đã dọn hai bình luận QA.

### Đồng bộ số bình luận với danh sách

- Mở lại bài 2680 trên 1Office Trial bằng Chrome HELIOSOFFICIAL. Bài còn một bình luận, bộ đếm hiển thị 1. Giữ cách tính cả phản hồi theo kết quả thử bên dưới.
- Trên HOFF, sau khi ghi thành công, máy chủ trả danh sách được phép xem trong cùng phản hồi. Bảng tin lấy bộ đếm từ đúng nhóm bình luận và phản hồi hiển thị. Bỏ các lượt tải lại trang sau thao tác này, giữ cách tải lại mặc định ở Đơn từ, Hợp đồng và Phụ lục. Bỏ qua kết quả tải cũ về sau khi ghi. Nếu đọc lại lỗi, nút Thử lại chỉ tải dữ liệu.
- Kiểm thử tự động gồm thêm, trả lời, sửa, xóa, phản hồi mất gốc, danh sách rỗng, ghi thất bại và đọc lỗi sau khi đã ghi thành công.
- Trên bản QA local, cùng hồ sơ Chrome, thử desktop 1.920 × 791 rồi chuyển sang 390 × 844. Đọc số đếm và số dòng trong danh sách ở cùng thời điểm sau mỗi thao tác. Kết quả khớp 0 → 1 → 2 → 2 → 3 → 2 → 0 khi gửi, trả lời, sửa, trả lời tiếp, xóa phản hồi giữa và xóa gốc. Kiểm tra thêm thu mở, tải lại và bài bên cạnh. Đã dọn ba bình luận thử.

### Đối chiếu luồng bình luận

- Trên Chrome HELIOSOFFICIAL, mở [Bảng tin Trial](https://trial.1office.vn/social) và [bài 2680](https://trial.1office.vn/social/detail?ID=2680). Tạo và sửa bình luận gốc rồi tạo và sửa phản hồi. Trả lời tiếp trên phản hồi. Cả hai phản hồi nằm cùng cấp dưới bình luận gốc. Bình luận gốc mới ở trên. Thử Hủy bỏ trước khi xóa. Xóa phản hồi giữa chỉ mất dòng đã chọn, xóa gốc làm mất cả luồng. Bộ đếm đi từ 1 lên 4, xuống 3 rồi về 1. Tải lại vẫn chỉ có bình luận ban đầu.
- Menu ba chấm khi trỏ chuột hiện Sửa bình luận và Xóa bình luận, rộng 240 px với hai dòng cao 38 px. Sửa tại dòng, có Hủy và biểu tượng gửi. Đã sửa nằm cạnh Trả lời và cho biết thời điểm sửa khi trỏ chuột. Không tự lặp tên tác giả ở phản hồi. Đã xem [bài 2608](https://trial.1office.vn/social/detail?ID=2608) có liên kết tên trong nội dung. Nhắc tên chủ động và cảm xúc thuộc WP-07 và WP-05. Trên khung 390 px, Trial bị cắt bên phải, HOFF bố trí gọn để vẫn dùng được các nút.
- [Tích hợp → Cài đặt hệ thống → Comments](https://trial.1office.vn/settings/admin-settings-app_settings) trên Trial đặt 24 giờ kể từ khi gửi. [Mạng nội bộ](https://trial.1office.vn/settings/social-social_settings) ghi 1.000 giờ cho bài viết. Không đổi cấu hình Trial. HOFF dùng AdminSetting của ST-03 với 24 giờ mặc định, riêng giá trị 0 được hiểu là không giới hạn và chưa xác minh trên Trial. API kiểm tra thời hạn khi nhận yêu cầu và trước khi ghi. Không lấy giờ sửa làm mốc. Chỉ quyền system.accounts.manage đọc và ghi chính sách. HOFF giữ phản hồi đã ẩn trong cơ sở dữ liệu và chặn tải tệp thuộc luồng đã ẩn.
- Cùng hồ sơ Chrome, thử HOFF local với PostgreSQL và MinIO trên desktop 1.920 px và các khung mô phỏng 390 × 844, 320 × 568. Kiểm tra sửa và hủy, phản hồi hai cấp, thứ tự, bộ đếm, tải lại, giữ nguyên luồng khác, menu mở lên khi thiếu chỗ, nháp có ảnh, đổi tệp, phím tắt, định dạng, emoji, lỗi 5.001 ký tự, hai tab ghi đồng thời. Kiểm tra hai tác giả trong giao dịch QA rồi hoàn tác. Đổi 24 xuống 2 giờ trên máy QA làm mất menu của bình luận khoảng 17 giờ tuổi, vẫn mở được Trả lời. Khôi phục 24 giờ trên mobile rồi tải lại, menu trở lại. Đối chiếu nhật ký hai lần ghi. Không thay đổi production.

### Kiểm tra sau triển khai WP-06

- Production đã nhận `8d4aa1d` trên web, API và worker. Đã thử trên bản sao PostgreSQL, kiểm tra bản sao lưu rồi áp `20270101001000_wp06_post_replies` bằng Prisma. Cả 191 migration đã hoàn tất. Trong lúc chuyển bản, 65 lần kiểm tra HTTPS tới đường dẫn kiểm tra sức khỏe đều trả 200. GitHub Actions bị khóa thanh toán. Máy chủ triển khai đã chạy 36 kiểm thử triển khai, 3.189 kiểm thử API, 165 kiểm thử tích hợp, 274 kiểm thử giao diện và kiểm tra backlog. ESLint có 82 cảnh báo và 0 lỗi.
- Chrome HELIOSOFFICIAL trên production ở 1.920 px và mô phỏng 390 px hiển thị Bảng tin trống và thời hạn 24 giờ trong Cài đặt hệ thống. Không đăng bài toàn công ty. Hai tài khoản QA kiểm tra bộ điều khiển và dịch vụ của bản đang chạy, dùng PostgreSQL production trong một giao dịch riêng. Đã kiểm tra trả lời, sửa hai cấp, xóa, giới hạn thời gian, quyền tác giả, xung đột khi sửa và bộ đếm 0 → 1 → 2 → 3 → 2 → 0. Kết nối thứ hai không thấy dữ liệu thử. Sau hoàn tác không còn bài, bình luận hay nhật ký thử.
- Đã thao tác giao diện trên bản QA cùng commit ở desktop và 390 px. Lần gửi đầu tiên có lúc số đếm cập nhật sau nội dung. Khi thử lại, bộ đếm chuyển từ 0 lên 1 mà không cần tải lại. Đã dọn dữ liệu thử.

### Thử trên bài viết thật của Bảng tin production

- Trên bản `8d4aa1d`, tạo một bài QA tạm trong phạm vi toàn công ty theo yêu cầu. Dùng Chrome HELIOSOFFICIAL với tài khoản Admin để gửi, trả lời, sửa bình luận gốc, sửa phản hồi, xóa riêng phản hồi và xóa gốc còn phản hồi. Hai lần sửa ở mỗi kích thước đều giữ nguyên số đếm và hiện “Đã sửa” sau khi tải lại. Desktop đã thử hủy xóa, mobile đã thử hủy sửa.
- Desktop 1.920 × 791 có số đếm 0 → 1 → 2 → 2 → 2 → 1 → 2 → 0. Chrome giả lập 390 × 844 có số đếm 0 → 1 → 2 → 2 → 2 → 3 → 2 → 0. Trả lời một phản hồi tạo dòng cùng cấp, xóa dòng giữa vẫn giữ dòng mới. Số đếm có lúc thay đổi muộn hơn giao diện vài phần mười giây, tự khớp sau khi lưu mà không phải tải lại.
- Đã đối chiếu tác giả, mã bài và 6 mã bình luận rồi dọn 1 bài, 2 bình luận gốc và 4 phản hồi. Bài viết, bình luận, lượt đọc, cảm xúc và tệp đính kèm bình luận đều về 0 như trước thử. Giữ nguyên 14 bản ghi kiểm toán. Tải lại ở cả hai kích thước đã thấy Bảng tin trống.

## 01/01/2027 · AT-22 / LV-20 / AT-27 / AT-18 · Hai đơn Vào và Ra cùng ngày

- Chrome HELIOSOFFICIAL trên 1Office Trial, lịch 1108, ngày 21/12/2026. Duyệt 329 chỉ có Vào, duyệt tiếp 330 đủ 460 phút, hoàn duyệt 329 chỉ còn Ra. Hoàn duyệt cả hai và lịch, dữ liệu ban đầu khớp. [Số liệu từng bước](test-reports/2027-01-01-at22-separate-punches.md).
- HOFF kiểm tra trùng theo chiều khi tạo, sửa và gửi, kể cả gửi đồng thời. Sửa tổng ngày nghỉ khi ca vắng hoàn toàn. Kiểm tra PostgreSQL hai thứ tự duyệt và đối chiếu 875 giá trị cả sau khi tính lại tệp bằng Calc. Dùng 14 công thức công ty trên dữ liệu giả. Không sửa giao diện hay công thức production.

## 01/01/2027 · AT-22 / AT-15 / AT-27 / AT-18 / LV-20 · Giải trình cả hai chốt cùng ngày

- Trên Chrome HELIOSOFFICIAL, đã mở bảng 553 của 1Office Trial với lịch 1107 và đơn 328. Trước khi hoàn tất hai bước duyệt vẫn vắng, sau duyệt có 2 lần quên, 460 phút, 0,9583 công. Đã hoàn duyệt đơn và lịch, đối chiếu lại 95 ô và bốn trang tính.
- Kiểm tra thành phần bảng và năm thẻ chi tiết HOFF trên máy với dữ liệu từ PostgreSQL tách biệt. Bảng mặc định giữ bốn số thập phân khi giải trình đủ hai chiều. Hiện IO, hai chốt từ đơn và đúng chiều, ưu tiên log gốc nếu trùng. Mẫu 553 không phạt. Giữ nguyên công thức HOFF, mô phỏng 200.000 ₫ trước duyệt và 68.000 ₫ sau duyệt cho trường hợp thử. [Báo cáo và phạm vi kiểm chứng](test-reports/2027-01-01-at22-both-punches.md).

## 31/12/2026 · AT-22 / LV-20 / AT-27 / AT-18 · Giải trình thiếu chốt

- Trên Chrome HELIOSOFFICIAL, dùng ca JGA của hồ sơ QA trên 1Office Trial. Đơn Vào 326 và đơn Ra 327 chỉ có hiệu lực khi duyệt xong. Cả hai ngày cho 460 phút, 0,9583 công, 9 phút muộn, 11 phút sớm, 1 lần quên và 0 ₫ phạt theo mẫu 553. Hoàn duyệt trả bốn trang tính về đúng dữ liệu trước khi gửi.
- Sửa chiều chốt bổ sung đơn lẻ, đếm chốt được duyệt theo ngày làm việc, giữ công thức phạt và tránh nhân đôi ở ngày nhiều ca. Xếp chốt theo giờ trong Excel. Đã chạy PostgreSQL tách biệt, đọc lại tệp HOFF, so 210 ô với Trial và tính lại trên bản sao bằng Calc. [Chi tiết](test-reports/2026-12-31-at22-missing-punch-request.md).

## 31/12/2026 · LV-07 / CT-02 / CT-07 / WP-01 / WP-06 · Thảo luận dùng chung

- Trên cùng hồ sơ Google Chrome, đối chiếu [Đơn vắng mặt](https://trial.1office.vn/apps/approval-absence-absence/view?ID=340&from=approval), [Hợp đồng](https://trial.1office.vn/apps/personnel-contract-contract/view?ID=351) và [Bảng tin](https://trial.1office.vn/social) của 1Office Trial. Kiểm tra vị trí ô nhập, mở định dạng bên trái, tệp, emoji và gửi bên phải, chuyển lịch sử và bố cục dưới từng bài. Không gửi bình luận lên Trial.
- [Hợp đồng 316](https://trial.1office.vn/apps/personnel-contract-contract/view?ID=316) mở form thêm phụ lục, đã hủy. Trial báo hợp đồng QA 7334 không tồn tại hoặc đã bị xóa nên chưa đối chiếu trực tiếp thảo luận trên phụ lục đã lưu. Dùng cùng mẫu với hợp đồng và kiểm tra riêng trên phụ lục QA của HOFF.
- Tách ô soạn và danh sách trong `apps/web/components/discussion`. Dùng chung trên chi tiết và khung xem đơn, hợp đồng, phụ lục và từng bài ở `/social`. Có phím Ctrl hoặc Cmd + Enter, khóa gửi khi chờ, giữ nội dung, định dạng và tệp khi chuyển tab hoặc gửi lỗi. Mỗi bản ghi giữ nháp riêng trong bộ nhớ khi màn hình còn mở, không khôi phục sau tải lại trang.
- API nhận chữ hoặc tệp, lọc định dạng, kiểm tra quyền theo bản ghi trước và sau khi tải tệp. Chỉ công bố tệp cùng giao dịch lưu bình luận và nhật ký. Bình luận cũ hiển thị như văn bản. Hợp đồng và phụ lục giới hạn 4.000 ký tự, đơn và bài viết 5.000 ký tự. Mỗi lần gửi tối đa 5 tệp, tổng 10 MB. Migration `20261231112000_lv07_ct02_wp06_discussions` thêm cột định dạng cho hợp đồng, phụ lục và bài viết cùng chỉ mục đọc bình luận theo bài.
- Thử trên HOFF local bằng hồ sơ nhân viên và quản trị, desktop 1.920 px và khung Chrome 390 × 844, 320 × 568. Đổi tab, đóng mở thẻ, sửa người theo dõi, gửi bằng phím tắt, thử vượt 4.000 ký tự ở hợp đồng và kiểm tra bản nháp kèm tệp. Đã gửi và đọc lại chữ, emoji và ảnh, thử gửi riêng tệp trên phụ lục, xác nhận tệp tải được và không lẫn với bản scan. Kiểm tra nhật ký và các loại tệp của cả bốn nơi trên dữ liệu QA local.
- Bảng tin dùng dữ liệu thật cho bài đã đăng toàn công ty. Đã thử hai bản nháp song song, gửi ở bài thứ nhất, xác nhận tổng bình luận và nháp ở bài thứ hai. Bài chưa đăng và bài của phòng ban không xuất hiện. Chưa làm phân phối bài theo nhóm, tạo bài, trả lời theo luồng, sửa hay xóa bình luận. Các bảng phụ vẫn có dữ liệu mẫu.
- Build API và web, kiểm tra kiểu, 3.150 kiểm thử API, 30 kiểm thử tích hợp guard và worker, 268 kiểm thử quy chuẩn giao diện và kiểm tra danh mục chức năng đều đạt. Lint toàn dự án còn 82 cảnh báo ở tệp ngoài phạm vi thay đổi, không có lỗi.
- GitNexus xếp mức rủi ro rất cao khi phân tích chung. Đã tách phần kiểm thử có hàm giả lập `create` trùng tên với nhiều luồng khác. Riêng mã ứng dụng ghi nhận 34 luồng qua `comments`, `timeline` và `SocialPage`. Đã rà lại giới hạn truy cập đơn, hợp đồng, phụ lục và bài viết cùng quyền tải tệp của từng nơi.

## 31/12/2026 · LV-04 / LV-07 / LV-32 / AP-20 · Chi tiết đơn từ

- Trên cùng hồ sơ Google Chrome, đối chiếu [đơn vắng mặt đã duyệt](https://trial.1office.vn/apps/approval-absence-absence/view?ID=340&from=approval), đơn đang duyệt và [mẫu xin nghỉ](https://trial.1office.vn/apps/approval-leave-leave/add) của Trial. Đơn vắng mặt không hiện thẻ người theo dõi trống. Mẫu xin nghỉ có trường tìm người trong phần tùy biến. Chỉ quan sát giao diện và thao tác mở, không gửi bình luận hoặc thay đổi đơn Trial.
- HOFF giữ quyền AP-20. Chủ đơn thêm người từ thanh thao tác nếu chưa có ai, sửa danh sách bằng bút trên thẻ khi đã có người. Hộp chọn tìm theo tên hoặc mã, hỗ trợ nhiều người, giữ người do quy trình chỉ định. Đã thử thêm, sửa, hủy, bỏ người cuối cùng, lưu một lần khi ô tìm đang mở và cuộn cuối trang. Đã mở lại bộ chọn trên form tạo đơn xin nghỉ.
- Tách thảo luận khỏi lịch sử hoạt động, thêm tab Liên quan theo quyền. Đã thử trạng thái trống, liên kết có quyền, thu gọn, đổi tab và xem quy trình. Kiểm tra nội dung cũ hiển thị nguyên văn, gửi chữ đậm kèm emoji và ảnh, gửi riêng ảnh, tải tệp, gửi bằng Cmd + Enter. Mục Đính kèm của đơn không đổi.
- Tái hiện lỗi mất bản nháp do thao tác chung xóa ô bình luận. Sau sửa, nội dung, định dạng và ảnh nháp vẫn còn khi lưu người theo dõi, đổi tab và khi API từ chối 5.020 ký tự. Chỉ xóa sau khi gửi thành công. Không lưu bản nháp qua tải lại trang.
- Kiểm tra local bằng dữ liệu QA riêng với đơn vắng mặt 29/12 từ 08:00 đến 12:30, trạng thái chờ và đã duyệt. Chrome toàn trang, Chia đôi, Trượt qua, khung 390 × 844 và 320 × 568, kiểm tra chiều rộng 768 px. Xác minh thanh thao tác không bị tiêu đề che, tệp mới chọn nằm trên thanh điều hướng và các menu định dạng, emoji khi phóng to. Chưa thử trên thiết bị thật.
- Migration `20261231101500_lv07_discussion_format` đã chạy local. Kiểm thử API gồm khóa thảo luận sau duyệt, gỡ quyền giữa lúc tải, tệp lỗi, lọc định dạng và nhật ký. Giới hạn HOFF cho một thảo luận là 5.000 ký tự và tối đa 5 tệp tổng 10 MB. Chưa đối chiếu hạn mức gửi với Trial.
- 468 kiểm thử API trong 38 bộ về đơn, duyệt, hợp đồng, quyền và tệp, cùng 268 kiểm thử quy tắc giao diện đều đạt. Nhật ký local ghi đủ 3 lần gửi và 5 lần đổi người theo dõi. Cả hai ảnh thuộc bình luận, không có tệp chờ. Kiểm tra trên bản build local, chưa triển khai production.

## 31/12/2026 · AT-11 / AT-27 · Thiếu chốt và vào lại sau khi đã ra

Trên Chrome HELIOSOFFICIAL, đối chiếu bảng 553 trên 1Office Trial bằng hai lượt dữ liệu của cùng một nhân sự QA. Xem chốt gốc, tổng hợp, phạt và tệp tính công. Sau khi hết ca, HOFF lấy lượt Ra cuối đã ghi nhận ở chế độ đầu/cuối, giữ chốt Vào sau đó trong nhật ký. Tách cờ thiếu chốt khỏi số lần quên chốt. Đã dọn lịch và chốt thử, tính lại và so khớp 95 giá trị ban đầu. Kiểm thử API, PostgreSQL, tổng hợp theo công thức và đọc lại Excel. Không chỉnh UI. Xem [bảng đối chiếu](test-reports/2026-12-31-at11-after-shift.md).

## 31/12/2026 · AT-11 / AT-13 / AT-24 · Chiều chấm công

Kiểm tra nhật ký gốc và kết quả trên production. Đã tái hiện chốt Vào 14h48 bị nhận thành Ra ở ca 08h30–18h và trường hợp Vào lại sau khi đã có Ra. Bộ tính giữ đúng chiều cho ca thường, ngày nghỉ, ca qua đêm và ca nhiều đoạn. Chốt máy không ghi chiều tiếp tục dùng quy tắc cũ. Khi nhân viên trở lại, giữ khoảng làm việc đã hoàn thành và chờ chốt ra cuối cùng. Không đổi bố cục giao diện. Kiểm thử bằng Jest và PostgreSQL tách biệt gồm đồng bộ, tính lại nhiều lần và ghi nhận giờ ra mới.

## 31/12/2026 · DV-08 · IP động cho từng điểm chấm công Wi-Fi

Trên Chrome, quản trị viên [1Office Trial](https://trial.1office.vn/settings/timekeep-attendance-settings-gps_wifi_setting?name=personnel_wifi_settings) mở Địa chỉ chấm công Wifi → Tạo mới. Loại địa chỉ có BSSID và IP Adress. Không thấy trường DDNS trên biểu mẫu. HOFF bổ sung trường tên miền tùy chọn vào cùng luồng tạo, sửa, nhân bản và import. Tệp Excel xuất giữ nguyên các cột cũ, thêm Tên miền DDNS ở cột M.

Trên cùng hồ sơ Chrome, đã kiểm tra HOFF local với tài khoản quản trị và cơ sở dữ liệu riêng. Tạo điểm có hai BSSID, thêm tên miền thử, đổi sang tên miền không tồn tại ở 390 px, kiểm tra cảnh báo, khôi phục và xem lịch sử. Thử điểm thứ hai dùng IP tĩnh, bật DDNS và xóa tên miền để dùng lại IP đã lưu. Giao diện và ca gắn điểm cũ giữ nguyên nếu không nhập tên miền.

Đã chạy migration trên bản sao QA, mô phỏng IP cũ ở một điểm, chạy worker DDNS với DNS thực và kiểm tra hàm xác thực từ chối IP cũ, nhận IP mới. Hai lần tra cách nhau 300.046 giây. Tab đang mở cập nhật từ 13 giờ 38 đến 13 giờ 43. Lịch sử có một sự kiện tự đổi IP, không tạo bản ghi trùng khi kết quả giữ nguyên. Kiểm thử API gồm trường hợp sai ca, lỗi DNS, kết quả quá hạn, IP nội bộ, BSSID trên app và IP trên web. Chưa cấu hình router hay thử chấm công tại cửa hàng thực tế.

## 31/12/2026 · AT-11 / AT-22 / LV-17 · Vắng mặt tính công khi trống hai chốt

Trên Chrome HELIOSOFFICIAL, bảng Trial 553 ghi 0.125V, một giờ, 0 phút về sớm và 0 ₫ phạt cho đơn 344. Đã hoàn duyệt đơn và lịch 1104, tính lại và đối chiếu cả 95 cột. Bộ tính HOFF tách thời gian hưởng công theo đơn khỏi chốt dùng để đo muộn và sớm, kể cả ca chia đoạn. Hai chốt thật 08h và 09h vẫn ghi 420 phút về sớm. Xem [kiểm thử và phép đối chứng tiền phạt](test-reports/2026-12-31-at22-absence-no-punch.md).

## 31/12/2026 · CT-01 / MB-01 · Bộ lọc danh sách hợp đồng

Trên Chrome, menu Loại hợp đồng của 1Office Trial ở màn hình lớn và 390 px có đường phân cách và biểu tượng × trước hai mục Bỏ sắp xếp và Bỏ chọn cột hiển thị. HOFF trước khi sửa đặt chữ vào cột biểu tượng 22 px, khiến hai dòng cao 63 và 105 px. Cả năm dòng nay cao 40 px, chữ thẳng hàng. Khi hai phần của menu xếp dọc, toàn bộ danh sách cuộn cùng nhau phía trên thanh điều hướng dưới.

Đã kiểm tra bằng tài khoản quản trị HOFF local trong cùng hồ sơ Chrome, có lọc theo phòng ban. Đo menu ở 320, 390, 430, 540, 541, 768, 844, 950, 1280 và 1920 px. Đã chọn mục cuối để sắp xếp ở 320 px và gộp nhóm ở 390 px, bỏ gộp, trả về sắp xếp theo ngày tạo và khôi phục cột vừa ẩn. Bộ lọc phòng ban được giữ nguyên. Đã thử Tab, Esc và xóa bộ lọc sau khi kiểm tra.

## 31/12/2026 · MB-01 / HR-27 / HR-47 · Thẻ Ý thức làm việc trên điện thoại

Trên Chrome ở 425 px, cả hồ sơ cá nhân và hồ sơ quản trị 1Office Trial có lề tiêu đề và bảng 16 px, khung hướng dẫn 12 px, nút Đã hiểu chữ trắng. Trên HOFF, các cột thu hẹp khoảng cách ở giữa và giữ 16 px ở hai mép. Nút dùng màu chữ chung của nút chính.

Đã đo trên HOFF local ở hai vai trò tại 320, 390, 430 px và màn hình lớn, thêm 375 px cho nhân viên. Cả hàng tiêu đề và sáu hàng dữ liệu đều cách hai mép 16 px, không tràn ngang. Bấm Đã hiểu để ẩn hướng dẫn vẫn giữ lề. Đã thử chữ trắng trên cả chín màu trong hồ sơ cá nhân và khôi phục màu Cam.

## 31/12/2026 · AT-22 / AT-24 / LV-15 / LV-40 · Tám loại đơn trên production

Đã thử bằng ba tài khoản nhóm Nhân viên, 8 đơn và 5 trường hợp đối chứng. Kiểm tra thêm ngày nghỉ không có ca, trạng thái lịch sau duyệt và phân quyền qua API. Mở lại trên Chrome cả hai lịch, đơn QA 1196 và tùy chọn chặn của Trial. Xem [bảng kết quả theo từng loại](test-reports/2026-12-31-at24-production.md).

## 31/12/2026 · AT-24 / LV-05 / LV-06 · Quyền sửa trước duyệt

Đã thử thêm tám đơn hai bước bằng dữ liệu QA tách biệt. Hai trang danh sách và tám chi tiết cùng hiển thị Đang duyệt sau bước đầu. Tên Đơn checkin/out khớp giữa lịch, bộ lọc và danh sách. Đã xóa riêng tám đơn và lịch 1103 trên Trial theo xác nhận bổ sung. Hậu kiểm cả chín liên kết, nhóm 1117 và 31 ngày trên bảng 556 đạt yêu cầu.

Đã đăng nhập nhân viên BASIC trên Trial, tự trình 8 loại, kiểm tra hai bước bằng tài khoản được phân công, hoàn duyệt, so lại cả tháng và khóa tài khoản. Chrome HELIOSOFFICIAL ở 425 × 631 px mở và hủy 8 hộp trên production và QA. Trên QA, nhân viên sửa 8 đơn, quản lý duyệt, nhân viên kiểm tra lại quyền từng trang chi tiết. Liên kết cũ bị chặn sau duyệt. Xem [kịch bản, kết quả và phạm vi](test-reports/2026-12-31-at24-employee.md).

## 31/12/2026 · AT-24 / AT-22 / LV-19 / LV-33 · Tám loại đơn và lịch sau đổi ca

Lúc 08h51 đã kiểm tra e8e2323 trên ba dịch vụ và năm tệp công khai. Trên Chrome, cả tám hộp nhận đúng ngày và không tràn ngang. Độ rộng từng ô ở hai kiểu đổi ca đã khớp Trial. Đã xóa riêng 45 và 1102 sau khi được cho phép, kiểm tra hai liên kết cũ và xác nhận bảng 553 vẫn 100%, ngày 10 giữ 0V và 29 giữ 0. Đã dọn hai tài khoản cùng hai cơ sở dữ liệu tạm ở local.

Lúc 08h13 web, API và worker cùng chạy 1aa120f. Mở đủ tám hộp trên production, kiểm tra chọn và bỏ nhiều ca, chuyển ba lựa chọn đặc biệt, mở danh sách đồng nghiệp rồi hủy. Phiên quản lý có thêm lối tắt cấu hình làm xuất hiện thanh cuộn 11 px. Đo lại cả tám hộp trên Trial. Giữ lối tắt ở trang Đơn từ riêng, bỏ khỏi hộp trên lịch. Kiểm tra 36 trường hợp hiển thị theo điểm vào và quyền, gồm trường tùy chỉnh.

Chrome HELIOSOFFICIAL đã mở và hủy đủ tám hộp từ lịch production, đối chiếu chi tiết của tám đơn QA trên Trial. Thử lịch tạm 1102, đơn 45 từ [JGA] sang BACKOFFICE và hoàn duyệt. Tách các số đo cấu hình, quyền và tính công theo môi trường trong [báo cáo](test-reports/2026-12-31-at24-shift-change.md).

HOFF QA kiểm tra bằng nhân viên và quản lý. Bổ sung nhãn người duyệt, bước duyệt, hộp xem xét trước quyết định, bảng đổi ca có người đổi và giờ lưu lúc lập đơn. Hỗ trợ chọn nhiều ca đích hoặc một lựa chọn cho cả ngày. Kiểm tra lại lịch và tư cách đồng nghiệp trước khi ghi. Không đổi quy trình hoặc tạo đơn trên nhân sự production.

## 30/12/2026 · AT-24 / AT-22 · Gửi tám loại đơn từ Công cá nhân

Đối chiếu Chrome HELIOSOFFICIAL, tám hộp tạo đơn từ lịch Trial và HOFF, hai vai trò HOFF QA. Căn lại khung, nút, trường theo lý do và nội dung chi tiết. Khi gửi kiểm tra giờ công tác, lý do từng ca tăng, các chiều làm theo chế độ và ca gốc. Không ghi đè lịch đã thay đổi khi chờ duyệt. Giữ lưu nháp tại trang Đơn từ.

Đã duyệt rồi hoàn duyệt bảy loại trên Trial. Đổi ca bị chặn vì hạn nộp và thiếu lịch làm việc. Kiểm tra đủ tám loại trên HOFF, gồm quyền, kết quả tính và khôi phục. [Kết quả theo từng loại đơn](test-reports/2026-12-30-at24-eight-requests.md).

## 30/12/2026 · AT-24 · Kiểm tra production và căn lịch chọn tháng

Bản 7f842c6 đã chạy trên web, API và worker. Migration thêm trạng thái pending đã được thử trên bản sao production tách biệt. Đối chiếu 755 dòng công trước và sau migration, dữ liệu không đổi. Lúc 17 giờ 37, trước cuối ca 18 giờ, worker đã đưa 10 dòng vắng sớm và 2 dòng báo thiếu giờ ra sớm về Chưa hết ca. Trong cơ sở dữ liệu local riêng, quét lúc 16:59:59 vẫn chờ, 17:00 tính vắng, 17:05 không tạo thêm tác vụ trên ca thử kết thúc 17:00.

Chrome production với người dùng tạm trong nhóm Nhân viên, không gửi email. Đã kiểm tra hai tab thống kê, danh sách không có bảng được chia sẻ, tiêu đề lịch ở y = 129 px, chi tiết ngày, đổi tháng và năm. Mở và hủy tám loại đơn ngày 30/12. Số trường ngày điền sẵn lần lượt 1, 2, 2, 1, 2, 2, 1, 2 như Trial. Chọn 31/12 cho đơn nghỉ điền đúng cả ngày đầu và ngày cuối. Không chấm công hoặc gửi duyệt.

Thử qua đúng giờ kết thúc ca HC trên production. 17:59:57.873, hồ sơ thử không có chốt, trạng thái Chưa hết ca, thống kê 0 ngày vắng. 18:00:00.386, worker tự chuyển sang Vắng. Tải lại Chrome thấy 0 kèm V, thống kê 1 ngày vắng. Đã sao lưu bộ QA, đăng xuất, thu hồi phiên rồi dọn hồ sơ, tài khoản và kết quả công thử. Xác minh không còn danh tính QA trong Keycloak, giữ bốn bản ghi kiểm toán và nhật ký đăng nhập.

Đo lại trên 1Office Trial trong Chrome HELIOSOFFICIAL. Sửa CSS riêng cho Công cá nhân, giữ nguyên FormMonthPicker dùng chung. Kiểm tra bằng component thật và CSS của trang trong môi trường thử riêng. Ở 1920 px, cả khung 300 × 269 tại (1604, 100), tiêu đề cao 45 và 12 ô tháng 44 × 44 đều trùng vị trí và kích thước Trial. Kiểm tra thêm ở 320, 390 và 768 px, đủ 12 tháng và các tab không đè lên bộ chọn.

## 30/12/2026 · HR-27 / HR-47 · Màu thẻ Ý thức làm việc

Trên Chrome, mở lại hồ sơ quản trị và cá nhân của Trial. Lúc kiểm tra, tab đang chọn màu cam, hướng dẫn và số liệu màu xanh tím. Theo yêu cầu, HOFF dùng màu giao diện của từng tài khoản cho hướng dẫn, nút Đã hiểu và hai cột số. Thử 9 màu trên mỗi trang ở local, gồm cả chỉ số 0, mở lại chi tiết ngày công, khôi phục hai chủ đề và kiểm tra sau khi tải lại. Kiểm tra kiểu web và 262 kiểm thử web đạt. Không thay đổi cách tính.

## 30/12/2026 · HR-27 / HR-47 · Tổng hợp các kỳ theo bảng công

Đã mở hồ sơ quản trị và cá nhân trên Chrome, đối chiếu 6 bảng Trial rồi thử lại trên HOFF local bằng cả hai vai trò. Thẻ Ý thức làm việc tính theo các kỳ được xem của bảng đang chọn. Cùng 10 công, 19 kỳ hiển thị trung bình 0,5 và 17 kỳ hiển thị 0,6. Đã kiểm tra bảng 6 kỳ đều 0 công, kỳ đã chốt, chi tiết tháng và ngày, chuyển hồ sơ, quyền chọn bảng và tải lại trang. Đã dọn dữ liệu tạm. 83 kiểm thử API và 262 kiểm thử web đạt. [Kết quả và giới hạn kiểm tra](test-reports/2026-12-30-hr27-employee-profile.md).

## 30/12/2026 · HR-27 / HR-47 · Ý thức làm việc

So trực tiếp trên Chrome ở hồ sơ quản trị và cá nhân của Trial, kiểm tra lại cả hai vai trò ở HOFF local. Thay lịch và hai ô lọc bằng biểu tượng mắt mở menu chọn bảng công. Căn phải tiêu đề và số liệu, sửa kích thước, độ đậm, màu, hướng dẫn. Kiểm tra lần bấm đầu khi tải trang, chọn bảng, đóng menu, thu mở, tắt hướng dẫn và 6 dòng chi tiết mỗi vai trò. [Số đo và giới hạn dữ liệu](test-reports/2026-12-30-hr27-employee-profile.md).

## 30/12/2026 · HR-47 / HR-45 / HR-21 / AU-01 · Hồ sơ nhân sự của quản trị

Đối chiếu 6 tab admin trên Trial và HOFF local trong Chrome. Nối dữ liệu tổng quan theo nhân viên và quyền người xem, kiểm tra số công và tỷ lệ bảo hiểm, thêm lựa chọn bố cục và tác vụ theo tài khoản. Thử nhập kỷ luật nhiều dòng, đọc lại một bản ghi QA rồi dọn dữ liệu thử. Kiểm tra mở hợp đồng, nhân bản, kiêm nhiệm, tiếp nhận, tải hồ sơ và tài liệu. Đăng xuất hai lần trên cổng 3276 đều về trang đăng nhập, phiên nhân viên không mở được trang admin. Build API và web cùng 489 kiểm thử đạt. [Kết quả, dữ liệu đối chiếu và giới hạn](test-reports/2026-12-30-hr27-employee-profile.md).

## 30/12/2026 · HR-27 / HR-45 · Đối chiếu hai góc nhìn hồ sơ

Chrome trên 1Office Trial và HOFF local, cùng hồ sơ theo từng hệ thống. Đã kiểm tra 7 tab cá nhân, 6 tab quản trị, menu thao tác và hai dạng lịch sử. Số tab khác nhau khớp với Trial. HOFF còn thiếu dữ liệu tổng quan và bảng mức đóng ở phía quản trị. Đợt đối chiếu chỉ đọc, chưa sửa mã ứng dụng. [Kết quả và phạm vi kiểm tra](test-reports/2026-12-30-hr27-employee-profile.md).

## 30/12/2026 · HR-27 / HR-28 / AT-34 / LV-39 · Hồ sơ cá nhân

Đã đối chiếu 7 tab trên Chrome giữa 1Office Trial và HOFF local với tài khoản nhân viên. Sửa liên kết quá trình làm việc, hiển thị phép và nghỉ bù ngay trong hồ sơ, bổ sung chỉ số, lịch sử bảo hiểm, ngăn cập nhật và tải tài liệu. Đã kiểm tra chọn kỳ công, tải PDF, hiện dữ liệu học tập sau duyệt, từ chối thay nguyên quán và loại phiếu lương nháp. Duyệt bằng dịch vụ HOFF với người duyệt mô phỏng trong môi trường QA.

Đã kiểm tra lại trên Chrome sau khi tách quỹ. Phép năm giữ 0 ngày, nghỉ bù còn 3 giờ sau khi cộng 4 và dùng 1. API đạt 131 kiểm thử và 9 kiểm thử đầu cuối. Web đạt 253 kiểm thử giao diện và 2 kiểm thử thu nhập. Build và kiểm tra kiểu đều đạt. [Báo cáo, cách cấu hình và phạm vi còn thiếu](test-reports/2026-12-30-hr27-employee-profile.md).

## 30/12/2026 · AU-05 / HR-27 / HR-28 · Đối chiếu Hồ sơ của tôi

Chrome với nhân viên QA trên HOFF local, 1Office Trial và phiên cá nhân 1Office công ty. Đã mở toàn bộ tab, xác minh liên kết quá trình làm việc sai ngữ cảnh, bốn nhóm chỉ số gán sẵn dấu gạch ngang, điều hướng quỹ phép và khác biệt khi cập nhật. Đã thử lưu, tải lại và khôi phục địa chỉ QA. [Báo cáo và phạm vi kiểm tra](test-reports/2026-12-30-hr27-employee-profile.md).

## 30/12/2026 · AT-09, AT-12, AT-24, AT-25 · Lịch công của nhân viên

1Office Trial trên Chrome HELIOSOFFICIAL và phiên nhân viên BASIC tách riêng. Nhân viên không có menu Đơn từ vẫn mở được tám mẫu từ ngày 15/12. Kiểm tra checkin/out, nghỉ, vắng mặt, làm thêm, công tác, đổi ca, tăng ca và làm theo chế độ. Không gửi duyệt. Người dùng thử 13155 giữ nhóm cũ, đã khóa lại. Bốn mẫu cá nhân và danh sách chia sẻ trống của tài khoản này khác dữ liệu quản trị.

Chrome HOFF QA dùng nhân viên tạm có 5 chốt giả và 30 ngày tính công. Đã mở, kiểm tra ngày và hủy cả 8 loại đơn. Chọn 31/12 cho đơn xin nghỉ. Lưu nháp checkin/out 08:05 ngày 15/12, đối chiếu chi tiết và cơ sở dữ liệu, không phát sinh chốt hay gửi duyệt. Chuyển năm và tháng, kiểm tra hai tab thống kê, mở bảng theo mẫu và nút GPS/Wi-Fi. Hộp ngày khi thu gọn 524 × 228 px, menu 240 × 328 px. Giữ lối xem chi tiết tính công và lưu nháp của HOFF. Banner xác nhận chỉ hiện khi có yêu cầu xác nhận. Giữ nguyên công thức và quyền hiển thị từng cột.

Trong cơ sở dữ liệu QA tách biệt, thiếu quyền đọc hoặc thiếu chia sẻ đều cho danh sách trống. Khi được chia sẻ và có quyền đọc trong phạm vi bản thân, xem đúng một dòng. Thu hồi chia sẻ lúc đang mở rồi bấm Export đã chặn xuất, bỏ dòng cũ. Không cấp quyền quản trị.

Bổ sung trạng thái hệ thống pending. Trước cuối ca, chưa chấm không tính vắng, chấm vào chưa tới giờ ra không tính quên chấm ra. Khi hết ca, worker tính lại ở lượt quét 5 phút kế tiếp. Kiểm thử ca đêm, giờ linh hoạt, nhiều ca, nghỉ, sửa tay và khóa kỳ. Không tự sửa kỳ đã khóa, không ghi thêm chốt hoặc tự thay đổi chính sách GPS. Đã thử migration trên PostgreSQL QA. Khi phát hành cần thực hiện migration bổ sung giá trị enum theo quy trình có sao lưu.

## 30/12/2026 · AT-09, AT-13, AT-24, AT-25 · Đối chiếu bảng công cá nhân

Chrome rộng 1920 px, HOFF production bằng nhân viên QA thuộc nhóm Nhân viên STANDARD, 1Office Trial bằng trang Công cá nhân của phiên hiện có. Đã thử chuyển 11 ↔ 12/2026, các tab bảng, hai nhóm thống kê, Danh sách và chi tiết 30–31/12. Trial mở 8 loại đơn tại ngày đã chọn, xác nhận ngày điền sẵn trên đơn checkin/out. HOFF cho mở đơn qua Tạo nhanh nhưng thiếu lối vào từ ô ngày. Khung thiết bị và GPS/Wi-Fi ở tab mặc định đẩy hàng tiêu đề thứ xuống vị trí 439 px, so với 129 px trên Trial và 131 px ở tab theo mẫu HOFF.

Hai tab HOFF trùng tên. Hồ sơ vào làm 30/12 có chuẩn theo lịch 2 công / 16 giờ, mẫu dùng công thức cả tháng cho 26 công / 208 giờ. Cả 14 dòng công thức đều tắt hiển thị cá nhân. Lúc 15 giờ 55, hệ thống tự tính 1 ngày vắng khi ca HC còn đến 18 giờ và chưa có chốt. Cần phân biệt trạng thái trong ca với kết quả cuối ca. Quyền chia sẻ và dữ liệu trên hai hệ thống khác nhau nên chưa thể kết luận về quyền xem dòng chia sẻ hoặc tính công cùng đầu vào.

Chỉ đối chiếu. Không gửi đơn, không chấm vào/ra, không đổi chính sách. Đã sao lưu phần thử, thu hồi phiên và dọn tài khoản, hồ sơ, kết quả ngày và dữ liệu phép tự sinh. Kiểm tra lại không còn dữ liệu nghiệp vụ QA, giữ nhật ký đăng nhập và kiểm toán.

## 30/12/2026 · CT-02 · Khung viết thảo luận

Đối chiếu Chrome trên 1Office Trial và HOFF production. Khung HOFF cao 54 px, có tay kéo và viền trong khi nhập. Bản sửa CSS dùng khung 48 px cùng chiều cao với Trial, căn giữa nút Gửi, chuyển chỉ báo tiêu điểm ra khung ngoài. Không thay đổi cách gửi hay bổ sung công cụ đính kèm, biểu tượng cảm xúc.

Đã kiểm tra trên Chrome cục bộ với dữ liệu giả lập ở trang chi tiết và ngăn xem nhanh. Thử nhập một dòng, Shift+Enter, tự ngắt dòng ở chiều rộng 390 px, cuộn vùng nhập khi chạm 160 px và xóa nội dung để thu lại khung. Tâm chữ và biểu tượng gửi trùng nhau. Không gửi bình luận. TypeScript web, 50 kiểm thử hợp đồng và 253 kiểm thử giao diện đều đạt.

## 30/12/2026 · CT-02 · Kiểm tra menu một mục trên hợp đồng hết hiệu lực

Chrome production 49817d6, trường hợp renewal_due hiển thị Hết hiệu lực. Menu mũi tên chỉ có Tùy chỉnh, bị cắt còn 11 trên 62 px. Biểu mẫu và Thêm tài liệu nhận tương tác. Trên Chrome cục bộ dùng dữ liệu giả lập cùng trạng thái, bản sửa 2cb1726 hiển thị trọn mục Tùy chỉnh và mở được hộp thoại trên trang chi tiết lẫn ngăn xem nhanh. Không lưu tùy chỉnh. Bản c7692db đang build có cùng mã thanh công cụ, chưa xác nhận trên production sau triển khai.

## 30/12/2026 · DV-05, DV-06, DV-07, AT-13, AT-14, MB-04 · Chấm công GPS và Wifi

Đã đối chiếu hai danh mục và biểu mẫu trên Chrome HELIOSOFFICIAL với 1Office Trial, thử dữ liệu QA, kiểm tra tài khoản ENTERPRISE giới hạn và hoàn nguyên. Bổ sung nhập xuất Excel, lịch sử, nhiều BSSID, đối tượng áp dụng, ngoại lệ xác thực GPS, chọn phương thức và kiểm tra điểm theo ca, hồ sơ hoặc đơn làm thêm. Kiểm tra sáu trang dùng chung thanh điều hướng và phân quyền qua API QA. Nhập Excel thật trên QA bằng Chrome, GPS 1/4, nhập lại 0/4, Wifi 2/3. Đã kiểm chứng dòng lỗi vĩ độ hiển thị tiếng Việt. Đã đối chiếu hai tệp Excel nháp trên Trial và sửa dòng tên tệp, nút gỡ, chọn cột thủ công và lỗi menu tràn khỏi khung. Đã sao lưu và gắn GPS 130 m cho ba ca production, giữ nguyên cài đặt. [Kết quả và giới hạn kiểm thử](test-reports/2026-12-30-dv06-gps-wifi-review.md).

Chrome production bản `322aff3` xác nhận ba ca, mười công tắc và bảng công cá nhân. Tái hiện menu Loại địa chỉ và Phòng ban trong cửa sổ tạo Wifi nằm ngoài vùng bấm do CSS `translate`. Chuyển sang căn giữa bằng khoảng cách hai bên. Dùng chính thành phần tạo và sửa với dữ liệu giả trên Chrome, chọn được IP, phòng và nhân sự ở chiều rộng 1920 px. Kiểm tra thêm tạo Wifi ở 390 và 768 px. Không tạo chốt production.

## 30/12/2026 · CT-02 · Menu Thao tác khác trên chi tiết hợp đồng

Chrome cùng hồ sơ quản trị. Trên Trial, mũi tên sau Biểu mẫu mở menu phía trên thẻ Liên quan. Trên HOFF production 49817d6, vùng cuộn ngang chỉ để lộ 11 px đầu của menu. Đổi mốc định vị sang thanh chi tiết cho cả trang đầy đủ và ngăn xem nhanh. Giữ quyền của từng mục, đóng khi nhấp ngoài và trả tiêu điểm về mũi tên khi nhấn Escape.

Đã thử trên Chrome cục bộ với PersonnelContractDetailBoard và hợp đồng giả lập. Bảy mục nhận thao tác trên màn hình rộng và 390 px sau cuộn ngang. Tùy chỉnh mở hộp thoại, các mục hạn chế ở chế độ chỉ xem vẫn bị vô hiệu hóa. Kiểm tra ngăn xem nhanh, menu con Thêm tài liệu, Escape hai cấp và nhấp ngoài. Không ghi dữ liệu hoặc tải tệp lên. TypeScript web, ESLint tệp đã đổi và 50 kiểm thử hợp đồng đạt. Chưa triển khai bản sửa.

## 29/12/2026 · CORE-31 / AT-15 · Đọc chi tiết ngày công qua các phiên bản

Bản 950c6f1 chuyển riêng phần đọc ngày sang GET /api/attendance/day, giữ kiểm tra phạm vi của GET /attendance/:id, không lưu bộ nhớ đệm và không tự gửi lại thay đổi. Đóng cửa sổ hoặc đổi ngày sẽ hủy yêu cầu cũ. 89c10a2 đặt ngưỡng 1400 MiB cho mỗi tiến trình Jest sau khi chạy xong một bộ kiểm thử vì bản trước bị hệ điều hành dừng trong container 5 GiB. Đã chạy thành công 307 bộ kiểm thử API cục bộ và trên VPS.

Production 91f3e02 lúc 18h49m55. Trên Chrome, tab mở từ 28114b9 vẫn gọi Server Action đã hết hiệu lực lúc 18h50m40 và nhận 404. Tab đã nhận bản sửa mở ngày 24 và 25/12 qua GET lúc 18h51m05 và 18h51m06 đều trả 200. Không thay đổi dữ liệu. Giữ nguyên cửa sổ Phạt ngày 25 để kiểm tra qua lần triển khai tiếp theo.

## 29/12/2026 · CORE-31 / AT-37 / AT-01 · Chấm bổ sung khi chuyển phiên bản

Chrome production, phiên Admin, ca thử ngày 25/12. Hệ thống chuyển qua dự phòng lúc 17h03m51 và thay web, API, worker từ 17h03m53. PATCH thêm một chốt Vào 08h30 lúc 17h04m00 trả 200. Tác vụ tính lại hoàn thành sau 22,082 giây, trong đó chờ worker 21,710 giây. Production chuyển về máy chính lúc 17h04m30 với bản 28114b9. Nhật ký Nginx ghi nhận 182 yêu cầu từ giây chuyển sang dự phòng đến hết giây chuyển về, không có 5xx.

Ô công tự đổi từ x sang 0V, chốt tay xuất hiện một lần, tab Phạt hết khoản nghỉ không lý do. Tổng hợp đang mở vẫn hiện Vắng. Mở lại trên tab cũ bị kẹt ở Đang tải. Hai POST nhận 404 lúc 17h04m31 và 17h05m08. Nhật ký web và manifest của 071d2f5 xác nhận mã loadAttendanceDayAction cũ không còn trong 28114b9. Tải lại trang thấy Thiếu giờ ra, 0 công. Gỡ chốt thử lúc 17h06m02, PATCH trả 200, tính lại trong 0,169 giây. Xác nhận trên giao diện Vắng, 0 chốt, 0 công, phạt 200.000 đồng. Đối chiếu đủ 25 bản ghi ngày tháng 12 của nhân sự thử khớp trước khi thêm, trừ thời điểm cập nhật và tính lại. Không còn log chấm công thử. Giữ nguyên lịch sử thao tác.

## 29/12/2026 · AU-05, AU-07, AU-14, AU-15 · Tách thư kích hoạt và đặt lại mật khẩu

Chrome HELIOSOFFICIAL đã mở Người dùng → Chưa kích hoạt → Kích hoạt tài khoản trên 1Office Trial và production. Cả hai cùng bật sẵn ba mục tạo tên, mật khẩu ngẫu nhiên và gửi email. Hủy cả hai biểu mẫu. Không gửi thư trên Trial hoặc cấp lại tài khoản thật. Không có bản thư kích hoạt Trial để so nội dung.

Thư cấp mới từ hồ sơ hoặc quản lý tài khoản, kích hoạt theo lịch và gửi lại lời mời dùng mẫu HOffice – Kích hoạt tài khoản. Có tên đăng nhập, liên kết thiết lập mật khẩu lần đầu, thời hạn và URL đăng nhập. Quên mật khẩu và quản trị viên đặt lại dùng mẫu cũ. Màn hình xác nhận sau khi bấm liên kết dùng câu trung tính cho cả hai trường hợp.

Đã kiểm tra 41 ca API liên quan và chạy Keycloak 26.6.2, PostgreSQL 18, SMTP nội bộ tách riêng. Tạo hồ sơ QA, cấp tài khoản với cả ba lựa chọn, quên mật khẩu, gửi lại lời mời, quản trị viên đặt lại. Bốn lượt đúng tiêu đề và nội dung HTML, văn bản, ghi nhận đủ nhật ký và đăng nhập thành công bằng mật khẩu mới. Kiểm tra thêm hết hạn, liên kết đã dùng, xác nhận sai và mật khẩu ngắn. Dọn dịch vụ và dữ liệu thử. Không gửi mật khẩu qua email.

## 29/12/2026 · CORE-31 / CORE-29 · Lưu tùy chỉnh khi chuyển phiên bản

Chrome trên production, cùng phiên đăng nhập. Máy dự phòng nhận lưu lượng từ 15h01m41 đến 15h03m36. Lưu ẩn Dashboard trong menu Chấm công lúc 15h02m36. Tải lại, đối chiếu đủ năm mục còn bật và JSON đã lưu. Khôi phục lúc 15h03m17 khi web, API và worker chính đang được tạo lại. Cả hai PATCH đều trả 200 ở web và API. Sau DEPLOY_OK 071d2f5, tải lại thấy đủ sáu mục ban đầu, cùng bản ghi và giá trị gốc, thời điểm cập nhật thay đổi theo lần lưu. Trong khoảng dự phòng có 425 yêu cầu, không ghi nhận 5xx. Một kết nối lâu tới API chính kết thúc sau khi tải lại tab thử. Chưa kiểm tra các luồng lưu nghiệp vụ khác.

## 29/12/2026 · CORE-31 · Giữ dịch vụ trong khi chuyển bản

36 kiểm thử cục bộ đạt, gồm 9 ca dự phòng. Đã kiểm tra đường đi của web, API và socket trong cấu hình, giữ nguyên Keycloak và MinIO. Thử chuyển dự phòng trên VPS vào 13h08, HTTPS đăng nhập và health trả 200, kiểm tra quyền trả 401. Không có 5xx trong phút thử. Giữ nguyên chính sách migration hiện có trên VPS. Bản 723a014 được thay bằng đầu main f75e045 trước khi kích hoạt. Ngày 29/12/2026 từ 14h04m34 đến hết 14h05m10 ghi nhận 206 yêu cầu trong nhật ký Nginx, không có 5xx. 37 lượt đo trong VPS và 18 lượt đo ngoài VPS qua HTTPS cho trang đăng nhập, health và API kiểm tra phiên bản bảng công không có phiên, lần lượt nhận 200, 200, 401. Không thử ghi dữ liệu hay kiểm tra phiên đã đăng nhập khi chuyển bản. Web, API và worker cùng f75e045, health OK và đã dọn dự phòng.

## 29/12/2026 · AT-01 · Xác minh cập nhật bảng công qua lần đổi build

Giữ cùng tab Chrome đã nhận bản sửa từ efcd587 khi triển khai d6504b2 (chỉ tài liệu). DEPLOY_OK lúc 09h26m38, web, API và worker cùng phiên bản, health OK. Tách theo trình duyệt và đường dẫn trong log. Từ 08h57m16 đến 09h26m01 có 346 GET thành công cách nhau 5 giây. Khi dịch vụ khởi động lại có 6 phản hồi 502. Từ 09h26m36 đến 09h27m21 có 10 GET liên tiếp trả 200 cách nhau 5 giây. Không tải lại trang hay đăng nhập lại. Vẫn hiển thị tháng 12, 19/19 nhân sự và tiến trình 100%. Tab có từ trước bản sửa vẫn POST 404. Không tạo chốt vân tay thử để kiểm tra thay đổi ô công.

## 29/12/2026 · AT-01 · Phát hành đường dẫn kiểm tra bảng công

Đã đẩy 16e8811 lên main, production DEPLOY_OK efcd587 lúc 08h51m08 ngày 29/12/2026. Web, API và worker cùng revision, health OK. Kiểm thử API 2841, tích hợp 164, UI 232 và audit strict đạt. Tệp JS công khai của cả hai đường vào bảng khớp bản build W6Mjr3usxqWJ4YdZodvD-, chứa URL mới, không còn getAttendanceReportVersion. Kiểm tra không đăng nhập trả 401, private, no-store. Giữ nguyên tab tháng 12 qua triển khai. Phiên hết hạn từ trước khi chuyển bản, POST bị chuyển về đăng nhập. Sau khi đăng nhập, tab cũ vẫn POST 404. Mở cùng bảng trong tab đăng nhập trên Chrome, 19/19 nhân sự, tiến trình 100%. Từ 08h57m16, GET /api/attendance/report-version và yêu cầu đến API cùng trả 200 theo chu kỳ 5 giây. Không sửa dữ liệu chấm công.

## 29/12/2026 · ST-08 · Cài đặt tự động gửi lại email lỗi

Đối chiếu Chrome HELIOSOFFICIAL trên 1Office Trial và bản build QA Helios ở 390×844, 768×1024, 1024×768, 1280×720, 1366×768, 1440×900, 1920×1080 và 2560×1440. Từ 768 px dùng cột trái 230 px, căn tiêu đề, công tắc, bốn ô chọn, Lịch sử hoạt động và Cập nhật theo mẫu. Ở 390 px Trial chỉ dành 128 px cho nội dung, ô chọn rộng 280 px tràn ngang. Helios thu gọn cột trái dưới 768 px, xếp ô chọn dưới nhãn, giữ nút lưu và cuộn trong biểu mẫu. Giữ thương hiệu, thanh thao tác tài khoản Helios và hướng dẫn đúng điều kiện gửi lại.

Trial có bốn nhóm lựa chọn, mỗi nhóm bốn giá trị. Đã xem trực tiếp các menu, thu gọn và mở lại, xem nhật ký có dữ liệu, lọc Sửa (4), Chuyển trạng thái (0) và chi tiết khi tắt. Không bấm Cập nhật trên Trial hoặc production. QA dùng PostgreSQL tách biệt, đã thử xóa từng trường bắt buộc, chọn 1 lần, 5 phút, 6 giờ và 20 thư, lưu, tải lại, sửa nháp rồi tắt. Sau khi bật lại vẫn là bộ giá trị đã lưu. Hai hướng bật và tắt là Sửa, giá trị không áp dụng trong chi tiết hiển thị --. API giữ hai bộ lọc cũ. Đã kiểm tra hai tab chi tiết, khoảng ngày sai và lọc cùng ngày. Đã sửa lịch bị cộng hai lần tọa độ trong hộp thoại. Hai vai trò không có quyền quản lý bị từ chối cả GET và PATCH. Không đổi lịch quét, điều kiện gửi hay cấu hình gửi thực tế.

Phiên production trong Chrome chuyển đến đăng nhập khi mở trang. Cần hậu kiểm trực tiếp sau đăng nhập.

## 29/12/2026 · ST-08 · Đối chiếu trực tiếp nút Cài đặt sau phát hành

Trên Chrome HELIOSOFFICIAL ở 390 × 844 px, đã mở production 165f79d sau đăng nhập và 1Office Trial. Lọc Trial theo “QA ST08 2812” để so hai danh sách không có phân trang. Email đã gửi, Thành công, Gửi bị lỗi lần lượt có 4, 2, 2 bản ghi trên production và 4, 1, 3 trên Trial. Cả ba cặp cùng có x = 340 px, y = 117,5 px, rộng 73,84375 px và cao 32 px trước khi cuộn. Đã cuộn ngang để thấy trọn nút và mở đúng trang Tự động gửi lại email lỗi từ cả ba tab production. Không đổi cấu hình hoặc gửi thư. Không cần sửa mã.

## 29/12/2026 · AT-01 / CORE-31 · Kiểm tra phiên bản bảng công độc lập với bản build

Thay Server Action của bộ kiểm tra 5 giây bằng GET /api/attendance/report-version cùng nguồn. Route dùng phiên hiện hành, chuyển mã bảng, tháng, trang, từ khóa và giới hạn 50 sang API kiểm tra phạm vi xem. Không lưu cache, không chuyển token sang trình duyệt. Khi khóa kỳ, phiên bản null yêu cầu tải lại báo cáo để dừng theo dõi. Hủy yêu cầu khi rời bảng. Giữ điều kiện tab hiện, kết nối mạng và xử lý riêng khi có chốt vân tay đang tính. TypeScript web, lint các tệp thay đổi, 232 kiểm thử UI và audit strict đạt. GitNexus đánh giá HIGH ở PunchRecalculationStatus do TimesheetReportPage dùng chung hai đường vào bảng. Không thay giao diện, cơ chế phân quyền hoặc tính công.

## 29/12/2026 · CORE-31 · Giữ 5 tab Chrome khi chuyển phiên bản production

Production chuyển từ 165f79d sang 3b92776 lúc 06h52m22 ngày 29/12/2026 giờ Việt Nam. Commit chỉ đưa hai ghi chép kiểm thử lên main. Build ID đổi từ 9nbvbPizy0tTFSMpGqKYu sang zJZ6lPqwRgxG99C17N4b_. Cả 452 mã Server Action thay đổi. Các kiểm thử API 2838, tích hợp 164 và UI 230 đều đạt. Lint có 83 cảnh báo, 0 lỗi. Web, API và worker khớp revision, kiểm tra sức khỏe đạt.

Giữ đúng 5 tab Chrome đã đăng nhập từ trước khi push. Sau triển khai, không tải lại thủ công, không xóa cache. Nhân sự lọc từ 19 về 14 rồi trở lại 19, Chấm công mở chi tiết rồi về bảng 19 người, Phân ca mở 1 kế hoạch rồi về 14 dòng, Đơn từ chuyển từ 0 sang 8 rồi trở lại 0, Lương nhấp đúp mở kỳ 06/2026 rồi quay lại. Cả 5 tab thao tác được, không báo lỗi trên màn hình. Chỉ thử thao tác xem.

Còn lỗi nền Chấm công. 06h53m02, 06h53m03 và 06h53m08 có ba POST 404 trên /user/attendance/timesheet. Cả ba mã khớp getAttendanceReportVersion trong manifest bản 165f79d. PunchRecalculationStatus bắt mọi lỗi và thử lại sau 5 giây, nên bảng cũ có thể không nhận thay đổi khi đứng yên. Sau thao tác mở chi tiết và quay về bảng, report-version và POST trả 200 liên tục cách nhau 5 giây từ 06h53m35 tới ít nhất 06h54m05. Chưa kiểm thử ghi hoặc tạo chốt vân tay thật.

## 29/12/2026 · ST-08 · Vị trí Cài đặt trên thanh lịch sử email

Thay đổi cách co bộ đếm khi danh sách có dữ liệu một trang và người xem có quyền Cài đặt. Giữ tối thiểu 120 px cho bộ đếm và 12 px cho khoảng đệm linh hoạt. Vẫn cuộn ngang riêng thanh công cụ. Giữ nguyên bố cục có phân trang, quyền và cấu hình gửi lại.

Trong cùng hồ sơ Chrome HELIOSOFFICIAL, đối chiếu 1Office Trial lọc theo QA và bản build Helios với dữ liệu giả ở 390, 420, 430, 768 và 1366 px. Nút khớp cả vị trí và kích thước ở 15/15 cặp trên Email đã gửi, Thành công và Gửi bị lỗi. Ở 390 px, góc trái trên tại (340, 117,5) và kích thước 73,84375 × 32 px. Phần bên phải vượt khung gần 24 px như Trial. Đã cuộn ngang để thấy trọn nút và mở trang Tự động gửi lại email lỗi từ cả ba tab QA. Không thay cài đặt hoặc gửi thư. Phiên production chuyển về đăng nhập khi kiểm tra trước phát hành.

## 28/12/2026 · ST-08 · Lịch sử email sau tìm kiếm

Đã kiểm tra bản 06b89cd trên production và 1Office Trial cùng hồ sơ Chrome HELIOSOFFICIAL. Email đã gửi, Thành công và Gửi bị lỗi khớp tên, thứ tự, độ rộng từng cột, khung cuộn, vị trí bảng và ô tìm kiếm ở 390×844, 768×1024, 1024×768, 1280×720, 1366×768, 1440×900, 1600×900, 1920×1080, 2560×1440. Ở 390 px đã mở được bộ lọc và menu tab trên cả ba trang. Giữ Cài đặt trong khung nhìn khi không có phân trang. Trial cắt một phần nút ở chiều rộng này. Danh sách gốc có 925 và 4 dòng nên số đếm, độ dài nhãn và phân trang khác nhau.

Với từ khóa QA ST08 2812, Trial tính lại kích thước theo kết quả. Helios nay đo ô sau khi phông tải xong, giới hạn phần tối thiểu 400 px và tính cả chỗ dành cho thanh cuộn dọc thực tế khi lọc. Kiểm tra QA riêng bằng bốn dòng giả, một thành công và ba lỗi. Với cùng tiêu đề và cửa sổ 1366 px, ba cột Tiêu đề lần lượt rộng 202,578125, 157,046875 và 202,578125 px trên cả hai hệ thống. Các cột chứa địa chỉ, người gửi, thời gian khác nhau có thể rộng khác nhau. Đã kiểm tra danh sách trống, 27 tổ hợp mặc định, hai trang dùng chung bảng và 6 lượt truy cập bị từ chối. Không gửi thư hoặc thay đổi dữ liệu production và Trial.

## 28/12/2026 · CORE-31 · Kiểm tra cache production trên 5 phân hệ

Đối chiếu production 06b89cd qua HTTPS với manifest và nội dung tệp của bản web đang chạy. Kiểm tra 89 đường dẫn gồm Nhân sự 19, Chấm công 27, Phân ca 9 (gồm cài đặt ca), Đơn từ 15 và Tiền lương 19 (gồm cài đặt lương). Không đường dẫn nào nằm trong danh sách dựng sẵn. Cả 150 tệp JS và 35 tệp CSS riêng biệt trong manifest tham chiếu phía trình duyệt đều trả 200, giống từng byte và có chỉ thị immutable. Nginx bỏ qua cache ngoài /_next/static/. Không thấy lỗi thiếu Server Action hoặc tải chunk trong log web từ lúc khởi động đến khi kiểm tra.

Chưa đăng nhập, cả HTML và RSC của năm trang chính trả 307 về đăng nhập. Sau khi đăng nhập bằng Chrome HELIOSOFFICIAL, đã mở từng trang, chuyển bộ lọc hoặc màn hình rồi tải lại bình thường hai lượt. Nhân sự chuyển từ tất cả 19 sang đang làm việc 14 rồi trở về 19. Chấm công tháng 12 mở chi tiết và về bảng 19 người. Phân ca tháng 12 từ 14 dòng sang 1 kế hoạch rồi quay lại. Đơn từ từ chờ duyệt 0 sang tất cả 8 rồi quay lại. Tiền lương thu gọn và mở nhóm tháng, nhấp đúp tên kỳ 06/2026 mở chi tiết, tải lại và trở về danh sách. Bấm đơn được chặn theo thiết kế trong PayrollCycleTable.

Số dòng và tiêu đề ổn định khi tải lại. Chrome không báo lỗi hoặc cảnh báo ở 5 tab. Nhật ký các đường dẫn kiểm tra trong khoảng 22h18–22h22 ghi nhận 118 GET RSC và 43 POST trả 200, một GET chuyển hướng 307 khi mở trực tiếp kỳ lương rồi nhận 200, không có 4xx hay 5xx. Không xóa cache, không sửa dữ liệu nghiệp vụ và không triển khai thêm. Chưa thử giữ năm trang mở qua hai phiên bản khác nhau.

## 28/12/2026 · CORE-31 / AU-14 · Hậu kiểm production sau khi sửa cache

Web, API và worker cùng chạy 4e479cd. Trên Chrome production, truy cập thẳng và đi từ Đăng nhập đều gặp POST cũ 404 sau deploy vì Nginx kế thừa cache_one. Từ 18:37 đã bỏ qua cache cho nội dung động của riêng office.sunrockgroup.vn. Kiểm tra với cùng hồ sơ Chrome, không xoá cache, không thêm tham số URL. Cả hai lần gửi từ mã QA đã xoá đều nhận thông báo chuẩn, POST /api/auth/forgot-password trả HTTP 200 lúc 18:37:57 và 18:38:10. Không gửi thư thật. Bốn trang đăng nhập trả no-store cả HTML và RSC, JavaScript có mã băm vẫn immutable. Không phát hiện lỗi Server Action mới trong khoảng kiểm tra. Đã giữ nguyên tab Chrome production từ 18:38:53 trên 4e479cd qua lần chuyển lên 06b89cd lúc 19:27:24. Gửi thành công lúc 19:27:58, nhật ký ghi đúng một POST 200 và không có GET tải lại xen giữa. Web, API và worker đồng bộ, health ok.

## 28/12/2026 · CORE-31 / AU-14 · Phục hồi sau khi đổi phiên bản web

Đã xác nhận lỗi trước khi sửa trên Chrome production. Biểu mẫu Quên mật khẩu gửi mã Server Action của bản trước, máy chủ báo không tìm thấy mã. Trang cũ có s-maxage=31536000. Bản sửa dựng HTML và RSC theo yêu cầu, giữ bộ nhớ đệm cho tài nguyên có tên kèm mã băm. Biểu mẫu gọi POST /api/auth/forgot-password cùng nguồn và dùng lại xử lý AU-14. Khi Next.js báo mã thao tác không tồn tại hoặc lỗi nạp chunk, mỗi tab chỉ tự tải lại một lần trong 30 giây. Không tự gửi lại thao tác ghi.

Đã thử hai bản webpack cục bộ có mã build và mã Server Action khác nhau, cùng địa chỉ Chrome, API gửi thư giả lập. Giữ nguyên hai tab từ bản A khi chuyển máy chủ sang bản B. Quên mật khẩu gửi đúng một yêu cầu thành công. Đổi mật khẩu tạm nhận HTTP 404 kèm cờ thao tác cũ rồi tự GET lại một lần, bỏ nội dung đang nhập. Nhập lại chuỗi quá ngắn nhận lỗi độ dài bình thường. Kiểm tra HTML và RSC trên /login, /login/forgot-password, /login/change-password và /login/two-factor đều có no-store. Tệp JS có immutable. Đã thử cả sai nguồn, sai kiểu dữ liệu và nội dung quá lớn. 229 kiểm thử UI đạt, lint tệp sửa và audit strict đạt.

GitNexus báo HIGH cho bảy luồng từ POST. Đã kiểm tra mã gọi trực tiếp. Công cụ nối nhầm headers.get đến hàm get trong kiểm thử import công và phép. Đường dẫn thực chỉ dùng getRequestOrigin và forgotPasswordAction cùng các API nền tảng. Không sửa mã tính công, phép hay chính sách mật khẩu. Không đối chiếu Trial cho tình huống chuyển bản nội bộ HOFF. Chưa triển khai bản sửa cache lên production.

## 28/12/2026 · ST-08 · Chiều rộng bảng và menu lịch sử gửi email

Đã mở Email đã gửi, Thành công và Gửi bị lỗi trên Chrome HELIOSOFFICIAL, đối chiếu production với 1Office Trial ở 390×844, 768×1024, 1024×768, 1280×720, 1366×768, 1440×900, 1600×900, 1920×1080 và 2560×1440. Trước khi sửa, thanh bên có thể che vùng làm việc, ô tìm kiếm bị ẩn và hai bảng còn dùng kích thước của màn hình 1920 khi mở trên laptop.

Bảng lấy kích thước tối thiểu lúc mở và phân phối lại phần dư khi kéo cửa sổ. Giữ thanh bên 70 px, đặt góc bảng tại (86, 173), thu gọn các tab phụ và giữ tab hiện tại. Trên điện thoại, cho cuộn ngang thanh công cụ để vẫn tới được phân trang và Cài đặt, giữ nút lọc trong màn hình. Giới hạn thay đổi ở lịch sử. Giữ nguyên cấu hình gửi, quyền và dữ liệu.

Đối chiếu QA bằng 104 nhật ký giả. So độ rộng từng cột khi đổi kích thước ở cả 27 tổ hợp và mở riêng ở 1920, 2560. Kiểm tra menu tab, tìm kiếm nâng cao, chuyển trang, danh sách tài khoản gửi và email mẫu. Hai người dùng thiếu quyền quản trị đều bị chặn ở ba tab. Không gửi hoặc thử lại thư. Có ba bài kiểm thử bố cục trong history-layout.test.mjs.
Sau khi lên bản 4e479cd đã đo lại trên production và Trial. Từng cột cùng tọa độ bảng trùng cả 27 lượt. Chuyển thẻ qua menu, mở bộ lọc và cài đặt danh sách thành công. Với 4 nhật ký production và 923 nhật ký Trial, số đếm và phân trang khác nhau. Ở 390 px ô tìm kiếm còn ngắn 25 px. Chỉnh riêng CSS để đủ 260 px và cho số bản ghi xuống dòng khi không có phân trang.

## 28/12/2026 · AU-14/15 · Đặt lại mật khẩu HOffice qua email

Trên Chrome HELIOSOFFICIAL đã đối chiếu khung đổi mật khẩu HOFF. Đường dẫn đăng nhập 1Office Trial quay về trang chủ vì còn phiên đăng nhập. Không đăng xuất hoặc yêu cầu gửi thư thật. Giao diện mới sử dụng khung đăng nhập, CSS và phông Inter Tight của HOFF. Giữ bước xác nhận của Keycloak và tùy chọn đăng xuất phiên khác. Thư HTML và văn bản thuần hiển thị thời hạn từ máy chủ.

Đã thử trên Keycloak 26.6.2 và SMTP cục bộ với tài khoản giả. Chrome mở thư, xác nhận, nhập lại sai, đổi thành công và tự quay về trang đăng nhập HOFF cục bộ. Liên kết đã sử dụng và hết hạn đều bị chặn. Kiểm tra email, xác nhận và biểu mẫu ở 375 px không tràn ngang. Bài kiểm thử tích hợp dựng mới máy chủ, gọi execute-actions-email với client_id, kiểm tra thêm chính sách độ dài, đích /login và thư dưới một phút. Chưa triển khai production.

## 28/12/2026 · ST-08 · Hậu kiểm ba thẻ lịch sử gửi trên production

Chrome HELIOSOFFICIAL tại chiều rộng 1920 px. Bản 16f4a6c có 4 thư, 2 thành công và 2 lỗi. Đã mở ba thẻ, hộp tìm kiếm 582 × 500, cài đặt danh sách và chọn cột. Mỗi thư lỗi có một lần trước, lọc 12h40 chỉ ra B2 và lọc Lỗi ra hai thư. API chỉ đọc xác nhận hai lịch sử, lọc số lần gửi lại và sắp xếp. Web, API và worker cùng phiên bản. Không gửi lại thư hay lưu tùy chọn của quản trị viên.

Đã đo trực tiếp Trial và Helios. Tiêu đề bảng tại (86, 173), cao 44,5 px. Cột cuối trên bản 16f4a6c lệch tối đa 0,078125 px do cộng sai số làm tròn và dải thẻ cao hơn mẫu 0,5 px. Dùng độ rộng gốc cho bộ cột mặc định, giữ tỉ lệ khi đổi bộ cột hoặc cửa sổ rộng hơn 1920 px. Đo lại trên Chrome QA cùng chiều rộng, cả 27 cột khớp số đo Trial và thẻ đầu tại (132, 59.5).

## 28/12/2026 · CORE-31 / ST-08 · Khôi phục đường dẫn chạy API và worker

Khi phát hành ST-08 cùng thay đổi AT-58, VPS từ chối bản fdbab19 do thiếu điểm vào API. Đã tái hiện trên d17295f, xác nhận main.js và worker.js được tạo ở dist/api/src trước sửa. Thêm cấu hình biên dịch riêng cho Nest, kiểm tra lại hai tệp trực tiếp dưới dist bằng node --check. Tiếp tục chạy kiểm thử bao gồm Excel phân ca. Chrome QA đã xác nhận cả hai tài khoản hạn chế đều không nhận hàng dữ liệu và ô tìm kiếm. Sắp xếp tiêu đề 107 thư trên giao diện qua ba trang 50/50/7, không mất dòng ở ranh giới trang.

## 28/12/2026 · HR-46 · Màu chữ trên thẻ Tiến trình tiếp nhận hồ sơ

Trên Chrome HELIOSOFFICIAL, tên thủ tục trên Trial dùng màu xám #83868C. Trước khi sửa, HOFF production đổi tên mục đã nhận sang xanh và mã giao diện dùng cùng dấu tích cho cả hai trạng thái. Đã bỏ màu ghi đè và dùng dấu tích cho mục đã nhận, dấu trừ cho mục chưa nhận. Bản xem thử cục bộ trên cùng Chrome hiển thị hai mục đã nhận và một mục chưa nhận với cùng màu chữ gốc, ngày nhận vẫn hiện. Đã gỡ trang thử, không ghi dữ liệu hồ sơ.

## 28/12/2026 · HR-46 · Khoảng cách trong hộp thoại Cập nhật thủ tục tiếp nhận

Đã mở thẻ Tiến trình tiếp nhận hồ sơ trên 1Office Trial bằng Chrome HELIOSOFFICIAL, thử đánh dấu để hiện ô ngày rồi hủy. HOFF dùng lề nội dung 16 px và chân hộp thoại 8 px có đường phân cách như Trial. Chỉ danh sách cuộn khi thiếu chiều cao. Giữ nguyên thứ tự nút và cách lưu của HOFF.

Đã kiểm tra cùng Chrome bằng bản xem thử cục bộ của thành phần thật với 9 thủ tục mẫu, 2 mục hỗ trợ tệp. Khi chọn Đã nộp đủ, cả 9 ô ngày hiển thị vừa với cửa sổ 809 × 775. Ở 390 × 620, đã cuộn tới Ảnh 3x4, bỏ chọn, chọn lại và kiểm tra hai nút vẫn ở chân hộp thoại. Đã hủy và gỡ trang thử. Chưa kiểm tra bản sửa trên production.

## 28/12/2026 · ST-08 · Lịch sử gửi email

Trên cùng Chrome HELIOSOFFICIAL đã mở Email đã gửi, Thành công và Gửi bị lỗi trên 1Office Trial (923, 795, 128) và production trước sửa (4, 2, 2). Đối chiếu thứ tự, độ rộng và căn lề 10, 8 và 9 cột dữ liệu, thanh công cụ, hộp tìm kiếm nâng cao, menu sắp xếp, chọn cột, kiểu xem và nội dung lỗi khi tự gửi lại. Bổ sung lọc theo ô, thời gian Việt Nam, điều kiện VÀ/HOẶC, lối tắt và sắp xếp trước phân trang. Trên Trial khi bấm phút gửi của thư QA kết quả trống và bấm số lần gửi lại vẫn hiện toàn bộ thư lỗi. Helios lọc theo đúng phút và số lần trong nhật ký. Không ghi tùy chọn vào tài khoản Trial.

QA riêng với PostgreSQL có 107 thư, 53 thành công và 54 lỗi. Kiểm tra API với hai vai trò bị từ chối, năm khóa sắp xếp, trang 50/50/4 khi lọc 104 thư, dữ liệu cũ thiếu loại tài khoản, nhóm điều kiện và ba chuỗi gửi lại. Trên Chrome QA kiểm tra cả ba thẻ ở 1920 × 791, tìm trạng thái lỗi, bỏ lọc, bảng chọn cột, lưu Chia đôi và tải lại, số lần gửi lại, lần gửi trước và log kỹ thuật EDNS. 2.795 kiểm thử API và 222 kiểm thử UI policy đạt. Không gửi thêm thư trên Trial hay production trong lượt kiểm tra này.

## 28/12/2026 · HR-46 · Tiếp nhận hồ sơ từ danh mục đến Thông tin chung

Trên Chrome HELIOSOFFICIAL đã xem 1Office Trial ở Hồ sơ nhân sự → Cài đặt chung, Thủ tục tiếp nhận, Tạo mới → Tiếp nhận, Sửa → Tiếp nhận, ghép cột import, thẻ Tiến trình tiếp nhận hồ sơ và hộp thoại Cập nhật thủ tục tiếp nhận. Có 9 thủ tục hoạt động, 2 thủ tục cho phép tệp, tổng cộng 20 trường ghép riêng. Đã thử đổi tình trạng và bỏ dấu nhận trên biểu mẫu, không lưu thay đổi trên Trial.

Trên HOFF cùng hồ sơ Chrome đã tạo một thủ tục QA có đính kèm, bật và tắt tự động, kiểm tra ba trường ghép cột của mục mới. Đã tạo nhân sự QA kèm PDF, kiểm tra liên kết trên thẻ, cập nhật nhanh ngày 28/12 và bỏ chọn một mục khi Đã nộp đủ, tải lại, vào Sửa để đánh dấu lại rồi đối chiếu tổng quan. Biểu mẫu dùng ô cao 48 px và nhãn nổi. Thẻ dùng dấu kiểm, tên thủ tục, ngày nhận và liên kết tệp. Hồ sơ cũ giữ nguyên cờ theo mã cố định.

Đã chạy hai bảng Excel tổng hợp bằng ExcelJS qua bộ đọc, xác thực và ghi import trên PostgreSQL riêng. Khi tắt tự động, chỉ mục có ngày được đánh dấu. Khi bật, cả 10 mục hoạt động kể cả mục QA được đánh dấu. Đã thử đổi tên, vô hiệu hóa, import danh mục 3 dòng có 1 dòng trùng, xem lịch sử, xóa nhiều dòng và hoàn tác giao dịch nếu có thủ tục đang dùng. Phần thử Excel dùng trực tiếp bộ xử lý của API. Chưa chạy xuyên suốt hàng đợi import qua trình duyệt hay ghi file lên Trial.

## 28/12/2026 · ST-08 · Kiểm tra nhận thư và lịch sử gửi lại

- Chrome HELIOSOFFICIAL, Trial và Helios production, giờ Việt Nam. Gmail nhận đúng nội dung Helios lúc 12h13m29 và Trial lúc 12h14m06, mỗi thư sau khoảng 4 giây. Mỗi bên có đúng một thư nhận, DKIM đạt. Lỗi được tạo bằng máy chủ .invalid riêng, không sửa máy chủ thật.
- Bật khoảng 12h18m50, tắt lúc 12h42m08. Giới hạn một lần, chờ 5 phút, trong 6 giờ, 20 thư mỗi lượt. Helios quét lúc 12h20, 12h30, 12h40. Hai lỗi lúc 12h18m56 và 12h25m21 được thử lại lần lượt lúc 12h30 và 12h40. Trial B2 lỗi lúc 12h25m20, có một lần thử lại lúc 12h41m02. A1 lúc 12h19 và lỗi trước giờ bật không đổi. Không suy ra chu kỳ từ một lần gửi lại.
- Đã xác minh công tắc tắt cả hai bên và khôi phục đủ thông số ban đầu. Trial cần lưu riêng khi bật trong 8 giây rồi tắt. Lỗi ngoài QA gần nhất đã từ 25/12. Đã dọn riêng tài khoản gửi Trial 78, 79 và tài khoản gửi QA trên production, giữ nhật ký. Gmail vẫn chỉ có hai thư QA.
- Đo cột ở 1920 px cho Email đã gửi, Thành công, Gửi bị lỗi. Gửi bị lỗi có Số lần gửi lại. Chỉ tính lần cuối với chuỗi thư thử tự động đã ghi kết quả mới, giữ kiểm toán từng lần. Không ẩn lỗi của thư chỉ mới xếp hàng. Bổ sung hướng dẫn và log kỹ thuật đã lọc khi xem Lý do, thời gian chính xác đến mili giây. Không lưu phản hồi SMTP thô, địa chỉ BCC hay mật khẩu trong thông tin chẩn đoán.
- Chi tiết lịch sử gửi lại có tab Thay đổi và Toàn bộ cài đặt, đủ năm trường cũ và mới. Dùng chữ cái tên tài khoản và giữ bộ lọc Bật/Tắt của Helios. Chrome QA kiểm tra hai lớp hộp thoại, Escape, bộ lọc, mã EDNS và hai vai trò bị chặn đọc/sửa cấu hình. SMTP giả lập, PostgreSQL và Redis tách biệt kiểm tra thư đến sau khi SMTP hoạt động lại, lỗi tiếp diễn, giới hạn một lần và bộ đếm ở ba tab.

## 28/12/2026 · AT-26 · Nghỉ giữa kỳ và công chuẩn ngoài nhóm

Trên Chrome HELIOSOFFICIAL, tạo mẫu Trial 594 riêng cho tháng 12/2026. Tính lại tới 100% sau khi đổi nhóm. Mã 2544 nghỉ từ 10/12 chỉ có ô ngày 01–09. Mã này và mã 2543 đang làm cùng cho 0 ngoài nhóm, 0 khi chọn tổng số ca được phân, 26 khi khớp nhóm `=TOTAL_DAY-TOTAL_SUNDAY-1`. QA Import A cho 26 trong nhóm, 9 theo số ca và 9 ngoài nhóm. QA Author cho 1 theo số ca và ngoài nhóm. QA Probation đã nghỉ cho 0 ở cả hai cách. Đã tắt mẫu và mở lại bảng toàn công ty trên Trial.

Áp dụng kết quả cho HOFF bằng cách tách ca phân khỏi ca mặc định khi không khớp nhóm. Đối chiếu qua kiểm thử dịch vụ bảng công và phân ca, gồm nhiều ca, ca nửa ngày, ngày nghỉ, mốc làm việc cuối, ca sau nghỉ, công thức tháng và mẫu không có quy tắc. Không thay đổi dữ liệu ngày. Trial không có cấu hình ca mặc định HOFF giống hệt để thử trực tiếp. Không sửa UI hoặc dữ liệu production.

## 28/12/2026 · ST-08 · Gửi email và tự động gửi lại

Chrome HELIOSOFFICIAL mở danh sách tài khoản, Gửi thử, Lịch sử gửi email, Gửi bị lỗi và Cài đặt trên 1Office Trial. Đối chiếu production c85636b và Helios QA. Trial không gửi thư, không lưu cấu hình, kiểm tra lại công tắc tắt. Tài khoản Trial 13155 (người dùng 8129) giữ nhóm 1117, trường loại tài khoản BASIC bị vô hiệu hóa. Đặt mật khẩu tạm, không gửi email. Dùng phiên trình duyệt tách biệt vì cả ba hồ sơ Chrome đều có phiên Trial. Tài khoản bị chặn ở danh sách gửi, thêm, mẫu, lịch sử và cài đặt. Đã khóa lại và kiểm tra đúng bản ghi trong danh sách khóa. Chưa xác minh tính phí thực tế, gói cao hơn hay thời điểm chạy nội bộ của Trial.

Gửi thử dùng thanh công cụ thư viện chung, gợi ý danh bạ và thẻ địa chỉ, có thể đóng mở CC/BCC. Các trường bị ẩn không được gửi. Đối chiếu trên Chrome hai thông báo thiếu dữ liệu, khung 582 × 692 px, khi bật CC/BCC ở 1920 × 791 khung 588 × 775,17 px. Bốn trường gửi lại và nút Cập nhật khớp vị trí ở 1920 × 791, 1440 × 900, 1366 × 768, 1280 × 720 và 1024 × 768. Giữ chân trang trong bề rộng nhìn thấy thay vì tràn ở 1024 px. Bộ lọc lịch sử có Từ ngày, Đến ngày và Tác vụ. Trial trống, không có giá trị tác vụ để đối chiếu nên Helios dùng bật/tắt theo nhật ký hiện có. Lọc trên máy chủ trước khi lấy 100 bản ghi mới nhất.

QA riêng với PostgreSQL, Redis, SMTP giả, ba vai trò và tài khoản quản lý qua nhóm. Lưu 5 lần, tải lại, lọc, tắt. Thử gửi thành công với CC và BCC, kiểm tra không lộ BCC. Gửi lại thủ công một lần rồi vô hiệu hóa thao tác. Thử hai lượt quét cùng thời điểm, giãn lần tiếp theo, thành công sau lỗi, bỏ qua thư cũ và thư nhận một phần, dừng khi tắt, kiểm tra thu hồi quyền. BullMQ thử cả failed và completed có sent=false. Không gửi ra ngoài, không ghi cấu hình production. Build web và API, 2.749 kiểm thử API, 221 UI policy và 3 kiểm thử thư viện đạt.

## 28/12/2026 · ST-11 · Hậu kiểm production c85636b trên Chrome HELIOSOFFICIAL

Mở trang tạo mẫu trên production và 1Office Trial trong cùng hồ sơ, vào Thư viện mẫu. So Mẫu sẵn từ Helios Office với Mẫu của tôi ở Trial. Thay đổi kích thước khi đọc trên Helios và mở lại từng mẫu ở từng kích thước trên Trial. Không lưu hay gửi thư. Đã khôi phục kích thước Chrome.

| Vùng hiển thị | Vùng đọc Helios (15 thẻ) | Vùng đọc Trial (24 thẻ) | Vị trí Y nút Helios / Trial |
| --- | ---: | ---: | ---: |
| 1920 × 847 | 316 | 428 | 130 / 130 |
| 1440 × 900 | 407 | 568 | 130 / 130 |
| 1366 × 768 | 428 | 589 | 130 / 130 |
| 1280 × 720 | 428 | 665 | 130 / 9 |
| 1024 × 768 | 519 | 713 | 130 / 9 |
| 1024 × 550 | 495 | 495 | 9 / 9 |
| 1280 × 460 | 405 | 405 | 9 / 9 |

Số đo theo px CSS. Khi lọc “sinh nhật” ở năm kích thước đầu, hai bên cùng có một thẻ, khung ngoài 168 px, iframe 150 px, chiều cao cuộn 203 px trên vùng 166 px. Nút “Chọn mẫu này” có tọa độ (194,96875 px, 130 px), kích thước 136,390625 × 36 px. Lọc “vận tải” ở 1920 × 847, 1280 × 720, 1024 × 768 cho cùng khung 189 px, iframe 150 px và nút tại (353,40625 px, 130 px).

Lọc “thư” có bốn thẻ ở cả hai bên. Ở 1024 × 768, thẻ thứ tư Helios có tiêu đề xuống hai dòng cao 42 px, làm hàng thứ hai cao 88 px so với 67 px của Trial. Vì vậy vùng đọc cao 225 và 204 px, nút cùng tại (221 px, 130 px). Khi lưới cao hết cửa sổ, nút cùng cách mép trên 9 px. Chiều cao vùng đọc khớp quy tắc bố cục theo số hàng, chiều cao hàng và giới hạn cửa sổ. Giữ nguyên bản đã triển khai.

## 28/12/2026 · ST-11 · Đối chiếu khung đọc thư viện sau khi đăng nhập lại Trial

Chrome HELIOSOFFICIAL, mở trực tiếp Trial, tab production đã tải và QA tách biệt. Đối chiếu trên cùng số hàng vì có 24 thẻ Trial và 15 thẻ Mẫu sẵn Helios. QA dùng 24 bản ghi giả cùng phân bố xuống dòng, không sao chép nội dung hoặc dữ liệu cá nhân từ Trial. Thử bộ lọc sinh nhật, bỏ lọc, mở lại, Escape, quay lại, chèn mẫu và thay đổi kích thước khi khung đang mở. Không lưu hoặc gửi thư trên Trial hay production.

Khi lọc còn một thẻ ở 1920 × 847, khung ngoài trước sửa cao 205 px, sau sửa 168 px bằng Trial, phần nội dung cao 150 px và có cuộn. Thanh cuộn chiếm 6 px. Với 24 thẻ, khung nội dung Trial và QA lần lượt cao 428, 568, 589, 665, 713 px ở 1920 × 847, 1440 × 900, 1366 × 768, 1280 × 720 và 1024 × 768. Thư viện 15 thẻ ở 1920 × 847 có 3 hàng và vùng đọc 316 px. Khi thay đổi kích thước trong khi đọc, Helios tính lại chiều rộng và chiều cao theo lưới mới, tránh giữ chiều rộng cũ như Trial.

Vị trí và kích thước nút khớp cả 9 tiêu đề giống nhau ở 1920 × 847. Ba tiêu đề trước đó lệch 0,95–2,14 px vì phông bị tách tập ký tự. Chỉ dùng Inter Tight Regular gộp Latin và tiếng Việt cho tiêu đề và thẻ. Nguồn Google Fonts ofl/intertight/InterTight[wght].ttf, chốt trọng lượng 400 và tạo WOFF2 bằng fonttools, kèm OFL. Kiểm tra build web, lint, 221 kiểm thử quy ước UI, 3 kiểm thử thư viện và audit tính năng.

## 28/12/2026 · ST-11 · Nghiệm thu production 393b661

Web, API và worker chạy 393b661, kiểm tra sức khỏe đạt. Chrome HELIOSOFFICIAL sau đăng nhập mở riêng bản nháp mới, lần lượt so cả 15 mẫu giữa chi tiết thư viện, trình soạn và Xem trước theo đúng đối tượng. Văn bản hiển thị khớp khi bỏ khoảng trắng. Không tràn ngang ở 1920 × 791 px. Kiểm tra cảnh báo thiếu đối tượng, tìm tên, chuyển thẻ, quay lại, hoàn tác, tra cứu hồ sơ QA trong mẫu tháng, xóa lựa chọn và giữ nguyên từ khóa trong bản nháp. Không gửi hoặc lưu trên production.

Đối chiếu với số đo Trial trước khi triển khai. Giãn dòng 20,24 px và 24 px ở hai mẫu chữ, tiêu đề 48/56 px và đoạn mở đầu 17/30 px ở hai mẫu lương. Nút lần lượt có nền #ff3621 và #cc2021, đệm 16 × 34 và 16 × 40 px. Tại 1920 × 847 px, Xem trước ở x 610, y 61,5, kích thước 700 × 724 px, nội dung 676 × 593 px. Trial đã hết phiên ở lượt kiểm tra này, tiếp tục đo sau khi đăng nhập lại.

## 28/12/2026 · AT-26 · Phạm vi công chuẩn sau khi xóa danh mục

Chrome HELIOSOFFICIAL, 1Office Trial, mẫu QA AT26 CC 281226 (593) không hoạt động. Đã gắn phòng ban và vị trí thử vào công chuẩn tùy chỉnh, xóa vị trí thử rồi mở lại Chi tiết và Sửa → Công thức chấm công. Công thức và phòng ban còn nguyên, Vị trí hiện “Tất cả”, cập nhật lại thành công. Đã thêm dòng có hai phòng ban. Sau khi chủ dự án xác nhận, đã xóa duy nhất QAAT26281226. Tải lại danh mục không còn mã này. Màn hình sửa hiện “Tất cả” khi hết phòng ban, chi tiết hiện “Tất cả phòng ban thuộc đối tượng phòng ban đã chọn”. Dòng thứ hai giữ QA AT26 parity department 1212 và QA AT26 Fixed 1512. Cập nhật thành công, mở lại vẫn đúng, bảng vẫn không hoạt động.

Cùng hồ sơ Chrome, kiểm tra HOFF bằng màn hình sửa và chi tiết cục bộ qua ứng dụng Next tạm nối dịch vụ thật với PostgreSQL riêng. Xóa lần lượt vị trí và phòng ban thử. Dòng đầu hiện “Tất cả” ở cả hai ô, dòng sau giữ QA và HR. Lưu từ tab mở trước khi xóa, tải lại và đối chiếu nhật ký trước/sau trong cơ sở dữ liệu. Không đổi công thức hay tự ghi khi xem. Sau khi chỉnh nhãn chi tiết, đã so sánh bốn cột trên cả hai dòng bằng dữ liệu mô phỏng mẫu 593 trong cùng Chrome, khớp nội dung khi bỏ số thứ tự. Vẫn kiểm tra quyền, mã mới và nhóm công chuẩn trùng phạm vi.

Đạt 2.739 kiểm thử đơn vị API, 164 kiểm thử đầu cuối API và 221 kiểm thử giao diện theo quy tắc dự án. Đã kiểm tra kiểu và lint các tệp sửa. Không ghi dữ liệu production.

## 28/12/2026 · ST-11 · Kiểm tra 15 mẫu trên production sau đăng nhập

Chrome HELIOSOFFICIAL mở Trial và production 402ec85. Đối chiếu 15 nội dung tương ứng trong thư viện, chọn lần lượt 15 mẫu trên production. Văn bản sau khi chèn khớp bản xem trong thư viện khi bỏ khoảng trắng, không tràn ngang ở chiều rộng trình duyệt 1920 px. Kiểm tra lọc theo tên, chuyển thẻ, quay lại, giữ hoặc thay tiêu đề theo mẫu, hoàn tác thân thư và thay mã, tên giả trong Xem trước. Không lưu hay gửi thư trên hai hệ thống thật. Chủ ý giữ khác biệt về tên, ngày, thương hiệu, đường dẫn, dữ liệu nhận diện và vị trí của các mẫu đã gộp trong thẻ Mẫu sẵn.

Đối chiếu thêm cảnh báo Chưa chọn đối tượng, chọn Hồ sơ nhân sự và ô Tên/mã bản ghi trên Trial. Điều chỉnh hộp thoại, giãn dòng thư mời nhận việc, thư xây dựng mối quan hệ, hai bố cục thông báo lương, từng mục thời hạn, phản hồi, lưu ý, màu và khoảng đệm nút. Chỉ tạo kiểu nút cho đường dẫn nội bộ đã định. Giữ nút điền từ khóa tạm riêng trong Helios, chưa có tra cứu bản ghi CRM, tuyển dụng. Không gắn dữ liệu xem trước vào bản lưu.

QA trên Chrome cùng hồ sơ với cơ sở dữ liệu riêng. API thêm, đọc, sửa và đọc lại 15 mẫu. Người thiếu quyền nhận 403. Kiểm tra lưu từ trình soạn và mở lại qua menu Sửa với mẫu tháng. Tra cứu danh bạ trong QA dùng dữ liệu giả, kiểm tra tên có ký tự đặc biệt, xóa lựa chọn và xác nhận từ khóa gốc. Kiểm tra giãn dòng, chữ và nút cả bốn mẫu thay đổi. 2.737 kiểm thử API, 221 kiểm thử quy ước UI và 3 kiểm thử thư viện đạt.

## 27/12/2026 · ST-11 · Thư viện mẫu email

Chrome HELIOSOFFICIAL, cùng hồ sơ mở trang Thêm Email mẫu của Trial và production 9114e22. Trial có 24 thẻ trong mỗi danh sách cá nhân và chia sẻ, thẻ mẫu sẵn trống. Đọc từng nội dung và đối chiếu các bản lặp qua khung đang hiển thị. Bấm chọn ở các mẫu nghiệp vụ. Mẫu có tiêu đề thay tiêu đề hiện tại, mẫu không có tiêu đề chỉ thay nội dung. Không gán tên, đối tượng hoặc chủ đề cho mẫu đang soạn. Sửa ghi chú cũ về giữ tiêu đề.

Theo lựa chọn của người dùng, đưa vào thẻ Mẫu sẵn 15 mẫu đã biên tập và ẩn danh. Gộp bốn bản mời phỏng vấn, hai bản chào hàng vận tải và hai bản kiểm tra bảng lương tháng, giữ riêng mẫu nhắc phiếu lương. Loại bốn bản thử hoặc không đủ nội dung. Bỏ ảnh hỏng, tên riêng, dấu hiệu nhận diện, liên hệ, thông tin đăng nhập và liên kết bên ngoài. Không nhập bản ghi cá nhân Trial vào cơ sở dữ liệu Helios. Chỉ thẻ cá nhân và chia sẻ có lọc đối tượng. Bộ lọc độc lập theo thẻ, tên thẻ ngắn căn trái. Khung chi tiết nằm dưới thanh thẻ, thay đổi theo số hàng, đóng quay về bộ lọc. Helios vẫn áp dụng phân quyền, lọc theo dữ liệu thật và hiển thị trạng thái trống rõ ràng.

Chrome QA với Postgres tách biệt. Đối chiếu nội dung 15/15 bản xem trước sau khi chèn, lọc theo tên và chủ đề, chuyển thẻ, Escape, điền dữ liệu xem trước, lưu và mở lại mẫu tháng có khung 640 px. Xác nhận còn {code} và {name}, không lưu giá trị tạm. API thêm, đọc, sửa 15 mẫu và từ chối tài khoản thiếu quyền (403). Chạy 2.734 kiểm thử API, 221 kiểm tra UI và 2 kiểm thử thư viện. Không gửi thư thật.

## 27/12/2026 · ST-08, ST-11 · Đối chiếu menu và luồng soạn thư

Đối chiếu trực tiếp trong cùng hồ sơ Chrome HELIOSOFFICIAL trên Trial và production 32bf3c5. Đo ở chiều rộng 1920 px, thử thêm trên Helios QA. Vị trí 25 nút ban đầu trùng nhau nhưng khác menu bên trong. Bổ sung hai cấp chọn khung 1–3 cột và dòng ngăn cách, 60 ô màu, nhập màu, ảnh, liên kết, chọn mẫu qua chi tiết, thay thân thư và hoàn tác. Giữ nội dung mẫu riêng Helios. Kiểm tra lưu và mở lại hai cột 50%, tiêu đề chứa {code}, thân có {contract.allow_2}, lọc Họ và tên ra 3 kết quả. Sửa neo và chiều rộng menu, vẫn cho tìm không dấu.

Từ Lịch sử gửi email mở Cài đặt ở cả hai hệ thống, so mặc định tắt và bốn lựa chọn khi bật, không lưu cấu hình ở hai trang thật. QA tách biệt đã thử xóa giá trị, chặn lưu thiếu, chọn lại, bật, tắt, nhật ký và tài khoản bị từ chối. SMTP giả thử lỗi rồi thành công, chạy đồng thời không lặp người nhận. Không gửi email ra ngoài. 2.733 kiểm thử API đạt và kiểm tra UI đạt.

## 27/12/2026 · ST-08, ST-11 · Soạn email và tự động gửi lại

Chrome cùng hồ sơ trên 1Office Trial và Helios QA. Đã đối chiếu thứ tự, vị trí và chức năng của thanh 25 nút, bảng chọn từ khóa, mở thư viện mẫu, HTML, ảnh, phông chữ, thu phóng, ký tên. Thử chèn Mã NS vào tiêu đề, Họ và tên vào thân, xem trước bằng dữ liệu giả, lưu mẫu 2 cột và mở chi tiết. Danh mục 12 đối tượng có 2.183 khóa tĩnh. Danh mục HR bổ sung theo cấu hình Helios, không đọc số lương hoặc giá trị hồ sơ. Thư viện có mẫu khởi đầu riêng của Helios. Trial chỉ hiện tên nhóm khối dựng sẵn nên dùng khung 1–3 cột và đường phân cách. Chữ ký lưu theo tài khoản, chưa đồng bộ chữ ký nhà cung cấp.

Trong Lịch sử gửi email mở Cài đặt, so sánh bốn tập lựa chọn và hộp Lịch sử hoạt động. Không lưu cấu hình Trial. QA đổi lên 5 lần, lưu, tải lại, trả về tắt. Kiểm tra quyền quản trị, người chỉ được dùng địa chỉ và người ngoài. Thử máy chủ SMTP giả, Redis và Postgres riêng với hai lượt quét đồng thời, thử lại lần đầu lỗi, lần sau thành công. Thư cũ, thư đã nhận một phần không bị phát lại. BullMQ thử cả job failed và completed có sent=false. API 2.731 bài và UI policy 221 bài đạt. Không kích hoạt gửi lại trên production, không gửi thư thật. Chưa đo lịch gửi trên hạ tầng 1Office.

## 25/12/2026 · ST-08 · Menu dòng và cột

Sau khi đã kiểm tra chuột phải, phát hiện nút ba chấm trên dòng và cài đặt cột bị đóng bởi sự kiện click. Chrome trên QA độc lập đã kiểm tra cả hai cách mở, ẩn Host, chuyển giữa hai menu, Escape, mở và hủy Gửi thử. Tài khoản được cấp một địa chỉ thử chỉ xem ba cột và dùng Gửi thử, bị chặn ba trang quản trị. Người không được cấp địa chỉ bị chặn cả bốn trang. Không gửi email, không mở rộng quyền. Dùng chung bộ điều khiển với Email mẫu và Lịch sử.

## 25/12/2026 · ST-08, ST-11 · Tùy chỉnh tab email

Chrome 1Office Trial và QA trong cùng hồ sơ, production ở phiên đã đăng nhập khác. Đã mở menu trên Tài khoản gửi, Email mẫu, Lịch sử gửi email. Tách tùy chỉnh tab khỏi điều hướng bên trái. Tab theo người dùng, không cấp thêm quyền. Lọc mẫu theo đối tượng trước khi xuất. Lọc nhật ký trên API trước khi chia trang, tính ngày theo giờ Việt Nam. Dùng 57 nhật ký giả trong PostgreSQL QA, kiểm tra 52 thành công, 5 lỗi và 2 dòng cuối trang 2, bật Liên hệ và tải lại, tạo lối tắt sang Email mẫu. Chọn bằng chuột Gmail và Outlook kèm trạng thái lỗi, đúng 5/57. Mở lại sau tải trang giữ đủ ba giá trị. Không gửi email, không bật tự động gửi lại. Tên menu chỉ cho chọn bốn trang đã có. Bộ lọc theo tên người gửi phụ thuộc tên được lưu trong nhật ký, không phân biệt người trùng tên.

## 25/12/2026 · ST-11 · Mẫu phiếu lương và menu email

Đã đối chiếu trên Chrome. Tab production mở từ trước khi phát hành còn chữ 400. Tải trang mới của 596b924 thấy 9 nhà cung cấp tách dòng, chữ 500 và nền đen 8%. Xác nhận 12 đối tượng, 5 chủ đề, tìm không dấu, chèn {code}, 2 danh sách trống sau dọn QA, lọc lỗi, xem trước và chuyển ngôn ngữ. Cả Trial và production có tiêu đề nhóm 512 × 42, dòng 512 × 38 và thanh cuộn 6 px. Sửa chênh lệch 1 px ở mép dưới qua tùy chọn khoảng cách riêng cho email. Các bộ chọn ngoài email giữ mặc định.

Kiểm tra mẫu vi, en, zh, ja, ru trên Trial. Bản cũ luôn lấy mặc định tiếng Việt. Web và worker nay dùng chung 5 mẫu, thêm chi nhánh theo cây phòng ban. Số tiền minh họa chỉ ở giao diện. Tại 1920 × 791, khung xem trước QA và Trial cùng rộng 760 px, vùng nội dung 736 × 553,69 px. QA đã thử đổi 5 ngôn ngữ, lưu, mở lại và khôi phục mẫu tiếng Anh, giữ mẫu Nhật. Hai phiên không quản trị bị chặn ở trang sửa. Chưa gửi email thật hoặc thay đổi mẫu trên production.

## 25/12/2026 · ST-08, ST-11 · Kiểm tra lại cấu hình email

Chrome cùng hồ sơ mở Trial và production, tái hiện lỗi tên nhà cung cấp dính vào nhau trên production. Trên bản QA, kiểm tra 9 dòng độc lập 159 × 38 px, bước 40 px, dòng đầu (118, 277) giống Trial tại 1920 × 825. Tìm không dấu, chọn bằng bàn phím, kiểm tra phương thức, nhóm đối tượng, bảng mẫu và lịch sử. Thử tìm rồi chèn {code} ở tiêu đề và {name} ở nội dung mẫu nhân sự. Trial có 12 đối tượng và 567 lựa chọn riêng cho hồ sơ nhân sự, gồm cả trường riêng của đơn vị. Helios chỉ cung cấp một phần, chưa tự điền tất cả khi gửi. Xem trước phiếu lương dùng số liệu minh họa, thư nghiệp vụ vẫn liên kết tới phiếu có kiểm soát truy cập.

Trial BASIC bị chặn ở 9 trang, giữ nguyên nhóm và đã khóa lại. API QA thử quản trị, người được cấp quyền gửi và người ngoài với SMTP cục bộ, xác nhận không lộ BCC trong lịch sử, lọc script và giữ bảng cùng màu. Redis QA thử đồng thời hai yêu cầu gửi lại cả khi lỗi và khi worker bỏ qua, mỗi trường hợp chỉ chạy lại một lần. Kiểm thử API 2722 đạt, kiểm tra UI 221 đạt. Chưa gửi email thật hay kết nối Microsoft.

Hậu kiểm production 1234c67 trên Chrome cùng hồ sơ với Trial. Tạo và sửa một tài khoản Khác dùng đuôi .invalid, không mật khẩu, không cấp quyền, không làm Email hệ thống. Kiểm tra hộp gửi thử rồi hủy. Tạo mẫu nhân sự, sửa, xem chi tiết và xem trước. Mở nhân bản rồi hủy ở cả hai danh sách. Xem trước thư phiếu lương và lọc lịch sử gửi lỗi trống. Đã sao lưu và xóa hai bản ghi thử, truy vấn lại còn 0 bản ghi và đủ 6 nhật ký tạo, sửa, xóa. Thử quyền giới hạn trên Trial và Helios QA, chỉ dùng quản trị trên production. VPS đạt 2722 kiểm thử API, 164 e2e và 221 kiểm tra UI.

So ảnh tiếp trên Chrome thấy chữ lựa chọn Trial đậm 500, nền dòng chọn đen 8%, nhóm đối tượng cao 42 px thay vì 32 px. Chỉnh phạm vi riêng hai trang form, thêm gợi ý khi tìm, bám tiêu đề nhóm khi cuộn. Khi chọn Khác, Helios ghi rõ phương thức Khác nếu cấu hình không dùng TLS, Trial để trống với gợi ý tls. Không thay đổi giao thức gửi. Trình soạn thảo vẫn dùng thanh công cụ chung Helios.

## 25/12/2026 · AT-16 · Tổng hợp và Tiến trình tính công khi có làm thêm

Chrome HELIOSOFFICIAL, [bảng QA 592](https://trial.1office.vn/apps/timekeep-attendance-template/view?ID=592). Bật tạm bảng có một người, ngày 24/12, ca JGA 08h–17h, hai chốt 08h và 17h, ban đầu 8 giờ và 1 công. Tạo hộ [đơn 552](https://trial.1office.vn/apps/approval-overtime-overtime/view?ID=552) 18h–19h, kiểu Tính công, Chốt Không. Duyệt hai bước, tính lại bảng. Ô 1.125⁺, Tổng hợp ghi 1.125 công trong ngày, 0 công ăn, 8 giờ và 1 công ca, 0.125 công và 1 giờ làm thêm. Tiến trình có hai bước tìm phân ca và phân ca được tính, liên kết phiếu 1098, số công 1.125, số giờ 9. Không có dòng mã đơn trong tab này. Hoàn duyệt, đặt đơn thử về Không duyệt, xác minh ngày về 1 công và tắt lại bảng.

Trên Chrome cùng hồ sơ, HOFF dùng PostgreSQL cục bộ và dịch vụ tính công thật với dữ liệu giả lập. Kiểm tra cả hai tab trên ca JGA, ca TS 08h30–17h nghỉ 12h30–14h có sáu chốt và một giờ làm thêm (ô 8⁺, 1.125 công), ngày JGA không có đơn (8 giờ, 1 công). Kiểm tra đích liên kết phiếu, quyền xem và trường hợp phiếu đổi sau lần tính. Giữ Lịch sử sửa công và cảnh báo riêng của HOFF. Không thay đổi bảng công production. Chưa thử được ca TS của công ty trên 1Office do thiếu quyền.

Đạt 2.712 kiểm thử API, 164 kiểm thử HTTP, 221 kiểm thử giao diện và typecheck. Không cần migration.

## 25/12/2026 · ST-08, ST-11 · Email, SMS

Đã mở 1Office Trial và Helios QA cùng hồ sơ Chrome, đối chiếu menu Email, danh sách tài khoản, thêm/sửa, nhà cung cấp, cấp quyền, gửi thử, mẫu, phiếu lương và lịch sử. Bản build QA đã thử chuyển hướng từ /admin/settings/smtp, tạo và nhân bản tài khoản, kiểm tra kết nối, đổi ngôn ngữ, mở từng vùng chỉnh sửa và xem trước, lọc gửi lỗi. Quyền trên QA dùng phiên giả lập ba vai trò, có kiểm tra guard và dữ liệu thật trong PostgreSQL riêng. Quản trị viên quản lý cấu hình, người được cấp chỉ thấy tài khoản được phép và gửi thử, ngoài phạm vi bị từ chối.

Máy chủ SMTP nội bộ chỉ nhận địa chỉ giả. Đã mở hai tệp EML kiểm tra HTML, CC, BCC và thử một lần bị từ chối. Đã kiểm tra thay tài khoản hệ thống, chặn xóa tài khoản đang dùng, thêm/sửa/xóa mẫu và khôi phục mẫu phiếu lương. Mẫu hiển thị số liệu minh họa, gửi thật giữ liên kết riêng. Lịch sử không lưu nội dung thư hệ thống. Không sao chép tài khoản 1Office. Chưa kiểm tra Microsoft OAuth với nhà cung cấp thật, đồng bộ Keycloak thật hoặc gửi thư ra ngoài. SMS/Zalo và quản lý ứng dụng OAuth độc lập nằm ngoài phần email.

## 25/12/2026 · AT-01 · Tự cập nhật bảng công khi nhận chốt từ máy

Chrome cùng hồ sơ đã mở Chấm công trên 1Office Trial và kiểm tra điểm vào, bảng tháng, tiến trình và các thao tác tính toán, lịch sử. Không có thiết bị kết nối để đo thời gian nhận log trên Trial. HOFF dùng chu kỳ 5 giây như khi bổ sung chốt thủ công.

API lấy phiên bản theo phạm vi xem, ngày địa phương, nhân sự trên trang, số bản ghi công, tổng số chốt và lần tính gần nhất. Bảng dùng chính dữ liệu đã đọc làm mốc so sánh. Khi có thay đổi, web tải lại báo cáo và cập nhật chi tiết ngày đang xem, giữ tab đã chọn. Không chạy lại công thức ở mỗi lần hỏi phiên bản. Tạm dừng khi tab bị ẩn, không theo dõi kỳ đã chốt.

Chrome HOFF cục bộ với PostgreSQL riêng, dùng thành phần bảng và chi tiết ngày, gửi log mô phỏng qua syncFromDevice. Ngày 24/12 từ vắng chuyển sang 0V sau chốt 08h00. Tab Phạt đang mở tự hiện “Không bị phạt”, tổng hai ngày giảm từ 400.000 xuống 200.000 đồng. Chốt 17h00 cho kết quả 8 giờ, 1 công. Từ khi xử lý xong đến phản hồi chi tiết ngày lần lượt khoảng 3,8 và 2,8 giây. Gửi trùng chốt ra giữ hai log, không tải lại báo cáo. Đã dọn dữ liệu thử. Không sửa production hay cấu hình ứng dụng đồng bộ.

Đạt 2.711 kiểm thử API, 164 kiểm thử HTTP, 219 kiểm thử UI, typecheck API và web, ESLint các tệp thay đổi và audit tính năng strict.

## 25/12/2026 · CT-13, NT-06 · Kiểm tra nhận thư và chu kỳ quét

Hậu kiểm 8d51dbd triển khai thành công trên web, API, worker. Máy chủ chạy đạt 2.709 kiểm thử API và 163 kiểm thử đầu cuối. Hai quy tắc production chạy từ 13h10m03,303 sang 14h11m00,001, cách 60 phút 56,698 giây. Chrome Trial 156 chạy từ 13h42m24 sang 14h44m25, cách 62 phút 1 giây, đều trả một hợp đồng 7340. Quy tắc 2 có các khoảng 63 phút 56 giây, 61 phút 6 giây và 61 phút 55 giây. Giữ ngưỡng một giờ ở Helios vì độ trễ thực tế trên Trial thay đổi. Đã xóa 7340, tìm toàn bộ theo mã ra 0 và xóa 156, còn 47 cảnh báo.

Thử thêm với đồng hồ thực trên QA. Trước giờ mở gửi đã có kết quả, chưa đưa thư vào hàng đợi. Lúc 13h36 gửi một thư, máy chủ nội bộ nhận 5 giây sau. Đến 14h37 tự quét lại, vẫn một thư. Đã dọn máy chủ thư, Redis và DB QA. Người dùng xác nhận Trial không có hộp thư QA và sẽ tự cấu hình SMTP production. Chưa xác minh email ngoài hệ thống.

Chrome Trial tạo hợp đồng QA 7340 và quy tắc 156 chỉ lọc một nhân sự QA, khung 08h–18h, không người nhận. Đã mở lại kiểm tra mẫu email lưu đúng. Production 302d21d quét hai quy tắc mặc định lúc 13h10m03 ngày 25/12 giờ Việt Nam. Hai quy tắc chỉ tô màu. SMTP tắt và chưa kiểm tra kết nối. Ngày xử lý thông báo không chứng minh thư tới hộp nhận.

Helios QA với PostgreSQL, Redis, worker và máy chủ SMTP nội bộ không chuyển tiếp nhận một thư cho người có quyền. Người ngoài phạm vi và tài khoản thiếu địa chỉ không nhận. Kiểm tra MIME HTML và văn bản UTF-8 có mã kết thúc 00284, giờ 37, ngày 01/06–31/07/2098, thời hạn 2 tháng, giờ quét và liên kết đúng hợp đồng. Mô phỏng quét lại sau một giờ không gửi trùng. Khi tắt SMTP hộp thư không tăng. Chưa xác minh thư ngoài hệ thống.

Sửa bộ đếm emailQueued loại tài khoản không có địa chỉ. Phân biệt kết quả bỏ qua và SMTP chấp nhận trong nhật ký worker, không ghi nội dung và địa chỉ. Đạt 2.709 kiểm thử API, typecheck, build và ESLint các tệp sửa.

## 25/12/2026 · CT-13 · Kết quả quét Trial và hậu kiểm df49549

Chrome Trial ghi nhận quy tắc 155 đạt 100% lúc 12h41m18, trả một dòng QA_AT26_IMPORT_1212_B-01-00283, ID 7339, chưa hiệu lực, trùng kết quả chọn của Helios QA. Đã dọn riêng quy tắc và hợp đồng, danh sách về 47 và tìm toàn bộ hợp đồng theo mã ra 0. Không có người nhận nên không có bản thư Trial thực gửi để so.

Quy tắc có sẵn trên Trial chạy lúc 11h37m10 và 12h41m06. Chọn làm mới danh sách Helios sau 60 phút và khi đổi ngày Việt Nam. Đây là chu kỳ suy ra từ quan sát, chưa xác nhận lịch nội bộ của Trial. Giữ ngày đã gửi khi quét lại. Kiểm thử PostgreSQL riêng cho kết quả 1 → 0 → 1, không gửi trùng. API 2.707 kiểm thử và web 263 kiểm thử đạt.

Production df49549 đồng bộ web, API, worker và sức khỏe đạt. Chrome cùng hồ sơ đã so 68 mục tĩnh, 26 hàm, 9 trường danh sách và 3 trường mặc định. Thử chèn date_diff_text rồi tải lại không lưu. Danh mục lương động 11 mục ở production, 98 ở Trial theo cấu hình từng bên. Sửa tiếp thứ tự và tiêu đề nhóm. Chrome QA so trực tiếp với Trial cho cùng thứ tự 9 trường, cùng chiều cao nhóm 38 px, đệm 8 × 16 px, chữ #fb6900, nền #f6f6f6 và hướng dẫn định dạng ngày giờ.

## 25/12/2026 · CT-13 · Thời hạn, dữ liệu liên kết và bảng trong email

Chrome cùng hồ sơ quản trị mở Trial, Helios và QA. Trên Trial đã tạo 7339 cho QA_AT26_IMPORT_1212_B, 01/06–31/07/2098, 37 giờ, và quy tắc 155 không người nhận. Lưu và mở lại nội dung chứa mã hợp đồng, giờ, họ tên viết hoa, mã hồ sơ, ngày giờ quét, hợp đồng hiện tại, đường dẫn phòng ban, thời hạn và bước duyệt. Lúc 12h05 Trial còn 0%, không thấy nút quét riêng. Chưa xác minh nội dung thư đã phát qua SMTP.

Đối chiếu 68 tên tĩnh gồm các nhóm liên kết trong danh mục đối tượng, 98 mã lương và phụ cấp phụ thuộc dữ liệu từng công ty. Thử chèn công thức trên QA. Hướng dẫn Trial cho 26 hàm, Helios chưa kết nối dịch tự động. Hàm ngày trong cảnh báo xử lý trọn ngày cuối, đơn vị ym, md, yd, bốn định dạng và nhãn tùy chọn. Không đổi kết quả Word. Dòng lương và phụ cấp lặp theo hàng bảng, bản văn bản thuần lấy từ HTML đã lọc. Quyền lương áp dụng theo người nhận. Bước duyệt dùng bước đã duyệt gần nhất trong vòng duyệt cuối của yêu cầu hợp đồng đã được phê duyệt có liên kết. Ký số dùng trạng thái hiện có như Excel, không giả lập ngày ký.

PostgreSQL tách biệt, tài khoản mô phỏng, worker tự chạy khi khởi động chọn đúng 7339 trong 21 hợp đồng. Không người nhận tạo 0 thư. Khi cấu hình bốn tài khoản chỉ quản trị và người xem đúng phòng nhận nội dung thử qua bộ thu nội bộ. Kiểm tra mã, 37 giờ, thời hạn 2 tháng, phân cấp, giờ Việt Nam, bước duyệt và bốn trường công ty. Thử thêm hai nhóm điều kiện trùng, 10 thông báo và 10 email duy nhất. 17 kiểm tra từ chối truy cập và ba vai trò cấu hình đạt. 214 kiểm thử API liên quan và 263 kiểm thử web đạt. Không đổi cấu hình production.

## 25/12/2026 · AT-27, AT-37, AT-12 · Tự gỡ phạt sau khi bổ sung chốt tay

Chrome, 1Office Trial, [bảng QA 592](https://trial.1office.vn/apps/timekeep-attendance-template/view?ID=592), phân ca 1098 cho một nhân sự QA, ca JGA 08h–17h. Công thức ca `=LEAVE_NOREASON*200000`. Ban đầu phạt 200.000đ mỗi ngày 24 và 25/12. Chuột phải vào ô công → Cập nhật chốt vân tay. Không bấm tính lại. Đọc kết quả bằng cách tải lại ở tab thứ hai, giờ Việt Nam.

| Ngày và chốt | Lưu thành công | Lần cuối còn phạt ngày đó | Lần đầu hết phạt | Kết quả |
| --- | --- | --- | --- | --- |
| 25/12 vào 08h | 11:34:34 | 11:35:59 | 11:36:15 | 0 công, còn 200.000đ của ngày 24 |
| 24/12 vào 08h, ra 17h | 11:37:12 | 11:39:09 | 11:39:16 | 8 giờ, 1 công, tổng phạt 0đ |

Tiến trình về 0% lúc bổ sung, sau đó đạt 100%. Tab lưu chốt còn hiển thị tổng cũ khi tab tải lại đã hiện kết quả. Khoảng quan sát xấp xỉ 86–102 và 117–124 giây, chưa xác định chu kỳ cố định. Đã ngừng bảng 592, giữ phân ca 1098 và ba chốt trên nhân sự QA. Chưa đo máy, ứng dụng hay đơn bổ sung.

HOFF ghi tác vụ cùng giao dịch với chốt và nhật ký, gửi ngay cho worker, tính cả ngày trước để xử lý ca qua đêm. Khi không gửi được thì tính tại API. Lịch quét gửi lại theo cùng mã nếu tác vụ vẫn xếp hàng sau 5 phút. Khi còn tác vụ, bảng đang xem tự kiểm tra sau mỗi 5 giây, tạm dừng nếu tab ẩn. Chặn chốt kỳ khi phát hiện tác vụ đang chờ. Giữ nguyên công thức và ảnh chụp bảng đã chốt.

Đã thử trên cùng Chrome với trang kiểm thử cục bộ dùng bảng, hộp thoại và chỉ báo thật, nối các dịch vụ HOFF qua máy chủ thử riêng, PostgreSQL và BullMQ tách biệt. Tạm dừng worker để kiểm tra tiến trình 0% và tổng cũ. Khi chạy lại, bảng tự hiện 100%, ngày 25 thiếu chốt ra, tổng 200.000đ. Thêm cặp chốt ngày 24 được 1 công và tổng 0đ. Đã dọn cơ sở dữ liệu và hàng đợi thử. Đạt 1.066 kiểm thử chấm công, 5 kiểm thử API và worker, 219 kiểm thử giao diện, kiểm tra kiểu API và web, ESLint các tệp sửa. Đây là kết quả trước triển khai.

## 25/12/2026 · AT-27 · Nghỉ không lý do khi ca chưa kết thúc

Chrome, 1Office Trial, bảng toàn công ty tháng 12. Cùng ca JGA 08h–17h ngày 24 và 25, không có chốt vào hoặc ra. Cả hai ngày ghi nghỉ không lý do nhưng tab Phạt báo không bị phạt. Bảng này không đặt công thức phạt nghỉ, dữ liệu cũ được tính từ ngày 21.

[Mẫu QA 591](https://trial.1office.vn/apps/timekeep-attendance-template/view?ID=591) chỉ có một hồ sơ, một công thức SHIFTS `CAL_FINE_LEAVE_NOREASON = LEAVE_NOREASON*200000`. Tính thủ công lúc 11h24 ngày 25/12, tiến trình 100%. Cả hai ngày đều ghi nghỉ không lý do, không có chốt và tab Phạt hiển thị 200.000đ mỗi ngày. Tổng 19 ca vắng là 3.800.000đ, các ngày sau 25/12 để trống. Đã ngừng hoạt động mẫu 591 và mở lại bảng ban đầu. Chưa kiểm chứng thời điểm tự động chạy lại sau khi có chốt.

HOFF giữ nguyên cách tính. Bổ sung kiểm thử từ calculateDay qua báo cáo, chi tiết ngày và tổng tháng. Dùng giờ Việt Nam đúng thời điểm trên, thêm ca tương lai, trường hợp chỉ có chốt vào và trường hợp không cấu hình phạt. Hai trường hợp sau là kiểm thử nội bộ. Đạt 1.054 kiểm thử chấm công, kiểm tra kiểu API và audit strict. Không thay đổi dữ liệu production.

## 25/12/2026 · CT-13 · Đối chiếu trình sửa trên Chrome

Production aa0a0bc đã chạy đồng bộ web, API và worker. VPS đạt 2.691 kiểm thử đơn vị và 163 kiểm thử đầu cuối. Trình xử lý QA dùng dữ liệu PostgreSQL giả, lặp hai lần với hai cài đặt trùng, 10 thông báo và 10 email vào bộ thu thử. Kiểm tra từ khóa nâng cao, ngày hiện tại, tên viết hoa và che lương của người khác ngoài quyền.

Chrome cùng hồ sơ đã mở hai quy tắc ba ngày ở production và Trial, so trực tiếp điều kiện, email và từ khóa. Trial có thêm lựa chọn trạng thái hết hiệu lực trong quy tắc cụ thể. Không ghi đè cấu hình thực tế ở hai bên. Sau chỉnh, đo trên Helios QA tại 1920 × 825 px, nút Cập nhật ở (102, 777) rộng 99,39 px, Hủy bỏ ở (211,39, 777) rộng 83,81 px và thẻ email bắt đầu tại (544,55, 512) trùng Trial. Khung thư 550 × 295 tại (102, 699) trước cuộn. Hộp từ khóa rộng 800, cao 742,5. Chữ và biểu tượng vẫn có thể khác theo bộ phông. Kiểm tra khung 390, 1024 và 1366 px không tràn ngang. Đã thử chọn hai trạng thái, thu gọn 1+, xóa hết, bỏ toán hạng, lưu và mở lại trên QA. 263 kiểm thử web đạt, build và typecheck đạt, lint còn 85 cảnh báo, không có lỗi.

## 25/12/2026 · CT-13 · Công thức, quyền cấu hình và email

Trial trên Chrome với quản trị đã thử danh sách, menu chuột phải, chọn đối tượng, thêm cài đặt, công thức ngày, 23 công cụ email và hộp từ khóa 5 thẻ. Quy tắc 154 chỉ lọc QA_AT26_IMPORT_1212_B, không người nhận. Mở lại xác nhận ngày kết thúc ≤ ngày hiện tại + 2 tháng − 1 ngày và nội dung QA {code} {date_finish}. Đã xóa 154, danh sách từ 48 về 47. Người chỉ xem QA 13155 trong phiên trình duyệt tách biệt thấy danh sách, không sửa, nhân bản, xóa hoặc vào thẳng trang thêm, sửa. Sau thử đã trả quyền nhóm 1431, trả tài khoản về 1117 và khóa lại.

Helios QA trên Chrome cùng hồ sơ với Trial đã thử thêm, nhân bản, nhập công thức và từ khóa, định dạng, bảng 2×2, phóng to, lưu và mở lại, giới hạn quyền chỉ xem. Đo bố cục ở 1920 px và trong khung 390, 1024, 1366 px. API QA với 20 hợp đồng giả, 7 trường hợp quyền, kiểm tra phạm vi, 403, 409, giá trị âm và sai định dạng. Bộ thu giả kiểm tra lọc người nhận, tránh lặp và HTML. 209 kiểm thử API liên quan và 263 kiểm thử web đạt, typecheck và build đạt. Lint không lỗi, còn 85 cảnh báo.

Trial chưa chạy quét 154 trước khi dọn. Không gửi email thật hay thử micro. Từ khóa giới hạn ở dữ liệu Helios, chưa có dịch bên ngoài, 1AI, dữ liệu ký số và một số trường duyệt nâng cao. Danh sách trong email xuống dòng, không nhân bản hàng như Word.

## 25/12/2026 · CT-13 · Hậu kiểm production 5d2a389

Web, API và worker cùng bản, đã sao lưu trước migration. VPS đạt 2.678 kiểm thử đơn vị và 163 kiểm thử đầu cuối. Local đạt 261 kiểm thử web và audit strict. PostgreSQL QA dùng hai nhóm điều kiện trùng, kết quả 10 thông báo trong ứng dụng và 10 email dựng thử vào bộ thu giả, không có người ngoài phạm vi. Chrome cùng hồ sơ HELIOSOFFICIAL kiểm tra quản trị, thêm mới, báo thiếu tiêu đề, mở sửa 4 thẻ, chọn menu nhân sự và hai danh sách. Ở 1920 px độ rộng từng cột của hai bảng khớp Trial. Quét 09:51:46 giờ Việt Nam có 0 hợp đồng trong 3 ngày, một hợp đồng đã hết hạn màu #b71c1c, đối chiếu đúng ngày của bản ghi cũ renewal_due. Bộ QA tách biệt đã dọn. Không gửi email thật. Hạn chế và đối chiếu Trial ghi ở phần CT-13 phía dưới.

## 25/12/2026 · AT-27 · Đếm số lần đi muộn bằng COUNTIFS

Chrome, 1Office Trial, [bảng QA 590](https://trial.1office.vn/apps/timekeep-attendance-template/view?ID=590), tháng 12. Đã ngừng hoạt động sau thử nghiệm. Tài khoản đầu chỉ có công tác nên chuyển sang một nhân sự QA có 7 ca thật ngày 01, 02, 03, 10, 15, 16, 17. Các ca có 0 phút muộn thực. Dùng cột QA_MIN mô phỏng 5 phút trừ ngày chia hết cho 3 và G_T_N = DATEVALUE(DATE). Gộp các kết quả thử vào một số để đọc lại từng ngày qua tab Phạt trên bảng QA.

Cả tên cột trần và tên có SHIFTS! đều cho 1, 2, 0, 3, 0, 4, 5 khi đếm phút dương đến ngày hiện tại. Không lọc ngày, mỗi ca đều đếm được 7 dòng LATE_MINUTE >= 0 và 5 dòng QA_MIN > 0. Điều kiện ngày tạo phần lũy kế. HOFF trước sửa chỉ trả 1 ở các ca muộn và Excel trỏ vào một ô.

Bộ tính và file dữ liệu tính công dùng chung vị trí tham chiếu vùng của COUNTIFS trong SHIFTS. Giữ cách đọc giá trị từng dòng trong điều kiện, không sửa công thức người dùng. Kiểm tra local bằng 7 ca trên, đọc lại biểu thức và giá trị lưu trong Excel. Chạy lại S_L_M và CAL_FINE_LATE với đầu vào tối thiểu chỉ đọc của 19 nhân sự trong kỳ đang mở, cả 16 lượt muộn đúng thứ tự. 96 bộ kiểm thử chấm công, 1.051 kiểm thử đạt. Không thay đổi UI, dữ liệu hoặc kỳ đã chốt.

## 25/12/2026 · CT-13 · Khởi tạo mẫu

Kiểm tra trước triển khai bằng additive_sql của dự án phát hiện INSERT bị từ chối trong migration chưa áp dụng. Chỉ giữ CREATE TABLE. Worker ghi dấu khởi tạo và hai quy tắc không người nhận trong một giao dịch. Thử với hai tiến trình khởi tạo đồng thời trên PostgreSQL tách biệt, kiểm tra chỉ tạo hai mẫu và một dấu kiểm toán. Xóa cả hai rồi chạy lại, không có mẫu nào bị tạo lại. 15 kiểm thử riêng CT-13 đạt.

## 25/12/2026 · CT-13 · Cảnh báo sắp hết hạn hợp đồng

Chrome HELIOSOFFICIAL trên 1Office Trial. Phân biệt Tự động → Cảnh báo và Nhân sự → Cảnh báo. Đối chiếu menu, bảng, thêm, sửa, nhóm điều kiện, thời gian nhận, màu, thông báo, email, từ khóa, nhân bản, xác nhận xóa và kết quả. 13155 với nhóm 1431 thấy menu và danh sách theo phạm vi, không được cấu hình, kết quả quy tắc 1 trống trong khi quản trị thấy 518 dòng của lần quét trước. Nhóm 1117 bị từ chối. Đã trả về 1117 và khóa lại. Không xác nhận được phí thực tế. Quy tắc 153 chỉ tô màu, không người nhận, điều kiện nhân sự và ngày kết thúc, hợp đồng 7338 không lương tháng 6–7/2098. Trial vẫn 0% khi tải lại, chưa quan sát được lần quét riêng. Đã xóa 153 và 7338, kiểm tra số quy tắc trở lại 47 và liên kết hợp đồng đã bị xóa.

Helios cùng hồ sơ Chrome với tài khoản mô phỏng tại loopback, PostgreSQL riêng và API Nest thật cho CT-13. Đo ở 1920 px, khớp độ rộng 7 cột cấu hình và 14 cột kết quả kể cả checkbox. Thử nhân bản, lưu, từ khóa, chọn người nhận, màu, trình soạn thư và mở danh sách sau quét. 20 hợp đồng ở hai phòng. 17 phép kiểm tra từ chối trả 403. Quản trị và hai phòng nhận 8/6/2 dòng khi còn tối đa 3 ngày, 12/9/3 với 4 ngày. Ghi đè bản cũ trả 409. Kiểm tra nhật ký thêm, sửa, xóa. Typecheck, build, audit strict, 258 kiểm thử web, 2677 kiểm thử API đạt. Lint còn 85 cảnh báo cũ, không lỗi. Jest cảnh báo tiến trình con kết thúc chậm. Không gửi email, thông báo ra ngoài.

Giới hạn đối chiếu. Helios dùng quản trị hệ thống cho cấu hình, không có bộ quyền riêng cho người thiết kế cảnh báo. Chỉ hỗ trợ các trường và từ khóa hợp đồng có nguồn, không mô phỏng ký số, 1AI, trình công thức tổng quát hoặc đồng bộ toàn bộ tùy chỉnh menu của Trial. Thẻ email dùng trình soạn chung. Giờ Việt Nam, quét đầu ngày và sau thay đổi quy tắc, kiểm tra cửa sổ gửi mỗi phút. Mỗi kênh gộp người nhận trùng trong cùng quy tắc và hợp đồng theo ngày, yêu cầu quyền xem hiện tại. Hai mẫu ban đầu không có người nhận. Luồng cũ 30/15/7 hoạt động độc lập.

## 25/12/2026 · AT-27 · Thời gian bên cạnh tiền phạt

Chrome, hồ sơ quản trị. Bảng QA 589 trên 1Office Trial đã hiện “Phạt tiền do đi muộn: 24,690 (0 giây)” sau khi CAL_FINE_LATE tham chiếu cột mới. Bảng thử đã ngừng hoạt động. Mẫu 42 nghỉ không lý do không có thời gian. Mẫu 545 ngày 07/10 ghi đi muộn 1 phút trong tiến trình và “Không bị phạt” ở tab Phạt. Chưa thấy mẫu Trial vừa có số tiền vừa có thời lượng khác 0. Dùng giờ, phút, giây theo thời lượng thực tế của HOFF.

Trên Chrome cùng hồ sơ, kiểm tra bảng HOFF local với dữ liệu mô phỏng. Phạt 32,000 đi muộn 16 phút và 5,000 về sớm 1 giờ 10 phút cùng ngày. Đã kiểm tra thêm 0 giây, 21 giây, 4 giờ, nghỉ không lý do, không phạt và kỳ đã chốt. Kỳ đã chốt dùng phút lưu trên bảng, không lấy dữ liệu ca hiện tại. Chỉ đổi giao diện. 84 kiểm thử web chấm công đạt.

## 25/12/2026 · AT-27 / AT-15 · Phạt trong chi tiết ngày công

Chrome, cùng hồ sơ quản trị. Trên 1Office Trial, bảng 553 tháng 12, mở ô ngày 10 → Phạt thấy “Không bị phạt”. Bảng Trial 42, ô ngày 01/12, tab Phạt (1) hiện “Phạt tiền do nghỉ không lý do: 500,000” dù cột phạt bị ẩn. Mức tiền khớp công thức ca. Trên HOFF production, ô ngày 24 đi muộn 16 phút vẫn báo chưa cấu hình do thông báo cố định.

Bảng công theo mẫu truyền riêng 4 loại tiền và công phạt cho từng ngày. Dùng công thức ngày nếu có, nếu không thì cộng các ca. Giữ nguyên cột ẩn, phân quyền, công thức và kết quả công. Với kỳ chốt, chỉ đọc từ dữ liệu đã lưu. Không mở rộng dữ liệu cho báo cáo cá nhân hoặc liên kết chia sẻ. Không ghi khoản khấu trừ lương.

Kiểm tra trên Chrome ở HOFF local với API mô phỏng và dữ liệu do bộ tính công tạo ra. Mở lần lượt các ngày 24, 23, 22 tháng 12 thấy 32.000 ₫, “Không bị phạt”, 480.000 ₫. Sau khi đồng bộ tab với Trial, đã thử lại trên Chrome với 5 tình huống gồm phạt nghỉ không lý do, cả tiền và công phạt, không bị phạt, đi muộn và lỗi công thức. Chỉ đếm khoản khác 0 có kết quả hợp lệ. Đã đối chiếu trực tiếp trường hợp không phạt và một khoản tiền với Trial. Kiểm thử API riêng cho kỳ mở, kỳ chốt, nhiều ca, lỗi và giá trị 0. Công thức COUNTIFS dùng tên cột không kèm phạm vi xét dòng hiện tại. Không tự đổi sang đếm lũy kế.

## 25/12/2026 · CT-12 · Tài khoản chỉ xem bản scan hợp đồng

Đã kiểm tra 1Office Trial 7337 bằng tài khoản BASIC 13155 trong nhóm 1431 chỉ xem phòng ban. Nút Tải lên có thuộc tính disabled. Menu chuột phải trên PDF có đúng Tải xuống và Xem, trình xem có lệnh In. Chọn một hoặc hai tệp chỉ có Tải xuống. Hai tệp trong ZIP và PDF tải qua ô chọn khớp từng byte với tệp giả. PDF từ menu chuột phải được Trial mã hóa lại, cùng nội dung, kích thước trang và hình ảnh đối chiếu. Helios giữ nguyên tệp gốc. Đã trả về nhóm 1117 và thử lại URL, Trial từ chối truy cập. Xác nhận tài khoản đã khóa. Đã xóa riêng 42891 và 42892, xác nhận vùng đính kèm trống rồi xóa 7337. Không còn kết quả theo mã và URL cũ báo đối tượng đã xóa hoặc không tồn tại.

Đối chiếu Helios bằng Chrome cùng hồ sơ quản trị và cửa sổ tách biệt cùng kích thước với người chỉ xem. Kiểm thử cục bộ dùng component thật với dữ liệu và quyền giả lập. Nút Tải lên chỉ xem ở x = 1157,671875, y = 69, rộng 70,328125 và cao 32 px tại 1280 × 720. Không gắn ô chọn file hay hàm ghi vào nút này. Menu hai lệnh 240 × 100 px, chọn nhiều ẩn văn thư. Người quản lý vẫn có menu tệp 240 × 368 px và menu thêm tài liệu 240 × 100 px. Không đổi kiểm tra quyền máy chủ, dịch vụ ký số hay tích hợp văn thư. Build web và API thành công. 255 bài web đạt, lint không lỗi và có 85 cảnh báo.

Hậu kiểm production 64e4f71 trên Chrome. Web, API và worker cùng phiên bản. 2.658 bài kiểm thử đơn vị và 163 bài kiểm thử đầu cuối trên máy chủ đạt. Đăng nhập tài khoản QA chỉ xem, kiểm tra nút Tải lên bị khóa, không có input upload trong thanh tác vụ hoặc vùng bản scan. Menu chuột phải 240 × 100 px chỉ có Tải xuống và Xem. Trình xem có lệnh in. Tải một PDF và ZIP hai tệp từ giao diện, so khớp từng byte với tệp gốc và hai thành phần ZIP Trial. API từ chối cả hai đường tải lên, thay, đổi tên, xóa với 403. Ngoài phạm vi và không có quyền không đọc được tệp. Đã sao lưu và dọn riêng dữ liệu hậu kiểm, xóa tài khoản ở cả Keycloak và ứng dụng, giữ 11 nhật ký kiểm toán trước dọn và một sự kiện đăng nhập.

## 25/12/2026 · CT-12 · Kiểm tra quyền trên production 1cd0d1a

Đã tạo phòng riêng, hai hồ sơ, một tài khoản thường, một hợp đồng chưa ký không có lương hiệu lực 06–07/2098, một PDF và một PNG giả. Không dùng tài liệu nhân sự thật.

- Chrome production, người chỉ xem trong phòng thấy hai tệp, mở được trình xem và không có lệnh thêm, đổi tên, cập nhật lại, xóa. Đã tải PDF và ZIP từ trình duyệt, giải nén và so khớp từng byte. Các lệnh văn thư chưa kết nối vẫn bị vô hiệu hóa.
- API production, quyền xem trả 200 cho xem và tải, 403 cho cả hai đường tải lên, thay, đổi tên, xóa. Không có quyền hoặc chỉ có phạm vi cá nhân trên hợp đồng của người khác trả 404 khi đọc và 403 hoặc 404 khi ghi. Đổi phạm vi có hiệu lực cả với phiên cũ và sau đăng nhập lại. Chrome không còn hiển thị hợp đồng khi tải lại. Khi gắn tài khoản với chính nhân sự của hợp đồng và bỏ quyền quản lý, API cho đọc và tải, chặn tất cả thao tác ghi.
- Quyền quản lý theo phòng không kèm quyền lương. Đã tải lên qua API, đổi tên PDF và thay bằng PNG qua Chrome, kiểm tra sau tải lại. Hai PNG trùng tên cùng có trong ZIP và đúng dữ liệu. Đã xóa bằng API, kiểm tra lại đường đọc và danh sách trống. Không thay đổi trạng thái ký.
- Đã lưu bản sao, kiểm tra các liên kết và dọn cả hai tệp hiện tại cùng bản PDF cũ, thu hồi quyền, khóa, kết thúc phiên và xóa tài khoản QA ở Keycloak và ứng dụng. Đã kiểm tra không còn hồ sơ, phòng, hợp đồng, tệp hoặc dữ liệu phép của bộ thử. Giữ đủ 22 bản ghi kiểm toán trước dọn và 1 sự kiện đăng nhập. Sau khi xóa tài khoản, trang từ chối truy cập có thể hiện tên mẫu ở thanh trên khi phiên không còn trả về người dùng. Không có dữ liệu hợp đồng trên trang này.
- Kiểm thử 210 bài API và 48 bài web liên quan đều đạt. Kiểm tra backlog không có lỗi. Không đổi mã ứng dụng.
- Chrome Trial quản trị xác nhận 7337 có hai bản scan thử, nhóm 1431 chỉ xem phòng ban, không tạo mới. Tài khoản 13155 nằm trong danh sách khóa, nhóm 1117. Đã hoàn thành bước kiểm tra Trial sau đó như ghi bên trên.

## 24/12/2026 · CT-12 · Hậu kiểm và chiều rộng khung đính kèm

Bản 22843f7 lên production đồng bộ web, API, worker. VPS đạt 2.658 kiểm thử API, 163 tích hợp và 219 web. Trở lại đúng các tab Chrome đã dùng với hợp đồng Trial 7337 để đăng nhập và kiểm tra danh sách, chi tiết, thêm, sửa trên production. Menu nguồn 240 × 100 px ở cả danh sách và chi tiết. Thư viện nội bộ tải thành công và trống. Vùng thả trên hai form rộng 550 px, cao 120 px, nhận nhiều tệp PDF, JPEG, PNG, WebP. Đính kèm trống cao 157 px. Chưa ghi hồ sơ hay tệp lên production.

Sau khi đo, điều chỉnh lề phải và thanh cuộn dọc trong bố cục hợp đồng mặc định để khớp Trial. Kiểm tra trên Chrome local với trang ngắn và trang có thanh cuộn ở 1920, 1440, 1280, 1181, 1180, 1024, 821, 820, 768 và 390 px. Chiều rộng tại 1920 px là 593,328125 px, tại 1280 px là 380 px và tại 1024 px là 932 px. Menu CT-11 vẫn ở (1400, 101) khi rộng 1920 px. Giữ chế độ thu gọn của Helios từ 820 px trở xuống, không chừa khoảng trống cho thanh điều hướng đã thu gọn như cột cố định trên Trial.

Hậu kiểm production 1cd0d1a. Web, API, worker cùng phiên bản. Database, Redis và worker đều hoạt động. Trên Chrome cùng phiên dùng mở Trial 7337, kiểm tra lại menu từ dòng và chi tiết (240 × 100 px), hai form (vùng chọn tệp 550 × 120 px). Tại 10 kích thước vừa nêu, chiều rộng khung production lần lượt là 593,328125 / 433,328125 / 380 / 347 / 1088 / 932 / 729 / 785 / 733 / 355 px. Khung trống cao 157 px. Menu CT-11 ở (1400, 101) rộng 468 px. Đã trả viewport về mặc định. Trên Trial nhóm 1431 hiển thị Xem phòng ban, Không tạo mới và có 0 người. Chưa thử bằng phiên người chỉ xem trên Trial và chưa ghi dữ liệu QA trên production.

## 24/12/2026 · CT-12 · Bản scan hợp đồng đã ký

Chrome, 1Office Trial. Đã tạo hợp đồng thử 7337 không lương, không ký, từ tháng 6 đến tháng 7/2098. Đã kiểm tra menu trên danh sách, chi tiết, thêm mới và sửa. Tải lên một PDF và một PNG giả, đổi tên rồi thay PDF, mở lại vẫn có hai tệp. Quan sát trạng thái trống, menu trực tiếp và nguồn khác, chọn nhiều, trình xem, lưới ảnh và lệnh văn thư. Sau khi thay, tệp mang tên mới và lên đầu. Trial chưa trả đường dẫn tải về qua Chrome. Chưa mở lại tài khoản Trial có phí, chưa xóa hợp đồng QA khi chưa có xác nhận.

Helios. Tải nhiều tệp qua Thêm tài liệu, hiển thị người tạo, thời gian, dung lượng, xem ảnh và PDF trong trang, in, đổi tên, thay tệp, chọn nhiều và tải ZIP hoặc xóa. Form sửa chỉ gỡ khi lưu thành công và giữ tệp cũ nếu tệp mới tải lỗi. Giới hạn CT-12 là PDF/JPEG/PNG/WebP tối đa 10 MB từng tệp. Gói ZIP tối đa 50 tệp, 40 MB. Bản scan không làm thay đổi trạng thái ký. Drive ngoài và văn thư chưa tích hợp, sử dụng thư viện tệp Đơn từ nội bộ khi có quyền. Người tạo hiển thị chữ cái đầu kèm tên khi rê chuột.

Đối chiếu qua Chrome với bộ dựng QA riêng dùng các component Helios và các endpoint tệp NestJS, PostgreSQL, MinIO cục bộ. Hồ sơ, phạm vi cấp quyền và phiên đăng nhập mô phỏng. Khung 2 tệp cao 231 px, menu tệp 240 × 368 px, menu nguồn 240 × 100 px, đổi tên 582 × 186 px, thẻ trên form 550 × 68,5 px. Đã kiểm tra ở 1920, 1440, 1280, 1024 và 768 px, thêm hai phía mốc 1180/1181 px và kiểm tra Helios ở 390 px. Thanh cuộn và sidebar của từng ứng dụng vẫn ảnh hưởng chiều rộng hữu dụng.

Đã thử tải hai tệp, đổi tên tiếng Việt, thay PDF, xem PDF và PNG, chọn nhiều, gỡ và hoàn tác trên form sửa, bỏ ảnh trên form tạo. Đã kiểm tra gói ZIP qua route web và so từng byte. Đã thử quyền quản lý, chỉ xem, chính nhân viên, ngoài phạm vi, không quyền, truy cập chéo hợp đồng, tệp giả định dạng, trùng tên, quá dung lượng và xóa qua API. Đã thử hủy, xác nhận xóa cả hai tệp và tải lại giao diện trống. Đã sao lưu và dọn DB và bucket cục bộ của đợt thử. Không thay đổi tài liệu nhân sự thật. Đạt 2.658 kiểm thử API, 255 kiểm thử web, kiểm tra kiểu, lint và audit tính năng.

## 24/12/2026 · CT-11 · Vị trí menu xuất biểu mẫu hợp đồng

Đối chiếu Chrome HELIOSOFFICIAL trên Trial và production trước khi sửa. Ở chiều rộng 1920 px, bản ff4c68a mở thanh chọn tại x = 309,71875 khi chọn một dòng và khoảng 221 khi chọn hai dòng. Thanh ký số đứng trước nút Biểu mẫu. Trang chi tiết có thanh cuộn dọc rộng 11 px mở ở x = 1389. Dưới 821 px, trang chi tiết xuống hàng, y = 146. Đã đưa Thanh lý đến trước Biểu mẫu, giữ giới hạn thanh lý từng hợp đồng và giữ nguyên phân quyền. Không đổi API hoặc dữ liệu.

Đo trên Trial và kiểm tra local bằng thành phần danh sách, thanh tác vụ chi tiết và 52 mẫu giả tại 1920×1080, 1600×900, 1440×900, 1366×768, 1280×720, 1024×768, 820×700, 768×1024, 680×720, 640×800, 600×800. Khớp tọa độ và kích thước nút, khung menu cho lựa chọn đơn, nhiều, chi tiết ngắn, chi tiết dài. Thanh chọn mở ở (171,71875 px, 100,5 px) khi đủ chỗ và dịch sang trái ở 600 px. Chi tiết mở ở (chiều rộng cửa sổ trừ 520 px, 101 px). Ở 390×844, Trial tràn chiều ngang, Helios thu gọn để vẫn thao tác được. Đã thử tìm không dấu và Escape.

Hậu kiểm production 8ce7c64 trên Chrome HELIOSOFFICIAL. Sau khi đăng nhập, 44/44 lượt đo tại 11 kích thước cho kết quả khớp tọa độ nút, góc mở menu, độ rộng 468 px và góc ô tìm kiếm. Đã chọn một và hai hợp đồng trên danh sách rồi bỏ chọn, đo chi tiết theo hai chiều thu nhỏ và phóng to. Ở 1920 px có thanh cuộn dọc 11 px, menu chi tiết mở tại (1400, 101). Ở 390×844, cả hai menu còn 371 px trong vùng nội dung 379 px, cách mép trái 4 px. Escape đóng được menu. Hợp đồng thực không có mẫu phù hợp, không so chiều cao danh sách mẫu giữa các tập dữ liệu. Không xuất hoặc ghi dữ liệu nhân sự. Web, API và worker xác nhận cùng phiên bản. Máy chủ kiểm thử đạt 2639 API, 163 tích hợp và 219 kiểm thử web.

## 24/12/2026 · HR-45 · Trả lại bố cục lương và phép trước e4a934e

Đã mở lại Lương & Phụ cấp và Phép năm trong hồ sơ 13161 trên 1Office Trial. Theo yêu cầu, lấy giao diện HOFF ở 10f6f06 làm chuẩn cho hai tab. Giữ dữ liệu theo quyền, bộ chọn năm và chi tiết tháng. Dùng biểu đồ đường, lưới 12 tháng, các thẻ có biểu tượng và lịch sử theo năm. Tháng chưa có phiếu không được coi là lương bằng 0. Đổi tên tab thành Thông tin phép, xếp bảng năm và tháng trong cột trái, lịch sử sử dụng trong cột phải. Giữ đường dẫn số dư phép cá nhân và quyền mở tab ở hồ sơ quản trị.

Đã thử HOFF cục bộ cùng hồ sơ Chrome, dùng dữ liệu giả lập có 11 tháng lương và kỳ phép qua năm. Kiểm tra trực quan, chọn năm, mở tháng có và chưa có phiếu, thu mở lịch sử, thu mở riêng bảng năm, kiểm tra 19 cột năm và 20 cột tháng cuộn ngang. TypeScript web, ESLint và 219 kiểm thử chính sách giao diện đều đạt. Không thay đổi API hay dữ liệu.

## 24/12/2026 · CT-11 · Xuất biểu mẫu hợp đồng

Hậu kiểm production ff4c68a trên Chrome HELIOSOFFICIAL với quyền quản trị. Đã tải và mở Word, PDF, hai ZIP, xem bản in đơn và bản in gộp hai trang theo thứ tự B rồi A. B không chứa số tiền của A. Chuyển mẫu sang nhóm ký số vẫn tải được Word có cùng nội dung, lệnh tạo hồ sơ ký số bị khóa. Khung menu khớp kích thước, vị trí ngang phụ thuộc các nút khác trên thanh công cụ. Trong lần đo, tọa độ ngang trên chi tiết là 1389 px so với 1400 px của Trial, trên thanh chọn là 221 px so với 172 px.

Kiểm tra qua API production với tài khoản QA đăng nhập qua Keycloak. Mỗi nhóm mẫu thường và ký số đạt 12 tệp đơn trên bốn cấu hình được xem và sáu lượt xuất gộp trên hai cấu hình. Hai trường hợp không quyền và ngoài phạm vi bị từ chối. Đã sao lưu và xác minh nội dung trước khi dọn bộ QA. Giữ đủ 117 bản ghi kiểm toán, kiểm tra tám nhóm dữ liệu còn 0, không còn tài khoản QA này trên Keycloak. Chrome xác nhận không còn hai hợp đồng thử hoặc mẫu thử. Web, API và worker cùng phiên bản, kiểm tra hệ thống đạt.

Chọn hai hợp đồng QA trên Trial nhận ZIP với hai Word, mỗi tên bắt đầu bằng ID hợp đồng trong ngoặc vuông. Helios cho tải ZIP Word hoặc PDF, xem trước bằng PDF gộp nội bộ, tối đa 50 hợp đồng mỗi lần. Kiểm tra quyền từng dòng, không trả tệp khi có dòng ngoài phạm vi. Cho xuất mẫu ký số trên hợp đồng, giữ nguyên quyền và chưa kết nối dịch vụ ký.

Chrome HELIOSOFFICIAL, 1Office Trial. Đã thử menu chuột phải trên dòng, thanh chọn một dòng và trang chi tiết. Menu ở dòng rộng 240 px, thanh tác vụ và chi tiết rộng 468 px, ô tìm kiếm 48 px, hàng chọn mẫu 40 px, lệnh xuất 38 px. Thử tìm không dấu, di chuột mở menu con, Xuất file, Xem online hoặc in và Xuất file pdf. Trial chỉ báo đang xử lý ở lệnh PDF trực tiếp. Đã đọc Word tải trực tiếp và hai PDF tải qua Word Online với mẫu QA-CT11-2412 (1057), hợp đồng 7336. Nhóm chỉ xem 1431 thử ở phiên riêng. Đã đưa tài khoản về nhóm 1117, xác minh trong danh sách khóa, dọn mẫu và hợp đồng, kiểm tra lại lương chính.

Lương 1,276,543 và phụ cấp tháng 120,000 cho tổng 1,396,543. Trial che ba trường bằng sáu dấu sao nhưng vẫn in tiền trong dòng chi tiết phụ cấp của người xem hạn chế. Helios che cả các trường lặp. Trial bỏ trống dòng salaryexport trong mẫu thử. Helios giữ số liệu có nguồn khi có quyền. Xem trước và in bằng PDF nội bộ. Giữ thao tác đính kèm trên chi tiết qua nút kẹp giấy. Chưa kết nối dịch vụ ký số.

## 24/12/2026 · CT-10 · Hậu kiểm 6c00010 và sửa mất lần bấm đầu tiên

Hai mẫu production ngừng dùng, một thường và một ký số. Mỗi mẫu được thử ở 11 kích thước bên dưới, gồm chi tiết, form thu gọn và mở rộng. 66 lần đo ở Chrome khớp khung chi tiết, cụm thao tác, kích thước form và khoảng cách chân form so với mốc tham chiếu. Chỉ so vùng chứa tài liệu vì Trial hiển thị trắng. Lọc Chỉnh sửa cho hai sự kiện, giới hạn đến 23/12 còn 0, đến 24/12 trở lại 2. Mô tả đậm từ phiên cũ mở lại được. Mẫu ký số chỉ kiểm tra giao diện quản trị, không gửi ký.

Phát hiện khi đang nhập mô tả, mất focus trước click thu nhỏ hộp thoại và di chuyển nút Lưu hoặc Hủy. Giữ chiều cao phần nhập cho đến Escape ở Biểu mẫu. Không thay đổi cách thu gọn của Phụ lục. Trên trang thử cục bộ, mỗi kích thước đều bấm Cập nhật một lần để kiểm tra nhận phản hồi từ hàm lưu giả, sau đó bấm Hủy bỏ một lần khi đang sửa. Đã thử Escape tại 390 px. Sau phát hành cần xác nhận một lần bấm trên API thật.

## 24/12/2026 · CT-10 · Kiểm tra sửa và chi tiết trên bản ghi đã lưu

Chrome HELIOSOFFICIAL. Production 1de6946 đã khớp vị trí bảng và độ rộng chín ô tiêu đề của hai thẻ trong 28 lần mở ở 14 kích thước. Tạo riêng một DOCX QA ngừng dùng, sửa tên và mô tả in đậm ở 390×844, tải lại trang, mở lại thấy định dạng được lưu, thử hủy thay đổi tiếp theo và xem lịch sử tạo, sửa. Không thay đổi mẫu trên Trial.

Đối chiếu menu chuột phải, sửa, mô tả thu gọn và mở rộng, chi tiết, lịch sử và lọc trên 1Office Trial. Khung chi tiết cũ bị giới hạn 1.100 px, lệch 3 px theo chiều dọc và làm khuất nút ở chiều rộng 390 px. Thay bằng vùng co giãn, thanh lệnh cao 50 px, lịch sử dạng dòng thời gian và lọc ngày Việt Nam, tác vụ. Tái sử dụng trình soạn mô tả của Phụ lục với danh sách từ khóa của mẫu. Chỉ trả bản HTML đã lọc cho người có quyền quản lý. Không đổi quyền, cách lưu hay cấu trúc dữ liệu.

Bản thử dùng 75 mẫu và nhật ký mô phỏng. Đo khung chi tiết, vị trí cụm lệnh và kích thước hộp sửa sau khi mở rộng tại 1920×1080, 1600×900, 1440×900, 1366×768, 1280×720, 1024×768, 820×720, 768×1024, 600×460, 390×844 và 640×360. Kiểm tra bôi đậm, phóng to, Escape, mở từ khóa, lọc theo tác vụ và mở lịch chọn ngày. Giữ PDF nội bộ trong vùng mà Trial hiển thị trống. Giữ lối quay lại, cài đặt trạng thái và giới hạn hộp lịch sử trong màn hình hẹp. Biểu tượng, định danh và danh sách tác vụ theo dữ liệu Helios. Nhận dạng giọng nói chỉ dùng được khi có gói tiếng Việt cục bộ.

## 24/12/2026 · CT-10 · Bố cục danh sách biểu mẫu theo kích thước

Chrome HELIOSOFFICIAL, vào 1Office Trial và Helios production 3540704. Xác nhận lần phát hành trước lưu mô tả đậm sau một lần bấm Cập nhật, tải lại không mất, mở chi tiết không còn menu che PDF. Đã dọn riêng mẫu QA sau sao lưu và còn 5 sự kiện kiểm toán.

Đợt kiểm tra kích thước dùng 1920×1080, 1800×900, 1728×972, 1680×900, 1660×860, 1600×900, 1536×864, 1440×900, 1366×768, 1280×720, 1024×768, 820×720, 768×1024, 390×844. Tại mỗi cỡ, đo sau tải lại và phân biệt với kéo liên tục từ cửa sổ rộng. Trên Trial có 31 mẫu thường và 21 mẫu ký số. Đã mở form sửa và hủy, không tải thêm mẫu. Trên production danh sách trống, kiểm tra tiêu đề và độ rộng các cột. Ở 1366 px trước sửa, Helios rộng 1567,84375 px thay vì 1274 px khi mở trực tiếp. Ở 768 px mất tìm kiếm, thanh bên chuyển xuống chân trang và dư 72 px chiều cao.

Bản thử cục bộ dùng cùng thành phần và 75 mẫu giả. Đo đủ 28 lượt mở hai thẻ, khớp chiều rộng cả chín ô tiêu đề với Trial tại các kích thước trên. Khi thu hẹp cửa sổ, giữ mức tối thiểu đã tính lúc mở. Vách chia 8 px kéo được bằng chuột, phím mũi tên, Enter đặt lại. Đã đo vị trí vách ở 1920, 1366, 1024, 768, 390 px. Thử chế độ xem, sắp xếp, cuộn ngang, tìm kiếm rỗng, menu, từ khóa, nút lưu và hủy trên khung thấp 640×360. Đóng menu khi resize không còn gọi Node.contains với Window. CSS chỉ áp dụng cho kho mẫu. Khi ngăn chi tiết hẹp, rút gọn nút thành biểu tượng có nhãn và giữ nút đóng.

Giới hạn đo là Chrome với phông và bộ mẫu tại thời điểm kiểm tra. Kích thước tối thiểu dựa trên nội dung hai thẻ của Trial. Tên dài tùy chỉnh có thể bị rút gọn. Số lượng và dữ liệu hai môi trường khác nhau. Không thay đổi phạm vi phân quyền, mẫu nội bộ, dịch vụ tạo PDF hoặc ký số.

## 24/12/2026 · CT-10 · Đối chiếu trực tiếp sau đăng nhập

Chrome HELIOSOFFICIAL trên production 10f6f06 và 1Office Trial. Kiểm tra hai thẻ, lọc, menu dấu cộng, menu dòng, các chế độ xem, sửa, thay tệp, lịch sử, xem PDF, từ khóa, thư viện, hủy xóa. Tạo QA-CT10-2412 ở trạng thái Ngừng dùng. Word tải về sau thay khớp từng byte với B. Excel có 8 cột và một dòng đúng tên, đối tượng. Audit có tạo, sửa và thay tệp. Đã đối chiếu từng byte và dọn 1055, 1056 trên Trial với xác nhận của người dùng.

- Khắc phục việc bấm lưu lần đầu chỉ co ô mô tả, menu còn che PDF khi vào chi tiết và mô tả lệch một dòng trong danh sách hàm. Dùng trình soạn ghi chú của Helios và chỉ hiển thị chữ ở danh sách. Bổ sung bốn nhóm từ khóa liên kết từ dữ liệu API hiện có.
- Thêm bảy trường sắp xếp, ngăn chọn cột 360 px, tìm, kéo đổi thứ tự, đổi bằng phím lên xuống, bật Mô tả, mặc định. Thứ tự áp dụng trước phân trang và gửi danh sách ID khi xuất. Cột người dùng sắp theo tên hiển thị của Helios. Kiểm tra cục bộ trên 75 bản ghi giả với thao tác lưu mô phỏng. So chiều rộng 1920 px, chín ô tiêu đề và hàng đầu khớp cả mặc định và chia đôi. Form 500 × 390, hai nút 74 × 36 và 85,375 × 36.
- Giữ thanh điều hướng, quyền và tùy chọn loại hợp đồng, trạng thái của Helios. Xác nhận xóa luôn ghi rõ tên mẫu. Chỉ hiển thị hai mẫu nội bộ và các lệnh định dạng được hỗ trợ. Chưa có dịch vụ soạn Word trực tuyến và ký số. Không tự lưu tệp khi người dùng hủy tạo. Thiếu dữ liệu để so toàn bộ trường riêng và số lượt cài đặt của thư viện 1Office.
- Kiểm tra kiểu, audit nghiêm ngặt, 2636 API, 163 e2e, 217 UI đạt, lint 85 cảnh báo có sẵn.

## 24/12/2026 · HR-45 · Công việc, lương, phép, bảo hiểm và hoạt động

Đối chiếu trên Chrome với 1Office Trial ở hồ sơ quản trị, gồm hồ sơ 13161, 3307 và hồ sơ QA có kỳ phép tháng 7 đến tháng 6. Đã xem thứ tự tab, thẻ, menu, trường kiêm nhiệm, bộ lọc quá trình, lương thỏa thuận, bộ chọn năm, hộp thoại tháng, kỳ phép, phúc lợi và lịch sử hoạt động. Ba hồ sơ Trial không có hồ sơ bảo hiểm. Chưa so sánh đủ dữ liệu lương có phát sinh hoặc kết quả lưu ở các quyền khác.

- HOFF đưa Phép năm vào hồ sơ quản trị và dùng kỳ thực của báo cáo phép. Hồ sơ cá nhân giữ đường dẫn đến số dư phép. Lịch sử hoạt động nằm trong menu, giữ các trường được phép đối chiếu và trở lại tab gốc sau khi đóng.
- Công việc hiện tình trạng hồ sơ, ngạch và bậc theo dữ liệu được xem, hợp đồng liên kết, tệp, bộ lọc và lịch sử lương thỏa thuận. Gộp mốc Excel vào dòng thời gian, giữ nguồn và dùng thẻ cộng trừ cho kiêm nhiệm, phụ cấp. Chọn hợp đồng cho phép sao chép mã. Đây là thao tác bổ sung của HOFF.
- Kiêm nhiệm lưu nhiều dòng trong một giao dịch có nhật ký. HOFF giữ yêu cầu quản trị hệ thống, quyền lương và xác thực hai bước. Lưu tên vị trí, chức vụ và phạm vi quản lý tại thời điểm phân công. Không tự cấp quyền tài khoản hay biến lịch sử Excel thành phân công tính lương.
- Lương dùng kỳ đã phát hành, nhóm theo tháng bắt đầu và loại tiền. Quản trị xem tổng thu nhập nếu kỳ có số liệu và tổng thực nhận theo phạm vi quyền cùng quy tắc từng bảng. Hồ sơ cá nhân dùng danh sách phiếu lương được phép xem, chỉ có số thực nhận. Thưởng và bồi hoàn theo ngày hiệu lực của khoản đã thanh toán hoặc đã bồi hoàn. Không cộng riêng khoản chờ tính qua lương.
- Bảo hiểm dùng số sổ theo quyền, mức đóng từ lịch sử đã nhập và biến động đúng ID nhân sự. Chưa có dữ liệu đối chiếu cho tỷ lệ đóng và phép tính chi tiết BHXH. Không ước tính các khoản thiếu.

Trong cùng hồ sơ Chrome đã mở HOFF cục bộ với API giả lập. Thử lọc nguồn, bỏ lọc, thu mở thẻ, chọn tất cả hợp đồng, mở và thêm dòng kiêm nhiệm, chuyển qua Lương chính, đổi năm riêng, xem tổng thu nhập và thực nhận tháng, đọc phép năm và tháng, ẩn cột BHXH, mở khai báo và gán phúc lợi, mở chi tiết thay đổi và đóng về tab cũ. Không gửi biểu mẫu vào hệ thống thật. Đã sửa trùng khóa React ở thanh thao tác và bỏ hẹn giờ khi mở Lương chính. Chrome có tiện ích đặt thuộc tính cz-shortcut-listen trên body, còn cảnh báo hydration cho thuộc tính này.

PostgreSQL 18 tách biệt đã chạy migration. Gọi controller với Prisma thật kiểm tra từ chối quyền, lưu hai phân công và nhật ký, hủy giao dịch khi trùng, ẩn kỳ nháp, đã xóa, ngoài quyền hoặc ngoài quy tắc bảng lương. Kiểm tra TypeScript web và API, ESLint các file đã đổi, 2.636 kiểm thử API và 215 kiểm thử chính sách UI và build Next.js với Webpack đều qua. GitNexus đánh giá rủi ro tổng thể cao do trang /user dùng chung. Đã kiểm tra các thay đổi của trang này chỉ liên quan đến hồ sơ và tham số quay lại tab.

## 24/12/2026 · CT-10 và CT-11 · Biểu mẫu hợp đồng

Chrome HELIOSOFFICIAL trên 1Office Trial, Cài đặt → Biểu mẫu → Lọc nhanh → Hợp đồng lao động và Phụ lục. So sánh hai thẻ, thứ tự tám cột, menu dấu cộng, menu chuột phải, thêm tệp, sửa, thay tệp giữ nguyên tên, tải lại, từ khóa, chi tiết và lịch sử. Mẫu thử 1054 với Word A và B. Đã kiểm tra menu mẫu hợp đồng với quản trị và QA 13155 nhóm 1431. Nhóm chỉ xem bị chặn quản lý mẫu, không xem được hợp đồng ngoài phạm vi, được xuất mẫu công khai trên hợp đồng trong phòng. Giới hạn cho giám sát phòng đã ẩn mẫu. Đã khôi phục nhóm 1117 và khóa tài khoản.

Helios trước sửa dùng bảng 5 cột trong cài đặt nhân sự và yêu cầu quản lý khi xuất. Bổ sung kho mẫu, cấu hình phạm vi động, lịch sử, xuất danh sách, xem trước, tải Word và PDF theo quyền đọc, kiểm tra lại quyền trên máy chủ, mặt nạ lương và lệnh lưu riêng cho quản lý. So sánh 2 tài liệu Word tải từ Trial 7308 và 7318 với kết quả máy trộn Helios cùng dữ liệu thử, khớp 16/16 giá trị trong bảng gồm viết hoa, ngày hiện tại và ngày kết thúc trống. Kiểm thử API 2633, e2e 163, web 215 đạt. Build API và web thành công. Lint còn 85 cảnh báo có sẵn.

Phạm vi CT-10 là Word .docx. Thư viện gồm hai mẫu khởi tạo nội bộ. Chưa sao chép thư viện dịch vụ, trường riêng ngoài dữ liệu Helios, hàm dịch, trình soạn thảo online hay dịch vụ ký số. Mô tả lưu văn bản thường. Dùng thanh điều hướng Helios. Quyền đặt nhóm áp dụng chỉ dành cho quản trị hệ thống. Đã xóa đúng mẫu Trial 1054 và kiểm tra lại còn 31 mẫu thường.

Hậu kiểm production 07a66f5. Đã thấy bản sao lưu tự động, migration hoàn tất, web, API, worker đồng phiên bản. Dùng dịch vụ thực trong transaction QA, tệp A và B trên kho thật, tải lại từng byte, lịch sử hai dòng, Excel, xem trước PDF, thay và dọn tệp. Kiểm tra riêng 6 vai trò bằng dữ liệu tạm không đăng nhập được, trong đó 2 bị chặn, 2 bị che tiền, 2 được đọc lương. Mười hai kết quả Word, PDF và xem trước qua kiểm tra. Các giao dịch đã hoàn tác, không còn biểu mẫu hoặc hồ sơ QA của đợt này.

Đối chiếu thêm trên Chrome HELIOSOFFICIAL với trang thử cục bộ sử dụng thành phần thật và 75 mẫu giả, không nối dịch vụ khi đo UI. Ở 1920 × 791, bảng mặc định bắt đầu tại (86, 173), rộng 1828, hàng tiêu đề 44,5 và hàng dữ liệu 54 px. Tọa độ và độ rộng của cả 9 cột kể cả ô chọn khớp Trial ở hai kiểu mặc định và chia đôi. Cửa sổ thêm mẫu 500 × 390, nút Cập nhật tại (1116,625, 546,5). Thử trang 2, chuyển thẻ, tải tệp đến bước nhập thông tin, chọn nhóm rồi hủy, xem từ khóa, mở ngăn trượt, lọc menu và kiểm tra nút xuất. Đã trả Trial về Mặc định. Kiểm tra trực tiếp trên Chrome production sau phát hành còn chờ đăng nhập. Không suy rộng số đo sang mọi kích thước cửa sổ.

## 24/12/2026 · AT-12 và AT-57 · Tính công hằng ngày và tiến trình

Trên Chrome, bảng 1Office Trial 1, 551, 552 và 558 hiển thị 100% khi các ngày sau 24/12 còn trống. Bảng 558 ghi lần tính lại hằng ngày lúc 01:15:06 ngày 24/12. Nút Thêm người ghi cập nhật người tiếp nhận trong tháng. Không tạo hồ sơ trên Trial. Chưa xác minh được công thức nội bộ, lịch cố định hay độ trễ khi nhập Excel.

HOFF chọn mốc 01:15 theo múi giờ công ty. Worker tính hôm nay và hôm qua, rà các ngày thiếu mỗi 5 phút từ mốc đó trong tháng và phần tháng trước của chu kỳ đang áp dụng cho từng người. Dùng dữ liệu nhân sự đã lưu, kể cả nhập Excel, không đổi thành viên danh sách cố định. Tôn trọng tháng chốt và các ngày chốt theo mẫu của từng nhân sự. Tiến trình dùng số ngày đã có kết quả trong thời gian làm việc đến hôm nay, tính trên toàn phạm vi lọc. Chỉ tác vụ đang chờ hoặc đang chạy trùng người và ngày mới giữ tiến trình dưới 100%. Thêm người nhận cả hồ sơ đã có một phần kết quả.

Thử với PostgreSQL 18 riêng, ngày 24/12, 19 người. Loại 5 ô sau ngày kết thúc, từ 162/373 ô hợp lệ lên 373/373 sau khi bổ sung 211 ô. Hai worker cùng chạy, khởi động lại, thêm hồ sơ giữa ngày, ca có ngày liền kề, người chưa vào làm, kỳ qua tháng, khóa tháng và khóa từng người theo mẫu đều đã kiểm tra. Cùng Chrome, web HOFF cục bộ dùng phiên giả lập và dữ liệu từ các service thật trên DB thử. Bảng theo mẫu và tháng hiện 100%. Đã mở Lịch sử tính lại công và tab Tiến trình tính công của từng ngày để kiểm tra hai nguồn cập nhật. Không tính lại production.

## 24/12/2026 · CT-07 · PDF phụ lục theo quyền

- Chrome HELIOSOFFICIAL trên Trial, hợp đồng 7334 và phụ lục QA 7335. Lệnh Xuất file pdf chỉ báo đang xử lý. Qua Xem online hoặc in → Word Online → Download as PDF, đã mở được hai bản của cùng biểu mẫu test phụ lục. Bản quản trị có lương 1,276,543. Bản chỉ xem nhóm 1431 che bằng sáu dấu sao, đính chính số dấu sao ghi trước đây. Đã trả QA 13155 về nhóm 1117 và khóa lại. Trial báo xóa thành công riêng phụ lục 7335 và hợp đồng 7334. Đã mở lại Lương chính của hồ sơ 13153 và xác nhận không còn kỳ 01/06/2098.
- Cả hai bản Trial có trang A4 thứ hai trắng và bỏ trống khoản phụ cấp 120.000 đồng/ngày trên giao diện. Bản mặc định Helios dùng một trang cho ca thử ngắn, hai cột đầu trang, bảng thông tin, bảng tiền bốn cột và hai vị trí ký. Chỉ dùng dữ liệu của hồ sơ, giữ phụ cấp theo đơn vị khi có quyền, không cộng khoản theo ngày với lương tháng. Không đưa điều khoản hoặc thông tin công ty của Trial vào mẫu chung.
- Word, PDF và xem trước dùng chung nội dung. Đã kiểm tra che tiền với quyền xem hoặc quản lý hợp đồng thiếu quyền xem lương, mẫu tải lên, ký tự đặc biệt và ghi chú nhiều trang. Giữ phân quyền hiện tại, không đổi giao diện hay Excel.

## 24/12/2026 · HR-44 · Dấu cộng và trừ cho Thông tin bổ sung

Thay mũi tên trái bằng dấu cộng khi đóng và dấu trừ khi mở ở bên phải. Giữ mặc định đóng, bấm được toàn bộ hàng tiêu đề. Trên Chrome, hồ sơ Trial đã xem có Ngân hàng nhưng không có card Thông tin bổ sung riêng. Theo yêu cầu, dùng tiêu đề và biểu tượng của card Ngân hàng trên HOFF. Cùng Chrome, hồ sơ thử cục bộ có hai tiêu đề cao 56 px, chữ và biểu tượng 16 px, cùng lề trái và phải. Đã thử bấm tiêu đề, bấm cả hai dấu và nhấn Enter. Nội dung hiện và ẩn đúng, Ngân hàng giữ nguyên. Không thay đổi dữ liệu, quyền hoặc nút thu gọn dùng chung.

## 24/12/2026 · HR-02 · Tài khoản HOffice trong hồ sơ

Thông tin chung và Công việc & Hợp đồng hiển thị tên đăng nhập tài khoản liên kết. Nếu thiếu username, hiện email tài khoản đầy đủ. Nếu thiếu cả hai, hiện --. Áp dụng cho hồ sơ quản lý và cá nhân. Khi cấp tài khoản cùng hồ sơ, lưu username trả về từ dịch vụ xác thực. Không sửa tài khoản đã tạo, không đổi thông tin đăng nhập, không cần migration.

Đã mở Trial trên Chrome, xem vị trí trường và giá trị -- tại Thông tin chung của hồ sơ không có tài khoản hiển thị. Chưa xác nhận được hồ sơ có username trên Trial. Cùng Chrome, HOFF cục bộ với dữ liệu mô phỏng đã kiểm tra hai tab với username khác họ tên và email. Kiểm tra thêm hồ sơ chỉ có email và hồ sơ chưa có tài khoản ở Thông tin chung. 2.613 ca API, 215 ca UI policy và kiểm tra kiểu API, web đạt. Không thao tác trên tài khoản thật.

## 24/12/2026 · HR-17 và HR-39 · Nghỉ việc trong Trạng thái

Trên Chrome, hồ sơ đang làm việc của 1Office Trial có Trạng thái → Nghỉ việc, Từ ngày, Đến ngày bị vô hiệu hóa, Lý do nghỉ và Trạng thái bàn giao. Không có khối Cho nghỉ việc riêng. Đã hủy biểu mẫu, không lưu dữ liệu Trial.

HOFF dùng một lối vào và giữ quyền quản lý theo phòng ban. Lịch mới liên kết với sự kiện trạng thái trong cùng giao dịch, dùng chung quy trình hợp đồng, lương, khóa tài khoản, đơn chờ duyệt và lịch sử của HR-17. Từ ngày là ngày nghỉ đầu tiên. Với lịch chưa hoàn tất, mở lại Trạng thái để xem đơn, hủy hoặc khóa sớm theo quyền. HOFF giữ lý do bắt buộc, cho nhập tay khi danh mục trống, có ghi chú bàn giao, cảnh báo ngày chốt và khóa tài khoản tự động. Các nghiệp vụ này không được xác minh bằng việc lưu trên Trial. Không chuyển đổi ngược sự kiện cũ thành quyết định nghỉ việc. Không cần migration.

Đã thử trên cùng Chrome với Next.js cục bộ, hồ sơ giả và dịch vụ nhân sự thật trên PostgreSQL tách riêng qua máy chủ QA mô phỏng đăng nhập và các API phụ. Đã lưu, mở lại, hủy hai lịch, kiểm tra xác nhận khóa sớm rồi đóng, mở nghỉ ốm và hủy nháp. Kiểm tra dữ liệu khôi phục hợp đồng, lương, lịch sử, lý do và trạng thái. Thử riêng ở tầng dịch vụ với phạm vi phòng ban giả lập, cả hai cách hủy, nghỉ có hiệu lực ngay, quay lại làm việc, thứ tự hai tác vụ nền. Không gọi Keycloak thật. 2.609 ca API (281 bộ) và 213 ca UI policy đạt. TypeScript API, web và audit tính năng chế độ strict đạt.

## 24/12/2026 · CT-07 · Phân quyền thanh lý và xuất phụ lục

- Chrome HELIOSOFFICIAL, Trial 7332 và 7333. Thử quản trị và BASIC nhóm 1431. Chỉ xem được xuất mẫu, không được thanh lý, sửa hoặc tải lên. Lương 1,276,543 và phụ cấp 120,000 / Ngày đổi thành `*****` và `****` trên màn hình. Sau “Từ ngày” có cột không tiêu đề. Đã trả nhóm 1117, khóa lại tài khoản, xóa hai bản ghi thử và xác minh lịch sử lương chính trống.
- Production trước sửa, tài khoản QA độc lập với người đứng tên trong phòng riêng. Kiểm tra Chrome với quyền chỉ xem và quản lý không xem lương. Chọn Thôi việc, hủy, mở lại, lưu Ký hợp đồng mới ngày 15/07/2098. Tải lại vẫn giữ hạn gốc 31/07, hợp đồng cha không bị thanh lý.
- API production thử sáu phạm vi. Không quyền và ngoài phạm vi bị chặn. Bốn tổ hợp xem hoặc quản lý hợp đồng, có hoặc không xem lương, xuất 12 tệp Word, PDF và bản xem trước. Đọc nội dung từng tệp, chỉ người được xem lương có cả hai số tiền. Mẫu Word thử của Trial tham chiếu khoản khác hai khoản nhập nên chỉ đối chiếu được mã và cách che tiền. Trial báo đang chuyển PDF, chưa lấy được tệp để so bố cục.
- CT-07 điều chỉnh bảng phụ lục, số và ký hiệu che theo loại khoản. API không lấy số tiền khi trả dòng bị che. Đơn vị chỉ lấy từ cấu hình của các phụ cấp đã được phép đọc. Khoản thử production chưa cấu hình đơn vị.
- Hậu kiểm bản 33d51ea có 3362ce1 trên web, API và worker. Chrome HELIOSOFFICIAL và API đều đã thử sáu cấu hình trên cùng dữ liệu. Không quyền và ngoài phạm vi bị từ chối khi nhập URL. Bốn cấu hình còn lại cho kết quả đúng với quyền quản lý và quyền xem lương độc lập. Mở lại hộp thanh lý có ngày 15/07/2098 và lý do Ký hợp đồng mới. Kiểm tra nội dung 12 tệp của Chrome cùng 12 phản hồi xuất qua API. Bốn PDF tải qua Chrome khớp từng điểm ảnh với bản xem trước khi kết xuất ở cùng độ rộng 430 px. Không có số tiền thử trong tệp của các quyền ẩn lương.
- Đã sao lưu riêng trên VPS, dọn hợp đồng, phụ lục, kỳ lương, hai dòng công tác do phụ lục tạo, người thao tác và tài khoản QA, giữ 102 bản ghi kiểm toán và 3 bản ghi đăng nhập. Hồ sơ QA-CT07-E2412 phát sinh dòng Nghỉ việc nhập tay của tài khoản khác lúc 09:34. Sau khi được xác nhận riêng, đã sao lưu lại trên VPS, kiểm tra SHA-256 và xóa dòng này cùng hồ sơ và phòng QA-CT07-D2412 trong một giao dịch. Kiểm tra lại sau giao dịch thấy cả ba bản ghi đã xóa, 103 nhật ký kiểm toán và 3 nhật ký đăng nhập trước đó giữ nguyên nội dung. Đã ghi thêm sự kiện qa.ct07.cleanup.final.

## 24/12/2026 · HR-44 · Biểu tượng Thông tin bổ sung

Thay tam giác mặc định bằng CaretRight của HOFF ở bên trái. Chrome trên hồ sơ QA cục bộ hiển thị một biểu tượng, bấm chuột mở thì mũi tên hướng xuống, nhấn Enter thu lại thì hướng sang phải. Tiêu đề cao 53 px ở cả hai trạng thái. Đây là mục riêng của HOFF, giữ nguyên cơ chế đóng mở và dữ liệu.

## 23/12/2026 · CT-07 · Thanh lý, biểu mẫu và mô tả phụ lục

- Đã đối chiếu Chrome trên Trial với hợp đồng QA 7330 và phụ lục 7331. Lưu mô tả đậm, nghiêng, kiểm tra điều kiện Thôi việc, đổi sang Ký hợp đồng mới và thanh lý riêng ngày 15/07/2098. Hạn gốc 31/07/2098 còn nguyên, hợp đồng cha không đổi. Đã xóa 7331 rồi 7330. QA 13155 được trả từ nhóm 1431 về 1117 và khóa lại.
- Với người chỉ xem, Trial khóa Thanh lý, Tải lên và Sửa. Cả hai vai trò đều tải được mẫu Word. Bản hạn chế che tiền bằng năm dấu sao. Trial báo đang chuyển PDF nhưng chưa lấy được tệp PDF để so bố cục. Helios xem và in PDF nội bộ, không gửi tệp qua Office trực tuyến.
- Helios QA dùng PostgreSQL, Keycloak, MinIO và Redis riêng. Đã thử thêm, sửa, xóa, quyền theo phòng, chặn thanh lý khi chỉ xem, ngày ngoài kỳ, thanh lý lại, giữ lịch sử tiền lương, tệp, nhật ký và bình luận. Ngày thanh lý là ngày cuối áp dụng điều khoản. Không tự ghi lại các kỳ lương độc lập, không thay đổi trạng thái nhân sự.
- Trên Chrome HELIOSOFFICIAL đã lưu, tải lại mô tả đậm, nghiêng, gạch chân. Khung mô tả 550 × 48 và 550 × 295 px. Hộp thanh lý 582 × 264 hoặc 582 × 322 px. Menu 480 và 240 px. Lưu lại ngày 15/07, kiểm tra hạn gốc, lịch sử và hợp đồng cha. Đã kiểm tra thanh công cụ người chỉ xem trong phiên Chrome tách biệt.
- Đọc lại DOCX, PDF và PDF xem trước từ Chrome. Bản hạn chế che ba trường. Bản quản trị có lương 1.276.543 và phụ cấp 120.000. Tệp từ menu chuột phải PL03 không có tiền của PL02. Mẫu mặc định dùng khi chưa có mẫu phù hợp. Mô tả trên Word dùng văn bản thuần. Nhập giọng nói cần gói tiếng Việt ngoại tuyến, chưa thử thu âm. Ký số vẫn chưa kết nối.

## 23/12/2026 · HR-44 · Sơ yếu lý lịch

- Dùng cùng hồ sơ Chrome quản trị để xem Trial (tab cv, hồ sơ 13153) và HOFF cục bộ (tab resume). Kiểm tra điểm vào, thứ tự trường, menu, hộp thoại và các trạng thái. Không lưu thay đổi lên Trial hay production.
- Thông tin chính có 19 trường. Tính kinh nghiệm theo tháng tròn như chấm công, dịch mã nghĩa vụ quân sự và trình độ, lấy email cá nhân dự phòng. Giữ trường HR-43 và số sổ BHXH trong Thông tin bổ sung. Giấy tờ có sáu trường ở hai cột. Ảnh CCCD và hộ chiếu lấy từ hồ sơ giấy tờ sau kiểm tra quyền, có đường dẫn dự phòng cho tài liệu cũ. Ngân hàng có bốn cột, gia đình chín cột. Tách giấy phép, thị thực, chứng chỉ, học tập, kinh nghiệm và công tác đảng. Ẩn bảng trống.
- Đã lưu trên PostgreSQL QA tách biệt qua web Next và bộ chuyển tiếp HTTP cục bộ gọi service HOFF. Thêm người thân và học vấn, mở lại từ tiêu đề, đổi thời gian học theo tháng/năm, tạo và sửa phiên bản chứng chỉ có danh mục thật. Đổi riêng chứng chỉ vẫn giữ nguyên giấy tờ, gia đình và học tập. Thử mở và hủy ngân hàng, kinh nghiệm, giấy phép, thị thực, thêm tài liệu. Thử thu gọn và kiểm tra 3 ảnh tải qua /api/files và chính sách EmployeeRecordFilePolicies. Kho lưu trữ trong bài thử trả về biểu tượng mẫu cục bộ.
- Cập nhật công việc thêm dòng thủ công theo HR-18, API nhận details tùy chọn, ghi trong after.manualWork và ghi nhật ký cùng giao dịch. Đã mở lại tám trường, xác minh dòng cũ chỉ đọc và mốc xuất hiện bên Công việc & Hợp đồng. Không thay đổi trạng thái hiện hành, cơ cấu hay lương. Các mốc cũ thiếu cấu trúc chỉ hiện tóm tắt. Lưu nhiều dòng bằng các yêu cầu liên tiếp, có cảnh báo nếu mới lưu được một phần.
- Phạm vi còn khác Trial gồm chỉnh sửa hồi tố mốc cũ, lấy tệp từ đám mây và trường tùy biến chứng chỉ, các lệnh thuộc phân hệ khác trong menu. Giữ Ký số vô hiệu như trên hồ sơ Trial do chưa có nhà cung cấp. Chưa kiểm tra việc ký thực, kho tệp production hoặc toàn bộ vai trò trên Chrome. Chưa kiểm chứng việc lưu trên Trial.
- Typecheck web và API, ESLint các tệp TypeScript thay đổi, 84 kiểm thử API liên quan và 213 kiểm thử UI policy đạt. Không thay đổi schema. Phát hành API trước hoặc cùng web.

## 23/12/2026 · CT-07 · Phụ lục hợp đồng

- Chrome HELIOSOFFICIAL, Trial và Helios. Đối chiếu điểm vào ở hợp đồng cha, hộp thêm 610 px, sửa 582 px, thời hạn, giờ làm, chức danh, cấp bậc, người ký, nhóm lương, mô tả, liên kết, bảng chín cột, menu chuột phải, trang nhân bản và chi tiết.
- Trial QA 7327 hiệu lực 06–07/2098. Sửa 7328 từ 40 xuống 36 giờ. Trên 7329 quản trị thấy 1.276.543, tài khoản hạn chế nhóm 1431 ở phiên tách biệt thấy ***** và không có nút thêm. Đã trả 13155 về nhóm 1117 và khóa, dọn các bản ghi thử. Chưa xác nhận hóa đơn phí tài khoản.
- Helios QA dùng hai phiên Chrome. Tạo, sửa, mở lại, nhân bản không kèm kỳ lương, hủy xóa và xem lịch sử. Hai kỳ 01 và 10/07/2098 có lương và phụ cấp lần lượt 1.276.543 / 120.000 và 1.276.544 / 120.001. Bốn ô đều được che với người chỉ xem. API không trả số tiền cho vai trò này. Thử thêm, sửa, xóa ở service trên PostgreSQL, kiểm tra lịch sử công tác, ngăn thay đổi kỳ lương, đọc thảo luận và quyền tệp theo phạm vi. Chưa kiểm tra upload qua kho tệp thật.
- Tách lịch sử, thảo luận, đính kèm và lương từng phụ lục. Chặn xóa khi có thảo luận hoặc tệp. Không cho người chỉ xem sửa. Giữ ràng buộc CT-07 khi đã ghi lương và để ký số chưa kết nối. Chưa có thanh lý, xuất biểu mẫu riêng cho phụ lục, mô tả chưa có định dạng phong phú. Cấu hình cột tại chỗ theo phiên.
- Kiểm tra API 2.595 unit, 163 e2e, 208 UI policy, typecheck, lint 0 lỗi, audit:features strict 0 lỗi, build Nest và Next webpack. Không ghi vào hợp đồng thật.

## 23/12/2026 · HR-43 · Nhập bổ sung hồ sơ nhân sự

Đối chiếu Chrome HELIOSOFFICIAL ở Trial và HOFF cục bộ. Bổ sung 12 trường, ghép tối đa 15 cột để cập nhật hồ sơ khớp mã và họ tên. Kiểm tra ghép cột, khóa ghi đè, xem lịch sử từ PostgreSQL qua phiên QA, kiểm thử ghi bằng handler. Đã qua 590 bài Jest và kiểm thử tích hợp HR-41, HR-42, HR-43. Tùy chọn bổ sung là phần mở rộng. Trial chưa có dữ liệu bảo hiểm trên hồ sơ đã xem. [Đối chiếu và giới hạn kiểm thử](test-reports/2026-12-23-hr43-profile-history.md).

## 23/12/2026 · CT-15 · Kiểm tra nhập lương trên production và quyền Trial

Chrome HELIOSOFFICIAL dùng cùng hồ sơ quản trị để xem Trial và Helios. Trên production 4ab0898 tạo hợp đồng chưa ký QA-CT15-S2312 hiệu lực từ 01/06/2098 tới 31/05/2099 cho QA-E2E-0512. Trước thử không có hợp đồng hoặc lương. Ghép Mã HĐ, Từ ngày, Lương cơ bản, Phụ cấp điện thoại, Ghi chú với A–E. Thử 0/3 và 2/3, kiểm tra hai Excel lỗi. Kỳ 05/06 sau gộp là 1.890.000, giữ 195.000 và QA-15 A, kỳ 06/07 còn 1.620.000 và 215.000. Nhập 0 ở phụ cấp, mở lại thấy 0. Hủy thay toàn bộ giữ nguyên hai kỳ. Đồng ý chỉ còn 10/08, 1.920.000 và 301.000. Kiểm tra bằng chi tiết và dữ liệu đã lưu. Cột Ghi đè bằng 0 như các lần thử Trial 4024–4027. Mở lại form đã nhớ Giữ toàn bộ. Bảy nhật ký thử gồm một lần tạo hợp đồng và sáu lần nhập lương. Đối chiếu bản sao giới hạn và ràng buộc trước khi dọn trong giao dịch. Xác nhận 0 hợp đồng và 0 kỳ, giữ nhật ký và kiểm toán.

Phiên tách biệt Trial 13155, nhóm 1431 chỉ xem, danh sách có 5 hợp đồng và Export, ẩn Import. Tới thẳng form lương vẫn thấy trường, lịch sử riêng ban đầu trống. Tệp không có mã hợp đồng hợp lệ tạo kết quả 4028 ghi 0/3. Không suy ra được quyền ghi lương hợp lệ từ thử nghiệm này. Đã đăng xuất, trả về 1117 và xác nhận đã khóa, dự tính tháng vẫn 0. Helios tiếp tục cần cả quyền quản lý hợp đồng và lương, không mở thêm quyền khi nhập bằng URL.

Tệp Excel lỗi trước sửa dùng chuỗi rỗng. Calc và ExcelJS hiển thị trống, trình đọc khác trả về chỉ mục 16. Sửa riêng Excel lỗi lương để lưu ô trống đúng như Trial, giữ chuỗi số 0 và lỗi dạng văn bản. Kiểm thử hồi quy thất bại trước sửa và đạt sau sửa. Bộ kiểm thử local đạt 2.956.

## 23/12/2026 · HR-42, CORE-18 · Import 100 MB và ảnh hồ sơ

Cùng hồ sơ Chrome, đối chiếu trường ảnh trên Trial và thử nguyên file Excel 100 MiB trên HOFF cục bộ. Hiển thị 5 ảnh, gắn 3 ảnh riêng, xác nhận bỏ qua 2 ảnh ở I3, ghi 2/2 hồ sơ. Kiểm tra MinIO và PostgreSQL riêng, không tải file thật. Qua 2.580 kiểm thử đơn vị, 163 kiểm thử đầu cuối, 208 kiểm thử logic UI và 7 kiểm thử Excel máy chấm công và báo cáo phép. Lint không có lỗi, còn 84 cảnh báo.

Xem [kết quả kiểm tra](test-reports/2026-12-23-hr42-import-images.md).

## 23/12/2026 · CT-15 · Nhập lương và phụ cấp

Trong cùng hồ sơ Chrome, mở danh sách hợp đồng → Import → Import lương, phụ cấp hợp đồng. Trial cho ghép cột từ .xlsx, không có liên kết tải mẫu riêng. Thử thiếu tệp, tìm và chọn lại trường, nhớ lựa chọn, đọc lịch sử và chi tiết. Dùng 5 cột Mã HĐ, Từ ngày, Lương cơ bản gross, Điện thoại, Ghi chú. Giữ tên chế độ trên Helios đã sửa chính tả, bước xác nhận thay toàn bộ, chặn nguồn lương khác và kiểm tra phạm vi quyền.

Trên Trial, tạo hợp đồng QA 7326 cho QA_AT26_IMPORT_1212_B, dùng mã được hệ thống cấp. Nhật ký 4024 có 0/3, 4025 có 2/3. Excel lỗi tải ở cả hai bên có Sheet1, 5 cột dữ liệu và Lỗi, Calibri 12, ngày dd/mm/yyyy, giữ giá trị 0. Helios ghi thông báo thuần văn bản thay cho thẻ div, mã trống chỉ báo bắt buộc. Chỉ bảng kết quả lương bỏ cột Không cập nhật, đưa lỗi vào nhãn có thể dùng chuột và bàn phím. Bảng 1920 px hiển thị 7 cột rộng 55, 92, 459, 312, 403, 257, 257 px làm tròn, mỗi dòng 44 px. Với cùng tệp 5 trường, độ rộng 7 cột sau khi làm tròn khớp Trial tại 1024, 1280, 1366, 1440, 1536, 1600 và 1920 px. Ở 1366 px, cột Ghi chú sau điều chỉnh rộng 141,921875 px trên cả hai trang. Nhãn và số khoản phụ thuộc danh mục, không đồng bộ dữ liệu Trial.

Sau khi đồng bộ HR-42, dùng Chrome thử tải lại qua cơ chế tải theo phần với kho tệp mô phỏng. Với tệp OOXML có thẻ x:workbook chưa qua Calc, Trial báo lỗi chung, ExcelJS không đọc được. Helios hướng dẫn lưu lại dạng .xlsx thay cho lỗi kỹ thuật khi mở tệp có ghép cột. Bản lưu bằng Calc đọc được cả 3 dòng, báo đúng 0/3 do dùng mã giả hoặc thiếu mã, giữ số 0.

Cùng tệp thử trên PostgreSQL riêng, dịch vụ hợp đồng thật và hàng đợi, lưu tệp, đăng nhập mô phỏng. Gộp ngày 05/06/2098 đổi 1.490.000 thành 1.890.000, giữ 195.000 và ghi chú QA-15 A, kỳ 06/07 vẫn 1.620.000 và 215.000. Hủy xác nhận rồi thay toàn bộ còn kỳ 10/08 với 1.920.000 và 301.000. Đọc lại kết quả đã lưu. Xóa đúng hợp đồng Trial 7326 theo xác nhận, tìm lại danh sách trống.

Kiểm tra cấu hình Trial 1431 chỉ xem hợp đồng theo phòng, 0 tài khoản hoạt động. BASIC 13155 đang khóa, đơn giá hiển thị 20.000 đồng, chưa xác nhận miễn phí nên không mở khóa và không thử lại phiên hạn chế. Helios QA kiểm tra quyền xem, quyền hợp đồng thiếu quản lý lương, giao phạm vi phòng, thu hồi trước khi ghi, ngăn mở lại và tải mẫu. Sau phát hành, xác nhận web, API và worker production cùng 4ab0898. Máy chủ và local đạt 2.955 kiểm thử. Chrome HELIOSOFFICIAL mở được trang nhập lương, hai kiểu nhập và thông báo thiếu tệp. Thử ghép A–E theo Mã HĐ, Từ ngày, Lương cơ bản, Phụ cấp điện thoại, Ghi chú. Lịch sử chỉ có một lần nhập hợp đồng lao động 0/51, mở được chi tiết 50 dòng đầu. Không ghi dữ liệu thử trên production. Kiểm thử ghi lương, tệp lỗi và độ rộng bảng lương ở Trial và QA riêng.

## 23/12/2026 · CT-15 · Phân trang Import hợp đồng

Kiểm tra Chrome production 80d306b và Trial cùng hồ sơ. Hai biểu mẫu khớp tọa độ, kích thước, phông và màu của nút Import, Cập nhật, Hủy bỏ ở 1920 × 791. Kiểu nhập lương đã lưu khác nhau giữa các tài khoản. Giữ nguyên lựa chọn. Kiểm tra menu Import, bảng lịch sử, liên kết chi tiết, nút Export lỗi và chuyển trang bằng mũi tên lẫn menu. Nhật ký cũ thuộc người tạo khác không truy cập được. Sau khi thử trên QA, nhập đúng một tệp đã được phép trên production, không nhận diện cả nhân sự và loại hợp đồng ở 51 dòng, 102 ô lỗi, không tạo hợp đồng hay kỳ lương. Bản tạo ban đầu không tương thích với trình đọc Excel của ứng dụng. Chỉ sử dụng bản đã lưu lại qua Calc và kiểm chứng ở QA trên production.

CT-15 ghép dòng đếm thành một chuỗi để tránh làm tròn độ rộng từng đoạn văn bản. Điều chỉnh khoảng cách chữ trên nút và căn giữa menu theo chiều rộng nút làm tròn đến pixel. Không đổi ListPagination dùng chung hoặc quyền truy cập. So sánh DOM trong Chrome với cùng 88 bản ghi trên Trial và QA tách biệt ở 1280 × 660, 1440 × 900 và 1920 × 791. Cả sáu lượt đo có sai số 0 px cho x, y, rộng và cao của nhãn đếm, nút chọn trang và hai mũi tên.

| Trang | X nút chọn | Rộng | X trang trước | X trang sau | Menu |
|---|---:|---:|---:|---:|---:|
| 01 | 254,140625 | 116,71875 | 382,859375 | 426,859375 | 117 × 100 |
| 02 | 261,90625 | 119,5625 | 393,46875 | 437,46875 | 120 × 100 |

Với 51 dòng, ghi nhận riêng vị trí nút chọn trang trên QA là 251,046875 và 255,703125 px. Không so trực tiếp tọa độ của dòng đếm 51 với dòng đếm 88.

## 23/12/2026 · CT-15 · Giao diện Import hợp đồng

Trong cùng hồ sơ Chrome, so sánh 1Office Trial và Helios QA cho Import hợp đồng lao động, Import lương phụ cấp, Lịch sử import và Chi tiết import có dòng lỗi. Dùng thành phần thật của CT-15, CSS chung, khung trang và phiên mô phỏng với PostgreSQL riêng. Kiểm tra phạm vi phòng ban, thu hồi quyền trước khi ghi, chặn tải mẫu với tài khoản chỉ xem và ẩn lịch sử lương trước phân trang. Giữ nguyên API, điều kiện cấp quyền và luồng xác nhận thay thế lương.

Cả 12 cặp đo ở 1280 × 660, 1440 × 900 và 1920 × 791 có cùng vị trí và kích thước các nút Import, Export lỗi, Cập nhật, Hủy bỏ ở trang tương ứng. Kiểm tra Inter Tight, tiêu đề 14 px nét thường, nhóm 700, màu trạng thái, trường bắt buộc, menu Import rộng 240 px, danh sách kiểu nhập lương, thông báo thiếu tệp 274 × 94 px, chọn trang và trả tiêu điểm bằng Escape trên bốn màn hình. Với 88 bản ghi, nút chọn trang bắt đầu ở 254,1875 px trên QA và 254,140625 px trên Trial. Biểu tượng dùng thư viện Helios, danh sách ghép cột giữ ô tìm nhanh và chiều cao cuộn của bộ chọn chung. Phiên production hiện tại về đăng nhập nên phép đo này là kết quả QA.

## 23/12/2026 · HR-41 · Import hồ sơ nhân sự

Chrome cùng hồ sơ, kiểm tra Import trên Trial và nhập hồ sơ giả trên HOFF cục bộ. Thêm trường dựng sẵn, tìm kiếm, tám nhóm phụ, cảnh báo sai số hồ sơ và xử lý file lớn. Kiểm thử PostgreSQL gồm quyền, ghi nhận lịch sử, lương theo bậc, hợp đồng, cập nhật và hoàn tác. Đạt 2.575 kiểm thử đơn vị, 163 kiểm thử đầu cuối và 208 kiểm thử logic giao diện. Build web và API thành công. Không nhập dữ liệu thật.

Xem [phạm vi đối chiếu và kiểm thử](test-reports/2026-12-23-hr41-profile-import.md).

## 23/12/2026 · LV-41 · Chốt nghỉ bù theo ngày cấu hình

Chrome Trial đã kiểm tra lịch sử cài đặt, bảng tháng 11 và 12 và 13 kỳ của QA 13155. Giữ Thủ công toàn hệ thống. Chưa xác minh giờ chạy nội bộ của Trial. Đóng chức năng theo ngày quy định. Worker Helios kiểm tra khi sang ngày theo giờ Việt Nam, thử lại sau lỗi và tránh chạy chồng. Không sửa giao diện, không chạy lại Chrome Helios trong đợt này.

Tách controller để công cụ kiểm tra nhận đủ sáu API. GitNexus cảnh báo 12 luồng quanh hàm điều chỉnh quỹ. So sánh với b76beac xác nhận giữ nguyên toàn bộ lớp dịch vụ và nội dung controller, gồm các guard. Đạt 2.553 kiểm thử API, 163 HTTP và 208 web, kiểm tra kiểu, build API, kiểm tra backlog nghiêm ngặt và PostgreSQL riêng. ESLint còn 84 cảnh báo, không có lỗi. AT-33 giữ nguyên.

Xem [phạm vi kiểm tra và kết quả](test-reports/2026-12-23-lv41-close-clock.md).

## 23/12/2026 · CT-15 · Hậu kiểm Import hợp đồng

Chrome Trial và production cùng hồ sơ. Đã kiểm tra biểu mẫu hợp đồng, biểu mẫu lương, lịch sử và chi tiết. QA giới hạn phòng riêng. Quyền xem chỉ có Export, quản lý hợp đồng có hai mục Import, thêm quản lý lương có ba mục và mở thêm hai trường lương. Nhật ký QA production ef76f2d6-7c77-42bc-ad81-aa2b487f9a0d có 0/1 dòng hợp lệ. Mã nhân sự thử và tên loại hợp đồng đều không nhận diện được. Không tạo hợp đồng hoặc lương. Giữ kiểm soát truy cập trực tiếp chặt hơn Trial 1431 và xác nhận thay thế lương.

Mẫu tải production khớp Trial về Sheet1, tiêu đề, lọc, phông và độ rộng. So với Trial import-errors-4016.xlsx, bản sửa trên dữ liệu QA trùng khớp 5 cột, giá trị dòng lỗi, ngày và Calibri 12. Đã chỉnh tiêu đề, cuộn riêng, ghép cột và menu lương. Chrome QA ở 1920 × 791 xác nhận tọa độ cột của bảng chi tiết 7 cột và lịch sử sau khi làm tròn. PostgreSQL tách biệt kiểm tra lọc trước phân trang, mất quyền, trùng, thay kỳ. Web, API và worker production chạy 559dcd3. Đã kiểm tra 4 trang sau triển khai với tài khoản QA ở 3 mức quyền và tại 1920 × 791, 1280 × 660. Đã tải, mở mẫu và Excel lỗi trên production. Các thuộc tính đã đo khớp mẫu Trial. File lỗi thêm thông báo khác danh mục loại hợp đồng. Lịch sử 50 dòng trên Trial có thanh cuộn 6px, lịch sử 1 dòng QA không cần thanh cuộn.

Đợt chỉnh UI tiếp theo của CT-15 căn menu rộng 240 px theo mép phải nút Import, hàng 38/38/56, vị trí hàng đầu 113,5 px. Ô đính kèm cao 51 và 71 px. Chrome QA dùng Inter Tight xác nhận menu, phím Escape, chuyển sang nhập lương và từ chi tiết về lịch sử. Sau thử, đóng tài khoản QA, thu hồi phiên, dọn đúng phòng và hồ sơ QA, giữ nhật ký lỗi và dấu vết kiểm toán.

## 23/12/2026 · AT-34, AT-35 và LV-41 · QA 13155

Chrome Trial trên QA 13155, hai hợp đồng 7324 và 7325, chính sách thứ tư, đơn 1195 và trạng thái nghỉ không lương dài hạn. Đối chiếu chọn chính sách, cấp bù, ứng phép tháng cũ, tổng hợp và chi tiết. Sửa ba phần này ở API và phần chọn chính sách trong bảng công. Đóng AT-34 và AT-35. LV-41 đã kiểm tra mốc đủ điều kiện chốt và chạy lại trong PostgreSQL. Chưa xác minh giờ chạy thực tế của Trial, không bật chốt toàn hệ thống.

Không sửa giao diện, chưa thao tác lại Chrome Helios đợt này. Đạt 2.550 API, 160 HTTP, 208 web và kiểm tra kiểu, lint còn 84 cảnh báo. Đã hoàn nguyên dữ liệu tác động số dư và xóa DB thử.

Xem [báo cáo Trial và kiểm thử PostgreSQL](test-reports/2026-12-23-at34-three-trial.md).

## 23/12/2026 · AT-34, AT-35, AT-37, AT-38, AT-39 và LV-41 · Trial 588

Chrome 1Office Trial trên hồ sơ HELIOSOFFICIAL. Đối chiếu hai ca trên 585, chính sách theo phòng và vị trí QA, công ăn dương khi chốt, giải trình 323, làm thêm 551 và ba sự kiện nghỉ trọn ngày. Sửa tính giờ ra và ưu tiên ngày nghỉ. Đóng AT-37, AT-38 và AT-39. Chưa xác nhận đổi loại hợp đồng đủ ngưỡng, ứng dương theo hợp đồng, đơn nghỉ dài và giờ chốt tự động.

Helios kiểm tra bằng dịch vụ, PostgreSQL tạm và kiểm thử tự động, không đổi UI hay chạy lại Chrome Helios trong đợt này. Đạt 2.546 API, 160 HTTP và 208 web, kiểm tra kiểu đạt, ESLint còn 84 cảnh báo. Đã hoàn nguyên cấu hình và trạng thái nghiệp vụ thử. Mẫu 588 đã tắt và còn lịch sử QA.

Xem [kết quả sáu mục và các giới hạn](test-reports/2026-12-23-at38-six-trial.md).

## 23/12/2026 · CT-15 · Import hợp đồng và lương

Chrome cùng hồ sơ trên 1Office Trial và trang QA Helios tách biệt. Đã đối chiếu menu, hai biểu mẫu, lịch sử, chi tiết, thiếu tệp, bỏ lựa chọn, tải mẫu, nhập sai, nhập một phần, nhập lương, xuất lỗi. Tệp mẫu Trial tải từ “Tại đây” có Sheet1, hàng tiêu đề A1:D1, bộ lọc, Arial 11 đậm, rộng 6 / 8,4 / 14,4 / 19,2. Tệp Helios tải bằng Chrome khớp các thuộc tính trên. Bảng kết quả QA đã kiểm tra ở chiều rộng 1920. Chưa chứng nhận khớp từng điểm ảnh ở mọi kích thước.

Trial 4016 thành công 1/2. Đã thử nhập lại khi khóa mã tự sinh, hai chế độ lương, thay kỳ cùng ngày rồi khác ngày. Đã xóa 7322 và 7323, tìm lại danh sách trống. QA 13155 nhóm 1431 chỉ thấy Export nhưng mở trực tiếp được form và chi tiết 4016. Đã khôi phục nhóm cơ bản và khóa tài khoản. Helios yêu cầu quyền quản lý hợp đồng, quyền quản lý lương nếu có khoản tiền, giao phạm vi lúc tạo và lúc xử lý, lịch sử theo chủ sở hữu. Tránh sao chép hành vi lộ dữ liệu khi truy cập đường dẫn trực tiếp.

QA PostgreSQL riêng, dịch vụ thật với lưu tệp và hàng đợi mô phỏng trong tiến trình. Kiểm tra ghi và đọc lại, mã trùng, ngày trùng, tệp lỗi, lương 1.234.567 → 2.345.678, thay toàn bộ còn 3.456.789 và 67.890, lịch sử ẩn giữ audit. 162 kiểm thử thuộc 20 bộ hợp đồng và import/export. Không tạo dữ liệu thử trên production. Giữ chặn chồng thời hạn, mã đã dùng, liên kết hợp đồng cha qua Gia hạn, ký số chưa kết nối và bắt buộc trình khi cấu hình duyệt bật. Thay toàn bộ có xác nhận và bỏ qua cả hợp đồng có dòng lỗi. Nếu đóng trước khi bắt đầu ghi, có thể mở chi tiết và ghi tiếp. Chưa xác minh mẫu thay đổi khi thêm cột tùy chọn hoặc bố cục tệp lỗi của Trial.

## 23/12/2026 · Dữ liệu thử AT-32, AT-34, AT-35, AT-37, AT-38, AT-39 và LV-41

Đã đối chiếu trong cùng hồ sơ Chrome, dọn 501 máy thử và xác nhận lại 13 máy gốc. Đóng AT-32 sau khi so khớp 3.012 ô Excel. Sửa tự chốt theo vị trí với nhiều lượt vào ra và ngày nghỉ theo giờ trùng nhau. Thêm kiểm thử phối hợp ca, hợp đồng, ứng phép và công ăn sau khóa. Sáu mục còn lại giữ partial. Chưa thay đổi cách tính đơn 551 năm 2025.

Xem [đối chiếu Trial và Helios QA](test-reports/2026-12-23-at39-trial-qa.md).

## 23/12/2026 · AT-32, AT-34, AT-35, AT-37, AT-38, AT-39 và LV-41

Đã đối chiếu bảy mục trong cùng hồ sơ Chrome. Bổ sung bật tắt trường xuất Excel cho hai màn hình, lịch sử sửa phép có phân quyền, lịch sử nghỉ bù và bảy lý do. Thử lại bằng dữ liệu QA riêng. Bổ sung kiểm thử mốc hợp đồng, công ăn ca đêm, chốt theo vị trí và hai trạng thái đơn làm thêm.

Xem [báo cáo đối chiếu và phạm vi kiểm thử](test-reports/2026-12-23-at38-trial-edges.md).

## 22/12/2026 · AT-32, AT-34, AT-35, AT-37, AT-38, AT-39 và LV-41

Đã mở cả bảy mục trên 1Office Trial và Helios QA trong cùng hồ sơ Chrome. Máy chấm và lịch tự động hiện đủ trường ánh xạ. Chi tiết phép đánh dấu tháng hiện tại. Tab mới yêu cầu chọn hạn ứng. Đã thử lưu, nhân bản và cảnh báo giữa các tab. Bổ sung lưu chốt tay nhiều ngày. Báo cáo đơn làm thêm theo năm kết thúc, thực tế giữ đủ kỳ. Đọc lại hai tệp Excel. Đã nhập tệp nghỉ bù có ghi chú qua Chrome và kiểm tra giao dịch trong DB tạm.

Xem [kết quả và các tình huống cần kiểm chứng](test-reports/2026-12-22-at32-seven-followup.md).

## 22/12/2026 · CT-15 · Xem và xuất hợp đồng theo quyền lương

- Tạo nhóm BASIC 1431 trên 1Office Trial, chỉ xem hợp đồng phòng ban. Đăng nhập riêng QA 13155, thấy 5 hợp đồng, kiểm tra chi tiết 7314 và 7315, chọn trường, xuất tất cả, tải Excel và xem lịch sử 2390, 2391. Đã trả nhóm 1117, khóa lại tài khoản, không phát sinh phí. Giữ nhóm vừa tạo, không gán người dùng.
- Đối chiếu trên Chrome với Helios cục bộ dùng giao diện thật, mô phỏng phiên, hàng đợi và nguồn dữ liệu theo 5 dòng và danh mục 98 khoản của Trial. Dùng mã xử lý quyền, xuất và tạo XLSX của Helios. Đã thử tìm không dấu, chọn trường, lưu lựa chọn, tải và kiểm tra tiến trình. Phạm vi áp dụng theo từng hợp đồng khi lập yêu cầu, chạy nền và tải lại. Quyền bị thu hồi phải chặn tải. Không kiểm chứng bằng tài khoản giới hạn thật trên production.
- Bản xuất tất cả khớp 998/1.002 ô (167 cột), bản chọn 11 cột khớp 62/66 ô, gồm tiêu đề, đúng thứ tự cả 5 dòng, trước và sau khi mở rồi lưu bản sao bằng LibreOffice Calc. Khác 4 ô mỗi tệp ở hai cột chi tiết do bỏ ghi chú lương tự do nên cột hẹp hơn. Helios ẩn cả số tiền cạnh bậc lương mà Trial vẫn hiện. Giữ hai trường riêng của Helios khi chọn thủ công. Số cột phụ thuộc danh mục thực tế. Không có dòng phụ cấp dương riêng trên 5 hợp đồng Trial, dùng kiểm thử tự động cho trường hợp này.
- 2.509 kiểm thử đơn vị API, 157 kiểm thử tích hợp và 206 kiểm thử web đạt. Build API, kiểm tra kiểu API và web đạt. Lint có 84 cảnh báo, không có lỗi.

## 22/12/2026 · CORE-29 · Đồng bộ menu Chấm công, Phân ca và Ngày nghỉ

Đã đối chiếu ba menu khi rê chuột trên 1Office Trial và giao diện Helios cục bộ trong cùng hồ sơ Chrome, dùng tài khoản QA giả lập. Ba menu dùng chung CSS với chữ 14 px, chiều cao dòng 41 px, khoảng cách 2 px và lề trong 12 px. Nền xám khi rê chuột hoặc di chuyển bằng bàn phím, mục hiện tại có chữ cam trên nền cam nhạt. Giữ nguyên liên kết, quyền và cách mở.

Đã thử rê chuột giữa các dòng, Enter, Tab, Escape trả tiêu điểm và bố cục ba menu ở 390 px. Lớp công cụ Next.js che một phần nút Chấm công trên màn hình nhỏ nên đã mở nút này bằng bàn phím. Typecheck web, ESLint tập tin đã sửa và 205 kiểm thử giao diện đều đạt.

## 22/12/2026 · LV-41 · Nhóm ngày nghỉ và chính sách nghỉ bù

Đã đối chiếu lại trên cùng hồ sơ Chrome, sửa menu nổi và thử hover, lọc, tạo nhóm lặp, tải lại, thêm tab cấu hình, lưu hạn, chốt và hoàn chốt theo hai phạm vi QA, kiểm tra chiều rộng 390 px. Đã chạy DB mới, thử nhập Excel qua bộ đọc và service, kiểm tra ứng và hết hạn, chốt nền và chống chốt lại sau hoàn chốt. Xem [phạm vi và bằng chứng](test-reports/2026-12-22-lv41-parity.md).

## 22/12/2026 · LV-41 · Ba mục Ngày nghỉ trong Chấm công

Đã đối chiếu trên cùng hồ sơ Chrome giữa Trial và Helios Next.js với service thật, đăng nhập QA giả lập và PostgreSQL tạm. Đã thử hover, nhấp trực tiếp, ba trang, menu chuột phải, thêm dòng, chọn vị trí, bảng năm/tháng, lịch sử, hộp thoại điều chỉnh, chốt và hoàn chốt một nhân sự, xuất Excel và xem cấu hình quỹ. Tiện ích chặn chọn tệp cục bộ. Kiểm tra hàm đọc Excel và ghi sổ riêng. Chưa thử di động hoặc production. Xem [phạm vi và kết quả đối chiếu](test-reports/2026-12-22-lv41-leave-menu.md).

## 22/12/2026 · CT-15 · Excel lương và phụ cấp hợp đồng

Chrome hồ sơ Dũng. Từ Export → Chọn trường để export trên 1Office Trial, đối chiếu danh mục 167 trường và tệp 2388 gồm 3 hợp đồng, 12 cột. Hai cột Lương vị trí có cùng nhãn, kiểu char là chi tiết từng dòng, money cộng các khoản lương. Lương phụ cấp kiểu rows có dấu gạch đầu dòng. Tổng khác 0 là chuỗi có dấu phẩy, hợp đồng chưa có khoản nào ghi tổng số 0 và để trống các khoản. Trial có dòng khuyết tên hoặc ngày. Helios dùng tên và ngày hiệu lực đã lưu, không thêm dòng rỗng. Các cột động theo danh mục đang hoạt động của Helios, thêm lương đóng BHXH độc lập, không cộng trùng bảo hiểm.

Xuất tất cả giữ 11 trường. Chọn trường lấy phần giao giữa quyền hợp đồng và quyền lương tại thời điểm yêu cầu và xử lý, kiểm tra lại trước khi cấp liên kết tải. Hồ sơ lương theo hợp đồng và phụ lục giống danh sách, dự phòng bằng dữ liệu đã lưu cùng hợp đồng. Trial đang bật quyền xem lương cho người tạo và nhân sự áp dụng. Chưa thử tài khoản hạn chế trên Trial. Helios giữ quyền tự xem hiện có, quyền người tạo phụ thuộc cài đặt. Kiểm tra Nest với tài khoản giả lập 401, 403, HR không có lương và quản trị. Kiểm tra quyền theo phòng, thu hồi quyền, tải từ lịch sử và đường dẫn file trong test.

Chrome QA dùng giao diện thật với dữ liệu và hàng đợi giả lập. Tìm không dấu, chọn cả hai Lương vị trí, Lương phụ cấp, các khoản và tổng. Mở bản sao Excel do bộ xuất sinh bằng Calc, đối chiếu đủ 540 ô gồm tiêu đề và 53 hợp đồng. Trong đó 51 dòng có lương và phụ cấp, một dòng chưa có dữ liệu và một dòng bị che lương. Kiểm tra thêm tệp 11 và 41 cột không lương. Không lưu tệp có dữ liệu nhân sự trong Git.

### Hậu kiểm CT-15 lúc 17 giờ

Trên production 7bc56e0, tạo hợp đồng QA-CT15-221226-2098 cho QA-E2E-0512 từ 01/03 đến 30/04/2098, chưa ký. Mở lại chi tiết và xuất riêng một dòng bằng Chrome. Excel có 20 cột gồm ba trường cũ và 17 trường tiền, chi tiết, phụ cấp. Lương 1.234.567 đồng cộng ăn trưa 234.567 và điện thoại 50.000 bằng 1.519.134. BHXH 800.000 đồng nằm riêng. Kiểm tra 40 ô cả tiêu đề, kiểu dữ liệu và các ô trống trên bản gốc và bản sao Calc. Khôi phục bộ ba trường cũ, sao lưu riêng, kiểm tra ràng buộc và dọn đúng hợp đồng, kỳ lương, ba khoản, hai dòng quá trình công tác và hai lượt xuất QA. Giữ nhật ký. Kiểm tra còn 3 hợp đồng ban đầu, không còn hồ sơ lương thử.

Trial BASIC 13155 đăng nhập phiên tách biệt, giữ nhóm quyền. Chặn danh sách, chi tiết 316, chọn trường và lịch sử. Trang tiến trình 2388 của người khác hiển thị “Không tìm thấy kết quả nào”. Đã đăng xuất, khóa lại lúc 16:58:42 và xác nhận số tiền dự tính tháng này vẫn 0. Trên Chrome QA dùng trang tiến trình thật với phiên và dữ liệu giả lập, BASIC thấy trang trống và không phát yêu cầu lấy file, lịch sử vẫn báo không có quyền. Chủ file thấy 100%, mã không có trong danh sách trả về trạng thái trống. API kiểm tra riêng 401/403 và danh mục theo quyền. Không thay đổi quyền hoặc truy vấn dữ liệu lương.

## 22/12/2026 · AT-32, AT-34, AT-35, AT-37, AT-38, AT-39 · Sáu mục chấm công và phép

Chrome HELIOSOFFICIAL đã thử máy và xuất 13 dòng, chỉnh phép trên hồ sơ 13165, chốt tay bảng khóa 552, checkout theo vị trí trên phân ca 1097 và đơn nghỉ bù 550, 551. Helios Chrome cục bộ thử trực tiếp menu và hộp chấm tay với PostgreSQL QA, kiểm thử phân quyền qua HTTP riêng. Đã xác nhận 230 phút và 0,4792 công thay vì 210 phút. Không loại ngày năm trước thiếu bằng chứng. [Chi tiết các ca thử và giới hạn](test-reports/2026-12-22-at32-39-trial-six.md).

## 22/12/2026 · CT-15 · Hậu kiểm Excel hợp đồng và bộ lọc lịch sử

Production 897cc32, Chrome hồ sơ Dũng. Kiểm tra web, API, worker cùng mã. Trước khi thử có 5 lượt xuất. Chọn 1 hợp đồng, chọn Mã HĐ, Tình trạng và Hiệu lực từ ngày. Tiến trình đúng một bản ghi 100%, lịch sử tăng lên 6, mở lại còn đúng ba trường. Thử Tải xuống và Tải lại, xác nhận một tệp lưu trên máy, mở lại bằng Calc trên bản sao đúng 3 tiêu đề và 3 giá trị so với danh sách. Chưa xác nhận riêng bản tải thứ hai. Bộ dữ liệu QA có đủ 41 trường, mở lại bằng Calc giữ nguyên 41 giá trị.

Đối chiếu thêm thanh tìm kiếm của Trial. Tìm theo tiêu đề gồm số bản ghi, tên đối tượng và ngày, không theo nhãn trạng thái. Bộ lọc riêng có nhiều trạng thái, người thực hiện và hai mốc ngày. Helios chỉ cho xem lịch sử của chính mình. Kiểm tra Chrome QA với 2 lượt giả lập, lọc Đang chờ không có kết quả, kết hợp thêm Hoàn thành, tác giả và cùng ngày rồi tìm theo tiêu đề trả về đúng một dòng. Chỉnh lại độ cao thông báo, vị trí menu và hàng tiêu đề. Không thay đổi cấu hình chấm công.

## 22/12/2026 · CT-15 · Chọn trường và lịch sử export hợp đồng

Đối chiếu Chrome hồ sơ Dũng, từ Export chung và Export sau khi chọn dòng trên Trial. Xuất một hợp đồng với Mã HĐ, Tình trạng, Hiệu lực từ ngày. Tệp mẫu có Sheet1, một dòng tiêu đề và một dòng dữ liệu theo thứ tự chọn. Đã xem lịch sử, dòng đã xoá file, menu Tải lại và Xem tiến trình. Không xóa dữ liệu.

Helios dùng 41 trường theo danh sách cho phép của API, không đưa cột lương, phụ cấp hay trường riêng của Trial không có nguồn tương ứng vào Excel. ID nhân sự là chuỗi. Xuất tất cả giữ 11 cột mặc định và cách tải cũ. Chọn trường lưu theo tài khoản khi bắt đầu xuất thành công. Thông báo trong trang, lịch sử cá nhân phân trang 50 dòng, tiến trình 7 ngày dùng CORE-19. Kiểm tra phạm vi khi chạy worker, tải bằng tệp kiểm tra qua máy chủ. Không đổi schema.

Chrome QA dùng giao diện và bộ tạo Excel thật, giả lập hàng đợi, phiên đăng nhập và dữ liệu. Kiểm tra 53 dòng qua hai trang và 1 dòng đã chọn, tìm không dấu, đổi thứ tự bằng bàn phím, xóa hết rồi hủy, mở lại sau tải lại trang. Đo menu 240 × 156, hộp chọn trống 582 × 194, thông báo 516 × 140, dòng lịch sử cao 54 và menu Tải lại 240 × 62. Tệp QA 53 dòng có đúng ba cột như mẫu. Đã kiểm tra Xem tiến trình, danh sách lịch sử và lệnh Tải lại. Tệp tải lại trên Chrome khớp từng byte với tệp 53 dòng. Calc mở và lưu bản sao của hai tệp, mọi ô giữ nguyên giá trị. Sau khi đồng bộ LV-39, kiểm thử đạt 2.478 API, 154 tích hợp, 205 web. Hậu kiểm production sau phát hành.

## 22/12/2026 · LV-39 · Nghỉ bù qua đêm và qua tháng

Chrome HELIOSOFFICIAL, Trial 556. Đã thử nhập chốt không phân loại, duyệt đơn 549, tính lại, xem báo cáo làm thêm thực tế, bảng công, lịch sử quỹ và hoàn duyệt. Sửa ghép chốt lẻ, báo cáo khi không có ca và số giờ cộng quỹ cho đơn nghỉ bù qua đêm cần chốt. PostgreSQL tạm đã xác minh duyệt, sửa chốt, tính lại và hủy. Không sửa giao diện. [Chi tiết đối chiếu](test-reports/2026-12-22-lv39-overnight.md).

## 22/12/2026 · CT-15 · Thứ tự dòng Excel hợp đồng

Chrome hồ sơ Dũng. Trên bản b5a476b, tải tự động và Tải xuống đều cho cùng tệp 11 cột, nhưng hai dòng cuối đảo thứ tự trên danh sách ba hợp đồng. Trang sắp xếp theo Đến ngày, worker sắp theo ngày bắt đầu. Đã kiểm tra lại menu Export ở Trial, không xuất hồ sơ Trial.

Gửi ID theo thứ tự danh sách sau lọc, nhóm và sắp xếp trên mọi trang, hoặc theo thứ tự hiển thị của các dòng đã chọn. Worker chỉ lấy những dòng còn trong phạm vi quyền, giữ bộ lọc, bỏ trùng và không ghi ID vào tệp. Giới hạn danh sách ID tăng từ 5.000 lên 50.000 để hỗ trợ xuất toàn bộ. Yêu cầu cũ không có ID vẫn dùng thứ tự cũ.

Chrome QA dùng bảng và bộ xuất thật với dữ liệu, quyền và hàng đợi giả lập. Xuất từ trang hai và mở tệp do worker tạo bằng Calc, khớp đủ 53/53 mã. Đổi sang Mã HĐ tăng dần, chọn 006, 004, 001 và kiểm tra Excel ghi 001, 004, 006. Kiểm thử đạt 2.466 API, 154 tích hợp, 205 web. Không thay đổi schema.

## 22/12/2026 · CT-15, CORE-19 · Tải Excel hợp đồng trên Chrome

Chrome hồ sơ Dũng. Trial có Xuất tất cả, Chọn trường và Lịch sử export. Chỉ xem menu và lịch sử, không tải dữ liệu nhân sự Trial. Bản production 3069fab từng chuyển tab sang địa chỉ kho và báo ERR_BLOCKED_BY_CLIENT. Lần xuất tiếp theo chờ hộp thoại Lưu của macOS. Đã lưu và mở bằng Calc, 11 cột và 3 dòng dữ liệu, 2 đang hiệu lực và 1 hết hiệu lực, mã và tên loại tách đúng.

Bản sửa chỉ áp dụng cho contracts. Máy chủ lấy file từ URL do API trả về sau khi kiểm tra người tạo và quyền, kiểm tra kiểu nội dung và hai đầu ZIP. Trình duyệt tải blob trong trang, hiển thị liên kết Tải xuống và thu hồi URL khi đóng. Không đổi thiết lập lưu của Chrome. Dùng đúng hook và server action trong Next QA với API giả lập, tệp do writeSheet tạo. Đã lưu tự động qua hộp thoại và bấm tải lại trên Chrome, cả hai khớp từng byte với nguồn. 205 kiểm thử web đạt. Kiểm tra sau phát hành cần phiên đăng nhập production còn hiệu lực.

## 21/12/2026 · AT-32, AT-34, AT-35, AT-37, AT-38, AT-39 và LV-39

Đối chiếu bảy mục trên Chrome HELIOSOFFICIAL. Sửa báo cáo qua năm, xuất máy, xét phép theo lịch sử và khoảng nghỉ, công ăn khi sửa về 0 và giải trình theo ca. Thử thêm chuyển quỹ nghỉ bù qua tháng. 2.434 ngày có ca trong tháng 11 giữ nguyên kết quả. [Phạm vi đã thử và các trường hợp còn thiếu trên Trial](test-reports/2026-12-21-at39-seven.md). Đã kiểm tra bản sửa trên nền `36f8618` trước khi đưa vào main. Tiếp theo cần mẫu Trial có chốt không nhãn qua đêm và tự chốt theo vị trí, kỳ công ăn đã chốt và dữ liệu phép, làm thêm trùng cấu hình.

## 21/12/2026 · CT-01, CT-02 · Tên loại hợp đồng cũ

Chrome production, hồ sơ Dũng, bản e74e3ac. Danh sách có 3 hợp đồng. Chi tiết tải đủ 14 widget trong bố cục thử. Lọc một mã cho kết quả 1, lặp lại mã ở nhóm Hoặc vẫn 1, bỏ lọc về 3. Sổ bảo hiểm chưa có bản ghi, cả hai chỉ số bằng 0. Hủy rồi tải lại không còn widget thử. Hai hợp đồng cũ hiện mã loại vì thiếu liên kết dù có tên trong danh mục. Bổ sung tra tên theo mã chính xác cho danh sách, cá nhân, chi tiết, thống kê và xuất Excel. Giữ nguyên mã và dữ liệu liên kết. Không ghi dữ liệu nghiệp vụ production. CT-01 và CT-02 vẫn partial theo giới hạn đã ghi trong [biên bản](test-reports/2026-12-21-ct15-contract-statistics.md).

## 21/12/2026 · CT-01, CT-02, CT-16, CT-19 · Điều kiện widget và duyệt hai bước

Chrome HELIOSOFFICIAL đã thử trên Trial, khôi phục quy trình 199 và cờ duyệt, xóa hợp đồng QA 7321. Luồng 248 bị khóa nút xóa, còn tạm dừng. Helios QA kiểm tra danh sách và chi tiết theo quyền, bộ lọc, phép tính, báo tăng giảm nội bộ, duyệt hai người. Migration chỉ thêm InsuranceMovement. Chưa có đăng ký 1-IVAN ở đơn vị thử. [Kết quả và giới hạn đối chiếu](test-reports/2026-12-21-ct15-contract-statistics.md).

## 21/12/2026 · AT-22, AT-27, LV-17 · Đơn vắng yêu cầu chốt sau nghỉ trưa

Chrome HELIOSOFFICIAL, Trial 552, phân ca 1095 và đơn QA 341 đã duyệt. Không có lượt Ra giữa ca thì 3 giờ dù có thêm Vào 15h. Có Ra 12h30 thì 7 giờ. Bộ tính công đã tách phần giờ thiếu chốt khỏi thời lượng đơn. Đối chiếu lại 2.434 ngày có ca với giả định yêu cầu chốt, chỉ L34 và X127 thay đổi và khớp công đã chốt. Không suy ra cờ gốc từ file Excel. Không sửa UI, không tính lại bảng thật. Xem [biên bản và phạm vi](test-reports/2026-12-21-at22-required-checkout.md).

## 21/12/2026 · CT-01 đến CT-05, CT-16 · Cột lương, thống kê, nháp và duyệt

Chrome HELIOSOFFICIAL đã đối chiếu Trial với QA. Đã dọn hợp đồng 7320, xác minh không còn lương thử và khôi phục cờ duyệt. QA chạy hai cấp tạo, sửa, từ chối, gia hạn và kiểm tra lương 1.234.567 đồng. Migration thêm bảng ContractFormDraft. Không bật duyệt production. Còn thiếu nguồn biến động BHXH, bộ lọc thống kê tùy ý và thử duyệt thật trên Trial trong phạm vi riêng. [Biên bản, số đo và các khác biệt](test-reports/2026-12-21-ct14-four-gaps.md).

## 21/12/2026 · AT-22, AT-27, LV-17 · Đơn vắng khi hết giờ nghỉ giữa ca

Chrome HELIOSOFFICIAL, bảng thử 552, phân ca 1094, đơn 340. Trước duyệt 1 công mỗi ngày. Sau duyệt giữ buổi sáng ở cả 13:59, 14:00 và 14:01. Báo cáo và file tính công giữ 0,875 / 0,875 / 0,8771. Điều chỉnh mốc vắng thực tính và giờ vắng trên nguồn công thức, giữ số phút đăng ký và các điều chỉnh HR. Chỉ dùng tài khoản QA trên Trial. Không đổi UI, không tính lại dữ liệu công ty. Hai ô tháng 11 vẫn khác, cần lấy tiến trình tính công và cờ yêu cầu chốt tại hệ thống gốc. [Kết quả và phạm vi](test-reports/2026-12-21-at22-27-break.md).

## 21/12/2026 · AT-22, AT-27, AT-59, LV-17 · Bảy ô tháng 11

Đã đẩy bản đối chiếu 61 ô lên main ở 8150754. Phần tiếp theo nằm ở nhánh codex/AT-22-AT-27-nov61. Chrome HELIOSOFFICIAL xem Trial 553, chi tiết đơn 335, 339 và 328, danh mục vắng, cài đặt đơn và khoảng miễn chốt. Xem lại bảng 558, 552, giữ 552 là bảng cuối. Không sửa dữ liệu, cài đặt hoặc giao diện. Nguồn công thức giữ khoảng tăng ca thực nhận dưới nửa phút sau khi loại trùng ca, kể cả khi bộ đếm phút bằng 0. Tôn trọng chỉnh tay về 0. API qua 2.405 kiểm thử trong 266 bộ.

Chạy lại 2.434 ngày có ca. Bốn ô khớp có điều kiện về thời gian vắng, một ô khớp khi thử tính hai ca độc lập, hai ô chưa thể giải thích bằng cờ đơn. Chưa có chứng cứ để tự trừ giờ vắng có lương, bỏ công buổi sáng hay dùng chung chốt giữa ca cách xa nhau. Xem [biên bản bảy ô](test-reports/2026-12-21-at27-seven.md).

## 21/12/2026 · AT-22, AT-27, AT-28 · Đối chiếu 61 ô công tháng 11

Chrome HELIOSOFFICIAL đã xem chi tiết ca Trial 545, công thức, từ khóa 553 và cài đặt chung. Giữ độ chính xác trước ROUND ở SHIFTS, trừ hợp các khoảng nghỉ khi tính muộn/sớm của ca cố định một khung, giữ giây giờ làm thêm và lượt cuối không ghi chiều theo chế độ đầu/cuối cùng ngày. Không đổi giao diện, cấu hình tiền phạt hay dữ liệu thật. Cần tính lại kỳ mở để có nguồn ca mới.

Đối chiếu cục bộ 61 ô của 36 mã nhân sự có 6 ô khớp sau sửa, 37 ô cần giả thiết bù muộn, 10 ô cần chốt theo log và làm tròn giờ tăng ca, 1 ô dùng mốc đơn và làm tròn giờ tăng ca. Còn 6 ô có đơn vắng và 1 ô hai ca chưa rõ. Có 4 ô ngoài nhóm đổi từ 1 sang 0,99 khi không bù. Không bật bù hàng loạt. Chi tiết và giới hạn ở [biên bản 61 ô](test-reports/2026-12-21-at27-61-precision.md). API qua 2.382 kiểm thử, 265 bộ.

## 21/12/2026 · AT-27, AT-70 · Tùy chỉnh tiền phạt và số lần muộn

Đã đẩy bộ kiểm thử AT-22 và biên bản lên main ở 4ccf953. Chrome HELIOSOFFICIAL mở hai bản nháp Trial. Ca → Công thức khóa mã CAL_FINE_LATE, gợi ý `=IF(LATE_MINUTE>15,50000,0)`, cho thay biểu thức và giữ sau khi rời ô. Ca → Cột mới cho nhập tên, mã S_L_M và COUNTIFS. Đóng cả hai bản nháp, chưa thử lưu trên Trial. Helios yêu cầu đăng nhập lại. Kiểm tra mã giao diện, 16 kiểm thử từ khóa và 7 kiểm thử tính công đều đạt.

Mô phỏng lại 311 ô lệch trên 77 nhân sự. Dùng SHIFTS!LATE_MINUTE và SHIFTS!G_T_N làm vùng COUNTIFS thay đổi kết quả đếm ở 152/311 ô, không đổi công khi chưa có công thức đọc S_L_M. Gợi ý Trial chỉ khớp thêm 12 ô. Giả lập có phạt cho tất cả ca muộn khớp thêm 162 ô nhưng làm lệch 7 ô đang đúng. Không áp đặt công thức phạt, không sửa mẫu hoặc tính lại công thật. Báo cáo chi tiết chỉ lưu cục bộ. Xác minh lịch tự chấm, yêu cầu chốt của từng đơn và cấu hình mẫu trước khi quy kết lỗi bộ tính.

## 21/12/2026 · CT-01 đến CT-04 · Phân quyền và thao tác hợp đồng

Đối chiếu bốn trang Trial và Helios QA trong Chrome HELIOSOFFICIAL. Thử tạo, sửa, mở lại, lịch sử, menu chuột phải, 36 cột có thể chọn, năm kiểu chia cột, hủy và xác nhận xóa. Tài khoản thường không có quyền bị chặn ở bốn đường dẫn. Đã khóa lại 13155 và xóa hợp đồng Trial 7319. Ký số và 1AI giữ chưa kết nối.

Còn cột động theo công ty, bố cục thống kê, bản nháp và nghiệm thu duyệt nhiều cấp. Đã hậu kiểm chế độ chỉ đọc trên production b9ec81e gồm danh sách, thêm, sửa và chi tiết. Đối chiếu ba thẻ danh sách thấy tiêu đề cao hơn mẫu 0,5 px. Bản chỉnh riêng CT-01 đã đo lại tại QA trên Chrome 1.920 × 791 px, khớp tên và biên cả 40 cột dữ liệu, ba ô chọn hàng và chiều cao hàng đầu. Xem [biên bản kiểm thử](test-reports/2026-12-21-ct01-04-contracts-access.md).

## 21/12/2026 · AT-22, AT-27, AT-41, LV-06 · Đối chiếu cấu hình và duyệt đơn

Đã đẩy c6dc12a lên main. Đã mở cài đặt chung của Trial và production trên Chrome HELIOSOFFICIAL, đọc 7 bảng từ khóa Trial và 4 dòng của mẫu Bảng công toàn bộ công ty trên Helios. Có đủ 486 mã cố định, khớp 198 biểu thức gồm 34 mẫu theo loại nghỉ. Chạy 17 đơn giả trên PostgreSQL riêng, kiểm tra 26 lần tính lại và nhật ký. Xem [báo cáo và cách chạy lại](test-reports/2026-12-21-at22-27-approval-audit.md).

Cần xác nhận có áp dụng tiền phạt trước khi sửa CAL_FINE_LATE và cách đếm lũy kế S_L_M. Không thay đổi mẫu, quyền GPS, kỳ chốt hoặc dữ liệu thật. Chưa kết luận 311 ô lệch số và 143 ô ký hiệu trong mô phỏng tháng 11. AT-38 vẫn partial.

## 21/12/2026 · CT-01 đến CT-04 · Hậu kiểm hợp đồng

Đã mở cả bốn màn hình trên production bản f030626 và Trial cùng Chrome HELIOSOFFICIAL. Sửa ba kiểu xem từ danh sách, độ rộng cột nhân sự, bố cục hai form, ghi chú và thảo luận. QA độc lập đã thử thêm, sửa, tải lại, chuyển ngăn giữa hai hợp đồng, lưu thảo luận và các chiều rộng 1366, 1024, 768. Không ghi hợp đồng thật. Xem [kết quả và giới hạn](test-reports/2026-12-21-ct01-04-contracts.md). Đã xác minh bản 1f37257 trên web, API và worker. Hậu kiểm bốn trang production lúc 13h27 ở 1920, 1366, 1024 và 768 px. Đã thử ba thẻ, hai ngăn xem, kiểm tra bắt buộc, menu Sửa và lịch sử. Hậu kiểm sâu hơn phát hiện ảnh đại diện che nút đóng và nguy cơ dùng kiểu xem cũ khi đổi thẻ nhanh. Đã sửa riêng CT-01, xác nhận vùng bấm ở bốn chiều rộng và chuyển thẻ liên tiếp trong QA. Vẫn còn ký số, 1AI, xóa, tùy biến nâng cao và nghiệm thu duyệt nhiều vai.

## 21/12/2026 · AT-22, AT-27, AT-28, AT-38 · Tính công theo ca và đơn

Đối chiếu Chrome HELIOSOFFICIAL trên Trial ở danh sách tự động, cài đặt ca, cài đặt chung và từ khóa của mẫu bảng công. Đã sửa tính ca tự động nhiều khoảng, loại thời gian OT tính trùng và giữ giây đi muộn, về sớm cho công thức khi bật chế độ giây. Không thay đổi giao diện hay cấu hình tổ chức. Không ghi dữ liệu vào Trial hoặc production.

Chạy lại 2.434 ngày có ca trong tháng 11, thêm 13 ô khớp, còn 311 ô lệch và 143 ô chỉ có ký hiệu. Chưa có cấu hình tự động theo nhân sự, yêu cầu chốt từng đơn và công thức thực tế của doanh nghiệp để kết luận phần còn lại. Xem [biên bản và phạm vi kiểm tra](test-reports/2026-12-21-at22-27-28-38-attendance.md).

## 21/12/2026 · CT-01 đến CT-04 · Hợp đồng lao động

Đã mở danh sách, tạo mới, sửa và chi tiết trên 1Office Trial và Helios QA trong Chrome HELIOSOFFICIAL. Đã đo ba bộ cột, sửa thao tác theo quyền, bổ sung thông tin hợp đồng, thảo luận và lịch sử. Đã thử thêm, sửa, giữ phụ cấp khi bỏ dòng, nhập 0, mở lại, hủy thanh lý và hủy thêm phụ lục. [Số đo, kết quả và phần còn khác](test-reports/2026-12-21-ct01-04-contracts.md).

Phiên production chuyển về đăng nhập. Hậu kiểm sau phát hành bằng tài khoản quản trị, không ghi dữ liệu hợp đồng thật. Cần nhà cung cấp ký số và xác định nguồn tỷ giá trước khi xác nhận tương đương toàn bộ.

## 21/12/2026 · AT-34, AT-35, AT-37, AT-38, AT-39 và LV-39

Chrome HELIOSOFFICIAL đã mở bảng phép, cài đặt, công ăn, lịch tự động, báo cáo ở Trial và Helios. Sửa sai số khi xét phép, công ăn sau chỉnh tay và dòng nghỉ có phút nhưng bằng 0 công. Đối chiếu 502 ô của bốn tệp Trial với dữ liệu dựng lại. Quỹ nghỉ bù Trial thử trên QA 13156 đã về 0, còn lịch sử nhập và ba dòng 0. Bản sửa cục bộ, chưa triển khai.

Cần đối chiếu cùng chính sách phép và hợp đồng, sửa công trước và sau chốt, tự chốt theo vị trí nhiều ca, chốt qua đêm không nhãn và thứ tự hai tệp làm thêm. Xem [biên bản và giới hạn](test-reports/2026-12-21-at34-39-lv39.md).

## 21/12/2026 · CT-16 đến CT-18 · Nút cuối biểu mẫu

Đã kiểm tra vị trí và kích thước nút Cập nhật và Hủy bỏ theo mẫu Chrome Trial. Đã sửa chiều cao dòng bắt buộc, khoảng cách và cách cuộn phần nhập liệu. QA khớp 139 trạng thái của ba biểu mẫu và 1.060 số đo cột của sáu bảng. [Biên bản](test-reports/2026-12-21-ct16-18-form-buttons.md).

## 21/12/2026 · CT-16 đến CT-18 · Chiều rộng cột

Đã đối chiếu trên Chrome giữa production `e2e1312`, Trial và QA. Khắc phục chênh 6 px của vùng bảng và sai số chia phần lẻ. Đã kiểm tra cả 9 trang. Hai danh mục khớp 600/600 số đo chiều rộng trên QA, kể cả màn hình cao. [Biên bản](test-reports/2026-12-21-ct16-18-column-widths.md).

## 21/12/2026 · CT-16 đến CT-18 · Thanh trên và vùng nhập hợp đồng

Đã đăng nhập Chrome, đo 9 trang trên production `6cf898e` và Trial ở 23 trạng thái mỗi trang. Đã sửa ô tìm kiếm, nhóm nút nhanh, vùng ghép cột và bảng lịch sử, chi tiết. Bản QA đã qua 207 phép đo bố cục và 90 phép kiểm tra thanh trên. Xem [biên bản](test-reports/2026-12-21-ct16-18-topbar.md).

## 21/12/2026 · CT-16 đến CT-18 · Thanh bên cố định và chiều rộng danh mục

Thay thế hai ngoại lệ của bản 9566077 theo yêu cầu. Thanh bên 230 px giữ nguyên cả ở 390 px. Bảng dùng chiều rộng khả dụng theo trạng thái thanh cuộn. Đã đối chiếu 9 trang × 23 trạng thái trên Chrome với Trial và QA. [Biên bản](test-reports/2026-12-21-ct16-18-sidebar.md).

## 20/12/2026 · CT-16 đến CT-18 · Đổi chiều rộng khi trang đang mở

Đã đối chiếu Trial và production, sửa giới hạn cột sau khi thu phóng, thanh bên tablet, menu điện thoại và vùng ánh xạ. Giữ menu thu gọn dưới 701 px. Đã thử trên QA bằng dữ liệu tách biệt, kiểm tra hồi quy menu và biểu mẫu. [Biên bản](test-reports/2026-12-20-ct16-18-resize.md).

## 20/12/2026 · CT-16 đến CT-18 · Chín màn hình hợp đồng ở bốn kích thước

Đối chiếu Chrome trên Trial, production và QA. Đã chỉnh Cập nhật ở Cài đặt chung, điều chỉnh độ rộng bảng theo khung và thanh nút Import trên điện thoại. Giữ số dòng thực và menu thu gọn. [Biên bản 36 cặp màn hình](test-reports/2026-12-20-ct16-18-responsive.md).

## 20/12/2026 · CT-16, CT-17 và CT-18 · Đối chiếu khi đã đăng nhập

Đã đo trên production và Trial. Hai dòng hướng dẫn và 10 độ rộng cột khớp. Đã điều chỉnh hộp thoại theo thanh cuộn, lề phải Số tiền và màu ô trống. Đã thử trên QA với 79 và 27 dòng, sau đó lọc còn một dòng. Giữ nguyên số dòng nhập thành công thực tế. [Biên bản](test-reports/2026-12-20-ct16-18-live.md).

## 20/12/2026 · CT-16, CT-17 và CT-18 · Hướng dẫn ngày và độ rộng cột

Đã đối chiếu Chrome HELIOSOFFICIAL trên Trial và QA tách biệt. Khớp hai dòng ngày, cột Từ khóa và Mô tả, 10 cột danh mục với 79/27 dòng và khi lọc còn một dòng. Đã kiểm tra số thành công thực tế 3/4 và 4/5. [Biên bản](test-reports/2026-12-20-ct16-18-dates.md).

## 20/12/2026 · CT-16 đến CT-18 · Nghiệm thu lại 9 màn hình và Excel

Chrome HELIOSOFFICIAL đã kiểm tra 9/9 trang production `9370622` và Trial, tải 2 cặp Excel. CSS tiếp theo căn lại bảng, nhãn và hộp nhập. Dùng cùng dữ liệu trên QA tách biệt và Trial 4009, 4010 để đo. [Biên bản](test-reports/2026-12-20-ct16-18-duplicates.md).

## 20/12/2026 · CT-16 đến CT-18 · Hậu kiểm 9 trang

Đã kiểm tra chín màn hình production 4146c60 và hai nhật ký lỗi trên Chrome HELIOSOFFICIAL. Điều chỉnh nhãn Hoạt động, viền và trạng thái chọn theo Trial. Xem [biên bản](test-reports/2026-12-20-ct16-18-production-review.md).

## 20/12/2026 · CT-16 · Chi tiết lịch sử cài đặt

Đã đối chiếu 6 dòng cũ và mới trong hai thẻ trên Chrome HELIOSOFFICIAL giữa Trial và QA, kiểm tra lọc và Escape trở lại danh sách. Production chưa có thay đổi chính sách. Xem [biên bản chín màn hình](test-reports/2026-12-20-ct16-18-production-review.md).

## 20/12/2026 · CT-16, CT-17, CT-18 · Chrome HELIOSOFFICIAL

Đã đối chiếu 9 màn hình production với Trial, gồm cấu hình, 2 danh mục, nhập, lịch sử và chi tiết. Chỉnh công tắc, cột, dòng mặc định, bỏ dòng, ánh xạ cột, báo lỗi và bỏ qua. Đã thử 390 px trong QA, so sánh Excel, kiểm thử phân quyền, hủy duyệt và đồng bộ kiểm tra trùng với thành phần lương. [Chi tiết](test-reports/2026-12-20-ct16-18-production-review.md).

## 20/12/2026 · CT-16, CT-17, CT-18 · Đã phát hành ecfac4c

Đã xác nhận web, API và worker chạy ecfac4c, hai migration khớp checksum, bản sao lưu đọc được và không có dữ liệu QA trên production. Đã tắt cả bốn bản ghi QA trên Trial. Chrome HELIOSOFFICIAL chuyển về đăng nhập, cần xác minh giao diện production sau đăng nhập. [Hậu kiểm](test-reports/2026-12-20-ct16-18-contract-settings.md).

## 20/12/2026 · CT-16, CT-17, CT-18 · Cài đặt hợp đồng lao động

Đã thêm Cài đặt chung, Loại phụ cấp, Hình thức lương cùng sáu trang nhập Excel, lịch sử và chi tiết. Dùng mã hợp đồng theo cấu hình và quy trình duyệt cho tạo, sửa, gia hạn. Giới hạn truy cập lương theo hợp đồng, kiểm tra hiệu lực nguồn khi tính lương. Mặc định giữ hành vi hiện tại cho đến khi lưu chính sách. Đã đối chiếu Chrome HELIOSOFFICIAL với 1Office Trial và chạy kiểm thử PostgreSQL tách biệt. Chi tiết gồm phạm vi quyền, cách xử lý dữ liệu trùng và số đo UI trong [báo cáo CT-16 đến CT-18](test-reports/2026-12-20-ct16-18-contract-settings.md).

## 20/12/2026 · HR-04 · Ngạch bậc lương trên Chrome HELIOSOFFICIAL

Mở lại danh sách, tạo mới, tạo nhanh vị trí, import, lịch sử và chi tiết thiếu ID trên production df38611. So Excel trống được 14/14 tiêu đề. Đo bố cục với Trial và kiểm chứng bản chỉnh cuộn, ký hiệu phần trăm, thanh công cụ và độ rộng cột trên QA tách biệt. [Kết quả từng trang](test-reports/2026-12-20-hr04-production-review.md).

## 20/12/2026 · HR-04, HR-10, CT-03, CT-05 · Đối chiếu Ngạch bậc lương

Đã mở lại bốn trang production trên Chrome HELIOSOFFICIAL. Đối chiếu với 1Office Trial, sửa điều hướng, tạo nhanh vị trí, đổi loại và cách sinh bậc, ánh xạ Excel, lịch sử, chi tiết, nhập lương theo vị trí và kiểm tra ngày áp dụng. Dùng bộ dữ liệu tách biệt, chi tiết trong [báo cáo kiểm thử](test-reports/2026-12-20-hr04-production-review.md).

## 20/12/2026 · HR-04 · Đối chiếu tệp xuất thực tế

Trial xuất toàn bộ danh mục khi chọn một dòng. Đã cập nhật nút Export và tải tệp thực tế từ danh sách cùng trang chi tiết import Helios trên Chrome. Mỗi tệp khớp 98/98 ô so với phần QA tương ứng của Trial, cả giá trị và định dạng được kiểm tra. Chi tiết trong [báo cáo](test-reports/2026-12-20-hr04-grade-settings.md).

## 20/12/2026 · HR-04, CT-02, CT-03, CT-05 · Ngạch bậc lương

Đã mở danh sách, chọn dòng, menu chuột phải, tạo, chỉnh sửa, nhân bản, chuyển trạng thái, xác nhận xóa, Import, lịch sử, kết quả và chọn ngạch khi lập hợp đồng trên Chrome HELIOSOFFICIAL. Đối chiếu các lần nhập 4003–4006 trên Trial. QA lưu và mở lại đúng 3.700.000 đồng, không đổi khi tắt ngạch. 96 ô của lần nhập 6/6 trùng Trial. Tệp Excel Helios tải thực tế có 14 cột. Bổ sung kiểm tra quyền, chống ghi đè, bảo vệ liên kết hợp đồng và mã hóa chi tiết nhập. [Kết quả kiểm tra](test-reports/2026-12-20-hr04-grade-settings.md).

## 19/12/2026 · HR-04 · Đối chiếu 10 thẻ và hoàn thiện ba luồng sửa hồ sơ

- Đã kiểm tra từng thẻ trên production trước phát hành. Đã dùng Chrome HELIOSOFFICIAL đối chiếu Trial với QA local. Đọc QR hoặc OCR trên thiết bị, sửa hay bỏ kết quả từng trường rồi mới điền vào bản nháp. Địa chỉ có nhiều điểm đến cần người dùng chọn.
- Bổ sung Cài đặt nhân sự → Hợp đồng lao động → Ngạch bậc lương. Hỗ trợ mức cố định, dải và hệ số. Chọn theo vị trí và lưu bậc theo kỳ. Giữ phiên bản lịch sử, kiểm tra quyền, mã hóa tiền và ghi nhật ký. Đã thử quyền riêng cho lương và thông tin nhạy cảm.
- Đã lưu và mở lại ảnh, địa chỉ và bậc thử. Chi tiết về [đối chiếu, kết quả và giới hạn](test-reports/2026-12-19-hr04-ocr-grades.md).

## 19/12/2026 · HR-04 · Đối chiếu bổ sung với 1Office Trial

- Từ danh sách mở trang sửa riêng, đổi ảnh đại diện, tra địa chỉ và nơi cấp, kiểm tra dữ liệu từ QR trước khi điền, gắn tệp vào từng mặt giấy tờ và từng dòng chứng chỉ. Thân nhân có ba địa chỉ riêng. Đơn vị ban hành có danh mục và chức năng thêm theo quyền.
- Cập nhật kỳ lương nhập tay theo phiên bản. Phân biệt xóa một khoản để kế thừa kỳ trước với nhập 0 để dừng khoản đó. Giữ nguyên nguồn quyết định, hợp đồng và phụ lục. Sửa, dời hoặc tách kỳ lương không tự lấp khoảng trống giữa hai đợt làm việc.
- Dùng Chrome HELIOSOFFICIAL mở mẫu Trial và local. Đã lưu và mở lại hồ sơ thử, kiểm tra thao tác hủy, tệp nhiều dòng, cuộn và đổi thẻ. Đạt 2.238 kiểm thử API, 123 tích hợp, 165 giao diện và chính sách. Build và kiểm tra kiểu thành công. Lint còn 89 cảnh báo toàn dự án, không lỗi. Xem [chi tiết và điểm chưa tương đương](test-reports/2026-12-19-hr04-parity.md).

## 19/12/2026 · HR-04 · Sửa hồ sơ từ danh sách trên trang riêng

- Trên Chrome HELIOSOFFICIAL, mở 1Office Trial từ menu chuột phải của nhân sự QA. Đã xem đủ mười thẻ và thao tác thêm dòng liên quan, chuyển thẻ, bỏ trống họ tên, đóng thông báo, nhập lại tên gốc, lưu và hủy. Trial mở trang chi tiết sau khi lưu và giữ điều kiện tìm kiếm khi hủy.
- Trên Chrome cùng hồ sơ ở local 3150, bút chì và menu Sửa đi đến `/apps/personnel-profile-profile/edit?ID=…&app_ctx=list`. Đối chiếu mười thẻ, chức năng thu gọn, trường bắt buộc, lựa chọn vị trí, tiếp nhận, thôi việc theo trạng thái, chọn công việc theo quyền, thư viện cloud và cuộn đến nhóm HR-35. Đã thử lưu mã hồ sơ, ô Ảnh 3×4 và giờ làm HR-35, mở lại qua danh sách rồi khôi phục các giá trị ban đầu trên nhân sự QA. Kiểm tra Hủy không ghi thay đổi. Trang chi tiết sau lưu dùng tuyến hiện có của Helios.
- Máy chủ tải bản chỉnh sửa theo phạm vi quản lý nhân sự và kiểm tra lại khi ghi. Chỉ cập nhật trường đã đổi. Giữ nguyên chức danh thủ công nếu các liên kết công việc không đổi. Dữ liệu ngân hàng kiểm tra phiên bản dưới khóa, giữ phân quyền dữ liệu nhạy cảm. Không có migration.
- Kiểm thử cục bộ đạt 2.200 ca API, 119 ca tích hợp, 149 ca web và chính sách. Kiểm tra backlog nghiêm ngặt và build API, web đạt. ESLint toàn dự án còn 89 cảnh báo, không lỗi.
- Giới hạn so với Trial gồm danh mục theo cấu hình Helios, nhập địa chỉ dạng chữ và ảnh đại diện bằng đường dẫn. Thân nhân chưa có địa chỉ và ảnh riêng. Ảnh giấy tờ và tệp chứng chỉ lưu chung theo nhóm tài liệu. Lương giữ lịch sử và hỗ trợ thêm mức mới theo quyền. Các API con và tài liệu lưu tuần tự, khi đã ghi một phần sẽ báo và yêu cầu tải lại để tránh ghi trùng. Chưa thử phát sinh lương, thay tài khoản, xóa hồ sơ con hay tải giấy tờ thật trên production.

## 19/12/2026 · HR-35, HR-03, HR-04 · Trường tùy biến khi tạo và sửa hồ sơ

**Production trước khi sửa** · Dùng trình duyệt trong ứng dụng đã đăng nhập. Tạo hồ sơ thử QAHR351912A, không cấp tài khoản. Tạo với hai quản lý QA, hai dòng kết quả kèm hai người khám và 44 giờ. Tải lại, đối chiếu từng giá trị. Sửa qua bút chì ở phần Trường tùy chỉnh, bỏ một quản lý, đổi hai kết quả, thay người khám ở dòng hai và đổi sang 48 giờ. Sau khi lưu, tải lại rồi mở từ liên kết danh sách đều đúng. Thử sửa lần nữa rồi Hủy bỏ, giá trị vẫn giữ nguyên. Hộp sửa từ danh sách thiếu nhóm trường. Cửa sổ 1280 × 480 không cuộn tới cuối khi sửa qua bút chì. Cột thao tác chiếm 180 px gây tràn ngang.

**Mẫu 1Office Trial trên Chrome HELIOSOFFICIAL** · Đã mở thêm mới và Sửa từ danh sách với hồ sơ QA 13147, xem cả chi tiết và hủy bản nháp. Nhóm Trường tùy biến ở cuối Sơ yếu lý lịch sau Ghi chú. So sánh theo kiểu dữ liệu vì hai hệ thống định nghĩa khác nhau. Trial dùng Quản lý gián tiếp, Phân loại giảng viên và bảng sức khỏe ba cột. Helios giữ tên và cấu hình hai cột Kết quả, Người khám. Đối chiếu ô tìm người 550 × 48, lựa chọn một dòng mỗi mục 40 px, tiêu đề cột 12 px, ô bảng 280 × 48 và nút thêm tròn 24 px.

**Bản sửa local** · Dùng chung bộ nhập trong tạo mới, sửa từ danh sách và sửa riêng trên chi tiết. Có sẵn một dòng trống, loại dòng trống khi gửi, tìm và chọn người bằng bàn phím. Thân hộp thoại cuộn riêng với nút hành động. Giữ hộp sửa nhanh sẵn có của Helios khi vào từ danh sách, Trial mở trang sửa riêng. Cập nhật theo phần đã đổi, kiểm tra quyền đối với phòng ban cũ và mới, phiên bản, mã hóa và ghi nhật ký trong cùng giao dịch. Không đổi cấu trúc cơ sở dữ liệu.

**Kiểm tra** · Chrome cùng hồ sơ trên localhost:3150 dùng API local, chọn hai người, Enter chọn người khám, thêm và bỏ dòng đầu, thu gọn và mở lại, sửa và hủy trên QA HR35 Người 002 rồi mở lại 48 giờ. Bản thử tách riêng dùng đúng thành phần giao diện với dữ liệu giả lập hai dòng. Tại 1280 × 480, vùng cuộn chi tiết đi từ 0 đến 62 px, sửa từ danh sách từ 0 đến 1247 px rồi trở về 0. Chạm được 48 giờ và nút lưu ở cuối. Tại 390 × 620, phần chi tiết cuộn 155 px, không tràn ngang. PostgreSQL tách riêng với dữ liệu giả xác nhận sửa riêng và sửa kèm thông tin chung, hoàn tác toàn bộ khi phiên bản cũ hoặc trùng mã. Đã dọn DB thử. Đạt 2184 kiểm thử API, 119 kiểm thử tích hợp, 138 kiểm thử giao diện và chính sách, ESLint tệp liên quan, kiểm tra kiểu, build web và audit tính năng.

## 18/12/2026 · HR-24 · Chọn trình độ ở Quá trình học tập

Trên 1Office Trial, Chrome HELIOSOFFICIAL, mục Trình độ học vấn nằm giữa Chuyên ngành và Nơi đào tạo. Đã mở và chọn Đại học, không lưu. Trên Helios, sau khi có danh mục, cả local và production đặt menu ngoài màn hình. Ở chiều cao 847 px, lựa chọn đầu tiên bắt đầu tại 858 px, bấm không ghi giá trị.

Đã sử dụng khung trường sẵn có của form tạo hồ sơ để đặt menu theo ô. Người không có quyền quản lý toàn công ty nhận các mục hoạt động mà không có thuộc tính active. Bộ chọn vẫn nhận các mục này và bỏ mục có active bằng false. Chrome local đã chọn lần lượt cả bốn mức, kiểm tra tọa độ và tên hiển thị. Đạt 131 kiểm thử giao diện, kiểm tra kiểu và lint các tệp thay đổi.

## 18/12/2026 · AT-71 · Mở lại bảng chấm công gần nhất

- Chrome HELIOSOFFICIAL, quản trị 1Office Trial. Chọn lần lượt bảng 552, 65, 127. Mở link chung ở thẻ mới hoặc từ Dashboard đều về bảng vừa xem. Đã trả lựa chọn về 552. Mục đầu trong Xem theo có view_id=1, liên kết đến cấu hình ID=1, có Sửa, Nhân bản và hoạt động do Hệ thống tạo.
- Trước khi sửa, Helios production tách bảng toàn công ty viết cứng và mẫu đã cấu hình. Bản local dùng cùng báo cáo theo mẫu ở cả link chung và link có mã. Xem theo tìm theo tên không dấu, lọc theo tháng, quyền và trạng thái trên toàn bộ danh sách. Tên bảng trong thẻ Chi tiết mở cấu hình. Chỉ ghi mã bảng vào UserPreference của tài khoản sau khi hiển thị báo cáo. Mở cấu hình, tải trước liên kết và quản lý kỳ tháng không ghi lựa chọn.
- Khi không còn lựa chọn hợp lệ, ưu tiên mẫu hệ thống, sau đó mẫu có tên Bảng công toàn bộ công ty, rồi mẫu hợp lệ tạo sớm nhất. Nếu không có bảng hợp lệ, hiển thị trạng thái trống. Chỉ khi cơ sở dữ liệu chưa có bất kỳ mẫu nào, API mới tạo một mẫu áp dụng từ 01/01/2020 và ghi lịch sử. Quản trị hệ thống có thể sửa và cấp quyền xem theo quy tắc mẫu hiện hành. Không sửa chu kỳ, công thức hay quyền của bảng đã tạo.
- Chrome cùng hồ sơ, quản trị local 3150/4150. Xem theo chỉ có hai mẫu QA. Tìm “da sua” ra đúng một mẫu. Đổi từ mẫu công ăn sang mẫu đã sửa, mở lại /user/attendance/timesheet?tab=detail&page=1 trong thẻ mới và kiểm tra tên, liên kết cấu hình. Vào Quản lý kỳ công tháng rồi bấm Chấm công ở menu trái vẫn đúng mẫu. Đổi lại mẫu ban đầu, tải URL chung vẫn đúng. Giữ riêng thao tác xác nhận, phản hồi, chốt tháng, lọc phòng ban của Helios ở view=period. Không chốt hoặc ghi dữ liệu chấm công khi thử.
- PostgreSQL tạm với bốn lượt khởi tạo đồng thời chỉ sinh một mẫu, một bản ghi lịch sử. Thử đổi tên, ngừng sử dụng và khởi động lại. Trên QA đã thử ẩn lần lượt hai mẫu trong giao dịch hoàn tác, kiểm tra chọn lại, trạng thái trống và khôi phục dữ liệu. Hai tài khoản, hơn 50 mẫu và thời gian hiệu lực được kiểm tra ở mức dịch vụ. Đạt 1.062 kiểm thử API về chấm công, lương, xác thực và phạm vi dữ liệu, bao gồm 455 kiểm thử mẫu bảng công. Đạt 130 kiểm thử chính sách giao diện. TypeScript API và web, ESLint các tệp sửa và kiểm tra tính năng nghiêm ngặt đạt. Dùng cơ chế triển khai từ main của CORE-31.
- GitNexus đánh dấu CRITICAL trên 18 tệp. Khi tách kiểm thử, còn 34 luồng từ hai trang chấm công và danh sách mẫu. Đã rà soát cả 34 luồng và chạy bộ kiểm thử mở rộng. Không sửa hàm phân quyền dùng chung, quy tắc tính chu kỳ, mã tính lương hoặc quy trình phê duyệt.

## 18/12/2026 · HR-01, HR-02, HR-03 · Vị trí và chức danh khi danh mục thiếu

Chrome HELIOSOFFICIAL trên PostgreSQL tách biệt. Tạo hồ sơ Thử việc với vị trí, chức danh và cấp bậc khác nhau. Tìm lại từ danh sách, mở Công việc & Hợp đồng, sửa riêng tên rồi kiểm tra lại. Dữ liệu giữ đúng cả ba trường. Tạo thêm với riêng chức danh, riêng vị trí và tên công việc tự nhập. Thử bỏ trống tên khi cả hai danh mục không có lựa chọn, form giữ dữ liệu và báo đúng trường.

Trước khi sửa, danh sách lặp tên chức danh sang vị trí khi không chọn vị trí. Sau sửa, danh sách, thẻ tổng quan và chi tiết không lặp giá trị. Tệp CSV nhân sự sử dụng cùng cách lấy nhãn. Đã kiểm tra TypeScript và 130 ca kiểm thử giao diện.

## 18/12/2026 · HR-01 đến HR-04 · Tạo và mở lại hồ sơ

Chrome HELIOSOFFICIAL, quản trị trên local 3150 và production bba0f1a. Đã kiểm tra Tạo nhanh → Hồ sơ nhân sự, lưu một hồ sơ QA mỗi bên, tìm theo mã rồi mở lại từ danh sách. Đúng ID, phòng, vị trí, chức danh và ngày vào. Đã kiểm tra quá trình tiếp nhận và nhật ký tạo. Không cấp tài khoản, không lập hợp đồng hoặc nhập lương. Local có thêm danh mục trình độ và ba trường tự định nghĩa, production chưa cấu hình. Đã mở danh sách, hồ sơ và form thêm trên 1Office Trial để so sánh nhãn.

Bản sửa tách loại lao động và cấp bậc khỏi giá trị mặc định sai. Bảng phân trang chỉ lấy ba trường bổ sung trong phạm vi quản lý nhân sự. Hồ sơ chưa có tài khoản không hiện ngày tạo tài khoản. Dashboard và cảnh báo thử việc nhận cả mã probation. Đã thử lại ở local bằng Chrome, chuyển thẻ giữ lựa chọn Thử việc. Kiểm tra tự động đạt 91 ca API nhân sự, 6 ca API hồ sơ cá nhân và 129 ca kiểm thử giao diện.

## 18/12/2026 · HR-03 · Tạo hồ sơ khi thiếu danh mục công việc

Chrome HELIOSOFFICIAL với quyền quản trị trên Trial và Helios. Ở thẻ Hợp đồng của Trial, Vị trí và Chức vụ đều không có dấu bắt buộc. Trên Helios QA đã tái hiện `Missing positionId` trước khi sửa. Sau khi sửa, nếu có một danh mục thì lưu được với riêng vị trí hoặc chức danh. Nếu cả hai trống, Helios cho nhập Tên công việc để đáp ứng yêu cầu tên hiển thị của API. Phòng ban vẫn bắt buộc theo phạm vi quyền hiện hành.

Đã thử cả bốn đường dẫn tạo bằng Chrome với PostgreSQL và Keycloak riêng. Mở lại hồ sơ và kiểm tra ID cùng tên công việc trong database. Đã thử không có phòng ban, thiếu tên công việc, tên một ký tự, cả hai danh mục hoạt động và danh mục ngừng sử dụng giữa lúc nhập. Tải lại danh sách giữ mã, họ tên và lựa chọn còn hợp lệ khi thứ tự đổi. Đã chạy 123 bài chính sách giao diện, kiểm tra TypeScript, ESLint và audit nghiêm ngặt.

## 18/12/2026 · AT-70 · Tìm và chọn công thức chấm công

Đã kiểm tra lại trên Chrome ở Ca → Công thức → Tiền phạt đi muộn. Mở lại danh sách thấy nền xám, chữ cam và viền ô tìm kiếm, không còn vạch cam bên trái lựa chọn.

Chrome HELIOSOFFICIAL, Trial và Helios cục bộ 3150, vai trò Admin. Đã kiểm tra 27 mục Ca, 62 Ngày, 5 Làm thêm và 81 Tháng trên Trial. Tìm không dấu “di muon” trả cùng 4 kết quả. Helios hỗ trợ thêm tìm theo mã. Đã thử cả 8 gợi ý thay đổi, xóa, hủy, chuyển bảng, thêm dòng, chọn chuột và bàn phím. Giữ số 0 ở SHIFTS!WORKHOUR_DAY là đại lượng riêng của Helios. Không lưu mẫu thử hoặc thay đổi dữ liệu production. [Biên bản AT-70](test-reports/2026-12-18-at70-formula-picker.md).

## 18/12/2026 · AT-69 · Ghi chú tiêu đề file tính công

Đối chiếu hai mẫu do người dùng cung cấp. Trên 7 sheet ngang, 1Office có 297 ghi chú mã và địa chỉ tuyệt đối, Helios trước đây có 0. Bộ xuất nay dùng cùng tên và vùng với công thức Excel, kể cả khi hai tiêu đề trùng chữ, cột do người dùng đặt tên hoặc bảng chưa có dữ liệu. Giữ nguyên MONTH.

Xuất trước và sau với cùng dữ liệu giả lập 31 ngày, 26 ca. Kiểm tra XML và đọc lại bằng ExcelJS. Đủ 282/282 ghi chú trên các cột của bộ dữ liệu thử, giữ nguyên 4.412 ô, 2.508 công thức và 541 vùng tên. Đạt 2.143 kiểm thử API, typecheck, biên dịch, lint hai tệp và kiểm tra sức khỏe API cục bộ 4150. Không sửa UI. Chưa thử rê chuột trong Microsoft Excel hay triển khai production.

## 17/12/2026 · AT-32, AT-34, AT-35, AT-37, AT-38, AT-39 · Nhập từng dòng và xuất báo cáo

[Biên bản Chrome và Excel](test-reports/2026-12-17-at32-39-mixed-imports.md). Đã đối chiếu lô Trial 3998–4002. Phép QA 13165 đã trả về tồn 1, phép năm 0. Sửa chi tiết và file lỗi máy, nhập phép hỗn hợp, thông báo bốn form, tên 10 file và định dạng giờ theo phòng. Không thay schema. Tách biệt dữ liệu QA và kiểm tra quyền ở service. Kiểm thử trên bản sạch 2012 API, 119 e2e, 111 web, 25 deploy, lint 87 cảnh báo không lỗi, typecheck, audit strict, build và webpack đạt. Trước phát hành Chrome HELIOSOFFICIAL đọc đủ 33/33 trang. Giữ partial với phạm vi còn mở ghi trong biên bản. Xác minh SHA và kiểm tra lại 33 trang khi VPS chuyển bản.

## 17/12/2026 14h51 · AT-32, AT-34, AT-35, AT-37, AT-38, AT-39 · Hậu kiểm production

[Commit b2852ab](https://github.com/dinhdungweb/helios-office/commit/b2852ab0935d5e422830c1028ad87f9c3acb32b4) trên main, [biên bản đối chiếu](test-reports/2026-12-17-at32-39-import-filters.md). VPS160 có bản sao lưu, áp dụng 20261217142700_at38_import_blank_options, DEPLOY_OK 14h48m56, web, API, worker cùng SHA. BUILD_ID 5WYcQLN9Vu9PIN3fSvrkp. Có 1 mẫu /login trả 502 lúc 14h48m45, mẫu kế tiếp 14h49m10 và 14h50m57 trả 200. Health 200, DB, Redis, worker up. GitHub Actions 50001472503 bị khóa thanh toán. Kiểm thử riêng 2009 API, 119 e2e, 109 web, 25 deploy, typecheck, hai bản dựng và audit strict đạt. Lint 87 cảnh báo, 0 lỗi.

Đã kiểm tra Chrome HELIOSOFFICIAL sau phát hành 33/33 đúng URL, có nội dung, không lỗi tải, không tràn ngang trang. Không đổi số cột tiêu đề đầu so với lượt trước. Tìm kiếm trên cả 4 form. Chiều rộng trường và cột 410/132, bắt buộc 53 px, thường 48 px. Giữ số 9 khi mở đóng nhóm trên form nhập ca. Bốn màn công ăn đều có Cài đặt và Export với quản trị. Mở 10 bộ lọc, 10 nút Export, thứ tự danh sách khớp. Chọn 2 phòng rồi bỏ về 1 và 0, hủy đổi tháng 11 về 12/2026. Không nhập dữ liệu trên production. Trang 22, 26, 33 trống. Đã xóa QASHIFT58 khỏi Trial sau khi được phép, còn 42 ca.

QA bổ sung trên schema mới. AT-32 một máy mới tạm dừng, một mã trùng, file lỗi 2 hàng 7 cột đúng mã trùng. AT-37 lọc theo phòng đạt 6/6 mở và 6/6 chốt, từ chối sau thu hồi. AT-39 từ chối 10 báo cáo trước cấp, 36 tình huống cá nhân, nhóm quyền, phòng và vị trí trên 9 báo cáo có cấu hình đều giới hạn dữ liệu, từ chối sửa và chặn sau thu hồi. AT-34/35 khi ưu tiên quy tắc phòng và chốt ngày 15, duyệt nghỉ 10/11–08/12 (29 ngày) so với hủy đều tổng tồn 15, kéo đến 09/12 (30 ngày) còn 13,9, phép năm 11 thay vì 12, thâm niên 0,9 thay vì 1, ứng 2. Đặt quy tắc chung trước cho kết quả khác. Không khẳng định đã đo 30 ngày hay nhóm có quyền dương trên Trial. Chờ dữ liệu đối soát tháng HR và máy thật.

## 17/12/2026 14h30 · AT-32, AT-34, AT-35, AT-37, AT-38, AT-39

[Biên bản nhập Excel và bộ lọc](test-reports/2026-12-17-at32-39-import-filters.md). Đã mở 33/33 trang sau đăng nhập trên 1721936. Chrome HELIOSOFFICIAL kiểm tra bốn form import, nhóm cài đặt, điều kiện hiện Cài đặt công ăn và mười bộ lọc báo cáo. Đã dọn QASHIFT58 sau khi so với Trial, khớp 32 cột danh sách, 11 ô chi tiết, 37 giá trị xuất. Công ăn QA khớp 333 ô với mẫu 552 trên ba tệp. Hai cột mới trong Shift cho phép null, không sửa các ca trước đây. Chưa kết luận toàn bộ quyền theo nhóm, trường hợp nghỉ dài hạn, chốt thực và dữ liệu máy thật. Kiểm tra phiên bản VPS và 33 trang sau phát hành.

## 17/12/2026 13h48 · VPS160 phát hành 1721936

[Commit 1721936](https://github.com/dinhdungweb/helios-office/commit/1721936fa5eb49eb93683e41606880bdb0b76591) trên main. DEPLOY_OK 13h48m26, web, API, worker cùng SHA, BUILD_ID CRPVIJJhY9gppNr3ke7r7, có bản sao lưu, health 200 với DB, Redis và worker up. CI GitHub [49992539238](https://github.com/dinhdungweb/helios-office/actions/runs/49992539238) bị chặn do thanh toán. Kiểm thử từ cây sạch đạt 2.008 API, 119 e2e, 107 web, 25 triển khai, build và audit strict qua, lint 0 lỗi 87 cảnh báo. Kiểm tra lại typecheck web, lint và Webpack sau cập nhật CSS cuối. Không có migration. GitNexus detect-changes báo critical, rà diff 24 file với origin/main. Nhánh main cục bộ cũ.

[Biên bản](test-reports/2026-12-17-at32-39-filters.md). QA bổ sung sau push cho AT-37, người thuộc phòng có 6/6 ca lọc kỳ mở, 6/6 kỳ đã chốt, mất quyền thì không mở lại được. AT-39 QA từ chối 10 báo cáo trước cấp. Thử 9 báo cáo hỗ trợ chỉ định qua cá nhân, nhóm quyền, phòng, cặp vị trí tại phòng. 36/36 trả đúng người, chặn sửa và từ chối sau thu hồi. Với nhóm đọc, Chrome hiện 9 mục, không hiện nút Người xem, 9 Excel có đúng dữ liệu trong phạm vi. Báo cáo tổng giờ làm thêm không hỗ trợ chỉ định riêng. Trial mở 10 trang, dùng 545 tháng 10 để kiểm tra 3/13/4 dòng đi muộn, về sớm, tổng hợp. Tên và thứ tự 10 cột khớp từng bảng. Hai chốt QA đã được dọn ở lần trước, xác nhận lại lịch sử phép 13165 còn 0 ngày sửa.

Sau phát hành kiểm tra chưa xác thực 33/33 đường dẫn trả 307 tới đăng nhập, dùng mã thử emp-007 cho đường dẫn động. Đây chỉ là kiểm tra chặn truy cập. HELIOSOFFICIAL vào Báo cáo chuyển về login. Chờ đăng nhập để kiểm tra lại [33 trang](test-reports/2026-12-17-at32-39-production33.md) trong Chrome, dùng hồ sơ có sẵn trong danh sách phép. Không dùng số liệu nghiệm thu phiên bản trước thay cho lần này. Không thay đổi dữ liệu nghiệp vụ production.

## 17/12/2026 · AT-32, AT-34, AT-35, AT-37, AT-38, AT-39 · Công ăn và tùy chỉnh file export

[Biên bản đối chiếu Chrome](test-reports/2026-12-17-at32-39-filters.md). Kiểm tra trên Trial và Helios QA cùng hồ sơ HELIOSOFFICIAL. Sửa ba bảng máy, hộp Sửa phép, giải thích chính sách, liên kết và lọc công ăn trước phân trang, nút lịch tự động, nhóm người xem và tùy chỉnh File export. QA 13165 đã trả lại Phép năm 0. Thử chuyển phòng trong QA, lưu và đặt lại menu theo tài khoản. Không có migration. Giữ partial vì chưa xác nhận được quyền dương trên Trial với tài khoản chỉ thuộc phòng QA và chưa kiểm đủ biến thể phát sinh. Xem chi tiết phạm vi và sai khác tại biên bản.

## 17/12/2026 12h38 · Hậu kiểm AT-32, AT-34, AT-35, AT-37, AT-38, AT-39

[Biên bản đối chiếu Trial và QA](test-reports/2026-12-17-at32-39-punches.md). [756049c](https://github.com/dinhdungweb/helios-office/commit/756049c941932eb1fbf14bc48b9af2fe0341ca98) gồm b55e3f4. VPS160 DEPLOY_OK lúc 12h37m05, web, API và worker cùng SHA. Build VgB162wF06rllgiRLutkL. Health 200 hai lần, DB, Redis, worker hoạt động, chưa đăng nhập API nhân sự trả 401 và báo cáo trả 307. GitHub Actions bị khóa thanh toán. Máy cục bộ và VPS đều đạt 2.006 API, 119 tích hợp, 107 web, 25 kiểm thử triển khai, audit strict, build, typecheck và lint. Cục bộ 87 cảnh báo, không lỗi.

Bộ triển khai tự động từ chối DROP NOT NULL trên Shift.overtimeOnShiftDate. Chạy một lần có khóa triển khai và kiểm tra đúng SHA, đúng một migration 20261217112500_at38_optional_overtime_date với SHA256 3d69f91d69ae8bd611520f8f14e8db2ae059a0b89dcf36be9b87ed094fb83bd2. Lần thử đầu bị bước dọn container của timer dừng trước khi áp migration. Đã tạm dừng timer lúc chạy lại, xác nhận tự bật sau khi xong. Không thay đổi tập tin điều khiển VPS. Backup 715270 byte, Prisma hoàn tất, boolean nullable mặc định false, hai ca hiện có đều giữ false. Không chạy tính lại hay nhập dữ liệu nghiệp vụ production.

Chrome HELIOSOFFICIAL trước và sau chuyển bản đều đạt [33/33 URL](test-reports/2026-12-17-at32-39-production33.md) theo đường dẫn cuối, nội dung, không lỗi tải hoặc tràn ngang toàn trang, không mất cột đầu bảng và nút xuất. 10/10 báo cáo có Export. Đi muộn, Về sớm, Tổng hợp thêm ba liên kết ở cột họ tên, phòng ban, vị trí. Thử cả 6 lượt lọc phòng và vị trí, đúng ID, Đi muộn và Tổng hợp 3 → 2 → 3 khi quay lại, Về sớm 6 → 6 → 6. Xác minh đích liên kết hồ sơ, không mở hồ sơ thật để kiểm thử. Chưa đủ bằng chứng đóng sáu mục, còn máy thật, tháng HR đã chốt, các biến thể quyền nhóm trực tiếp trên Trial và những giới hạn trong biên bản.

## 17/12/2026 · AT-39 · Điều hướng từ báo cáo

Chrome HELIOSOFFICIAL đối chiếu Trial mẫu 545 và Helios QA. [Biên bản](test-reports/2026-12-17-at32-39-punches.md). Bổ sung liên kết ba cột đi muộn, về sớm và tổng hợp. Thử từng bộ lọc, quay lại và đọc ba file sau lọc. Không đổi quyền, cách tính hay cột xuất Excel. Giữ partial. GitHub Actions báo khóa thanh toán với b55e3f4, kiểm thử cục bộ và theo dõi VPS riêng.

## 17/12/2026 · AT-32, AT-34, AT-35, AT-37, AT-38, AT-39 · Thử chốt 553 và phép 13165

[Biên bản đối chiếu](test-reports/2026-12-17-at32-39-punches.md). Đã khôi phục cả số dư và chốt trên Trial. Thử phân quyền ở QA, trước phát hành mở đủ 33 trang production. Cập nhật máy, chính sách và số dư, ca, bảng ăn và báo cáo. Lưu ý migration cho phép ô ngày tính làm thêm trống, không sửa các giá trị đã lưu. Không tính lại dữ liệu production. Còn thiếu đối soát thiết bị, dữ liệu tháng HR đã chốt và các trường hợp nhóm trực tiếp trên Trial. Không đóng sáu mục.

## 17/12/2026 10h51 · Hậu kiểm AT-32, AT-34, AT-35, AT-37, AT-38, AT-39

[3906d2e](https://github.com/dinhdungweb/helios-office/commit/3906d2e624a4d8c14ccb0e91ee0494c6610f20a6) trên main. Web chuyển từ WLp2xlIwPGxl0jWv0wByn sang mT6JTA7qJrjLREtR1mWQV. Lúc 10h47m58 ghi nhận 502 và worker tạm ngừng, lúc 10h48m24 và 10h50m44 health cùng login 200, DB, Redis, worker hoạt động, API nhân sự không đăng nhập 401, báo cáo riêng 307. Typecheck, audit nghiêm ngặt, 1.996 API, 119 tích hợp, 106 web, 25 kiểm thử triển khai, build mặc định và Webpack đạt. Lint 87 cảnh báo. GitNexus detect-changes 22 tệp so với origin/main trước đẩy.

Chrome HELIOSOFFICIAL kiểm tra [33 URL](test-reports/2026-12-17-at32-39-production33.md) cả trước và sau phát hành. Mỗi lần 33/33 đúng đường dẫn, có nội dung, không lỗi trang hoặc tràn ngang toàn trang. Không ghi nghiệp vụ production. [Đối chiếu dữ liệu và quyền](test-reports/2026-12-17-at32-39-fractional.md).

- AT-32 lọc Đang đồng bộ trên production 0 máy, Đã đồng bộ 3 máy, bỏ lọc về 3. AT-34 có đủ 6 cột lịch sử. AT-35 so cấu hình thật, không thay chính sách. QA hoàn nguyên về 1 ngày, bản sửa cũ 409, chuyển phòng 404.
- AT-37 bảng ăn 38 cột, tổng tại cột 5, 3 lựa chọn xuất. AT-38 Nhân bản HC mở Tạo mới với mã HC, tên Hành chính, Escape đóng.
- AT-39 quản trị có 9 nút Người xem, mở rồi đóng. Đối chiếu lại 10/10 kỳ và nhóm thao tác chính. Các cột khớp trực tiếp ở thời gian làm việc, giờ làm phòng ban và tổng giờ làm thêm. Nghỉ phép 23 so với 12, vắng mặt 34 so với 6 do danh mục khác. Trial trống ở đi muộn, về sớm và tổng hợp. Production trống ở đơn làm thêm và làm thêm thực tế. Không xác nhận từng ô cho các trang đó. Helios QA cấp riêng một báo cáo theo phòng, XLSX đúng một người và 10 cột. Thu hồi sau chuyển phòng 403. Chưa đóng sáu mục.

## 17/12/2026 · AT-32, AT-34, AT-35, AT-37, AT-38, AT-39 · Quyền phòng và kết quả phép lẻ

[Biên bản Trial và Helios QA](test-reports/2026-12-17-at32-39-fractional.md). Chrome kiểm tra 33 trang production trước sửa. Trial QA 13155 đã về nhóm cũ và khóa, dự tính 0. Đã dọn ba bản ghi thử và đưa số dư về 1 ngày. Bổ sung trạng thái đồng bộ máy, lịch sử phép sửa trực tiếp theo chu kỳ, giữ mã khi nhân bản ca, popup xác nhận và giới hạn người xem báo cáo. Đối chiếu lại công chuẩn 2 ở mẫu công ăn 552. Chưa kiểm tra máy thật, tháng HR chốt và đủ các nhánh phân quyền theo nhóm trên Trial.

## 17/12/2026 09h45 · AT-32, AT-34, AT-35, AT-37, AT-38, AT-39 · Hậu kiểm 33/33

[03f5b97](https://github.com/dinhdungweb/helios-office/commit/03f5b97422dec55e30759e3247d5e8fb865ada8e) đã lên main. Web từ Z4Y_WjlAJK2m-QdFoFn6V sang WLp2xlIwPGxl0jWv0wByn. Lúc 09h43m03 thấy một phản hồi 502, 09h43m25 và 09h45m23 health và login 200, database, Redis, worker hoạt động. API nhân sự không đăng nhập 401. 1.991 API, 119 tích hợp, 106 web, 25 triển khai đạt. Hai bản dựng web đạt, kiểm tra kiểu, audit nghiêm ngặt đạt, lint 87 cảnh báo cũ.

Chrome HELIOSOFFICIAL hậu kiểm lại toàn bộ [33 màn hình](test-reports/2026-12-17-at32-39-production33.md), đúng URL, có nội dung, không lỗi hiển thị hoặc tràn ngang toàn trang. Không ghi dữ liệu nghiệp vụ production.

- AT-32 lọc trạng thái và bỏ lọc đủ ba máy. AT-34 tab lịch sử có sáu cột khớp Trial. AT-35 bốn mốc y từ trên xuống 92, 190, 300 và 295 cho nhãn đầu, tab, nhãn thời gian và nhãn tháng khớp Trial. QA chọn tháng 7 tự về tháng 6 Năm sau như Trial rồi bỏ bản nháp.
- AT-37 bốn tiêu đề bấm được, đảo Mã NV đúng 10/10 dòng. AT-38 đúng 32 tiêu đề, menu 240 × 138, thử chuột phải và Shift+F10, mở Sửa ca làm việc, Escape đóng. AT-39 10/10 có Export, 9 nút Người xem ở danh sách, mở và hủy. Thời gian làm việc 10 người còn 2 cùng phòng. Báo cáo nghỉ phép lọc vị trí rồi phòng ban còn 1 dòng, URL giữ cả hai điều kiện.
- Phạm vi còn mở theo biên bản, nhất là thiết bị và đối soát tháng thật, kết quả quyền tương đối, các trường hợp trống và ngưỡng Hiện tất cả. Giữ partial. Ghi chú sau phát hành được giữ tại máy để tránh kích hoạt lại triển khai chỉ vì cập nhật tài liệu.

## 17/12/2026 · AT-32, AT-34, AT-35, AT-37, AT-38, AT-39 · Đối chiếu 33 màn hình

Chrome HELIOSOFFICIAL, cả 33 đường dẫn production ở b536e83 và các màn hình tương ứng trên Trial đã mở. Chi tiết phạm vi, khác biệt và giới hạn trong [biên bản](test-reports/2026-12-17-at32-39-production33.md). Chỉ thao tác đọc ở production. QA riêng kiểm tra bộ lọc máy, lịch sử phép, nhãn thời gian áp dụng, sắp xếp trước khi chia trang và Excel 105 người, sửa ca tắt cùng liên kết lọc báo cáo. Chưa dùng thiết bị thật, chưa đối soát tháng HR và chưa nghiệm thu mọi vai trò.

## 17/12/2026 08h29 · AT-32, AT-34, AT-35, AT-37, AT-38, AT-39 · Sau triển khai

Main [b536e83](https://github.com/dinhdungweb/helios-office/commit/b536e8312a6a3149b6b8ff8ea4fa50daccf3e0cc) sau [f343b41](https://github.com/dinhdungweb/helios-office/commit/f343b413e0e940a3db59b207f8960249ae602bad). Bản dựng web mới Z4Y_WjlAJK2m-QdFoFn6V sau một lần 502 lúc 08h27. Từ 08h28, health/login 200, DB, Redis, worker hoạt động, API nhân sự 401 khi không đăng nhập. 32 URL tĩnh hoặc có tham số trả 307 về đăng nhập. Chưa kiểm tra bản mới với phiên đăng nhập hoặc đọc SHA trong container. Cần mở lại 32 URL và chi tiết phép từ liên kết nhân viên, tổng 33 màn hình, trên Chrome HELIOSOFFICIAL.

Bản sạch đã qua 1.982 unit API, 119 e2e, 106 web, 25 test triển khai, build mặc định và webpack, typecheck, lint 0 lỗi 87 cảnh báo, audit strict 0 lỗi 0 cảnh báo. Đã dừng các tiến trình QA dùng DB riêng. [Kết quả đối chiếu](test-reports/2026-12-17-at32-39-permissions.md). Các mục giữ partial cho tới khi có đủ bằng chứng, gồm ngưỡng Hiện tất cả, nhóm quyền dương trên Trial, thiết bị thực và tháng HR chốt.

## 17/12/2026 08h11 · AT-39 · Đối chiếu báo cáo theo phòng

[Biên bản và kết quả kiểm thử](test-reports/2026-12-17-at32-39-permissions.md). Đối chiếu đủ 10 trang chi tiết trên Trial và Helios QA. Báo cáo tổng giờ phòng 7596 khớp 110 ô Excel sau khi sửa thứ tự mã trước phân trang. Trường hợp 2.130 mã không trùng sau xuất. Ngưỡng 1.000 dòng cho nút Hiện tất cả là giả định, không giới hạn xuất Excel. Tài khoản QA chỉ đọc thấy 8/10 báo cáo, thử gọi chi tiết không được cấp quyền và sửa quyền trả 403.

Đợt đầu f343b41 lên main 07h54. VPS chuyển từ d6h_CDFE7VxUzd8BI287l sang sVPOYNGk4RKLPm-F3y5ix, gián đoạn 502 ngắn lúc 08h10. Health trở lại 200, DB, Redis, worker hoạt động. Cần hậu kiểm bản tiếp theo và kiểm tra 33 địa chỉ sau đăng nhập. Không đổi nhóm quyền thật trên production.

## 17/12/2026 · AT-32, AT-34, AT-35, AT-37, AT-38, AT-39 · Phạm vi dữ liệu

[Biên bản phân quyền và đối chiếu Trial](test-reports/2026-12-17-at32-39-permissions.md). BASIC 13155 bị từ chối cả 6 mục và báo cáo về sớm, đã khóa lại, dự tính tháng 0. Xóa đúng lịch 335 sau khi xuất. Helios đã sửa phạm vi đếm log, sửa phép, cấu hình, chuyển bảng công ăn, lọc lịch theo ngày và nhóm người xem báo cáo. QA 224 người xác nhận chỉ còn 1 khi chọn cùng phòng ban. Sau khi chuyển khỏi nhóm được cấp, chi tiết trả 403. Chrome QA xác nhận lưu từ danh sách và mở lại từ chi tiết. Migration mới chỉ thêm bảng AttendanceReportViewerGroup.

Cần hậu kiểm 33 đường dẫn sau khi phát hành. Cả hai hồ sơ Chrome đã chuyển về đăng nhập production trong lần kiểm tra trước phát hành. Chưa kiểm chứng các nhóm có quyền xem dương trên Trial, chưa đối soát thiết bị và tháng HR thật.

## 17/12/2026 07h00 · Hậu kiểm AT-32, AT-34, AT-35, AT-37, AT-38, AT-39

[5a8cd31](https://github.com/dinhdungweb/helios-office/commit/5a8cd31917f5b6453fa34ce8264ae24d0dde735c) trùng main. VPS chuyển sang d6h_CDFE7VxUzd8BI287l lúc 06h57. Lúc 07h00 health và login trả 200, DB, Redis và worker hoạt động. Khi chưa đăng nhập API nhân sự trả 401, trang báo cáo trả 307. GitHub Actions bị chặn do thanh toán. Kiểm tra qua web, chưa đọc SHA trong container.

Chrome production dùng hồ sơ Dương sau khi phiên HELIOSOFFICIAL hết hạn. Mở lại 33 địa chỉ khác nhau, đúng cả tham số, không gặp lỗi hiển thị thông báo tải hoặc chuyển về đăng nhập. Gồm 4 trang máy, 5 trang phép, 1 trang chính sách, 4 trang công ăn, 5 trang tự động, 3 trang ca, danh sách và 10 chi tiết báo cáo. Tất cả báo cáo chi tiết có Export. Đơn làm thêm và làm thêm thực tế không có kết quả trong kỳ 01–17/12. Bấm 11/12 trên cột Bắt đầu đặt bộ lọc startDate, còn 1/1 bản ghi. Bảng ca có 32 cột ở (575,127). Mở form rộng 850 px, thấy Check in trước và Check out sau, Hủy bỏ đóng form. Không ghi dữ liệu nghiệp vụ production.

[Đối chiếu Trial và QA, giới hạn từng luồng](test-reports/2026-12-17-at32-39-trial.md). 2.212 kiểm thử trước bản cuối. Sáu mục tiếp tục ở trạng thái partial. Chưa xác nhận thiết bị thật, tháng đã chốt của HR, tất cả vai trò hoặc xóa vĩnh viễn. Hai ca QA38A1712 và QA38B1712 trên Trial không hoạt động và chưa gán người.

## 17/12/2026 06h40 · AT-38 và hậu kiểm sáu mục

Commit 7631b24 đổi build ggvGxHbgg1oSO8Lrmv9Ss sang SRJFY6o04lwTGZyjU2mQr lúc 06h38. Một mẫu 502 khi chuyển, sau đó health và login 200, API 401 và trang riêng 307 khi chưa đăng nhập. Chrome đã mở 22 màn hình đầu trên production. Nghiệm thu lại cả 33 trang sau bản lọc ngày. [Kết quả Trial và QA](test-reports/2026-12-17-at32-39-trial.md). Phát hiện ngày bắt đầu và kết thúc là liên kết lọc chính xác. Bổ sung liên kết, thử 6 lịch về 4 lịch và xuất Excel. Cài sạch, 1.964 API, 119 tích hợp, 104 web, 25 triển khai, lint 0 lỗi, typecheck và hai build qua.

## 17/12/2026 · AT-32, AT-34, AT-35, AT-37, AT-38, AT-39

[Đối chiếu Trial và Helios QA trên Google Chrome](test-reports/2026-12-17-at32-39-trial.md). Có migration thêm Shift.sourceWorkUnits cho ca đơn. Kiểm tra đủ giờ và nửa ca, form tạo, hai khoảng chấm công, nhập lại 2 ca Trial, lọc Hanet, Sửa phép và lịch sử, ba tab chính sách, công ăn 552, Hiện tất cả qua 200 dòng và Excel. Kiểm thử sạch 2.211 ca gồm kiểm thử triển khai, typecheck, Turbopack, Webpack và audit nghiêm ngặt đạt. Hai ca QA38A1712 và QA38B1712 vẫn tắt trên Trial. Chờ dữ liệu thiết bị thật và tháng đã chốt từ HR. Không đánh dấu hoàn tất cho phần chưa kiểm chứng.

## 16/12/2026 23h54 · Hậu kiểm AT-32, AT-34, AT-35, AT-37, AT-38, AT-39

[1d29989](https://github.com/dinhdungweb/helios-office/commit/1d29989d3ba37099d42d40444ee5d6b872143c28) trùng main. [Kết quả trước phát hành và QA](test-reports/2026-12-16-at32-39-production33.md). [Actions](https://github.com/dinhdungweb/helios-office/actions/runs/49848037116) không chạy do billing. VPS đổi bản web QW2yhVeonxIz4benaKc8a sang ggvGxHbgg1oSO8Lrmv9Ss lúc 23h52. Health, login 200. Database, Redis, worker up. API bảo vệ 401, trang riêng 307 khi chưa đăng nhập. Không đọc SHA trực tiếp trong container.

Chrome HELIOSOFFICIAL đã tải lại 21 đường dẫn chính, danh sách báo cáo và 10 chi tiết cùng chi tiết phép cá nhân, đủ 33 màn hình trong bảng đối chiếu. Không thấy lỗi tải hay tràn chiều ngang toàn trang tại 1920 × 825. Cả mã dài 7 và UUID đều có 4 kỳ năm và 37 kỳ tháng. Mở lịch sử, mở hộp tính 582 × 254 rồi hủy. Chọn và bỏ chọn ca, có nút Xóa, không xóa thật. Bảng ca khớp 32 tiêu đề, độ rộng 4.962 px và y=127. Production có thanh cuộn dọc vì có thêm khối bên dưới, x=570 so với Trial x=575. Lịch sử ca (575, 142) rộng 1.000 px. Từ lịch sử rỗng vẫn xuất được 2 ca, 37 tiêu đề trùng Trial. Máy chấm mở hai mục Import. Công ăn và báo cáo giờ làm mở Xem theo, dùng Escape đóng. Production chỉ có lựa chọn toàn công ty ở tài khoản thử. QA kiểm tra đủ 5 báo cáo có Xem theo, tải mẫu số 128. Chưa nghiệm thu giao dịch xóa nhiều ca, phần cứng thật, mọi vai trò và kỳ HR chốt. Các mục giữ partial. Không thay đổi dữ liệu production.

## 16/12/2026 23h35 · AT-32, AT-34, AT-35, AT-37, AT-38, AT-39

[Đối chiếu 33 màn hình trên Chrome HELIOSOFFICIAL](test-reports/2026-12-16-at32-39-production33.md). Bản trước 8241284 mở được 32 trang và chi tiết phép với UUID, lỗi 404 cho mã nhân sự ngắn. Đã sửa, đọc lại sổ trước ngày chuyển kỳ, căn bảng và các trang nhập ca, xuất danh sách ca đầy đủ, dùng chung Xem theo với phân trang. 2.204 kiểm thử đạt, hai trình đóng gói web và API qua. Sau khi VPS chuyển bản cần mở lại 33 trang, cả hai dạng mã và kiểm tra quyền. Không ghi dữ liệu sản xuất. Chưa có thiết bị và kỳ HR thật. Giữ partial cho các hạn chế nêu trong biên bản.

## 16/12/2026 23h11 · Sau phát hành AT-32, AT-34, AT-35, AT-37, AT-38, AT-39

Đã push [44209e5](https://github.com/dinhdungweb/helios-office/commit/44209e52df8aee03561411658e5f3c4033faba15) và [8241284](https://github.com/dinhdungweb/helios-office/commit/8241284ec40551836779314d3f5d4cf7089deb0e) lên main. [Bằng chứng Trial và Helios QA](test-reports/2026-12-16-at32-39-personal-leave.md). Bản cuối cài sạch 1.958 API, 119 tích hợp, 100 web và 25 triển khai, tổng 2.202 đạt. Lint 0 lỗi 87 cảnh báo, audit chặt 0 lỗi và cảnh báo, typecheck, build API, Turbopack và Webpack qua. Actions không khởi chạy do billing. VPS triển khai độc lập, bản web từ st5HYaKh_ofuwhshtj0dy sang QW2yhVeonxIz4benaKc8a lúc 23h10, hai lần kiểm tra 502 khi chuyển rồi login và health 200. Database, Redis, worker đều up, heartbeat cập nhật. API mới yêu cầu phiên (401), trang riêng chuyển đăng nhập (307). Chưa đọc SHA trực tiếp trong container.

Chrome HELIOSOFFICIAL trước khi đổi bản đã mở danh sách và 10 chi tiết báo cáo production. Sau đổi bản phiên hết hạn, chưa nghiệm thu giao diện đăng nhập. Đã giữ tab quay về bảng phép, Ghi nhớ đăng nhập bật. Khi có phiên, kiểm tra lại 21 đường dẫn máy, phép, thiết lập, công ăn, tự động, ca và nhập, danh sách và 10 báo cáo, cùng chi tiết phép mới (33 trang). Xác nhận Phòng ban tăng mặc định và đổi cột, mở thông tin, lịch sử, hộp tính và hủy. Không gửi tính hay sửa dữ liệu production. QA cục bộ đã dừng. Không cần Safari. Máy thử QAAT322216 vẫn tạm dừng trên Trial.

## 16/12/2026 22h48 · AT-38 và kiểm tra XLSX liên quan

[Chi tiết kiểm tra](test-reports/2026-12-16-at32-39-personal-leave.md#kiểm-tra-bổ-sung-trong-lúc-đợi-triển-khai). Trên Chrome HELIOSOFFICIAL đã so hai lịch Trial 327 và 329 với QA. Bảng thích ứng dữ liệu, mặc định Phòng ban tăng, đổi cột đảo chiều, danh sách và tệp chung thứ tự. Còn chênh ID nội bộ, trạng thái đồng bộ máy và HTML trong Excel thiết bị. Xác minh build production sau khi VPS nhận bản bổ sung.

## 16/12/2026 22h37 · AT-32, AT-34, AT-35, AT-37, AT-38, AT-39

[Biên bản Chrome, phép cá nhân và XLSX](test-reports/2026-12-16-at32-39-personal-leave.md). Từ mã hoặc tên nhân sự mở chi tiết phép theo phạm vi. Đã tính lại tháng 12 bằng dịch vụ chính sách, khớp 816 ô số liệu và kỳ, ba giao dịch thâm niên, 132 ô Excel. Máy và lịch tự động báo lỗi theo trường, công ăn đọc các trang mẫu còn lại, báo cáo giữ loại phép cũ. Trial còn máy QAAT322216 tạm dừng. Không thay dữ liệu production. Giữ partial cho các giới hạn ghi trong biên bản. Khi triển khai xong cần kiểm tra bản mới trên cùng Chrome HELIOSOFFICIAL.

## 16/12/2026 22h05 · Hậu kiểm AT-32, AT-34, AT-35, AT-37, AT-38, AT-39

[20691b6](https://github.com/dinhdungweb/helios-office/commit/20691b6022ce11ecb1f368f9d0df4e5398574cdc) trùng origin/main. [Biên bản](test-reports/2026-12-16-at32-39-history-and-criteria.md). Build sạch 2.195 kiểm thử, đã build lại cả Turbopack và Webpack sau chỉnh lề cuối. [Actions](https://github.com/dinhdungweb/helios-office/actions/runs/49824061828) bị khóa thanh toán. VPS tự chuyển bản. Login trả 502 lúc 22h03m17, 200 lúc 22h03m47 với build st5HYaKh_ofuwhshtj0dy. Lúc 22h05 health 200, database, Redis và worker hoạt động, truy cập chưa đăng nhập trả 401 cho API nhân sự và 307 cho trang báo cáo.

Chrome HELIOSOFFICIAL đã mở 32/32 URL production sau phát hành. Máy 4, phép và cài đặt 5, công ăn 4, lịch tự động 5, ca 3, báo cáo 11. Không tràn trang ở 1920 px. Lịch sử nhập máy và lịch 8 cột ở y=172, khóa chọn tất cả khi rỗng. Lịch sử phép 6 cột ở y=126. Bảng phép năm, tháng và ba chế độ công ăn ở y=172. Vùng cài đặt phép 962 px. Danh sách báo cáo 50/880/904 px, đối chiếu lại từng cặp 10 chi tiết với Trial, có Export, không cắt tiêu đề cột. Hai báo cáo làm thêm trống, các cột động nghỉ và vắng theo cấu hình khác nhau. Ba lịch sử trống trong phiên production, chỉ thử chi tiết và thay đổi trên QA. Không ghi dữ liệu thử production. Mẫu Trial 586 trở lại Không hoạt động. Đã dừng dịch vụ QA tạm. Còn thiếu dữ liệu HR chốt tháng, thiết bị thật và các ca đối chiếu cùng phạm vi quyền như ghi trong biên bản.

## 16/12/2026 21h43 · AT-32, AT-34, AT-35, AT-37, AT-38, AT-39

[Kiểm tra Chrome, lịch sử nhập và công thức](test-reports/2026-12-16-at32-39-history-and-criteria.md). Đã mở lại production 9f97845 sau đăng nhập, đối chiếu Trial và QA, gồm danh sách và 10 chi tiết báo cáo. Cải thiện lịch sử nhập máy, phép, lịch tự động, điều khiển cài đặt phép, cuối tuần công ăn và SUMIFS nhiều điều kiện. Mẫu 586 trở về 84 giờ tháng, 288 giờ năm và Không hoạt động. Không có migration. Giữ partial do chưa có dữ liệu đối soát HR, kiểm chứng thiết bị và toàn bộ phạm vi quyền. Hậu kiểm bản mới sau khi máy chủ chuyển phiên bản.

## 16/12/2026 20h50 · Hậu kiểm AT-32, AT-34, AT-35, AT-37, AT-38, AT-39

[9f97845](https://github.com/dinhdungweb/helios-office/commit/9f97845616fd0737fdd5e6fb80cde169eb96af56) trùng main trên GitHub, gồm 9141cf0. [Biên bản](test-reports/2026-12-16-at32-39-grants-and-reports.md). Bản cuối qua 2.184 kiểm thử cài sạch, hai build web, typecheck, lint 0 lỗi 87 cảnh báo, kiểm toán chặt 0 lỗi. [GitHub Actions](https://github.com/dinhdungweb/helios-office/actions/runs/49806289347) không chạy do tài khoản bị khóa thanh toán. VPS triển khai độc lập. Quan sát một lần 502 lúc 20h48m52, lúc 20h49m22 bản dựng thay từ YL1PQ_ETkf1k0tsEsJak2 sang gSdFhYKCYkyphkcALMZc7. Lúc 20h49m28 và 20h50m06, đăng nhập và health trả 200, DB, Redis, worker hoạt động. Không đăng nhập nhận 401 ở API nhân sự và 307 ở báo cáo. Chưa đọc SHA trực tiếp trên VPS.

Chrome HELIOSOFFICIAL chuyển từ Báo cáo về đăng nhập sau phát hành. Cần hậu kiểm khi có phiên mới. Các so sánh giao diện chi tiết trong biên bản thuộc Trial và QA. Các máy chủ QA tạm đã dừng. Không thay đổi dữ liệu nghiệp vụ production.

## 16/12/2026 20h15 · AT-32, AT-34, AT-35, AT-37, AT-38, AT-39

[Đối chiếu lần hai trên Chrome](test-reports/2026-12-16-at32-39-grants-and-reports.md) gồm chọn và xuất máy, lịch, ba tình huống thay thế phép trên hồ sơ 13165, bảng công ăn và công thức làm thêm theo ngày ở mẫu 586. Đã trả dữ liệu phép và mẫu 586 về trạng thái ban đầu. Bản cài sạch qua 2.184 bài kiểm thử. Còn kiểm tra phiên production sau khi chuyển bản, thiết bị thực tế, lịch chồng giờ, các tổ hợp nghỉ dài hạn và công thức phụ thuộc nhiều điều kiện. Không dùng số liệu QA để chốt tháng thật.

## 16/12/2026 18h09 · Hậu kiểm AT-32, AT-34, AT-35, AT-37, AT-38, AT-39

[Commit d80da9f](https://github.com/dinhdungweb/helios-office/commit/d80da9f66cd46f8c231b2bfdf3cc71d1e1edf09f) trùng origin/main. [GitHub Actions](https://github.com/dinhdungweb/helios-office/actions/runs/49779038768) chưa khởi chạy do thanh toán. VPS trả một lần 502 lúc 18h06m15. Lúc 18h06m45 mã bản dựng chuyển từ ONvrdzNjAnzJ0me-BC7_L sang YL1PQ_ETkf1k0tsEsJak2. Kiểm tra lại lúc 18h06m47 và 18h08m59, đăng nhập và health trả 200, database, Redis, worker hoạt động. Chưa đăng nhập nhận 401 từ API nhân sự và 307 ở trang được bảo vệ. Xác minh qua mã bản dựng và giao diện, không đọc SHA trực tiếp trên VPS.

Chrome HELIOSOFFICIAL mở 30/30 URL production, gồm sáu trang máy, năm trang phép, công ăn, bốn trang lịch, ba trang ca, danh sách và mười chi tiết báo cáo. Không thấy lỗi tải hoặc tràn ngang toàn trang. Không ghi thử trên production. Tại chiều rộng 1920 px, 8 cột lịch tự động và chiều cao 45 px khớp mẫu, lề trên lệch 1 px. Menu Chi tiết và liên kết mở đúng bản ghi. Bốn ô ngày 100 × 48 px lệch trái 5 px. Tải lại không lưu xác nhận công tắc giữ nguyên.

Danh sách báo cáo khớp lề trái 86 px, trên 122 px, ba cột 50, 880 và 904 px. Hàng thường 45 px, mô tả 59 px, có người xem 54 px trên QA và Trial. Hộp 620 × 312 px, đã thử thêm dòng và hủy. Khớp 10 tiêu đề chi tiết, sáu nhóm tiêu đề cột khi mở rộng kỳ Trial cho đi muộn, về sớm và tổng hợp. Cột nghỉ Trial và production 23/12, vắng 34/6 theo danh mục. Đơn làm thêm và thực tế không có dòng production trong kỳ mặc định.

QA tải đủ mười tệp báo cáo, mở lại không có ô lỗi. Bổ sung dữ liệu cục bộ rồi xuất lại phép 0,5 và vắng hai lần 45 phút được 1h30p. Đi muộn 10p và về sớm 3p khớp bảng tổng hợp. [Giới hạn đối chiếu và việc còn lại](test-reports/2026-12-16-at32-39-layout.md). Không đóng sáu mục khi chưa đủ bằng chứng.

## 16/12/2026 17h49 · AT-32, AT-34, AT-35, AT-37, AT-38, AT-39

Đã đối chiếu trên Chrome HELIOSOFFICIAL, khôi phục dữ liệu thử trên Trial. Menu lịch tự động và máy tách cấu hình, liên kết kiểm tra phạm vi. Điều chỉnh cài đặt phép, chọn nhiều người xem báo cáo và trình bày Excel theo dữ liệu. Đã đo lại 333 ô công ăn, 132 ô phép và tám cột lịch. [Kịch bản, kết quả và giới hạn](test-reports/2026-12-16-at32-39-layout.md). Cả sáu mục còn partial. Cần xác minh thiết bị, tháng HR đã chốt, biên chính sách, sửa sau chốt, nhiều ca và công thức khác bảng. Bước tiếp theo là kiểm tra mã bản dựng và mở lại từng trang sau khi VPS cập nhật.

## 16/12/2026 17h14 · Hậu kiểm AT-32, AT-34, AT-35, AT-37, AT-38, AT-39

[8134437](https://github.com/dinhdungweb/helios-office/commit/8134437f14b5089959cec23acfcf0d03b3687de9) khớp origin/main. [GitHub Actions](https://github.com/dinhdungweb/helios-office/actions/runs/49769206694) bị khóa thanh toán trước khi chạy. VPS đổi mã bản dựng từ Y6Zg2HjrgWSZTGgoP2kMQ sang ONvrdzNjAnzJ0me-BC7_L lúc 17h11m31. Ba lần kiểm tra sau chuyển bản đều trả 200, database, Redis, worker hoạt động. Khi chưa đăng nhập, API nhân sự trả 401, báo cáo trả 307. Xác minh qua giao diện và mã bản dựng, chưa đọc SHA trực tiếp trên VPS.

Chrome HELIOSOFFICIAL mở 30 đường dẫn có đăng nhập gồm 6 máy, 5 phép, công ăn, 4 lịch tự động, 3 ca, danh sách và 10 báo cáo. Không thấy lỗi tải, chuyển đăng nhập hoặc tràn ngang tài liệu. Mã ca từ 12 lên 100 ký tự. Import có 37 lựa chọn, gồm Các khoảng làm việc và Các thời gian làm thêm. Cả 38 độ rộng tháng 12 trang công ăn khớp Trial. Không ghi dữ liệu thử trên production.

Danh sách báo cáo giống thứ tự, tiêu đề và mô tả. Hai cột Tiêu đề, Người xem rộng 880 và 904 px. Hàng thường cao 45 px, có mô tả 59 px, Trial có ảnh người xem 54 px. Các tiêu đề chi tiết khớp 10/10. Các bảng giờ làm việc, giờ theo phòng ban, tổng làm thêm khớp nhóm tiêu đề và chiều cao. Cột nghỉ 23/12 và vắng 34/6 vì khác danh mục. Đi muộn, về sớm, tổng hợp không có dòng Trial. Đơn làm thêm và làm thêm thực tế không có dòng production trong kỳ. [Biên bản QA và các trường hợp chưa xác nhận](test-reports/2026-12-16-at32-39-segments.md). Chưa đóng sáu mục.

## 16/12/2026 · AT-32, AT-34, AT-35, AT-37, AT-38, AT-39

Chrome HELIOSOFFICIAL đã kiểm tra menu máy tạm dừng, lịch sử và tải Excel, chỉnh phép rồi hoàn nguyên, phép năm và tháng, hai mốc cắt nghỉ dài hạn, chốt và hoàn công mẫu QA, ca hai khoảng cùng làm thêm qua đêm, báo cáo theo công thức phụ thuộc cột. Khớp Excel 36 ô số phép, 37 tiêu đề và 37 ô ca, 95 ô báo cáo năm. Mẫu 586 về 288 giờ và không hoạt động. Ca 967 không hoạt động. Không thay đổi chính sách chung. [Biên bản, dữ liệu và phạm vi chưa xác nhận](test-reports/2026-12-16-at32-39-segments.md). Giữ sáu mục ở trạng thái partial cho đến khi đối chiếu đủ các tình huống còn lại.

## 16/12/2026 16h27 · Hậu kiểm AT-32, AT-34, AT-35, AT-37, AT-38, AT-39

[6949087](https://github.com/dinhdungweb/helios-office/commit/6949087c7f4bce870647104bb5f3ca86ff493aee) đã lên main. [Actions](https://github.com/dinhdungweb/helios-office/actions/runs/49760648315) bị khóa thanh toán trước khi chạy. VPS tự triển khai. Lúc 16h24m53 bản dựng đổi từ o6Q6_x83lpJNxarG4zxNP sang Y6Zg2HjrgWSZTGgoP2kMQ. Ba lần kiểm tra đều thấy cơ sở dữ liệu, Redis và worker hoạt động. Kiểm tra quyền khi chưa đăng nhập trả 401 ở API nhân sự và 307 ở trang có bảo vệ.

Chrome HELIOSOFFICIAL mở 29 URL gồm 6 trang máy, 4 trang phép, công ăn, 4 trang lịch tự động, 3 trang ca, danh sách và 10 chi tiết báo cáo. Không bị trả về đăng nhập, không thấy lỗi tải hay tràn ngang tài liệu. Đã mở form Tạo mới ca, bật nhận ca để kiểm tra Phòng ban, Vị trí, Chức vụ. Chọn cộng phép theo ngày làm thực tế rồi tải lại không lưu, mở hộp tính tháng rồi hủy. Kiểm tra menu máy và 3 tab công ăn. Không ghi dữ liệu thử lên production.

Danh sách, thời gian làm việc, giờ theo phòng ban và tổng giờ làm thêm tháng khớp cấu trúc tiêu đề trên hai hệ thống. Số cột nghỉ 23/12, vắng 34/6 do danh mục Trial và production khác nhau. Đi muộn, về sớm, tổng hợp trống trên Trial. Đơn làm thêm và thực tế trống trên production trong kỳ đang xem. Kiểm tra tính và tệp xuất trên QA riêng. [Biên bản và phần chưa xác minh](test-reports/2026-12-16-at32-39-periods.md). Cả sáu mục vẫn partial. Tiếp tục kiểm chứng thiết bị thật khi có nguồn log, các biên phép và ca, chỉnh công ăn sau chốt, công thức phụ thuộc bảng khác.

## 16/12/2026 · AT-32, AT-34, AT-35, AT-37, AT-38, AT-39

Đã xác định sai lệch làm thêm theo công thức từng kỳ và kiểm chứng trên QA. Chrome HELIOSOFFICIAL đã đối chiếu máy chấm, bảng phép năm và tháng, cài đặt phép, ba tab công ăn, ca làm việc, ba báo cáo làm thêm. QA khớp 293 ô làm thêm, 111 ô công ăn và 37 ô dữ liệu ca. Mẫu 586 đã ngừng, số liệu trở về 288 giờ. Ca 966 không hoạt động. Xem [dữ liệu, phạm vi và các phần còn thiếu](test-reports/2026-12-16-at32-39-periods.md). Sáu mục vẫn partial. Bước tiếp theo kiểm tra bản phát hành và tiếp tục đối chiếu các trường hợp nêu trong biên bản.

## 16/12/2026 15h20 · Hậu kiểm AT-32, AT-34, AT-35, AT-37, AT-38, AT-39

Đã đẩy [6ffd579](https://github.com/dinhdungweb/helios-office/commit/6ffd579e73ffb9429714f01f8727b831edb938e8) lên main và xác nhận SHA từ xa. [GitHub Actions](https://github.com/dinhdungweb/helios-office/actions/runs/49749000050) bị khóa thanh toán. Bản sạch qua 1.917 kiểm thử đơn vị, 119 tích hợp, 97 web, 25 triển khai, hai bản dựng web, build API, kiểm tra kiểu, lint (87 cảnh báo) và kiểm toán chặt. Máy chủ trả 502 lúc 15h16m22, 200 lúc 15h16m52. Build đổi từ dnQ4fVxWhgKfSSudgygOs sang o6Q6_x83lpJNxarG4zxNP. Xác nhận bằng thay đổi giao diện, chưa đọc được SHA trực tiếp trên máy chủ. Database, Redis, worker hoạt động.

Chrome HELIOSOFFICIAL đã mở 29 URL sau phát hành, không tràn ngang tài liệu, không thấy lỗi tải hoặc chuyển đăng nhập. Gồm 6 trang máy, 4 trang phép, 1 trang công ăn, 4 trang lịch tự động, 3 trang danh mục ca, danh sách và 10 chi tiết báo cáo. Mở Xem ví dụ, hai bảng rộng 610 px, Escape đóng. Kiểm tra 32 cột ca, menu nhập 36 trường, chọn Mã ca và A, thêm dòng, hủy. So với Trial, ô tệp và ô hàng lệch phải 11 px và xuống 1 px trong khung production. Ba tab Công ăn cùng có 38/31/37/38 ô trên bốn hàng đầu. Khớp thứ tự danh sách và tiêu đề 10 chi tiết báo cáo, báo cáo tổng năm có 95 cột. Cột động phép và vắng mặt khác danh mục (12/23, 6/34). Hai báo cáo đơn làm thêm và làm thêm thực tế không có dòng production ở kỳ mặc định. Không ghi dữ liệu nghiệp vụ trên production.

[Biên bản và giới hạn còn lại](test-reports/2026-12-16-at32-39-shifts.md). Cả sáu mục còn partial. Lần tiếp theo cần tách yếu tố cấu hình và nguồn tính 80/84 giờ thay vì 40/42 tháng 11–12 ở Trial, đo trường hợp nghỉ 30 ngày, ca lễ, nhóm tương đối, điều chỉnh công ăn sau chốt và thiết bị thật.

## 16/12/2026 · AT-32, AT-34, AT-35, AT-37, AT-38, AT-39

[Đối chiếu Chrome, nghiệp vụ và Excel](test-reports/2026-12-16-at32-39-shifts.md). Bổ sung nhập ca và phạm vi tự động, tiến trình xuất theo từng tác vụ, ví dụ phép bù và cách tính từng dòng làm thêm. Cần migration 20261216141500_at38_shift_flex. Đã dọn ca thử QA38T1612. Giữ sáu mục partial, đặc biệt chưa áp hệ số nhân đôi làm thêm từ Trial khi chưa giải thích được số nguồn. Hậu kiểm production theo danh sách màn hình trong biên bản sau khi chuyển bản.

## 16/12/2026 13h37 — Hậu kiểm bản fe061e0 trên production

[So sánh sáu mục với Trial](test-reports/2026-12-16-at32-39-followup.md). Đã đẩy [fe061e0](https://github.com/dinhdungweb/helios-office/commit/fe061e0971231acf4fb1b1719a8b7dfc7860cf71) lên main, xác nhận HEAD từ xa. [GitHub Actions](https://github.com/dinhdungweb/helios-office/actions/runs/49734101366) bị khóa do thanh toán. Bản sạch qua 2.106 kiểm thử, 25 kiểm thử triển khai, kiểm tra kiểu, lint 87 cảnh báo, audit strict, build và Webpack. Lịch máy chủ độc lập. Lúc 13h35m56 quan sát HTTP 502, 13h36m26 HTTP 200 và mã web đổi từ 0S1GVJldtz3_EmnvhwDN6 sang dnQ4fVxWhgKfSSudgygOs. Kiểm chứng bằng giao diện, không đọc trực tiếp SHA máy chủ. Kiểm tra lại DB, Redis, worker đều hoạt động.

Chrome HELIOSOFFICIAL sau chuyển bản mở đủ 24 URL đúng đường dẫn, không thấy lỗi tải, tràn tài liệu hay thay đổi bất thường số cột. Bảng máy production có 3 máy, không cuộn dọc, góc (86,173) rộng 1.834 px. Tab Loại khác và Hanet khớp toàn bộ chiều rộng Trial. Hanet không có bản ghi trên production. Xác nhận 32 nhãn ca, khung 1.000 px, bảng 4.962 px. Danh mục cấp bậc trống có hướng dẫn ngay khi bật checkout, vẫn chọn được vị trí. Đóng bằng Hủy bỏ. Kiểm tra danh sách 10 báo cáo và từng chi tiết, để lại danh sách trên Chrome. Không ghi dữ liệu nghiệp vụ production.

Sáu mục còn partial. Xem các giới hạn trong biên bản, đặc biệt thiết bị thật, nghỉ không lương 30 ngày và đổi hợp đồng trên Trial, ứng phép theo phạm vi trùng, công ăn sau chốt, bốn trường chưa có dữ liệu ở danh mục ca, nhập danh mục và quy tắc đồng thời vị trí, cấp bậc. Trial có chênh lệch tổng giờ năm với báo cáo đơn theo ngày, giữ nguyên số phút Helios.

## 16/12/2026 13h20 — Hậu kiểm 1d92c7f và tinh chỉnh AT-32, AT-38

[Biên bản Chrome và kết quả tính](test-reports/2026-12-16-at32-39-followup.md). Đã xác nhận production đổi bản và mở lại 24 URL sau đăng nhập, đối chiếu 32 nhãn ca, ba chế độ Công ăn và cuộn ngang. Bổ sung kích thước theo từng tab Máy chấm, hướng dẫn khi danh mục cấp bậc trống. Đã kiểm tra ba tab trên QA 11 máy với khung như production. Cần hậu kiểm hai màn hình sau lần đẩy tiếp theo. Các điểm chưa xác nhận về nghiệp vụ vẫn được ghi trong biên bản.

## 16/12/2026 — Đối chiếu lại sáu mục chấm công sau đăng nhập

[Biên bản 24 trang và kết quả tính](test-reports/2026-12-16-at32-39-followup.md). Đã xem production a5ec5c0 theo lần đẩy gần nhất và Trial trong Chrome HELIOSOFFICIAL. Đã kiểm tra trên QA chiều rộng Máy chấm, tổng Công ăn, bảng 32 cột, Excel và checkout theo cấp bậc. Ca Trial 964 đã được dọn. Cần triển khai migration 20261216123600_at38_checkout_levels và kiểm tra lại sau chuyển bản. Giữ sáu mục partial. Cần xác minh tổ hợp vị trí và cấp bậc, nguồn của bốn cột ca, chính sách phép chồng phạm vi, nghỉ dài hạn và chuyển hợp đồng, sửa công ăn sau chốt, chênh 206 và 288 giờ trên Excel Trial và thiết bị thật.

## 16/12/2026 12h26 — Phát hành sáu mục chấm công

[Đối chiếu Trial và QA](test-reports/2026-12-16-at32-39-import.md). Đã đẩy 47b87f9, 166540f và [a5ec5c0](https://github.com/dinhdungweb/helios-office/commit/a5ec5c02b53fcf6a0b39e301c231b162373e3ab6) lên main, xác nhận HEAD từ xa là a5ec5c0. [GitHub Actions](https://github.com/dinhdungweb/helios-office/actions/runs/49723598648) bị khóa thanh toán từ trước khi chạy. Đã chạy bảy bước kiểm thử trong thư mục sạch, 2.103 kiểm thử đạt. Kiểm tra thêm 25 kiểm thử triển khai và dựng web Webpack đạt. Không ghi dữ liệu nghiệp vụ trên production.

Máy chủ có lịch triển khai độc lập. Theo dõi phát hiện HTTP 502 lúc 12h24m26 rồi HTTP 200 lúc 12h24m56, mã bản web đổi từ 8Lc2xFI5a3na5x6hzwxQA sang Qqxjj37LySs-ia95sCZW3. DB, Redis và worker đều hoạt động, API nhân sự trả 401 khi không có phiên. Cả 24 URL yêu cầu phiên đều trả 307 về đăng nhập. Mã bản web không xác nhận trực tiếp SHA phía máy chủ. Chrome HELIOSOFFICIAL yêu cầu đăng nhập lại sau khi chuyển bản. Cần kiểm tra menu Export và Import, lịch sử tự động, cấu hình ca, cột ghim, danh sách và 10 báo cáo sau đăng nhập. Giữ cả sáu mục partial theo biên bản.

## 16/12/2026 12h06 — AT-38 xuất lịch tự động

[Đối chiếu Chrome HELIOSOFFICIAL và Excel](test-reports/2026-12-16-at32-39-import.md) sau 166540f. Đã kiểm tra Xuất tất cả và Chọn trường trên Trial, file 2366 và 2367. Tạo 172 lịch riêng trên Helios QA. Xuất đủ bốn trang và chọn cột cho kết quả 172 dòng, lọc còn 3 và chọn 2 ở trang cuối. Tiến trình chỉ hiện các lần xuất tự động của tài khoản. Máy chấm vẫn chọn 16 trường và xuất 4 máy. Kết quả kiểm thử 1.887 đơn vị, 119 tích hợp, 97 UI, lint 0 lỗi và 87 cảnh báo. Theo dõi triển khai máy chủ, chưa kết luận cả sáu mục hoàn tất. Tệp kiểm thử chỉ lưu ngoài kho mã.

## 16/12/2026 11h51 — AT-38, AT-05 và AT-37

[Chi tiết thử nghiệm](test-reports/2026-12-16-at32-39-import.md) tiếp nối 47b87f9. Đã đối chiếu tổng công ăn trên hai trang, tạo và gỡ ca Trial 963, kiểm tra checkout theo vị trí trên QA 0 → 470 → 0 phút. Migration 20261216114500_at38_position_checkout mặc định tắt. 2.094 kiểm thử đạt. Còn đối chiếu kết quả checkout dương trên Trial và hậu kiểm production. Giữ partial.

## 16/12/2026 11h37 — Sáu mục chấm công, nhập tự động và Excel

[QA trước phát hành](test-reports/2026-12-16-at32-39-import.md). Chrome HELIOSOFFICIAL đối chiếu AT-32, 34, 35, 37, 38, 39. Máy 22 và lịch 333 của lượt thử đã gỡ. Đã kiểm tra 1.872 đơn vị, 119 tích hợp và 97 UI, lint 0 lỗi, audit strict và cả hai bản dựng. Giữ partial. Cần kiểm tra lại phiên bản production sau push, đối soát quy đổi giờ làm thêm, chính sách ứng, ca hỗn hợp, chỉnh tay và các tình huống còn ghi trong biên bản.

## 16/12/2026 11h04 — Hậu kiểm sáu mục và giao diện AT-39

[Biên bản AT-39](test-reports/2026-12-16-at39-ui.md) · [Đối chiếu bảng công và phép](test-reports/2026-12-16-trial585.md). [Bản 53ee19b](https://github.com/dinhdungweb/helios-office/commit/53ee19b125aa6fa26762fdb1e85edbd1590835b9) tiếp nối ca83cb8. Cả bảy bước kiểm tra trong thư mục sạch đạt, 1.868 đơn vị, 119 tích hợp và 96 UI. Lint 0 lỗi, 87 cảnh báo. [GitHub Actions](https://github.com/dinhdungweb/helios-office/actions/runs/49712799342) không khởi chạy do khóa thanh toán. Máy chủ triển khai riêng. Quan sát 502 lúc 11h01m42, HTTP 200 với bản 8Lc2xFI5a3na5x6hzwxQA lúc 11h02m12. Đến 11h03m55 kiểm tra lại DB, Redis, worker đều hoạt động, API nhân sự yêu cầu đăng nhập.

Chrome HELIOSOFFICIAL, phiên production chỉ đọc. Đã mở danh sách và cả mười báo cáo, mỗi trang có một tiêu đề và Export, không lỗi tải hoặc tràn ngang toàn trang. Bảng bắt đầu ở 122 px với cột 50/880/904, số dòng có người xem khác Trial. Hộp chuột phải Người xem 620 × 312, đóng không lưu. Có năm trường danh sách. Bộ lọc 582 × 337. Cả hai báo cáo làm thêm không có dữ liệu ở kỳ hiện tại. Đã kiểm tra truy vấn Có và Không. Kiểm tra lại Máy chấm với 16 cột tùy chỉnh, tạo, nhập, lịch sử nhập, lịch sử và tiến trình xuất. Đã mở phép tháng/năm, nhập, lịch sử, cài đặt phép, ba chế độ công ăn, cấu hình ca và lịch tự động. Không thay đổi bản ghi production. Giữ partial theo biên bản. Tệp so sánh cục bộ nằm ở /Users/dinhdung/.codex/visualizations/2026/12/09/01a258cb-7d2d-7c22-835e-ff2d0e908ce8/AT-39/doi-chieu-bao-cao.html.

## 16/12/2026 10h46 — AT-39 giao diện danh sách và chi tiết

[Đối chiếu mười báo cáo](test-reports/2026-12-16-at39-ui.md). Production đã chuyển sang ca83cb8 trong khoảng 10h38. Bản này còn tiêu đề lặp và cột Người xem hẹp. Đã sửa trong đợt tiếp theo. Chrome QA và Trial cùng độ rộng 1.920 px có tiêu đề bảng ở y=122, cột 50/880/904 px, hộp Người xem 620 × 312 px. Ba tệp QA xác nhận lọc theo giờ làm thêm, một tệp xác nhận tách lý do vắng. Giữ partial cho các điểm còn lại. Đã kiểm tra 1.868 đơn vị, 119 tích hợp, 96 UI và audit strict.

## 16/12/2026 10h20 — AT-32, AT-34, AT-35, AT-37, AT-38 và AT-39

[Đối chiếu Trial và Chrome QA](test-reports/2026-12-16-trial585.md). Đã hoàn duyệt lịch 1093 và đơn 1194, kiểm tra Chờ duyệt, gỡ điều chỉnh phép thử, kiểm tra 92 giờ và 6,25 công, ngừng mẫu 585. Đã kiểm tra 666 ô công ăn, 104 ô muộn/sớm, 54 ô phép. Phạm vi còn thiếu được ghi trong biên bản. Không dùng hồ sơ thật để thử ghi production.

## 16/12/2026 09h34 — Hậu kiểm AT-32, AT-34, AT-35, AT-37, AT-38 và AT-39

[Biên bản](test-reports/2026-12-16-at32-39.md) · [main c8999a7](https://github.com/dinhdungweb/helios-office/commit/c8999a7486b52a6fb0caa040083e52e1c37f1fff). [Actions](https://github.com/dinhdungweb/helios-office/actions/runs/49699163988) không khởi chạy do khóa thanh toán. Cả bảy bước kiểm tra trên git archive của c8999a7 thành công, 1.856 kiểm thử đơn vị, 119 tích hợp, 94 giao diện. Lint 87 cảnh báo, 0 lỗi. Production trả 502 lúc 09h32m37 và worker tạm ngừng trong lúc chuyển bản. Từ 09h32m57 phục vụ build `_I3eaIcL_Lovv-DD4_8vY`. Đã xác minh lại web 200, API 200, cơ sở dữ liệu, Redis và worker hoạt động, API nhân sự trả 401 và trang riêng chuyển hướng 307 khi chưa đăng nhập.

Chrome HELIOSOFFICIAL đã tải lại trang danh sách, tạo và nhập máy, lịch sử nhập, tiến trình file và lịch sử xuất. Xác nhận 17 trường, hai toán tử Nhân sự, khung cao 500, vùng cuộn 398, chân hộp 53 px. Hai trang xuất của tài khoản không có bản ghi, đã thử thao tác theo dòng ở QA. Đã mở bảng phép tháng, năm, nhập, lịch sử, cài đặt phép, ba chế độ công ăn, cài đặt ca, lịch tự động với chín trường và danh sách mười báo cáo. Mười trang báo cáo đều có Export, không lỗi hiển thị hoặc tràn ngang cấp trang ở kích thước đã kiểm tra. Có lần chờ phần tử main quá hạn, đã mở lại và xác nhận nội dung cuối. Không thay đổi dữ liệu production. Giữ cả sáu mục ở partial theo giới hạn ghi trong biên bản.

## 16/12/2026 09h10 — AT-32, Xem tiến trình, lịch sử và thứ tự Excel

[Biên bản](test-reports/2026-12-16-at32-39.md). Bản dd2fa82 đã qua bảy bước kiểm tra trong thư mục sạch, Actions bị chặn thanh toán. Đã đối chiếu hai trang đích thật với Trial 2365 và sửa lại trên Chrome QA. Khi xuất ba máy với cùng dữ liệu, tên sheet, thứ tự hàng và 12/12 ô đều khớp. Tổng cộng đã đối chiếu **506 giá trị trong 10 cặp tệp**. Chưa kiểm tra được thao tác tải qua liên kết giả lập cục bộ do Chrome chặn. Xem tiến trình giới hạn ở các tệp máy của tài khoản trong bảy ngày gần nhất.

## 16/12/2026 09h01 — AT-32, bộ lọc nâng cao và xuất theo phạm vi

[Biên bản](test-reports/2026-12-16-at32-39.md). Đã hậu kiểm bản 302288e trên Chrome sau khi production chuyển sang build ny03rCAMdMQdRQyLUpeVi lúc 08h48, một lần 502 rồi phục hồi. Đã mở Máy chấm, tạo mới, nhập và lịch sử, bảng phép năm, tháng, nhập và lịch sử, cài đặt phép, ba chế độ công ăn và liên kết cài đặt, lịch tự động, danh sách và cả mười báo cáo. Tất cả báo cáo hiện Export, không tràn ngang trang ở 1920 × 791. Không ghi dữ liệu production. GitHub Actions bị chặn do thanh toán, đã chạy cả bảy bước trên bản sạch và VPS tự phát hành.

Lần kiểm tra bổ sung thấy khác biệt ở bộ toán tử và nhóm Máy chấm. Đã sửa cụm từ, bộ số, chiều cao, cuộn, tìm Đ hoa và lọc đúng tên trong phạm vi được xem cả khi ẩn cột Excel. Nhóm VÀ trả hai máy, thêm HOẶC trả ba trên Trial và QA. Lịch tự động trả 3/4 khi lọc Vị trí, 0/4 với Chức danh trống. Còn khác chiều rộng hộp khi có thanh cuộn.

## 16/12/2026 — AT-39, phạt theo ca và tệp chi tiết, tổng hợp

[Biên bản, gồm cả sáu mục](test-reports/2026-12-16-at32-39.md). Trial 42 có một trường hợp về sớm 120 phút, phạt 5.000 đồng từ SHIFTS dù không hiển thị cột công thức. Đã kiểm tra ngưỡng 15/16 phút ở QA và so 31/31 ô của hai tệp. Tổng các vùng Excel đã so trong đợt ngày 16/12 là 494 ô theo bản ghi. Còn khác thứ tự hai dòng đi muộn và cách ghi tên ca. Đã xác minh lại ba tab cài đặt phép gốc và cả 36 ô của hồ sơ 13165 sau khi tác vụ khôi phục Trial hoàn tất.

## 16/12/2026 — AT-35 và AT-39, kết quả chồng phạm vi và báo cáo có dữ liệu

[Biên bản](test-reports/2026-12-16-at32-39.md). Hồ sơ Trial 13165 khớp ba thử nghiệm có tab chung và tab phòng. Đã gỡ tab thử và xác minh đủ 174 giá trị gốc. Helios ưu tiên phạm vi đầu tiên có hiệu lực, cùng phạm vi giữ quy tắc phiên bản sau. Khớp 36 ô phép. Bảng 545 tháng 10 có 14 dòng, hai tệp khớp 90 ô theo bản ghi, hai dòng đi muộn khác thứ tự. 2.064 kiểm thử đạt. Chưa thấy phạt dương, chưa thử đơn dài hạn đã duyệt và chưa thấy ứng dương trên Trial.

## 16/12/2026 — AT-32, AT-34, AT-35, AT-37, AT-38, AT-39

[Đối chiếu Chrome và Excel](test-reports/2026-12-16-at32-39.md). Đã mở sáu trang production và mười báo cáo cùng hồ sơ Chrome với Trial. So sánh trước/sau hiện tại, ngày đối chiếu, nhóm điều kiện và lối tắt. Mẫu QA 584 trên Trial có 12 lượt công ăn làm thêm, 42 giờ làm thêm quy đổi 42 hoặc 84, tổng 50 hoặc 92. Khớp 373/373 ô của 5 cặp tệp. Mẫu đã tắt. Giữ partial cho các tình huống còn thiếu bằng chứng, nhất là ca hỗn hợp, ứng phép, nghỉ dài hạn, chốt theo vị trí và phạt dương.

## 16/12/2026 00h02 — Hậu kiểm AT-32, AT-34, AT-35, AT-37, AT-38, AT-39

Main 23ebfee. [GitHub Actions](https://github.com/dinhdungweb/helios-office/actions/runs/49593483177) không khởi chạy do thanh toán. Đã chạy đủ bảy bước với Node 22 trên bản sao sạch từ git archive và .env.example. Qua 2.053 kiểm thử, audit strict, lint 0 lỗi và 87 cảnh báo, build web và API. VPS tự triển khai độc lập. Một lần HTTP 502 rồi trang đăng nhập đổi Build ID từ IsP9wlEIJ4KLBHnn8rU3D sang gHXOuRHyxOca04wejunG7. Lúc 00h01m34, 00h01m56, 00h02m19 DB, Redis và worker đều up. Đăng nhập HTTP 200, API nhân sự 401 khi chưa đăng nhập, báo cáo chuyển hướng 307. Chưa có phiên Chrome production sau đăng nhập để hậu kiểm từng trang. Không tạo dữ liệu QA trên production.

Đã rà thêm chín bảng đi muộn và tám bảng thời gian làm việc của Trial trong kỳ 01–15/12. Chưa có mẫu dương cho tiền phạt và giờ quy đổi. Xem [phạm vi đối chiếu](test-reports/2026-12-15-at32-39.md). Lần tiếp theo ưu tiên kiểm tra giao diện production sau khi đăng nhập, đối chiếu ca hỗn hợp, chính sách phép, công ăn có phát sinh dương và bộ lọc còn lại.

## 15/12/2026 — AT-32, AT-34, AT-35, AT-37, AT-38, AT-39

[Biên bản kiểm tra Chrome, nghiệp vụ và Excel](test-reports/2026-12-15-at32-39.md). Đã chạy nhập máy, lối tắt, bảng phép và thâm niên, các chế độ công ăn, lịch tự động và báo cáo quý/năm. Giữ trạng thái partial theo bằng chứng. Còn kiểm tra ca hỗn hợp, ứng phép và nghỉ dài hạn, công ăn làm thêm dương, toán tử lọc và dữ liệu phạt/quy đổi dương trên Trial. Không dùng dữ liệu thử trên production. Mẫu 583 đã trả về Không hoạt động. Hai máy mới trên Trial đã dừng.

## 15/12/2026 — AT-60 và AT-61, số dư làm thêm và lịch sử tách dòng

[Đối chiếu và hướng dẫn kiểm tra](test-reports/2026-12-15-at60-at61.md). Cùng hồ sơ Chrome HELIOSOFFICIAL đã nhập, ghi đè, tính lại, xuất Excel và xoá số dư duy nhất trên mẫu Trial 553. Đối chiếu hai file từng người khớp 22/22 ô MONTH B199–B220. Lịch 1091 và 1092 được hoàn duyệt rồi xóa, tìm QA AT61 trả về 0. Đã khôi phục Lương phụ cấp, số dư 0, tính lại 100%. QA cục bộ dùng Nest và PostgreSQL nhúng, giả lập người quản trị, kiểm tra thêm phụ lục hồi tố, hai cách xoá và Hủy. Mẫu Trial 583 và Helios QA tách cùng hai dòng 01–03 và 04–31 khi phụ lục đổi hình thức làm việc từ ngày 04, dù ngày hết hạn là 06/12. Hai tệp từng người cùng có 12 và 38 giờ theo dòng, tổng kỳ 50 giờ và 6,25 công. Đã ngừng mẫu 583, giữ phụ lục thử 7317 hết hiệu lực. 2.041 kiểm thử đạt, build cả hai ứng dụng, typecheck và audit strict đạt, lint 87 cảnh báo cũ. Migration chỉ thêm OvertimeOpening và index. Đã đẩy d8cc7b4 lên main. Production có 502 khi chuyển bản lúc 18h37. Từ 18h37m53 có ba lần liên tiếp database, Redis và worker đều hoạt động. Kiểm tra lại lúc 20h45, build web IsP9wlEIJ4KLBHnn8rU3D giữ nguyên, API khỏe. Hai trang chuyển đến đăng nhập khi truy cập ẩn danh, hai API đọc trả 401. Chạy lại 106 kiểm thử thuộc sáu bộ liên quan đều đạt trên mã đã phát hành.

### 21h38 — Nghiệm thu sau đăng nhập

Đã mở production và Trial trên cùng hồ sơ Chrome HELIOSOFFICIAL.

- AT-60 — Từ Bảng chấm công → Import → Import số dư giờ làm thêm lũy kế. Production và mẫu Trial 553 cùng hiển thị tháng chốt 11, năm 2026, 0 nhân sự có số dư. Khớp tên và thứ tự 3 thao tác gồm nhập / ghi đè, xoá theo nhân sự trong file và xoá toàn bộ số dư của năm. Production có ô thao tác 550 × 48 px, ô tháng và năm 271 × 48 px.
- AT-61 — Đối chiếu trực tiếp danh sách Tách dòng chấm công của nhân sự, khớp tên và thứ tự 10/10 mục. Production đang chọn Không tách dòng. Trial đã khôi phục Lương phụ cấp. Các mục cuối nằm trong vùng cuộn của danh sách.
- Chỉ kiểm tra màn hình và dữ liệu đọc trên production. Không tải tệp lên, xoá số dư, lưu cài đặt hoặc tính lại công. Kiểm tra sức khỏe lúc 21h38 xác nhận database, Redis và worker hoạt động.

## 15/12/2026 17h37 — Hậu kiểm production, AT-32/34/35/37/38/39, đối chiếu AT-60/61

Mã ứng dụng trên main d7e0603. 2.028 test đạt (1.816 API, 119 kiểm thử khác và 93 UI), kiểm tra kiểu, build API/web, audit strict đạt, lint 0 lỗi và 87 cảnh báo. 17h18 và 17h35 từng gặp 502 khi đổi phiên bản, sau mỗi lần có 3 mẫu liên tiếp database, worker và Redis hoạt động. Build web cuối 7qiLqWx2-ZSC-fRMGX-44. Hậu kiểm Chrome cùng hồ sơ HELIOSOFFICIAL, không lưu nghiệp vụ production. Mở đủ 10 báo cáo, 5 nút Xem theo, 9 nút Người xem, bảng tổng làm thêm ra 4 nhóm và STT 1–10. Tháng 12 bảng công ăn tổng theo ca 22|0, làm thêm 0, tổng hợp 22|0. Hộp tạo tự động production 1120 × 249, trường 84/162/128/94 px, thêm dòng trống ra 2 dòng rồi Hủy bỏ. Không tính lại kỳ production.

[AT-60 Trial](https://trial.1office.vn/apps/timekeep-attendance-attendance/import?type=overtime_opening&view_id=553) mặc định ghi đè tháng 11 năm 2026, số dư 0 nhân sự. Đã tải mẫu và kiểm tra hai hàng tiêu đề A–P, dựng tệp một mã QA_AT27_CTRL_1212 với 21 giờ trong và 5,25 giờ vượt ngưỡng để đo. Chrome chặn chọn file trên máy, chưa gửi bất kỳ file AT-32 hoặc AT-60 nào. Tệp tạm QA-AT32-1512.xlsx và QA-AT60-1512.xlsx trong /tmp/helios-at32-excel-1512/outputs/qa. Còn thiết bị AT-33 và dữ liệu HR để đối soát tháng, chủ dự án sẽ gửi sau.

AT-61 đã có một phần qua AT-26/27. [Trial](https://trial.1office.vn/settings/timekeep-attendance-settings-general_setting) và [Helios](https://office.sunrockgroup.vn/user/attendance/settings/timekeeping) đủ 10 lựa chọn theo cùng thứ tự. Trial đang chọn Lương phụ cấp, production Không tách dòng. Không thay đổi cấu hình. Thử riêng templateSplitModes và templateSegments, 9 chế độ tách đúng 01–15 và 16–31 nếu chỉ tiêu đổi ngày 16, none không tách. Loại A → B → A tạo ba đoạn, chưa đối chiếu trên Trial. Không coi phép thử hàm là xác minh tất cả dữ liệu nguồn hoặc lịch sử hồi tố.

## 15/12/2026 — AT-38, tự động chấm công và đơn vắng

Trên cùng Chrome, đối chiếu [lịch tự động](https://trial.1office.vn/apps/timekeep-attendance-full) và [mẫu 553](https://trial.1office.vn/apps/timekeep-attendance-attendance?month=12&year=2026&view_id=553) chỉ có QA_AT27_CTRL_1212 ngày 10/12. Ca JGA 08–17, không chốt, ba khoảng không tính công 09–10, 11–11h30, 14–15 và một khoảng có tính công 10–11. Ba đơn cuối yêu cầu chốt. Tạo lịch một ngày, tính lại 0% → 100%, từ 0V lên 0.6875V và 5,5 giờ. Sau xác nhận đã xóa đúng một lịch vừa thêm, kiểm tra tìm kiếm không còn dòng và tính lại 0% → 100% về 0V. Không đổi đơn, ca hoặc thiết lập chung. Mẫu 555 không có ca ngày 04, 13/12, chỉ có công do đơn công tác ngày 13.

Helios QA dùng Nest và PostgreSQL nhúng, người quản trị giả lập và chạy tính lại trực tiếp. Lưu bằng Chrome, đọc lại 330 phút, 08–17, 0 log thô, 1 audit. Trước sửa, test tái hiện 0 phút. Helios tiếp tục làm tròn 0,69 theo bước 0,01 của chính sách và cột Decimal(5,2). Không đổi quy tắc công tác phải chốt, ca chưa kết thúc hay lịch mặc định của ca. Chưa kiểm tra theo vị trí. Hộp tạo mới 1120 × 250 so với 1121 × 250, ô 84/162/128/94 × 48, thêm và bỏ dòng nháp, chặn trùng, tìm kiếm rỗng. AT-32/34/35 đã kiểm tra chỉ đọc trên Chrome production sau khi tải mới (3 máy, 10 dòng phép tháng, menu Nhân bản). AT-39 kiểm tra quyền bằng service QA, 114/223 người đúng phạm vi, lọc ngoài phạm vi 0 và người bị cấm nhận 403.

## 15/12/2026 — AT-39, báo cáo và xuất bảng làm thêm

Mở danh mục và cả 10 trang chi tiết trên [Trial](https://trial.1office.vn/apps/timekeep-report-report) và Helios QA, cùng hồ sơ Chrome. So sánh vị trí nút Xem theo (5 báo cáo), Người xem (9), trạng thái rỗng, bảng theo tháng, tiêu đề và xuất file. Trial hiển thị 20/184 ở báo cáo thời gian, Hiện tất cả chuyển sang 184. Lọc tổng giờ làm thêm tháng 12 theo phòng QA và QA_AT26 được nhóm A, STT 1–6. Mẫu lớn 3.001 dòng chỉ có cuộn. QA chạy Nest và PostgreSQL nhúng, danh tính quản trị giả lập. Khớp hai tầng tiêu đề và STT trên mẫu 6 người. Đã bấm Hiện tất cả 20 → 30, cuộn tới 225 dòng (223 người, 2 nhóm). So khớp API 20 và 200 bản ghi/lần. Đọc lại cả hai XLSX từ trình duyệt, đúng 6 và 223 mã khác nhau, STT liên tục.

Giới hạn hiện tại của Helios là tải theo lô API 200, mỗi lần hiển thị thêm 20 dòng, Hiện tất cả khi đã nhận hết lô dữ liệu. Số nhóm tính theo dữ liệu đã nhận. Xuất vượt 20.000 dòng báo lỗi thay vì cắt tệp. Chưa đối chiếu số tiền phạt, hệ số quy đổi, lựa chọn quý/năm, các nhóm trống hay STT qua nhiều phòng ban trên Trial. AT-38 đã mở danh sách, sửa và thêm trên Trial (5 dòng QA, 2 mã, nhiều kỳ một ngày), chưa thay đổi dữ liệu. AT-35 bản 6878d83 lên production, 16h57 gặp một lượt 502 sau đó ba mẫu đạt lúc 16h58. AT-37 đã commit 0f9ad67 để phát hành cùng AT-39.

## 15/12/2026 — AT-37, công ăn

Chrome cùng hồ sơ trên [Trial](https://trial.1office.vn/apps/timekeep-attendance-meal) và Helios QA. Mẫu 552 tháng 12, hồ sơ QA_AT26_IMPORT_1212_A. Tái tạo đầu vào của màn hình trên QA. Khớp 32 ô hàng tổng và 33 ô hàng nhân sự, bao gồm 10/12 và tổng `1|0`, công chuẩn 2. Đối chiếu cả ba thẻ, tìm kiếm rỗng và tải lại hai tệp XLSX. Ô O2/AK2/AL2 của tổng hợp lần lượt là `1|0`, `1|0`, 2. Với làm thêm, ô ngày trống, tổng là số 0, công chuẩn 2. Trên Trial thẻ làm thêm tháng 11 và 12 không có mẫu dương để kết luận. Khi đổi thẻ Helios vẫn giữ bảng đã chọn, Trial quay về bảng công ty. Chưa nghiệm thu tính từ log gốc. AT-34/35 đợt đầu đã đổi bản production lúc 16h42, một mẫu 502 rồi ba lần kiểm tra đạt.

## 15/12/2026 — AT-35, nhân bản chính sách

[Đo trên Chrome và khôi phục Trial](test-reports/2026-12-15-at34-manual.md). Đã thử riêng phòng QA tháng 11–12 rồi gỡ tab 4 theo xác nhận. Ba tab gốc giữ nguyên 157 giá trị. Helios QA lưu và tải lại bản sao độc lập, báo lỗi khi hai tháng bằng nhau. Chưa kết luận ưu tiên chính sách hoặc miễn trừ do không lương dài hạn. AT-32 dd8df78 đã đổi web production lúc 16h26, một lượt 502 sau đó ba lần health đạt. Phiên Chrome production về đăng nhập.

## 15/12/2026 — AT-34 và AT-35, số phép nhập trực tiếp

[Trial và Chrome QA](test-reports/2026-12-15-at34-manual.md). 7 dòng trên hồ sơ QA_AT2627_1512_XM, đủ 5 loại phép. Khớp 36 ô hiển thị năm và tháng, kiểm tra thêm trường hợp âm 0,5 và lưu lại. Giữ trạng thái partial vì còn chính sách theo hợp đồng, ca hỗn hợp và tính lại kỳ cũ. Chưa có dữ liệu hãng AT-33 và tháng HR thật.

## 15/12/2026 — AT-32, Máy chấm công

[Đối chiếu trên Chrome và kết quả kiểm thử](test-reports/2026-12-15-at32-machines.md). Máy thử Trial 19 đã tạm dừng, xuất thử 2364 chỉ chọn Mã máy. Helios QA đã đổi mã và đổi lại, giữ nguyên nhật ký, chặn trùng và tải đúng cột trong lịch sử. AT-33 và đối soát tháng thực tế chờ chủ dự án gửi thiết bị, tài liệu và dữ liệu HR. Tiếp tục AT-34 và AT-35 độc lập.

## 15/12/2026 — AT-18, xuất file tính công từng nhân sự

[Đối chiếu Trial, file mẫu và Chrome QA](test-reports/2026-12-15-at18-calculation-file.md). Bấm chuột phải trên dòng nhân sự ở bảng chấm công mặc định hoặc theo mẫu, chọn **Xuất file tính công**. File XLSX có 8 sheet, công thức liên kết ca, ngày, tháng, kiểm tra phạm vi đọc và dữ liệu đã chốt. Đã thử tính lại trong LibreOffice. Trên Chrome production 88d83c0 đã kiểm tra menu và tải file của hai hồ sơ QA. Tái hiện lỗi HL-003 và bổ sung kiểm thử mã cũ emp-003. Đã xác minh bản 18aafa0 trên Chrome production. HL-003 tải thành công, đúng mã, 8 sheet và 2.544 ô công thức. Tính lại ba file mẫu bằng LibreOffice đều không có lỗi công thức.

## 15/12/2026 — AT-26, phát hành 8f6e80e

[Đối chiếu và hậu kiểm](test-reports/2026-12-15-at26-position-salary-13161.md). Chrome QA đạt cả 8 toán tử. Production đổi bản web lúc 12h14, ghi nhận một lần 502 rồi ba lượt kiểm tra dịch vụ đạt. Đã dùng Chrome HELIOSOFFICIAL sau đăng nhập để kiểm tra 100 điều kiện, 8 toán tử, 274 từ khóa tháng, chuyển tab giữ nguyên mã và 1.820.164 đồng. Hủy cả hai nháp, vẫn 0 bảng. Production không có kết quả cho lương lớn hơn 0 hoặc ngày điều chỉnh lương trước 16/12 trong phiên này. Ca dương đã kiểm chứng trên Helios QA. Không thêm dữ liệu thật.

## 15/12/2026 — AT-26, ngạch bậc và bộ lọc Lương vị trí

[Đối chứng 13161](test-reports/2026-12-15-at26-position-salary-13161.md). Đã khôi phục ngạch QA và hai cột ẩn trên Trial. Trial hiển thị 1.820.164 đồng nhưng tìm bằng số này không ra người. Theo quyết định của chủ dự án, Helios lọc theo gross đang hiệu lực như SALARY_REAL, giữ 0 và dùng các mã riêng nếu không có gross. Đã hỗ trợ mã do giao diện tạo luong_vi_tri. AT-26 done. API QA kiểm tra 16 tập ID, 30 phép đối chiếu số hiển thị, thành viên và báo cáo sau lưu, kiểm tra quyền. Không tạo hồ sơ thử trên production.

## 15/12/2026 — AT-26 và AT-27, hậu kiểm production 95e1e9d

Web đã đổi bản lúc 11h15, một lần 502 rồi ổn định. Chrome HELIOSOFFICIAL kiểm tra 100 điều kiện, Lương vị trí bằng 4.151.223, chuyển tab, đủ sáu mã trong 274 từ khóa tháng, hủy nháp và còn 0 bảng. AT-27 đã đối chiếu hoàn khác tháng. AT-26 khớp 9 phép thử, chưa tìm được hồ sơ Trial khớp bộ lọc bằng một số dương. Chỉ dùng nguồn nhập riêng khi kiểm thử dương trên Helios. [Biên bản hậu kiểm và giới hạn](test-reports/2026-12-15-at26-at27-trial580.md).

## 15/12/2026 — AT-26 và AT-27, lương dương và hoàn ứng khác tháng

[Đối chiếu mẫu 580–582](test-reports/2026-12-15-at26-at27-trial580.md). QA 13160, phiếu chi 2119 và hoàn 2120 đã tất toán, ba mẫu đã ngừng. Không tạo lại. Khớp 9 phép lọc và 36 ô qua hai tháng. SALARY_REAL dương cả hai tháng, nhưng bộ lọc cùng tên trên Trial không khớp số đó. Đã sửa kỳ hiển thị tạm ứng cho hồ sơ không có tài khoản và không có giá trị tháng nhập riêng. Giữ riêng số dư đối soát.

## 15/12/2026 — AT-26 và AT-27, hậu kiểm production ddd245f

Mã web đổi lúc 10h32. Đã tải lại trang trên Chrome sau đăng nhập, thử khoảng Lương vị trí, 100 điều kiện, 8 toán tử, 274 từ khóa tháng, hủy bản nháp, còn 0 bảng. QA HTTP khớp 13 tập ID và 30 ô của Trial, thử chốt, mở lại và chuyển kỳ. [Biên bản và các giới hạn](test-reports/2026-12-15-at26-at27-trial579.md). Không lập lại phiếu QA 2116–2118. Chưa xác nhận trường hợp lọc lương bằng số dương và hoàn qua tháng trên Trial.

## 15/12/2026 — AT-26 và AT-27, hoàn ứng nhiều lần

Đã hậu kiểm Chrome production 9980e20 sau đăng nhập. [Đối chiếu 578 và 579](test-reports/2026-12-15-at26-at27-trial579.md) gồm 13 phép lọc trên 10 hồ sơ và 30 ô công thức. Đã đối soát xong 2116, 2117, 2118. Không tạo lại. Mẫu, ngạch QA đã ngừng và ngày công việc đã khôi phục. Không có ca lọc bằng số dương ở Trial. Qua kỳ mới thử trên Helios.

## 15/12/2026 — AT-26 và AT-27, production 9980e20

Đã đẩy 9980e20 lên main. Web chuyển bản lúc 09h40, ba lần kiểm tra dịch vụ đạt. Chrome trên tab mới yêu cầu đăng nhập lại. Không làm mới tab có bản nháp của người dùng. Trên Trial, gắn một ngạch cố định cho riêng vị trí QA vẫn chưa lọc được đúng mức ngạch. Đã ngừng ngạch thử ID 3. [Kết quả đối chiếu và hậu kiểm](test-reports/2026-12-15-at26-at27-trial578.md). Còn thiếu ca lọc dương Lương vị trí và chưa có chứng từ hoàn một phần hoặc khác ngày để đối chiếu.

## 15/12/2026 — AT-26 và AT-27, đối chiếu Trial 578 sau duyệt

Đã thử giám sát bằng 13155. Vị trí cùng phòng ban thấy tên bảng, không đọc được dòng. Vị trí trực tiếp và người giám sát trực tiếp đọc 2 dòng. Đã gỡ quyền, khóa 13155 và ngừng 578. Đã duyệt chi 2114 và ghi nhận hoàn ứng 2115. Số dư phiếu 0. Helios nhận liên kết hoàn đủ cùng ngày qua advanceSourceId. [Bằng chứng và giới hạn](test-reports/2026-12-15-at26-at27-trial578.md). Không cần mở lại tài khoản hoặc lập lại phiếu. Còn đối chiếu dương Lương vị trí.

## 15/12/2026 — AT-26, AT-27, đã hậu kiểm Chrome production 13e2cf9

Admin đăng nhập thành công. Đã hủy cả hai bản nháp production, 0 bảng sau kiểm tra. 100 trường, 8 toán tử Lương vị trí, 4 phạm vi xem, 274 từ khóa tháng, thử nhập 6 dòng theo Trial 578 và Công chuẩn. Không xác nhận kết quả tính trên production trống. [Bằng chứng](test-reports/2026-12-15-at26-at27-trial578.md).

Trial đã tạo duy nhất [PC_2026_873](https://trial.1office.vn/apps/finance-external/view?ID=2114) 1.000 ₫ cho QA 13159, chờ duyệt, không thanh toán. Không tạo lại. Tìm 3 cách trong Thu hoàn ứng không thấy phiếu, mẫu 578 sau tính 100% vẫn trống tiền ứng và hoàn. Mẫu đã ngừng, không ai được chia sẻ. 13155 đã khóa lại, dự tính phí tháng vẫn 0. Chờ xác nhận riêng việc duyệt và đặt lại mật khẩu QA. Chưa tìm thấy nguồn Lương vị trí dương. Giữ cả hai partial.

## 15/12/2026 — AT-26 và AT-27, production 13e2cf9

Đã chuyển bản, một lần 502, sau đó 3 lượt ổn định tới 03:23. API chứng từ 404 → 401 khi chưa đăng nhập. Chrome production yêu cầu đăng nhập lại. Chrome QA cổng 3288 kiểm tra 6 ô DS1423 và 22 ô trước/sau mở chốt. Trial đã ngừng 578, gỡ quyền. Đối chứng một dòng với giám sát trực tiếp và không thấy bảng với bốn phạm vi không khớp. Chưa kiểm chứng trường hợp dương qua nhóm cô lập, salary_real > 0 trên Trial trả 0 hồ sơ, hai phiếu thử chưa gửi duyệt. Không mở lại BASIC. [Bằng chứng và giới hạn](test-reports/2026-12-15-at26-at27-trial578.md).

## 15/12/2026 — AT-26 và AT-27, Trial 578

Chrome kiểm tra lưu và khôi phục bốn lựa chọn giám sát, hai cột lương, tạo doanh số DS1423 và đo 12 ô trước, sau trên Trial và Helios QA. API QA kiểm tra 11 chỉ tiêu, chốt, mở chốt, chống ghi lặp. Còn kiểm chứng quyền nhóm thực, lọc lương dương và chứng từ cần duyệt trên Trial. [Kết quả, giới hạn và cấu hình](test-reports/2026-12-15-at26-at27-trial578.md).

## 15/12/2026 — AT-26 và AT-27, production 4b5fa8c

Chrome đã đăng nhập sau phát hành. 81 lựa chọn trong bộ lọc khớp Trial, form hồ sơ có thêm 2 ngân hàng cũ. Có 274 từ khóa tháng và 274 ví dụ, 7 tab. Hủy bản nháp, không tạo bảng thật. Đối chiếu thêm 16 trường hợp lương theo vị trí trên Trial 13159 và API QA. Giữ hồ sơ và vị trí QA_AT26_FIXED_1512 làm đối chứng, không có tài khoản đăng nhập. Vẫn thiếu nguồn dương cho Lương vị trí, nhóm giám sát tương đối và chứng từ CRM, tài chính của QA. Tài khoản BASIC đã khóa. [Chi tiết hậu kiểm](test-reports/2026-12-15-at26-at27-trial577.md).

## 15/12/2026 — AT-26 và AT-27, Trial 577

Đã hậu kiểm aa718cc khi đăng nhập trên Chrome. Thử ba điều kiện, chuyển tab, xem từ khóa và quyền rồi hủy. Form hồ sơ cũ có 45 ngân hàng. Đã đối chiếu 81 tên và viết tắt trên Chrome QA, kiểm tra 81 bộ lọc và 486 ô công thức qua API. Đã khôi phục hai hồ sơ và ngừng mẫu. Còn đối chứng lương vị trí dương, phạm vi nhóm và nguồn CRM, tài chính. [Chi tiết](test-reports/2026-12-15-at26-at27-trial577.md).

## 14/12/2026 — AT-26 và AT-27 trên production, main aa718cc

Đối chiếu dương Pháp nhân với 6 phép lọc. Trial chưa có cá nhân QA có thể gán cho đơn hàng, chưa tìm thấy lý do tạm ứng. Web đã chuyển bản, một lần 502, ba lượt kiểm tra tiếp theo qua lúc 23h19. Cần kiểm tra Bảng chấm công trong phiên đã đăng nhập Chrome. [Chi tiết](test-reports/2026-12-14-at26-at27-trial576.md).

## 14/12/2026 — AT-26 và AT-27, Trial 576

Đã ngừng mẫu. Kiểm tra thay đổi bộ lọc sau khi lưu hồ sơ import, 36 ô ngân hàng trên API QA và 12 ô công thức trong Chrome cùng hồ sơ. Mở cảnh báo đúng ô #VALUE!, thử chốt và mở lại. Còn quyền nhóm, dữ liệu dương và nguồn ngoài. [Kết quả và giới hạn](test-reports/2026-12-14-at26-at27-trial576.md).

## 14/12/2026 — AT-26 và AT-27 trên production 04ea639

Web đã chuyển bản, API phát sinh chuyển từ 404 sang 401 khi không đăng nhập. Ba lượt kiểm tra tốt liên tiếp sau một lần 502. Chrome cùng hồ sơ Trial mở Bảng chấm công chuyển đến Đăng nhập, cần hậu kiểm có xác thực. Không tạo bảng dữ liệu thật. [Báo cáo Trial 575 và phần còn thiếu](test-reports/2026-12-14-at26-at27-trial575.md).

## 14/12/2026 — AT-26 và AT-27, Trial 575

Chrome cùng hồ sơ, tạo rồi ngừng mẫu 575. Bản nháp 11 người cho 2 hồ sơ import khớp trống, 9 hồ sơ nhỏ hơn hoặc khác 0. Đã thử lại trên API QA. Kiểm tra bốn khoảng Lương vị trí, hai lượt tính và mười ô hợp lệ trên API QA trước và sau chốt. Bổ sung API nhận phát sinh đã đối soát, thử chia theo ngày và hủy khi đã chốt. Điều kiện Lương vị trí chuyển từ gross sang POSITION_SALARY. Chưa có đối chứng dương cho nguồn này và CRM, tài chính trên Trial. Không bật bảng nhập liệu trên production. [Chi tiết, cấu hình và phần còn thiếu](test-reports/2026-12-14-at26-at27-trial575.md).

## 14/12/2026 — AT-26 và AT-27, production 7fa02e7

Đã xác nhận chuyển bản 18h13, kiểm tra Chrome cùng hồ sơ với Trial. Ngân hàng từ trống lên 81/81, thử Pháp nhân không chứa và hủy nháp. 486 mã chung đúng thứ tự cả 7 tab, khớp 2.411/2.430 ô. [Hậu kiểm, cách cấu hình và giới hạn](test-reports/2026-12-14-at26-at27-trial573.md). Còn nguồn Lương vị trí, pháp nhân dương, quyền nhóm, nguồn tự động CRM và tài chính, phân bổ dữ liệu tháng theo đoạn và đối chứng dương khác. Mẫu 571, 573, 574 đã ngừng. Hồ sơ QA 13158 không tài khoản. Không ghi dữ liệu thử production.

## 14/12/2026 — AT-26 và AT-27, mẫu 574

Đã kiểm tra lại 573 và tạo 574 chỉ với QA 13158, ngừng cả hai mẫu. Đối chiếu 81 lựa chọn ngân hàng. 6/6 ô khớp trên QA mở và đã chốt. Còn các trường hợp dương và tích hợp bên ngoài. Xem [báo cáo](test-reports/2026-12-14-at26-at27-trial573.md).

## 14/12/2026 — AT-26 và AT-27, đối chiếu 571 và 573

Chrome Trial đã ngừng cả hai mẫu. Sửa Pháp nhân không chứa khi thiếu giá trị, 22 mã tháng có nguồn nhập từ bảng HR-35 và xét đúng kỳ trước. Kiểm tra API thật, điều kiện quyền, bản chốt và tab Tháng trên Chrome QA. Còn đối chứng dương, nguồn lương vị trí, quyền nhóm và đồng bộ tự động. Không bật cấu hình dữ liệu thật. Xem [báo cáo](test-reports/2026-12-14-at26-at27-trial573.md).

## 14/12/2026 — AT-26 và AT-27, production dacc407

Đã chuyển bản và kiểm tra lại trên Chrome lúc 17h23–17h24. Thử cờ tính phép ở Ca làm việc, bốn danh mục, 100 điều kiện và bảy tab từ khóa. 464 mã chung đúng thứ tự, 2.303/2.320 ô khớp. Đối chứng chữ ký số 83 = 74 + 9, đã dọn 84 hồ sơ giả trên QA. Không lưu bản thử production. Còn 22 mã tháng thiếu nguồn ngoài cấu hình riêng, chưa xác nhận dương trên Trial cho một số nguồn, bộ lọc lương vị trí, pháp nhân và quyền qua nhóm. Xem [kết quả chi tiết](test-reports/2026-12-14-at26-at27-trial571.md).

## 14/12/2026 — AT-27, nguồn IS_TIMECHANGE_LEAVE

Trial có cờ riêng trên Ca làm việc, chọn được ngay cả khi không áp dụng giờ linh hoạt. Sửa nguồn đọc từ cấu hình ca. Chrome QA, API, lưu và kiểm tra bản chốt đã đạt. Đã đẩy e1028d4 và tiếp tục kiểm tra bản bổ sung. Xem [đối chiếu](test-reports/2026-12-14-at26-at27-trial571.md).

## 14/12/2026 — AT-26 và AT-27, Trial 571 và 572

Đã ngừng hai mẫu sau khi đối chiếu Chrome. Thêm bốn danh mục lọc, 13 mã tháng và bốn mã ca. QA đã thử 13 nguồn trước và sau chốt, khớp sáu công thức đơn tăng ca, kiểm tra lại khi hủy đơn. Còn 22 mã tháng ngoài cấu hình riêng, đối chứng lương vị trí, chữ ký số, pháp nhân và quyền nhóm. Xem [kết quả và giới hạn](test-reports/2026-12-14-at26-at27-trial571.md).

## 14/12/2026 — AT-26 và AT-27, production d0a0a2f

Đã phát hành cả hai thay đổi và kiểm tra trên cùng hồ sơ Chrome lúc 15h49. Danh sách → Giới tính chọn được cả ba giá trị. Bảy tab có 447 mã chung đúng thứ tự, khớp 2.227/2.235 ô với Trial 570. Đã hủy bản nháp, danh sách vẫn trống. Chưa đóng hai mục. Còn nguồn Lương vị trí, quyền nhóm, chữ ký số, pháp nhân, bốn mã ca và 35 mã tháng ngoài cấu hình riêng. Xem [báo cáo](test-reports/2026-12-14-at26-at27-trial569.md).

## 14/12/2026 — AT-26, điều kiện Giới tính

Trên Chrome, Trial hiển thị Chọn nhiều với Nữ, Nam, Khác. Helios production trước sửa chỉ hiện Nữ. Đã sửa danh mục và kiểm tra API khi lưu bộ lọc. Trong Helios QA, chọn Nam, Khác, Nữ rồi Escape giữ cả ba thẻ và hiển thị đủ ba hồ sơ Nữ. Xem [báo cáo 569 và 570](test-reports/2026-12-14-at26-at27-trial569.md).

## 14/12/2026 — AT-26 và AT-27, mẫu 570

Trial đã tính xong hai lượt và ngừng mẫu. Bổ sung tám từ khóa hồ sơ, bảo vệ truy cập và bản chốt. Đã thử API QA và đối chiếu 189 mã tháng chung trên Chrome. Còn 35 mã tháng và bốn mã ca ngoài cấu hình riêng, chưa đối chứng đủ điều kiện lương, pháp nhân, chữ ký và quyền nhóm. Xem [báo cáo](test-reports/2026-12-14-at26-at27-trial569.md).

## 14/12/2026 — AT-26 và AT-27, production 8f8cde7

Đã phát hành và kiểm tra dịch vụ lúc 14h54. Một lần 502, sau đó ba lượt ổn định, hai tệp CSS trùng khớp. CI bản sạch đạt, GitHub Actions bị khóa thanh toán. Đã đăng nhập và đối chiếu 439 mã chung trên bảy tab Từ khóa, tám toán tử và hai đầu khoảng Lương vị trí. Hủy bỏ, danh sách production vẫn trống. Mẫu Trial 569 đã ngừng. Phạm vi chưa khớp ghi trong [báo cáo 569](test-reports/2026-12-14-at26-at27-trial569.md).

## 14/12/2026 — AT-26 và AT-27, mẫu 569

Đã ngừng mẫu QA trên Trial. Cùng hồ sơ Chrome kiểm tra bộ lọc lương, bảy tab từ khóa, khớp thứ tự 439 mã chung. Đối chiếu API QA khi mở, chốt và mở lại. 42 giờ làm thêm có 12 bản ghi trên 11 ngày. Còn khác kết quả lọc lương, quyền cần đối chứng và nguồn ca, tháng. Giữ partial theo [báo cáo 569](test-reports/2026-12-14-at26-at27-trial569.md).

## 14/12/2026 — AT-26 và AT-27, hậu kiểm 1e15e6a

Production chuyển lúc 13h44, CSS khớp bản build. Web, API, worker, Redis và database ổn định sau một lần 502. GitHub Actions bị chặn thanh toán nên đã chạy lại toàn bộ CI trên bản sạch, đạt. Sau khi người dùng đăng nhập, đã kiểm tra trực tiếp production cùng hồ sơ Chrome với Trial lúc 14h06. Đúng thứ tự 10 mục chính sách chung, 9 mục trên mẫu và 412 mã chung của bảy tab. Còn 9 ô khác, 347 dòng riêng Trial và 80 dòng riêng production. Đã hủy bản nháp và tải lại chính sách, không thay đổi dữ liệu. Danh sách trống nên chỉ kiểm tra số công bằng dữ liệu Trial và QA. Hai mã tiếp tục partial theo [báo cáo 567 và 568](test-reports/2026-12-14-at26-at27-trial567.md).

## 14/12/2026 — AT-26 và AT-27, mẫu 567 và 568

Cả hai mẫu thử đã ngừng. Chrome cùng hồ sơ kiểm tra bộ chọn 10 mục, số công 6 chữ số thập phân kèm + hoặc CT và thứ tự 412 mã chung. API QA so 10 chỉ tiêu công tác, 3 hệ số làm thêm khi mở, chốt và mở lại. Giữ partial do bộ lọc lương, quyền và các nguồn còn thiếu. Xem [báo cáo 567 và 568](test-reports/2026-12-14-at26-at27-trial567.md).

## 14/12/2026 — AT-26 và AT-27, hậu kiểm 3d87338

Production chuyển bản lúc 12h31. Web, API, worker, Redis và database ổn định sau một lần 502. Chrome kiểm tra tách dòng từ trống đến hai điều kiện, bỏ chọn, Escape và Hủy bỏ, không lưu dữ liệu thật. Khớp 11 mã công tác, còn 12 ô khác trong 410 mã chung. Tài khoản BASIC thử vẫn khóa. Còn khác bộ lọc lương vị trí. Tiếp tục đối chứng quyền giám sát nhóm, pháp nhân, chữ ký số, công tác nhiều ca và các nguồn ngoài chấm công theo [báo cáo 565 và 566](test-reports/2026-12-14-at26-at27-trial565.md).

## 14/12/2026 — AT-26 và AT-27, mẫu 565 và 566

Đã ngừng hai mẫu Trial sau khi đo bốn đơn công tác và thay đổi phụ cấp giữa kỳ. Mẫu trống kế thừa chính sách chung, chọn Không tách dòng để ghi đè. QA đã xác nhận 2, 1 rồi 2 dòng, ký hiệu 0CT và 1CT, phụ phí 22222, số đơn qua đêm không đếm trùng và tổng giờ sau khi chốt. Chrome cùng hồ sơ kiểm tra bảy tab, còn 12 ô khác trên 410 mã chung. Giữ partial theo [báo cáo kiểm thử](test-reports/2026-12-14-at26-at27-trial565.md).

## 14/12/2026 — AT-26 và AT-27, hậu kiểm 5b1e4a4

Production chuyển bản lúc 11h36. Đã kiểm tra web, API, worker, database, Redis và quyền chưa đăng nhập. Chrome cùng hồ sơ Trial đã kiểm tra bộ chọn vị trí giám sát, chọn nhiều điều kiện tách, bảy nhóm từ khóa và Hủy bỏ. 18 ô khác trên 405 mã chung. Không ghi dữ liệu thử lên production. Hai mục giữ partial theo [báo cáo 563 và 564](test-reports/2026-12-14-at26-at27-trial563.md).

## 14/12/2026 — AT-26, AT-27, đối chứng tách lương 564

Đã ngừng mẫu 564 trên Trial sau khi nạp đúng ba người QA và đối chiếu bảng tháng 12 trên Chrome. QA trước sửa mất mốc P1. Sau sửa, ba dòng khớp 18/18 ô khi mở, chốt, mở lại. Giờ công là 28, 4 và 4. Thời lượng đơn qua biên kỳ xuất hiện đủ mỗi bên. Kiểm tra lại mẫu không tách và bốn quyền giám sát tương đối đều đạt. [Chi tiết](test-reports/2026-12-14-at26-at27-trial563.md).

## 14/12/2026 — AT-26, AT-27, LV-22, mẫu 563

Chrome cùng hồ sơ Trial và Helios QA đã kiểm tra năm lựa chọn giám sát theo vị trí và bảy tab từ khóa. QA khớp 2.007/2.025 ô chung. Thử ba đơn qua đêm trên Trial, ngừng mẫu 562 và 563. QA chạy sáu đơn qua dịch vụ, kiểm tra quyền theo đơn vị, tính lại, chốt và mở lại. Khớp 36 giờ, 4.5 công và 25 giờ thực. Chưa đóng hai mục, xem [phạm vi và giới hạn](test-reports/2026-12-14-at26-at27-trial563.md).

## 14/12/2026 — AT-26, AT-27, hậu kiểm ee4ce4e

Production đã đổi bản lúc 10h28. Sau một lần 502 đã qua ba lượt kiểm tra. Chrome cùng hồ sơ Trial đã kiểm tra Sửa phòng ban, bộ chọn giám sát, phạm vi trống và bảy bảng từ khóa. Hủy các bản nháp, không ghi dữ liệu thật. Trong 405 mã chung còn 52 ô khác, trước đó 342. BASIC 13155 đã khóa, mẫu 561 và 562 ngừng áp dụng. Không kích hoạt lại hoặc cấp thêm quyền để thử khi chưa xác định phạm vi và phí. Còn đối chứng nhóm, vị trí tương đối của giám sát, pháp nhân, lương vị trí, ký số, chốt công tác, nhiều ca, qua đêm, tách kỳ và nguồn ngoài chấm công. Xem [chi tiết đối chiếu](test-reports/2026-12-14-at26-at27-trial562.md).

## 14/12/2026 — AT-26, bộ chọn người giám sát

Đã so Chrome Trial với Helios QA, thêm duyệt theo phòng, tab nhóm, bộ lọc nhân sự và vị trí. Đã thử tách quyền tìm kiếm và xóa hết, dữ liệu biểu mẫu, chuyển tab và kích thước. Còn đối chứng vị trí tương đối của giám sát và quyền từng nhóm. [Báo cáo](test-reports/2026-12-14-at26-at27-trial562.md).

## 14/12/2026 — AT-26 và AT-27, tổng công công tác

QA giám sát trống, phòng ban, tất cả qua chốt đạt 0/2/3 với quyền đọc đủ. Trial 561 và QA tháng 12 khớp 50 giờ và 6.25 công khi gộp công tác với làm thêm. Đã thử chặn chốt khi đơn thay đổi. Chrome đã đối chiếu 405 dòng từ khóa chung trước sửa, cập nhật 150 dòng. Cả hai item còn partial, xem [kết quả và giới hạn](test-reports/2026-12-14-at26-at27-trial562.md).

## 14/12/2026 — AT-26, AT-27 và HR-09

Production 54f96fb đã kiểm tra bộ chọn tạo phòng ban, giám sát bảng công và 65 ô từ điển trên Chrome. QA khớp đơn 129 và ngưỡng năm độc lập trên sáu kỳ sau đơn 547. Đã khôi phục mẫu thử, giữ tài khoản BASIC ở trạng thái khóa. Bổ sung Sửa trong menu chuột phải của danh sách phòng ban sau khi phát hiện thiếu đường vào trên bản này. Xem [chi tiết](test-reports/2026-12-14-at26-at27-trial562.md). Cần kiểm tra lại menu sửa sau khi triển khai, không lưu dữ liệu thử trên production.

## 14/12/2026 — AT-26 và AT-27, Trial 562

Đã gỡ giám sát thử, khóa BASIC và ngừng mẫu. Chrome Trial và component QA đã kiểm tra chọn, xóa và để trống phạm vi. Kiểm tra API QA với 3 người, thu hồi khi chốt và 18 ô công tác. Xem [biên bản và giới hạn](test-reports/2026-12-14-at26-at27-trial562.md). Cả hai mục còn partial. Hậu kiểm sau phát hành cần kiểm tra lại trang Phòng ban, mẫu và từ khóa bằng tài khoản đăng nhập.

## 14/12/2026 — AT-26 và AT-27, hậu kiểm production df16a55

Đã xác nhận trên Chrome sau đăng nhập. Năm bộ chọn đúng 9, 5, 4, 3, 2 lựa chọn, giữ kích thước sau khi xóa. So lại 45 dòng từ khóa mới trên production với Trial 561, khớp 225/225 ô. Đã hủy bản nháp, danh sách vẫn trống. Bản web qspHwO8rWAbuYrMG6snY- hoạt động ổn định sau lúc chuyển bản. CI cục bộ trên bản sao sạch đạt 1.851 kiểm thử, GitHub Actions bị chặn thanh toán. Đã tạo và duyệt đơn 545 trên Trial. Tổng hai đơn 42 giờ, khớp 8/8 giá trị tại cả ba trạng thái chốt trên QA. Đơn 546 thêm 160 giờ. Khớp 40/40 giá trị tháng 8–12, số dư năm 160, 120, 80, 40, 0. Tháng 10 QA sử dụng dữ liệu ngày mẫu do khóa kỳ. Mẫu 561 đã tắt lại. Chưa có tài khoản Trial thứ hai. Đối chiếu thêm 16 lượt đọc có và không có quyền trên tài khoản QA không quản trị. Cả hai mã vẫn partial. Xem [phạm vi kiểm tra và phần còn thiếu](test-reports/2026-12-14-at26-at27-trial561.md).

## 14/12/2026 — AT-26 và AT-27, hạn mức làm thêm và mẫu 561

Chrome cùng hồ sơ đã kiểm tra bản 3d7dba1 trên production, 100 trường chung, bảy tab từ khóa và hủy bản nháp. Mẫu Trial 561 đã ngừng. Đơn thử 544 được duyệt trên 13156, 5 giờ tính 0,625 công dù không có ca. QA khớp Trial khi đặt ngày tiêu chuẩn, ca nặng nhọc và khi bỏ cả hai ngưỡng. Đối chiếu 225 ô mới, vị trí cấu hình và thông tin chung. Chốt giữ nguyên số dư khi thay đổi dữ liệu tháng trước. Xem [kết quả và giới hạn đối chiếu](test-reports/2026-12-14-at26-at27-trial561.md).

## 13/12/2026 — AT-26, ngày ký hợp đồng chính thức trong Danh sách

Trial 7312 và Chrome QA cùng hồ sơ khớp 1, 0, 1 khi lọc ngày 01/10, 02/10 rồi 01/10 trên hồ sơ có hợp đồng chính thức để trống ngày ký. Hai kiểm thử tái hiện lỗi đã qua sau sửa. Kiểm tra cả API options, điều kiện PostgreSQL, chốt và mở chốt. Giữ ngày hồ sơ nếu đã có. Xem [biên bản 560](test-reports/2026-12-13-at26-at27-trial560.md). Còn thiếu đối chứng dương pháp nhân, lương vị trí, chữ ký trên hồ sơ thử và tài khoản Trial thứ hai.

Production sau a0c96e4 hiển thị F297GS3sKAtERHqCpRKDb. Ghi nhận 502 trang đăng nhập và worker tạm ngừng lúc 22:38:21. Ba lần kiểm tra từ 22:38:46 đến 22:39:12 đều đạt, 4 API ẩn danh bị chặn. GitHub Actions báo khóa thanh toán. Đã chạy lại chuỗi kiểm tra CI bằng bản sao sạch trên Node 22, cấu hình mẫu, npm ci, Prisma, kiểm tra kiểu, lint 84 cảnh báo 0 lỗi, test, audit strict và build. Tổng 1.835 ca trước sửa lọc ngày, 1.837 ca sau sửa đều đạt.

## 13/12/2026 — AT-26 và AT-27, đối chiếu quỹ phép, phụ cấp và hợp đồng

Bản b1f92f3 chuyển sang KUMmmg-y5UkdzWaksMYhc. Trang đăng nhập trả 502 và worker tạm ngừng tại lần đo 22:15:58. Từ 22:16:23 đến 22:16:49 ba lần kiểm tra đều đạt, DB, Redis và worker hoạt động, bốn API từ chối truy cập ẩn danh.

Trial 560 đã ngừng hoạt động sau khi thử. Đã bổ sung sáu từ khóa quỹ phép, ngày theo thành phần phụ cấp, ngày hiệu lực thay cho ngày ký trống của hợp đồng chính thức và tên hình thức làm việc. Kiểm tra API QA qua chốt và mở chốt. Chrome cùng hồ sơ, 20 dòng mới khớp 100 ô. Toàn bộ 151 mã tháng chung còn khác 29 ô. Xem [kịch bản và giới hạn](test-reports/2026-12-13-at26-at27-trial560.md). Hai item vẫn partial. Ưu tiên đối chứng bằng người xem thứ hai của Trial và nguồn giờ làm, dữ liệu phạt đơn vắng, tăng ca vượt mức, CRM và tạm ứng.

## 13/12/2026 — AT-27, đối chứng thêm trên Trial 560

Sau khi đẩy 177152f, đăng nhập production có một lần 502 lúc 21:58:34. Bản web gM9pwOqTAcbPFBRFFlHb4 ổn định lúc 21:59:00, 21:59:13 và 21:59:25. DB, Redis và worker hoạt động, bốn API có xác thực trả 401 cho yêu cầu ẩn danh.

Đã tạo thêm nhân sự thử 13156 và sáu khoảng tự động giới hạn tháng 12 cho ba hồ sơ QA. Thêm PENALTY_MONEY_DEPART theo từng người và FULL_CHECKINOUT khi các khoảng liền nhau phủ toàn kỳ. Đã ngừng mẫu 560. Kiểm tra Helios qua API QA gồm quyền lương, chốt, mở chốt và thay đổi quy tắc. Chrome cùng hồ sơ khớp 70 ô từ điển của 14 từ khóa, dùng dữ liệu API QA. Xem [biên bản 560](test-reports/2026-12-13-at26-at27-trial560.md) cho các phần còn thiếu.

## 13/12/2026 — AT-26 và AT-27, Trial 560

Đối chiếu Chrome trên 560, đã ngừng mẫu sau thử nghiệm. Thêm lựa chọn quyền xem tương đối, giám sát và cặp phòng ban với vị trí ở Công → Danh sách. Thêm 12 từ khóa tháng. Hai quyết định thử trên 13155 phân biệt khoản đã nộp và trừ lương. Kết quả tiền phạt trống → 0 → 23.789 cùng lý do khớp API QA. Kiểm tra chốt, mở chốt, gỡ vị trí và giám sát. Chưa có người xem thứ hai cùng phòng trên Trial, dữ liệu lọc dương cho pháp nhân, lương vị trí, chữ ký, cờ phạt đơn vắng và nguồn tổng hợp liên phòng. Xem [biên bản 560](test-reports/2026-12-13-at26-at27-trial560.md).

## 13/12/2026 — Hậu kiểm triển khai AT-26 và AT-27

Đã đẩy cd1036c rồi 369ddd4, main từ xa trùng 369ddd4 lúc kiểm tra. Sau cd1036c, trang đăng nhập có một lần 502 lúc 20:39:29, sau đó bản web iO9WMmvC8i_JbBBeyNlbc ổn định ba lần. API attendance-template-shares trước đó 404 đã trả 401 khi không đăng nhập. Tab Chrome người dùng từng đăng nhập khi vào đường dẫn mới đã về /login dù Ghi nhớ đăng nhập đang bật. Lúc 20:54:54 khi cập nhật tiếp, cả đăng nhập và health trả 502 ở một lần đo. Lúc 20:55:20, 20:55:33, 20:55:45 bản web 899wvJFwNl9jBGHGzTlWL và health đều trả 200, DB, Redis và worker up, heartbeat tăng, cả bốn API yêu cầu xác thực đều 401 khi không đăng nhập. Không đọc trực tiếp SHA container. Kiểm thử cuối 1620 unit, 117 E2E, 73 UI policy, audit strict 0 lỗi, typecheck và build đạt, lint 84 cảnh báo 0 lỗi. Đã tải lại [Công → Danh sách trên production](https://office.sunrockgroup.vn/user/attendance?month=2026-12&view-list=1) trong Chrome sau đăng nhập. Chuyển tháng 12 → 11 → 12/2026 cập nhật đúng URL, tiêu đề và trạng thái trống. Có các cột chọn, tên bảng, trạng thái, phòng ban và vị trí áp dụng. Tài khoản không có bảng được chia sẻ ở hai tháng này nên phần chi tiết và xuất Excel có dữ liệu chỉ kiểm tra ở QA. Không tạo hồ sơ hay mẫu trên production.

## 13/12/2026 — AT-26 và AT-27, phạm vi người xem trên Trial 559

Chrome trên cùng hồ sơ Trial và QA. Nhân bản 558 chỉ có hai nhân sự QA thành 559. Chia sẻ trực tiếp cho chính tài khoản thử. Tất cả trả 2 dòng và 12 ô khớp bảng quản trị. Phòng ban, Chi nhánh, Công ty đều hiện bảng nhưng trả 0 dòng ngoài phạm vi. Đã chuyển mẫu 559 về Không hoạt động và kiểm tra mất khỏi danh sách. Helios đã áp phạm vi này riêng khi mở từ Công → Danh sách, kể cả chủ mẫu hoặc quản trị, khi chốt và xuất mọi trang. Không ảnh hưởng quyền quản lý bảng. [Chi tiết hậu kiểm](test-reports/2026-12-13-at26-at27-trial555.md).

## 13/12/2026 — AT-26 và AT-27, danh sách cá nhân và nhóm kết quả

Đối chiếu trên Chrome với [danh sách Trial](https://trial.1office.vn/user-board-attendance?month=12&year=2026&view-list=1&customMenu=user%3FcustomMenu%3Duser-board-attendance) và bảng QA 558. Helios đã có Công → Danh sách, đọc theo tháng, phân trang, xuất Excel, kiểm tra lại quyền. Mở cả hai bảng Helios bằng component thực với dữ liệu từ API QA. Nhóm động theo mã nghỉ, giờ bù tách khỏi ngày phép năm. Không thay đổi bộ đánh giá công thức hoặc ghi lại các kỳ đã chốt. [Bằng chứng và giới hạn](test-reports/2026-12-13-at26-at27-trial555.md). Còn đối chứng dương Pháp nhân, Lương vị trí, HAS_PENALTY, nguồn ngoài và quyền tương đối, giám sát. Giữ partial cho cả hai.

## 13/12/2026 — Hậu kiểm có đăng nhập trên production sau be03ce7

Chrome trên tab người dùng đã xác thực, danh sách → Tạo nhanh → Bảng chấm công. Hai ô chọn rộng 324 và 218 px, cao 48 px, ngang cách 8 px, dòng cách 12 px. Gõ “an” có 9 kết quả Vị trí tại phòng ban. Chọn một cặp ở tab Vị trí, Xem theo chưa chọn, có đủ Tất cả, Công ty, Chi nhánh, Phòng ban. Chọn Chi nhánh, dòng 2 còn 8 cặp và không có cặp vừa chọn. Escape, bỏ dòng 2, chuyển sang Công thức chấm công và quay lại vẫn giữ cặp và phạm vi. Có từ khóa SALARY_REAL, SALARY_TYPE_CB, SALARY_TYPE_P1, DATE_CHANGE_SALARY, SALARY_ALLOW_TAX, COMPENSATORY_USE, HAS_PENALTY. Hủy bỏ bản nháp, danh sách Tất cả vẫn 0. Không cấp quyền, lưu mẫu hay chạy tính công thật. Health lúc 19:59 OK. Kết quả số và quyền sau khi chuyển phòng đã kiểm tra riêng trên QA.

## 13/12/2026 — Hậu kiểm be03ce7 lúc 19:43

Nhánh main từ xa ở be03ce7. Đăng nhập trả 502 và worker down lúc 19:42:32. Bản web SXXx8rUsMZsEZYNdvhD4L thay 1HIfTSKRSvtCh8Vf5MXx-. Lúc 19:42:57, 19:43:10 và 19:43:22 trang đăng nhập và health đều 200, database, Redis, worker up, heartbeat tăng. Ba API yêu cầu đăng nhập trả 401. Chưa đọc trực tiếp SHA trong container. Chrome cùng hồ sơ mở lại [Bảng chấm công](https://office.sunrockgroup.vn/user/attendance/timesheet/boards?status=all&page=1) thì chuyển tới đăng nhập, Ghi nhớ đăng nhập đã bật. Trước phát hành đã kiểm tra UI production c857e15, sau phát hành còn phải mở lại form, thử Vị trí tại phòng ban trong bản nháp rồi hủy. Không lưu mẫu hoặc cấp quyền production.

## 13/12/2026 — AT-26 và AT-27, Chrome production và Trial 558

Đã xác nhận form production c857e15 sau đăng nhập trên Chrome HELIOSOFFICIAL. Đã hủy bản nháp, 0 mẫu trước và sau. Trial 558 xác nhận CB và P1 theo đầu kỳ khác gross cuối kỳ. Đã sửa tính theo đoạn và bổ sung tổ hợp Vị trí tại phòng ban. Đã thử component trên Chrome và kiểm tra API QA kể cả thu hồi quyền do chuyển phòng, chốt mã hóa và mở chốt. [Bằng chứng, cách thử và phần còn thiếu](test-reports/2026-12-13-at26-at27-trial555.md). Cần hậu kiểm sau khi đưa thay đổi này lên main.

## 13/12/2026 — Đã phát hành c857e15 và kiểm tra lúc 19:08

Đã đưa c857e15 lên main. Web chuyển sang 1HIfTSKRSvtCh8Vf5MXx- sau một lần HTTP 502 lúc 19:06:50. Ba lần đo tiếp theo đều đạt. Tải lại Chrome HELIOSOFFICIAL trên đúng tab production đã quay về đăng nhập. Chưa xác nhận UI sau đổi bản. [Hậu kiểm AT-26 và AT-27](test-reports/2026-12-13-at26-at27-trial555.md). Còn đối chứng các nguồn Trial ghi trong phiếu, chưa đóng hai mục.

## 13/12/2026 — AT-26 và AT-27, kiểm tra lại production và Trial

Chrome HELIOSOFFICIAL đã kiểm tra production sau đăng nhập, tái hiện mất bộ lọc và chồng chữ ngày. Đã sửa giao diện, kiểm tra nhóm quyền động, các tổng phụ cấp và cờ phạt từng dòng. [Kết quả và giới hạn kiểm chứng](test-reports/2026-12-13-at26-at27-trial555.md). Cần đối chiếu tiếp nguồn lương vị trí, pháp nhân, các tổ hợp quyền đặc thù, P1 nhiều mốc và phạt dương. QA toàn trang chưa có phiên, đã kiểm tra component và API riêng.

## 13/12/2026 — Hậu kiểm AT-26 và AT-27 lúc 18:16

main aed4175. Web production đã đổi bản dựng, API 502 một lần khi chuyển rồi 3 lần kiểm tra đạt. Còn hậu kiểm toàn trang sau đăng nhập Chrome HELIOSOFFICIAL. [Phiếu đối chứng 555, 556, 557 và số đếm chữ ký](test-reports/2026-12-13-at26-at27-trial555.md). Không tạo tài khoản tính phí. Hai item vẫn partial do nguồn phạt dương, lương vị trí và pháp nhân chưa đối chứng đầy đủ.

## 13/12/2026 — AT-27, chuyển năm và hết hạn

[Trial 557 và Helios QA](test-reports/2026-12-13-at26-at27-trial555.md) khớp tháng 1, 3, 4 và 5. Chrome HELIOSOFFICIAL dùng Thêm người và Tính toán từng kỳ trên mẫu riêng. Tồn 2 giờ tới hết tháng 3, tháng 4 hết hạn không ghi sử dụng. API QA đúng sau chốt, mở chốt. Giữ partial cho tới khi xác nhận được nguồn phạt dương, các điều kiện lương vị trí, pháp nhân và chứng thư đã cấp. Cần kiểm tra lại toàn trang sau đăng nhập production.

## 13/12/2026 — AT-27, xác nhận chuyển quỹ trên Trial 556

Chrome HELIOSOFFICIAL đã tạo quỹ QA 13155, tăng 2,5 giờ tháng 11, cộng 1,25 và sử dụng 0,75 giờ tháng 12. Trial tính 100% cho USE −0,75 và REST 3. API QA đúng cả hai tháng và sau chốt, mở chốt. [Bằng chứng 555 và 556](test-reports/2026-12-13-at26-at27-trial555.md). Giữ nguyên kỳ chốt cũ. Còn kiểm chứng chuyển năm, nguồn phạt dương, bộ lọc pháp nhân, lương vị trí và chữ ký đã cấp.

## 13/12/2026 — AT-26 và AT-27, đối chứng Trial 555

[Phiếu kiểm tra](test-reports/2026-12-13-at26-at27-trial555.md) ghi số liệu 13154 và 13155. Chrome đã đo menu ngày và văn bản, bộ lọc chữ ký chưa tạo và component Helios độc lập. API QA khớp 12/12 ô tháng trước chốt, sau chốt và sau mở chốt. Cả hai item còn partial. Chrome QA và production đang hiển thị đăng nhập, cần xác minh toàn trang sau phát hành.

## 13/12/2026 — Hậu kiểm AT-26, AT-27 và LV-17 trên production

Đã phát hành c9f86d7. Ba lần kiểm tra liên tiếp đạt sau chuyển bản. Đã mở lại ba trang trên Chrome HELIOSOFFICIAL, thử hai dòng không lưu. Đơn 339 trên Trial đang chờ duyệt vẫn chiếm cả hạn mức tháng và tuần, đã thử bằng giờ không trùng. HTTP tạo hộ trên QA trả 400 khi vượt hạn mức, không thêm đơn. Xem [kết quả và phạm vi chưa xác minh](test-reports/2026-12-13-at26-at27-month.md). Không phát hành lại chỉ để cập nhật ghi chú hậu kiểm.

## 13/12/2026 — AT-26, AT-27 và LV-17 sau đăng nhập production

Chrome kiểm tra bản 9b58c45. Thứ tự 100 trường chung, 8 toán tử Lương vị trí, chế độ Đối tượng, 13 cột lý do và 110 ô từ khóa trùng mẫu. Không ghi production. [Đơn thử Trial 339 và kết quả QA](test-reports/2026-12-13-at26-at27-month.md) xác nhận giới hạn theo từng khoảng cùng lý do trong kỳ. Đã sửa và kiểm tra sau khi tái hiện lỗi. Giữ partial cho đối chứng dương bộ lọc lương, pháp nhân, chứng thư, cờ phạt và chuyển quỹ liên năm.

## 13/12/2026 — AT-26, AT-27 và LV-17

Chrome cùng hồ sơ đã so sánh mẫu 554, từ khóa tháng, báo cáo sau chốt, danh mục và đơn vắng nhiều dòng. Đã thử nội dung 65 ô, thứ tự 127 mã chung, tính lại 100%, 6 kết quả khớp, lưu mã hóa, kiểm tra phiên bản và lịch sử. Chi tiết và giới hạn còn lại trong [báo cáo](test-reports/2026-12-13-at26-at27-month.md). Giữ partial cho AT-26 và AT-27. Cần đối chứng dương bộ lọc lương, pháp nhân và chữ ký, phạt vắng và quỹ liên năm trên Trial. Không yêu cầu Safari.

## 13/12/2026 — AT-27, AT-26 và AT-36 sau bản 0e87902

Bản 0e87902 đã chạy trên production, hai API mới trả 401 và ba lần health đạt. Đã tạo mẫu Trial 553 tách khỏi 551, đo được COUNTIF theo tên lý do. Bổ sung MEETINGS!REASON từ hai tên danh mục chuẩn, loại bỏ ghi chú riêng. Chrome QA 3184 đối chiếu đủ 45 ô từ khóa vắng mặt, phím Escape và kiểm tra tràn ngang. Kiểm thử 1579 đơn vị, 115 tích hợp, 66 UI, typecheck, build API/web và lint đạt. Chi tiết [kiểm tra phát hành](test-reports/2026-12-13-attendance-release.md). AT-36 đã đóng theo phạm vi danh mục, AT-26 và AT-27 còn các giới hạn nêu trong báo cáo.

## 13/12/2026 — AT-26, AT-27, AT-36, kiểm tra trước phát hành

Đã kiểm tra trên Chrome cùng hồ sơ Trial và Helios QA. Mẫu nhân sự có đủ 100 lựa chọn trên dữ liệu thử, lọc kết hợp 3 → 2 → 1 → 0, kiểm tra cả phân quyền lương, mã hóa và công thức. AT-36 đạt phạm vi danh mục. AT-26 và AT-27 còn các giới hạn đối chứng ghi trong [báo cáo](test-reports/2026-12-13-attendance-release.md). Đã kiểm tra nâng cấp từ 44644e3 trên DB sạch, 17 migration, diff rỗng. QA hiện dùng web 3184 qua 3183 và API 4192 với DB helios_at262736_expand_1312, không dùng lại API 4182 với schema thử cũ. Quy trình phát hành qua main và bộ kiểm tra trên VPS160.

## 13/12/2026 — AT-36, AT-57, AT-27, AT-26 và HR-35

Bản mã 2d009d5 trên nhánh codex/AT-26-27-36-completion đã kiểm tra trên Chrome và DB QA. Đã chạy lại ba chế độ qua đêm, nghỉ giữa giờ, hai ca liên tiếp và chốt/mở chốt. Đã khôi phục cấu hình QA. Đối chiếu chỉ đọc 789 bản ghi cấu hình, lịch sử và kỳ chốt không cần chuyển đổi thêm. Chưa triển khai 16 migration lên production.

Đã vào được Chrome HELIOSOFFICIAL tại QA 3184. Không cần đăng nhập lại để tiếp tục phiên đang mở. Hướng dẫn cũ về Safari đã được thay thế. Chi tiết phép đo và các giới hạn ở [báo cáo Chrome](test-reports/2026-12-13-attendance-chrome.md).

- Bảng chấm công có menu trạng thái, tùy chỉnh tab, nhóm điều kiện lọc theo tài khoản và ba kiểu xem. Đã kiểm tra tab QA AT36 1312 cho kết quả 1/49 sau tải lại, đóng khung bằng chuột, cột riêng, tab công thức, công chuẩn, từ khóa, điều hướng báo cáo. Bảng phân ca cuộn 850 px không đè cột.
- Bổ sung tự tạo ba danh mục Import có phân cấp, mặc định rỗng, chỉ cấp quyền toàn công ty. Thử ghi hai người cùng danh mục, kiểm lại, thử xung đột và hoàn tác toàn bộ trên DB QA.
- Nghiệm thu đơn làm thêm ở hai bước duyệt, tạo nhanh lý do, thêm giờ nghỉ, GPS, hai dòng chốt khác nhau trên Chrome. Báo cáo ca qua đêm đạt 100% sau tính bổ sung ngày 13/12, chạy lại không thay đổi.
- Còn năm nguồn lọc chưa có bằng chứng dương, trường hợp phạt vắng, quỹ bù liên kỳ, tổ hợp nhiều cặp chốt và dữ liệu nhập liên kết, bảng con. Chưa đóng ba AT hoặc phát hành production.

## 12/12/2026 — AT-26, AT-27, AT-36 và LV-18, LV-34 trên Chrome

Theo yêu cầu của chủ dự án, AGENTS.md dùng Google Chrome cho cả Trial và Helios. Đã cập nhật cùng nội dung ở checkout gốc và nhánh `codex/AT-26-27-36-completion` (9d0ba27). Các ghi chú trước đây về yêu cầu mở Safari đã hết hiệu lực.

- Đối chiếu Chrome HELIOSOFFICIAL trên Trial, đơn 542 và Tạo mới đơn làm thêm cho người khác. Chi tiết gồm 9 cột. Lý do có tìm kiếm, Tạo nhanh, popup 620 px với tên và trạng thái, tối đa theo tuần/tháng, yêu cầu chốt, phòng ban, vị trí, người dùng, mô tả và nhiều cặp Nghỉ từ/Nghỉ đến. Đã mở thêm một dòng nghỉ trên bản nháp, không lưu Trial. GPS và Wifi là hai trường tìm kiếm chọn nhiều. Chưa chứng minh được trường hợp chọn địa điểm có kết quả trên Trial.
- Helios thêm danh mục lý do, kiểm tra quyền cấu hình và phạm vi, giới hạn số lần, ngoại lệ theo người dùng, chốt bắt buộc, loại trừ nghỉ giữa giờ. Trường GPS/Wifi đọc danh mục hoạt động theo cấu hình, chỉ trả mã định danh, tên và loại, xác thực lại khi lưu. Bộ chọn nhiều dùng component chung. Toàn bộ các dòng dùng chung thanh cuộn ngang. Hai migration mới đã áp dụng trên DB QA riêng.
- Tách cặp chốt trước khi gộp đầu/cuối, tránh ghép hai ca ban ngày không nhãn thành tăng ca đêm. Lưu số phút nghỉ bù theo ngày gốc trong giao dịch cấp quỹ và tính lại. Bảng phân ca loại dòng tính công khỏi quỹ bù, đọc số giờ từ phút thay vì đổi ngược ngày đã làm tròn. Dữ liệu lịch sử thiếu nguồn phút dùng phân bổ sổ cũ. Số dư ngày vẫn giữ độ chính xác 0,01 ngày.
- Trên API và DB QA, một giờ thực cho 1 giờ hiển thị và 0,12 ngày. Sửa chốt lần lượt thành 0,5 và 1,5 giờ rồi hủy về 0. Kiểm tra đơn khác 18–20 giờ, nghỉ 18:45–19:00 còn 105 phút, chốt 18:30–19:30 cho NB và CAL_NB cùng 0,75 giờ, hai dòng tính công cộng 2 giờ, quỹ 0,09 ngày. Đã hủy và kiểm tra tổng ghi sổ bằng 0. Lý do thử đã tắt, cấu hình QA được khôi phục.
- 1.558 unit, 115 tích hợp và 65 kiểm thử quy tắc UI đạt. Typecheck, build API và webpack web đạt. Lint 0 lỗi, 84 cảnh báo. Audit chức năng 0 lỗi. GitNexus so với origin/main báo mức rất cao trên 584 luồng trước khi thêm các tệp mới vào staging.
- Chưa nghiệm thu giao diện mới sau đăng nhập trên Helios Chrome. Chưa đối chiếu đủ năm nguồn lọc hệ thống, nhập dữ liệu liên kết, HAS_PENALTY có giá trị 1, điều kiện phát sinh quỹ bù trên Trial, ca qua đêm phức tạp và luồng tự tạo đơn theo phạm vi. Ba AT vẫn partial, chưa phát hành.

## 12/12/2026 — AT-27/36, LV-34: Chốt theo thời gian chấm thật

Trial542 đăng ký18–20, chốt18:30–19:30 trảNB1/CAL1 hoặcpaid1; thiếu chốt không có giờ NB. Đã khôi phục đơn/mẫu552100%gốc. Nguồn API lấy giao của cửa sổ duyệt với chốt thật/đơn bổ sung được duyệt; không lấy autoattendance hoặc chốt mượn từ OT khác để hoàn tất dòng yêu cầu Chốt. Giữ yêu cầu cũ và độc lập từng dòng. Quỹ dùng định mức đã lưu trên đơn, nguồn snapshot mỗi ngày, khóa đồng bộ với hủy/duyệt, delta sổ cái và audit. API thật đã kiểm hai lần tính đồng thời, sửa/mất giờ ra, cắt giờ ở biên, chốt/mởchốt mẫu, đua hủy không cộng lại; fixture được dọn/settingQA khôi phục. 1546unit189/115E2E18/types-buildAPI đạt, lint toàn repo0lỗi/85cảnh báo có sẵn;65UI và audit strict đạt.

Phép thử quỹ riêng543/QA13147 sau ngày đang làm việc vẫn0 dù đã tính bảng công/quỹ; đây là điểm chưa xác định của nguồn, không suy thành quy tắc. Đơn543 đã hoàn duyệt và mẫu551 trả lại13148, đã xác nhận551100%/roster gốc/kết quả100 và quỹ0. Đo trực tiếp nhãn bước duyệt Trialh20/font11/r4, pending#ffb014/#ffefcf và approved#13ce74/#c5f1dc; code đã sửa có điều kiện, build/hậu kiểm cuối đang thực hiện. Safari native vẫn không thấy cửa sổ; chưa tuyên bố UI đạt. Còn phân bổ quỹ qua tháng, giờ không phân loại qua ngày và toàn bộ gaps HR35/HR39/bộ lọc/nguồn liên phân hệ đã bàn giao. Ba AT/LV34 vẫnpartial, chưa production. [Bằng chứng](test-reports/2026-12-12-overtime-request-compensatory-recording.md).

## 12/12/2026 — AT-27/36, LV-34: duyệt và tính giờ nghỉ bù từ đơn

Trial542 đã đo lựa chọn cuối từng dòng NB2 hoặc paid2, hoàn duyệt và khôi phục mẫu552100%baseline. Bổ sung DTO/quyền/phiên bản/giao dịch/audit, chỉ quyết định hoàn tất duyệt được đổi từng dòng. Form Kiểu/Chốt độc lập mỗi dòng; giữ API cũ. Nguồn NB từ đơn tách khỏi ledger ca nên tính lại không cộng quỹ lần nữa. API thật xác nhận mixedNB2/paid2, concurrency201/409, stale/duplicate rollback, tín dụng0,25 một lần, hủy thu hồi0, chốt giữ2/mởchốt0. Safari đã thử lỗi thiếu cấu hình, lưu quỹ QA/480phút và duyệt NB/work thành công; DB+tính lại đúng. Đã hủy fixture đã áp dụng và khôi phục policy QA=null. 1527unit187/115E2E18/65UI/types/buildAPI-webpack/lint0 đạt. Còn hậu kiểm màu/spacing bản UI cuối, audit/detect/commit; Chốt=Có cần đối chiếu nghiệp vụ thật nên LV-34partial. Chưa production/full3 vẫn partial. [Chi tiết phạm vi và bằng chứng](test-reports/2026-12-12-overtime-request-compensatory-recording.md).

## 12/12/2026 — AT-27/36: giờ nghỉ bù từ ca làm thêm cố định

TrialcaQA962/plan1090/QA13152/chốt22–06: SHIFTS NB0, OVERTIMES NB7, ca chính1. Đã hoàn duyệt đúngplan1090, khôi phục6formulasQA552 và tính100% về8/1.999722/zeros. Nguồn mới giữ riêng phút/khoảng nghỉbù theo ngày, không cộng vào giờ làm thêm tính công; sửa engine dựngbảngOT bỏqua ngày cópaidOT0. API thật lưu/mở/chốt7→chốtra05giữ7/mởchốt6/khôiphục7/legacy-null đạt. 1513unit187/115E2E18/65UI/typesAPIweb/buildAPI+webpack/lint0 đạt; Safari report6cột1/0/0/7/7/0+scrollcốđịnh và từđiểnCa/Làmthêmnhãn0.5/2.5/mặcđịnh/Escapefocusđúng đạt. Còn đơn làm thêm đổi bù/quỹ bù và các gaps full3; chưaproduction. [Báo cáo](test-reports/2026-12-12-attendance-compensatory-keywords.md).

## 12/12/2026 — AT-27/36: OVER theo đúng ngày nguồn Trial, Safari bản mới

TrialQA552 ba chế độ cho OVER0/6/6; phép đo ngày trảSHIFTS600/DATES6, chứng minh hai bảng ghi vào ngày khác nhau. Đã khôi phụcglobal0/côngthức6cột/kếtquả100%banđầu. Bổ sung hai nguồn có provenance theo ngày, giữ chốt, legacy-null; API thật đạt đủmatrix/chốt-mởchốt/break/carry/cleanup. Safari bảng từkhóaCa+Ngày có vídụ23/môtả đúngmẫu, Escape vềfocus; báo cáo12cột chế độfull8/7.999722/2/0/6/0/6/0/6/0/600/6 vàca nghỉ4đêm2ngày đúng, kéo ngang không đè cột. Policy clone đã trảnone. 1509unit187/115E2E18/65UI/APIwebtypes/buildAPI+webpack/lint0 đạt. Chưaproduction/full3vẫnpartial. [Báo cáo](test-reports/2026-12-12-attendance-overnight-keywords.md).

## 12/12/2026 — AT-27: đo ba chế độ qua ngày trên Trial, sửa nguồn công thức

Trial552,QA13152,plan1089,22:00–06:00: không tách8/1.999722/0/0; tách2/1.999722/0/0; tính đủ ca8/7.999722/2/6 (WORKHOUR/DAY/TODAY_NIGHT/NEXTDAY_NIGHT). Cấu hình chung đã khôi phục0, tải lại và mẫuQA100%trở kết quả gốc; quyền thử hai chế độ đã dùng xong. Bỏ alias sai DAY=WORKHOUR; giữ trace khoảng làm thật và số liệu ca trước chia ngày, tách giờ chuyển tới khỏi ca ngày sau/công lễ. API thật3chếđộ/lưu/chốt/mởchốt/sửa giờ/legacy-null đạt. Hai ca đêm liên tiếp không chia lại giờ đã chuyển từ ca trước; API xác nhận [120,480,360] phút và công thức4/16 giờ ở split/split_full, fixture tạm đã dọn. Safari bản cuối none và cuộn ngang6cột đạt; chế độ1/2 UI cuối chưa nghiệm thu. 1502unit187/115E2E18/APItypes-build/lint0/auditstrict0 đạt; Safari từđiển DAY+4nguồn mới/Escape về đúng focus/tab đạt. Chưa push/production, ba item vẫn partial. [Bằng chứng và giới hạn](test-reports/2026-12-12-attendance-overnight-keywords.md).

## 12/12/2026 — HR-35 / AT-26/36: import ánh xạ và trường tùy chỉnh

Trial đã chạy đủ ba tệp được người dùng cho phép: 3985 tạo 2/2, 3986 ghi đè giữ nguyên ô trống trên hồ sơ, 3987 cảnh báo hai giá trị cũ/mới và chỉ ghi sau xác nhận. Không còn chờ quyền file URL. Thêm mapped import riêng, staging mã hóa theo job/account/row, giới hạn quyền ban đầu và hiện tại, định nghĩa/phiên bản/khóa transaction, audit ID, lịch sử công việc; giữ bộ import bảy cột cũ. Tổng cảnh báo tính toàn file trước khi giới hạn xem trước 20 dòng.

API thật clone: tạo2/ghiđè/cảnhbáo/mởbáocáo đạt; xung đột dòng B rollback cả A/B; không account/lương/HĐ. Safari đã chọn tệp qua macOS, ánh xạ8cột, hàng2–2, preview1dòng/2thayđổi, Escape/Hủy/Đồngý/tảilạivàđọclạigiátrịDB đạt. Sửa đúng các lỗi nhìn thấy: thanh tiêu đề riêng/khoảng nền, mode48px, floatingmenu lệch, ngàydd/mm/yyyy, hai cột Kết quả/Ghi đè. Bản cuối search/menu280/focusHủy→Escapevềnútxácnhận và báocáo→Importformtrống/Hủy→danhsách→Import đạt. Bảo toàn chức danh tự nhập/danh mục cũ ngừng hoạt động có2test mới. 1481unit186/115E2E18/65UI, types/lint/buildAPI+webpack/auditstrict0 đạt. Chi tiết và giới hạn còn thiếu: [báo cáo mapped import](test-reports/2026-12-12-employee-mapped-import.md).

Chưa đủ trường nhập Trial (123lựa chọn), danh sách/liên kết/bảng con/tự tạo danh mục/chính sách hồ sơ thiếu phòng ban-ngày vào và hủy job chưa hoàn thiện. Giữ HR35/AT26/27/36 partial; chưa push/production.

## 12/12/2026 — AT-27/36: hậu kiểm từng bảng và sửa kiểu kết quả/loại chốt

Trial551 đọc lại Thông tin chung/roster/activity → Công thức: 10 cột và Công chuẩn4cột. Safari danh mục → search QA AT-26/27/36 → tên mở chi tiết → formula → Sửa → Hủy trở đúng tab formula, giữ5công thức/công chuẩn26. Phát hiện cột Kết quả hardcode --, sửa đọc result number/text, đồng thời hai header Bảng công/Tên hiển thị ở bảng công theo Trial. ImpactHIGH2direct3flows đã báo trước. Bản mới Safari xác nhận5dòngKiểusố; fixture43dbba0a... có cảKiểusố/Kiểuchữ hiển thị đúng.

Đã mở lần lượt cả7tab từ khóa Safari, nội dung đổi và Escape trả vềdetail. Đối chiếu Trial CHECKINOUTS: TYPE thực tế MACHINE|APP|GPS, REASON mã NO_FINGER|FAIL_MACHINE|MISSION, ADDRESS là địa chỉ, MACHINE_CODE mã máy. Phát hiện code trảmachine/explanation khácenum, sửa chỉ machine→MACHINE, approvedcheckin_out→APP, app→GPS; nguồnweb/unknown không suy thànhđiệnthoại, null dẫn formulaIssue nếu được tham chiếu. Metadata Loạichốt/vídụ/môtả đúngsource. ImpactloadTemplateExtraSourcesHIGH1direct3flowsAttendance/Payroll đã báo trước.

37targetunitPASS; API thật fixture43dbba0a-edfd-4268-aa25-af6b552716e7: mộtmáy/mộtđơn/mộtmobile cho encodedCOUNTIF=111, textliteral giữ nguyên, save/reopen đạt, thêmweb→null+issueTYPE rồi bỏlogweb hồi111; reasonprivate khôngrareport. Initialtextfixture dùng literal códấungoặckép nênexpectedsai; sửainputliteral khôngquotes theoquyướctừtrước, khôngsửaengine. Safari bảnwebpackmới actualdetailnumber/text, Đitới→report→cuộnngang nhìn111 vàMACHINE|APP|GPS; cột cốđịnh khôngđè. TừđiểnLoạichốt/example/desc actualPASS. Khôngsaveeditmẫucũ, toànfixtureclone.

Khảo sát inventoryTrial7table mới: SHIFTS109keys; DATES191(inclGPS tenant); OVERTIMES32; MISSIONS11; MEETINGS9; MONTH401(inclsalary/allowance/CRMtenant); CHECKINOUTS6. Đây là nguồn khảo sát, không phải số tínhnăngđãhỗtrợ! Core metadata còn nhóm nghỉbù/chuyểnngày/địađiểm và dữliệuliênphânhệ cần nối nguồn/quyền thật. Khôngthêmkeywordrỗngđểgiảđủ. REASON/ADDRESSnguồnvẫnbịgiớihạnprivacy, chưa tuyênbốđãtươngđương. Full3vẫnpartial/chưaprod.

## 12/12/2026 — HR39 hậu kiểm cuối và hồi quy

Safari xác nhận CSS mô tả hết nhãn lặp; form620px và 11 cột cuộn ngang tới người tạo/cập nhật không bị đè. Đường vào cấu hình dùng canManage từ API thật thay phụ thuộc quyền workflow; sau cảnh báo GitNexus HIGH thanh tab chung, đã mở thực tế Lịch nghỉ → Ủy quyền → Cài đặt phép → Lý do đơn thôi việc thành công. Hồi quy 1463unit/184suite,115E2E/18suite,65UI, typesAPIweb/lint/APIbuild+webpack/audit0 đạt. Chưa phát hành và chưa đóng ba ATitem. Dòng P1 thử trên Trial13151 đã khôi phục0, mở lại xác nhận; gross789123 QA ban đầu giữ nguyên. Không thay lương thật.

## 12/12/2026 — AT-26 / HR-39: danh mục lý do thôi việc, cấu hình và tác vụ

- Đối chiếu Trial thực tế `/settings/approval-settings-category?name=personnel_jobleave_reasons`: điểm vào Đơn từ → Cài đặt → Danh mục → menu thêm; 11 cột; form 620×390 với trạng thái, phòng ban/vị trí/tài khoản áp dụng, mô tả định dạng. Người áp dụng lấy tài khoản, không lấy Employee. Nhân bản mở Tạo mới trống và Hoạt động; đã sửa theo hành vi thực tế.
- DB thêm cấu hình trên EmployeeEmploymentReason; migration chỉ áp dụng clone QA. GET catalog tách quyền quản lý HR toàn công ty, API tối giản đang dùng giữ nguyên. Lưu có kiểm tra tham chiếu, HTML an toàn, phiên bản, creator/updater, audit không chứa mô tả.
- Thêm lịch sử có ngày công ty, tác vụ, phân trang 50, chỉ trả người/thời gian/nhãn thay đổi. Xóa có khóa dòng và phiên bản, chặn lý do đã gắn lịch trạng thái kể cả lịch đã hủy. Chưa có bằng chứng Trial cho xóa lý do đang được dùng: đây là bảo toàn lịch sử ở Helios, chưa coi là tương đương hoàn toàn.
- API thật: tạo không hoạt động, lưu/giữ/xóa phạm vi, chống HTML nguy hiểm, 400/401/403/409, response cũ, lịch sử/ngày/tác vụ/phân trang, xóa một lần và tải lại không còn đạt. 29 unit đạt; API typecheck/lint, webpack web đạt. Script đầu tiên gặp đúng lúc API watch đang khởi động lại, chạy lại sau khi server ready đạt; không thay đổi dịch vụ production.
- Safari thực tế localhost:3184: dùng đăng nhập đã lưu, tạo riêng `QA Safari reason 1212` có đủ 3 phạm vi + mô tả tiếng Việt; lưu/tải lại/mở lại giữ dữ liệu; sửa Không hoạt động đạt. Menu đủ Sửa/Xóa/Nhân bản/Lịch sử; copy trống, Hủy không tạo bản sao. Lịch sử 450px có tạo/sửa và Đổi Trạng thái; Escape đóng bộ lọc trước, Escape tiếp về danh mục. Popup xóa 274×134/Escape giữ nguyên dữ liệu. Không xóa lý do này qua UI; chưa yêu cầu phép xóa vì vẫn còn việc độc lập. API xóa dùng fixture khác đã đạt.
- Đang sửa nhãn Nhập mô tả lặp khi đã có nội dung (CSS phạm vi trang); cần build + Safari xác nhận cuối. Chưa đối chiếu các danh mục đơn từ khác/tab Nhóm người dùng/nghiệp vụ kết hợp phạm vi, chưa đóng HR-39/AT-26/27/36, chưa push/production.

## FINAL QA HR-40 delete CSS PASS

Ownweb3183 now **session82272** on originalbuildrootXazuoq again, finalwebpackPASS /tmp/at262736-wage-delete-final-build.log. Built separately while previousQAserving, minimalrestart/no upstreamerror observed. Safarireload finalpopup274×134/header46 matchesTrial, Escapeclosed andQA SafariwageA retained; copyalreadydeletedapproved/reloadgone. No furthercodependingUIQA. GitNexusfresh34832nodes92826edges1664flows. Newdeletechangesnotcommittedyet; e61a7a2HEAD/no push/prod. SourcePeople currently `/customizer/catalogs` empty/noform, parityDrafttemplatecatalog/noform, bothmarkedhandoff. NativeSafariown4catalog/noform,5source13148untouched. Noapproval/login/takeoverpending. Sourcecustomizeractualpath `/app/settings`→`/customizer`→`/customizer/object/fields?obj=app-model-personnel-profile-profile`, currently26custom+68system rendered; noLýdonghỉ/Lươngvịtrí/Phápnhân/cert3editable row, onlyKýsố. TùychỉnhbottomleftopensNAVcustomization notfieldsettings; closedXnoSave. Full3active continue, notcheckpointfinal.

## 2026-12-12 — AT-26 / HR-40: xóa vùng lương và kiểm chứng thêm nguồn lương

- Trial: popup xác nhận xóa274×134, header46, Đồngý/Hủybỏ28px. Mở chỉđọc trênVùngIV rồiHủy; không xóa dữliệugốc. Nguồn xóa vùngQA13 đã được phép và kiểm chứng ở bước trước.
- Helios: DELETE có DTO version/JWT/companyHR, catalog advisory + row lock, chặn vùnggắn Employee, audit transaction giữ Decimalexact. API thực401/403/400/404/409/used409/race xóa trướcgánkhôngorphan đạt; fixture A vàquyềnHaianh đãkhôiphục. Unit9,typesAPI+web,lint0,auditstrict0,webpack đạt. HànhviTrialvùngđangdùng chưađượckiểmchứng;409làgiớihạnbảovệdữliệu,cònkhácbiệtcầnđốichiếu.
- Safari: menuđúngthứtựSửa/Trạngthái/Xóa/Nhânbản/Lịchsử; Hủy/Escapekhôngxóa. Usercho phépxóa“QA Safari wage copy1212”; Đồngýbáothànhcông,reloadkhôngcòncopynày,vùngkhácgiữnguyên. Khôngcònyêucầuxácnhậnnàychờ. CSScuối134heightđangbuildlại, nghiệmthuđầutiên139height.
- ĐínhchínhnguồnTrial: gross789123 đãlưu,nằmtrongkỳlươngthugọn; mởrộngmớithấy. ThêmP1=321987chỉQA13151. LIST551 codeQA13151lấy1; Lươngvịtríeqgross789123vàeqP1321987đềulấy0. HỦYbảnnháp551,khôngsửaroaster/côngthức. Chưa cóbằngchứngnốilươngvịtrívớigross/P1,min/maxvịtrí; khôngsuydiễnmapping.
- HEAD e61a7a2 chỉcommitnộibộphầnđãkiểmchứng,trạngtháicácitemvẫnpartial/doing;chưapush/chưaproduction,còncácnguồnchưachứngminhvàluồngcấuhình/import.

## 12/12/2026 — nghiệm thu Safari bản CSS cuối và khôi phục truy cập QA

- Safari bản style mới: ô tùy biến Tháng năm chỉ một nhãn, chọn12/2026 từ lịch được; ô ngày/tháng48px, rộng550px. Hủy nháp, không tạo thêm hồ sơ.
- Popup sửa hồ sơ: danh sách vùng lương floating hiện đầy đủ5mục đang hoạt động, gồm mục cuối QA Safari wage copy1212 ở ngoài mép dưới dialog; nhấp mục cuối chọn được. Escape hủy popup không lưu; QA A vẫn không gán vùng.
- Thông báo QA upstream unavailable là trang được mở trong lúc khởi động lại bản QA. Kiểm tra3183+proxy3184 đềuHTTP200, nạp lại Safari vào form thành công. Đã giải thích riêng với người dùng; không còn chờ đăng nhập.
- GitNexus detect staged sau phần chức năng:65files/300symbols/10flows/HIGH, đã báo người dùng. So sánh toàn nhánh origin/main vẫn cần xem mứcCRITICAL/phạm vi tổng trước commit. Đang hoàn thiện baAT, chưa phát hành/đóngitem.

## 12/12/2026 — HR-35: tạo hồ sơ kèm trường tùy biến, Safari đối chiếu HR40 và Ký số

- Trial: form mới có sáu tab; Trường tùy biến nằm sau Ghi chú, cuối Sơ yếu lý lịch; các ô thông thường550px. Chỉ xem rồi Hủy nháp. Import hồ sơ là trang đầy đủ, có hai chế độ overwrite/warning, khoảng hàng, ánh xạ cột, danh mục tự tạo và24trườngcf; không tải lên file/không chạy Import. Phần Import của Helios vẫn chưa hoàn thiện theo mẫu.
- HR35: form mới gửi customFields DTO riêng; không đưa JSON/control radio vào profileData. Kiểm quyền sửa dữ liệu nhạy cảm theo phòng ban và kiểm định trước provision account, rồi kiểm lại phiên bản dưới khóa danh mục/chia sẻ dòng trong cùng transaction tạo Employee. Giá trị được mã hóa, audit chỉ ghi ID trường. Metadata phân biệt quyền sửa định nghĩa với quyền ghi giá trị. Không thêm route.
- API thật đạt20trường/19kiểu, mặc định được lưu, tiền lớn chính xác, preview/danh sách/báo cáo tìm đúng hồ sơ. Năm ca thiếu/bắt buộc/lặp/phiên bản sai không tạo hồ sơ. Ca đồng thời giữ khóa cấu hình đến lúc request chờ FOR SHARE rồi đổi phiên bản:409, không để lại Employee dở dang. Quyền sensitive.manage theo phòng ban cho phép bên trong, từ chối403 bên ngoài dù directory.manage toàn công ty. Tài khoản và liên kết QA đã khôi phục; trường bắt buộc thử đã đặt inactive.
- Safari HR40 bản mới: popup700×252/header49/input48, thêm dòng không lặp nhãn thị giác, Hủy không tạo bản ghi; menu240; lịch sử450px ở đầu màn hình, backdrop20%, hai ô ngày/tác vụ48px, Escape đóng bộ lọc rồi popup. Chọn vùngB cho riêngQA A; mẫu tiền .25→1người, mở lại giữ chính xác; .24→0. Đã khôi phục điều kiện3700000. Bỏ chọn vùng trong hồ sơ→Lưu→mở lại không còn nút bỏ chọn; DB xác nhậnFKnull.
- Safari Ký số: QA-SIGN-YES + Có→1, mở lại Không→0; trả mẫu vềQA-MANAGED-A + Có như ban đầu. Hồ sơ nguồn này không có chứng thư; không dùng trạng thái chứng thư thay cho cờ hồ sơ.
- Safari HR35: tạo QA-SAFARI-CUSTOM-1212/084079d2-d69a-4918-811f-855d5e2be35a, nhập text “QA Safari creation field”, tiền9007199254740993.25, chọn Ký số. Lưu→profile→reload giữ đúng hai giá trị. DB xác nhận flagtrue,19giátrịmãhóa, không tạo account/contract/salary, không còn payloadcustom trong JSONcũ. Nội dung thử thực tế nằm ở textarea text, không phải char (click AX ngoài viewport chỉ cuộn trước khi focus).
- Phiên Safari đã vào lại bằng autofill tài khoản localhost đã lưu, không đọc/hiển thị mật khẩu; không còn chờ đăng nhập. Bản CSS tiếp theo đang dựng để sửa nhãn Tháng năm lặp/chiều cao ngày-tháng48 và thử floating menu vùng lương tránh cắt lựa chọn cuối; chưa coi bản CSS đó đã nghiệm thu.
- Kiểm tra trước CSS cuối:1444unit/182suites,115E2E/18suites,65UI,typecheckAPI/web,ESLintfile sửa0,auditstrict0,buildAPI+webpack đạt. GiữHR35partial và baATpartial; còn5nhãnnguồn,HAS_PENALTYpositive,Import/các luồng cấu hình và Safari bảncuối/production. Không push/deploy.

## 12/12/2026 — AT-26/AT-36: Ký số theo nguồn Trial, tiếp tục hoàn thiện ba item

- Đã hoàn tất xác nhận xóa Trial vùng thử ID13: Xóa → Đồng ý → tải lại không còn vùng; không thay đổi bốn vùng ban đầu. Đã xóa nhãn thử HeliosQA “QA Safari delete flow1212” trên Safari, tải lại không còn. Hai xác nhận này đã thực hiện, không còn chờ.
- Trial: Customizer Ký số là is_econtract. Tạo duy nhất hồ sơ QA13151/QA_AT26_ECONTRACT_1212, chọn Ký số, không tạo tài khoản/hợp đồng/chứng thư. Danh sách nháp551 lọc mã + Có(1) lấy1, Không(0) lấy0 sau khi đóng popup bằng click ngoài; zero render dòng Chọn nhân sự, không có Tìm thấy0. Hủy toàn bộ nháp551.
- Helios: Employee.isDigitalContract Boolean defaultfalse, migration20261212110000 chỉ backfill JSON booleantrue từ form cũ. Form tạo gửi cờ typed; DTO chặn null/string/number; cập nhật false giữ đúng dù JSON cũ true. Cờ này không cấp chứng thư, không ký hợp đồng. Bộ lọc Ký số Có/Không đúng thứ tự Trial, whitelist0/1, đặt dưới quyền HR toàn công ty.
- Kiểm chứng thật: 7 toán tử/tập giá trị qua preview/save/reopen/people/report; tạo hồ sơ typed true/false và client cũ JSONtrue không tạo account/contract; dữ liệu giả400; quyền403/metadataẩn/template404; chốt+self giữ1 khi đổi cờ, mở chốt lấy0/self404; audit có ghi. API /tmp/at262736-digital-flag-api.log; migrationSQL thật trên temp table kiểm chứng chỉ booleantrue được backfill, không đụng bảng Employee thật.
- Gates mới: 1441 unit/182 suites, 115 E2E/18 suites, 65 UI, typecheck API/web, lint các file sửa0, isolated webpack+API build, strict feature audit0lỗi. Migration CHỈ clone helios_at262736_qa_20261211, không production.
- HR40 UI đã kiểm trên Safari trước bản CSS cuối: tạo hai dòng456789 và9007199254740993.25, sửa456790, lịch sử thật/tác vụSửa+ngày, inactive/reload, nhân bản tênrỗng+sốtiềngiữ/reload. Bản mới sửa panel230px, popupfont/spacing/date48px/backdrop20%, toast và nút Bỏ chọn vùng lương chưa nghiệm thu. Sau tải bản mới, Safari3184 chuyển login vì phiên hết hạn; đã hỏi đăng nhập lại đúng tab4, không đổi Chrome profile. Không coi UI mới đã đạt.
- Chỉnh thông tin cũ: floating của RegionSelect là vị trí menu, không có bằng chứng lỗi nhãn trùng. HR38 xóa Safari đã đạt; HR40 trạng thái/nhân bản/lịch sử đã có và kiểm bản trước. Còn xóa vùng/các catalog khác/entry sidebar theo mẫu, kiểm Safari bản cuối.
- Khảo sát bổ sung: IVAN → Đơn vị → Thiết lập là danh sách công ty/chi nhánh làm đơn vị BHXH; đã Hủy, không thay đổi. Chưa đủ chứng minh đây là nguồn bộ lọc Pháp nhân. QA13151 Lương chính: thêm dòng gross789123, lưu thành công nhưng mở lại chỉ còn mốc12/12/2026+ghi chú QA AT26 source probe only, không có khoản tiền. Không coi số tiền đã lưu/không ánh xạ sang Lương vị trí. Không xóa lịch sử QA qua UI khi chưa được phép riêng.
- Còn5nhãn hệ thống: Lương vị trí, Trạng thái chữ ký số, Ngày cấp chữ ký số, Chữ ký số, Pháp nhân; HAS_PENALTY=1, HR35form/import, cấu hình/hủy HR39, Safari cuối và production. Ba item vẫnpartial, không push/deploy.

## 12/12/2026 — HR-38 / HR-40: nguồn bộ lọc AT-26/AT-36, chưa đóng phạm vi

- Trial: đã xóa nhãn QA23 theo xác nhận riêng, kiểm tra danh mục không còn23 và QA13148 chỉ còn22. Menu Nhãn của dòng chỉ áp dụng dòng hiện tại kể cả khi chọn hai hồ sơ; chưa có bằng chứng thiếu nghiệp vụ gán hàng loạt.
- Helios: xóa nhãn có phiên bản, khóa danh mục, audit; chỉ gỡ liên kết của nhãn đó và tăng phiên bản lựa chọn. Giữ định danh đã xóa để đọc điều kiện cũ, chặn chọn mới. API thật đạt409 phiên bản cũ/403 mất quyền/404 không tồn tại; live0 nhưng snapshot/self1, mở chốt0/self404. Chưa có UI khôi phục.
- Trial: tạm bật salary_area_id đang không hoạt động, gán vùng11 cho duy nhất QA13148; Lương tối thiểu vùng bằng3700000→1, bằng11→0. Đã khôi phục vùng/vị trí rỗng và trường không hoạt động. Không coi mức tiền cấu hình tenant là mức luật định. Giá tối thiểu vị trí123456 không khớp Lương vị trí; không ánh xạ giả từ danh mục vị trí.
- HR40: danh mục typed Decimal(20,2), hồ sơ tham chiếu vùng, API JWT/HR toàn công ty/phiên bản/audit. Bộ lọc số tiền chỉ lấy quan hệ typed; không có vùng lànull. API thật đạt8toán tử preview/save/reopen/people/report, vùng chưa sử dụng, ID giả, vùng ngừng hoạt động, mất quyền, chốt/self. Phân biệt chính xác9007199254740993.25 và.24.
- Rà soát bổ sung: chặn toán tử rỗng/ngày trong hàm so sánh số; đọc lại vùng đang gán dưới khóa Employee FOR UPDATE trước khi cho giữ vùng inactive; giữ thông báo lỗi sau tải lại; bỏ nhãn lặp trong popup sửa. Menu native details dùng CSS chung và ẩn marker mặc định Safari. Thêm3ca hồi quy;1436unit/180suites,19target,types API/web,64UI và auditstrict0lỗi/0route ngoài backlog đạt.
- Safari đã thực kiểm trước mất kết nối: phòng ban cha lấy2, danh mục lý do, Escape đóng menu con, Hủy không đổi mẫu; tạo nhãn QA Safari delete flow1212 và menu Sửa/Xóa. Xóa nhãn HeliosQA này còn chờ duyệt riêng. UI vùng lương mới và sửa CSS vừa làm CHƯA nghiệm thu Safari.
- Công cụ hiện không nối được cả hai trình duyệt: inventory Safari/Chrome đang chạy nhưng browsers rỗng/transportclosed; Safari AppleEvent-1712, Chrome timeoutReached. Đã gửi yêu cầu kết nối lại, không yêu cầu đăng nhập lại/đổi profile.
- Còn6nhãn (lương vị trí,4kýsố,phápnhân), HAS_PENALTY=1, HR35form/import, UI cấu hình/hủy HR39, các action HR40 chưa đối chiếu đủ (submenu trạng thái/nhân bản/lịch sử/xóa), Safari cuối và production. Giữ partial/doing; không push/deploy.


## 12/12/2026 — AT-26: phòng ban gồm đơn vị con

Đã sửa nguồn đối tượng trước khi chạy điều kiện: mở rộng ID phòng ban sang các đơn vị con, giữ nguyên ID gốc đã lưu. Áp dụng cả nhóm điều kiện và cấu hình departmentIds cũ; giữ AND/OR, quyền xem, ngày hiệu lực kiêm nhiệm và snapshot kỳ chốt. Trên form Danh sách, bộ lọc dùng chuỗi đơn vị chính đã có trong options; không tự cộng kiêm nhiệm vào preview mặc định.

Bằng chứng Trial: Phòng ban223 AND Phòng ban quản lý223 lấy69 người, gồm nhân sự ở đơn vị con. API clone QA đã thử7toán tử (preview/save/reopen/people/report), ID giả, scope, kỳ kiêm nhiệm15–20/12 được nhận; kết thúc30/11 hoặc bắt đầu01/01 bị loại; bật/tắt includeSecondary và cấu hình cũ AND/OR đạt. Khóa kỳ100% → đổi phòng ban nhân sự → preview0 nhưng báo cáo và self giữ1; mở khóa →0/self404; đã khôi phục đơn vị và liên kết tài khoản.

Chrome bản webpack mới: sửa mẫu QA chọn cha → chi tiết2 người (A ở con, B ở cha); chuyển Danh sách, chọn cha → Tìm thấy2nhân sự, xác nhận hai dòng; Hủy draft. Đã trả mẫu về điều kiện con qua API. Safari thử lại vẫn cgWindowNotFound dù người dùng đã đăng nhập, chưa ghi đạt Safari.

Gates:1421unit/178suites,115E2E/18suites,63UI; API+web typecheck, lint các file sửa, build API+webpack, auditstrict0lỗi. Không thêm route/schema. Chưa push/deploy, AT26/27/36 vẫn partial; còn7nhãn nguồn hệ thống, HAS_PENALTY positive và các luồng HR35/38/39/Safari.

## 12/12/2026 — AT-26 / AT-36: Phòng ban quản lý

- Trial551: chọn đơn vị223 lấy69 người gồm các đơn vị con; đơn vị con635 lấy2 người thuộc chính đơn vị đó. Đơn vị QA7596 ban đầu không có ai→0; gán duy nhất QA13150 vào7596 qua form hồ sơ, giữ ngày vào01/01 và không tạo tài khoản, chọn quản lý7596→1. Do đó không suy từ trưởng phòng/quyền tài khoản. Không đổi cờ quản lý, giám sát hoặc quyền đơn vị. Đã Hủy mọi bản nháp551, roster đã lưu vẫn13148. QA13150 hiệnWORKING12, thuộc7596; cần khôi phục lúc dọn dữ liệu QA.
- Helios thêm catalog theo đúng vị trí menu, dùng mô hình Department có sẵn; chỉ đọc chuỗi tổ tiên của các phòng ban ứng viên, chặn chu trình và không đọc đơn vị không liên quan. Lọc từ membership hiện tại, không yêu cầu tài khoản hoặc headId. Không migration/API route mới. ID không tồn tại bị chặn lúc lưu, danh mục có cả đơn vị chưa có nhân sự; quyền truy cập vẫn giao với phạm vi ứng viên.
- API7ca preview/save/reopen/people/report đạt; kiểm tra quyền phòng ban và không cần quyền lương/Sensitive. Tính lại chỉ syntheticA13ngày; chốt100 rồi chuyển phòng ban bằng API thật: preview0, bảng công/báo cáo cá nhân đã chốt vẫn1; mở chốt0/self404, cuối phép thử khôi phục phòng ban và liên kết tài khoản. Chrome chọnroot→A+B2, chọnchild→A1, mở lại giữchild; Hủy giữ cấu hình cuối.
- 1.414 unit/177 suites,62UI,types API/web,lint file sửa,APIbuild/webpackproduction đạt. 115E2E/18suites và audit strict0lỗi/0route ngoài backlog đạt. Chưa Safari/production, ba mục vẫnpartial. Hiện93/100nhãn; còn lương vị trí,4trường ký số,số tiền lương tối thiểu vùng,pháp nhân.
- Điểm cần rà tiếp: Trial điều kiện Phòng ban thông thường chọn223 đồng thời với quản lý223 vẫn lấy69 gồm đơn vị con; Helios đường SQL phòng ban hiện lọc ID trực tiếp. Chưa thay hành vi này trong commit quản lý, cần xử lý đầy đủ cây đơn vị và kiêm nhiệm trước đóng AT26.

## 12/12/2026 — HR-39 / AT-26 / AT-36: lịch trạng thái và bộ lọc

- Đối chiếu trực tiếp Trial quickjob: 8 trạng thái, nhóm Nghỉ tạm thời không chọn được, ngày kết thúc chỉ bật cho 5 trạng thái nghỉ tạm thời, Nghỉ việc có lý do/bàn giao, đóng tài khoản là lựa chọn riêng. Popup Helios dùng component chung, rộng 582px, tiêu đề 14px, bố cục 2:1:1 và footer theo mẫu. Chrome kiểm tra lưu nghỉ tạm thời/quay lại/nghỉ việc, tải lại đúng ngày/lý do/bàn giao; sửa nhãn chồng giá trị, Escape đóng nhầm popup cha và ô ngày tràn cột. Đo lại: hai ô ngày đều 133px, không tràn.
- DB trạng thái/lý do/lịch sử có phiên bản và hủy, API có JWT, HR theo phạm vi, audit và khóa chống ghi đè. Worker dùng ngày công ty, kiểm tra quyền quản trị tài khoản tại lúc ghi, hủy hoặc quay lại không tự mở tài khoản đã đóng. Chỉ migrate database QA cô lập; không chạy worker gửi thông báo.
- Bổ sung 4 bộ lọc thật: Lý do nghỉ, Nghỉ việc từ ngày, Nghỉ việc đến ngày, Ngày quay trở lại làm việc. Trạng thái có đủ 8 mã, nghỉ tạm thời không bị coi là active. Ngày dự kiến nghỉ việc hợp nhất lịch mới và thủ tục nghỉ việc cũ. API 11 ca xem trước/lưu/mở lại/nhân sự/báo cáo, quyền/phiên bản/dữ liệu giả/audit đạt; kỳ chốt và báo cáo cá nhân giữ kết quả, mở chốt tính lại đúng. Chrome lưu ngày nghỉ 09→0, 10→A1, mở lại đúng10; chế độ Danh sách nhập 3 ngày cùng lấy A1, danh mục lý do tải API thật.
- Phép thử Trial bổ sung QA13150: lý do7 ngày12, khai báo lùi ngày09 với lý do5 → filter5 lấy1, filter7 lấy0; chuyển WORKING ngày12 → filter5 lấy0, bỏ lý do chỉ lọc mã lấy1. Đã sửa helper để khai báo không phải nghỉ việc xóa lý do; giữ thứ tự khai báo cho lịch nghỉ tương lai/lùi ngày. Mẫu551 đã Hủy, roster đã lưu vẫn13148.
- Kiểm tra: 1.408 unit/176 suites; 115 E2E/18 suites trước tách controller; 61 UI checks; typecheck API/web, lint file sửa, build API và webpack production đạt. Tách controller lý do/gán nhãn thành file riêng để audit đọc đúng; API11ca chạy lại đạt, audit strict 0 lỗi/0 route ngoài backlog.
- Chưa nghiệm thu Safari (cgWindowNotFound), chưa có UI quản lý danh mục lý do/hủy lịch theo điểm vào Trial. Đã sửa UX dòng lọc rỗng theo Trial: mã A + lý do chưa chọn vẫn A1; ngày31/02 chặn lưu; xóa mọi giá trị không chọn toàn bộ nhân sự. Chưa đóng HR39 hoặc AT26/27/36, chưa push/deploy. 92/100 nhãn hệ thống; còn quản lý phòng ban, lương vị trí, 4 trường ký số, số tiền lương tối thiểu vùng, pháp nhân; HAS_PENALTY=1 chưa chứng minh.

## 12/12/2026 — HR-38 / AT-26 / AT-36 nhãn nhân sự đang nghiệm thu

- Trial: danh mục nhãn, popup tạo/sửa/bảng màu, gán hai nhãn riêng22/23 cho QA13148; toán tử `và` đủ22+23→1, thêmnhãn5khôngcó→0. Không đổi mẫu551 đã lưu. ToolbarNhãn là lọc; menu hồ sơNhãn là gán.
- Bổ sung typed catalog/assignment/version,6APIcóJWT/quyền phạm vi/audit, nguồn lọcIDs+AND;UIcấu hình/gán/chips/lọc dùngAPIthật. APIpreview/save/reopen/people/report+thu hồi quyền/phiên bản/nhãn giả/màu giả/freeze/self đạt. Chrome3184 tạo/sửa/lưu/gán/URLAND1vsOR2/templateAND1vsin2 đạt. Bắt và sửa lỗi tokenrỗng khiến URL lọc bị bỏ qua, thêm2testhồi quy. Đã chỉnh vàChromeQA stylepopup/cardtheoảnhTrial:582×254/header14/backdrop20%/palette tròn/footer Hủy trái-Cập nhật phải;đóngpopupkhôngtạodữliệu đạt. Safari chưa có cửa sổ truy cập được (cgWindowNotFound), khôngghiPASS.
- Lưu ý vận hành: CLI migration đầu trỏ nhầm sang databasekiểm thửcũhelios_at58_release_20261211, đã thêm9migrationcủanhánh (bảng/cột và chuẩn hóa biểu thức có=). Đã thông báo user, khôngxóa dữliệu/khôngproduction; khôngrollbackDB cóthểcódraftuser. Lệnhsaukhóa đúngclonehelios_at262736_qa_20261211 vàđãapplylabel. Chưa push/deploy;HR38vàbaATcònchưađóng.

## AT-27 — Bổ sung phép thử có chốt giờ thật trên Trial

Đã tạo ca QA961 00:00–04:00 và phân ca QA1087 cho duy nhất hồ sơ thử QA13148 ngày 12/12; phân ca đã duyệt. Đơn vắng QA338 từ 01:00–02:00 dùng lý do QA yêu cầu chốt, không tính công, đã duyệt đủ hai bước. Bốn chốt thủ công 00:00 vào, 01:00 ra, 02:30 vào, 04:00 ra đã lưu và mở lại xác nhận đủ dữ liệu.

Mẫu thử551 được chuyển riêng sang QA13148. Sau tính lại đạt100%, ngày12 có0,75V,3giờ, công thức mã hóa trả100: chưa có bằng chứng HAS_PENALTY=1. Cấu hình OUTSIDE_MINUTE đang tắt, mô tả chỉ chi phối từ khóa thời gian ra ngoài; chưa thay đổi cấu hình chung. Đây là kết quả khảo sát, chưa bổ sung cờ phạt suy đoán vào Helios.

## AT-26/AT-36 — Đặt bộ lọc vào đúng chế độ như Trial

Đối chiếu trực tiếp mẫu Trial551: chế độ Đối tượng chỉ có Phòng ban, Vị trí và Chức vụ trong menu thêm điều kiện; bộ lọc đầy đủ nằm ở Danh sách nhân sự. Helios đã giới hạn đúng menu khi chọn Đối tượng. Các điều kiện nâng cao của mẫu đã lưu vẫn hiển thị, sửa và lưu được, không bị tự loại bỏ.

Chrome QA3184 đã kiểm tra cả form mới, chuyển giữa hai chế độ, tìm trường, Escape, Hủy và mở/lưu lại mẫu cũ có điều kiện Ngày dự kiến nghỉ việc; nhân sự A được giữ nguyên. Typecheck web, ESLint hai file, 58 kiểm tra UI, audit strict và webpack build đạt. Safari đang chạy nhưng công cụ chưa thấy cửa sổ; chưa xác nhận nghiệm thu Safari hoặc phát hành.

## AT-26/AT-36 — Ngày dự kiến nghỉ việc từ lịch nghỉ thật

Đã đối chiếu Trial bằng hồ sơ QA13149 và QA13150: chỉ lịch nghỉ tương lai có giá trị; ngày nghỉ hiện tại hoặc quá khứ không khớp. Lý do nghỉ có thể chọn trước ngày nghỉ. Helios đọc lịch nghỉ chưa hủy, chưa hoàn tất và quy đổi ngày làm việc cuối sang ngày đầu nghỉ. Không suy giá trị từ ngày kết thúc hồ sơ.

Kiểm tra API đạt 6 trường hợp qua xem trước, lưu, mở lại, danh sách và báo cáo; quyền truy cập cũng đạt. Chrome QA3184 lưu ngày 13/12 lấy nhân sự B, mở lại giữ ngày 13, đổi về 20/12 lấy nhân sự A. Bản chốt giữ nhân sự và báo cáo cá nhân khi nguồn đổi; mở chốt tính lại và trả 404 cho cá nhân đã ra khỏi mẫu. Dữ liệu nguồn và liên kết tài khoản thử nghiệm đã được khôi phục.

Đạt 1.381 unit test, 115 E2E, 58 kiểm tra UI, typecheck API/web, lint không lỗi (85 cảnh báo có sẵn), audit strict và build API. Chưa nghiệm thu Safari hoặc phát hành. Cả ba AT vẫn partial.

## 12/12 — AT-26/27/36, kiểm chứng quy tắc Trial bổ sung

- ReasonQA69 tối đa1lần/tuần: duyệtQA337 thành công, đơn thứ2 bị chặn tạo do vượt số lần. Chưa chứng minh được HAS_PENALTY=1; không suy quota thành cờ phạt. MẫuQA551 vẫn0%/không dòng sau tính lại mặc dù form cấu hình vẫn cóQA13147; chưa dùng kết quả này làm bằng chứng.
- QA13149 thêm lịchNghỉ việc20/12 với lý do danh mụcThay đổi công ty. Bộ lọcNgày dự kiến nghỉ việc20/12+Lý do nghỉ chọn7 khớp1,21/12 khớp0; đãHủy bản nháp551. Ghi nhận chính xác ngày bắt đầu nghỉ khác ngày làm việc cuối của domainHelios hiện có.
- Safari chưa truy cập được cửa sổ dù người dùng xác nhận đăng nhập; chưa xác nhận nghiệm thu hoặc phát hành. HEAD803930d local, ba AT partial.


## 12/12 — đính chính bộ lọc ngân hàng sau phép thử dữ liệu thật

Không có bằng chứng cần đổi bộ lọc sang toàn bộ tài khoản. TrialQA13147 đã lưu2hàng giả:000000000001/QA AT26 BANK FIRST và000000000002/QA AT26 BANK SECOND, cùng bankID13. CV mở lại hiện đủ2hàng, scalar chỉFIRST. Mẫu551bảnnhápMãNS+Tên tài khoản chứaSECOND→0, FIRST→1 (đọc livevalue/đợi danh sách), Hủy bảnnháp. Checkbox hiển thị tất cả tài khoản đã kiểm trước đó không chứng minh thay đổi semantics bộ lọc. ReaderHeliosprimary/first giữ nguyên, bỏ kết luận “configbankgap” cũ. Không thay đổi cấu hình Trial.2tài khoản giả còn trênQA13147 đểkiểmchứng/cleanupkhihồsơQAđượcthu hồi; không có tài khoản thực hay giao dịch. Sourcefullform Thôi việc vừa mở chỉtabtrống, không thấyfieldplanneddate; đãHủy, đừngsuy planneddate từ tabtrống.

## 12/12 — AT-26 / AT-36: người tạo, người sửa và trạng thái tải tên

Đối chiếu Trial bằng hồ sơ QA13147: điều kiện Người tạo và Người sửa. chọn tài khoản131 (Lê Việt Thắng), VÀ mã QA, đều khớp1. Hai trường tham chiếu người dùng, không phải mã nhân sự708. Tạo riêng hồ sơ QA13148 (`QA_AT26_AUTHOR_1212`), chỉ mã/tên/ngày vào mặc định, không cấp tài khoản. Ngay sau tạo, Người sửa. để trống khớp0; chọn đúng tài khoản131 khớp1. Không sửa hồ sơ mới để giữ phép thử ban đầu; các bản nháp mẫu551 đều Hủy.

Helios thêm hai điều kiện có nguồn thật vào metadata builtin: `profileCreatedBy`, `profileUpdatedBy`. Truy vấn tham số hóa lấy đúng tài khoản từ nhật ký domain tạo/cập nhật Employee: người tạo đầu tiên, người cập nhật gần nhất (ban đầu là người tạo). Chỉ đọc entityId/actorAccountId, giới hạn candidateIds tại SQL; không đọc nội dung audit, không suy tác giả từ quản lý hoặc tài khoản hiện tại. Bản ghi không xác định được tài khoản giữ trống. Không cần migration mới. Giữ quyền HR company và hồ sơ nhạy cảm hiện có của nhóm builtin; giá trị điều kiện dùng cơ chế mã hóa/ẩn audit chung.

QA HTTP thật trên clone: tạo hồ sơ bằng Admin, cập nhật bằng Hải Anh, xác minh actorAccountId trong nhật ký. Sáu trường hợp thuộc/không thuộc/trống/không trống qua preview → lưu → mở lại → membership/report đạt; người tạo không đổi; thu hồi quyền nhạy cảm chặn metadata/detail/preview. Fixture876a9bbf-6b5e-4445-a3a8-2004829f119e, chỉ hồ sơ giả `QA-AT26-AUTHOR-API`. Script `/tmp/at262736-authors-qa.mjs` và log giữ bằng chứng; quyền QA đã được khôi phục.

Chrome3184: mở lại đúng tên Admin / Nguyễn Hải Anh; đổi riêng người sửa sang Admin, lưu trả0; mở lại rồi đổi về Hải Anh, lưu trả1. Phát hiện lúc tải tên từng thoáng hiện acc-001; sửa ReferenceInput dùng chung: trạng thái chờ hiển thị Đang tải…, giá trị không truy cập được và lỗi tải có thông báo, cache tách theo kiểu tham chiếu; bắt lỗi server action khi tra tên/tìm danh sách. Dựng lại webpack, mở form mới xác nhận cả hai chip đang tải, không có mã nội bộ; tên sau đó giải đúng, lưu và chờ danh sách tải xong vẫn1 nhân sự.

1362 unit/164 suites,115 e2e/18 suites,57 UI policy, types API/web, lint0lỗi/85cảnh báo nền, isolated API+webpack web build đạt. GitNexus trước sửa: builtin reader HIGH2nơi gọi; ReferenceInput HIGH1nơi gọi/1luồng, đã thông báo. Safari vẫn chưa có cửa sổ cho công cụ, chưa nghiệm thu lượt mới. Chưa push/deploy; AT-26/27/36 vẫn partial.

AT-27: thêm đơn QA336 cho13147,10/12 14–15,lý doNghỉ về sớm,Tính côngKhông/Yêu cầu chốtCó, đã qua2bướcduyệt. Mẫu QA551 tính đủ100%, công thứcencodedHAS trả300: ba đơn được tính, tổng cờ phạt vẫn0. Chưa có bằng chứng cho cờ1; không suy cờ từ tổ hợp tính công/chốt. Cần thu hồi/vô hiệu các fixture Trial sau khi hoàn tất, gồm13148 và336.

## 12/12 — AT-26 / AT-36: kinh nghiệm hiện tại đã kiểm chứng nguồn không bằng 0

Đính chính giả thuyết trước: ô kinh nghiệm trước đây trên Trial bị khóa vì trường hệ thống `year_work_experience` đang **Không hoạt động**, không phải do tự tính từ lịch sử công việc. Tại Customizer → Hồ sơ nhân sự → Trường hệ thống, đã bật tạm đúng trường này theo quyền thử nghiệm Trial của người dùng; chỉ sửa hồ sơ QA13147. Ngày vào01/01/2026, thâm niên0.9: prior1.25 → current2.1 (bộ lọc bằng2.1 khớp1); prior1.26 →2.2; prior1.35 →2.3. Bỏ trống prior →0.9. Như vậy cộng thâm niên đã làm tròn rồi định dạng tổng1chữ số, giữ cả biên biểu diễn số. Đã xóa prior thử nghiệm, xác nhận CV trở lại--/0.9; đã trả trường hệ thống vềKhông hoạt động sau hộpXác nhận/Đồngý, kiểmtra bảngtrường xácnhận. Các bảnnháp bộlọc đềuHủy, QA551 giữ côngthứcencodedHAS và member13147.

Thêm `hrCurrentExperienceYears` vào whitelist HR/metadata đúng nhãn/thứ tự Trial, dùng nguồn profileData.previousExperienceYears + ngày vào chính của Employee và ngày công ty. Giá trị lỗi/mãhóa/khôngcócontext không trở thành0 hoặc tin derivedvalue giả. Chung toán tử số9lựa chọn và quyềnHRcompany hiện có. Không lấy kinh nghiệm từ mô tả lịch sử hoặc tổng ngày trung bình.

API QA clone thật `/tmp/at262736-experience-qa.mjs`:5ca sourcevalue →preview →save/reopen →membership/report, thiếuHR metadataẩn/detail404/preview403, toàn bộđạt. Fixturee663c18c-c8c9-4717-a259-2902fb98252d, chỉQA-AT26-EXPERIENCE-A/B. Chrome prod-build3184: Sửa mở>=2.3; chọnbằng2.2/lưu đưa đúng1QA ExperienceB; mở lại giữ2.2; thửđểtrống giữinputtextblankdisabled; Hủy giữB/điềukiệnbằng2.2. API script rerun sẽđưa>=2.3/A. BảnbuildAPI+webpackweb, typesAPI/web, target31/3,57UIpolicy,linttargetđạt. Full mới1359unit/163 đạt. ActualAPI freeze thêm: đổi priorB1.26→1.35 previewkhôngkhớp, kỳchốtgiữB, mởchốt0người, finallykhôiphụcpriorB1.26; logexperience-freeze-qa đạt. E2Ecuối115/18đạt;fulllint0lỗi/85cảnhbáonền. Safari retry vẫncgWindowNotFound, khôngbáođạtSafari mới.

Khảo sát khác (chưa ánh xạ): formSửa phòngban nguồn cóCấu trúcquyền/Giámsátcôngviệc vàkhôngcótrườnghead; chưa coiDepartment.headId làPhòngbanquảnlý. TrialQA13147 cóthêm1periodlươngtrốngngày01/12/2026 từphépthử: khoản1,234,567 khôngtồntạikhi mởlại, khôngcoilàdữliệunguồn lươngđãlưuhaycasechứngminhbộlọclương. ChỉhồsơQA, khôngsửa lương/người/quyềntàikhoảnthật. PhảicleanuprecoverableQA13147cuốiviệc. CustomizerĐơnvắngmặt chỉ3systemfieldsLýdo/Môtả/Nhânsựcầntạohộ, khôngthấyHAS_PENALTY; khôngtạoflaggiả. TooltipTốiđalýdo khôngcónộidung, Hủy form.

## 12/12 — AT-27: YEAR_JOIN theo ngày cuối kỳ đã đối chiếu Trial

Trial mẫu QA551, hồ sơ giả13147 ngày vào01/01/2026: công thức `=YEAR_JOIN`, tính toán100% trả0.9 tại12/2026 và1.4 tại06/2027. Giá trị là tháng lịch đã đủ tại ngày cuối kỳ chia12, làm tròn1chữ số; không dùng ngày hiện tại hoặc năm trung bình365.2425ngày. Đã khôi phục công thứcencodedHAS_PENALTY của mẫuQA551 sau thử nghiệm, không đổi mẫu thật.

Sửa nguồn MONTH.YEAR_JOIN dùng cùng phép đếm tháng lịch đã kiểm chứng. QA API thật trênclone riêng, templatefa882847-766e-485a-87d9-e8fd3784aa29 chỉQA-AT27-YEAR-JOIN: hai kỳ trả0.9/1.4 và không có lỗi công thức; chốt12/2026, đổi ngày vào riêngQA thành01/02/2026 vẫn0.9; mởchốt trả0.8. Finally đã mởchốt và khôi phục ngày vào01/01/2026. Logs `/tmp/at262736-year-join-{qa,recalculate}.log`. Test nguồn/côngthức thêm2ca; GitNexus HIGH1nơigọi/3luồng đã thông báo trước sửa. Chưa phát hành hoặc đóng3item.

## 12/12 — AT-26 / AT-36: tuổi, ngày kỷ niệm và nhập ngày theo Trial

Đối chiếu trên Trial bằng hồ sơ giả riêng `QA_AT27_CTRL_1212` (13147), không sửa hồ sơ nhân sự thật. Các phép thử VÀ theo mã QA xác nhận tuổi nguyên đã qua sinh nhật, tuổi lẻ theo tháng đã đủ chia 12 rồi làm tròn một chữ số. Sinh 29/02/1992: ngày sinh nhật hiện tại bằng 28/02/2026 khớp 1, 01/03/2026 khớp 0. Ngày kỷ niệm dùng năm hiện tại kể cả khi ngày đó đã qua. Đổi tạm ngày vào của QA sang 20/11/2026: ngày 12/12 thâm niên bằng 0 khớp 1, bằng0.1 khớp0; đã khôi phục01/01/2026. Lịch sử kinh nghiệm QA 01/2024–01/2025 được lưu nhưng trường kinh nghiệm trước đây vẫn trống, hiện tại vẫn0 khi thâm niên0; chưa dùng lịch sử này làm công thức giả cho trường kinh nghiệm hiện tại.

Thêm 4 điều kiện có nguồn thật: Số tuổi / Số tuổi (lẻ tháng) / Ngày sinh nhật hiện tại / Ngày vào công ty hàng năm. Các trường nằm trong whitelist HR, lấy ngày công ty và ngày vào của Employee (startDate); không tin giá trị suy ra tự ghi trong profileData. Giữ phân quyền HR company và truy vấn giới hạn candidateIds. Sửa thâm niên theo tháng tròn, tránh tính22ngày thành0.1năm bằng số ngày trung bình/năm.

QA clone qua API thật:6ca preview → lưu → mở lại → people → report; tuổi số/khoảng, ngày sinh nhật/ngày vào hàng năm và Ngày hiện tại tham chiếu ngày sinh nhật. Thiếu grantHR không có các trường trong options, detail404, preview403. Fixture `7c38b26b-9632-4892-9717-06074a261709`; Chrome3184 lưu4điều kiện cộng mã, mở lại giữ36/36.2/11-10-2026/trong năm hiện tại, kết quả chỉQA Calendar A.

UX mới cho điều kiện ngày hệ thống và tùy chỉnh: gõdd/mm/yyyy hoặc chọn từ lịch chung; ArrowDown/Enter mở lịch, Escape đóng; bản nháp sai không chuyển thành ngày khác hoặc giữ ngầm ngày cũ. Chrome3184 thử31/02/2026: aria-invalid và server từ chối lưu; sửa11/10/2026, lưu/mở lại đúng, nhân sự vẫn1. Toán tử không cần giá trị giữ1ô disabled như Trial. Hậu kiểm cuối Chrome3184: popup neo sát trái ô ngày (x103 so với inputx102), nằm trong viewport; trường ngày tùy chỉnh nhập29/02/2028, Enter mở lịch, chọn28 cập nhật textbox28/02/2028, Hủy giữ4điều kiện đã lưu và1nhân sự. Safari getApp vẫn cgWindowNotFound, yêu cầu mở lại cửa sổ đã gửi trước; không báo Safari mới đạt.

1350unit/163suites,115e2e/18suites,57UIpolicy,23targetUI, typesAPI/web, isolated API+webpack web build đạt. Lint0lỗi/85cảnh báo nền, strictaudit0lỗi và buildwebpackcuối đạt. GitNexus trước sửa: HRfacts CRITICAL1–2 nơi gọi/6–8luồng; UI conditions LOW2/2, custom/date control HIGH1–2/3 đã thông báo. Chưa push/deploy, cả3AT vẫnpartial.

AT-27 tiếp tục kiểm chứng HAS_PENALTY: tạo riêng phân ca1086 JGA 08–17, nghỉ12–13, ngày10/12 choQA13147; đãduyệt. ĐơnQA334 ngày10/12 09–10 lý doRa ngoài không lương (Không/Không), QA335 10–11 Lý do cá nhân (Có/Có), đã qua2bướcduyệt. MẫuQA551 đổi thành đúngQA13147, tháng12, công thứcencoded nhưbàn giao; 100% trả100 rồi200, SUMcờphạt0/COUNT1rồi2. Đây chưa chứng minhcase1 hoặc phép ánh xạflag, không gán personal=phạt hay thiếu nguồn=0. Cài đặt chung và caJGA đã xem khôngcócheckboxphạtvắng; formcaHủy, khônglưu. Các fixture Trial phải vôhiệu/thu hồi sau khi xong; không xóa vĩnhviễn.

## 11/12 khoảng 20:00 — Kiểu dòng Tháng, lưu về tab nguồn và rà soát cuối

## 12/12 — AT-26 / HR-35: trường tùy chỉnh nối bộ lọc thật, chưa phát hành

Đã nối registry trường hồ sơ vào điều kiện đối tượng và bộ lọc nạp danh sách của mẫu bảng công. Cấu hình có 19 kiểu, lựa chọn theo ID, bảng con, mặc định, nhãn tiếng Anh; định nghĩa và giá trị được mã hóa. Cập nhật cấu hình/giá trị kiểm tra phiên bản; không đổi cấu trúc trường đang có dữ liệu hoặc đang được mẫu bảng công tham chiếu. Tạo/sửa mẫu lấy khóa chia sẻ trên định nghĩa và kiểm tra lại kiểu trước khi ghi.

`POST /attendance-templates/people-preview` lọc trên máy chủ, trả ID phù hợp. Options chỉ có metadata, không trả hàng loạt giá trị tùy chỉnh. Cờ `customFilters` do máy chủ suy ra; list/detail/report/import/phân ca/nguồn lương kiểm tra grant nhân sự company VÀ hồ sơ nhạy cảm company thực sự trong DB. Thu hồi quyền có hiệu lực ngay. Bảng công cá nhân chỉ so khớp hồ sơ của chính employeeId đăng nhập, không trả điều kiện hoặc nhân sự khác.

QA API/DB/JWT: 12 trường hợp chuỗi, số tiền chính xác lớn, ngày, giờ, tháng năm, danh sách, tham chiếu người dùng, bảng con, VÀ/HOẶC/phủ định; lưu/mở lại, membership/report, company cho phép/department từ chối/thu hồi quyền đạt. Khi chốt, đổi dữ liệu hồ sơ làm bộ lọc hiện tại hết khớp vẫn giữ snapshot cũ; mở chốt lấy lại dữ liệu mới. Cá nhân không có quyền company vẫn nhận đúng 1 dòng của mình, không lộ criteria hoặc ID người khác. Guard chốt từ chối nếu danh sách đối tượng tăng giữa bước kiểm tra và lấy báo cáo. Các script `/tmp/at262736-custom-{filters,freeze-self}-qa.mjs` giữ bằng chứng trong clone.

Trial trực tiếp: form hiện hành dùng bộ lọc rộng 550px, tự nạp danh sách; không đổi về thẻ 240px trong ảnh cũ. Ngày chuyển là trường hồ sơ, điều kiện dùng date picker. Nút bỏ điều kiện chỉ hiện khi hover/focus. Danh sách cấu hình trường 9 cột, khung giữa 1176px, trạng thái xanh/đỏ; đã đối chiếu Chrome và Safari trên build webpack QA3183. Safari dev3182 giữ CSS/JS cũ dù tải lại; QA3183 nhận đúng tài nguyên có hash mới. Safari đã mở/chọn kiểu/Hủy, sửa/lưu/mở lại gợi ý tiếng Việt và điều kiện ngày, nạp đúng 1 nhân sự bằng bộ lọc tùy chỉnh. Sau khi kiểm tra thấy nút Điều kiện xuống dòng, đã bỏ mũi tên thừa và để chiều rộng theo nội dung; đã hậu kiểm build cuối trên Safari qua cổng loopback QA3184: một dòng, x hiện khi có focus, Hủy đóng form.

Migrations `20261211225000_employee_custom_fields` và `20261211231000_attendance_custom_filters` chỉ áp dụng clone QA. Xoay khóa PII đã bao gồm định nghĩa và giá trị khóa kép/AAD riêng; test preview/apply/concurrency đạt. Tách controller giá trị hồ sơ ra file riêng để feature audit nhận đúng route; strict audit 0 lỗi, 0 route mới thiếu backlog.

Trước bộ test service mới cuối: 1315 unit/157 suites, 115 e2e/18 suites, 54 UI, types API/web, lint 0 lỗi/85 cảnh báo nền, isolated API+web webpack production build đạt. Thêm 6 test quyền/service cho source nhạy cảm và khóa cấu hình: targeted 28 test employee-field đạt; full cuối1321unit/159suites, 54UI, types/lint/audit/buildAPI+web đều đạt. Cổng proxy3184 chỉ xử lý cookie Secure cho HTTP QA nội bộ, giữ nguyên build và mã xác thực production.

Chưa đóng AT-26/27/36 hoặc HR-35, chưa push/deploy. Còn nhóm bộ lọc hệ thống/PII/lương và các giá trị suy ra ngoài 57 mục, HAS_PENALTY chưa chứng minh nguồn trường hợp 1, kiểm thử cuối/build/đối chiếu Safari và triển khai production. HR-35 chưa tương đương toàn Customizer: chưa có thư viện lựa chọn/Excel, nhập trong toàn form tạo/sửa hồ sơ, hoặc toàn bộ trường hệ thống. Không tạo trường tenant giả để đủ số lượng.

Khảo sát thêm: Trial đơn vắng mặt325 MK003 ngày14/09/2026 08:00–12:00, lý do “Lý do cá nhân” nhưng Tính công Có/Yêu cầu chốt Có. Không được suy theo tên lý do rằng personal luôn không lương hoặc có phạt. Không sửa/duyệt/hoàn duyệt đơn nguồn. Template QA551 vẫn active cho kiểm tra tiếp, phải chuyển inactive khi xong.


Trial form550 hiện hữu xác nhận các dòng Tháng CONGLAM_LE/GIO_CALE có TYPE=CONST, các dòng Ca TYPE=COLUMN; dropdown Tháng khóa Cột mới (ảnh trực tiếp), không phải lỗi click. Đã sửa editor: Tháng khóa Cột mới, ngoài Tháng khóa Hằng số, chuyển phạm vi xóa kiểu không hợp lệ, tên cột khóa khi chưa chọn kiểu; mẫu cũ MONTH/column vẫn đọc/hiển thị được để tương thích. Chưa thay validator cũ thành cấm dữ liệu legacy. Impact Formulas LOW1direct2flows báo trước. Cần Chrome QA sau sửa này +webbuild mới, không coi build19:45 bao gồm nó.

SAVE origin Chrome đã đạt cả general vàformula, cuốiURL đúng /boards/:id?tab=formula. Period actualAPI sau scopingpendingjob/sanitize đã đạt frozen/rawchange/lock/recalc409/requestsindependent/history/ngoàimẫukhôngđổi; `/tmp/at262736-release-period-qa.log`. Fixtureimport ae2... giờ đã recalc vềraw, không còn .75 đã thử UI trước. Fullgates sau pendingjob:1276unit/154,115e2e/18,typesAPI đạt;52UI và lint0errors85warnings, APIproductionbuild riêng đãxong. Isolatedwebbuild trước lastMONTHkind đãđạt. Forceindex2/detectall:88trackedfiles932symbols210processes CRITICAL, đã thôngbáouser; phải stageallnewfiles/rerunfullindex+detectstaged trướccommit. Chưacommit/push/deploy.

**Một yêu cầu xác nhận đang chờ:** để đo TOTAL_SATURDAY_ODD/EVEN chính xác, đã chuẩn bị bản nháp Trial riêng tên `QA AT-27 đối chiếu lịch — 11-12-2026`, tab `parityDraft` id769349566, /apps/timekeep-attendance-template/add, markedHandoff. Chưa nhấn Cập nhật/CHƯA tạo record. Đã hỏi async cho phép lưu và sau test chuyểnKhônghoạtđộng vì đây là thay đổi cấuhìnhTrial ngoàiHelios (browserpolicy requiresconfirmation). Không lưu khi chưa replyđồngý. Draft: LIST chỉHQ_788/người đanglogin12985, cycle1–31 monthly, effective01/07/2027–31/07/2027, calculationFromblank. OneMONTH/CONST/NUMBER `QA_CALENDAR=TOTAL_SATURDAY_ODD*100+TOTAL_SATURDAY_EVEN*10+TOTAL_FULL_WEEK`, company1/personal0, standardOTHER=TOTAL_SATURDAY_ODD. ĐãđọcDOMvaluexácnhậntấtcả. Month07/2027 có5thứBảy, tuầnISOđầulàchẵn, nên táchđượccáchđếmISO vàordinalmonth. Cóthểsourcekhôngtínhbảngtươnglaithìchỉxemstandard; nếukhôngđủbằngchứngđừngsuy. HãymarkHandoff lại nếuquaCUAturn khác tronglúcđợiphêduyệt.

Own `referenceFinal` Trialedit550 chỉđọctypes, đãHủy bỏ khônglưu; tạomới/draft1AITimekeeperchatpopup tựload khônggửitin/khôngdùngAIanswerlàmnguồn. NativeAX/DOMsource: getByText on pseudo placeholders thườngkhôngmatch; clickparentxs mởmenu; CSS `.xs-pop-item[value=...]` hiệuquả nếuoptionenabled (COLUMNMONTHgraykhôngđổi). Source fill trêninputopacity0 không giữvalue; nativeclick+typeText hoặc pressSequentially actualvisibleinputs giữđúng. Nhân sựpopupchọnbằngnativeAXtext kếtquả mới,đãreadselectusers[1]12985. NativeAXindexcóthểstaleafterreread, lấyfreshtrướcactions. BrowserprofilegiữstableextensionDũng/browser4, khôngnumeric3saureset. Safari vẫnđợicửasổ/cgWindowNotFound, câu hỏi async riêng cũ chưa trảlời. Browseractivity đãcomplete. Không takeover.

## 11/12 khoảng 19:45 — Thâm niên, kiểm tra cuối và luồng lưu (đang tiếp tục)

AT-26/27/36 tiếp tục trong worktree `codex/AT-26-27-36-completion`, chưa commit/push/deploy. Main dirty không đụng; origin/main vẫn AT58 `44644e3`, chưa tích hợp. Ba item partial, không ghi hoàn tất giả. Không subagent. Không takeover pending. CUA activity hiện đã đóng sau khảo sát từ khóa công tác. Safari vẫn `cgWindowNotFound` khi getApp cả tên/bundle; async yêu cầu mở cửa sổ Safari trống chưa có trả lời. QA Safari trước19:05 giữ bằng chứng cũ; các thay đổi mới chỉ Chrome/API, không ghi Safari mới đạt.

**Sửa thông tin browser cũ:** numeric ID thay đổi khi kernel reset! Chọn profile Dũng bằng stable extensionInstanceId `1951bb19-d81b-4cca-b6d4-28eeddff181a` (provider `6bf3e71f-3e43-427c-a34b-869ffed288bb`), hiện browser4. Browser3 sau reset trở thành Dương, không phải Trial hết đăng nhập. Đã đóng chỉ tab do mình mở nhầm769349537. Không đổi profile mới nữa. Binding `browser` đúng4, session “🔎 Hoàn tất bảng công”. Own `numericQA` tab ở danh mục3182; `referenceFinal` own Trial550 đang dictionaryMISSIONS, không sửa/lưu nguồn. Không đụng draft user/Safari7F0... hoặc QA3181/4181.

Đã chứng minh Thâm niên trên Trial qua tìm kiếm HR có s riêng, không lưu lối tắt: actual field year_join, toán tử equal/greater/less_equal. HQ_788 start20/10 => equal0.1 match, equal0 hoặc0.140 khôngmatch; greater0.1 khôngmatch, greater0.08 match, <=0.09 khôngmatch. HQ_615 start14/09 =>equal0.2 match. Đơn vị năm lẻ một chữ số; hai mẫu chưa phân biệt mọi thuật toán round/truncate biên/leap, không tuyên bố đã chứng minh tất cả. Implement tenureYears string fact tính elapsed365.2425 round1/max0, companyDay hiện tại. 26 field-backed, numeric9ops bằng/gt/gte/lt/lte/khoảng/empty/notEmpty/khác đúng thứ tự Trial. Valid finite decimal strict, numeric between 2–10 không so chuỗi. API derived failclosed nếu thiếucontext. Không đọc profileData/salary/PII, không sao chép 124nhãn tenant thành lựa chọn giả.

GitNexus filters CRITICAL1–3direct/7flows đã báo trước sửa, UI helpers LOW1–3direct/1–2flows. Test14/2 +52UI +API/webtypes đạt. ActualQA script `/tmp/at262736-tenure-qa.mjs` và log đạt6conditions/save/reopen/people pagination khớpoptions: >=0 215,=0.9 207,between2–10 2,notEmpty215,empty0,<1 212. Fixture `7e43c7a4-77fa-4cea-986a-c94242d60249`. Chrome đã lưu2–10/mở lại giữ2ô+toán tử+2nhân sự; emptyẩnspinbutton, Hủy khônglưuempty. Currentfixturecriteria BETWEEN2–10. Menu Sao chép đường dẫn đã được xác minh thật clipboard.readText trả đúng URL fixture; lượt trướcđọcquásớmtrống, khôngcònlà blocker. Submenu đủ3mục/keyboard đã kiểm.

Mô tả Trial thực tế là preview48px, focus mởrichtext~294px, blurvề48px. New RichNoteField bọcsharedRichNoteEditor, link popup portal classname để không bị outside-dismiss. Chrome đã nhập Bold+link https://example.com/qa-at27, save/reopenDetail giữformat/link ở fixturef20..., sanitizer cảdescription/reportNote/legacy. Lint tăng84→85warn do setPreview clientDOMParser effect, 0errors; chưa đổi chỉ để chewarning. Toolbar cơ bản thực, chưa có mọi nút AI/voice/table của Trial. Không nói plaintextarea nữa.

OT actualQA `/tmp/at262736-overtime-clock-qa.mjs` đạt template`0b757a6f-39cb-4dc7-872d-0de57330f637`, employee9700af8a..., Dec9 20–23 OT3h/night1h. TIME_START20:00/22:00 vàEND22:00/23:00 đúng ngày, fullweeks3,customstandard24,issues[]. Chrome thấy3V +cộtclocks/tháng3/1/3/24. Sửa report totalUnits: nếu có bất cứ formulaRows thì lấy calculated.month.CAL_WORKDAY, thay vì chỉ khi overrideMONTHCAL_WORKDAY; tránh tổng tháng bỏOT dù ngày đãtính. ActualcomputedCore+total1.375 (holiday1+OT.375) đã đạt; 52service/payrollsource/previewtestsđạt. Full1275unit/154suites +115e2e/18 +52UI +API/webtypes +strictaudit0errors/0missingroutes và lint0errors85warnings đạt trước chỉnh pendingjob/cuối saveorigin. Isolated production API/web build `/tmp/at262736-release-{api,web}-build.log` đã đạt với NODE_ENV=production, chưa chứa pendingjob cuối.

Chrome phát hiện SAVE từdetailquaycatalog dùcancelgiữorigin. Đã sửa Board.save giữ returnTo general/formula khiediting, clone/createvẫncatalog. Board LOW1direct1flow/Roster LOW1direct2flows báo trước sửa; targetlint/typeswebđạt. CầnChrome hậu kiểmSAVE general+formula sau sửa.

Ràcodechốt: assertNoPending trước chặnjob cùng ngày của cảngười ngoài. Đã sửa đọcselectorjob/kiểm giao employeeIds mẫu, nullglobal/corruptfailclosed. reportfrozen sanitize thêmdescription. Impacts assertNoPending LOW1direct1flow/change+report LOW1direct0resolved, đã thông báo. Targetperiod14test/typecheckAPIđạt. Script thực tế `/tmp/at262736-period-qa.mjs` đang session96809, log`/tmp/at262736-release-period-qa.log`, cần thu; script recalcfixtureae2... sẽ đổi .75UIimportđãghi trước vềraw0, không coiUIimportfixturecòn. Cần testfresh afterchanges +rsyncAPI isolated/rebuildAPI. Index force `/tmp/at262736-final-review-index.log` xong nhưng trước pendingjoblast, force/detect trước commit.

ActualTrialdictionaryMONTH vẫnTOTAL_SATURDAY_ODD/EVEN chỉ nói tuần lẻ/chẵn, chưa rõ tuần năm/tháng. Không đoán. HAS_PENALTY không có cấu hình lýdovắng đã khảo sát, nguồn chưa biết. CustomHRfield infrastructure hiện chưa có (profileData chứaprivate, records encrypted), chưa triển khai hết tenantfilter. Đây vẫn khác biệt thật, không xóa khỏima trận đểđánhdone. Core công thức/công tác/chốt/OT đã thựcQA, nhưng tiếp tục giải quyết phầncòn +Safari +review/integrate/deploy. Build root `/tmp/at262736-build-root`/functionsload(atBuildRoot), QA secretprefix functionsload(qa2) tuyệtđốikhôngin. QA4182watch/3182PID154 vẫnsống, không build vào.next3182/dừngdraftuser.

## 11/12 — AT-26/27/36 · Kỳ chốt theo mẫu, nhiều điều kiện tách, nguồn hợp đồng và Export đầy đủ

## 11/12 khoảng16:20 — nhập theo mẫu, bộ lọc hiệu lực và trang chi tiết AT-26/27/36

Vẫn worktree codex/AT-26-27-36-completion, chưa commit/push/deploy. Không còn blocker đăng nhập Trial: Chrome3 hiện authenticated, đã khảo sát tiếp trực tiếp bằng tab nghiên cứu riêng. Giữ browserID3, không đổi profile. Group riêng “🔎 Kiểm thử bảng công” blue/window769349449 nền, qaBackground769349446; qaVerify user đang dùng /user/attendance/timesheet và Safari user draft3182 KHÔNG đụng. CUA completion đã gửi, không pendingtakeover. Trial tab cũ550 edit giữ nguyên. Popup Trial thường nối cuối DOM sau AIchat, snapshot ngay sauclick có thểstatecũ; đọc cuối/menu saukhi load, không dùng nội dung AIchat.

ScopedImport đã nối5 loại hiện có qua decorator AttendanceTemplateImports OnApplicationBootstrap, API+worker cùng đăng ký. Options template/month/memberIDs/version do server suy; validate và commit kiểm lại account/grants/owner/READ+WRITE/membership/version/kỳ chốt/ngày chính xác, không nhận employeeIDs client, giữ luồng import chung. Clamp recalc cycle5handler, audit template riêng. QA XLSX thật qua MinIO/ImportsService validateJob+commitJob đạt: người ngoài/ngày ngoài bị chặn; Dec2 fixture ae2ab69e... =0.5, ngoài mẫu updatedAt nguyên, audit có. /tmp/at262736-import-qa.cjs +log. Manualadjustment testđãrevoke nhưngrawAttendanceDaycầnrecalc đểreset. UIChrome menu5loại/title/cycle/backđạt. Filechooser upload bị extension chặn “Allow access to file URLs”; đã thông báo, không đổi permission/không takeover, không coi UIuploadđạt. BoundedmanualUIworker63675 timeoutNOJOB đãexit; không fullworkerQA.

Bộ lọc18→25 trườngnguồn thật: kiêm nhiệm phòng/vị trí, loại HĐ, hình thức/nơi làm việc theo HĐ+phụlục hiệu lực, tài khoản/ngày tạo. Helper attendance-template-filter-facts không trả amount/profileData/password. loadTemplateSubjects7callers(Template report/recalc/queue,period,import,reports,schedule) await chung; derivedconditions AND/OR, negative multi không lộ người ngoài, dữ liệucorrupt failclosed. Operator đểtrống/khôngtrống backend/UI, no-valueẩn ô nhập. Formmới2defaultdept+position (trước thực tế3 khácmẫu). Trial126 trườnggồmcustom/PII, CHƯA có nguồnđủ/cơ chế quyền cho all126, không giảđãđủ.4factstest+empty+UI đạt; cầnQAAPI/browser save/reopen vàfullgateslatest.

Trial mới xácnhận: bấm tênmẫu → detailconfig /view?ID=550, “Đi tới” riêng tới bảngkếtquả. Detail2tabsThôngtinchung/Côngthức, generalleft2/3cardfacts+Nhânsự6colscheckbox/code/name/dept/position/jobtitle, activityright1/3; formula10cols +Côngchuẩn, noactivitysidebar. Đã thêm GET :id/people (backlogkhai báo) scopedREAD+viewer+membership trướcpagination, không đòi AttendanceDay/active/employmentdates; viewers/referenceNameschỉREADscope. Route mới /user/attendance/timesheet/boards/[id], tabformula, toolbarTừkhóa/Đi tới/Trạngthái/Sửa/Nhânbản, listnameinactivecũng mởdetail, oldGoTo chọnmonthclamped hiệu lực. Dùng sharedlistlayout/keywords/controls; activityAPI có thật. ChromeQAgeneral/formulatab10cols/dictionaryEscfocusđạt, screenshotsoTrial phát hiệnnềnsurfaceRaisedbeigeđãđổiappBackgroundxanh vàtitleblack; cầnrecheckCSS+Safari. 26serviceunit/13HTTP đạt; API/webtypesđạt(sau nexttypegen), audit0routechưa khai báo. Newpeopleunitinactivefuture/noreport vàdenyhidden; HTTPquery/guard đạt.

Trialpersonalđãmở đúng /user-board-attendance?customMenu=user-board-attendance: có nhiều tabmẫu TAH1/BCC/BC/BC1/Pepsico +Danh sách; chọnmẫuđổiURL view_id, thốngkêrighttabsphátsinh/khôngphátsinh. Điều này gỡ vướng chọnmẫu: cần triển khai lựa chọn rõ theo membershipself, không tự chọn mẫu để ghi đè công/lương. Chưa codepersonal. API report impactLOW2direct2flows; AttendanceBoardLOW2direct2flows; AttendanceStatsPanelHIGH2direct3flows, CHƯA sửaStatsPanel nên chưa cầncảnhbáothayđổi (nếusửa phảiwarn). UserAttendancePageUNKNOWNroute khôngcaller; searchđã đọc page. Cần ownJwt-onlyendpoint riêngkhôngtemplateviewer để participantchỉxemchínhmình, projectionkhôngemployeeIds/viewerIds/expressions/others, policyAT46+frozenkỳchốt. Không fakeauth/impersonateowner.

Còn côngchuẩnfullmonth/trừn khi táchđangnull+issueguard, chưa tựsuyphân bổ; signaturestandardscheduled0cầnfix. ReportTrial41khôngduplicateperson30rows nênchưa cóbằngchứngsplitallocation. Từkhóa/phầncustombộlọc/tùychỉnh/personal/payroll chưađóng. Giữ3partial, khôngrelease subset. FullAPI1187/144 trướcfacts/people; currenttargetfacts143/21+UI44, latestpeople26/HTTP13; cầnfullunit/e2e/lint/type/buildmới. Buildisolated /tmp/at262736-build-root cũtrướcimport/facts/details, rsyncupdate trướcbuild; KHÔNGbuild3182userdraft. API4182watch10319, web3182sống. qa2 functionsstoresecretKHÔNGIN. GitNexusforceindexlatestbeforefactsdefaults/details; phảiforceindex/detect_changes trướccommit, riskHIGH/CRITICAL warntrướcedit. Staged28cũ+unstaged/untrackedmới giữnguyênkhôngreset. Docsbacklognotesstaleentrychưarewrite, updatekhihoànthiện.


Worktree at26-27-36, chưa commit/push/phát hành. Trial Safari đã đăng nhập; đã mở lại report41, Chốt hiện đúng hộp Xác nhận/Bạn có chắc/Đồng ý/Hủy bỏ và đã hủy. Khảo sát form550 xác nhận9lựa chọn tách, chọn nhiều. Thêm splitModes array/migration giữ legacy; lịch sử nhân sự gồm thay đổi tương lai để dựng lùi, lương/phụ cấp giải mã nội bộ chỉ so sánh, hợp đồng theo loại, workMode/phụ lục/cấp bậc. Không trả số lương qua DTO. Công thức Tháng lấy loại/mã/ngày hợp đồng, hình thức/nơi làm việc hiệu lực và cấp bậc thật. Sửa lịch kế hoạch theo tổ chức của đoạn, tải ca khi chỉ có công chuẩn theo lịch. Dictionary đổi tab về đầu và đóng trả focus.

Thêm AttendanceTemplatePeriod/migration và POST /attendance-templates/:id/period, quyền attendance-period.lock + chủ mẫu/admin + đủ toàn bộ nhân sự trong scope đọc/chốt. Chốt lưu kết quả tất cả trang và tất cả cột, từ chối tác vụ đang chạy, thiếu ngày, lỗi công thức, thay đổi trong lúc thu thập. Báo cáo đã chốt dùng snapshot và vẫn kiểm tra lại quyền hiện tại trước phân trang/cờ personal-company; mở chốt bắt buộc lý do. Chốt đơn khóa tạo/sửa theo requester + từng ngày trong chu kỳ (kể cả26–25), không duyệt hàng loạt, không khóa người ngoài mẫu. Sửa đơn không thể chuyển ngày cũ đã khóa sang ngày mở để lách. Cấu hình/trạng thái mẫu kiểm tra kỳ chốt trong transaction Serializable. Lịch sử ghi4tác vụ riêng mẫu.

QA DB helios_at262736_qa_20261211: khóa đơn độc lập, khóa công, thay raw workUnits không đổi snapshot, tính lại409, mở chốt không lý do400, mở có lý do đọc lại raw, ngoài mẫu updatedAt không đổi, audit đủ4event. Chrome thử chốt/mở đơn; Safari3182 Chốt đổi Mở chốt, Thêm người/Tính toán disabled, hộp lý do mở chốt; đã hủy khi user thao tác Safari và mở lại qua Chrome. Không chạm draft mới của user ở qaTemplates/Safari. Ô mẫu bổ sung x/N/L/P/KL/ONL/V từ trạng thái và nghỉ đã duyệt, số vẫn lấy kết quả công thức; mở popup5tab nguồn công read-only dùng component chung. Popup bị kế thừa căn giữa từ ô bảng đã sửa bằng portal, cần hậu kiểm lại sau sửa.

Export mẫu lấy tất cả trang theo cùng query/quyền, giữ số dòng tách, ký hiệu và cột công thức. Chrome tải file bang-cong-2026-12 (1).xlsx từ trang1/5 bảng201nhân sự. ExcelJS đọc thực tế202hàng/36cột, mã QA-AT26-EXP-001 đến201. Typecheck API/web,1181unit/143suites,112e2e/17,39UI +3kiểm thử hiển thị/xuất đạt; targetlint sạch sau sửaconst; auditstrict0lỗi/route chưa khai báo0. Build API/web đang chạy trên thư mục tạm, không dừng QA3182 đang có draft user. Phần chưa hoàn thành: bộ lọc mở rộng/trường tùy biến, ngữ nghĩa công chuẩn fullmonth khi tách (chưa tự suy phân bổ), Import scoped, cờ cá nhân tới lịch cá nhân/nguồn lương, Tùy chỉnh Trial chưa mở được. Không đánh done hoặc phát hành từng mảnh.

## 11/12 — AT-26/27/36 · Nghiệm thu backend, chờ phiên Trial

Nhánh riêng codex/AT-26-27-36-completion từ b29bb0c, chưa commit/phát hành. Khảo sát trực tiếp Trial form550, dictionary7scope và report41, matrix test-reports/2026-12-11-attendance-template-completion.md. Bổ sung interpreter Decimal/range/điều kiện, graph liên bảng/defaults, nguồn thực và metadata/snapshot ca; nối kết quả giờ/công/công ăn trên báo cáo, chuẩn chung khi không có nhóm riêng, dictionary7tab, menu bàn phím, dòng trống ban đầu. Tính lại/cập nhật nhân sự mới/lịch sử riêng mẫu theo scope+guard/audit; chặn chu kỳ có tháng chốt. QA API clone lưu/mở lại5công thức, công lễ1,4+2=6giờ, chuẩn/công tháng26; cập nhật1fixture12ngày, lặp0, ngoài mẫu không đổi. Toàn bộ1160unit/140suites,111e2e/17,39UI; typecheck/buildAPI/Webpack/auditstrict đạt, targetlint sạch. GitNexus HIGH compiler/options và CRITICAL7flow engine đã báo trước sửa, hồi quy engine193test đạt. Chưa QA UI mới trên Safari hoặc đủ luồng Trial do phiên Trial hết login, đã bàn giao user đăng nhập và trả quyền. Giữ partial cho ma trận chưa hoàn tất, không coi production đã cập nhật.

## 11/12 — AT-58 · Cột Phòng ban che Mã NV/Họ và tên khi cuộn ngang

- Đúng trang `/user/attendance/shift-schedule` (Bảng phân ca). Tái hiện bản trước trên QA3181: cột Phòng ban có lớp sticky nhưng `left:auto`, chạy vào vùng Mã NV/Họ và tên và che nội dung khi cuộn khoảng300px. Không nhầm sang danh sách Phân ca làm việc.
- Đối chiếu trực tiếp Safari Trial `/apps/timekeep-attendance-month`: ghim TT/Mã NV/Họ và tên/Phòng ban; Vị trí, ngày và cột tổng hợp cuộn phía sau. Kéo thanh ngang đến cuối và cuộn dọc trên Trial; không ghi dữ liệu.
- CSS cục bộ Bảng phân ca đặt left Phòng ban bằng tổng ba cột trước (360px). Màn <=700px chỉ ghim mã, bỏ position sticky thân các cột còn lại và hạ lớp header cuộn để không đè header mã. Cắt mã ca dài trong ô, hiển thị ellipsis; title và nhãn nút giữ nguyên để đọc đủ và mở chi tiết.
- Safari QA3183: đầu/giữa/cuối, 100/150%, ca dài không tràn. Chrome QA3183: cuộn giữa261px và cuối1462px, bốn cột ghim giữ x87/135/267/447px và hit-test tên/phòng ban đúng; lịch tuần7ngày cuộn310px;600px chỉ mã ghim x9px, cuộn2696px tới cuối không chồng lớp. Reset viewport/zoom sau kiểm. QA đọc API4181, DBclone có sẵn; không tạo/sửa nghiệp vụ.
- GitNexus upstream ShiftScheduleBoard LOW,1caller/1process. Typecheck,39UIpolicy,feature audit strict và build Webpack cuối đều đạt. Chưa push/deploy tại thời điểm ghi nhận; AT-58 giữ partial. Các phần AT-26/27/36 ở worktree riêng được giữ nguyên.

## 11/12 — AT-58 · Cột tổng hợp và luồng UX trước production

- Trial xác nhận Nghỉ phép gồm Đầu kỳ, Đã dùng, Cuối kỳ; Nghỉ bù gồm Đầu kỳ, Đã dùng, Số giờ thêm, Cuối kỳ; Công tổng gồm Số công, Tổng giờ; Công chuẩn đứng riêng. Các cột cuối là số đọc, menu Xem theo chọn mẫu và kỳ nằm phía trên.
- Helios dùng sổ giao dịch phép và loại nghỉ bù trong cấu hình làm thêm. Chỉ truy vấn nhân sự trong roster đã qua quyền/mẫu. Phân bổ giao dịch dùng/hoàn theo ngày đơn, cộng phép và hết hạn theo ngày hiệu lực; hỗ trợ số dư cũ thiếu sổ giao dịch và kỳ qua năm. Chưa cấu hình nghỉ bù hiển thị dấu gạch kèm giải thích. Công dự kiến theo ca, có trừ nghỉ giữa ca và giới hạn ngày làm việc của nhân viên; công chuẩn ưu tiên mẫu, sau đó quy tắc chung. CSV có đủ cột tổng hợp.
- QA Chrome tạo phiếu cá nhân cố định, chọn ca, lưu chờ; phiên người duyệt riêng duyệt thành đang áp dụng, hoàn duyệt có lý do thành đã hoàn duyệt và ghi lịch sử. Mở nhân bản giữ lịch/đối tượng. Lọc phiếu chờ, mở bảng chọn cột, chọn nhiều và xuất đã thử ở các lượt trước. API thử bản sửa chờ giữ lịch cũ, chặn bản sửa chờ thứ hai, duyệt đổi lịch, từ chối nhân viên không có quyền quản lý, bảng đăng ký lọc tháng và mã nhân sự.
- Safari đã đăng nhập lại. Nhập tệp lưu động, xem trước và lưu thành phiếu chờ. Đọc bảng lịch với các cột mới, danh sách phiếu và bảng đăng ký; mở ô đăng ký, đóng Escape. Hủy form quay về danh sách phiếu.
- Chi tiết các điểm vào, thao tác, quyền và trạng thái được ghi trong docs/test-reports/2026-12-11-shift-planning-ux.md. Bản đã gộp main cce0bf5 qua 1.136 unit, 108 e2e, 39 UI policy, typecheck, lint 0 lỗi/83 cảnh báo, build API/web, audit strict và 25 test triển khai. Chờ hậu kiểm release trước khi xác nhận production.

## 11/12 — AT-58 · Rà lại style và cột Phân ca

- Đo trực tiếp bảng Trial và QA trên cùng Chrome. Danh sách phiếu có ô chọn đầu dòng, tiêu đề, kiểu phân ca, loại ca, từ ngày, đến ngày, trạng thái, bước duyệt, ngày tạo và phòng ban. Helios đã cố định độ rộng thay vì tự giãn phần trăm, căn giữa ngày và trạng thái, mở rộng phòng ban, giữ nhãn trạng thái một dòng và liên kết bước duyệt. Chuyển sửa phiếu vào ô tiêu đề, hiện khi hover hoặc focus.
- Thêm chọn một/nhiều/tất cả phiếu của trang và xuất CSV các phiếu đã chọn qua bộ xuất có chống công thức bảng tính. Khi đổi bộ lọc/tùy chọn thì bỏ lựa chọn cũ. Đây là luồng chọn và xuất trên trang, hoàn duyệt vẫn theo từng phiếu.
- Bảng phân ca sửa cột tổ chức, cỡ chữ tiêu đề và hai hàng thứ/ngày. Bảng đăng ký có colgroup riêng để phòng ban và vị trí giữ độ rộng, tên nhân viên dùng chữ thường, ngày không tự giãn khi mã ca dài.
- Typecheck, lint phạm vi sửa, build web, 39 bài UI policy và audit strict đạt. GitNexus staged báo CRITICAL với 24 luồng. QA Chrome xác nhận hàng phiếu cao đồng đều, chọn một/tất cả và trạng thái chọn một phần, kích hoạt tải CSV, bộ chọn ngày, mở chi tiết phiếu và ô đăng ký. Safari cần đăng nhập lại như ghi nhận trước. Các nhóm số dư nghỉ phép/nghỉ bù/công chuẩn ở cuối lịch Trial còn cần nguồn dữ liệu tương ứng trong Helios. Lần chỉnh cột này ở QA, chưa production.

## 11/12 — AT-58 · Đối chiếu lại giao diện Phân ca

- **Điểm vào Trial.** Mở trực tiếp Bảng phân ca, Phân ca làm việc, Bảng đăng ký ca, chi tiết phiếu và nhập lưu động. Đối chiếu dải ngày và nút Thời gian ở bên phải, hàng đếm bản ghi, thứ/ngày theo hai tầng, cột cuối tuần, thanh lọc và Excel, thông tin chung hai cột, lịch sử hoạt động bên phải, hướng dẫn và tệp đính kèm ở trang nhập.
- **Helios.** Dùng các điều khiển của design-system cho bộ chọn tháng, menu, bảng và hộp thoại. Sắp lại thanh công cụ, độ rộng cột và mật độ dòng. Chi tiết hiển thị phòng ban, vị trí và người duyệt từ phiếu, nhân sự và quy trình. Hai lối nhập Excel giữ chọn tháng, kiểm tra tệp và xem trước. Số trang được giữ khi chuyển tùy chọn và gửi đúng đến API.
- **QA.** Chrome trên dữ liệu clone kiểm từng trang, nhóm phiếu chờ duyệt, menu tùy chọn và Excel, kỳ tháng/tuần, mở ô đăng ký và hoàn duyệt rồi hủy. Safari đã mở môi trường QA, phiên đăng nhập không dùng được ở lượt đối chiếu này. Chrome chưa bật quyền truy cập tệp cục bộ cho tiện ích, nên lần này kiểm giao diện nhập, tải tệp mẫu thành công và trạng thái nút trước khi có tệp. Luồng đọc và lưu tệp đã được nghiệm thu ở bản AT-58 trước đó.
- **Kiểm tra kỹ thuật.** Typecheck, lint phạm vi sửa, build web, 39 bài UI policy và audit strict đạt. GitNexus staged CRITICAL với 56 luồng đi qua các điểm vào và điều khiển Phân ca. Diff chỉ sửa web và tài liệu.
- **Khác biệt còn mở.** Trial có chọn nhiều phiếu và thao tác hàng loạt, thảo luận và 1AI Monitor. Helios dùng thao tác từng phiếu và lịch sử thật. Không thêm điều khiển chưa có luồng xử lý. Chưa phát hành lần chỉnh UI này lên production.

## 11/12 — AT-58 · Hoàn thiện chức năng và nghiệm thu phát hành

- **Đối chiếu Trial.** Chrome mở Bảng phân ca, chuyển sang mẫu F&B trong Xem theo. Trên Phân ca làm việc mở Trường hiển thị và mở rồi hủy xác nhận Hoàn duyệt. Form nhập lưu động chấp nhận khoảng giờ gõ trực tiếp. Bảng đăng ký có ô theo ngày và chi tiết trạng thái. [Hướng dẫn chính thức của 1Office](https://1office.vn/support_feature/phan-ca-lam-viec)
- **Bảng phân ca.** Lọc roster theo mẫu còn hoạt động, kết hợp quyền xem mẫu, giới hạn phòng ban của người xem và phạm vi Chấm công. Giữ tháng, tuần và tìm kiếm khi đổi chế độ. QA Chrome và Safari cùng xác nhận mẫu hiện đúng 1 trong 8 nhân sự; API từ chối mã mẫu không có quyền hoặc không tồn tại.
- **Phân ca làm việc.** QA bật cột Người tạo; thêm thứ tự cột, ẩn/hiện, lưu tùy chọn tài khoản, lịch sử phiếu và hoàn duyệt có lý do. API thử bản sửa được áp dụng, hoàn duyệt khôi phục bản trước, sửa lại sang vòng duyệt 2, trạng thái cũ và lỗi quyền ngoài phạm vi; kỳ chấm công tháng 12 đã chốt từ chối hoàn duyệt. Safari nhập Excel giờ 08:57–11:11 chưa có mã, xem trước rồi lưu phiếu chờ duyệt. Danh mục tạo ca mã riêng, mặc định quy đổi thời lượng trên 480 phút một công.
- **Bảng đăng ký ca.** Chrome và Safari mở tháng 12 có đơn QA, xem ngày/ca/trạng thái. Chrome kích hoạt xuất toàn bộ theo bộ lọc. Danh sách phiếu và bảng đăng ký đều dùng truy vấn có guard khi xuất; mẫu Excel giữ cột nhìn thấy trên danh sách phiếu.
- **Phát hành.** Migration AT-58 chưa từng chạy ở production được chỉnh thành bảng quan hệ mới và cột tùy chọn. Đã thử sạch trên DB clone từ bản trước AT-58 và qua kiểm tra SQL mở rộng của bộ triển khai. GitNexus đánh giá CRITICAL do thanh điều hướng, bộ chọn cột và giao diện hook của quy trình duyệt dùng chung; kiểm phần đã sửa qua API và hai trình duyệt. 1.109 unit, 108 e2e, 39 UI policy; typecheck, lint 0 lỗi, audit strict và kiểm tra bộ triển khai đạt. Các thao tác tạo, duyệt, hoàn duyệt đã thử chỉ trên QA.
- **Xác nhận production 11:25–11:26.** Main `cd94aa4`. Web đã đổi fingerprint tài nguyên đăng nhập; API mẫu bảng công, phiếu, đăng ký và lịch sử đã chuyển từ 404 sang điểm vào có xác thực. Cả ba URL web bảo toàn đường dẫn quay lại ở màn đăng nhập; health báo DB, Redis, worker đều up. Phiên browser chưa đăng nhập production nên thao tác có dữ liệu được nghiệm thu ở QA. GitHub Actions không khởi chạy do lỗi thanh toán; VPS phát hành từ main bằng pipeline riêng.

## 11/12 — AT-58 · Phân ca

- **Trial trên Chrome.** Kiểm tra menu khi rê chuột từ Chấm công, bảng lịch tháng, danh sách phiếu và chi tiết phiếu đã duyệt. Danh sách có ba kiểu phân ca, trạng thái, bước duyệt, ngày tạo và phòng ban. Hai luồng Excel nhận dữ liệu theo ngày; luồng lưu động thêm phòng ban, vị trí và chấm công tự động. Bảng đăng ký mở từng ô để xem ngày đăng ký, tên ca và trạng thái. Cài đặt dùng chung danh mục ca làm việc và có đối tượng duyệt riêng cho phiếu phân ca.
- **Helios.** Bảng phân ca ở điểm vào cũ với chế độ tuần/tháng. Danh sách phiếu và bảng đăng ký có tìm kiếm, sắp xếp, phân trang, xuất trang và kiểm tra phạm vi trên API. Chi tiết phiếu nối form sửa/nhân bản, tệp đính kèm và quy trình. Nhập Excel dùng mã nhân sự/mã chấm công, mã ca và kiểm tra trước khi ghi. Phiếu có quy trình hoạt động dùng engine duyệt hiện hành; phiếu/bản sửa chờ duyệt được giữ ngoài lịch. Khi duyệt cuối, kiểm tra kỳ công/ca đang hoạt động, áp dụng phiếu, ghi audit và yêu cầu tính lại. DB lưu liên kết yêu cầu duyệt và phiếu bị thay thế.
- **QA Chrome/Safari 3180, API 4180, DB sao chép.** Chrome thử rê menu ba mục, bảng lịch, đọc danh sách và phiếu lưu động, chọn đối tượng quy trình và mở ô đăng ký rồi đóng bằng Escape. Safari mở bảng đăng ký, dùng tệp Excel có dòng 2 trống cho cả cá nhân và lưu động, xem trước, tạo hai phiếu chờ duyệt và mở form nhân bản. API kiểm tài khoản nhân viên bị từ chối truy cập danh sách quản lý, phiếu mới/bản sửa chờ và duyệt, chặn bản sửa chờ lần hai, trả lại phiếu nhập giữ trạng thái chưa áp dụng, báo cáo đơn đăng ký đổi từ Chờ duyệt sang Đã duyệt. Chỉ ghi dữ liệu QA.
- **Kiểm tra kỹ thuật.** 1.109 unit, 108 e2e, 39 UI policy, typecheck, build API/web và feature audit strict đạt. GitNexus staged CRITICAL do điều hướng và đăng ký đối tượng duyệt dùng chung. Đã rà diff, luồng lưu/duyệt, kiểm thử hồi quy và khởi động worker trên QA.
- **Phần còn lại.** Bảng phân ca hiện lọc theo phòng ban và nhân sự; chế độ theo mẫu bảng chấm công và tùy chỉnh danh sách của Trial chưa được nối. Điều chỉnh phiếu đã duyệt qua bản sửa trình duyệt; chưa có thao tác hoàn duyệt độc lập. Nhập ca lưu động bằng giờ chỉ ghép được ca đang hoạt động có giờ tương ứng. Xuất Excel áp dụng cho trang đang xem.

## 10/12 chiều — AT-26/36: đối chiếu lại luồng danh sách tự nạp

Trial Safari mới chọn List có 2 điều kiện mặc định, 1 dòng trống, không CTA thêm. Chọn phòng HR tự đổ 7 dòng, count7; xóa 1 còn6 giữ count7; xóa chip cuối về dòng trống. Helios sửa tự thay roster nháp theo điều kiện thực, không auto-all khi rỗng, preserve manual tới đổi lọc, +/xóa/tìm người; form row editor max1290px thay grid full-width, picker tìm/chip, operator compact. Safari QA3160 HCNS1, bỏ/đổi HL-003 thủ công, +, clear, chọn 2 phòng4, zoom125%, lưu sau bỏ1; report và edit đúng3. Không ghi prod/đổi API/DB. UI39, typecheck, audit, lint/build; GitNexus impact 4 LOW. Xem docs/test-reports/2026-12-10-attendance-template-roster-flow.md. Phạm vi đặc biệt cây phòng ban chưa triển khai, không giả dữ liệu. Chờ push/deploy.

## 10/12 17:08 — AT-26/36: bộ lọc mở rộng đã push main

Commit 393d8be655f1b47133f5f6d121816807f870e8ee trên origin/main và fix/AT-26-roster-filter-layout, worktree ../helios-office-at26-form. Safari Trial 126 mục (gồm custom); triển khai 3→18 điều kiện có nguồn HR thật, menu tìm kiếm, text/danh mục/5 ngày và các kỳ tương đối, VÀ/HOẶC, 4 trạng thái. Safari QA3160 danh sách HL-002 + ngày trước hiện tại + trạng thái đúng 1 người; lưu mẫu QA đối tượng động, report đúng 1, mở Sửa thấy 2 điều kiện persisted. DB clone/QA only. 1084 unit/131 suites, 108 e2e/17, 37 UI, typecheck, audit strict, target lint, API build/webpack production đạt; GitNexus impact LOW (sau full rebuild), detect staged MEDIUM 17 files/38 symbols/1 report flow. Chưa full 126; ưu tiên kết nối hợp đồng/nơi làm việc/kiêm nhiệm riêng, thâm niên và custom có quyền. Public BuildID jziG4yiqMP7wDpoANmCvj quan sát trước push, chưa xác nhận chứa 393d8be. Không ghi production, không reset worktree khác. QA3160 dev/API4160 đang chạy. Xem docs/test-reports/2026-12-10-attendance-template-filter-catalog.md ở worktree.

## 10/12 17:06 — AT-26/36: mở rộng bộ lọc nhân sự 3→18 trường

Safari Trial đọc menu 126 trường gồm custom, kiểm toán tử văn bản/ngày. Helios mở rộng 18 trường từ DB HR hiện có (ID/mã/tên, tổ chức/chức danh/cấp bậc, quản lý, trạng thái, loại lao động, 5 ngày); tìm kiếm menu; ngày tương đối tuần/tháng/năm; whitelist DTO + query Prisma thực, scope giữ nguyên, không migration. QA Safari roster 1 người HL-002 với mã/ngày/trạng thái, thêm vào draft rồi hủy; mẫu đối tượng động QA AT26 điều kiện mở rộng 1012 đã lưu trong DB clone, report đúng 1 người và Sửa mở lại đúng 2 điều kiện. 1084 unit/131 suites, 108 e2e/17, 37 UI policy, typecheck, webpack production, target eslint, strict audit đạt. Chưa full 126 trường; hợp đồng/nơi làm việc/kiêm nhiệm riêng/custom cần nguồn và quyền. GitNexus rebuild full (incremental trước đó nhầm id): 10 symbol chỉnh LOW, options/validate 2 callers mỗi, templateGroupWhere 2 callers/2 flows. Không thay đổi payroll/dữ liệu công gốc. Xem docs/test-reports/2026-12-10-attendance-template-filter-catalog.md. Chưa kiểm chứng deploy production.

## 10/12 16:47 — AT-26/36: đã push sửa bộ lọc Danh sách nhân sự

Commit 89d07ccafd2e669c269ef6ba380a3def44704fc2 trên origin/main và nhánh fix/AT-26-roster-filter-layout. Bỏ CSS giới hạn 240px, rộng 550px co giãn, sửa layout nút và nhãn. Trial/Safari QA3160 đã trực tiếp kiểm lọc, thêm nhân sự, nhóm HOẶC, chế độ Đối tượng, zoom 150%, hủy nháp; không đổi dữ liệu production. Typecheck, UI policy 34/34, audit strict, eslint 3 file và Webpack build đạt; GitNexus staged LOW, 7 file/15 symbol. Public BuildID 16:46 đã chuyển rqSC8zgm0tFby9MBSdqZr (health OK), chưa xác nhận chứa commit 89d07cc; không khẳng định live. QA3160 dev đang chạy (production start bị vòng redirect cookie localhost; dev đã nghiệm thu). Không đụng root/at38 của phiên khác.

## 10/12 16:45 — AT-26/36: sửa bộ lọc Danh sách nhân sự bị co 240px

Đối chiếu trực tiếp Trial chế độ Danh sách: bộ chọn rộng khoảng 550px, nhãn + toán tử cùng hàng, điều kiện/Hoặc cạnh nhau, metadata roster đọc rõ. Lỗi do CSS legacy .rosterFilter>div width:240px còn sót sau đổi sang nhóm điều kiện. Đã bỏ giới hạn cũ, dùng width 100% max550px, layout co giãn, nhãn lựa chọn ngắn có accessible group labels, nút thêm vô hiệu nếu hết nhân sự, ô metadata nháp readonly. Không đổi nghiệp vụ lọc/DB/API. Safari QA3160: desktop form align 550px; HCNS trả 1 HL002, thêm nháp và nút disabled; OR nhóm 2, 125/150% vẫn không co nhãn; chế độ Đối tượng 3 trường align; hủy nháp, số mẫu vẫn 3. Hồi quy UI policy34/typecheck/audit strict đạt. GitNexus TemplateConditions LOW 2 callers/2 flows, TemplateRoster LOW 1 caller/2 flows. Source worktree ../helios-office-at26-form nhánh fix/AT-26-roster-filter-layout; chờ build/push/production.


## 10/12 16:39 — AT-26/27/36: chờ kiểm chứng deploy

Code 3e7d3c2 đã lên main 16:25, main e90fdb6 kế thừa. Webpack production thành công. Safari QA bản production 3160 xác nhận 26 cột đã lưu, 7 lựa chọn bảng, công chuẩn có dòng ban đầu, thay MEETINGS thành cột mới/hủy nháp, report đủ 8 cột + 3 cột công thức/ghi chú. Office public BuildID vẫn MNZ6xTooyLv5q0uUY8Een lúc 16:39, health DB/Redis/worker up. IDE SSH phiên cũ đóng, batch SSH không có key hợp lệ, đã hỏi user mở SSH để đọc nhật ký (không hỏi mật khẩu). Chưa biết deploy đang chạy hay lỗi, chưa nghiệm thu Office. Không push docs-only hoặc chạy deploy trùng. Giữ partial cho 5 kiểu tách dòng và từ khóa thiếu nguồn; tiếp theo đọc journal VPS / marker SHA, Safari form mới chỉ mở/hủy, không lưu dữ liệu production.


## 10/12 16:29 — QA bản Webpack production AT-26/27

Safari tại localhost:3160 (DB clone riêng, bản production build 3e7d3c2) đã mở lại mẫu QA: tám cột mới nằm trong 26 chip, công thức tháng 3 nguồn đã lưu, menu Bảng đủ 7 lựa chọn; chọn MEETINGS tự chuyển Cột mới, hủy nháp; Công chuẩn hiện dòng chọn đầu; mở báo cáo thấy đủ 8 cột + 3 cột công thức + ghi chú. Không ghi production. Đã push main 16:25, main sau đó có e90fdb6 kế thừa bản này. Public BuildID quan sát 16:28 vẫn MNZ6xTooyLv5q0uUY8Een; SSH IDE cũ đã đóng (terminal zsh), cần hậu kiểm Office qua build/UI.


## 10/12 16:25 — AT-26/27/36: form mẫu bảng chấm công đã push main

Commit 3e7d3c2d246ed0f68f2bf8b8c8e71a0cd70e550e, worktree ../helios-office-at26-form. Đối chiếu trực tiếp Trial: điều kiện thuộc/không thuộc nhiều nhóm HOẶC, 26 cột và 7 bảng công thức (từ khóa có nguồn), dòng chọn công chuẩn ban đầu, 6 cấu hình khác tách dòng/làm tròn/hiển thị/OT ngày/năm/ghi chú. Dữ liệu thật, migration đã áp DB clone, DTO/audit/scope. 3 cách tách lịch sử, 5 còn thiếu vì nguồn lịch sử; không sửa công gốc/payroll. QA Safari tạo/mở lại mẫu 2 nhóm/5 người, QA API chọn toàn bộ 26 cột và 3 công thức nguồn mới, báo cáo thành công. 1073 unit/130 suites, 107 e2e/17 suites, 34 UI policy, typecheck, API build, web webpack NODE_ENV=production, lint 0 lỗi/81 warning cũ, audit strict đạt. GitNexus staged HIGH và compare CRITICAL đã cảnh báo/soát. Đã push 16:25; chưa hậu kiểm production. Tham khảo docs/test-reports/2026-12-10-attendance-template-form-expansion.md trong worktree. Không reset root/at38 đang có việc của phiên khác.


## 10/12 16h — AT-26/27/36: bổ sung chi tiết form mẫu bảng công

Worktree riêng `../helios-office-at26-form`, nhánh `feat/AT-26-form-completion`, nền b31183c; không sửa source root/at38 đang có các thay đổi khác. Safari Trial/Admin kiểm tra trực tiếp form 2 tab, đối tượng (thuộc/không thuộc, nhóm OR), danh mục 26 cột, 7 bảng công thức, 9 kiểu tách dòng, làm tròn, hiển thị, ngưỡng ngày/năm và ghi chú. Đã triển khai nhóm điều kiện DB/DTO/guard/audit, lọc roster, 26 cột dựa nguồn có thật, 6 trường Cài đặt khác, 3 cách tách theo lịch sử, công thức 3 nguồn bổ sung từ đơn duyệt/log với từ khóa tối thiểu; không đổi công gốc/payroll hoặc chặn duyệt tăng ca. Không tạo dữ liệu Trial/production. QA riêng DB helios_at26_form_qa_20261210, API4160/web3160 Redis13: tạo mẫu QA AT26 form 1012, nhóm HCNS/SRG OR Product, lưu 0.25/giờ tổng/50%/200h/ghi chú, report 5 nhân sự và reload edit giữ đúng DB. Phạm vi còn thiếu: 5 cách tách dòng lịch sử, các từ khóa engine Trial chưa có nguồn, SUMIFS/range tùy ý, phân bổ công chuẩn tháng khi tách, ghi chú rich text; không coi là đạt toàn bộ Trial. Xem báo cáo test-reports/2026-12-10-attendance-template-form-expansion.md.


## 10/12 — Hoàn thiện điều hướng và công cụ bảng Chấm công (AT-16/26/36/37/38)

Đã đối chiếu từng trang Trial/Admin trong Safari theo báo cáo audit, triển khai luồng tương đương bằng component Helios: bảng quản trị có chọn mẫu và lịch compact; bảng mẫu có sort/chọn cột/lọc đối tượng tại header, tìm người xem và chuyển mẫu trong báo cáo; Công ăn mở cài đặt chấm công và ghi rõ tổng trang; Tự động có lọc header/sort/chọn cột. Sort server trước phân trang, giữ scope và quyền; không thay DB/engine.

Safari QA3150/4150: sort hai mẫu theo tên hai chiều, lọc đối tượng trả 0, ẩn cột giữ khi reload; lọc Tự động HCNS trả 0, reset trả 1, ẩn chức danh; chuyển mẫu từ bảng toàn công ty/giữ tháng và tab chi tiết; tìm HL001 trong form và hủy nháp; Công ăn ba tab 1/0/1 và mở đúng trang settings. Không ghi nghiệp vụ. 1007 unit/125 suites, 107 e2e/17 suites, 33 UI policy, typecheck API/web, build API/web, lint mục tiêu và audit strict đạt. Không đóng partial; còn tách dòng/công thức mở rộng và thao tác Chốt đơn/Import/Thêm người, ngữ nghĩa cặp công ăn cần khảo sát. Chưa xác nhận production bản này. Source tại worktree helios-office-at38, không reset root dirty.


## 10/12 — Đối chiếu UX/UI và vị trí sau triển khai 9efae47

Safari Admin đã đối chiếu bốn mục Chấm công với Trial, gồm bảng quản trị hai tab, danh sách mẫu/form hai tab/báo cáo mẫu, Công ăn ba tab và Tự động danh sách/hộp tạo-sửa. Office đã xác nhận menu, lịch form và Công ăn Escape, Import/Export Escape, bộ lọc đóng ngoài, tạo/hủy nháp (0 mẫu/quy tắc vẫn 0). QA3150 dùng dữ liệu có sẵn để kiểm menu dòng, báo cáo mẫu 8 người, chi tiết thật, hộp sửa tự động readonly. Không ghi dữ liệu. Sai lệch còn: lọc Tự động đặt trái thay vì header, thiếu sắp xếp/chọn cột/chế độ xem, cài đặt trỏ shifts chung, báo cáo mẫu thiếu chuyển mẫu tại chỗ và thao tác nghiệp vụ, trợ giúp form và cặp công ăn/engine mở rộng. Chi tiết: `../helios-office-at38/docs/test-reports/2026-12-10-attendance-ux-position-audit.md` (P1/P2). Lượt này là audit, chưa sửa source hay push mới; giữ partial. Mốc chờ hậu kiểm nhóm trang chính phía dưới là lịch sử.

## 10/12 09:58 — UI mới đã triển khai, đang chốt hậu kiểm Safari

VPS160 ghi DEPLOY_OK lúc **09:52:48 +07** cho `9efae470e049d59110bc4cd03955527b19b74bc1`. Đã đọc trực tiếp marker trong API/web/worker qua phiên SSH người dùng mở ở terminal Antigravity; cả ba khớp SHA. Không thay mật khẩu hoặc 2FA aaPanel. SSH vẫn ở prompt, đã dừng lệnh theo dõi journal; không dừng pipeline bằng tay. Lint trên VPS: 0 lỗi, 81 cảnh báo cũ. Public BuildID mới `xt-9HXKSgeVCp0-HpMWuL`; health09:58 DB/Redis/worker up, heartbeat mới. Bản cũ là `rwKL7QgG4IsmlCO-zB1P6`.

Safari production đã thấy Tự động: tìm kiếm ở header, toolbar gọn/count/page/Export/Import/Cài đặt, empty state trong bảng; menu Import mở đúng hai tác vụ. Chưa hoàn tất Escape/click ngoài và hai trang còn lại vì user chuyển Safari trong lúc chạy, CUA ngắt nhiều lần. Đã hỏi giữ Safari3–5phút để chốt; không yêu cầu OTP nữa. Phải ghi đúng phạm vi đã kiểm, không lấy deploy thành công thay cho nghiệm thu UI. API hồi quy hôm10/12: 1.005 unit/125 bộ và107e2e/17bộ đều đạt; web build/types/33UIpolicy/auditstrict/targetlint0warning/full lint0error81warning đạt. Không ghi nghiệp vụ Trial/production.

Source vẫn ở worktree `../helios-office-at38` nhánh `fix/AT-26-trial-visual-parity`. Root rất dirty, không reset hoặc chép toàn bộ. Các mục AT-26/27/36–38 giữ partial cho nghiệp vụ nâng cao. Chỉ cập nhật hậu kiểm docs local, **không push docs-only** để tránh kích pipeline lại. Các mốc chờ triển khai phía dưới là lịch sử.

## 2026-12-10 — AT-26/27/37/38: sửa sai lệch UI còn lại

Đã mở lại Trial/Admin/Safari từng trang và xác nhận bản09/12 đã lên Office. Sửa header search/list tabs/paging/columns/density, form550px/control48px/section/công thức/roster, toolbar Công ăn/Tự động, bộ chọn tháng compact và hai tab báo cáo mẫu. QA3150/4150: tìm1mẫu, thay roster trong nháp rồi hủy, lọc phòng ban, menu/lịch/Escape, meal1/0/1,100/150%, tab chi tiết giữ mẫu/tháng. Web-only, không API/DB/engine. Chưa đóng nghiệp vụ partial; [phạm vi và QA](test-reports/2026-12-10-attendance-visual-parity.md). Đang chốt check/release, chưa xác nhận live10/12.

File này dùng để theo dõi tiến độ triển khai Helios Office: đã làm gì, đang ở trạng thái nào, còn phần nào cần làm tiếp.

## 2026-12-09 — AT-26/27: khảo sát lại, ưu tiên trang mẫu bảng công

- Sau chốt efaeda9, lượt cuộn16dòng phát hiện khe6px trên tiêu đề dính của bảng tạo tự động. Sửa CSS tách khoảng cách vào padding ô thay vì border-spacing dọc; Safari100/150% xác nhận tiêu đề che kín, footer rõ; hủy nháp/khôi phục zoom. Không đổi JS/API/nghiệp vụ. Webpack build cùng chế độ máy chủ đạt.

- Tiếp17:35–17:55 đã đối chiếu lại Trial hai trang còn lại: Công ăn ba tab/control/count/cột ghim/Settings→ca; Tự động danh sách/menu, hộp sửa nhỏ4trường khác hộp tạo nhiều người. Sửa month picker, cột thứ/ngày và ghim báo cáo mẫu, dialog sửa tự động riêng/readonly/contextmenu/page selector/Import submenu; tạo qua+ lần hai trở lại1dòng sau hủy16dòng. Safari100/150% và Escape đạt. Excel tải quaSafari kiểm độc lập0.5/27/240; công thức QA meal240phút cho1/0/1 ở ba tab. Chưa đóng các giới hạn nghiệp vụ/cấu hình hoặc xác nhận production.

- Safari Trial Admin: danh sách/menu/chọn dòng, form, từ điển và công thức, Hiện/Ẩn/tên cột, 11 cách tính công chuẩn, tooltip làm tròn và cấu hình mở rộng; không lưu Trial.
- Nối DB/API/audit/guard cho trạng thái hàng loạt, đọc mẫu/nhân bản, cột/người xem/kiêm nhiệm/tháng tính lại, công thức bốn cấp và công chuẩn riêng. Shared controls, nhãn nổi; sửa menu bị cắt và lịch tự mở lại do label lồng nút.
- Safari QA riêng3150/4150: đổi trạng thái/khôi phục count, nhân bản/hủy, lưu/mở lại tổng phút **240** khớp nguồn DB, công chuẩn **27**, nhiều cột giữ lựa chọn, lịch đóng đúng, form100/150% giữ thanh lưu/hủy và cuộn bảng. Không ghi công/payroll production. [Phạm vi và giới hạn](test-reports/2026-12-09-attendance-trial-survey.md).
- Chưa xong: tách dòng/làm tròn giờ chốt/OT, các bảng/từ khóa công thức khác, công cụ vận hành báo cáo, toàn bộ cột/quyền; nghiệm thu riêng Công ăn và Tự động chấm công. Item giữ partial; chưa xác nhận production của bản sửa này.

## 2026-12-09 — AT-36/37/38: Menu Chấm công và báo cáo bổ sung

- Đối chiếu Trial Admin trang Chấm công và ảnh menu 4 mục. Helios dùng submenu disclosure hover/click/keyboard chỉ tại Chấm công, các route còn lại giữ nguyên. Danh mục bảng theo phòng ban dùng API timesheets theo scope; công ăn là xem thử theo ngưỡng phút do người xem nhập, không ghi công/lương; tự động chấm công đọc kế hoạch phân ca hiệu lực có autoAttendance, chuyển về form thật theo quyền. Không đổi DB/guard/engine. Typecheck, 31 UI policy và audit strict đạt; detect CRITICAL do sidebar dùng chung, 22 luồng; sửa hẹp chỉ item có children. Safari local đã mở đúng route, đang chờ phản hồi đăng nhập/compile. Mẫu bảng độc lập và chính sách suất ăn chính thức chưa có; AT-26/27 và AT-36–38 chưa đóng.

## 2026-12-09 — AT-03: Ô lịch vuông và số giờ vắng mặt

- Ô lịch cá nhân 1:1, tối thiểu 128px, cuộn ngang khi thiếu chỗ. Vắng mặt hiện giờ công thực tế + V viết trên cao, kể cả 0V; bỏ × trong dữ liệu và chú thích. Giữ màu cảnh báo khi thiếu giờ, xanh nếu đủ giờ. 29 UI policy và audit strict đạt. Safari localhost Admin (chưa gắn hồ sơ) xác nhận hình học ô khoảng 170×170px; trạng thái giờ kiểm tra bằng test 0/4/6.5/8V. Đối chiếu Trial cùng luồng từ lần sửa AT-03 trước, không đổi nghiệp vụ.

## 2026-12-09 — AT-03: Màu và ký hiệu công cá nhân

- Đối chiếu Safari Trial trang Công cá nhân (tháng12, dữ liệu 0), ảnh SRG user cung cấp có P/KL/ONL/V/L/N. Sửa Helios theo ngữ nghĩa, giữ component/nhận diện và chức năng chấm công. API /attendance/me thêm danh mục nghỉ từ adjustment còn hiệu lực, đơn approved đúng requester; không thay engine, schema, quyền, bảng quản trị. Tách công lễ/nghỉ, giờ hưởng theo ca; 57 test API và 29 UI policy đạt, tách công online khỏi công nghỉ. Safari local khanglm 11/2026 có 8P xanh, 2/4 đỏ, 8V xanh, tổng3,75/30h và công nghỉ1; tháng12 có ×V vàng, N xanh, hôm nay xanh dương và ngày tương lai xám. Web webpack đạt. Chưa deploy. [Báo cáo](test-reports/2026-12-09-personal-attendance-status.md).

## 2026-12-09 — AT-31: sửa lỗi click chọn ca Safari

- Tái hiện production qua click chuột thật: focus chuyển đến bảng scroll, menu đóng trước checkbox onChange. Sửa dismiss theo pointer/focus, giữ nguyên lựa chọn và nghiệp vụ. 6 test hồi quy/21 UIpolicy, typecheck, lint tệp và audit strict đạt. Đã mở Trial Admin; chưa xác nhận local/production sau sửa vì phiên Safari đang dùng cho payroll. [Báo cáo](test-reports/2026-12-09-shift-picker-safari.md).

## Quy ước cập nhật

- Mỗi mốc hoàn thành sẽ thêm một entry mới theo ngày.
- Ghi rõ phạm vi, file/module chính, trạng thái kiểm tra và việc tiếp theo.
- Những phần chưa hoàn tất phải ghi là `Chưa xong` hoặc `Tiếp theo` để tránh nhầm là đã chạy thật.

## 2026-12-08

### PY-08 / CORE-31 — Xác nhận production sau deploy

- aaPanel160 DEPLOY_OK18:35:54+07 cho29a045f; đọc .helios-revision trong API/web/worker đều đúng SHA, canonical release đúng, timer tiếp tục UP_TO_DATE. Health DB/Redis/worker up20:14.
- Safari Admin đăng nhập lại bằng AutoFill, mở danh sách1kỳ/chi tiết3hàng tiêu đề/thông tin nguồn/menu trạng thái. Kỳ cũ đang duyệt/chưa gắn mẫu nên Tính lại/Chốt khóa đúng. Mẫu0; mở form tạo mẫu rồi Hủy về0, không ghi dữ liệu. Không chạy tính/duyệt/công bố lương thật; luồng đầy đủ đã QA Safari local. Không còn chờ cửa sổ/login/deploy. Chi tiết ở báo cáo payroll08/12.

### PY-06/08/10/15 — Tính từ công đã chốt và nghiệm thu tới phiếu cá nhân

- Trial Admin trực tiếp: điểm vào mẫu/kỳ, menu Tính lại, hộp xác nhận và thông tin nguồn; không ghi Trial. Nối nguồn công/OT/phép, hồ sơ lương theo hiệu lực và công chuẩn; worker tính cả người chờ, lưu tiến độ/lỗi, chống trùng, kiểm tra quyền/scope hiện tại. Dữ liệu tiền vẫn mã hóa, audit/queue không có tiền/token.
- Safari QA DB riêng: tạo kỳ2người, đổi lương giữa tháng tách11.060.000+22.000.000, ngườiB22.060.000, tổng55.120.000. Tính lại không trùng; mở nguồn báo2lỗi/giữ số cũ/chặn chốt; khôi phục→chốt→người duyệt khanglm duyệt18:11→Admin công bố→nhân viên haianh đọc đúng22.060.000. Các fixture do script chuẩn bị, thao tác nghiệp vụ kỳ/duyệt/công bố qua UI. Không chạm nghiệp vụ prod/DB local gốc/credential.
- CORE31 controller4945e5d cho UNIQUE INDEX chỉ trên bảng mới cùng migration,25test deploy đạt và cài VPS bằng SHA cố định/hash xác nhận trước payroll. PY giữ partial cho thuế/BHXH/điều chỉnh/đối soát thực tế; không tuyên bố toàn bộ UI giống Trial. [Báo cáo](test-reports/2026-12-08-payroll-calculation-flow.md).
- AT16/18 đã phát hành mainfdb9c11, VPS16017:47, Safari production xác nhận nhóm nghỉ/quỹ phép/lễ-có lương riêng, không ghi dữ liệu.

### AT-16 / AT-18 — Tách nghỉ, ngày lễ và quỹ phép trên bảng công

- Đã xem Trial Admin thực tế: ô lễ0ᴸ/nền đỏ, VM hiển thị số công và popup từng lý do/giờ/tính công; nhóm nghỉ theo lý do và quỹ ba cột.
- Bảng quản trị/Excel nối danh mục nghỉ và ledger thật, tách Công lễ/Công nghỉ có lương, giữ tổng công engine; nguồn approved/active/scoped, không tính nháp/chờ/hủy. Popup có giờ và nhãn tính công/hưởng lương.
- Safari local Khang26/11 NP15 thấy0ᴾ/1công nghỉ; VM03 vàVM09 đọc đúng giờ/nhãn; quỹ theo tháng đúng, desktop/605CSSpx đạt sau sửa chiều cao khung. Không ghi nghiệp vụ. 75test/6suite, API typecheck root/private client, web webpack/TypeScript, lint/audit strict đạt; ngày lễ chưa tính hiện–ᴸ, không nhầm nghỉ tuần. Chi tiết theo [báo cáo](test-reports/2026-12-08-timesheet-leave-display.md).
- Chưa push/deploy. Giới hạn: chưa có ngày lễ đã tính ở local/chưa tải Excel bằng Safari; không tuyên bố đối chứng ô ngày paid Trial chưa gặp. Mẫu/công thức tùy biến AT26/27 giữ phạm vi riêng.

## 2026-12-07


### AT-20 — Mapping mã chấm công theo mã máy
- API đồng bộ ưu tiên mã chấm công `device_id.employee_code` (VP + 23 → VP.23), không dùng store_code làm tiền tố. Giữ nguyên mã log/khóa chống trùng/phản hồi agent; khớp không phân biệt hoa thường, không thêm tiền tố hai lần. Mã không tiền tố cũ chỉ dùng khi khớp duy nhất và không xung đột mã ghép.
- API lỗi đồng bộ hiển thị, tìm kiếm mã ghép; gán và đếm chỉ trong cùng máy, từ chối mã của nhân viên khác và nhân sự đã nghỉ. Không đổi hồ sơ, không đổi UI, không migration hay đổi hợp đồng API với HOFFICE.
- 178 test/20 suite attendance trên nền phát hành, 29 test e2e guard API, API typecheck và audit features strict đạt. Chưa kiểm thử máy ZKTeco thực hoặc production; chưa push/deploy. GitNexus chạy lại bằng CLI trực tiếp với thư viện OpenSSL có sẵn: impact sync/resolve/syncErrors LOW (mỗi symbol 1 caller), kết hợp rà soát controller. Giữ nguyên thay đổi khác trong worktree.
- Với thiết bị cũ ZK có hàng đợi, không xóa/đổi ID tùy tiện: log chờ lưu theo device_id. Cấu hình mã máy VP cho log mới sau khi bản API được deploy; cần đối soát log cũ trước khi chuyển mã.



### AT-35 / AT-31 — Đính chính kiểm thử và sửa lỗi chuột ở chọn nhiều

- Đã tái hiện production bằng tọa độ chuột: bấm chữ Back Office làm menu đóng trước khi chọn. Kiểm tra checkbox qua truy cập phần tử trước đó bỏ sót chuỗi blur; kết luận ban đầu “chọn được” chưa xác nhận được thao tác chuột.
- Chỉ sửa AssignmentMultiSelect: đóng theo focusin ra ngoài và pointerdown, bỏ onBlur đóng sớm; Escape bắt ở document khi mở để hoạt động cả khi Safari đưa focus về body. Impact3caller/4flow HIGH đã cảnh báo, có hồi quy phân ca.
- Safari local bằng chuột đạt phòng ban2mục/vị trí/chức vụ/nhân sự/hợp đồng tính phép/hợp đồng ứng/lý do khấu trừ. Xong/Escape/Tab ra ngoài/bấm ngoài đạt. Phân ca chọn PhòngHCNS, HC+CA2 rồi Nghỉ tuần thay2ca đạt; không lưu policy/plan.
- Lint, webpack build cuối và typecheck sau khi Next tái tạo types đều đạt; audit strict đạt. Đã commit/push/deploy hotfix `7523060` lên VPS157 bằng cập nhật source hiện hữu và build web-only. Safari production bằng chuột đã đạt 6 nhóm đối tượng/hợp đồng và Escape; lý do khấu trừ mới kiểm tra local, không ghi chính sách. Login200, DB/Redis/worker up. Không migration/restart API-worker. [Báo cáo](test-reports/2026-12-07-leave-policy-pointer-selection.md).


### AT-35 — Kiểm tra ban đầu qua truy cập phần tử (đã đính chính ở mục trên)

- Safari Admin: “Ngày được bắt đầu tính phép” chọn phương án hợp đồng đầu tiên bằng chuột được; loại hợp đồng/chức vụ chọn checkbox và giữ chip được; danh mục vị trí có4giá trị.
- Các công tắc ứng, thai sản, nghỉ không lương dài hạn, khấu trừ, phép thưởng và giới hạn lũy kế đều bật được, xuất hiện trường phụ. Không bấm CẬP NHẬT; đã HỦY các lựa chọn thử.
- Riêng Cấp bậc áp dụng trống. Đã mở trang `/admin/settings/job-levels` bằng Admin, xác nhận “Không tìm thấy kết quả nào”; API options lấy từ JobLevel thật, không tự tạo hay sao chép5bậc mẫu Trial. Trial đã mở đúng màn và danh sách cấp bậc, chỉ xem.
- Đây là kiểm tra ban đầu chưa bao phủ cú bấm label bằng chuột; lỗi đó đã tái hiện và sửa ở mục trên. Mốc ban đầu không sửa code/quyền/cấu hình hoặc deploy. AT35 giữ partial cho các giới hạn đã ghi trước đó.


### AT-32 / AT-34 / AT-35 / LV-27 — Đã push và triển khai VPS157

- Code `a32d9d4` đã push nhánh `feat/AT-35-leave-policies`, source VPS cập nhật tại chỗ từ `27368c9`; backup DB/SHA/API/web runtime, không clone source.
- Áp4migration bổ sung, Prisma up-to-date, API và web webpack/TypeScript đạt; web khởi động14:23:05 +07. Health DB/Redis/worker up, login200, policy/reports chưa đăng nhập401.
- Safari production Admin đã mở bảng phép9hồ sơ, Cài đặt + lịch tháng, Máy chấm0/form/loại máy và Import; HỦY không lưu. Không ghi dữ liệu QA/chính sách hoặc thay tài khoản production. Dọn riêng webpack cache tái tạo được, còn9,3GB/86%; backup runtime+DB46MB giữ lại.
- Phạm vi smoke và giới hạn: [báo cáo triển khai](test-reports/2026-12-07-attendance-leave-vps-deploy.md). AT-32/35 giữ partial cho các kết quả Trial/cloud chưa đối chứng; không còn chờ deploy/đăng nhập.

### AT-35 / LV-27 — Safari E2E ứng phép và khấu trừ đã đạt

- NP51 gửi/giữ4/duyệt dùng4 trênquỹ3+ứng2, còn1; tắtứngbịchặn4>3, tính lại khôngtrùng, hủydơntrảphép. NP52 khônglương1ngày: pendingkhôngtrừ; approveworker tựtrừ0,5→2,5; tính lại2lầngiữ; cancelworker tựvề3. Mọi ghi qua Safari, không API/DB thayUI.
- Đã gỡ policy QA, hủy QA50–53, số dư về 3/used0/ứng0; thanh lý hợp đồng giả và tháo liên kết Admin–QA qua UI, giữ nhóm quyền. Tải lại đã xác minh trạng thái và số dư.
- Sửa lỗi nháp tạo hộ thiếu Gửi: 4 tệp code, 121 test/8 suite, typecheck/lint/build/audit/detect đạt. Safari NP53 lúc 10:59: lưu nháp → Gửi duyệt → Chờ duyệt → hủy đạt. Không còn chờ công cụ/đăng nhập; chưa push/deploy. [Báo cáo E2E](test-reports/2026-12-07-leave-policy-e2e.md).

### AT-35 — Đã kiểm tra lưu và tính lại chính sách nghỉ phép trên Safari

- Lưu/reload policy chỉQA_CALC; số dư3→4, tính lại không trùng; day15→2; phục hồi4; xóa policy và tính lại→3. Thử thưởng1/3tháng theo tháng phát sinh phép cũng3→4→gỡ về3. Mọi thay đổi nghiệp vụ QA qua UI localhost, không thay bằng API/DB, không ghi Trial/SRG/prod.
- Đọc thêm liên tục thưởng/tái tuyển trên Trial, sửa nhãn và engine thưởng theo tháng phát sinh phép. Sửa chu kỳ cắt12/Cùng năm và avatar xuống dòng trên mobile. Desktop/605CSSpx/menu/tab/trường ẩn, cài đặt cũ và lịch tháng bảng công đã xem; trả zoom100%.
- 93test leave/typecheck/build/lint/audit strict; migration dev đã áp. AT35 partial cho các kết quả nghiệp vụ Trial chưa thể quan sát và E2E ứng/khấu trừ với hợp đồng; chưa push/deploy. [Báo cáo](test-reports/2026-12-06-leave-policy-settings.md).

## 2026-12-05

### AT-32 — Máy chấm theo Trial trực tiếp, đã nghiệm thu local

- **05/12 — AT-32 Máy chấm local:** nhánh `fix/AT-19-trial-attendance-devices` tại worktree lv-ui, nền a0cf989. Đã xem Trial trực tiếp list3tab/tạo riêng/sửa modal/menu/columns/search, không ghi Trial. Local3000/API4000 đã nhận patch chọn lọc, migration `20261205113000_attendance_device_settings` áp riêng DB5433, client root giữ schema payroll. Safari tạo/sửa/bật/tắt máyQA, replay0log, xuấtExcel1dòng, uploadQA sau xác nhận→preview1→import1máy đạt; giữ QA-AT32-0512 và QA-AT32-IMPORT inactive. Desktop/zoom300%≈605CSSpx và lịch log đã xem, trả100%. 201test/20suite attendance +6test import cuối, API typecheck/root, web build, lint không lỗi/audit strict đạt. AT32 partial: còn lọc VÀ-HOẶC/lối tắt, Trialplus/import/wizard/chi tiết chưa mở đầy đủ. AT33 todo: cloudHanet/hãng khác chưa adapter, không thu secret giả; ZK/RonaldJack sync giữ thật. Chưa push/deploy. Báo cáo `docs/test-reports/2026-12-05-attendance-devices-trial-ui.md`; không còn chờ đăng nhập/upload approval.

Chi tiết đối chiếu, dữ liệu QA, kiểm tra và phần còn khác: [báo cáo Máy chấm](test-reports/2026-12-05-attendance-devices-trial-ui.md).

### AT-31 / AT-16 / AT-07 — Đã push và triển khai VPS 157 lúc 18:01:43 ngày 05/12

- Commit code `27368c9` đã push `origin/fix/AT-07-trial-shift-schedule`, triển khai tại chỗ lên `office.sunrockgroup.vn`, source hiện hữu `/opt/helios-office-test/source` (symlink đến `releases/au05-4bf5823`), từ `2ee3ea8` fast-forward đến bản mới. Không clone thêm source, không mang dữ liệu QA local lên production.
- Backup DB trước thay đổi `rollback-at31-27368c9/before.dump` 507KB/quyền600, giữ SHA cũ và API dist11MB. Prisma status xác nhận chỉ một migration chờ; đã deploy `20261205100000_shift_assignment_plans`. Generate client/build API, restart API+worker, build web webpack và TypeScript đạt, khởi động web18:01:43. Health công khai DB/Redis/worker up, login200, endpoint options chưa đăng nhập401; log xác nhận controller mới được đăng ký.
- Safari production: đăng nhập Admin bằng thông tin đã lưu trong Safari, không đọc/đổi mật khẩu. Bảng phân ca9hồ sơ tải thật; popup QA-E2E-0512 ngày06/12 giữ HC08:00–17:00, nguồn đơn DKC-2026-000002. Dấu +→Phân ca mở trang mới, menu đủ3kiểu; chuyển lưu động thấy đủ cột hỗ trợ/vị trí/tự động công, Cloud mở trạng thái rỗng qua API thật, HỦY BỎ; bảng công quản trị tải9hồ sơ đúng giao diện mới. Không lưu phân ca, upload, tính lại/chốt công hoặc sửa HR production trong lượt smoke này.
- Sau nghiệm thu đã dọn riêng web-next rollback763MB (artifact có thể build lại từ Git), giữ DB dump/API dist/SHA/source cũ/storage. Ổ còn9.1GB/87%, mọi container ứng dụng running. Bản sao web tức thời không còn; nếu cần về bản cũ phải checkout SHA cũ và build lại web. Còn giới hạn đối chiếu nghiệp vụ ghi trong báo cáo; chưa nghiệm thu lưu kế hoạch mới/máy chấm thật trên VPS.

### AT-31 — Hoàn thành phần phân ca còn thiếu theo Trial trực tiếp

- Đã mở Trial quản trị bằng Safari, chỉ xem/chọn thử/hủy; thực hiện nhóm/cá nhân/lưu động, các cách phân công, lịch không ngày kết thúc, nhiều ca, chức vụ/điều kiện VÀ-HOẶC, đính kèm và footer bằng component chung Helios. Không sửa UI bảng công cá nhân.
- Thêm DB kế hoạch/migration/API guard+số liệu theo scope/audit nguyên tử, dùng chung trong lịch/bảng công/tính công/check-in/đơn từ. Worker tự động công lưu động sau khi ca kết thúc, không thêm log máy giả.
- Safari localhost Admin đã lưu/mở lại 4 kế hoạch của QA_CALC_1796197257345: tuần mở sang01/2027+nhánh HOẶC,2ca12/12,lưu động04/12,chu kỳ3ngày rồi đổi khoảng ngày và18/12TĐ. Bảng công04/12 đúng240phút/0.5công/0vân tay, phòng gốcSRG không đổi. Sau xác nhận tải ảnhQA68byte từmáy→lưu/mở lại→chọn Cloud→lưu/mởảnh thành công; tìm rỗng và đóng/mở đặt lại đúng. Form/Cloud/footer kiểm tra zoom300%≈605CSSpx và trả100%.
- 327test/35suite, API typecheck root+worktree, web build webpack/lint, audit strict đạt. Migration local đã áp riêng; root nhận patch chọn lọc, giữ payroll và baseline DTO/nghỉ bù. AT31 done, chưa push/deploy. Giữ dữ liệu QA để xem; không sửa Trial/SRG/production. Giới hạn: trường tuỳ biến Trial không sao chép giả; quy ước thứ7/khác biệt nghỉ chưa đối chứng tính lương Trial, mẫu bảng công AT26 riêng. [Báo cáo nghiệm thu](test-reports/2026-12-05-shift-assignment-complete.md).

- **AP-02/AP-08/AP-10/AP-11/AP-14/AP-15, HR-03, AU-05, AT-07, LV-02/LV-03/LV-28 — E2E production qua Safari:** tạo QA-E2E-0512 và cấp qa.e2e0512 sau xác nhận; liên kết Admin với QA-APPROVER-0512 theo lựa chọn người dùng, giữ nhóm quyền. Quy trình QA-E2E-0512 v1 có nhánh theo người tạo đã hoạt động. Đơn DKC-2026-000002 lưu nháp/gửi13:35, Admin nhận hộp1/duyệt13:37, lịch sử kết thúc/hộp0; nhân viên nhận thông báo13:37:04, thấy Đã duyệt và ca HC06/12 chuyển từ Nghỉ thành08:00–17:00. Mật khẩu do người dùng tự xử lý; mọi nghiệp vụ tạo/cấp/gửi/duyệt/đọc kết quả qua UI, không API thay thế. **Còn lỗi:** cấp tài khoản tắt gửi email vẫn bắt email (AU05 partial); link thông báo thiếu back mở khung phân hệ (LV03/CORE29), quyền không bị nâng. Chưa bao phủ công/lương/log máy hoặc mọi nhánh/loại đơn. Giữ dữ liệu thử để xem lại; không sửa code/build/deploy. Báo cáo: [kiểm thử hai vai trò](test-reports/2026-12-05-browser-approval-end-to-end.md).

- **LV-03 / CORE-29 — sửa khu Đơn từ cá nhân:** đã đối chiếu SRG nhân viên, tách route cá nhân khỏi điểm vào phân hệ, giữ sidebar và một tab Tất cả lấy box mine. Giữ bộ lọc/ngữ cảnh qua chi tiết, workflow, tạo, sửa, lưu, hủy và liên quan; làm mới danh sách cá nhân sau lưu. Safari local đã thử trọn vòng bằng bản nháp DC-2026-000049, mở/hủy form nghỉ, đối chiếu link 10+đề xuất và module riêng. 5 URL test đạt; không thay quyền/backend hoặc dữ liệu SRG. Code 2ee3ea8 đã push và deploy tại chỗ lúc 12:50:05; build web, audit strict và health đạt. Sau người dùng đăng nhập lại, Safari production browserqfl đã đạt: home→Đơn từ cá nhân một tab Tất cả, lọc→chi tiết/workflow→mở sửa/hủy→Đóng giữ bộ lọc; mở/hủy form nghỉ trống; HRM phân hệ vẫn riêng. Không tạo/lưu/gửi đơn production lượt nghiệm thu này. Dọn 891MB build dự phòng, health up/web200, ổ còn 9,3GB/86%, không thêm source. Xem báo cáo 05/12.

- **LV-03 / CORE-29 — đối chiếu chỉ đọc bằng nhân viên SRG:** xem thực tế Trang cá nhân → Đơn từ → lọc loại → chi tiết → Quy trình duyệt → về danh sách; giữ sidebar cá nhân xuyên suốt. Launcher HRM mở sidebar phân hệ khác nhưng không có thêm các hộp admin trong phiên này. Xác nhận lỗi Helios gộp điểm vào/mất ngữ cảnh, bản sửa mine trước đó chưa đủ. Không nhập/tạo/sửa/gửi dữ liệu SRG, không sửa code/deploy lượt này. Form tạo chưa quan sát được vì dấu + không mở menu. Chi tiết trong báo cáo 05/12.

- **LV-03 / LV-17…LV-35 — đã triển khai và kiểm tra web:** commit `0d5c061`, nhánh `fix/LV-03-employee-request-ui`, deploy tại chỗ trên VPS 157 lúc 11:46, không clone source mới. Sửa điểm vào nhân viên về hộp `mine`, giữ hộp được giao duyệt riêng, không cấp quyền admin. Đối chiếu trực tiếp đủ 10 form Trial trong Chrome; Safari local kiểm tra từng mẫu + đề xuất, controls lịch/giờ, thêm dòng, mô tả, đính kèm/liên kết/footer và responsive ~1810/830/570px. Bố cục riêng từng loại, thanh CẬP NHẬT/HỦY BỎ/LƯU NHÁP, thêm API thật cho mẫu ca/chế độ và chi tiết. Safari production bằng `browserqfl` đã mở đủ 10 mẫu + đề xuất, xác nhận mine active và menu đúng quyền; lưu nháp GT-2026-000001, mở chi tiết/Sửa giữ 08:00/17:00, lý do/mô tả và đúng QA-FIRST-0512, quay lại hộp cá nhân thấy đơn. Không gửi duyệt/không sửa Trial/không đổi mật khẩu. Đơn làm theo chế độ chưa gửi được do thiếu cấu hình lý do. 319 unit + 9 scope e2e, API/web typecheck/build, audit strict đạt; lint 0 lỗi/8 cảnh báo có sẵn; GitNexus detect staged/compare main đã kiểm tra trước commit. Dọn 757MB build tạm sau kiểm chứng, giữ DB/source dự phòng và storage; health up, còn 9,3GB. Phạm vi quan sát, ca thử và các giới hạn nghiệp vụ ghi trong [báo cáo](test-reports/2026-12-05-employee-request-ui.md).

## 2026-12-04

### AU-04 — Kiểm tra tên đăng nhập sau triển khai

- Commit `d99683e` đã push và triển khai lúc 18:28 trên server test; build web đạt, health DB/Redis/worker up. Chỉ cập nhật source hiện tại, dọn build tạm, ổ còn 9.7GB. Safari mở chi tiết, sửa và hộp đổi nhóm QA-CC-23 xác nhận username `23qnscc`, không lưu thay đổi quyền. Typecheck, build web, audit strict và GitNexus detect_changes staged đã đạt.
- DB/Keycloak: account active/enabled, không khóa tạm, yêu cầu đổi mật khẩu lần đầu; email mời tắt. Người dùng xác nhận thử trên office.sunrockgroup.vn, chưa có nội dung lỗi cụ thể. Chưa nghiệm thu đăng nhập account này và không đặt lại mật khẩu. Lỗi hiển thị username đã sửa; chưa kết luận nguyên nhân đăng nhập.

### AU-04 / AU-05 — Tên đăng nhập thực trên chi tiết tài khoản

- Điều tra QA-CC-23: DB/Keycloak server active/enabled, username `23qnscc`, bắt đổi mật khẩu lần đầu; không yêu cầu email mời. Chưa kết luận vì chưa có lỗi cụ thể từ người dùng, chưa thử mật khẩu hay đặt lại.
- Đối chiếu trực tiếp Chrome 1Office Trial → Cài đặt hệ thống → Người dùng → chi tiết user 8122. Trường Tài khoản hiện username thật tách với email. Sửa giá trị hiển thị ở chi tiết, sửa tài khoản và đổi nhóm; giữ fallback email cho tài khoản cũ chưa có username.
- GitNexus: detail LOW (2 caller, 2 process), edit LOW (1 caller, 1 process), change-group HIGH (1 caller, 2 process), đã cảnh báo trước sửa. Typecheck web và audit strict đạt. Chờ build và kiểm tra Safari.

### AU-04 / AU-05 / AU-06 / HR-03 — Cấp tài khoản theo 1Office Trial

- Đã xem trực tiếp Trial trên Safari: Nhân sự → chuột phải hồ sơ → Tạo tài khoản; hộp **Kích hoạt tài khoản** có tên đăng nhập, nhóm và thông tin phân hệ, mật khẩu, ba lựa chọn tự động, ngày kích hoạt, HỦY BỎ / CẬP NHẬT. Đã hủy, không cấp quyền, đổi mật khẩu hoặc gửi thư trên Trial. Phiên mẫu là Tổng Giám đốc; nhóm HCNS quan sát được có Quản trị hệ thống, chưa xác minh HCNS thường.
- Helios dùng chung hộp kích hoạt rộng 700px từ menu dòng hồ sơ (chuột phải hoặc ba chấm) và **Người dùng → Chưa kích hoạt → chọn một hồ sơ → Kích hoạt**. Tab này lấy hồ sơ chưa liên kết tài khoản; Chờ kích hoạt lấy tài khoản pending. Giữ kiểm tra `system.accounts.manage`, không tự cấp quyền quản trị cho HCNS.
- API giữ POST/PATCH tài khoản, bổ sung GET `/account-access/unprovisioned-employees`. Tên đăng nhập chuẩn hóa tiếng Việt và thêm số khi trùng; mật khẩu ngẫu nhiên sinh ở server. Chặn cấp trùng, hồ sơ nghỉ việc và ghi đè liên kết khi hai yêu cầu đồng thời; không tái sử dụng/đổi mật khẩu của danh tính Keycloak có sẵn. Có audit và vô hiệu hóa danh tính mới nếu transaction DB thất bại.
- Migration `20261204110000_account_activation_schedule` thêm username và lịch kích hoạt. Ngày tính theo Asia/Ho_Chi_Minh; tài khoản tương lai bị tắt trên Keycloak đến hạn. Worker kiểm tra mỗi phút và dùng chung luồng kích hoạt/audit/thư mời. Một lỗi không chặn các hồ sơ còn lại.
- Safari dev (`127.0.0.1:3205`): đã mở từ cả hai điểm vào, xem nhóm, lịch, bỏ nhóm, hủy và Escape, kiểm tra 1809/824/574px, sửa khoảng trắng khi chọn dòng. Hồ sơ có tài khoản không còn Tạo tài khoản. Không nhập mật khẩu mới hoặc cấp quyền qua browser trong lượt đối chiếu UI.
- Kiểm thử: 33 unit tài khoản, 30 e2e guard/worker; typecheck API/web, build API và web webpack, audit features strict đạt. API + Keycloak + DB dev thật đã thử tạo hồ sơ/cấp → buộc đổi mật khẩu tạm → đổi lần đầu → đăng nhập → đúng liên kết → biến mất khỏi Chưa kích hoạt → 403 với nhân viên thường → đóng và từ chối đăng nhập. Đã thử tài khoản tương lai bị tắt, đưa lịch đến hạn trong fixture dev, worker kích hoạt và xóa lịch, 3 audit, rồi đóng. Dữ liệu QA dev giữ đóng, không gửi email thật.
- Khác biệt có chủ đích: dùng loại tài khoản và quyền từ DB Helios, không sao chép giá thuê bao Trial; hồ sơ chưa có email cần nhập email công việc. Đang hỗ trợ cấp từng hồ sơ; chưa nghiệm thu cấp hàng loạt và SMTP thật. Form hiện thông báo nếu tài khoản đã tạo nhưng email chưa gửi được.
- **Đã triển khai server test lúc 17:52 ngày 04/12/2026:** commit `4bf5823`, nhánh `feat/AU-05-trial-account-activation`, worktree `/Users/dinhdung/dev/helios-office-au05`, nền `30c7369`. Source `/opt/helios-office-test/source` trỏ đến `releases/au05-4bf5823`; bản cũ giữ ở `source-before-au05-4bf5823`, DB giữ ở `before-au05-4bf5823.dump` (494K, quyền 600). Đã áp migration, build riêng trước khi chuyển API/worker/web. Health công khai xác nhận DB/Redis/worker up; ba container chạy. Build cần cả dependency ở root và từng workspace, dùng compose `--env-file infra.env`.
- **Safari server sau deploy:** tab Chưa kích hoạt có 2 hồ sơ chưa cấp, Chờ kích hoạt có 1 tài khoản pending; đã chọn `QA-CC-23`, mở form, bỏ/chọn lại nhóm, xác nhận thiếu nhóm thì nút CẬP NHẬT tắt, hủy. Đã mở lại cùng form từ menu chuột phải trên danh sách nhân sự. Mã chấm công vẫn `23`. Không tạo tài khoản hoặc gửi email trên server trong lượt kiểm tra; đang hỏi email và xác nhận quyền Nhân viên cho hồ sơ thử này. Chưa trộn code vào nhánh PY-06 đang có nhiều thay đổi dở ở worktree chính.

## 2026-12-03

### AP-28 — Người duyệt tối cao

- Đã mở mục Thông tin chung của quy trình Đơn từ trên Safari trong 1Office Trial và đọc chú thích của trường Người duyệt tối cao. Người được chọn có quyền duyệt hoặc không duyệt cả bản ghi lúc đang chờ và bỏ qua các bước còn lại.
- Helios cho chọn người, phòng ban, vị trí hoặc chức vụ. Quyền gắn với phiên bản được áp dụng khi gửi đơn, hiện ở hộp chờ duyệt và không suy ra từ vai trò Admin. Quyền dùng cho nhóm Đơn từ và các loại đơn lẻ có hỗ trợ. Người tạo không thể dùng quyền tối cao cho chính đơn của mình.
- Đã áp migration `20261203182000_request_supreme_approvers` ở DB dev. Trên Safari đã thêm một chức vụ vào danh sách, lưu nháp và xác nhận lựa chọn qua API. Luồng API local đã thử hộp chờ duyệt, duyệt và từ chối toàn đơn, lưu người thực hiện, bỏ qua bước đang mở, chặn người không có quyền và chặn gửi lại quyết định cũ. Kiểm thử engine cũng xác nhận kiểm tra kỳ công đã chốt. Đã dọn dữ liệu thử. Toàn bộ 806 bài kiểm thử qua. Chưa triển khai mã này lên server test.
- Đối chiếu lại form trên 1Office Trial và Safari dev. Ô Người duyệt tối cao dùng chiều rộng, chiều cao và viền của trường chuẩn. Danh sách nổi không đẩy các trường dưới. Đã kiểm tra khoảng trống giữa thanh trên và form Đơn từ, khoảng trống trước thanh thao tác, và nút lưu hiển thị khi cuộn sơ đồ.
- Đồng nhất lề trên, trái và phải của khung tạo và sửa quy trình Đơn từ. Màn hình lớn dùng 32 px, màn hình hẹp dùng 16 px. Đã đối chiếu trên Safari dev.
- Thu ba lề đều về 16 px trên màn hình lớn và 12 px trên màn hình hẹp theo phản hồi của người dùng.

### AP-27 — Gộp nhiều loại đơn trong một quy trình duyệt

- Đối chiếu bằng Safari với vai trò quản trị trên 1Office Trial. Tạo mới từ cài đặt Đơn từ chọn sẵn đối tượng Đơn từ. Ô Đối tượng con cho phép chọn nhiều loại đơn, hiển thị các loại đã chọn và giữ danh sách mở khi chọn. Thông tin và sơ đồ ở Thông tin chung, tùy chọn quyền và xử lý quá hạn ở Nâng cao. Đã mở cấu hình một bước duyệt trên Trial và thoát mà không lưu.
- Helios có điểm vào Đơn từ → Cài đặt → Quy trình duyệt. Tạo mới chọn sẵn Đơn từ và Quy trình duyệt. Sơ đồ nằm cùng Thông tin chung. Các tùy chọn riêng nằm ở tab Nâng cao. Helios dùng các loại đơn hiện có và chọn người duyệt theo từng bước. Trường Người duyệt tối cao của Trial chưa có nghiệp vụ tương ứng.
- Migration lưu danh sách loại đơn trên một định nghĩa. Quy trình riêng theo loại hoặc loại nghỉ được ưu tiên. Nếu không có quy trình riêng, nhóm liệt kê loại đơn được ưu tiên trước nhóm Tất cả loại đơn. Những đơn đang chạy giữ phiên bản đã gắn. Quyết định nhân sự, hồ sơ và Bảng lương xử lý theo phạm vi riêng.
- Safari dev đã đi từ Cài đặt loại nghỉ đến danh sách, tạo một bản nháp cho Đơn xin nghỉ và Đơn làm thêm, mở lại, chuyển sang Nâng cao và lưu tùy chọn hiển thị. API xác nhận giữ cả hai loại đơn khi lưu, cập nhật và nhân bản, chặn phạm vi sai và yêu cầu đăng nhập. Kiểm thử engine xác nhận hai loại đã chọn dùng cùng phiên bản và các loại ngoài phạm vi không được gắn. Đã áp migration trên DB dev và dọn bản nháp thử.
- Bố cục Thông tin chung và Nâng cao dùng chung cho Đơn từ, Nhân sự và Bảng lương. Chỉ đối tượng Đơn từ có ô chọn nhiều loại đơn. Dùng kiểu tab, nút, bảng và công cụ sơ đồ của Helios.

### AP-01 / AP-04 / AP-07 / AP-08 — Thao tác trên danh sách quy trình duyệt

- Đối chiếu 1Office Trial ở Cài đặt → Quy trình duyệt của Nhân sự và Đơn từ. Trial hiển thị các cột dữ liệu đến Người cập nhật và mở thao tác bằng chuột phải trên dòng. Helios chuyển Cập nhật, Kích hoạt hoặc Tạm dừng và Nhân bản vào menu theo dòng, cũng có nút ba chấm cạnh tên quy trình để mở bằng bàn phím hoặc cảm ứng.
- Đã kiểm tra trên Safari dev với một quy trình nháp Đơn xin nghỉ mới tạo qua API. Cuộn đến các cột cuối, mở menu bằng nút ba chấm và chuột phải, đóng bằng Escape và thử Nhân bản. Bản sao xuất hiện trong danh sách. Đã dọn hai bản nháp thử.
- Trial tách danh sách theo phân hệ, có sắp xếp bằng tiêu đề cột và thêm Cài đặt, Xóa, Chi tiết trong menu dòng. Trial đặt đối tượng và sơ đồ trong Thông tin chung, còn Helios dùng tab Cài đặt quy trình riêng. Chưa đối chiếu trọn luồng lưu theo từng vai trò trên Trial.

### LV-03 / LV-04 / AP-14 / AP-18 — Danh sách và chi tiết Đơn từ

- Đối chiếu trước trên Safari với 1Office Trial. Đã chuyển hộp duyệt, chọn dòng, mở Trường hiển thị, lọc nhanh sang danh sách Đơn xin nghỉ và bấm đúp mở chi tiết. Đã xem sơ đồ duyệt trong khung bên phải. Import của Trial có menu theo loại và lịch sử. Trial báo lỗi khi thử Export.
- Helios hiển thị các hộp và số đếm theo quyền, bộ chọn năm, phân trang 50 dòng, bộ lọc nâng cao và bảng theo cấu hình cột. Bộ lọc nhanh mở danh sách theo loại. Nút Bước duyệt mở sơ đồ ngay. Khung chi tiết hỗ trợ Mặc định, Trượt qua và Chia đôi. Đóng chi tiết toàn trang quay về đúng bộ lọc ban đầu.
- Checkbox hiện thao tác theo những đơn đã chọn. Duyệt hàng loạt gọi engine hiện có và xác nhận trước khi gửi. Export tạo CSV theo cột hiển thị, toàn bộ bộ lọc hoặc các dòng đã chọn. Nhãn và Import hàng loạt còn chờ nghiệp vụ.
- Safari đã thử chuyển hộp, đổi năm, lọc loại, tìm mã nhân viên, bật tắt cột, chọn và bỏ chọn dòng, bấm đúp, mở bước duyệt, chuyển tab và quay lại từ chi tiết toàn trang. Đã sửa và xác nhận header Trượt qua nằm trên thanh đầu trang. Safari hiện yêu cầu cấp quyền tải file khi bấm Export. API dev xác nhận bộ lọc, số đếm và quyền trên ba tài khoản thử.
- Danh sách Đơn từ cuộn dọc và ngang trong vùng bảng. Đã thử trên Safari: toolbar và tiêu đề cột giữ nguyên vị trí khi cuộn dọc, cuộn ngang xem được các cột cuối.
- Thanh cuộn ngang và dọc của bảng dùng màu xám và bo tròn theo style Helios. Đã thử kéo ngang tới cột Chi tiết ngày và cuộn dọc trên Safari 26.1.
- Đối chiếu hai tab trên 1Office Trial. Helios bật sẵn cột Chi tiết ngày ở tab Tất cả và thêm cột Ý kiến người duyệt ở tab Không duyệt. Ý kiến lấy từ lượt duyệt hiện tại theo phạm vi quyền xem đơn. Đã thấy dữ liệu của cả hai cột trên Safari với đơn thử ở DB dev và đã dọn dữ liệu thử.

### PY-16 / PY-22 / PY-25 — Thông báo phiếu, lương khoán và tổng hợp liên công ty

- Đối chiếu Safari với Trial ở form Sản phẩm khoán và kỳ **Đã tổng hợp**. Helios có đối tượng áp dụng theo nhân sự, đơn vị hoặc vị trí. Kỳ dùng nguồn **Tiền sản lượng** có tab **Sản lượng**. Số lượng nhân đơn giá được đưa vào công thức theo ngày và giai đoạn. Khi sửa số lượng, hệ thống giữ đơn giá cũ và tính lại kết quả nháp trong cùng giao dịch.
- Mục **Lương → Báo cáo** tổng hợp kỳ nguồn đã duyệt hoặc công bố cùng tháng cho ít nhất hai công ty. Người lập chọn công ty của từng kỳ. Báo cáo hiển thị tổng tiền theo loại tiền tệ và giữ từng dòng theo nhân sự, công ty và kỳ nguồn. Báo cáo chỉ đọc dữ liệu kỳ nguồn, nên tạo báo cáo không tạo thêm phiếu lương.
- Khi công bố, kỳ đủ điều kiện hiển thị phiếu được xếp lịch thông báo. Với kỳ cũ đã công bố, quản lý có thể chọn **Gửi phiếu lương**. Worker tạo thông báo và gửi liên kết về phiếu cá nhân qua SMTP khi được cấu hình. Thông báo không chứa số tiền. Một kỳ chỉ xếp lịch một lần.
- Đã áp migration `20261203130000_payroll_piecework_consolidation_notices` ở DB dev. Safari đã nhập và lưu sản lượng bằng lịch nổi, mở đối tượng đã lưu trên sản phẩm và tạo báo cáo hai công ty. API dev xác nhận kiểm tra phạm vi, công thức hai giai đoạn, giữ đơn giá, chống gửi trùng và gửi qua SMTP cục bộ. Dữ liệu giả lập đã dọn. Typecheck và audit tính năng qua. Lint có 82 cảnh báo hiện có, 0 lỗi. Toàn bộ 789 bài kiểm thử qua.
- Còn nghiệm thu với dữ liệu chi trả thật, SMTP triển khai và hệ thống ngoài gọi API. Luồng nhập sản lượng và thông báo dùng giao diện Helios. Trial xác nhận trường đối tượng và kết quả tổng hợp, chưa xác nhận được các luồng còn lại trên mẫu.

### PY-10 / PY-17 / PY-22 / PY-23 / PY-24 — Duyệt, tích hợp và các cài đặt còn lại

- Đối chiếu Safari với Trial ở màn API, quy trình duyệt và Sản phẩm khoán. Helios dùng engine phê duyệt hiện có cho đối tượng Bảng lương. Khi bật cấu hình, Chốt chuyển kỳ sang quy trình đang hoạt động, ghim phiên bản, kiểm tra quyền toàn kỳ và bước xác thực lương của người duyệt. Kết quả đã duyệt có thể công bố để từng nhân viên tự xem phiếu.
- API tích hợp có cấp, đổi và thu hồi mã. Mã chỉ lưu dạng băm. Kết nối dùng header `X-Payroll-Api-Key`. Có đọc danh sách kỳ theo tháng/năm, đọc cột đã chọn của kỳ đã duyệt/công bố và nhập giá trị vào kỳ nháp theo từ khóa, kỳ và mã nhân sự.
- Trao đổi phiếu lương nối hai phía nhân viên và HCNS, mã hóa tin nhắn, áp thời hạn từ mốc Chốt và ghi audit. Danh mục Sản phẩm khoán có mã tự sinh, đơn giá ngày thường/nghỉ tuần/nghỉ lễ, ảnh lưu qua MinIO và Import/Export Excel. Phân công kiêm nhiệm theo phòng ban và thời gian hiệu lực được tính khi tạo kỳ. Có thể lấy danh sách từ bảng công đã chốt đúng tháng.
- Đã áp bốn migration từ `20261203120000_payroll_cycle_approval` đến `20261203123000_payroll_secondary_assignments` ở DB dev. Safari đã mở Cài đặt, API, trình thiết kế chọn sẵn Bảng lương, form sản phẩm có ảnh, Import, lịch nổi kiêm nhiệm và bộ chọn nguồn bảng công. API dev đã chạy Chốt → Duyệt → Công bố → Trao đổi, thử đọc/nhập và thu hồi mã, nhập/xuất Excel, tải ảnh MinIO theo quyền, và duyệt dữ liệu nguồn bảng công đã chốt. Đã dọn dữ liệu giả lập. Typecheck, lint, audit tính năng và 785 bài kiểm thử đã qua.
- Còn đối tượng áp dụng sản phẩm, nguồn sản lượng cho công thức, tổng hợp lương liên công ty, thông báo phiếu, và nghiệm thu với hệ thống tích hợp thật.

### PY-01 / PY-06 / PY-10 / PY-15 — Nghiệp vụ cài đặt bảng lương

- Đối chiếu các mục Cài đặt trên Safari với 1Office Trial. Helios tạo mã mẫu theo cấu trúc, bộ đếm và tùy chọn nhập tay. Danh mục Loại sản phẩm lưu được nhiều loại đơn giá trong một lần. Quy tắc Cảnh báo khi chốt chọn nhiều mẫu, kiểm tra nhóm điều kiện trên từng dòng và chặn chốt hoặc yêu cầu người chốt ghi lý do.
- Trang `/user/payroll` hiển thị phiếu của nhân sự đăng nhập. Lựa chọn Tất cả hoặc 1–12 tháng, xem tách dòng và xem kỳ chưa chốt áp dụng ở API. Mặc định phiếu chỉ hiển thị sau công bố. API giữ kiểm tra quyền và 2FA. Thao tác quản trị và lý do chốt có audit.
- Đã thử Safari mở trợ giúp mã, chọn mẫu và cột trong modal, lưu cảnh báo, lưu hai loại đơn giá cùng lúc, mở bộ chọn số tháng và kiểm tra trạng thái trống của phiếu lương. API dev xác nhận hai lượt tạo mẫu đồng thời không trùng mã, chặn ghi thiếu quyền, lọc phiếu theo nhân sự và cấu hình, chống trùng loại đơn giá, chặn chốt và yêu cầu lý do. Bản ghi thử đã được dọn.
- Còn quy trình duyệt và công bố kỳ lương, API tích hợp, danh sách và mã sản phẩm khoán, trao đổi với HR trên phiếu và nguồn nhân sự kiêm nhiệm.

### PY-01 — Cài đặt danh sách bảng lương

- Đối chiếu Safari với Trial. Cài đặt trên toolbar mở trang riêng có Cài đặt chung và Quay lại phân hệ. Chọn cột hiển thị vẫn nằm trong menu bên trái. Helios giữ bộ lọc, kiểu xem và cột đã chọn khi quay lại.
- Quản trị hệ thống lưu được thời hạn bỏ chốt và xem lịch sử hoạt động. API kiểm tra quyền, 2FA và ghi audit. Mặc định không giới hạn. Mốc thời hạn dùng lần chốt gần nhất trong audit của kỳ. Kỳ cũ thiếu mốc chốt vẫn được bỏ chốt nếu giới hạn lớn hơn 0. Các phần chưa có nghiệp vụ hiện ở trạng thái tắt.
- Đã thử trên Safari mở hai lối vào, cập nhật rồi đọc lịch sử, khôi phục giá trị ban đầu và quay lại đúng danh sách. API dev xác nhận chặn truy cập thiếu quyền, từ chối dữ liệu sai, cho bỏ chốt khi còn hạn và chặn khi hết hạn trên kỳ QA.

### CORE-29 — Thanh bên theo phân hệ

- Đối chiếu Safari với 1Office Trial. Nhân sự, Đơn từ, Chấm công và Bảng lương có các mục thanh bên riêng. Mục cha vẫn được chọn khi mở chi tiết hoặc các tab trong cùng màn. Hộp Tùy chỉnh chỉ chứa các mục của phân hệ đang mở và có kéo đổi thứ tự, công tắc hiển thị, Mặc định, Cập nhật.
- Helios dùng thanh bên theo phân hệ cho Nhân sự, Đơn từ, Chấm công quản lý và Lương. Các màn cá nhân tiếp tục dùng thanh bên cá nhân. Phân ca và Máy chấm có lối vào trên thanh bên. Ngày nghỉ mở bảng tổng hợp phép theo phạm vi quyền hiện có. Cảnh báo trong Đơn từ đọc dữ liệu engine với quyền quản trị phê duyệt. Dashboard và Báo cáo Nhân sự mở hai chế độ của trang Nhân sự hiện có. Tùy chỉnh lưu theo từng phân hệ và tài khoản qua API user-preferences, đọc được cấu hình Nhân sự lưu theo định dạng cũ.
- Đã thử Safari chuyển giữa các phân hệ, mở Hợp đồng, Dashboard Nhân sự, Phân ca, Máy chấm, đổi năm ở Ngày nghỉ, mở Cảnh báo và vào chi tiết kỳ lương. Đã thử kéo thả, phím mũi tên, ẩn mục, lưu, tải lại, kiểm tra menu Đơn từ độc lập với menu Lương, khôi phục mặc định và thoát khi chưa lưu. Tài khoản quản lý thử mở được bảng công cá nhân và đơn từ. Kiểm tra HTTP xác nhận không hiện link Cảnh báo và không đọc được các trang quản lý chưa được cấp quyền.
- Các mục còn tắt gồm Dashboard của Đơn từ, Chấm công và Lương, Báo cáo Chấm công, Cảnh báo Nhân sự, Thuế TNCN, Sản phẩm và Báo cáo Lương.
- Đổi icon Dashboard trên thanh bên thành biểu đồ đường trong ô bo góc. Đã đối chiếu với 1Office Trial và kiểm tra trên Safari ở phân hệ Lương.

### CORE-29 — Bảng chức năng

- Đối chiếu trên Safari. 1Office Trial dùng nút bốn ô để mở các phân hệ theo nhóm WORKPLACE và HRM. Ô tìm lọc theo tên phân hệ. Sau khi vào, thanh trái hiện các trang của phân hệ đó, còn tab và nút Cài đặt nằm trong màn đang mở. Tùy chỉnh của Nhân sự cho đổi thứ tự hoặc bật tắt mục trên thanh bên.
- Helios đã nối Đơn từ, Chấm công và Bảng lương từ menu chung, dùng quyền hiện tại để chọn đích. Nối ô tìm có và không dấu, hiện rõ các mục chưa triển khai và giữ lối vào Danh bạ nhân viên. Admin mở tất cả đơn và bảng chấm công tháng. Người có quyền xem lương quản lý mở danh sách kỳ.
- Trên Safari đã thử từ Trang chủ tìm và mở Chấm công, từ đó sang Đơn từ, Lương, mẫu bảng lương và Dashboard Nhân sự. Đã thử kết quả rỗng. Với tài khoản quản lý thử không có quyền lương, phản hồi HTTP của Trang chủ và Mạng nội bộ trả liên kết bảng công cá nhân và đơn từ, ẩn mục bảng lương quản lý. Trong Helios, Chấm công và Đơn từ hiện các trang cấp hai ở hàng tab. Tùy chỉnh thanh bên Lương và các phân hệ chưa triển khai vẫn còn mở.

## 2026-12-02

### Phase 5 — Sửa cấu hình bảng lương

- Đối chiếu trên Safari. Trial mở trang riêng từ nút Sửa, gồm phần thông tin kỳ và danh sách cột. Helios đưa cả hai điểm vào từ danh sách và chi tiết sang trang Sửa cấu hình bảng lương, có Cập nhật và Hủy bỏ ở cuối trang.
- Lưu tên, từ khóa, ngày chi lương, người quản lý, người theo dõi, mô tả, hiển thị phiếu lương, tiêu đề cột và cột hiển thị trên phiếu. Đổi tiêu đề áp dụng cho bảng và Excel. Kiểm tra quyền toàn kỳ, 2FA, kỳ nháp và phiên bản khi lưu. Audit ghi các trường cấu hình, công thức và số lương vẫn dùng phiên bản đã ghim. Migration `20261202175000_payroll_cycle_configuration` đã áp ở dev.
- Safari đã thử lưu kỳ giả lập, quay đúng tab, xác nhận tên mới và ẩn tab Phiếu lương, tìm người theo dõi, mở từ danh sách và hủy về danh sách. API đã thử dữ liệu cũ, ngày không hợp lệ, cột lạ, khóa kỳ và tiêu đề Excel. Còn lấy nhân sự từ bảng công, cấp quyền xem theo người, liên kết bảng tổng hợp và sửa công thức tại kỳ.

### Phase 5 — Nghiệp vụ của menu chi tiết kỳ lương

- Đối chiếu Safari với Trial. Tính lại và Xóa mở xác nhận. Lịch sử cập nhật nhân sự và Lịch sử hoạt động mở popup riêng. Đã thấy màn chỉnh bố cục và popup nhóm tác vụ. Trial báo thiếu quyền ở Cấu hình cột và Nhân bản.
- Helios tính lại các dòng có đầu vào đã lưu bằng phiên bản công thức đã ghim, giữ giá trị ghi đè và dữ liệu các dòng nhập tay. Hai lịch sử đọc audit của kỳ. Xóa mềm kỳ nháp giữ dữ liệu và audit, giải phóng tháng cho kỳ mới. Tất cả các API cấp kỳ này kiểm tra quyền toàn bộ kỳ và 2FA.
- Sắp xếp bố cục đổi thứ tự tab. Tùy chỉnh cho đổi thứ tự, nhóm và ẩn tác vụ trong menu. Lưu theo tài khoản và có Mặc định. Đã thử đổi thứ tự tab, tải lại, ẩn tác vụ và khôi phục trên Safari. Đã thử Tính lại, đọc lịch sử và mở/hủy xác nhận Xóa.
- Hai form Import giá trị và ghi chú đã nối API. Tệp Excel khớp theo mã nhân sự và cột, hỗ trợ dòng tách. Giá trị được tính lại theo công thức; ghi chú mã hóa, có tùy chọn quyền xem của nhân sự. Đã thử hai form và dropdown trên Safari. API dev kiểm tra cập nhật, không sửa ô hệ thống, không ghi đè ô đã có khi chọn ô trống, hoàn tác cả tệp sai, giữ ghi chú khi tính lại, và ẩn kỳ đã xóa khỏi các đường đọc. Hai migration xóa mềm và ghi chú đã áp lên DB dev.
- Còn Biểu mẫu, Chọn từ drive khác, Cấu hình cột, Nhân bản và Import nguồn dữ liệu dùng trong các hàm tính lương. Tính lại cấp kỳ hiện dùng đầu vào đã lưu. Còn đối chiếu cập nhật nguồn bảng công tự động và bố cục kéo thả toàn trang của Trial.

### Phase 5 — Màu nút của modal Chốt và Sửa bảng lương

- Đã tái hiện trên Safari lỗi CSS thanh công cụ làm mất nền của nút Chốt, Cập nhật và viền nút Hủy bỏ. Thu hẹp CSS vào các nút và liên kết của thanh công cụ. Xác nhận cả hai modal dùng lại nền đỏ, chữ trắng cho nút chính và nền trắng, viền nhẹ cho Hủy bỏ theo giao diện Helios.

### Phase 5 — Thanh tác vụ trong chi tiết bảng lương

- Đối chiếu trên Safari và thêm đủ 11 mục theo thứ tự, nhóm và biểu tượng của menu Trial. Nối Chốt/Bỏ chốt, Sửa tên và Thêm tài liệu → Tải lên trực tiếp với nghiệp vụ đã có. Các mục thiếu nghiệp vụ hiển thị tắt. Nút Import trong kỳ mở đúng ba lựa chọn ở trạng thái tắt.
- Đã thử menu, chuyển giữa Import và Thao tác khác, mở và hủy form Sửa, mở và hủy trình chọn tệp, chốt và bỏ chốt trên kỳ lương QA. Chưa gửi tệp từ điểm vào mới trong ca kiểm thử này.

### Phase 5 — Mở hồ sơ từ tên trong bảng lương

- Đã đối chiếu trên Safari. Bấm tên nhân sự trong bảng lương mở Hồ sơ nhân sự ở tab Thông tin chung, ngay trong cùng tab trình duyệt. Helios dùng đường dẫn hồ sơ sẵn có, bỏ nút ba chấm cạnh tên và mở Tính toán lại, Sửa số liệu bằng chuột phải.
- Đã thử trên kỳ QA của Helios. Bấm tên mở đúng hồ sơ, quay lại bằng nút của Safari giữ đúng kỳ, chuột phải mở menu tại bảng và Escape đóng menu.

### Phase 5 — Phiếu lương và thao tác chọn nhân sự

- Đã mở tab Phiếu lương bên phải trên Trial và đối chiếu bảng hai cột Chỉ tiêu/Giá trị. Helios dùng cấu hình Hiện/Ẩn của mẫu đã ghim. Safari xác nhận một chỉ tiêu vẫn hiện ở Chi tiết lương và được ẩn ở Phiếu lương.
- Đã đối chiếu trang chọn nhân sự. Helios có chọn từng dòng/chọn tất cả, thanh tác vụ và số bản ghi đã chọn. Có xóa dòng ở kỳ nháp. Đã thử chọn, bỏ chọn, mở xác nhận và hủy qua Safari. API dùng kỳ giả lập để thử xóa dòng đã tính và dòng chờ, chặn kỳ đã chốt và yêu cầu không hợp lệ, ghi audit. Định dạng xuất phiếu hàng loạt của Trial chưa xác minh.
- Hiển thị % tính toán sẵn có trên tiêu đề chi tiết kỳ.

### Phase 5 — Đối chiếu ô lương và khung chi tiết nhân sự

- Trên Safari, ô Hệ số xếp loại của dòng đã quan sát trên Trial nhận con trỏ trực tiếp. Biểu tượng đầu dòng mở khung Chi tiết lương bên phải, gồm TT, Cột, Từ khóa, Tiêu đề và Giá trị. Tài liệu xác nhận Trial hỗ trợ tách dòng nghiệp vụ. Chưa xác nhận cách sửa trên một dòng tách của Trial.
- Bỏ hộp thoại chọn Dòng 1/Dòng 2 trên từng ô tổng hợp của Helios. Thay bảng chi tiết cũ bằng khung bên phải. Giữ sửa trực tiếp trên dòng đơn; dòng tổng hợp nhiều đoạn chỉ hiển thị. Đã thử trên Safari với kỳ QA, khung hiển thị Hệ số xếp loại 0,75 và Thực lĩnh 8.063.000 ₫.

### Phase 5 — Tách Tính toán lại và Sửa số liệu trên từng dòng lương

- Đối chiếu menu chuột phải trên tên nhân sự ở Trial. Helios chuyển thao tác từ nút Tính lại mở form sang menu dòng. Tính toán lại dùng đầu vào đã lưu, giữ giá trị đã nhập tay và chạy qua bộ tính của phiên bản mẫu đã ghim. Sửa số liệu mở form để nhập và tính thử.
- Đã thử trên Safari với dòng QA 4.236.000 ₫. Đã xác nhận API giữ ghi đè công thức, ghi audit và từ chối kỳ chốt, yêu cầu cũ, người ngoài kỳ và khách. Chưa nối nguồn mới từ bảng công và hồ sơ lương cho thao tác này, còn tính lại cấp kỳ.

### Phase 5 — Rà soát phân hệ Lương, sửa Tổng hợp và Dashboard kỳ

- Đã mở danh sách, menu khi chọn kỳ, năm tab chi tiết, form sửa kỳ, Import trong kỳ, loại bảng lương, cài đặt, Dashboard phân hệ, Thuế TNCN, Sản phẩm và Báo cáo trong Trial. Ghi các điểm chênh lệch và phạm vi chưa nghiệm thu trong [báo cáo đối chiếu](test-reports/phase-5-payroll-parity.md).
- Tổng hợp lương dùng các cột số của mẫu, tổng theo đơn vị tiền tệ và phòng ban cha có dữ liệu. Đổi nhóm, làm tròn 0–6 trên giao diện và giữ số gốc trong API. Kiểm tra Safari với một kỳ giả lập và kiểm thử phép cộng qua nhiều phòng ban, tiền tệ.
- Dashboard kỳ có bốn chỉ số và biểu đồ sử dụng thực lĩnh, nhân sự và dữ liệu lịch sử xác định được. Đã mở Safari, xác nhận số thực lĩnh, trung bình và quy đổi năm. Cơ cấu lương và bộ lọc từ cấu hình Trial còn thiếu.

### Phase 5 — Sửa ô ngay trong bảng lương

- Đối chiếu trên Safari ở tab Bảng lương của 1Office Trial. Ô kết quả công thức nhận nhập liệu. Ô số công chuẩn, số ngày đi làm và lương cơ bản hiển thị giá trị hệ thống.
- Helios cho sửa ô nhập và ô công thức trong kỳ nháp đã tính theo mẫu. Enter hoặc rời ô để lưu, Escape để hủy. Xóa giá trị nhập tay trả ô về công thức. Khi có nhiều dòng tính, mở ô để sửa đúng dòng. Bộ tính cập nhật cột phụ thuộc và tổng hợp qua API hiện có, với quyền quản lý, xác thực, kiểm tra phiên bản và audit.
- Đã thử trên Safari sửa khấu trừ, sửa thực lĩnh, tải lại, bỏ giá trị nhập tay và sửa riêng dòng thứ hai trên dữ liệu giả lập. API xác nhận chặn ghi đè, chặn ghi đè cột hệ thống, dữ liệu lỗi và kỳ đã chốt. Còn sửa các cột phát sinh trong bảng nhập Excel.

### Phase 5 — Bảng chi tiết kỳ lương và tính theo mẫu

- Đối chiếu trực tiếp kỳ Trial ở tab Bảng lương và Chi tiết công thức. Helios dựng bảng theo từng nhân sự với tiêu đề, từ khóa và chữ cái cột; đọc các cột của phiên bản mẫu đã ghim. Có bảng mở lại từng dòng tính và hàng tổng hợp; các trường chưa có nghiệp vụ để trống.
- Bổ sung dữ liệu chữ cho cột nhập, `IF` với phép so sánh, `ROUND` với chữ số âm và công thức tổng hợp tham chiếu kết quả của các cột khác. Với dữ liệu HR nhập, chọn cột thực lĩnh và tổng thu nhập của kỳ; tính thử rồi lưu cho từng người. Kết quả và đầu vào được mã hóa. Chỉ người có quyền quản lý trong phạm vi nhân sự mới được đọc đầu vào, tính và lưu; kỳ đã chốt khóa cập nhật. Audit lưu nguồn và phiên bản.
- Áp migration `20261202143000_payroll_calculation_snapshot` trên DB dev. Ca giả lập có hai dòng, 19/27 công, tổng thu nhập 8.163.000 ₫ và thực lĩnh 8.063.000 ₫. Đã thử Tính lại, Lưu kết quả và mở chi tiết các dòng tính trên Safari. API xác nhận từ chối lưu khi thiếu dữ liệu, ghi đè hoặc kỳ đã chốt, và mở Excel thấy đúng tiền ăn 563.000 ₫. Giữ kỳ dev “QA · Bảng lương thử công thức” để đối chiếu.
- Còn nối bảng công đã chốt và hồ sơ lương vào luồng lưu kết quả tự động, tính hàng loạt và kiểm tra bảng lương thực tế của công ty.

### Phase 5 — Đối chiếu Danh sách bảng lương theo từng trang

- Đã mở hai tab ở cùng độ rộng trên Safari, đọc thứ tự thanh bên, tab Tất cả, toolbar, chín cột, các cột ẩn, panel tìm kiếm và menu Export. Đã xác nhận Trial nhấp một lần chỉ ở danh sách, nhấp đúp mặc định mở chi tiết toàn trang.
- Helios có menu hai bước để chọn cột, panel Trường hiển thị bên trái, tìm trường, bật/tắt, đổi thứ tự và trở về mặc định. Bộ lọc nâng cao dùng phòng ban/vị trí đã lưu, từ khóa, trạng thái, điều kiện đồng thời hoặc Hoặc. Lối tắt lưu theo tài khoản qua User Preferences.
- Đã thử trên Safari bật Từ khóa, tìm tháng 06/2026, lưu và chạy lại lối tắt, mở Chọn trường để export, nhấp một lần và nhấp đúp. Đã kiểm tra Excel tải từ endpoint web có thứ tự cột đúng yêu cầu và từ chối tên trường ngoài danh sách. Cải thiện độ rộng cột, màu tháng, checkbox và đường viền bảng.
- Còn các trường thiếu nguồn dữ liệu, Lịch sử Export, Cài đặt chung và các mục chưa xây ở thanh bên. Trial mở Cài đặt ở một trang riêng với cấu hình mã, loại sản phẩm, API, cảnh báo và quy trình duyệt. Đây là mốc Danh sách bảng lương, chưa nghiệm thu các trang còn lại theo từng trang.

### Phase 5 — Luồng nhập Excel, chi tiết và chốt bảng lương

- Mở lại 1Office Trial trên Safari. Menu Import có hai mục, dẫn tới trang nhập trực tiếp và lịch sử. Trang nhập có Từ khóa đại diện, thiết lập hàng và ánh xạ cột. Thêm người có chế độ theo bộ lọc và chọn từng nhân sự. Helios dùng cấu trúc trang đang chạy trên Trial và các component dùng chung.
- Import trực tiếp tạo kỳ nháp, có xem trước lỗi theo hàng, kiểm tra phạm vi nhân sự, lưu cột phát sinh và chặn gửi trùng. Lịch sử đọc các kỳ đã nhập từ nhật ký tạo kỳ. Bộ cột đọc được và file xuất đều dùng kết quả đã lưu.
- Trong kỳ có sửa tên, Thêm người, nhập hoặc sửa thực lĩnh, Chốt/Bỏ chốt, Dashboard, tổng hợp theo phòng ban, vị trí, chức danh, đơn vị kinh doanh và Đính kèm. Người mới được thêm hiện ngay ở trạng thái chờ nhập. Kỳ phải đủ dòng lương mới chốt được. Tài liệu lưu ở MinIO, yêu cầu quyền toàn bộ kỳ.
- Migration `20261202131500_payroll_workbook_import` và `20261202133000_payroll_import_keyword` đã áp ở DB dev. Thử từ endpoint web tới PostgreSQL với tệp Excel giả lập, số âm, lỗi trùng mã, số 0, chống nhập trùng, lịch sử, mã hóa, tổng hợp và xuất lại. Đã đọc đúng nội dung đính kèm từ MinIO. Trên Safari đã mở menu Import, form riêng, lịch sử và kỳ đã nhập. Đã thử Chốt/Bỏ chốt, tổng hợp, Dashboard, Đính kèm, hai chế độ Thêm người và lưu thực lĩnh cho người mới. Dữ liệu giả lập đã được dọn khỏi DB và MinIO.
- Còn cấu hình quyền xem riêng, người theo dõi và phiếu trong luồng nhập, Import vào cột kỳ hiện có, tính hàng loạt, nhân bản, trình duyệt, công bố, cài đặt chung, báo cáo và các phân hệ liên quan. Dashboard hiện có số liệu kỳ, còn biểu đồ cơ cấu và biến động. Trial báo thiếu quyền tạo mới bảng lương khi mở Nhân bản.

### Phase 5 — Chín cột danh sách bảng lương

- Đã đưa đủ chín cột theo thứ tự ảnh 1Office, có ô chọn ở đầu bảng, nhóm và từng dòng. Loại bảng lương và Kỳ lương có thể bật trong Cài đặt. Export xuất các kỳ đã chọn hoặc trang hiện tại. Cài đặt mở bộ chọn cột.
- Hộp thoại tạo kỳ lưu phòng ban, vị trí và danh sách nhân sự tại thời điểm tạo. Kỳ cũ thiếu phạm vi hiển thị dấu gạch. Tổng tiền là tổng thực lĩnh đã lưu, tách theo quyền xem và đơn vị tiền tệ. Tiến độ dựa trên tỷ lệ nhân sự trong kỳ đã có dòng kết quả.
- Safari đã kiểm tra đủ cột, chọn một kỳ, Cài đặt, mở bộ chọn phòng ban trong hộp thoại tạo kỳ, cùng nút cuối dòng ở độ rộng desktop. API dev đã thử phạm vi không hợp lệ, số nhân sự chính xác, 0% và 100%, phân biệt thiếu kết quả với số 0, và đọc lại Excel theo kỳ đã chọn. Dữ liệu kiểm thử đã được dọn.
- Còn Import Excel, cài đặt chung phân hệ, phạm vi mặc định theo loại bảng lương và tiến độ theo lần chạy job tính hàng loạt.

### Phase 5 — Nguồn dữ liệu các cột danh sách lương

- Đối chiếu lại đủ chín cột trên 1Office Trial. Đã thêm Tạo bởi từ sự kiện tạo kỳ. Safari hiển thị người tạo trên hai kỳ thử và dấu gạch trên kỳ cũ thiếu nhật ký. Chi tiết nguồn dữ liệu, thứ tự làm và ca nghiệm thu nằm ở [thiết kế PY-01](design/payroll.md#danh-sách-bảng-lương-py-01).
- Còn tiến độ tính, phòng ban/vị trí áp dụng và tổng tiền. Số nhân sự hiện đếm dòng lương đã lưu, sẽ dùng danh sách nhân sự của kỳ khi luồng chọn phạm vi hoàn tất.

### Phase 5 — Thanh thao tác chi tiết bảng lương

- Đối chiếu toolbar trong khung chi tiết của 1Office Trial. Helios đưa Chi tiết, Export, Mật độ, Ghim nhân sự và Đóng ra cùng một hàng bên phải các tab. Chi tiết mở toàn trang, Mật độ chỉnh chiều cao dòng và Ghim nhân sự cố định cột mã, tên khi cuộn ngang.
- Đã bấm các nút trên Safari. Safari hỏi quyền tải về của localhost khi bấm Export. API local đã trả tệp Excel của kỳ thử, đọc lại đúng một dòng và khớp hai ô số tiền với dữ liệu mẫu. API giới hạn theo phạm vi quản lý lương, dùng xác thực theo chính sách và audit chỉ ghi phạm vi cùng số dòng. E2E xác nhận tài khoản chỉ có quyền xem bị từ chối xuất.
- Import, Thêm người, Tính lại, Chốt và cụm thao tác của danh sách vẫn còn mở.

### Phase 5 — Thao tác mở chi tiết kỳ và loại bảng lương

- Trên 1Office Trial, nhấp đúp một kỳ mở khung bên phải. Đã mở các tab Bảng lương, Chi tiết công thức, Tổng hợp lương, Dashboard và Đính kèm. Dashboard hiển thị tổng quan, cơ cấu và biến động lương theo kỳ. Toolbar danh sách có sắp xếp, chọn cột, kiểu xem, phân trang và Import/Export. Nhấp đúp một loại bảng lương mở trang xem riêng có thông tin chung, cấu hình, lịch sử hoạt động và tab dữ liệu nhập nếu có.
- Helios có menu Chi tiết, Chi tiết công thức và Tổng hợp lương trên từng kỳ. Hai danh sách có sắp xếp và ẩn/hiện cột. Danh sách kỳ hỗ trợ trang riêng, trượt qua và chia đôi. Trang xem loại bảng lương có thông tin, cấu hình cột, lịch sử phiên bản, tạo bảng lương và lối vào Sửa riêng.
- Safari đã thử nhấp đúp, chuột phải, ẩn cột, đổi thứ tự nhóm tháng, chia đôi, mở và đóng khung, mở đúng biểu mẫu Sửa, xem phiên bản cũ và đọc dòng lương thử. Tab tổng hợp dùng dòng đã lưu và hiển thị đúng tổng thực lĩnh theo phòng ban. API mới giới hạn dòng lương theo quyền và phạm vi nhân sự, có xác thực hai lớp theo chính sách và audit không ghi số tiền.
- Còn khác Trial ở bộ cột đầy đủ, các lệnh tính lại/chốt/thêm người, Import/Export, cài đặt bảng, tab dữ liệu nhập của loại, Dashboard, Đính kèm và tổng hợp theo vị trí/chức vụ/khối.

### Phase 5 — Đối chiếu các màn bảng lương

- Đã mở danh sách bảng lương và danh sách loại bảng lương của 1Office Trial trên Safari. Hai danh sách Helios đưa tìm kiếm lên đầu trang và bổ sung tab Tất cả, số bản ghi và phân trang. Danh sách bảng lương nhóm theo tháng có thể thu gọn, hiển thị số dòng nhân sự và ngày tạo thực tế. Nút tạo nhanh của phân hệ hiển thị Loại bảng lương khi có quyền quản lý.
- Đã đối chiếu màn sửa loại bảng lương. Helios chia phần Thông tin chung và Cấu hình danh sách cột, đưa bộ chọn Giá trị cột lên trước Tiêu đề cột và Từ khóa cột, đặt nút thêm cột dưới bảng và thanh Cập nhật / Hủy bỏ ở cuối. Các trường nguồn nhân sự, phạm vi áp dụng và kiểu hiển thị giá trị còn khác bản mẫu. Khung tính thử và lịch sử phiên bản của Helios vẫn có trong màn sửa.
- Đã kiểm tra trên Safari cục bộ. Thu gọn nhóm tháng và tìm `06/2026` trả đúng một kỳ. Menu tạo nhanh hiện Loại bảng lương. Menu chuột phải của mẫu mở hộp thoại tạo. Chọn tháng điền `06/2026`, hủy trở về danh sách. Màn sửa mẫu QA tính đúng `100 * 3 = 300`.
- Danh sách 1Office còn có người tạo, tiến độ tính, phạm vi phòng ban/vị trí, tổng tiền, Import/Export và cài đặt bảng. Các mục này vẫn mở với PY-01 và các luồng bảng lương liên quan.

### Phase 5 — Tính thử công thức mẫu bảng lương

- **UI tạo bảng lương.** Đối chiếu lại trực tiếp trên 1Office Trial và chuyển thao tác tạo từ nút từng dòng sang menu chuột phải của mẫu. Hộp thoại dùng một ô `mm/yyyy`, lịch nổi dạng lưới tháng và nút đổi năm. Đã thử trên Safari mở menu bằng chuột phải và bàn phím, chọn tháng, nhập trực tiếp, hủy và thông báo trùng kỳ.

- **PY-08.** Tính thử đọc lương cơ bản và lương đóng bảo hiểm từ hồ sơ có hiệu lực, sau khi kiểm tra quyền xem. Đã thử local hai mức lương, bản ghi bị thay thế cùng ngày, chế độ nhập tay và audit. Hai giai đoạn giả lập trả 500.000 đồng mỗi giai đoạn, tổng 1.000.000 đồng.

- **PY-08.** API tính thử dùng công, nghỉ có lương và phút OT từ bảng công đã chốt. Thử local một kỳ vắt qua hai tháng, kết quả 200 từ mẫu bản 1 dù mẫu mới nhất đã là bản 2. Thử lỗi tháng chưa chốt, thiếu ngày, mở chốt lại và tài khoản thiếu quyền. Audit chỉ ghi nguồn và mốc chốt. Không sinh phiếu lương.

- **PY-03 / PY-06.** Đã đối chiếu hộp thoại tạo bảng lương theo tháng trên 1Office Trial. Helios tạo kỳ nháp từ loại bảng lương và lưu tham chiếu đến đúng phiên bản người dùng thấy khi tạo. Đã thử Safari kỳ tháng 2 dùng bản 1, kỳ tháng 3 dùng bản 2 và tính lại bản 1 ra đúng 200. API kiểm tra quyền, ngày cuối tháng nhuận, mẫu cũ hoặc ngừng dùng, tạo trùng đồng thời và audit.

- Đã mở trực tiếp phân hệ Bảng lương và màn sửa Loại bảng lương của 1Office Trial trên Safari. Trial cho chọn danh sách nhân sự từ bảng chấm công hoặc cập nhật thủ công, rồi cấu hình giá trị và cách tổng hợp từng cột. Đã thoát biểu mẫu mà không lưu. [Loại bảng lương của 1Office](https://1office.vn/support_feature/loai-bang-luong-2).
- Đã thêm giao diện tính thử PY-06 tại `/apps/payroll/templates`, mở từ nút Loại bảng lương trên trang Lương với quyền quản lý. Bốn nguồn cột gồm biến hệ thống, công thức, hằng số và giá trị nhập tay. Giao diện gọi API thật và dùng bước xác thực bổ sung khi chính sách lương yêu cầu.
- Đã thử trên Safari với hai giai đoạn giả lập, kết quả lương ngày công 10.250.000 đồng. Đã thử tổng hợp cột hằng số, giá trị nhập tay và lỗi chia cho 0 báo đúng dòng/cột. Dropdown dùng bộ chọn chung và mở nổi ngoài bảng.
- Đã lưu cấu hình mẫu và giữ các phiên bản cũ. Trên Safari đã thử tạo, tính thử, lưu, mở lại, sửa, ngừng sử dụng và xem lại bản cũ. API thật đã kiểm tra quyền, công thức lỗi, mã trùng, lưu lại nội dung cũ, hai lượt lưu đồng thời và bản ghi audit.

### Phase 4 — Mở PR để review

- Đã mở PR từ `feat/phase-4` vào `main` sau nghiệm thu. PR gồm kết quả kiểm thử và lưu ý triển khai chuyển dữ liệu hồ sơ cũ. [PR #9](https://github.com/dinhdungweb/helios-office/pull/9).
- Task 24 của Phase 2 đang chờ dữ liệu. Hiện chưa có máy chấm công và bảng công HR tính tay để đối chiếu cùng một tháng.
- Đã soạn bản nháp thiết kế Phase 5 để kế toán và HCNS chốt công thức, làm tròn và cách lấy công đã chốt. [Thiết kế bảng lương](design/payroll.md).

## 2026-12-01

### Phase 4 — Nghiệm thu vòng đời nhân sự

- Đã thử trên cùng hồ sơ giả lập, từ tạo hồ sơ, lập hợp đồng, duyệt điều chuyển, gia hạn đến nghỉ việc. Kiểm tra nhật ký, hoàn tác lịch nghỉ và mốc xử lý đến hạn bằng API, PostgreSQL và Safari.
- Sửa lỗi HCNS không lưu được hồ sơ khi API nhóm quyền trả 403, lịch bị khuất sát thanh lưu, phòng ban hợp đồng cũ bị gán theo hồ sơ hiện tại và nút Hủy đơn trên quyết định đã áp dụng.
- Phase 4 đạt 53/53 mục và đạt nghiệm thu local. Nội dung PR và kết quả từng bước nằm trong [báo cáo nghiệm thu](test-reports/phase-4-acceptance.md).

### Phase 4 — Mã hóa dữ liệu nhạy cảm và xoay khóa

- CORE-21 hoàn tất. API đơn điều chỉnh lương chỉ trả tên các khoản. Trang quyết định trả số tiền theo quyền và phạm vi. Lượt xem đầy đủ lương hoặc số giấy tờ của người khác qua hai loại đơn được ghi audit, loại trừ giá trị nhạy cảm.
- Đã thử chuyển hồ sơ cũ, làm sạch audit, xoay khóa và đọc lại bằng khóa mới trên PostgreSQL riêng. Đã thử quyền đọc qua API local. Trên Safari, tài khoản HCNS xem được nội dung đơn và tab quy trình duyệt, còn số tiền bị che trên quyết định thử.
- Phase 4 đạt 53/53 mục. Bước tiếp theo là kiểm thử nghiệm thu vòng đời nhân sự và chuẩn bị PR.

### Phase 4 — Nhập và xuất hợp đồng Excel

- CT-15 hoàn tất. Trên **Nhân sự → Hợp đồng**, HCNS dùng **Import** để tải mẫu, xem trước và xác nhận các dòng hợp lệ. **Export** xuất danh sách theo bộ lọc hoặc các dòng được chọn. File chỉ gồm thông tin hợp đồng và tổ chức trong phạm vi quyền.
- Đã đối chiếu vị trí và thứ tự **Export → Import → Cài đặt** trên 1Office Trial. Chưa xem được nội dung hộp thoại nhập của Trial. Helios dùng hộp thoại nhập Excel dùng chung.
- Đã thử trên Safari với tài khoản HCNS. Từ bốn dòng, hệ thống nhập một hợp đồng và báo ba lỗi gồm ngày sai, mã trùng và thời hạn chồng. Đã xuất một dòng, đọc lại file từ MinIO và kiểm tra quyền, audit, lịch sử công tác, tạo đồng thời và gia hạn qua API thật.
- Phase 4 đạt 52/53 mục. Còn CORE-21 ở trạng thái `partial`.

### Phase 4 — Ghim cột thao tác danh sách nhân sự

- HR-36 hoàn tất. Cột **Sửa hồ sơ** nằm ở mép phải vùng cuộn của bảng. Trên Safari với tài khoản HCNS đã kéo bảng từ đầu đến cuối, kiểm tra vị trí nút ở mức zoom 100% và 200%, mở đúng form sửa rồi thử chọn dòng và mở bộ lọc.
- Đã đối chiếu thanh thao tác khi chọn hồ sơ trên 1Office Trial. Thao tác theo từng dòng trên bản mẫu được mô tả trong [hướng dẫn Hồ sơ nhân sự 1Office](https://1office.vn/support_feature/ho-so-nhan-su-4). Helios giữ nút sửa có sẵn và ghim cột theo HR-36. Khi thiếu chiều ngang, dải thao tác toolbar cuộn riêng để tránh chồng lên số bản ghi và phân trang.
- Tiếp theo là CT-15, import / export hợp đồng.

### Phase 4 — Lịch sử thay đổi hồ sơ nhân sự

- HR-34 hoàn tất. HCNS có quyền trong phạm vi mở **Nhân sự → hồ sơ → Lịch sử thay đổi** để xem thời điểm, người thực hiện, thao tác và giá trị trước/sau của các trường công việc được phép. Dữ liệu cá nhân chỉ hiện tên mục thay đổi.
- Đã mở chi tiết hồ sơ và xem bố cục cùng khung **Quá trình làm việc** trên 1Office Trial. Phiên Trial hiện tại chưa tìm thấy nhật ký chỉnh sửa riêng. Helios đặt lịch sử thay đổi trong dãy tab của hồ sơ quản lý.
- Đã thử trên Safari với tài khoản HCNS, gồm mở chi tiết trước/sau, sang trang hai và kiểm tra hồ sơ trống. Tài khoản nhân viên thường mở **Hồ sơ của tôi** như cũ. E2E và API dev kiểm tra quyền, phạm vi, dữ liệu hạn chế và audit của bằng cấp đã xóa. Đã dọn hai hồ sơ thử và các bản ghi thử.
- Tiếp theo là HR-36, ghim cột thao tác bên phải bảng danh sách nhân sự.

### Phase 4 — Lọc và phân trang hồ sơ nhân sự

- HR-33 hoàn tất. Danh sách quản lý hồ sơ tìm theo mã nhân sự, mã chấm công, tên và thông tin tổ chức. Có thể kết hợp tab trạng thái với phòng ban, vị trí và chức vụ. Mỗi trang mặc định 50 bản ghi. Số bản ghi theo tab và file Excel đều tính theo bộ lọc và phạm vi quyền.
- `GET /employees` mặc định trả dữ liệu phân trang. Các màn đang cần mảng đầy đủ dùng `?view=legacy`. Bộ chọn quản lý tải danh sách rút gọn khi mở form sửa. Các bộ lọc nằm trên URL nên giữ được khi chuyển trang hoặc tải lại.
- Đã mở 1Office Trial và thử tìm mã trong tab Đang làm việc. Trên Safari cục bộ với tài khoản HCNS đã thử qua trang hai, tìm theo mã, đổi trạng thái, chọn phòng ban, xem trạng thái trống, mở bộ chọn quản lý và xuất Excel. Đã đọc lại file trên MinIO, xác nhận đúng một hồ sơ khớp bộ lọc rồi dọn file cùng 54 hồ sơ thử.
- Tiếp theo là HR-34, lịch sử thay đổi của từng hồ sơ.

### Phase 4 — Danh bạ nhân viên

- HR-32 hoàn tất. Nhân viên mở **Bảng chức năng → HRM → Danh bạ nhân viên** để tra theo tên, mã, chức danh hoặc phòng ban. Trang chỉ hiển thị thông tin công việc của nhân viên còn làm việc. HCNS cập nhật email công việc và số điện thoại nội bộ trong form hồ sơ. Hai trường này để trống trên hồ sơ cũ cho đến khi được nhập.
- Bộ chọn người theo dõi, chuyển tiếp duyệt và nhận ủy quyền dùng `GET /directory`. Hai API cũ vẫn tương thích và được lên lịch bỏ ở Phase 9. Migration `20261201150000_employee_directory_contacts` đã áp trên DB dev.
- Đã đối chiếu bố cục danh sách hồ sơ trên 1Office Trial bằng phiên HCNS. Chưa thấy màn danh bạ dành riêng cho nhân viên thường trong phiên Trial. Trên Safari cục bộ đã mở danh bạ từ menu bằng tài khoản nhân viên, tìm được đúng hồ sơ thử, kiểm tra trạng thái trống và thấy kết quả ở cả bộ chọn người theo dõi lẫn ủy quyền. API dev xác nhận phân quyền, phân trang, liên hệ công việc và tương thích với hai route cũ. Đã dọn hai hồ sơ thử.
- Tiếp theo là HR-33, lọc, tìm kiếm và phân trang phía máy chủ cho màn quản lý hồ sơ.

### Dashboard Nhân sự — Bố cục và thao tác báo cáo

- RP-02: Đối chiếu trực tiếp trên 1Office Trial bằng phiên HCNS. Tách Báo cáo, Báo cáo chỉ số, Tổng hợp và Tổng quan. Báo cáo mới mở ở trạng thái trống trước khi thêm widget. Báo cáo chỉ số và Tổng hợp hiển thị thẻ số liệu và biểu đồ từ API nhân sự, hợp đồng theo quyền.
- Có bộ lọc nhiều phòng ban và kỳ ngày tạo, cùng màn thiết kế để thêm, gỡ, đổi thứ tự và lưu bố cục theo tài khoản. Tổng quan có các nhóm nghiệp vụ, sơ đồ nhiều nhánh, liên kết và thu phóng. Chia sẻ bố cục và các chỉ số chưa có nguồn dữ liệu vẫn thuộc RP-02.
- Đã thử Safari bằng HCNS dev: áp phòng ban và đổi kỳ, kiểm tra thẻ và biểu đồ, thêm widget, lưu, tải lại, đổi nhóm nghiệp vụ và thử thu phóng. Đã dọn bố cục kiểm thử.

### Đối chiếu trang chủ của tài khoản HCNS

- Đã kiểm tra trực tiếp trên Safari bằng tài khoản thử `helioskth` thuộc **CHEN INSPIRED HCNS** (Enterprise). Sau khi đăng nhập, tài khoản ở **Trang chủ cá nhân** tại `/user?customMenu=user-board-board`, với việc cá nhân, chấm công, lịch đào tạo và lịch sự kiện. Danh sách lịch sự kiện có các dòng sinh nhật.
- Cùng phiên HCNS mở được mục **Dashboard** của phân hệ Nhân sự tại `/apps/personnel/board`. Màn mặc định hiển thị **Báo cáo** và thanh tab có **Tổng hợp**, **Tổng quan**. Đã mở **Tổng quan** và thấy sơ đồ nghiệp vụ hồ sơ, bảo hiểm và phúc lợi, hợp đồng và quyết định. Đây là chức năng khác với trang chủ mở sau đăng nhập.
- Đã chỉnh Helios theo luồng đã kiểm tra. HCNS vào **Trang chủ cá nhân** tại `/user`. Khung **Lịch và sự kiện** đọc lịch và sự kiện nhân sự theo quyền. Từ bảng chức năng, **Nhân sự** mở `/apps/personnel/board` với **Báo cáo**, **Tổng hợp** và **Tổng quan**. Đường dẫn `/hcns` cũ điều hướng sang **Tổng hợp**. Các chỉ số báo cáo dùng API hiện có. Thiết kế và chia sẻ báo cáo tùy chỉnh còn thuộc RP-02.
- Kiểm thử trên Safari bằng tài khoản HCNS dev: đăng nhập vào Trang chủ cá nhân, mở Nhân sự từ bảng chức năng, đổi tab báo cáo và nhóm Hợp đồng, thử đường dẫn cũ. Đã sửa lỗi cấu trúc bảng phát hiện khi thử UI và mở lại hai tab báo cáo để xác nhận.

- Đã gỡ URL `/hcns`. Menu Nhân sự mở `/apps/personnel/board`. Ba URL cũ cho danh sách hồ sơ, tạo hồ sơ và phân ca vẫn dẫn tới các trang tương ứng. Quy ước đối chiếu cả UI lẫn chức năng với 1Office Trial được ghi trong tài liệu bàn giao.

### Phase 4 — Sinh nhật và kỷ niệm ngày vào làm

- Task 11 (HR-31) hoàn tất. API lấy sự kiện của nhân sự đang làm việc trong 30 ngày tính từ hôm nay theo giờ Việt Nam. Áp quyền xem sinh nhật và phạm vi dữ liệu. Dashboard hiển thị ngày diễn ra sự kiện, họ tên và loại sự kiện. Sự kiện 29/02 hiển thị vào 28/02 trong năm không nhuận.
- Đã mở dashboard 1Office Trial và thấy các bài chúc mừng sinh nhật trong **Thông báo công ty**. Helios hiển thị sự kiện tại khung đó trên trang chủ admin, và tại **Sự kiện nhân sự sắp tới** trên dashboard HCNS. Bảng tin và gửi lời chúc thuộc WP-16.
- Đã thử trực tiếp trên Safari và API dev với hồ sơ giả lập có sinh nhật hôm nay, kỷ niệm sau hai ngày, hồ sơ đã nghỉ và hồ sơ ngoài khoảng 30 ngày. Đã dọn dữ liệu thử. Typecheck, 664 unit test, 68 E2E và audit strict đạt. Tiếp theo là HR-32 — Danh bạ nhân viên.

### Phase 4 — Import hồ sơ từ Excel

- Task 11 (HR-29) hoàn tất. Nút **Import** nằm trên thanh công cụ danh sách hồ sơ. Đã xem vị trí nút trực tiếp trên 1Office Trial và dùng [hướng dẫn Import Hồ sơ nhân sự](https://1office.vn/support_feature/import-ho-so-nhan-su) để đối chiếu các bước. Helios dùng hộp thoại import có sẵn để tải mẫu Excel, kiểm tra từng dòng, xem trước và xác nhận nhập.
- File tạo hồ sơ mới với mã nhân sự, họ tên, phòng ban, ngày vào làm, vị trí hoặc chức danh và mã chấm công. Mã đang dùng được báo lỗi. Worker kiểm tra lại quyền và phòng ban trước khi ghi, lưu lịch sử tiếp nhận và audit. Tài khoản đăng nhập, hợp đồng, lương và giấy tờ xử lý qua các chức năng riêng.
- Đã thử trên Safari với file ba dòng: một hồ sơ tạo thành công, hai dòng bị báo lỗi do phòng ban không hợp lệ và mã trùng. Đã kiểm tra mẫu Excel qua API, hồ sơ sau khi danh sách làm mới, lịch sử và audit trên DB dev, rồi dọn dữ liệu thử. Typecheck, 662 unit test, 66 E2E và audit strict đạt. Tiếp theo là HR-31 — Sinh nhật và kỷ niệm ngày vào làm.

### Phase 4 — Gán phúc lợi

- Task 11 (HR-22) hoàn tất. Khung **Chế độ phúc lợi** ở tab **Bảo hiểm & Phúc lợi** dùng các cột Ngày hưởng, Tên phúc lợi, Số tiền và Hình thức đã đối chiếu trực tiếp trên 1Office Trial. HCNS gán khoản lẻ hoặc nguyên gói từ HR-15 và HR-16. Gói áp theo thời gian, vị trí, chức danh và cấp bậc đã cấu hình.
- Các khoản trong một gói được ghi trong cùng giao dịch. Trùng khoản cùng ngày thì từ chối cả gói. Bản ghi giữ tên và số tiền tại thời điểm gán. Số tiền được mã hóa, đọc và điều chỉnh theo quyền. Hình thức hưởng là dữ liệu ghi nhận trên hồ sơ.
- Migration `20261201050000_employee_welfare` đã áp trên DB dev. Safari thử mở dropdown, xem trước và lưu gói hai khoản. API cục bộ thử gán khoản lẻ, xem hồ sơ cá nhân, quyền lương, chống trùng và giữ lịch sử khi danh mục đổi. Đã dọn dữ liệu thử. Sửa khóa React trùng trong khung bảo hiểm và kiểm tra lại trên Safari. Typecheck đạt, 660 unit test và 64 E2E đạt. Tiếp theo là HR-29 — Import hồ sơ từ Excel.

### Phase 4 — Kỷ luật theo nhân sự

- Task 11 (HR-21) hoàn tất. Tab **Thông tin chung** có khung **Kỷ luật**. Form đối chiếu các trường trên quyết định mẫu 1Office Trial và cho chọn hình thức đang hoạt động từ danh mục HR-14. Tên hình thức trên bản ghi cũ được giữ khi mục danh mục đổi tên hoặc bị gỡ. Hình thức thực thi là thông tin ghi nhận trên hồ sơ.
- Nhân viên đọc bản ghi của mình. Quyền quản lý hồ sơ được kiểm tra theo phạm vi. Mức bồi hoàn được mã hóa và chỉ hiện với chính nhân viên hoặc người có quyền lương trong phạm vi. Thêm bản ghi có audit và chặn số quyết định trùng.
- Đã áp migration `20261201040000_employee_disciplines` trên DB dev. Dùng Safari chọn hình thức và ngày, lưu một bản ghi giả lập, rồi xác nhận lịch sử còn hiển thị khi mục danh mục thử bị gỡ. API cục bộ xác nhận phân quyền, kiểm tra danh mục, mã hóa và audit. Đã dọn dữ liệu thử. Typecheck, 657 unit test, 62 E2E và audit strict đạt. Tiếp theo là HR-22 — Gán phúc lợi.

### Phase 4 — Khen thưởng theo nhân sự

- Task 11 (HR-20) hoàn tất. Thêm khung **Khen thưởng** trong tab **Thông tin chung** của hồ sơ. Form ghi số và ngày quyết định, ngày hiệu lực, cấp ra quyết định, hình thức, lý do và thông tin thanh toán. Đã đối chiếu form và lựa chọn với **Nhân sự → Quyết định** trên 1Office Trial. Kiểu thanh toán được lưu để theo dõi trên hồ sơ.
- Nhân viên xem được khen thưởng của mình. Quyền quản lý hồ sơ áp theo phạm vi. Quyền lương kiểm soát xem và nhập tiền thưởng. Số tiền được mã hóa, số quyết định trùng bị từ chối và audit thêm bản ghi không chứa tiền thưởng hoặc lý do.
- Migration `20261201030000_employee_rewards` đã áp trên DB dev. Đã thử trên Safari chọn ngày và dropdown mở nổi, lưu và đọc lại một bản ghi. API cục bộ xác nhận quyền, chống trùng, mã hóa và audit. Đã dọn dữ liệu kiểm thử. Typecheck đạt, 653 unit test và 60 E2E đạt. Tiếp theo là HR-21 — Kỷ luật theo nhân sự.

### Chi tiết đơn — Sơ đồ quy trình duyệt

- LV-04: đối chiếu tab Quy trình duyệt trên một đơn thôi việc tại 1Office Trial. Helios hiển thị sơ đồ theo phiên bản gắn với đơn, có chế độ xem rút gọn và khung chi tiết bước. API chỉ trả dữ liệu trình bày của sơ đồ, bên cạnh thông tin các bước đã có.
- Safari đã thử sơ đồ trên đơn vắng mặt, bật xem rút gọn và mở bước để kiểm tra hạn duyệt và người duyệt thay. API cục bộ kiểm tra cả đơn dùng quy trình mặc định và đơn đã duyệt bằng một phiên bản riêng. Typecheck, audit strict và 707 test đạt.

### Chi tiết đơn — Khoảng đệm trạng thái trống

- AP-20 và LV-08: căn lề hai dòng “Chưa có người theo dõi” và “Chưa có file đính kèm” theo tiêu đề khung. Đã xác nhận trực tiếp trên Safari với đơn vắng mặt.

### Khôi phục dashboard tài khoản Admin

- Khôi phục giao diện `/user` cho admin từ commit `a5078a3` trên workspace UI. Dashboard gồm bảng tin Nhân sự, Hợp đồng, Công việc, tiến trình duyệt và các khung lịch, thông báo, chấm công. Link dashboard và cảnh báo cũ chuyển về các màn tương ứng tại `/user`.
- Đã kiểm tra trực tiếp phần trên và phần dưới trên Safari, mở ô Hợp đồng còn hiệu lực để xác nhận bộ lọc. Kiểm tra HTTP bằng hai tài khoản xác nhận trang chủ admin, trang chủ nhân viên, cảnh báo và đổi ngày. Typecheck, audit strict và 706 test đạt.

### Phase 4 — Tài liệu hồ sơ nhân sự

- Task 11 (HR-07): tab Sơ yếu lý lịch hiển thị ảnh giấy tờ, bằng cấp, chứng chỉ và tài liệu đính kèm. Nhân viên xem và tải tài liệu của mình. Người có quyền quản lý hồ sơ trong phạm vi có thể tải lên và xóa, sử dụng MinIO và audit hiện có.
- Đã mở 1Office Trial trước khi sửa để xem nhóm giấy tờ và nút Tải lên. Trên Safari cục bộ, đã tải ảnh thử, mở ảnh trong tab mới và kiểm tra hộp thoại xác nhận xóa. API cục bộ xác nhận quyền truy cập, nội dung tệp cũ và mới, xóa tệp khỏi MinIO và audit cho cả thêm lẫn xóa. Đã dọn dữ liệu thử.
- Typecheck đạt, lint 0 lỗi và 88 cảnh báo, 648 unit test và 58 E2E đạt. Tiếp theo trong Task 11 là HR-20 — Khen thưởng theo nhân sự.

### Phase 4 — Biểu mẫu hợp đồng và cảnh báo hết hạn

- Rà lại UX trên 1Office Trial và sửa thanh thao tác Helios. Biểu mẫu là menu nổi dưới nút ở chi tiết hợp đồng; bấm một dòng để sinh Word và bắt đầu tải. Danh sách mở danh mục từ Cài đặt; quản trị dùng khung Cài đặt đối tượng → Hợp đồng lao động. Safari cục bộ đã kiểm tra đường dẫn, vị trí menu, Esc và xuất một tệp thử. Nội dung tệp đã xác minh qua API. Trial chưa hiện các dòng mẫu ở hợp đồng đã mở, nên chưa đối chiếu được chi tiết menu có dữ liệu và màn danh mục.
- Task 10 (CT-10, CT-11, CT-13): quản lý mẫu Word, chọn mẫu từ thanh thao tác hợp đồng và sinh tệp vào Đính kèm. Mẫu có thể áp dụng cho tất cả hoặc một loại hợp đồng. Tệp có trường lương yêu cầu quyền xem lương khi sinh và tải.
- Cảnh báo quản trị đọc `GET /contracts/expiring` theo phạm vi trong 30 ngày. Worker gửi ở mốc 30, 15 và 7 ngày theo giờ Việt Nam cho HCNS trong phạm vi và quản lý trực tiếp. Khóa chống gửi lặp cả khi chạy lại worker.
- Trước khi làm UI đã mở 1Office Trial để đối chiếu danh sách, cài đặt hợp đồng và nút Biểu mẫu trên trang chi tiết. Safari cục bộ đã thử tải mẫu lên, đổi tên, chọn mẫu và sinh Word, rồi thấy hợp đồng thử hiện trong bảng cảnh báo. Đã tải và đọc đúng nội dung Word qua API và MinIO. Lượt tải bằng Safari hiện cần quyền của trình duyệt.
- Migration `20261201020000_contract_templates_expiry` đã áp lên DB dev. Đã chạy worker thật với Redis và PostgreSQL bằng hợp đồng thử để kiểm tra cả ba mốc và phát lại cùng một thông báo. Đã dọn hợp đồng, mẫu, tệp MinIO và tài khoản thử. Typecheck, lint, 648 unit test, 57 E2E và audit strict đạt.

### Phase 4 — Hồ sơ và hợp đồng của tôi

- Task 8, phần giao diện: trên Safari đã kiểm tra thanh công cụ, modal Cho nghỉ việc và chọn ngày bằng bộ chọn dùng chung. Commit `927085f`.
- Task 9 (HR-27, HR-28, CT-14): hồ sơ và hợp đồng lấy dữ liệu từ phiên đăng nhập. Nhân viên lưu trực tiếp điện thoại, email cá nhân và địa chỉ hiện tại. Các trường trong danh mục đề nghị đi qua engine, mỗi đơn cập nhật một trường. Payload mã hoá giá trị và lý do. Khi HCNS duyệt, hệ thống áp thay đổi, ghi audit và thêm quá trình công tác nếu đổi phòng ban, vị trí hoặc chức danh.
- Safari cục bộ: mở hồ sơ, sơ yếu lý lịch, lịch sử lương, danh sách và chi tiết hợp đồng. Lưu số điện thoại, chọn năm và ngày sinh, gửi đề nghị, duyệt bằng tài khoản HCNS thử, rồi mở hồ sơ để xác nhận ngày sinh đã cập nhật. Đã kiểm tra lại sau khi sửa lớp CSS phủ lên nút modal, vùng lịch bị cắt và nội dung lý do bị giữ khi đổi chế độ. Màn cấu hình loại quy trình còn cần kiểm tra trực tiếp trên Safari.
- Sửa modal Cập nhật hồ sơ để danh sách chọn và lịch mở nổi trên form. Trên Safari đã đối chiếu vị trí modal trước và sau khi mở, chọn ngày và kiểm tra phím Escape.
- API cục bộ: thử với nhân viên, HCNS và quản lý. Kiểm tra quyền xem hợp đồng, dữ liệu nhạy cảm được mã hoá, từ chối và duyệt theo quyền, ghi quá trình công tác và audit. Đã dọn tài khoản và quy trình thử. Typecheck đạt, lint 0 lỗi và 88 cảnh báo, 642 unit và 57 E2E pass, audit strict 0 lỗi.
- Trước khi nhận đơn thật, cấu hình một quy trình đang hoạt động cho “Đề nghị cập nhật hồ sơ” và giao bước cho HCNS có quyền đúng phạm vi. Task 10 tiếp theo gồm mẫu hợp đồng, sinh DOCX và cảnh báo hết hạn.

### Phase 4 — Quyết định nhân sự và luồng nghỉ việc

- Task 7 (HR-18, HR-19): thử Safari với form hồ sơ và quyết định đã áp dụng. Thử API với tài khoản kiểm thử tạm từ tạo đến duyệt, áp điều chuyển và đọc quá trình công tác.
- Task 8 (HR-17, AU-22, LV-21): lịch nghỉ việc dùng chung cho HR và đơn đã duyệt. Thử API với dữ liệu tạm để kiểm tra lịch sử, chấm dứt hợp đồng, đóng hồ sơ lương, chống lịch trùng, hoàn tác và khóa ngay. Worker chạy trên môi trường cục bộ đã xử lý lịch đến hạn, vô hiệu phiên Keycloak và đánh dấu đơn đang chờ người duyệt đã nghỉ.
- Typecheck, lint trong giới hạn repo, 642 unit test và 52 e2e đều đạt. Migration đã áp trên DB dev.

## 2026-11-30

### Đóng Phase 3 — Engine phê duyệt & đơn từ

- Gate trên `main` `d377b58` (sau PR #4, #5, #6): typecheck sạch, lint 0 lỗi (87 cảnh báo), 596 unit + 52 e2e pass, build API + web pass, `audit:features --strict` 0 lỗi 0 cảnh báo, 53/53 item Phase 3 `done`.
- Luồng tiêu chí hoàn thành chạy qua API trên bản build của `main`: khanglm tạo NP-2026-000015 → haianh nhận thông báo, duyệt → quỹ phép năm ghi đã dùng 1 ngày → bảng công 26/11 nghỉ phép có lương 1 công → khanglm nhận thông báo "đã được duyệt".
- Kiểm thử giao diện 3b trên Chrome (Codex, PR #7, `docs/test-reports/phase-3b-ui.md`): 25/26 PASS. Lỗi D2 (ô lọc loại đơn chỉ có "Đơn xin nghỉ") đã sửa: ô lọc có đủ 8 loại đơn.
- Chuẩn bị Phase 4: còn 40/52 item (34 todo, 6 partial). Cần chốt trước khi code: trường lương trong hợp đồng (CT-09) cùng hồ sơ lương (PY-07) để Phase 5 dùng được, danh sách trường mã hoá (CORE-21). Đơn thôi việc (LV-21) đã ghi ngày nghỉ việc vào hồ sơ: HR-17 / AU-22 (nghỉ việc + tự khoá tài khoản) nên nối vào đây. Hai danh bạ chọn người (`/requests/participants`, `/delegations/candidates`) nên gộp khi làm danh bạ HR-31.

### Phase 3b — task 12: đơn công tác, đề xuất chung, lịch nghỉ phòng ban

Trạng thái: nhánh `feat/LV-22-trip-proposal-calendar` (tách từ nhánh task 11, đã gồm task 10). Item: LV-22, LV-23, LV-25 đặt `done`; thêm LV-26 (mẫu đề xuất tuỳ biến, Phase 9). Phase 3 đạt 53/53 item.

- Đơn công tác (CT): khoảng ngày, giờ đi / giờ về, nơi đến, mục đích, phương tiện, chi phí dự kiến. Duyệt xong, ngày công tác có ca được tính là đi làm (cả ca, hoặc từ giờ đi / đến giờ về), bảng công có cờ công tác.
- Đề xuất (DX): mua sắm, tạm ứng, thanh toán, khác; bảng hạng mục tự tính tổng tiền. Quy trình rẽ nhánh được theo tổng tiền và loại. Duyệt chưa sinh chứng từ chi (Phase 5).
- Lịch nghỉ phòng ban: Đơn từ → Lịch nghỉ, lịch tháng theo người với nghỉ / công tác / vắng mặt đã duyệt hoặc đang chờ. Ai cũng xem phòng mình, HR xem theo phạm vi; không hiện lý do.

Kiểm tra: typecheck, lint 0 lỗi (87 cảnh báo), 596 unit + 52 e2e pass, `audit:features --strict` 0 lỗi. Thử API thật trên DB local (qua một bản API tạm ở cổng 4050 vì `nest --watch` của phiên dev không tự nạp lại).

Chưa xong: thử giao diện (form công tác, form đề xuất, trang Lịch nghỉ) trên trình duyệt.


### Phase 3b — task 11: uỷ quyền, quá hạn, trang cảnh báo duyệt, đính kèm email

Trạng thái: nhánh `feat/AU-21-delegation-overdue` (tách từ `main`). Item: AU-21, AP-21, AP-22, AP-24, AP-26 đặt `done`. Task 10 do trợ lý khác làm song song trên `feat/AP-17-forward-bulk-followers`.

- Uỷ quyền (AU-21 / AP-22): Đơn từ → Uỷ quyền. Mỗi người tự uỷ quyền cho người khác theo khoảng ngày và loại đơn; quản trị quy trình tạo hộ và xem tất cả. Đang hiệu lực thì người nhận vào ngay các bước đang chờ người uỷ quyền, bắt đầu sau thì worker áp khi tới ngày, kết thúc sớm / huỷ thì gỡ ra. Một trong hai người duyệt là đủ cho phần của người uỷ quyền, kể cả bước "tất cả cùng duyệt"; trang đơn ghi "duyệt thay cho …". Sửa lỗi có sẵn: uỷ quyền tra theo ngày UTC, từ 0h đến 7h sáng bị lệch một ngày.
- Quá hạn (AP-21): worker mỗi 5 phút nhắc trước hạn 1 giờ, quá hạn thì làm theo cấu hình node (không có thì của quy trình): tự duyệt / tự từ chối (chạy đủ việc sau duyệt), thêm người duyệt thay, hoặc nhắc mỗi ngày. Migration `20261130010000_delegation_overdue` thêm cột theo dõi nhắc / xử lý của bước và 3 loại thông báo mới.
- Trang cảnh báo duyệt (AP-24): `GET /approvals/alerts` (quá hạn, sắp hết hạn, cần kiểm tra, bước không còn ai duyệt). Trang chuyển sang chỉ đọc: bỏ các nút duyệt / gán / đánh dấu xong vốn chỉ đổi giao diện mà không lưu gì, mỗi dòng mở đúng nơi xử lý.
- Email của quy trình (AP-26): node email gửi email thật (To / CC / BCC, nội dung đã lọc, link tới đơn) kèm tối đa 5 file của quy trình; tải file ngay trong màn thiết kế khi quy trình đã lưu.

Kiểm tra: typecheck, lint 0 lỗi (87 cảnh báo), 571 unit + 47 e2e pass, `audit:features --strict` 0 lỗi. Thử API thật trên DB local (tạm gắn tài khoản admin vào hồ sơ emp-001 làm người nhận uỷ quyền, đã gỡ sau khi thử).

Chưa xong:
- Chưa thử giao diện (trang Uỷ quyền, trang cảnh báo, ô đính kèm của node email) trên trình duyệt.
- Chưa gửi email qua SMTP thật (SMTP local đang tắt); phần đọc file và gắn vào email mới có unit test.

## 2026-11-27

### Phase 3b — Task 10 (AP-17, AP-18, AP-20, LV-08)

- AP-17: engine chuyển bước đang mở cho người nhận có tài khoản hoạt động, theo cấu hình của node và version của đơn. Người cũ mất quyền duyệt, người mới nhận thông báo. Lưu timeline và audit log.
- AP-18: hộp duyệt hỗ trợ chọn nhiều đơn. Duyệt hoặc từ chối chạy transaction riêng cho từng đơn và trả kết quả theo bước.
- AP-20: người tạo quản lý danh sách theo dõi ở form và trang chi tiết. Quyền theo dõi do workflow hoặc node cấp được giữ. Người theo dõi xem đơn và timeline, nhận thông báo thay đổi trạng thái.
- LV-08: đính kèm khi đơn là nháp hoặc bị trả lại. Endpoint multipart tối đa 10 MB mỗi file, dùng FilesService và MinIO. Người tạo, người được giao duyệt và người theo dõi mới có quyền tải. Giữ nguyên schema.
- Kiểm tra: typecheck đạt; lint 0 lỗi, 88 cảnh báo; 540 unit + 52 e2e đạt; audit strict 0 lỗi và 0 cảnh báo. Chrome trên DB và realm riêng đã kiểm tra tạo đơn có file, tải file bằng tài khoản theo dõi, gỡ quyền xem, chuyển tiếp và duyệt hàng loạt 2/2 đơn.

### Phase 3b — task 9: đơn vắng mặt, làm thêm, giải trình, đổi ca, thôi việc

Trạng thái: nhánh `feat/LV-17-request-types` (tách từ `feat/phase-2`). Item: LV-17 → LV-21, AT-22 đặt `done`.

- Năm loại đơn mới đăng ký vào engine phê duyệt như đơn nghỉ: vắng mặt (VM), làm thêm (LT), giải trình chấm công (GT), đổi ca (DC), thôi việc (TV). Mỗi loại kiểm tra dữ liệu, trùng đơn, kỳ công đã chốt và có trường điều kiện cho quy trình (số giờ, loại vắng mặt / làm thêm, số ngày báo trước...).
- Engine công (AT-22): vắng mặt việc công ty được tính là giờ làm, việc riêng bị trừ khỏi giờ làm, đi muộn / về sớm trong khoảng vắng mặt được tha; giờ giải trình được tính như log của đúng ngày công (ca đêm cũng vậy); giờ làm thêm được duyệt lưu ở cột mới `AttendanceDay.overtimeMinutes` (migration `20261127010000_request_attendance`), có cột "Giờ làm thêm" trên bảng chấm công và file Excel. Đổi ca ghi `ShiftAssignment`; thôi việc ghi ngày nghỉ việc vào hồ sơ. HR huỷ đơn đã duyệt thì trả lại như cũ.
- `GET /attendance-requests/options`: ca trong ngày, ngày lễ, giờ đã ghi nhận và danh sách ca cho các form.
- Web: năm form tĩnh nối API thật (lưu nháp, gửi duyệt, sửa đơn nháp / bị trả lại); trang chi tiết đơn hiện thông tin riêng của từng loại.

Kiểm tra: typecheck, lint 0 lỗi (88 cảnh báo), 552 unit + 47 e2e pass, `audit:features --strict` 0 lỗi. Thử API thật trên DB local: khanglm tạo và gửi đủ 5 loại, haianh duyệt, bảng công 24–26/11 tính lại đúng; tạm cấp `permission.requests.manage` cho nhóm quản lý để HR huỷ đơn đổi ca / thôi việc / làm thêm, lịch ca, ngày nghỉ việc và giờ làm thêm được trả lại (đã thu hồi quyền sau khi thử).

Chưa xong / quyết định cần chủ dự án xác nhận:
- Giao diện năm form chưa thử trên trình duyệt.
- Giờ làm thêm tính theo giờ được duyệt, chưa đối chiếu với giờ chấm thực tế.
- Đổi ca chỉ đổi ca của chính mình, chưa có đổi ca với đồng nghiệp.
- Đơn thôi việc chưa tạo checklist offboarding (làm cùng RC-15, Phase 7).

Dữ liệu thử để lại trên DB local (máy Mac): DB đã áp đủ migration Phase 2–3 (sao lưu trước ở `.tmp/db-backup/before-phase3b-20261127.dump`); quản lý trực tiếp của Lê Minh Khang = Nguyễn Hải Anh; ca CA2 "Ca chiều"; các đơn VM-2026-000003, GT-2026-000005 đã duyệt, DC-2026-000006, TV-2026-000007, LT-2026-000004 đã huỷ sau duyệt.

## 2026-11-26

### Phase 3a - Engine phê duyệt & nghỉ phép (đang làm)

Trạng thái: nhánh `feat/phase-2`, chưa push. Plan: `docs/plans/phase-3.md`. Thiết kế (đã duyệt cùng các đề xuất mục 13): `docs/design/approval-engine.md`.

- Engine phê duyệt: đơn chạy theo phiên bản quy trình cố định; chọn quy trình theo loại đơn / loại nghỉ, không khớp thì quản lý trực tiếp duyệt; sơ đồ kiểu 1Office (bước duyệt, điều kiện nhiều ô, thông báo, email); một người đủ hoặc tất cả cùng duyệt; người duyệt trùng người tạo thì bỏ qua, bước cuối thì lên cấp trên; không tìm được ai thì giao người quản trị quy trình và đánh dấu cần kiểm tra. Duyệt / từ chối / trả lại (bắt buộc lý do), rút, huỷ (đơn đã duyệt chỉ HR), khoá lạc quan, thông báo sau khi lưu.
- Quy trình: sửa sinh phiên bản mới, nhân bản, bật / tắt có kiểm tra sơ đồ, lọc HTML node thông báo / email phía server (API; giao diện sửa quy trình còn thiếu).
- Nghỉ phép: loại nghỉ theo Bộ luật Lao động (HR sửa được), quỹ phép dạng sổ cái, cộng 1/12 mỗi tháng + 1 ngày mỗi 5 năm thâm niên, phép tồn chuyển năm và hết hạn 31/03; số ngày nghỉ tính theo lịch ca (nửa ngày, theo giờ); chặn trùng ngày, vượt quỹ, kỳ công đã chốt, thử việc.
- Bảng công (AT-22): duyệt đơn nghỉ ghi điều chỉnh theo ngày, ngày nghỉ cả ngày có trạng thái "Nghỉ phép" (ký hiệu P), công nghỉ có lương vào paidLeaveUnits; sửa tay của HR vẫn thắng và "Bỏ sửa tay" không còn xoá nghỉ phép.
- Giao diện phân hệ Đơn từ: danh sách theo hộp, form nghỉ có xem trước, trang chi tiết với các bước và lịch sử, trang Quỹ phép, Cài đặt → Loại nghỉ.

Kiểm tra: typecheck, lint 0 lỗi, audit strict 0 lỗi, 522 unit + 47 e2e pass. Thử thật trên DB local: khanglm tạo đơn → haianh duyệt → quỹ phép trừ, bảng công 25/11 ghi nghỉ phép, khanglm nhận thông báo (tiêu chí hoàn thành của roadmap).

Dữ liệu thử để lại trên DB local: quản lý trực tiếp của Lê Minh Khang đặt là Nguyễn Hải Anh; đơn NP-2026-000003, NP-2026-000004 đã duyệt. Sao lưu trước migration: `.tmp/db-backup/before-phase3-20261126.dump`.

Bổ sung 2026-11-27 (đóng 3a):

- Giao diện quy trình duyệt: mở quy trình có sẵn trong màn thiết kế để sửa (lưu sơ đồ đổi thì sinh phiên bản mới, thanh phiên bản cho biết mỗi phiên bản có bao nhiêu đơn), Kích hoạt / Tạm dừng / Nhân bản ngay trên danh sách; bước duyệt có thêm "Một người duyệt là đủ / Tất cả cùng duyệt", xử lý khi người duyệt trùng người tạo, cho phép trả lại.
- Lỗi quan trọng đã sửa: màn thiết kế lưu cấu hình node dưới `config` và ô điều kiện dưới `conditions`, engine không đọc được nên quy trình tạo từ giao diện không bao giờ kích hoạt được. Server giờ nhận cả hai dạng và lưu một dạng chuẩn.
- Thử tay toàn bộ trên DB local: admin tạo quy trình "Duyệt đơn nghỉ qua HCNS", nhân bản, sửa bản sao thành "Duyệt phép năm" (phiên bản 2), tạm dừng bản gốc; Cài đặt loại nghỉ (thêm, xoá, từ chối xoá loại đã dùng); Quỹ phép nhân sự + điều chỉnh. khanglm lưu nháp → sửa → gửi (engine chọn đúng quy trình phép năm v2, giao trưởng phòng HCNS) → rút → gửi lại; haianh trả lại (bắt buộc lý do); khanglm huỷ. Quỹ phép giữ chỗ và nhả đúng sau mỗi bước.
- Dữ liệu thử thêm trên DB local: 2 quy trình (NP-HCNS tạm dừng, NP-NAM hoạt động), đơn NP-2026-000005 đã huỷ, Khang được điều chỉnh +1 ngày phép.

Tiếp theo: Phase 3b (đơn vắng mặt, làm thêm, giải trình, đổi ca, thôi việc; chuyển tiếp, duyệt hàng loạt, uỷ quyền, quá hạn).

### Phase 2 - chạy gate đóng phase

- Quy tắc chấm công riêng cho GPS và Wifi như 1Office (DV-06, AT-13, AT-14): mỗi cách chấm có cài đặt riêng cho chấm ngày không có ca, chỉ thiết bị đã duyệt, chụp ảnh và kiểm tra theo đối tượng áp dụng. Công tắc cũ được migration `20261026020000_check_in_rules_per_method` chép sang cả hai. Ca làm việc có mục Địa điểm chấm công. Số ngày liên tiếp không cần chấm mặc định là 2 (AT-28).
- Gate: typecheck pass, 339 unit + 45 e2e pass, lint 0 lỗi, build pass, `audit:features --strict` 0 lỗi. Toàn bộ 33 item của Phase 2 đã `done`.
- Chưa xong: task 24 (nạp một tháng log thật, so với bảng HR tính tay) và test tay các luồng chính. Migration mới chưa áp vào DB local vì Docker đang tắt.

Tiếp theo: làm task 24 cùng HR → đóng Phase 2, merge `feat/phase-2` vào `main` → viết `docs/design/approval-engine.md` cho Phase 3.

## 2026-10-22

### Phase 2 - Ca làm việc & engine tính công (đang làm)

Trạng thái: nhánh `feat/phase-2`, chưa push. Plan: `docs/plans/phase-2.md`. Thiết kế: `docs/design/attendance-engine.md`; hành vi 1Office đối chiếu: `docs/design/1office-attendance-reference.md`.

- Xong: danh mục ca + chính sách chấm công (AT-05, AT-06), ngày lễ / làm bù (AT-10), lịch ca tuần (AT-07), engine tính công lưu vào `AttendanceDay` (AT-11).
- Đối chiếu 1Office (chỉ xem): ngưỡng muộn/sớm mặc định đổi về 0; thêm AT-25 → AT-30 (công chuẩn, cài đặt kiểu 1Office, tự nhận ca, mẫu bảng chấm công, công thức tuỳ biến ở Phase 5, ca nhiều khoảng ở Phase 9).
- Xếp ca hàng loạt (AT-08): một ca theo thứ hoặc mẫu lặp N ngày cho người / phòng ban, xem trước rồi mới lưu; lịch ca xem theo tháng như 1Office.
- Lịch ca của tôi (AT-09): bảng công cá nhân hiện ca từng ngày, ngày lễ, công chuẩn theo lịch ca; chi tiết ngày có thông tin ca.
- Tính lại công (AT-12): tự tính lại khi đổi lịch ca, ngày lễ, chính sách, ca; HR tính lại thủ công và theo dõi lịch sử ở Cài đặt → Tính lại công. Worker dev giờ tự khởi động lại khi bất kỳ file build nào đổi.
- Công đọc từ kết quả engine (task 10): `/attendance` có phân trang, lọc, phạm vi dữ liệu; bảng công cá nhân hiện giờ làm, V khi vi phạm, phút muộn/sớm, số công; dashboard HCNS dùng trạng thái mới. Bỏ bảng cũ `AttendanceRecord`.
- Phân hệ Công tổ chức như 1Office: tab Bảng công cá nhân (mọi người), Phân ca và Cài đặt (theo quyền HCNS); Phân ca chuyển từ `/hcns/shift-schedule` về `/user/attendance/shift-schedule` (link cũ tự chuyển), bỏ mục Dashboard HCNS khỏi menu. HCNS chỉ là nhóm quyền, không phải khu riêng.
- Bảng chấm công tháng (AT-16) và sửa công tay (AT-15) ở Công → Bảng chấm công: ô giờ / công kèm V, S; cột tổng như 1Office; bấm ô xem log, kết quả, lịch sử sửa và sửa công (bắt buộc lý do, bỏ sửa tay).
- Chốt / mở chốt kỳ công (AT-17) trên bảng chấm công: kỳ đã chốt không sửa công, không xếp ca, tính lại bỏ qua; mở chốt bắt buộc lý do; đóng dấu kỳ lương trùng tháng.
- Nhân viên xác nhận công (AT-24): HR mở xác nhận trên bảng chấm công, nhân viên xác nhận hoặc phản hồi trên bảng công cá nhân, HR ghi cách xử lý. Xuất bảng chấm công ra Excel (AT-18): bảng tháng + chi tiết ngày.
- Máy chấm công (AT-19/20/21) ở Công → Máy chấm công: danh sách máy (thêm, sửa, gán địa điểm, bật / tắt; máy tắt thì đồng bộ bị từ chối, máy đã có log chỉ tắt không xoá), lỗi đồng bộ (gán mã chấm công lạ cho đúng nhân sự thì các lượt chấm bị từ chối được nhập lại và tính lại công; lỗi khác bỏ qua kèm lý do), dữ liệu chấm công gốc lọc theo ngày, máy, người.
- Cài đặt chấm công chuyển vào phân hệ Công như 1Office: Công → Cài đặt (Ca làm việc, Chấm công GPS/Wifi, Ngày nghỉ lễ, Quy trình duyệt; Cài đặt đối tượng → Chấm công gồm cả quy tắc GPS / Wifi, thiết bị đã xác thực, chụp ảnh). Bảng chấm công có thêm nút Tính toán, Lịch sử, Công chuẩn. Cài đặt Nhân sự không còn mục chấm công; đường dẫn cũ tự chuyển.
- Tự động nhận ca theo giờ chấm (AT-29): ca bật Tự động nhận biết theo phòng ban, vị trí được chọn cho ngày chưa xếp ca nếu giờ chấm khớp hơn ca mặc định; ô bảng công hiện ca đã nhận.
- Cài đặt chung kiểu 1Office (AT-28) trong Chính sách chấm công: tính muộn / sớm theo phút (mặc định, bỏ qua giây) hoặc theo giây; tách giờ ca đêm qua ngày; ca trực nhiều ngày chỉ cần chấm vào ngày đầu, ra ngày cuối; giới hạn sửa phân ca và xếp ca trước.
- Ảnh khi chấm công (AT-14): HR bật Chụp ảnh khi chấm công; nhân viên chụp bằng camera rồi mới chấm được, HR xem ảnh trong chi tiết ngày và log chấm công.
- Chấm công trên web (AT-13, DV-06): nút Chấm công vào / ra trên bảng công cá nhân, kiểm tra thiết bị đã duyệt và vị trí (GPS hoặc mạng văn phòng), báo rõ lý do khi bị từ chối; lượt chấm vào log gốc và tính lại công ngay. HR thấy nguồn Web, thiết bị, điểm chấm ở log và chi tiết ngày; bật / tắt yêu cầu thiết bị đã duyệt ở Xác thực thiết bị.
- Nhân viên tự đăng ký thiết bị (DV-05): khung Thiết bị chấm công trên bảng công cá nhân, gửi yêu cầu cho HR duyệt, xem và rút yêu cầu; HR lọc thêm thiết bị Web.
- Điểm chấm công hợp lệ (DV-07) ở Cài đặt → Chấm công GPS/Wifi: điểm GPS chọn trên bản đồ kèm bán kính, mạng văn phòng theo dải IP, wifi theo SSID / BSSID (cho app); chuẩn bị cho chấm công trên web.
- Công chuẩn theo nhóm (AT-25) ở Cài đặt → Công chuẩn: mỗi nhóm phòng ban × vị trí chọn số ngày trong tháng trừ Chủ nhật (có điều chỉnh), số cố định hoặc theo lịch ca; áp dụng từ một tháng, không đổi được kỳ đã chốt. Bảng chấm công, file Excel và bảng công cá nhân dùng số này.
- Nhắc quên chấm công (AT-23): mỗi sáng (giờ đặt trong Chính sách chấm công, mặc định 08:30) người ngày hôm qua thiếu giờ vào / ra nhận thông báo; mỗi ngày một lần, không nhắc ngày nghỉ, lễ, tháng đã chốt; HR gửi tay được. Lưu chính sách không còn tính lại công khi quy tắc tính công không đổi.
- Đồng bộ máy chấm công đọc giờ không kèm múi giờ theo giờ công ty (không theo giờ máy chủ) và tính lại ngay các ngày bị ảnh hưởng, gồm ngày trước đó cho ca đêm. Tính lại toàn bộ: `npm run attendance:recalculate -- [--from] [--to]` (chạy lại không đổi gì nếu dữ liệu không đổi).

Kiểm tra: 304 unit + 45 e2e pass, audit pass. Thử thật: đồng bộ 08:10–17:05 → muộn 10 phút, 0,98 công.

Tiếp theo: (đã xong các mục máy chấm công, lỗi đồng bộ, log gốc, nhắc quên chấm — xem entry 2026-11-26).

## 2026-10-21

### Phase 1 (roadmap mới) - Hạ tầng dùng chung

Trạng thái: Đã triển khai và kiểm tra trên nhánh `feat/phase-1`, chưa merge vào `main`. Plan chi tiết và kết quả từng task: `docs/plans/phase-1.md`. Thiết kế: `docs/design/data-scope.md`, `file-storage.md`, `notification.md`, `import-export.md`.

Toàn bộ 39 item của phase đã `done` (CORE-10 → CORE-20, CORE-25, AU-10 → AU-20, AU-24, AU-25, NT-04, NT-05). Hai phần tách sang Phase 9: CORE-27 (chuyển list API cũ sang phân trang chuẩn), CORE-28 (quét virus file).

- Phạm vi dữ liệu theo quyền (CORE-15, AU-10): bản thân / phòng ban / phòng ban & cấp dưới / chi nhánh / toàn công ty, áp ở service; quyền riêng từng người cấp thêm / thu hồi / đổi phạm vi (AU-11); xem quyền hiệu lực kèm nguồn (AU-12).
- Chuẩn phân trang/lọc (CORE-10); audit log cho mọi mutation + trang Nhật ký hệ thống (CORE-13, CORE-14).
- File MinIO presign/tải có kiểm quyền, giới hạn loại/dung lượng, dọn upload treo (CORE-11, CORE-12).
- BullMQ + worker riêng (CORE-16), thông báo in-app/email (NT-05), WebSocket + chuông thông báo realtime (CORE-17, NT-04).
- Import/Export Excel dùng chung (CORE-18, CORE-19).
- Tài khoản: đổi / quên / admin đặt lại mật khẩu, mật khẩu tạm lần đầu (AU-13 → AU-15, AU-25); phiên đăng nhập, buộc đăng xuất có hiệu lực ngay, lịch sử đăng nhập do Helios tự ghi (AU-16, AU-17, AU-20); bảo mật 2 lớp bằng app xác thực + email, áp ở API (AU-18); chính sách phiên: tự đăng xuất khi không hoạt động, giới hạn số phiên (AU-19); chặn user Keycloak chưa gắn tài khoản (AU-24).
- Sửa lỗi hydration trên mọi trang (CORE-25).

Kiểm tra:

- `npm run test`: 152 unit + 45 e2e pass. `npm run lint`: pass (89 cảnh báo cũ, không tăng). `npm run audit:features -- --strict`: pass. Typecheck API pass.
- `npm run build` (web 63 trang + API) và `npm run typecheck`: pass, chạy sau khi dừng dev server (build xoá `dist/` mà dev đang dùng; typecheck web cần `.next/types` do build sinh lại).
- Chạy thật trên dev stack (Postgres, Keycloak, Redis, MinIO) + trình duyệt (Playwright) cho từng task, chi tiết trong plan. Ba tiêu chí của roadmap: user cấp phòng ban chỉ thấy nhân sự phòng mình qua `GET /employees`; upload → MinIO → tải về có kiểm quyền; sự kiện mẫu sinh thông báo realtime tới đúng người.

Chưa xong / ghi nhận:

- Máy dev thiếu bộ nhớ ảo (commit gần chạm 31,7 GB) là nguyên nhân API dev bị tắt nhiều lần trong ngày; giải phóng bộ nhớ hoặc tăng pagefile.
- Gửi email thật (quên mật khẩu, mã 2FA qua email) chưa thử vì máy dev chưa cấu hình SMTP.
- "Xem bảng lương công ty" đòi xác thực lại 2FA mới có ở API; giao diện lương chưa nối API nên làm cùng Phase 5.
- Lịch sử đăng nhập và giới hạn phiên cần `WEB_SERVICE_TOKEN` (đã thêm vào `.env.example`).

Tiếp theo: Phase 2 - Ca làm việc & engine tính công. Cần viết trước `docs/design/attendance-engine.md` và lấy xác nhận quy tắc tính công của HR (muộn/sớm, ca qua đêm, nghỉ giữa ca, ngày lễ, thiếu log) trước khi code; chuẩn bị một tháng dữ liệu chấm công thật để đối chiếu.

## 2026-10-20

### Phase 0 (roadmap mới) - Vá bảo mật & chuẩn hoá repo

Trạng thái: Đã triển khai và kiểm tra trên nhánh `feat/phase-0`, chưa merge vào `main`

Từ mốc này, phạm vi và tiến độ theo dõi bằng `docs/backlog.yaml` (mã chức năng) và `docs/roadmap.md` (thứ tự phase). Plan chi tiết: `docs/plans/phase-0.md`.

- AP-09: node gửi thông báo / email trong sơ đồ quy trình duyệt (rich editor Mantine/Tiptap, CSS Mantine nạp dạng layer chỉ ở editor).
- CORE-01/02: mọi route API bắt buộc đăng nhập (`JwtAuthGuard` toàn cục, `@Public` cho ngoại lệ). Gắn quyền cho payroll, approvals, leave-requests; posts/announcements/notifications cần đăng nhập. Token hỏng trả 401 thay vì 500; không tới được Keycloak trả 503. WebSocket bị từ chối tới CORE-17.
- CORE-03: proxy web bảo vệ mọi trang trừ `/login`, `/api/*`, file tĩnh.
- CORE-04: helmet; rate limit theo token (không theo IP vì web SSR dùng chung IP), chạy trước xác thực.
- CORE-05: giữ một bộ hồ sơ nhân sự `/apps/personnel-profile-profile`; `/admin/hr/employees` redirect; hộp thoại sửa hồ sơ + liên kết tài khoản chuyển sang bộ này.
- CORE-06: dashboard không còn thay dữ liệu giả khi API lỗi; sinh nhật hiện trạng thái rỗng tới HR-31.
- CORE-07: ESLint 9 (nợ cũ 89 cảnh báo, chặn tăng — CORE-26).
- CORE-08: GitHub Actions CI. CORE-09: `.gitattributes` (LF).

Kiểm tra:

- `npm run typecheck`, `npm run lint`, `npm run test` (11 unit + 17 e2e), `npm run audit:features -- --strict`, `npm run build`: Pass trên máy local.
- Chạy thật với Postgres/Keycloak Docker: admin truy cập đủ route; user thường bị 403 ở lương/phê duyệt/đơn từ; không token → 401; token máy chấm công qua guard.
- Trình duyệt (Playwright): trang chưa đăng nhập về `/login`; route bộ A cũ redirect; sửa hồ sơ ở bộ B lưu được; dashboard hiện trạng thái rỗng.

Chưa xong / ghi nhận:

- CI chưa chạy trên GitHub (chưa push).
- DB local seed cũ: user Keycloak `dungdd` không có tài khoản Helios → mọi API trả 401 (AU-24). Đăng nhập tạm bằng `admin`.
- Lỗi hydration trên mọi trang (CORE-25); nút sửa hồ sơ cần ghim cột (HR-36).

Tiếp theo: Phase 1 - Hạ tầng dùng chung. Cần viết trước `docs/design/data-scope.md`, `docs/design/notification.md`, `docs/design/file-storage.md`.

## 2026-07-11

### Phase 3 - Employee Directory Baseline

Trạng thái: Đã triển khai và kiểm tra

- Thêm trường hồ sơ nhân sự vào `Employee`: ngày chính thức, loại nhân sự, avatar, mã chấm công, hình thức chấm công, bảng lương, công chuẩn.
- Thêm API sửa hồ sơ:
  - `PATCH /api/v1/employees/:id`
  - `PATCH /api/v1/employees/:id/account`
- Thêm validation phòng ban/quản lý:
  - Phòng ban gán cho nhân sự phải active.
  - Manager phải là nhân sự active.
  - Chặn self-manager và reporting cycle.
- Thêm trang `/admin/hr/employees`:
  - Bảng danh sách hồ sơ nhân sự.
  - Modal sửa hồ sơ.
  - Link/unlink account.
  - Đường dẫn tạo hồ sơ mới.
- Cập nhật `/admin/hr/employees/new` để gửi avatar và revalidate danh sách hồ sơ.
- Cập nhật `docs/feature-map.md` và `docs/implementation-plan.md` để Phase 3 phân tách rõ HR master data với Phase 4 profile.

Kiểm tra:

- `npm run prisma:generate -w apps/api`: Pass
- `npm run db:migrate -w apps/api`: timeout do Prisma migrate dev treo, nhưng `npm exec -w apps/api prisma migrate status` báo database schema up to date.
- `npm run db:seed -w apps/api`: Pass
- `npm run typecheck -w apps/api`: Pass
- `npm run typecheck -w apps/web`: Pass
- `npm run build -w apps/api`: Pass
- `npm run build -w apps/web`: Pass, route `/admin/hr/employees` build OK.
- `npm run test -w apps/api`: Pass, 3 suites / 11 tests.
- `npm run test -w apps/web`: Không có script `test` trong workspace web.

Tiếp theo:

1. Phase 4: nối current user/profile thật từ `auth/me` + Employee thay vì `currentUser` mock.
2. Dùng reporting line từ Phase 3 cho approval workflow ở Phase 5.

## 2026-07-10

### Admin Settings UI

Trạng thái: Đã push lên `origin/main`

- Commit: `cc2e04f feat: add admin settings management`
- Đã thêm khu vực quản trị kiểu 1Office cho tài khoản Admin.
- Đã có các trang:
  - `/admin/settings`
  - `/admin/settings/accounts`
  - `/admin/settings/accounts/device-auth`
  - `/admin/settings/accounts/groups`
  - `/admin/settings/accounts/permissions`
  - `/admin/settings/org-chart`
  - `/admin/settings/positions-titles`
  - `/admin/settings/intranet`
  - `/admin/settings/company-info`
  - `/admin/settings/smtp`
- Đã chỉnh nhiều lỗi UI theo phản hồi: tab, card, badge, alignment bảng tài khoản, matrix quyền, layout card admin settings.

Kiểm tra:

- `npm run typecheck`: Pass
- `npm run test`: Pass
- `npm run build`: Pass

### Account + HRM Database Foundation

Trạng thái: Đã triển khai và kiểm tra

- Thêm Prisma runtime dùng PostgreSQL adapter.
- Thêm migration đầu tiên tại `apps/api/prisma/migrations/20260710174000_init/migration.sql`.
- Thêm seed dữ liệu tại `apps/api/prisma/seed.ts`.
- Thêm scripts:
  - `npm run db:migrate`
  - `npm run db:seed`
- Chuyển các API sau từ mock data sang database:
  - Account summary/list/detail/groups/licenses/permissions
  - Employees/list/detail/departments/contracts/org chart
  - Attendance list/summary
  - Leave requests
  - Payroll cycles
- Thêm mutation tài khoản và nhóm quyền:
  - `POST /api/v1/account-access/accounts`
  - `PATCH /api/v1/account-access/accounts/:id`
  - `POST /api/v1/account-access/accounts/:id/activate`
  - `POST /api/v1/account-access/accounts/:id/close`
  - `POST /api/v1/account-access/groups`
  - `PATCH /api/v1/account-access/groups/:id`
- Thêm audit log tối thiểu cho mutation Account và Permission Group.
- Tạo `.env` local bị git ignore để máy hiện tại chạy được với Postgres local.

Kiểm tra:

- `npm run db:seed -w apps/api`: Pass
- `npm run typecheck`: Pass
- `npm run test`: Pass
- `npm run build`: Pass
- Runtime API build output đọc DB thật: Pass
  - Accounts: 5
  - Active accounts: 3
  - Employees: 3

Ghi chú môi trường:

- Docker CLI không có trong máy hiện tại.
- Postgres local hiện dùng credential trong `.env` local, không commit lên git.
- `.env.example` đã chỉnh về credential khớp `docker-compose`.

### Admin Login Thật

Trạng thái: Chưa xong

- DB đã có tài khoản admin seed, nhưng chưa đăng nhập thật được.
- Chưa có password/session/token thật.
- Chưa nối login frontend với Keycloak/JWT.
- API chưa có AuthGuard để verify bearer token.
- Route admin chưa chặn theo `adminRole`.

Tiếp theo:

1. Thêm AuthModule, JWT/Keycloak guard và current user context.
2. Map user đăng nhập về `UserAccount`.
3. Bảo vệ route admin theo `adminRole`.
4. Làm CRUD hồ sơ nhân sự, phòng ban, vị trí/chức vụ.

### Account Settings API Wiring

Trạng thái: Đã triển khai và kiểm tra

- Nối trang `/admin/settings/accounts` với API DB thật qua `NEXT_PUBLIC_API_BASE_URL`.
- Thêm adapter frontend tại `apps/web/lib/account-access-api.ts` để lấy:
  - `GET /api/v1/account-access/summary`
  - `GET /api/v1/account-access/accounts`
  - `GET /api/v1/account-access/groups`
  - `GET /api/v1/account-access/licenses`
  - `GET /api/v1/account-access/permissions`
- Chuyển `AccountAccessBoard` khỏi dữ liệu mock trực tiếp, nhận dữ liệu account/group/license/permission từ API.
- Thêm server actions frontend để gọi:
  - `POST /api/v1/account-access/accounts/:id/activate`
  - `POST /api/v1/account-access/accounts/:id/close`
- Thêm trạng thái cảnh báo khi Account API chưa chạy, tránh nhầm dữ liệu mock là dữ liệu thật.
- Route `/admin/settings/accounts` hiện là dynamic server-rendered route để đọc dữ liệu mới theo request.
- API runtime đã load thêm `.env` ở root repo để đồng bộ với seed/database scripts.

Kiểm tra:

- `npm run typecheck`: Pass
- `npm run test`: Pass
- `npm run build`: Pass
- Dev server:
  - Web `http://localhost:3000/admin/settings/accounts`: HTTP 200
  - Tạo database local `helios_office` từ `DATABASE_URL` trong `.env`.
  - `npm run db:migrate`: Pass
  - `npm run db:seed`: Pass
  - API `GET /api/v1/account-access/summary`: Pass, trả 5 tài khoản, 3 active, 1 pending, 1 closed.
  - Trang account không còn hiển thị cảnh báo mất kết nối API.

Tiếp theo:

1. Hoàn thiện mutation cấp/sửa tài khoản bằng form/modal.
2. Thêm AuthModule, JWT/Keycloak guard và current user context.
3. Bảo vệ route admin theo `adminRole`.

### Auth Foundation

Trạng thái: Đã triển khai nền tảng, chưa bật chặn admin routes

- Thêm dependency `jose` cho API để verify JWT/JWKS từ Keycloak.
- Thêm `AuthModule` với:
  - `AuthService`
  - `JwtAuthGuard`
  - `AdminRoleGuard`
  - `CurrentUser` decorator
  - `GET /api/v1/auth/me`
- `AuthService` verify bearer token theo `KEYCLOAK_ISSUER`, hỗ trợ `JWT_AUDIENCE` nếu cấu hình.
- Resolve user đăng nhập về `UserAccount` bằng `keycloakUserId` hoặc `email`.
- Chưa gắn guard vào các route admin/account để tránh khóa UI hiện tại trước khi frontend login có token thật.

Kiểm tra:

- `npm run typecheck`: Pass
- `npm run test`: Pass
- `npm run build`: Pass
- Runtime:
  - `GET /api/v1/auth/me` không token: 401 Unauthorized
  - `GET /api/v1/account-access/summary`: Pass
  - `/admin/settings/accounts`: HTTP 200, không còn cảnh báo API

Tiếp theo:

1. Nối login frontend với Keycloak để lấy access token.
2. Gửi bearer token từ web server actions/API client.
3. Gắn `JwtAuthGuard` + `AdminRoleGuard` vào các mutation và admin route nhạy cảm.

### Account Responsive Fix

Trạng thái: Đã sửa và kiểm tra

- Sửa bottom nav mobile của `UserFrame` để bám theo viewport, không bị kéo rộng theo nội dung trang có bảng ngang.
- Giữ bảng tài khoản `/admin/settings/accounts` là bảng thật trên mobile, cuộn ngang trong `.account-table-shell`, đồng bộ cách responsive với các bảng admin khác.
- Bỏ layout card mobile cho account table vì gây lệch cấu trúc và khó đối chiếu cột.
- Đặt `min-width` cho bảng tài khoản và khóa overflow ở panel cha để nội dung rộng không đẩy toàn bộ page/nav.

Kiểm tra:

- Mobile viewport 360px: bottom nav nằm trong màn hình, không tràn ngang.
- Mobile viewport 360px: bảng tài khoản cuộn ngang trong vùng bảng, không vỡ thành card.
- `npm run typecheck -w apps/web`: Pass

### Web Auth Flow

Trạng thái: Đã triển khai luồng login/logout/session, đã guard mutation account-admin

- Thêm helper web đọc `.env` root repo khi chạy trong workspace.
- Thêm OIDC Authorization Code + PKCE cho web:
  - `POST /api/auth/login`
  - `GET /api/auth/login`
  - `GET /api/auth/callback`
  - `GET|POST /api/auth/logout`
  - `GET /api/auth/session`
- Trang `/login` submit vào `/api/auth/login`, redirect sang Keycloak theo `KEYCLOAK_ISSUER` và `KEYCLOAK_CLIENT_ID`.
- Callback exchange `code` lấy token từ Keycloak, lưu access/refresh/id token vào cookie `httpOnly`.
- Logout clear cookie local và redirect sang Keycloak logout endpoint.
- Web account API client tự gắn `Authorization: Bearer <access_token>` khi session cookie tồn tại.
- Profile menu đã trỏ "Đăng xuất" vào route logout thật.
- Gắn `JwtAuthGuard` + `AdminRoleGuard` cho các mutation nhạy cảm trong `account-access`:
  - `POST /api/v1/account-access/accounts`
  - `PATCH /api/v1/account-access/accounts/:id`
  - `POST /api/v1/account-access/accounts/:id/activate`
  - `POST /api/v1/account-access/accounts/:id/close`
  - `POST /api/v1/account-access/groups`
  - `PATCH /api/v1/account-access/groups/:id`
- Tạm thời chưa khóa các GET `account-access` và page admin để tránh làm mất dữ liệu đọc trước khi test xong mapping Keycloak user -> `UserAccount`.

Kiểm tra:

- `POST /api/auth/login`: 303 sang Keycloak auth URL, có cookie `state`, `pkce_verifier`, `redirect`.
- `GET /api/auth/session` khi chưa login: `{ authenticated: false, user: null }`.
- `GET /api/auth/logout`: 303 sang Keycloak logout URL và clear cookie session.
- `GET /api/v1/auth/me` không token: 401 Unauthorized.
- `GET /api/v1/account-access/summary` không token: 200 OK.
- `POST /api/v1/account-access/accounts/:id/activate` không token: 401 Unauthorized.
- `npm run typecheck`: Pass
- `npm run test`: Pass
- `npm run build`: Pass

Tiếp theo:

1. Test end-to-end login với Keycloak thật và đảm bảo user admin seed map đúng theo `keycloakUserId` hoặc email.
2. Sau khi E2E login ổn, cân nhắc khóa tiếp các GET admin bằng `JwtAuthGuard` + `AdminRoleGuard` hoặc middleware web.
3. Kiểm thử mutation tạo/sửa tài khoản bằng admin token thật sau khi Keycloak local chạy.

### Account Create/Edit Dialog

Trạng thái: Đã triển khai, mutation yêu cầu admin token

- Thêm client dialog cho `/admin/settings/accounts`:
  - Nút `Cấp tài khoản` mở form tạo tài khoản.
  - Icon bút chì từng dòng mở form sửa tài khoản.
- Form hỗ trợ các trường chính:
  - Họ tên
  - Email
  - Quyền admin/user
  - License
  - Nhóm quyền
  - Trạng thái
  - Quyền cá nhân
  - Ghi chú quyền riêng
- Thêm server actions:
  - `createAccountAction`
  - `updateAccountAction`
- Thêm web API client mutation:
  - `POST /api/v1/account-access/accounts`
  - `PATCH /api/v1/account-access/accounts/:id`
- Dialog dùng server action và `revalidatePath("/admin/settings/accounts")` sau khi lưu.
- Lỗi 401/403 từ account API được hiển thị bằng thông báo tiếng Việt thay vì message kỹ thuật.
- Sửa HTML row actions từ `span` sang `div` vì bên trong có `dialog`.

Kiểm tra:

- Keycloak local `http://localhost:8080/realms/helios-office/.well-known/openid-configuration`: chưa truy cập được trong môi trường hiện tại.
- API dev server đã bật lại ở `http://localhost:4000`.
- `GET /api/v1/account-access/summary`: 200 OK.
- `/admin/settings/accounts`: 200 OK.
- Mobile screenshot 390px: bottom nav nằm trong viewport, bảng cuộn ngang trong table shell.
- `npm run typecheck`: Pass
- `npm run test`: Pass
- `npm run build`: Pass

Tiếp theo:

1. Bật Keycloak local, đăng nhập thử admin và xác nhận mutation tạo/sửa chạy với bearer token thật.
2. Sau khi E2E auth ổn, khóa tiếp các GET admin hoặc thêm middleware web bảo vệ `/admin`.
3. Làm create/edit dialog tương tự cho `PermissionGroup`.

### 1Office Account Provisioning Flow

Trạng thái: Đã điều chỉnh theo luồng trang riêng HSNS + modal thao tác nhanh

- Điều chỉnh theo hành vi 1Office:
  - Tạo mới người dùng/tài khoản đi qua trang riêng tạo Hồ sơ nhân sự.
  - Modal chỉ dùng cho chỉnh nhanh tài khoản/quyền/trạng thái tài khoản đã có.
- Đổi nút `Cấp tài khoản` trong bảng tài khoản sang link `/admin/hr/employees/new`.
- Thêm trang `/admin/hr/employees/new` với form nhiều nhóm thông tin:
  - Thông tin định danh & vị trí
  - Thông tin tài khoản
  - Cấu hình tài khoản & quyền hạn
  - Cấu hình chấm công & lương
- Thêm API frontend lấy dữ liệu tạo HSNS:
  - Phòng ban
  - Nhân sự quản lý trực tiếp
  - Nhóm quyền
  - License
- Thêm server action `createEmployeeProfileAction`.
- Thêm backend `POST /api/v1/employees`:
  - Tạo `Employee`.
  - Nếu bật `createAccount`, tạo `UserAccount` và liên kết với `Employee`.
  - Guard bằng `JwtAuthGuard` + `AdminRoleGuard`.
  - Ghi audit `employee.create`.
  - Trả 409 nếu trùng mã nhân sự, username hoặc email tài khoản.
- Dọn modal account editor để chỉ còn vai trò sửa nhanh.
- Sửa CSS trang tạo HSNS và account dialog dùng nền trắng đúng token admin panel.
- Đồng bộ design system cho form cấp tài khoản:
  - Dropdown dùng lại pattern `LeaveFormSelect` của luồng làm đơn, có hidden value để server action vẫn nhận đúng dữ liệu.
  - Date picker ngày vào làm/ngày chính thức dùng popover lịch cùng tinh thần bộ chọn tháng ở trang công.
  - Dropdown/date picker tự đổi hướng mở lên khi gần đáy viewport mobile để không bị cắt hoặc tràn màn hình.
- Chuẩn hóa bộ form controls dùng chung:
  - Thêm `apps/web/components/ui/form-controls.tsx` gồm `FormSelect`, `FormDatePicker`, `FormCheckbox`, `FormSwitch`.
  - `LeaveFormSelect` cũ chuyển thành alias để các trang đơn từ dùng chung một lõi component.
  - Trang tạo HSNS, modal sửa tài khoản và checkbox ghi nhớ đăng nhập đều dùng component chung thay vì native/default control riêng lẻ.
  - CSS checkbox/switch được gom về `.form-checkbox` và `.form-switch`, các màn chỉ giữ selector layout theo ngữ cảnh.

Kiểm tra:

- `/admin/hr/employees/new`: 200 OK.
- `/admin/settings/accounts`: 200 OK.
- `GET /api/v1/account-access/summary`: 200 OK.
- `POST /api/v1/employees` không token: 401 Unauthorized.
- Mobile screenshot 390px: trang tạo HSNS không tràn ngang, bottom nav nằm trong viewport.
- Chrome CDP mobile 390px:
  - Dropdown thấp trong form mở `is-above`, nằm trong viewport.
  - Date picker mở `is-above`, nằm trong viewport.
  - Switch/checkbox shared controls hiển thị đúng kích thước, action bar mobile vẫn nằm một hàng.
- `npm run typecheck`: Pass
- `npm run test`: Pass
- `npm run build`: Pass

Tiếp theo:

1. Bật Keycloak local để test submit tạo HSNS + tài khoản bằng admin token thật.
2. Tích hợp tạo user thật trên Keycloak thay cho `local-<username>` khi provisioning account.
3. Bổ sung lưu trữ các trường bổ trợ chưa có schema riêng như phone, attendance mode, payroll template nếu cần vận hành thật.

### Auth E2E + Keycloak Provisioning

Trạng thái: Đã bật Keycloak runtime, bootstrap realm/client/user seed, đăng nhập app và kiểm thử provisioning E2E thành công.

- Thêm `KeycloakAdminService` trong API:
  - Lấy admin token qua realm `master` / client `admin-cli`.
  - Tạo hoặc đồng bộ user Keycloak khi tạo tài khoản.
  - Set mật khẩu tạm nếu form gửi `initialPassword`.
  - Gán realm role `system_admin` hoặc `user`.
  - Đồng bộ enabled theo trạng thái tài khoản: chỉ `active` mới login được.
- Đổi `POST /api/v1/employees`:
  - Khi bật `createAccount`, API tạo user Keycloak trước.
  - DB lưu `UserAccount.keycloakUserId` bằng ID thật từ Keycloak thay vì `local-*`.
- Đổi account mutation:
  - `POST /account-access/accounts` tạo user Keycloak và lưu ID thật.
  - `PATCH /account-access/accounts/:id`, activate, close đồng bộ email/tên/role/enabled sang Keycloak.
  - Nếu account seed cũ còn `local-*`, lần update sẽ provision user Keycloak và thay lại ID thật.
- Siết `GET /api/v1/auth/me`:
  - Token Keycloak phải map được vào `UserAccount`.
  - Account phải đang `active`.
- Thêm script `npm run keycloak:bootstrap`:
  - Tạo realm/client/roles seed users.
  - Đồng bộ DB `keycloakUserId` theo user ID thật.
  - Ưu tiên trạng thái/role/displayName hiện có trong DB khi bootstrap lại để Keycloak không lệch dữ liệu đang test.
- Bảo vệ web `/admin/*`:
  - `apps/web/proxy.ts` redirect người chưa có session về `/login?redirectTo=...`.
  - `apps/web/app/admin/layout.tsx` yêu cầu account `system_admin` đang active.
  - Login form nhận `redirectTo` động.
- Đổi login form:
  - `POST /api/auth/login` dùng password grant nội bộ với Keycloak rồi set session cookie trong app.
  - Người dùng không còn bị chuyển sang màn login mặc định của Keycloak.

Kiểm tra:

- `npm run db:seed`: Pass.
- API dev server chạy lại ở `http://localhost:4000`.
- Web dev server chạy lại ở `http://localhost:3000`.
- `GET /api/v1/account-access/summary`: 200 OK.
- `GET /api/v1/auth/me` không token: 401 Unauthorized.
- `GET /admin/settings/accounts` không cookie: 307 -> `/login?redirectTo=%2Fadmin%2Fsettings%2Faccounts`.
- `/login?redirectTo=/admin/settings/accounts`: 200 OK và form giữ redirect target.
- `npm run typecheck`: Pass.
- `npm run test`: Pass.
- `npm run build`: Pass.
- `npm run keycloak:bootstrap`: Pass với Keycloak local `http://localhost:8080`.
- Account provisioning E2E: Pass.
  - Tạo user QA active qua `POST /api/v1/account-access/accounts`.
  - Đăng nhập user QA bằng Keycloak token endpoint.
  - `GET /api/v1/auth/me` map đúng `UserAccount`.
  - Close account qua API làm Keycloak disable user.
  - User đã close không lấy được token mới.
  - Dữ liệu QA đã cleanup khỏi Keycloak và DB.

Tiếp theo:

1. Bổ sung refresh-token flow để phiên app không hết hạn đột ngột.
2. Kiểm thử UI form tạo HSNS + tài khoản bằng trình duyệt và chốt thông báo mật khẩu/invite email.
3. Chuẩn hóa quick action “Cấp tài khoản” cho nhân sự đã có hồ sơ nhưng chưa có account.

### Refresh Token Session Flow

Trạng thái: Đã triển khai refresh-token flow cho web session.

- Thêm `GET /api/auth/refresh`:
  - Dùng `helios_refresh_token` để lấy token set mới từ Keycloak.
  - Set lại `helios_access_token`, `helios_refresh_token`, `helios_id_token`.
  - Redirect người dùng về trang đang truy cập.
  - Nếu refresh token thiếu/hết hạn, clear session và đưa về `/login?error=session_expired`.
- Cập nhật `apps/web/proxy.ts`:
  - Kiểm tra hạn JWT access token trước khi cho vào `/admin/*`.
  - GET/HEAD có refresh token nhưng access token thiếu/sắp hết hạn sẽ đi qua `/api/auth/refresh`.
  - POST/server action có refresh token được cho đi tiếp để server action tự refresh token trong helper.
- Cập nhật `getSessionAccessToken()`:
  - Tự refresh access token bằng refresh token khi access token thiếu hoặc sắp hết hạn.
  - Ghi cookie mới khi đang chạy trong Route Handler/Server Action.
  - Server Component vẫn nhận access token mới cho request hiện tại.
- Login form bổ sung thông báo `session_expired`.

Kiểm tra:

- `npm run typecheck -w apps/web`: Pass.
- Login app trả refresh cookie.
- `GET /api/auth/refresh?redirectTo=/admin/settings/accounts` với refresh cookie: `303` về `/admin/settings/accounts` và set access cookie mới.
- Truy cập `/admin/settings/accounts` chỉ với refresh cookie: `307 -> 303 -> 200 OK`.

Tiếp theo:

1. Kiểm thử server action sau khi access token hết hạn tự nhiên.
2. Chuẩn hóa quick action “Cấp tài khoản” cho nhân sự đã có hồ sơ nhưng chưa có account.
3. Chốt thông báo/invite email khi admin cấp tài khoản mới.

### Quick Account Provisioning

Trạng thái: Đã triển khai modal cấp tài khoản nhanh cho nhân sự đã có hồ sơ nhưng chưa có account.

- Siết quyền đọc dữ liệu quản trị:
  - `GET /api/v1/account-access/*` yêu cầu JWT admin.
  - `GET /api/v1/employees`, `/employees/:id`, `/employees/org-chart`, `/departments` yêu cầu JWT admin.
- Web server components gọi API admin bằng access token từ session, có tự refresh nếu cần.
- Trang `/admin/settings/accounts`:
  - Nút “Cấp tài khoản” mở modal thay vì chuyển thẳng sang trang tạo HSNS.
  - Modal chỉ liệt kê nhân sự chưa có `accountEmail`.
  - Form gửi `employeeId`, `username`, `initialPassword`, email, role, license, group, status lên `POST /account-access/accounts`.
  - Nếu không còn nhân sự chờ cấp account, modal hiển thị empty state và link sang trang tạo HSNS.
- Chuẩn hóa form control:
  - `FormSelect` có `onValueChange` để form dùng dropdown chung mà vẫn sync state.
  - Action buttons trong dialog giữ cùng một hàng trên mobile.

Kiểm tra:

- `npm run typecheck`: Pass.
- `npm run test`: Pass.
- `npm run build`: Pass.
- `GET /api/v1/account-access/accounts` không token: 401 Unauthorized.
- `GET /api/v1/account-access/accounts` với token admin `dungdd`: 200 OK.
- Login app `dungdd / Welcome@123` rồi mở `/admin/settings/accounts`: 200 OK.
- Seed hiện tại: `employees=3`, `availableWithoutAccount=0`, modal render empty state đúng.
- Trang `/admin/hr/employees/new` bằng phiên admin: 200 OK.

Tiếp theo:

1. Tạo dữ liệu test có nhân sự chưa có account để bấm thử full modal bằng trình duyệt.
2. Chốt luồng gửi email/invite và chính sách mật khẩu mặc định.
3. Bắt đầu CRUD nhóm quyền/ma trận quyền thật thay vì chỉ xem dữ liệu.
### Shared UI Primitives Phase 1

Trang thai: Da bat dau trien khai Phase 1 theo `docs/implementation-plan.md`.

- Them `apps/web/components/ui/primitives.tsx`:
  - `Button`
  - `IconButton`
  - `ModalDialog`
  - `FormField`
  - `FormInput`
  - `FormTextarea`
  - `ToolbarActions`
  - `ResponsiveTable`
  - `StateBlock`, `EmptyState`, `ErrorState`, `LoadingState`
- Bo sung CSS states/responsive primitives trong `apps/web/app/globals.css`:
  - form field aliases
  - focus-visible/disabled button states
  - responsive table shell
  - state block styles
- Migrate account edit dialog sang primitives chung.
- Migrate account provision dialog sang primitives chung va giu portal de tranh vo layout mobile.
- Migrate cac nut action trong device-auth policy dialog sang `Button`.
- Migrate group editor dialog sang primitives chung:
  - trigger tao/sua nhom dung `Button`/`IconButton`.
  - dialog dung `ModalDialog`.
  - input/textarea dung `FormField`, `FormInput`, `FormTextarea`.
- Migrate device-auth policy dialog wrapper va field sang primitives chung.
- Doi icon tick checkbox tu CSS border ve tay sang Hugeicons `Check`, can giua bang grid va transition opacity/scale.
- Chinh `ModalDialog` dung `useId()` cho `aria-labelledby` de khong phu thuoc title tieng Viet.

Kiem tra:

- `npm run typecheck`: Pass.
- `npm run build -w apps/web`: Pass.
- `npm run test`: Pass.

Tiep theo:

1. Chuan hoa toolbar/button/table primitives tren account table, device table va group table.
2. Migrate employee create form sang primitives theo tung section.
3. Sau khi form/table on dinh, bat dau Phase 2 permission catalog/effective permission.

### Friendly Permission Group IDs

Trang thai: Da trien khai sinh ma nhom quyen than thien khi tao nhom moi.

- Them `account-access.utils.ts`:
  - Sinh base id tu ten nhom theo dang `grp-ten-nhom`.
  - Ho tro bo dau tieng Viet va ky tu dac biet.
  - Sinh candidate trung lap theo dang `grp-ten-nhom-2`, `grp-ten-nhom-3`.
- Doi `POST /account-access/groups`:
  - Khong de DB tu sinh UUID cho nhom moi.
  - API tu gan `PermissionGroup.id` tu ten nhom.
  - Neu id da ton tai thi retry suffix den toi da 20 lan.
  - Neu ten nhom trung thi tra `ConflictException`.
- Modal tao/sua nhom hien help text:
  - Tao moi: ma nhom se tu sinh dang `grp-ten-nhom`.
  - Sua: ma nhom hien tai giu nguyen.

Kiem tra:

- `npm run typecheck -w apps/api`: Pass.
- `npm run test -w apps/api`: Pass.

### Permission Group Safe Archive

Trang thai: Da trien khai theo huong an toan, khong xoa cung nhom quyen.

- Them `PermissionGroupStatus` vao Prisma schema:
  - `active`
  - `archived`
- Them migration `20260711133000_permission_group_archive`.
- Them `POST /account-access/groups/:id/archive`.
- Them `POST /account-access/groups/:id/restore`.
- Rule an toan:
  - Khong archive nhom mac dinh seed san.
  - Khong archive nhom dang co account.
  - Nhom archived khong duoc sua va khong duoc gan moi cho account.
  - Nhom archived co the restore ve `active` de gan lai.
  - Neu du lieu cu van tro vao nhom archived thi effective group permissions khong duoc tinh.
- UI `/admin/settings/accounts/groups`:
  - Hien status `Da luu tru`.
  - Them nut archive co confirm.
  - Nhom archived hien nut kich hoat lai co confirm.
  - Disable edit/archive theo rule.
  - Dropdown cap/sua account va form tao HSNS loc bo nhom archived.

Kiem tra:

- `npm run prisma:generate`: Pass.
- `npm run db:migrate`: Pass.
- `npm run typecheck`: Pass.
- `npm run test`: Pass.
- `npm run build -w apps/web`: Pass.
- `npm run build -w apps/api`: Pass.

### Remove User/Group License From Admin UI

Trang thai: Da chuyen license ra khoi nghiep vu phan quyen theo user/group.

- Bo cot/filter/card/panel license tren `/admin/settings/accounts`.
- Bo truong license trong modal cap tai khoan va sua tai khoan.
- Bo filter/cot/truong license tren `/admin/settings/accounts/groups`.
- Bo license khoi modal tao/sua nhom quyen, ma tran quyen, panel chi tiet nhom.
- Bo license khoi form tao ho so nhan su khi cap account kem.
- Doi link "Doi soat license" thanh "Doi soat tai khoan".
- Giu field DB/API hien tai voi default `standard` de tranh migration pha du lieu; UI khong con cho Admin xem/chinh sua license theo user/group.
- Neu sau nay can goi doanh nghiep, nen dua ve cap company/tenant, khong gan tren tung user.

Kiem tra:

- `npm run typecheck`: Pass.
- `npm run build -w apps/web`: Pass.

### Permission Foundation Cleanup

Trang thai: Dang trien khai Phase 2 theo huong permission-only.

- Bo `minimumLicense` khoi permission catalog API hien tai.
- Bo endpoint `/account-access/licenses` khoi controller.
- Bo license khoi DTO cap/sua account, tao/sua nhom quyen va tao ho so nhan su kem account.
- Bo license khoi auth user payload.
- API account tra `effectivePermissionKeys` theo:
  - account active moi co quyen hieu luc.
  - system admin active co toan bo permission catalog.
  - user active lay quyen tu group active + custom override.
  - archived group khong duoc tinh quyen.
- Frontend account data layer khong fetch `/account-access/licenses` nua.
- Bang account dung `effectivePermissionKeys` tu API thay vi tu tinh rieng tren client.
- Cap nhat `docs/implementation-plan.md` va `docs/feature-map.md` de bo nhanh license user/group khoi roadmap.

Tiep theo:

1. Persist permission catalog vao DB thay vi static mock.
2. Hoan thien trang `accounts/permissions` doc tu catalog/effective permission that.
3. Them API permission guard cho account/device/employee mutations.

### Permission Catalog Persistence

Trang thai: Da dua permission catalog vao DB de account/group/API dung chung mot nguon.

- Them Prisma model `PermissionDefinition`:
  - `key`
  - `category`
  - `label`
  - `description`
  - `adminOnly`
  - `sortOrder`
- Them migration `20260711152000_permission_definition_catalog`.
- Seed `accountPermissionCatalog` vao bang `PermissionDefinition`.
- `GET /account-access/permissions` doc tu DB, fallback static catalog neu DB chua seed.
- Account/group resolver doc permission catalog tu DB de tra:
  - `effectivePermissionKeys`
  - `effectivePermissions`
  - `group.permissions`
- Validate permission keys khi:
  - cap account moi voi custom permissions.
  - sua account voi custom permissions.
  - tao nhom quyen.
  - sua nhom quyen.
- Seed cung validate permission keys cua group/account de tranh key la rot vao du lieu mau.

Tiep theo:

1. Hoan thien trang `accounts/permissions` de doc catalog/effective permissions that thay vi `detailedPermissionObjects`.
2. Them API permission guard cho mutation account/device/employee.
3. Sau khi guard on dinh moi tinh chuyen sang invite/password policy.

### Detailed Permission Screen Uses Real Data

Trang thai: Da noi `/admin/settings/accounts/permissions` vao Account API.

- Page `accounts/permissions` fetch `getAccountAccessData()`.
- `DetailedPermissionSettingsBoard` khong con import:
  - `detailedPermissionObjects`
  - `permissionGroups`
  - `permissionMergeExamples`
- Man hinh hien:
  - danh muc quyen tu `PermissionDefinition`.
  - so nhom active dang dung tung quyen.
  - so tai khoan active co `effectivePermissionKeys`.
  - tai khoan co custom override.
  - panel nhom dang dung quyen dau tien trong catalog.
- Bo nut luu quyen gia tren man hinh chi tiet; edit quyen hien van nam o group/account dialog.
- Them chip category tinh thay vi button filter khong co hanh vi.

Kiem tra:

- `npm run typecheck -w apps/web`: Pass.

Tiep theo:

1. Them API permission guard cho account/device/employee mutations.
2. Sau guard, chot invite/password policy cho cap account moi.

### API Permission Guard

Trang thai: Da them guard theo permission key cho cac API quan trong.

- Them `RequirePermissions(...keys)` va `RequireAnyPermission(...keys)`.
- Them `PermissionGuard`:
  - doc metadata permission tren handler/class.
  - system admin active duoc bypass.
  - user thuong tinh effective permissions tu DB:
    - permission group active.
    - custom permissions neu enabled.
    - account lifecycle active.
    - permission catalog tu `PermissionDefinition`.
  - tra 403 neu thieu quyen bat buoc.
- Doi account-access controller sang `JwtAuthGuard + PermissionGuard`.
  - yeu cau `system.accounts.manage`.
- Doi device-auth controller sang `JwtAuthGuard + PermissionGuard`.
  - them permission key `attendance.device.manage`.
  - yeu cau `attendance.device.manage`.
- Doi employees/departments controller sang `JwtAuthGuard + PermissionGuard`.
  - tao ho so nhan su yeu cau `employees.department.manage`.
  - doc employees/departments cho phep mot trong hai quyen:
    - `employees.department.manage`
    - `system.accounts.manage`
- Seed lai permission catalog, hien DB co 11 permission definitions.

Kiem tra:

- `npm run typecheck -w apps/api`: Pass.
- `npm run test -w apps/api`: Pass.
- `npm run build -w apps/api`: Pass.
- `npm run typecheck -w apps/web`: Pass.

Tiep theo:

1. Chot invite/password policy cho cap account moi.
2. Ra soat guard cho endpoint phu nhu contracts khi man hinh admin dung du lieu that.

### Account Invite And Temporary Password Policy

Trang thai: Da co baseline cho luong cap tai khoan moi.

- Them migration `20260711165000_account_invite_policy`.
- `UserAccount` luu them:
  - `passwordResetRequired`
  - `temporaryPasswordIssuedAt`
  - `inviteEmailRequested`
  - `inviteSentAt`
- Keycloak provisioning ho tro:
  - password tam bang credential `temporary`.
  - required action `UPDATE_PASSWORD`.
  - email action qua `execute-actions-email` khi bat `ACCOUNT_INVITE_EMAIL_ENABLED=true`.
- Sua Keycloak update profile khong con tu xoa `requiredActions`.
- `account-access`:
  - form cap account co checkbox yeu cau doi password lan dau.
  - form cap account co checkbox gui email moi khi SMTP/Keycloak email da bat.
  - tao account ghi metadata policy va audit.
  - kich hoat account se thu gui invite neu truoc do da request va account chua gui.
- `employees/create`:
  - tao account kem HSNS dung cung policy password/invite.
  - ghi audit `account.create` rieng ngoai `employee.create`.
- Invite khong lam hong thao tac cap tai khoan:
  - pending account -> audit `account.invite.deferred`.
  - env chua bat mail -> audit `account.invite.skipped`.
  - Keycloak mail loi -> audit `account.invite.failed`.

Tiep theo:

1. Lam UI cau hinh SMTP/test mail that trong Admin Settings.
2. Them nut gui lai invite/reset password cho account da tao.
3. Ra soat guard cho endpoint phu nhu contracts khi man hinh admin dung du lieu that.

### SMTP Settings And Resend Invite

Trang thai: Da co baseline SMTP that cho invite/reset password.

- Them dependency API:
  - `nodemailer`
  - `@types/nodemailer`
- Them DTO:
  - `UpdateSmtpSettingsDto`
  - `TestSmtpSettingsDto`
- `admin-settings`:
  - Them `GET /admin-settings/smtp`.
  - Them `PATCH /admin-settings/smtp`.
  - Them `POST /admin-settings/smtp/test`.
  - Route duoc bao ve bang `JwtAuthGuard + PermissionGuard`.
  - Yeu cau permission `system.accounts.manage`.
- SMTP config duoc luu vao `AdminSetting.payload`.
  - API khong tra raw password, chi tra `passwordSet`.
  - Audit khong ghi raw password.
  - SMTP password duoc luu duoi dang `passwordSecret` ma hoa AES-256-GCM.
  - Key ma hoa lay tu `SETTINGS_SECRET_KEY`.
  - Du lieu cu dang co `payload.password` plaintext se duoc lazy migrate sang encrypted khi doc SMTP settings.
  - Khi bat SMTP va du thong tin, service sync config sang Keycloak realm `smtpServer`.
  - `POST /smtp/test` gui email that qua SMTP da luu.
- Invite/reset password:
  - Them `POST /account-access/accounts/:id/resend-invite`.
  - Chi gui cho account dang active.
  - Set lai Keycloak required action `UPDATE_PASSWORD`.
  - Gui email qua Keycloak `execute-actions-email`.
  - Ghi audit `account.invite.resent` hoac `account.invite.failed`.
  - Account co `local-*` se duoc provision sang Keycloak truoc khi gui.
- Web:
  - `/admin/settings/smtp` fetch API that.
  - Trang SMTP hien cau hinh dang read-only theo panel server/auth/sender/delivery.
  - Sua cau hinh SMTP mo trong modal, khong sua truc tiep tren trang.
  - Gui thu email that mo trong modal rieng.
  - Bang account co nut gui lai invite/reset password cho account active.

Con no:

1. Them toast/hien thi loi ro hon cho nut resend invite tren bang account.
2. Tiep tuc noi company info/module settings vao `AdminSetting`.

### SMTP Secret Encryption

Trang thai: Da ma hoa secret SMTP.

- Them `SettingsSecretService`.
- Secret format:
  - `algorithm: aes-256-gcm`
  - `version: 1`
  - `iv`
  - `tag`
  - `value`
  - `keyId`
- `SETTINGS_SECRET_KEY` ho tro:
  - `base64:<32 bytes>`
  - `hex:<32 bytes>`
  - chuoi raw, se hash SHA-256 thanh key 32 bytes.
- Production bat buoc co `SETTINGS_SECRET_KEY` toi thieu 32 ky tu.
- Development co fallback dev neu chua set key, nhung local `.env` da them key rieng.
- `AdminSetting.payload` khong luu `password` nua khi save SMTP.
- `password` plaintext chi ton tai trong runtime cua service de:
  - test SMTP bang nodemailer.
  - sync SMTP sang Keycloak.
- Them lazy migration:
  - neu payload cu con `password` plaintext, `GET /admin-settings/smtp` se ghi lai thanh `passwordSecret`.
  - ghi audit `admin_setting.smtp.secret_migrated`.
- Them unit test cho encrypt/decrypt va sai key.

### Phase 9 Admin Settings Completion

Trang thai: Da hoan thien baseline Phase 9 theo `docs/implementation-plan.md`.

- `admin-settings` API:
  - `GET /admin-settings` khong con chi tra static mock; snapshot merge default catalog voi `AdminSetting`, active users va audit events.
  - Them `GET/PATCH /admin-settings/company-info`.
  - Them `GET/PATCH /admin-settings/intranet`.
  - Them `GET/PATCH /admin-settings/module-config`.
  - Company/Intranet/Module mutations deu ghi `AuditLog`.
- Web:
  - `/admin/settings` doc API that qua `getAdminSettingsData()`.
  - `/admin/settings/company-info` doc/ghi API that, sua bang modal.
  - `/admin/settings/intranet` doc/ghi API that, sua bang modal.
  - Module config API/DB duoc giu noi bo; UI bat/tat phan he da duoc go khoi tab Phan he de tranh gay hieu nham.
  - Nut gui lai invite/reset password tren bang account co feedback hien thi ro hon.
- Tieu chi Phase 9:
  - Sua company info reload van con.
  - Test SMTP that da co tu nhanh truoc.
  - Cap account/gui lai invite dung SMTP/Keycloak khi da cau hinh.
  - AdminSetting mutations ghi audit.

Kiem tra:

- `npm run typecheck -w apps/api`: Pass.
- `npm run typecheck -w apps/web`: Pass.

Tiep theo:

1. Chay full test/build sau khi merge Phase 9.
2. Quay ve Phase 3 HR master data: Department CRUD, Position/Title CRUD, Org chart API-backed UI.

### Phase 2 Account Foundation Hardening

Trang thai: Da bo sung hardening cho Phase 2.

- Permission catalog API:
  - Them `POST /account-access/permissions`.
  - Them `PATCH /account-access/permissions/:key`.
  - Them `DELETE /account-access/permissions/:key`.
  - `key` quyen duoc giu immutable de tranh pha permission references.
  - Delete bi chan neu quyen dang nam trong permission group hoac custom permission cua account.
  - Cac mutation ghi `AuditLog` voi entity `PermissionDefinition`.
- Audit/settings:
  - Admin settings audit resolver hien ten `PermissionDefinition` theo label/key.
  - Web audit log co nhan dien action `permission_definition.create/update/delete`.
- Guard coverage:
  - Them `JwtAuthGuard` + `PermissionGuard` cho `/contracts`.
  - Them `JwtAuthGuard` + `PermissionGuard` cho `/reports/executive-dashboard`.
  - Reports module import `AuthModule` de guard co dependency.

Kiem tra:

- `npm run typecheck -w apps/api`: Pass.

### Phase 3 Department CRUD Baseline

Trang thai: Da trien khai baseline cho phong ban va org chart.

- API/DB:
  - Them `DepartmentStatus` voi `active`/`archived`.
  - Them `Department.status` va `Department.archivedAt`.
  - Them migration `20260711190000_department_status`.
  - `GET /departments` mac dinh chi tra active, ho tro `includeArchived=true`.
  - Them `POST /departments`.
  - Them `PATCH /departments/:id`.
  - Them `POST /departments/:id/archive`.
  - Them `POST /departments/:id/restore`.
  - Archive bi chan neu phong ban con nhan su hoac phong ban con.
  - Parent archived khong duoc gan moi; khong cho tao cycle parent/child.
  - Gan truong phong chi chap nhan employee active.
  - Department mutations ghi `AuditLog`.
- Web:
  - `/admin/settings/org-chart` doc department/employees tu API thay vi dung `organizationTree` mock lam source chinh.
  - Them modal tao/sua phong ban bang component form chung.
  - Them cay phong ban selectable, panel chi tiet va bang danh sach phong ban.
  - Them action archive/restore an toan trong bang.
  - Position/title panel van la placeholder va la buoc Phase 3 tiep theo.
- Docs:
  - Cap nhat feature map va implementation plan de Phase 3 phan anh department CRUD da xong baseline.

Kiem tra:

- `npm run prisma:generate -w apps/api`: Pass.
- `npm run db:migrate -w apps/api`: Migration da apply; da don advisory lock Prisma bi treo sau timeout.
- `npm run db:seed -w apps/api`: Pass.
- `npm run typecheck -w apps/api`: Pass.
- `npm run typecheck -w apps/web`: Pass.
- `npm run test -w apps/api`: Pass, 11 tests.
- `npm run build -w apps/api`: Pass.
- `npm run build -w apps/web`: Pass.

Tiep theo:

1. Phase 3 Position/Title CRUD: model/API/UI cho `/admin/settings/positions-titles`.
2. Sau do den employee directory admin: danh sach/chi tiet/sua/link account.

### Phase 3 Position/Title CRUD Baseline

Trang thai: Da trien khai baseline cho danh muc vi tri va chuc danh.

- API/DB:
  - Them `JobCatalogStatus` voi `active`/`archived`.
  - Them `JobPosition` va `JobTitle`.
  - Noi `Employee.positionId` va `Employee.jobTitleId`.
  - Them migration `20260711193000_job_position_title_catalog`.
  - Them API `/job-positions` va `/job-titles` cho list/create/update/archive/restore.
  - Archive bi chan khi danh muc con nhan su dang gan.
  - Employee create lay vi tri/chuc danh tu catalog active va sinh display title tu catalog khi can.
  - Mutations ghi `AuditLog` voi target ten danh muc.
- Web:
  - `/admin/settings/positions-titles` doc API thay mock.
  - Them bang vi tri/chuc danh, modal tao/sua, panel chi tiet, action archive/restore.
  - Form tao ho so nhan su chon vi tri/chuc danh tu catalog active.
  - Audit log web co nhan dien action `job_position.*` va `job_title.*`.
- Docs:
  - Cap nhat feature map voi boundary ro rang: Department, JobPosition, JobTitle, PermissionGroup.
  - Cap nhat implementation plan Phase 3 de buoc tiep theo la employee directory/admin edit profile.

Tiep theo:

1. Phase 3 Employee directory admin: danh sach nhan su, chi tiet, sua Department/JobPosition/JobTitle.
2. Sau do chuan hoa manager/reporting line de approval dung chung.


### 2026-12-05 — AT-16: hoàn tác bản sửa bảng chấm công

Theo yêu cầu chủ dự án, khôi phục toàn bộ 7 file code/API của lượt sửa vừa rồi về HEAD 5f389be và chuyển 2 file mới ra .logs/at16-reverted (ngoài source). Không commit/push/deploy. Root không có thay đổi ở các file này. Đã tải lại Safari localhost:3000/user/attendance/timesheet với Admin và xác nhận bố cục cũ: ba tab Bảng công cá nhân/Bảng chấm công/Cài đặt, bộ lọc tháng/phòng ban/tìm kiếm, toolbar Chốt công/Xuất Excel/Tính toán, bảng cũ. Dừng sửa UI tại đây theo yêu cầu.


### 2026-12-05 — AT-16: bảng chấm công quản trị theo Trial

Đã sửa đúng localhost:3000/user/attendance/timesheet sau khi chủ dự án xác nhận URL. Đối chiếu bảng quản trị Trial trực tiếp trên Safari; toolbar/tab/phân trang/cột cố định/vị trí/popup/lịch tháng và form giờ dùng chung. Safari local Admin thử tháng10–12, dữ liệu Khang19/11, đơn công tác liên quan, form sửa mở/hủy, cuộn ngang, màn hình rộng/950/600px, lọc HCNS đúng1 người, Chốt mở/hủy và trả URL gốc. 13 testAPI; các tổng công/guard/audit giữ nguyên. Không sửa bảng công cá nhân, dữ liệu công hay Trial. Chi tiết và khác biệt còn lại: [báo cáo AT-16](test-reports/2026-12-05-admin-timesheet-trial-ui.md). Chưa push/deploy.


### 2026-12-05 — AT-07/08: Phân ca quản trị theo Trial

Đã xem trực tiếp Safari Trial bảng phân ca, popupCA_C và lịch tháng; sửa đúng localhost:3000/user/attendance/shift-schedule với bố cục tháng/cột riêng/sticky/popup, dùng chung picker. Safari Admin local thực hiện đủ N→CA2→về mặc địnhN trên QA13/12, DB xác nhận0assignment; bulk preview1người/23ô rồi đổiT2 khóa lưu, mở picker/HỦY BỎ; thử desktop/600px.19testAPI, typecheck/lint/build. Không lưu dữ liệu Trial/production, không push/deploy. [Báo cáo đối chiếu và giới hạn](test-reports/2026-12-05-admin-shift-schedule-trial-ui.md).

- AT-07 kiểm tra bổ sung Safari: tìm HL-002, chuyển tháng01/2027, Xem theo tuần28/12–03/01, lọc Phòng HCNS đạt; đã trả về tháng12 toàn công ty. Export đã tới hộp Safari xin quyền tải localhost, hủy nên chưa nghiệm thu file tải.

### 2026-12-05 — AT-31: sửa đúng điểm vào và form phân ca

Xem lại Trial trực tiếp: dấu +→Phân ca, Xem theo là bảng công. Thay luồng toolbar/chọn ô bằng trang tạo riêng, form nhóm/cá nhân và4mode có API ghi lịch nguyên tử. Safari local Admin đã lưu QA13/12CA2, đọc lại đúng người/giờ/ghi chú; nhóm/chu kỳ và600px mở/hủy.24testAPI+3planner; phần nghiệp vụ còn khác giữ partial. [Báo cáo đối chiếu](test-reports/2026-12-05-shift-assignment-actions-trial-ui.md). Chưa push/deploy.


## 2026-12-05 — AT-32 hiệu chỉnh Máy chấm theo Trial trực tiếp

- **05/12 — AT-32 hiệu chỉnh bám mẫu:** code đã commit `78b206e`, từ3b937f5, nhánh `fix/AT-19-trial-attendance-devices`. Đã xem13loại/4nhánh form, builder17trường VÀ-HOẶC, modal section và Import Trial do user mở sẵn. Import đã thành trang riêng/ánh xạ hàng-cột. Safari13loại/HanetQA tạo-sửa giữ secret/AND-OR/actionconfig/ImportQA cập nhật không trùng/responsive605CSSpx đạt. 211test attendance+4workbook, typecheck/build/lint/audit strict. Migration connector_settings áp riêngDB5433, root patch chọn lọc giữ payroll/WorkerModule. Giữ3máyQA inactive; ImportQA không ánh xạIP nên IP rỗng. AT32/33 partial: Chi tiết/Export/sort/cột/saveShortcut và kết quả submitImport Trial chưa quan sát đủ, cloudSDK chưa adapter. Chưa push/deploy, VPS vẫn27368c9. Báo cáo `docs/test-reports/2026-12-05-attendance-devices-trial-ui.md` mục hiệu chỉnh là trạng thái mới; phần dưới là lịch sử. Không còn chờ mởImport/uploadapproval.

Phạm vi Safari: mở/hủy13form, HanetQA tạo/sửa, AND/OR, modal tác vụ/khung chưa hiển thị/lưu mặc định, Import list→tệpQA→mappingC/H/A/E/F→hàng2–2→CẬP NHẬT→list3máy không trùng, responsive/placeholder. Không ghi Trial/SRG/VPS.


## 2026-12-05 — AT-34 Ngày nghỉ quản trị

Đối chiếu Trial Admin trực tiếp và thực hiện bảng phép năm/tháng, grouped header22cột, pager, lọc, sửa multirow, tính lại từng hồ sơ, Import ánh xạ và lịch sử, Export cùng phạm vi. Safari localhost đã thử cộng/trừ/future/lưu lại/hoàn tác QA, tháng1/tháng12, lọcSRG, Export1dòng; modal605CSSpx đã sửa footer. Các dòng QA đã hoàn tác về3ngày. 62test leave+3workbook, typecheck/build/lint/audit strict đạt. Sau user duyệt upload, Import1/1 số dư3→6, reimport1/1 vẫn6/1dòng, xóa qua form→về3; giữ2lịch sử QA. AT35 chính sách thật chưa triển khai, nút Cài đặt tắt. Chưa push/deploy. Phạm vi và khác biệt chi tiết: [báo cáo](test-reports/2026-12-05-admin-leave-report-trial.md).


## 2026-12-06 — AT-35 Cài đặt chính sách nghỉ phép (chưa nghiệm thu Safari)

Đã đối chiếu Trial Admin trực tiếp, hiện thực settings version/scope/audit, quy tắc hợp đồng–chu kỳ–thâm niên–lũy kế–ứng–khấu trừ, sổ cái tự động riêng và worker; UI nối API thật. 92test/7suite leave, API typecheck/web build/lint/audit strict đạt. Source local đã áp, hai bảng mới0setting/0state. Phiên Safari admin hết hạn, đã hỏi user đăng nhập lại, đang chờ; chưa lưu cấu hình hay nghiệm thu UI. Chưa commit/push/deploy. [Báo cáo và bước tiếp tục](test-reports/2026-12-06-leave-policy-settings.md).


## 2026-12-08 — CORE-31 tự deploy main

- Tách worktree từ production bfd197c, không đưa code local chưa triển khai lên main. Phát hiện main chậm 71 commit và GitHub Actions bị khóa billing trước khi job chạy.
- Thêm systemd polling main, build/test không có bí mật production, backup migration, kiểm tra revision/health/login/guard/heartbeat, rollback ứng dụng và giới hạn lưu release. Không thay UI/API nghiệp vụ hoặc thêm route.
- 23 kiểm thử Python bao phủ build lỗi, khởi động lỗi, ngắt giữa deploy, main đổi khi build, bản lỗi không lặp, retention và an toàn đường dẫn. Cài đặt/kiểm thử production còn thực hiện tiếp; không coi là đã bật timer.


### CORE-31 — nghiệm thu production 08/12/2026

2026-12-08: main đã fast-forward đúng nền production và deploy 1625b5d thành công lúc12:55:41+07; timer enabled, tự chạy UP_TO_DATE lúc12:57:07. VPS160 kiểm tra main mỗi60giây; build/test container không secret, backup và health/revision/worker gate, rollback app; giữ2release/3dump. 23test deploy +877unit/87e2e/build/typecheck/lint/audit đạt. Actions bị khóa billing, không phụ thuộc Actions/SSH mới. Xem infra/deploy/README.md và báo cáo CORE31.

Chrome public login hiển thị đầy đủ; phiên Admin hết hạn sau khởi động lại Chrome nên không đăng nhập bằng thông tin giả hoặc ghi nghiệp vụ. Health/login/guard/revision của cả3container/fresh heartbeat đạt; backup pg_restore --list hợp lệ. Không thay UI/API nghiệp vụ, không có route mới.


## 2026-12-08 — CORE-29 menu tạo nhanh theo ngữ cảnh

Đã xem Trial trực tiếp Đơn từ/Nhân sự/Công cá nhân/Chấm công quản trị/Bảng lương và tái hiện production lẫn Quyết định/Hợp đồng ở Đơn từ. Tách nguồn menu khỏi localStorage sidebar, lọc theo quyền tạo server, sửa alias ghi đè Hồ sơ, remount ngữ cảnh, Escape trả focus. Safari local đã kiểm tra Nhân sự→Đơn từ, popup11loại, Công cá nhân, Phân ca và Cấu hình; không ghi nghiệp vụ. 10test policy đã nối npm test; đang chốt build/typecheck/lint/audit. CORE-29 partial do thiếu các điểm tạo Công/Lương đã ghi rõ trong báo cáo và docs/design/quick-create-menu.md; chưa tuyên bố khớp toàn bộ Trial.

Chốt local CORE29: Công quản trị có Phân ca/Máy chấm, Escape focus đạt; web build/typecheck/lint0lỗi81cảnhbáo/audit strict và10policytests đạt. Giữ CORE29partial cho điểm tạo Công/Lương chưa có như mẫu; chưa nghiệm thu bản deploy ở mốc này.


### 08/12 — CORE-29 sửa điểm vào Nhân sự

Phản hồi user: launcher Nhân sự mở Báo cáo. Đã xác nhận Trial mở Danh sách nhân sự; sửa role landing profile/report, tách Báo cáo khỏi launcher destination. Safari local đã thao tác đúng cả hai trang; không ghi dữ liệu. Thêm5test role routing, giữ người chỉ có quyền báo cáo và không mở thêm module cho quyền không liên quan. Chưa nghiệm thu production tại mốc ghi.

## 2026-12-09 — PY-06 Admin tự cấu hình mẫu lương

Đã đối chiếu form tạo loại bảng lương trên Trial thực tế; thêm cấu hình versioned và kế thừa kỳ, nguồn/phạm vi/quản lý/phiếu/mô tả, average và đầu ra THUC_LINH tường minh. Safari QA tạo mẫu4cột→kỳ10/2026→tính2/2=53triệu→sửaSTD26→25 thànhv2, kỳ giữv1/26/53triệu. Kiểm tra nguồn, chọn phòng ban và tìm quản lý thật quaUI. Còn lịch tự tạo/quyền xem/liên kết tổng hợp; chưa kết luận toàn bộ parity hoặc màn nhỏ. Xem test-reports/2026-12-09-payroll-admin-configuration.md.

09/12 09:41: PY-06 main235b6ef DEPLOY_OK09:39:33, cả3runtime cùngSHA. Safari production form/selector/source/Escape/Hủy đạt, vẫn0mẫu; healthup. Không ghi lương thật. Hậu kiểm báo cáo lưu local, không pushdocs-only.


## 2026-12-09 — PY-06 cấu hình nâng cao (chưa phát hành)

- Đối chiếu trực tiếp Trial tạo mẫu, bảng lương bảo hiểm 1907 và công ty TH 1905, màn thuế và cài đặt. Chỉ đọc, không ghi Trial.
- Thêm lịch tạo kỳ nháp, viewer theo 5 đối tượng/4 phạm vi giao quyền hiện có, lọc dòng/tổng/tài liệu, liên kết báo cáo và tổng/min/max/trung bình; phiên bản bất biến và client cũ được giữ.
- Safari QA Admin tạo BL_0002, worker tạo kỳ tháng 11; tạo kỳ tháng 10 từ công QA, tính 2/2 mỗi người 1.000, tổng hợp trung bình 1.000. Sửa mẫu thành v2 tắt lịch/đổi viewer; Khang đăng nhập UI, xem kỳ v1 và không mở kỳ v2 ngay cả dán URL. Không cấp quyền/tài khoản mới, không ghi lương production.
- 933 unit / 90 e2e / 15 UI policy, API+web build, types, lint 0 lỗi / 81 warning đạt. Các sửa hiển thị cuối và responsive còn cần quan sát lại trước phát hành. Chi tiết/giới hạn: `test-reports/2026-12-09-payroll-template-advanced.md`.


### 09/12 — PY-06 nghiệm thu hiển thị cuối

Safari QA3100 đã kiểm tra lại quyền xem/cột định danh trong chi tiết kỳ, picker không trùng, đầy đủ 5 tab. Cửa sổ 574px/zoom115% phát hiện và sửa cuộn ngang toàn trang, menu người xem định vị sai và hai thanh cuộn; bảng tự cuộn đến cột cuối, menu mở không nhảy trang/cắt nội dung, một thanh cuộn. Escape/HỦY BỎ đạt, không ghi nghiệp vụ trong lượt này; zoom/cửa sổ đã khôi phục. Chuẩn bị tích hợp main AT-31 trước phát hành, chưa tuyên bố đã deploy.

Chốt trước phát hành: đã gộp main AT-31, 21 UIpolicy/build web/types/lint0lỗi81warning/audit strict đạt. Root đồng bộ patch lương riêng và API/web types đạt; giữ env/dirty khác. Chờ pushmain, DEPLOY_OK và smoke production.

09/12 11:30: main f8b0d21 DEPLOY_OK11:27:33, cả3revision khớp/healthup. Safari production mở/hủy form mới, bộ chọn người xem/phạm vi/lịch và bảng tổng hợp đạt; danh sách vẫn0mẫu, không ghi lương thật. Hậu kiểm lưu local, không pushdocs-only.

## 2026-12-09 — PY-03/04/06/20 hiệu chỉnh UI theo Trial

Sau phản hồi giao diện dư, mở lại Trial Admin form mẫu/chi tiết/hộp tạo kỳ và cả5tab kỳ1905. Sửa hộp tạo chỉ chọn tháng, form mẫu bỏ hướng dẫn kỹ thuật/tính thử dư, chi tiết đúng thứ tự và toolbar, trạng thái trống/thu gọn/tổng hợp/dashboard, bỏ file native khỏi Đính kèm. Safari QA tạo kỳ01/2027 một trường và xác nhận kế thừa v2; 574px/zoom115%, menu/scroll/footer/Hủy đạt. Chưa push/deploy tại mốc ghi; xem test-reports/2026-12-09-payroll-ui-trial-correction.md.

09/12 hậu kiểm UI20a1ed9 đã thấy form mới/shortcut bỏ trênOfficeSafari, Hủy vẫn0mẫu. Phát hiện bản ghi cũpay-2026-06 bịParseUUIDPipe chặn. Sửa tương thích mãtháng bằngpipe riêng ở6controller/25handler, giữ UUID/guard/scope/2FA; 945unit100e2e21policy/APIbuild/types đạt, SafariQA kỳcũ Đínhkèm/Cấuhình/Lịch sử hếtlỗi. Chuẩn bịpushAPIhotfix, khôngghi production.

### 09/12/2026 — AT-26/27/36/37/38: khảo sát Trial và hiện thực chức năng chấm công
- Trial admin Safari: đối chiếu danh sách mẫu, form hai tab, đối tượng/dải ngày, CAL_MEALDAY ở ca/làm thêm, công ăn ba tab và quy tắc tự động theo nhân sự/ca. Không ghi dữ liệu Trial.
- QA local Safari web3150/API4150: danh sách và form tạo/sửa quy tắc theo ngày, popup lịch, tạo mẫu, báo cáo mẫu, ba tab công ăn, hai mục Tạo nhanh và toggle cấu hình ca. Fixture QA ngày 07/12 từ vắng 0 công thành 1 công/540 phút/0 log, công ăn 0→1 theo công thức đã lưu. Không thay đổi môi trường thật.
- Phạm vi chưa đạt: các công thức chung và chốt mẫu riêng, auto-checkout theo vị trí, điều kiện công ăn nâng cao và ý nghĩa cặp số Trial, các quyền chi tiết. Xem `docs/test-reports/2026-12-09-attendance-trial-survey.md`.

- 09/12 UI follow-up AT-26: Safari local kiểm tra lại form mẫu, sửa bố cục flex và vùng cuộn để footer Hủy/Cập nhật hiển thị đầy đủ ở cả hai tab. Dùng chiều cao theo viewport, không đổi component dùng chung.

- 09/12 AT-26/36/37/38 UI correction: reopened Trial list/add/formula/auto/meal in Safari. Replaced template modal with full page and common controls, moved employee roster below viewers/description with real filter/add/remove table; compacted list tabs and separated auto filters; meal toolbar/tabs, top paging, weekend shading, employee-column pinning. Safari local general/formula/roster/meal checked. No backend figure change; broader Trial config still partial.

- 09/12 AT UI hands-on regression: reproduced/fixed pinned header overlap on meal horizontal scroll, wrong edit title/URL, required validation/error visibility, automatic modal16rows clipping and Escape closing outer modal. Safari QA save/edit/readback and invalid inputs checked; 16rows100%/150% calendar/footer checked. Production16:21 still f2bfc0a modal, no writes; no live claim. See survey for exact cases.


## 11/12 khoảng17:10 — kết quả cá nhân, công chuẩn full-cycle, nguồn từ khóa và sửa form mới

Tiếp tục trọn AT-26/27/36, chưa commit/push/deploy; 3item vẫn partial. Worktree codex/AT-26-27-36-completion không reset; staged28file cũ + unstaged/untracked mới. Main AT58 44644e3 đã live riêng; chưa merge vào worktree này.

Đã thêm API cá nhân JWT self-only và UI tab mẫu/lịch vuông/thống kê, tách cờ company/personal đúng ngữ cảnh, tổng cột theo bản ghi thật thay vì chuỗi ghép. QA API ad6d9dee-24ac-457c-a077-9b5885f54986 chỉ ownrow, tháng26/giờ6, OWN_TOTAL6, companysecret999 không lộ; Chrome lịch/popup đã xem. Công chuẩn tách dòng dùng mẫu số toàn chu kỳ, rowcells tách riêng theo ngày hiệu lực; 5test mới start/end/trừn/custom/schedule đạt, chưa API/Safari fixture tách mới. Thêm ~35alias có dữ liệu thật (TOTAL_CAL_WORKHOUR/DAY, WORKHOUR_DAY, WORKOFF, OTday/night, orgpath...), source/service38test đạt. Các key công tác/vắng/OTwindow chưa có nguồn hoặc có nguy cơ cộng trùng còn chưa hoàn tất; không bịa0. Nguồn lương vẫn chưa nối.

Chống đua Import/Chốt: cả5importhandler acquire same template row lock rồi recheck period trong tx; close serializable check committingjobs/revision. 20test/3suites đạt; script PG thực tế /tmp/at262736-import-concurrency-qa.mjs chứng minh import chờ lock, sau close bị từ chối, khôngghi/configtimestamp khôngđổi. Rerun import/period scripts đạt, trả period mở lại.

Full gates gần nhất trước thay standards/aliases/mutex/audience/form mới:1203unit/146suites,115e2e/18,44UI, typecheck/auditstrict đạt. Chưa gọi đó là kết quả cuối. Temp build cũ cũng chưa bao gồm toàn bộ mới. Targettypecheck web sau sửa draft đạt;4test draft mới đạt. Cần fullgates/build/lint mới.

Trình duyệt hiện: ChromeID3 saukernelreset listtabs[]; Trial catalog/edit550 trả403, không đổiprofile/không pendingtakeover. SafariTrial authenticated; tạo cửa sổ riêng D9496981-E136-4A11-BF80-AFE2E0CF3319, đã xem catalog→add/formula/otherSettings→HỦY BỎ vềcatalog. KHÔNG saveTrial. Cửa sổSafariuser7F0E63A1-968D-463A-9155-6845FA1D9923 là draft3182/new1+dictionaryMEETINGS, KHÔNG đụng. CUA completion đã gửi; hiệnkhôngopenactivity.

Trial newform quan sát: cyclefrom/to/effectiveFrom/subjectMode trống, endNextMonth true; một dòngformula trống, keyword editable trướcscope, kind chưa chọn sau chọnscope. Scopeorder MONTH/DATES/SHIFTS/OVERTIMES/MEETINGS/MISSIONS/CHECKINOUTS, kind column/formula/constant; constant visible grey disabled nonMONTH, chỉ MONTH bật result/personal/company/displayLabel. CácotherSettings split/round/dailyLimit banđầu trống. Đã sửa frontenddraft riêng (Partial row, khôngauto fake2mealrows), normalize khiSave có thôngbáodòng nhậpdở,4unittests; sharedFormSelect optionaldisabled native (GitNexus CRITICAL74direct70flows đãcảnhbáotrước), existingoptionskhôngđổi. templateDraft preserves savedempty[], settingsplaceholderkhớp. Cancel từdetail edit/copy trả lại detailtab qua returnTo allowlist. Cần Safari đối chiếu và save/reopen QA mới.

Còn: exact UI form/dictionary5cols/richtext/menuTùychỉnh,126filtercustom/permission-aware, các nguồn keywordthiếu và rawmissiondoublecount, nguồn lương, standardssplit API+Safari, importnativefilechooserSafari (ChromeextensionfileURLblocker cũ chưa giải), hồi quy+integrate main+deploy. Không phát hành subset hay đánhdone.



## 11/12 khoảng17:40 — nguồn lương theo mẫu đã QA, form draft và Ghi chú đang kiểm

Vẫn worktree codex/AT-26-27-36-completion, 3item partial; chưa commit/push/deploy. Không dùng main dirty. AT58 44644e3 live riêng chưa integrate. Không spawn agents.

Nguồn lương mới: PayrollTemplateDefaultsDto/chu kỳ nhận attendanceTemplateId; options theo grant đọc chấm công thật + owner/viewer, không dùng DataScope.resolve như kiểm quyền vì fallbackself! helper payroll-attendance-template-source.ts chốt FOR SHARE đúng AttendanceTemplatePeriod, copy chỉ rows đượcđọc và được payrollscope chọn vào application (metadata công, không tiền/privateprofile). Cycle periodStart giữ tháng neo cũ cho uniqueness/scheduler; khoảng tính theo source.from/to thực tế. prepare dùng frozen computed core, standardfullcycle, salaryinterval intersecttemplaterows; không prorate MONTH không cộngđược (báo rõ nếu mốc lương cắt). MemberOptions/addMembers giới hạn đúng frozenmembers; piecework bounds theo nguồn; summary chỉ metadata KHÔNG rows. Lương toàncôngty cũ giữluồngcũ. Source copied immutable, notice hiểnthị bảnchốt; đây là lựa chọn nhấtquán nguồn Helios, Trial chỉ quan sát được chọnmẫu/fieldtênnguồn, chưa chứng minh Trialfreeze khiunlock.

Thêm calculatedCore perday/month internal snapshot (các kếtquả công/giờ/OT); OT buckets bổ sung tùy chọn không đẩy formulaIssues nếu dữ liệu cũ thiếu phânloại và không có thamchiếu thực. Explicitreference vẫn báo null+issue, payroll nếudùngbucketnull thìchặn. Fullunit lần1 có2hồi quy do eagerOTread; đã sửa và70target đạt, phải rerunfullunit.

QAAPI+DB /tmp/at262736-payroll-source-qa.mjs chạy2lần đạt /tmp/at262736-payroll-source-qa-2.log: a51fdce9-9538-46d0-869a-46607fb991e6 kỳDec1–2, computed3/chuẩn26, kếtquảlươnglưu300 dùrawkhác; rawđổi+mởchốt vẫn300, outsider409, summarykhôngsourceRows. Script restore rawfinally/periodmở. Fixturefile /tmp/at262736-payroll-source-fixture.json hiệncycle4c8a1629-c81a-4c48-8dcd-f018d5192385/payrolltemplatecầnđọclạifile; Safari đãxemcyclecũ4d17058f-6106-4222-bcc0-cb4a9b17b8ad/payroll94f27bc1-27ac-4f92-83cb-a7ef241b5907 cùngkếtquả300. UI danh sáchlương mở bằngdoubleclick (existingintentional), khôngphảilỗi link; tênnguồn ởtabChi tiết công thức giốngTrial1914. Bộchọn nguồn lưu/mởlạiđúng. 104payrollunitđạt.

Ghi chú: SafariTrial edit550 hiệnBảngchấmcôngquý1; Mô tả làtextarea48px thường KHÔNGrichtext. Ghi chú tabFormula cótoolbarđịnhdạng; đãquan sát ảnh vàHủy, khôngsaveTrial. Mới thêm RichNoteEditor chung dùng Mantine/Tiptap hiệncó, giữformat/lists/link/alignment/undo. Chưa có voice/AI/table/color giống toàn bộ công cụ editorTrial (khôngthêmiconinert). Mô tả về48px. Backend sanitize-html2.18.2 (APIonly) làm sạch ghi/mởmẫucũ/frozensnapshot trướcHTMLrender. Không dùngv2.17.4 (đãthử tươngthíchCJSnhưngcóadvisory, đãbỏ); requireimportassignment choAPICommonJS, JestallowJs+allowlistscác ESM parserpackages unit/e2e. 7testsanitizerđạt;53note/service/period trướcoptionalOTđạt và70targetmớiđạt; cầnfullgates cuối. Package lock thêmdependency/typingsAPI, webkhôngdependency sanitizer. API2.18runtime đãpassedQA2script.

Dịch vụQA: web3182 cònnguyêndraftuserwindowSafari7F0E...KHÔNGĐỤNG. OwnSafariwindowD949... có2tab: Trial1914formula vàQAedit a51... returnTo=formula đangerrorKhôngkếtnối API. CUAcompletion đãgửi, khôngpendingtakeover. Lượtbuildđầu chạy nhầmwd worktree đãCtrlC trướcwebbuild; distAPI bịclean nênwatchincremental thiếu main. ĐãstopownAPI10319, xóa dist/tsconfig.tsbuildinfo generatedcache, khởiđộnglại /tmp/at262736-qa.cjs api session50026 append /tmp/at262736-api.log. Cần xácminh4182listen/health rồireloadownQAform. Khôngdừng3182/3181/4181/worker/production.

Buildđúngisolatedcopy load(atBuildRoot)=/var/folders/t1/tfc42xzn021gcs64llfcr8mc0000gn/T/helios-at262736-build-Xazuoq session50533, APIbuildxong/webwebpackđangchạy, logs /tmp/at262736-new-final-{api,web}-build.log. CopytrướcoptionalOTfix nênAPIbuildcầnrsyncAPI+sửa mớivàbuildlại cuối; webchưađổisaucopy. Session71051 nhầmbuildđãexited130. Newfullgates:115e2e18suites/48UI/typecheckAPI+web/auditstrictđạt; fullunit149suites1fail2casesđãtargetfix, rerun. Logs /tmp/at262736-new-full-{unit,e2e,ui,types,audit}.log. Npmcurrentaudit cònbaseline57vulns; khôngchạyfixchung. Dependency sanitize-html2.18.2 khôngcóadvisorythêmmớiđãkiểm2.17.4bịbỏ.

Còn: QA lưu/mởrichnote+Draftnormalize+cancelorigin, dictionaryđúng5cột phảixemScreenshotTrial trướcedit, nguồnkeythiếuMISSION/MEETING/OTwindowcầnngữnghĩakhôngguess/cộngtrùng, filtercustom/tenuretheoquyền, Tùychỉnh, standardssplitAPI/Safari, nativeSafariuploadfile /tmp/qa-at26-ui-import.xlsx chưaquaUI, hồi quy/build/lint/GitNexusforce+detect, integratemain rồiauthorizedproduction+hậukiểm. Khôngpháthànhsubset.



## 11/12 khoảng 18:30 — Import Safari, tùy chỉnh menu, công chuẩn tách dòng và giờ vắng mặt

Tiếp tục AT-26/27/36 trên worktree `codex/AT-26-27-36-completion`; chưa commit/push/deploy, cả ba vẫn partial. Không đụng main dirty, Safari draft riêng của user hay các dịch vụ 3181/4181. AT58 `44644e3` vẫn chưa tích hợp. Không có subagent hoặc takeover đang chờ.

Đã nghiệm thu Import công ngày thật bằng Safari, tệp tổng hợp `/tmp/qa-at26-ui-import.xlsx`: job `ba88b8ad-1b71-4c83-8f2c-f7aa2a512ef3`, 1 nhân sự / 1 ngày, 0 lỗi; ngày 02/12 hiển thị 0.75, popup Công làm việc/Số công được tính cùng 0.75, có dấu sửa tay, tổng bảng 1.75. Popup portal đã xem ảnh, Escape trả focus ô. Dữ liệu này chỉ ở fixture ae2ab69e... trong clone QA, vẫn giữ 0.75. Worker giới hạn `/tmp/at262736-import-ui-worker.cjs` đã xử lý xong và thoát; không có worker tổng đang chạy. Log `/tmp/at262736-import-ui-worker.log`. Native file chooser: gõ `/` mở Go To, `typeText` đường dẫn rồi Return/chọn Tải lên; `super` không hoạt động trên máy này, `Meta`/`CMD` không hỗ trợ; `Command` được nhận. Không đổi quyền trình duyệt.

Safari Trial đường dẫn đúng là `/apps/timekeep-attendance-template` (đã thử nhầm `/apps/attendance-template/edit?ID=550`, báo không tồn tại; không phải mất đăng nhập). Từ catalog nhấp chuột phải dòng 550 → Tùy chỉnh, đã quan sát được modal 400px, hai Section kéo thả, +TÁC VỤ mở danh sách chưa hiển thị, +TẠO SECTION MỚI, MẶC ĐỊNH/CẬP NHẬT. Không lưu thay đổi Trial. Menu thực tế không có Xóa nhưng cấu hình hệ thống có tác vụ Xóa; chưa thêm tác vụ không có backend. Menu Trạng thái/Chi tiết có mũi tên và mở theo hover; native CUA không có move/hover, click vào Chi tiết làm đóng menu, chưa quan sát được nội dung flyout của Trial. Không tiếp tục đoán URL nguồn; URL Sửa thật `/apps/timekeep-attendance-template/edit?ID=550&app_ctx=list`.

Đã thêm `RowActionConfiguration` chung dùng ModalDialog + CSS cơ sở Máy chấm công (đổi riêng nền nhóm thành xám theo Trial), menu mẫu 6 tác vụ đang có backend, chia nhóm/kéo thả/bàn phím/ẩn-thêm/khôi phục, lưu qua UserPreference scope `attendance.template.row-actions` theo tài khoản. Backend preference hiện có SkipAudit có chủ ý vì chỉ UI, không sửa guard/quyền nghiệp vụ. Safari đã ẩn Từ khóa, thêm lại ở cuối nhóm, lưu, full reload giữ đúng thứ tự; khôi phục MẶC ĐỊNH và lưu thành công. Test untrusted preference 1 case, root UI suite 51. Mới thay menu Chi tiết/Trạng thái sang `TemplateActionSubmenu` flyout cạnh bên, hover/click/ArrowRight/Left; cần Safari kiểm lại phần này (typecheck web đã qua). Xem selector ArrowRight nên bỏ qua nút disabled trong submenu trạng thái. Cấu hình modal hỗ trợ Alt+Up/Down và Delete, drag giữa nhóm; chưa thử thực tế keyboard/drag.

Bộ lọc Trial khảo sát lại đầy đủ danh sách 126 trường, gồm nhiều PII/y tế/tài chính. Đã chọn thử Thâm niên trong draft (không lưu) thấy toán tử bằng/lớn hơn/lớn hơn hoặc bằng/nhỏ hơn/nhỏ hơn hoặc bằng/thuộc khoảng/để trống/không trống/khác, một ô số không hiện đơn vị. Không suy năm/tháng khi chưa chứng minh. HỦY BỎ đã trả catalog, roster Trial không bị lưu thay đổi. Chrome profile3 tab `769349476` vẫn Bạn không có quyền truy cập, không đổi profile; Safari Trial dùng được. Tìm web chính thức REAL_HOUR/TOTAL_SATURDAY_ODD không có nguồn hữu ích, không lấy kết quả blog làm ngữ nghĩa.

QA công chuẩn tách dòng thật phát hiện lỗi: options/validate trước lấy danh mục từ nhân sự đang thuộc nhóm, nên không chọn/lưu được phòng ban cũ trống. Đã thêm `loadTemplateCatalogs`: scope company lấy danh mục phòng ban/vị trí/chức vụ kể cả nhóm trống, scope hẹp chỉ refs người được phép và không query catalog company. UI tiêu chí/roster/công chuẩn dùng catalogs; backend validate cùng danh mục. Trang chi tiết people cũng dùng refs tương ứng, sửa lỗi tên nhóm cũ hiện “1 đối tượng khác”. 2 unit helper + unit service với mock collaborator. Không tạo fake người để lách bộ lọc.

API QA `/tmp/at262736-split-standard-qa.mjs` đã đạt 5 trường hợp: cycle_sunday_adjustment [26,26], start_sunday/end_sunday/custom [27,27], hai nhóm riêng [26,24]. Một nhân sự chuyển nhóm ngày 05/12, dòng 4 và 27 ngày, đủ 31 ngày không trùng, cột công thức NUMBER_WORKDAY cùng kết quả chuẩn. Fixture template `53783e47-7e8c-4a15-ab71-9282749c2e0c`, employee QA-AT26-SPLIT-STANDARD. Safari kéo ngang đã xem cột Công chuẩn26/24, Công ca4/5, Phân ca4/19, CHUAN_THEO_NHOM26/24; form mở đủ hai tên nhóm và lưu CẬP NHẬT về catalog thành công. Sau đó trang chi tiết phát hiện tên nhóm cũ, đã sửa backend nhưng Safari cần full reload xác nhận lại.

Nguồn MEETINGS bổ sung TIME_START/TIME_END và OFF_HOUR từ giao khoảng đơn duyệt với working spans của ca đã tính, trừ lunch/multi-segment gaps, union ca trùng không nhân đôi; qua đêm dùng instant đúng ngày. Snapshot cũ một ca dùng clocks tổng khi không mơ hồ; thiếu nhiều ca/ca linh hoạt/giờ ca thay đổi báo null thay vì bịa0. Helper mới `attendance-template-request-hours.ts`, load extra sau khi có shifts. 5 case helper. API QA `/tmp/at262736-absence-source-qa.mjs` đạt: đơn ngày02/12 11:30–13:30 đăng ký2h, OFF_HOUR1h; hai dòng tháng [2,0] và [1,0], không issues, people refs có cả tên nhóm trước/sau. Cùng fixture537... hiện thêm hai cột NGHI_GIO_GHI_NHAN/NGHI_GIO_THUC và request QA-AT262736-ABSENCE. Chưa mở Safari kết quả hai cột này.

Gates mới: `/tmp/at262736-current-full-unit.log` 1242 tests/151 suites PASS; current-full-e2e115/18 PASS; current-ui51 PASS; current-lint0errors84warnings (trước file TemplateActionSubmenu cuối). Full typecheck sau catalogs PASS; submenu web typecheck PASS. Build isolated mới session78688 chạy trong đúng `load(atBuildRoot)` (rsync mới, không build dist/.next của QA), logs `/tmp/at262736-release-{api,web}-build.log`, cần thu kết quả. API4182 vẫn watch riêng launcher session50026, process tự restart; log cuối healthy. Không chạy build ngay trong worktree QA.

GitNexus full --force mới `/tmp/at262736-late-index.log` 33030nodes/86553edges/1658flows, trước catalogs/submenu cuối nên cuối cùng cần force lại. Đã impact loadTemplateExtraSources HIGH1direct3flows, templateRequestWindows HIGH1direct3flows; options/validate/Board/Standards/Conditions/Roster LOW đã báo. Method people phải disambiguate uid `Method:apps/api/src/modules/attendance/attendance-template.service.ts:AttendanceTemplateService.people#3`; HIGH4direct0resolvedflows đã cảnh báo (plain ambiguous kết quả LOW không phải kết luận cuối). List LOW1direct2flows, RowActionConfiguration LOW1direct2flows. Chưa detect_changes/commit. next-env.d.ts còn generated diff phải kiểm/khôi phục đúng trước commit.

Còn phải làm để hoàn tất ba item: ngữ nghĩa/nguồn MISSIONS HOUR/REAL_HOUR + tránh cộng trùng công tác (engine đã gộp trip vào workedMinutes), HAS_PENALTY của absence chưa có cấu hình nguồn, timestamp OT vì hiện chỉ buckets tổng, TOTAL_SATURDAY_ODD/EVEN/FULL_WEEK chưa có ngữ nghĩa chứng minh; filter thâm niên/custom có quyền; Safari flyout/menu drag-keyboard/tên nhóm và giờ vắng đã sửa; rà toàn luồng mới, build/lint/audit cuối, force GitNexus/detect_changes, tích hợp AT58/main rồi mới authorized production+hậu kiểm. Không phát hành subset hay đánh done giả.



## 11/12 khoảng 19:05 — Chốt thật, nguồn công tác và giờ làm thêm (đang tiếp tục)

Vẫn làm AT-26/27/36 trong worktree `codex/AT-26-27-36-completion`, chưa commit/push/deploy. `git fetch origin` mới nhất vẫn `44644e3` AT58; chưa tích hợp. Cả ba giữ partial. Không có subagent. Browser activity đã đóng sau khảo sát lý do; không takeover. Safari getApp cả display name/bundle đều lỗi cgWindowNotFound, đã hỏi async user mở một cửa sổ Safari trống; chưa có trả lời. Chrome inventory đã đổi: profile Dũng/browser3 có Trial thực sự đăng nhập (đừng dùng browser5 cũ nhầm!). Đã tạo tab riêng Trial769349531 và QA769349534 trong browser3, session “🔎 Hoàn tất bảng công”; không đụng user tabs/draft. CUA bindings `browser`, `trial`, `qa`, `safari` là failed handle. Chrome native move hoạt động với AX/DOMrect nên đã xem được hover source.

Trial thực tế menu Chi tiết có Xem chi tiết / Sao chép đường dẫn / Mở tab mới, không phải hai tab thông tin/công thức. Đã sửa List/submenu theo nguồn; screenshot QA bật submenu phía trái khi sát cạnh phải đúng, ArrowRight vào Xem chi tiết; Trạng thái ArrowRight bỏ nút Hoạt động disabled và focus Không hoạt động, Escape về đúng nút. Tùy chỉnh Alt+Down đã đổi thứ tự tác vụ trong draft, Mặc định rồi đóng không lưu. Menu copy nhấn không báo lỗi, đóng được, nhưng browser clipboard.readText trả trống (có thể khác clipboard native); CHƯA xác minh nội dung đã copy, không ghi đạt. Hydration warning Chrome chỉ body `__processed_UUID__` do extension, chưa thấy lỗi app mới. Submenu mới đo chiều cao thật thay hardcode108 để không tràn với ba mục, và đóng flyout cũ khi hover mục khác; cần hậu kiểm sau sửa cuối. 1caller/2flows LOW List và TemplateActionSubmenu đã impact.

Đơn công tác Trial3022 có Yêu cầu chốt Có. Official https://1office.vn/1office-thong-bao-dinh-ky-cac-tinh-nang-nang-cap-thang-12-2025 xác nhận không yêu cầu thì tự tính, yêu cầu thì chốt thực. Đã sửa recalculate đọc attendanceCloseRequested từ chính sourceRequestId (bounded/scoped), toRequestInputs carries requiresPunches; engine loại cửa sổ require khỏi synthetic presence/forgive. EmployeeDays tắt scheduled_auto_attendance khi request yêu cầu chốt. Mới sửa calculateDay ép missingPunchMode pending khi có requiresPunches để scheduled/half fallback không tự cấp công khi thiếu một lượt. Manual explicit vẫn có quyền override. Target122/4 đạt trước ledger; `/tmp/at262736-required-punch-qa.mjs` thực tế API+DB đã đạt 0punch+autoAttendance=>0, nonrequire=>480,1punch=>0,2punch08:30–17=>450/late30. Fixture f20f6932-c911-4d5d-bca7-c5f13145c208, employee318d0211-1668-4900-9f5f-2330dd2d647c, request0fc71d25-91a1-48ba-b5c4-aff09a68ff1e. Script run-once guard không rerun mù vì đã có2log; file fixturejson. Current shift autoAttendancefalse,requesttrue,2logs. API4182/3182 riêng vẫn sống; không đụng3181/4181.

Mission ledger: DayAbsence sourceKind/sourceRequestId, DayResult MissionCredit[{requestId,bookedMinutes,minutes,nightMinutes,units}], calculateDay tách credit từ presence/lunch/parts/unpaid windows, dedupe trùng đơn, giữ nguyên raw. Nếu manual thay tổng units/minutes thì ledger null, không chia bừa. EmployeeDay shiftParts lưu ledger và toRow policySnapshot templateSourceVersion1 + day-level missionCredits (kể cả ngày không ca). combineShiftResults gộp ledger; splitOvernight phân bổ ledger cùng quy tắc before/carry của raw, có budgets để tổng không vượt raw và giữ tổng. joinContinuous/Gap loại request có absences nên không bị bypass. SourceDay trừ mission khỏi SHIFTS workedMinutes/workUnits/night, DATES CAL_WORK*_MISSION có nguồn thật, no-shift BONUS trừ mission để không cộng đôi. Old/ambiguous ledger null, explicit formula thiếu nguồn báo issue. Không sửa raw totals.

New helpers attendance-template-mission-hours(.spec): booked HOUR từ working spans, REAL_HOUR từ ledger request-specific, missing old returns null. loadTemplateExtraSources selects request.id, MISSION_ID dùng ID thật (trước nhầm code), query còn AND requester scope+approved, thêm OR id từ ledger để lấy trip carry từ kỳ trước. Tạo source row carry date có HOUR0 (không bịa đăng ký), REAL_HOUR thực; nguyên ngày p.days có HOUR net. Template report tải windows khi MEETINGS hoặc MISSIONS. `/tmp/at262736-mission-api-qa.mjs` đã đạt thật templatef20... BOOKED_TRIP8,ACTUAL_TRIP7.5,SHIFT_HOURS0,MISSION_HOURS7.5,TOTAL_HOURS7.5,issues[]. Safari chưa kiểm; Chrome QA ô08/12 hiển thị7.5 đỏ, DOM cột công thức8/7.5/0/7.5/7.5. Target mission carry143/7 đạt (trước OT spans/strict missing fix cuối). Fullunit1260/152 đạt sau ledger ban đầu, trước calendar/carry/OT cuối; không coi là gate cuối.

Trial dictionary tháng TOTAL_FULL_WEEK mô tả tuần có đầy đủ các thứ; mới thêm templateCalendarTotals dùng tuần T2–CN trọn trong dates (không floor ngày/7). Dùng chung công thức MONTH và custom công chuẩn, thêm thứ2–6/TOTAL_FULL_WEEK vào whitelist standards. 2 helpercases và target37/5 đạt, cần test công thức/custom standard thực tế. TOTAL_SATURDAY_ODD/EVEN vẫn chưa xác định tuần tháng hay năm; tìm web chính thức không có nguồn hữu ích, chưa đoán ISO. Không coi đã parity.

OT timestamps đang nối: DayResult overtimeSpans/carryOvertimeSpans, finish union request/fixed/gap overtime windows khi tổng khớp raw, manual không khớp=>null; fixedOvertime carry spans chuyển qua EmployeeDays, combine gộp và toRow snapshot top. TemplateOvertimeSpans kiểm tổng/bucket/overlap, tách ranh6h/22h, giữ mốc ngày qua đêm, không bịa giờ cho số nhập tay. New helper(.spec) và SourceDay dùng spans nếu khớp, fallbackbucket cũ để giờ tổng vẫn có, timefields thiếu sẽ báo lỗi khi tham chiếu. Mới bỏ cut0h (cùng NIGHT thì không tách row tăng meal count vô cớ). Target trước chỉnh cuối141/6 đạt; target hiện session97890 `/tmp/at262736-overtime-final-targets.log` cần thu. API typecheck mới nhất trước strict last passed, cần chạy lại. Chưa actualAPI/Chrome OT timestamps mới.

Trial lý do vắng: từ Approval→Cài đặt→Danh mục→Lý do vắng mặt URL `/settings/approval-settings-category?name=personnel_meeting_types`. Header thực tế Yêu cầu chốt/Tính công, form Tạo mới có reason,max,đơn vị,requirePunches,counted,status,department/position/person,mô tả, KHÔNG có HAS_PENALTY. Đã Hủy bỏ không lưu. Dictionary legacy có HAS_PENALTY nhưng chưa có nguồn cấu hình chứng minh; không gán personal=phạt. Chưa triển khai catalog mới vì đây LV17/source semantics chưa xác minh phạt. Main schema không generic custom field, chỉ profileData gồm cảPII/health, đừng lôi toàn bộ dưới attendance quyền.

GitNexus force19:01 `/tmp/at262736-overtime-index.log`33155nodes86929edges1659flows, trước laststrict+noMidnightcut. Impact missionCredits HIGH1direct3flows, evaluateFormulas HIGH1direct3flows, standardsFor HIGH2direct3flows, validateStandards HIGH3direct3flows, SourceDay/toRow/extra/EmployeeDays HIGH đều đã cảnh báo trước sửa. CalculateDay LOW3direct2flows, fixedOT LOW1direct0resolved, splitOvernight/combine LOW1direct2flows. NewOT helper lần1 UNKNOWN vì chưa index; sau force HIGH1direct3flows, đã cảnh báo rồi mới chỉnh. Cần force/detect cuối trước commit.

Tiếp: thu target mới, test helpercalendar tích hợp standards + OT snapshots/carry, API QAOT thật, xử lý các từ khóa có nguồn còn thiếu/bộ lọc tenure/custom có quyền, clipboard feedback/actual verification, Safari theo reply, fulltype/unit/e2e/UI/lint/build/audit, review/detect/integrateAT58, authorized production + hậu kiểm. Không dừng ở subset hoặc setdone giả.

## 11/12 khoảng 20:45 — 57 bộ lọc, quyền HR và bản production build đã QA

Worktree `codex/AT-26-27-36-completion`, core đã commit local `1b2119b`, đã rebase lên `origin/main` `44644e3` (AT-58 ghim cột). Chưa push/deploy. Bổ sung HR dưới đây chưa commit. Cả ba item vẫn partial; không báo hoàn tất trong khi còn thiếu chứng minh nguồn.

Đã khảo sát thêm bằng UI thật Trial/Hồ sơ nhân sự: nơi sinh/quê quán/quốc tịch là location/catalog; giới tính/hôn nhân/nghĩa vụ/giáo dục/vùng lương/GPS là select/catalog; huyết áp/nhịp tim/nhóm máu/chiều cao/cân nặng là text, không tự đổi thành số. Ngày hiện tại là nhóm so sánh ngày công ty với trường ngày +/- số ngày, 5 toán tử gte/lte/gt/lt/eq. Các scratch conditions nguồn không áp dụng/lưu, đã reload về s=HQ_788.

Triển khai thêm 30 trường HR từ whitelist profileData hiện hữu và điều kiện ngày tương đối: tổng57 (26cũ+30HR+1ngày). Không lấy JSON tùy ý/CCCD/ngân hàng/thuế/tiền lương hoặc ciphertext. HR chỉ được chọn/đọc mẫu nếu có grant HR company thật, không tin claim hay resolve-fallback-self. Migration mở rộng `20261211202000_attendance_template_hr_filters`: cờ hrFilters do backend suy ra cả tham chiếu gián tiếp Ngày hiện tại→Ngày sinh, không nhận cờ payload. Visibility áp dụng list/detail/people/report/import/phân ca/payroll. Personal chỉ truy vấn facts của chính employeeId đăng nhập (candidateIds), không lấy hồ sơ người khác để lọc.

QA thật `/tmp/at262736-hr-qa.mjs` +log đạt7 trường hợp save/reopen/options/membership/report; fixture `799b6c95-77fd-48f0-ac3f-eaf88f0ee7e4`. JWT admin và haianh thật, chỉ sửa tạm quyền tài khoản trong QA clone, finally đã restore. Không HR→deny; HR department→deny; HR company→allow; revoke→deny ngay; template thường vẫn xem được. Dữ liệu giả có tax/bank marker không lộ. Migration chỉ áp dụng clone `helios_at262736_qa_20261211`, chưa production.

Chrome QA3182 đã thấy đủ57 lựa chọn, chọn Giới tính/Nữ cùng Ngày hiện tại >= Ngày sinh+0, save về đúngdetail/general, roster chỉQA-AT26-HR-A, mở lại giữ3điều kiện. Hủy không lưu thêm. Build API và web webpack với NODE_ENV=production đã đạt, logs `/tmp/at262736-hr-final-{api,web}-build.log`. Lượt Turbopack mặc định thất bại do node_modules symlink ngoài temp-root; đã dùng đúng webpack như pipeline production, không sửa code để né lỗi. Bản production build riêng web3183 chạy qua `/tmp/at262736-prod-web.cjs` trỏ API4182, không phải đã deploy thật. Chrome3183 đã mở detail/form/cancel, reportOT hiển thị tổng1.375/chuẩn24/OT3h/đêm1h/tuầnnguyên3, cá nhân26/26 và6/208 với OWN_TOTAL6, console không có error. Report header pinned STT/Mã/Họ tên z8,left0/50/180; Phòng ban top-sticky z2,leftauto, không nằm trên cột ghim.

Gates HR:1285unit/155suites,115e2e/18,53UI đạt. API/webtypecheck mới saucandidateIds đạt. Lint0errors85warnings đạt. Featureaudit trước docs mới đạt, cần strict cuối. GitNexus force mới `/tmp/at262736-hr-index.log` xong; phải detect_changes staged trước commit. Các impact HR đã làm/trình bày trước sửa: visibleAttendanceTemplates,loadTemplateSubjects/loadTemplateFilterFacts/templateFactMatches/validTemplateFilter/templateFilterWhere CRITICAL7flows; existing HIGH; các consumers UI/import/payroll/shift/personal LOW. Không subagent.

API QA watch từng giữ output lỗi imports cũ sau thay file; đã dừng CHỈ cây QA12695/12713/23604, chuyển dist/tsbuildinfo sang backup `/var/folders/t1/tfc42xzn021gcs64llfcr8mc0000gn/T/at262736-api-cache-n1w4ryyd`, khởi động mới session85576, child24644/4182 healthy. Không xóa dữ liệu, không dừng3182/userdraft hoặc3181/4181. Isolated build root vẫn `/var/folders/t1/tfc42xzn021gcs64llfcr8mc0000gn/T/helios-at262736-build-Xazuoq`; prod-QA3183 session75546.

Còn chưa đạt: TOTAL_SATURDAY_ODD/EVEN chưa chứng minh tuần năm/tháng; draft Trial QA riêng `parityDraft`769349566 vẫn chưa lưu, đang chờ async approval cũ, đã markHandoff lại. HAS_PENALTY nguồn thực chưa chứng minh; hạ tầng trường tenant tùy biến/nhóm nhạy cảm ngoài whitelist chưa tương đương toàn126nhãn Trial. Safari retry20:35 vẫn cgWindowNotFound, async mở cửa sổ trống chưa trả lời; thay đổi cuối mới Chrome/API, không nhận Safari đạt. Không takeover pending. Giữ browser Dũng4/stable extension1951bb19-d81b-4cca-b6d4-28eeddff181a; mới own productionQA769349569, không đụng userdraft. CUA đã complete. Cần tiếp tục các phần còn, cập nhật docs/audit/index-detect/commit, rồi mới push production đủ phạm vi.

## 11/12 khoảng 20:50 — Sửa khác biệt mới phát hiện giữa Danh sách và Đối tượng

Đối chiếu lại nguồn550 edit bằng tab riêng, đổi Loại đối tượng trong draft, KHÔNG lưu: Đối tượng có ba điều kiện mặc định Phòng ban/Vị trí/Chức vụ; Danh sách chỉ hai Phòng ban/Vị trí. Thông tin trước đây ghi cả hai có2là sai và đã sửa. Trial có nhãn Ngày áp dụng từ/đến, ngày trống nhãn nằm trong control, icon lịch bên phải; không có đoạn giải thích riêng làm tăng khoảng cách trước trường tháng tính lại. Đã sửa defaultblank/legacyconditions3 trong criteria, giữlistroster2, nhãn Chức vụ thay Chức danh ở roster, Hàng tháng thay Cùng tháng, ngày trống/filled và monthlabel bằng CSS riêng componentHelios; bỏ đoạn trợ giúp và giữ title. Source đã Hủy về view550, không lưu cấu hình. GitNexus các hàm Board/blank/legacyConditionGroups/TemplateConditions/TemplateRoster LOW1–2direct1–2flows, đã báo trước sửa.

Chrome3182 tạo mới→Đối tượng đủ3→Danh sách đúng2→Hủy đạt; ảnh thấy ngày trống, tháng và spacing giống mẫu hơn. Webtypes/targetlint đạt. Isolatedwebbuild cũ3183 chưa bao gồm đổi form này; đang build lại `/tmp/at262736-late-form-web-build.log`, cần kiểm cuối trước restartown3183. API không đổi sau HR gates. API QA HR bổ sung selfservice JWThaianh khi khôngHR vẫn xem projection đúng1ownrow/khôngHRfacts/khôngngười khác; companydetailHR404. `/tmp/at262736-hr-qa.log` đạt và quyền clone đã restore finally. FixtureHRfilter799b... được script trả về2criteria nhưbancũ sauChromeextraNữđãlưu trước (không giữ tiêu chí thêm Nữ ởfixture nữa).

GitNexus staged28files146symbols68flows CRITICAL, comparemain157files1761symbols239flows CRITICAL; đã thông báo68flows. Có thêmUIunstaged sau detect nên phải stage/reindex/detect lại trước commit. Strictaudit0errors/0unguardedroutes. Chưa push/deploy,3itempartial, sourcecalendarQAapproval vàSafariwindow vẫn chờ.

Bổ sung nghiệm thu20:55: isolatedwebbuild chứa sửaformcuối đã exit0 (`/tmp/at262736-late-form-web-build.log`), own3183 restart session94667. Chrome3183 create→criteria đủ3điều kiện→Hủy vềcatalog, ngày trống/filled và tháng tính lại đúng, chu kỳThángkếtiếp khôngellipsized (spanclientWidth=scrollWidth=84), consoleerror[]. CUAcomplete,parityDraftđãmarkHandoff. NguồnTrial550 đãHủyvềview, khônglưu. GatesAPI1285/115/UI53 vẫnđúng; lastUIonlytypes+targetlint+build+browserđạt.


### AT-26/27/36 — hằng số Excel và lịch thực tế Trial

Đã đối chiếu mẫu QA551 được phép lưu trên Trial: hằng số cần`=`, hai kỳOctober2026/July2027 trả233/chuẩn2, cùngkếtquảQAHelios. Chuyển đổi cấu hìnhcũ giữ kếtquả/snapshot; 1291unit/115e2e/53UI/types/lint/audit/build đạt. Khảo sát29trườngtenant trongCustomizer vàformreason vắngmặt; HAS_PENALTY mới chứng minh0của2đơncụthể, chưa suyđoán. Các bước mới kiểmChrome+API, Safariwindowlạikhôngtìmthấy; chưanghiệmthuSafari/cuốicùng/production. Xem testreport2026-12-11-attendance-template-completion.

## 12/12 — AT-26, AT-36: thêm điều kiện hệ thống và nghiệm thu Safari

Đối chiếu Trial bằng Chrome profile Dũng (extension1951...), form QA551. Đã quan sát Số CMT/CC/CCCD dạng từ khóa; nơi cấp CCCD dạng tra cứu; ngày giấy tờ dạng lịch; ngân hàng/loại hộ chiếu danh sách nhiều; nơi đào tạo dạng từ khóa. Trường tableplus hiển thị chính trường gốc với ô khóa “Không hỗ trợ tìm kiếm”, không phải bộ chọn các cột con. Tất cả bản nháp khảo sát được Hủy, không thay dữ liệu nhân sự Trial.

Bổ sung 15 điều kiện nguồn typed HR: số/ngày/nơi cấp CCCD, số/ngày cấp/ngày hết hạn/nơi cấp/loại hộ chiếu, mã số thuế, số/tên tài khoản/ngân hàng chính, nơi đào tạo, tài khoản liên kết và số tệp đính kèm. Whitelist builtin độc lập với tenantfields; danh sách lựa chọn dùng mã ổn định và không gửi số định danh/ngân hàng vào options. Đọc dưới quyền HR company + Sensitive company thật; preview giao với phạm vi chấm công. Định danh mã hóa ở nguồn được giải mã nội bộ đúng ngữ cảnh, không đọc JSON tùy ý.

Safari native QA3184 (proxy loopback tới production-webpack3183) đã chọn nơi cấp CCCD của synthetic employee, thêm tableplus, xác nhận một ô disabled/không toán tử, lưu→mở lại còn đúng hai điều kiện có hiệu lực. Hủy đóng về danh mục, giữ draft người dùng tab3. Registry19fields không tăng số lượng để giả danh trường hệ thống. Bộ chọn điều kiện sắp thứ tự theo nhãn thực tế Trial.

QA API15 điều kiện/save-reopen/membership/report/primary-bank/department-bound/revoke/encrypted-source đạt; custom12ca và freeze/self regression đạt sau tính lại đến12/12. 1327unit/160suites,115e2e/18,55UI,API+webtypes, lint0errors85baselinewarnings, strictfeatureaudit, isolatedAPI+webwebpackbuild đạt. Chưa phát hành/đóng AT26/27/36. Còn nhóm suy ra/nguồn cấu hình chưa đủ (tuổi/ngày kỷ niệm/hợp đồng/lương/chữ ký số...), HAS_PENALTY case1 và bảo vệ giá trị điều kiện nhạy cảm trong cấu hình/audit cần xử lý trước production.

## 12/12 — AT-26 / CORE-21: bảo vệ giá trị điều kiện nhạy cảm

Nhóm có custom/builtin sensitive filters được lưu trong envelope mã hóa tại AttendanceTemplate.criteriaGroups; truy vấn danh sách/chi tiết chỉ giải mã sau kiểm quyền. Bộ nạp đối tượng giải mã trước validation và chỉ đọc facts của candidateIDs trong bảng công cá nhân; thiếu provider/cipher hỏng báo lỗi, không mở rộng danh sách. Thay đổi kiểu trường vẫn bị chặn nếu mẫu đã mã hóa đang tham chiếu. Nhật ký chỉ giữ field/operator/ref/số giá trị; báo cáo sống và kỳ chốt không trả criteria. Đã đăng ký envelope vào PII key rotation có CAS.

Thêm lệnh `npm run pii:protect-attendance-filters -w apps/api -- --dry-run` / `--apply` để bảo vệ legacy config/audit/snapshot metadata. Chỉ sửa metadata criteria của snapshot, giữ nguyên totals/items/progress và updatedAt. Chạy preview trước khi apply; có concurrent phải chạy lại. JSONB key-order/undefined được chuẩn hóa để chạy lại không ghi thêm. Đã chạy CHỈ QA clone: kiểm tra lại toàn customTemplates đều mã hóa, authorizedreopen đúng, live report không queryvalues, audit mới không identifiers, migration rerun0 thay đổi. Production chưa chạy.

QA custom12cases +freeze/selfprojection sau sealing đạt. 1337unit/162suites,115e2e/18,API+webtypes,lint0errors85baselinewarnings; storage4targetpostnormalize và isolatedAPIbuild đạt. Chrome QA3182 mở và lưu lại custom template đã mã hóa đạt. Safari UI15builtin/tableplus đã đạt ở checkpointc761070; hậu kiểm backend sealing trên Safari chưa thực hiện được vì native cgWindowNotFound cảdisplayname/bundle, không yêu cầu user đăng nhập lại. Trial QA551 nay đổi danh sách chỉMK003/BÙIQUYỀN, hiệu lực từ01/09/2026, báo cáo tháng9 đã Thêmngười+Tínhtoán nhưngprogress0; chưa có kết quảHAS_PENALTYcase1, không kết luận0. Không sửa/duyệt lại đơn325.

## 12/12 — AT-26/36: ảnh CCCD, tên hợp đồng và trạng thái khóa ô giá trị

Đã đối chiếu trực tiếp Trial: ảnh mặt trước/mặt sau đều có giá trị1Đãcó/0Chưacó; Tên hợp đồng đang áp dụng và Loại hợp đồng đang áp dụng cùng53lựa chọn ID/nhãn. Bổ sung hai điều kiện ảnh dựa EmployeeDocument đúngnhóm và identitydocument filerefs; tên hợp đồng lấy cùng catalog hợp đồng đang có hiệu lực. Không truy cập số định danh, nội dung ảnh hoặc tiền lương khi đọc trạng thái ảnh/hợp đồng. Fixedenum từ chối mã ngoài0/1. Khi toán tử không cần giá trị, giữ ô disabled như source thay vì làm biến mất. Các bản nháp khảo sát được Hủy.

ActualQA ảnh: presign→PUT objectstorelocal→complete→gắn ảnhPNG1px vào ownsynthetic employee, frontĐãcó đúng, frontChưacó bị loại, backChưacó đúng, unknown400. API tên hợp đồng: options/preview giống loại HĐ/save-reopen/people/report đúng. Chrome production-webpackQA3184: chọn frontĐãcó/lưu/mở lại còn đúng lựa chọn, empty giữ1disabledtextbox; tìm mẫu hợp đồng trong danh mục→menuSửa→đọc lại điều kiện/tênHĐ→Hủy→Đi tới bảng công→hiển thị1nhân sự đạt. Fixturee155… naychar+front1; reruncustomQA sẽresetcharonly.

1340unit/162suites,115e2e/18,55UI,API+webtypes,lint0errors85baselinewarnings,strictaudit và isolatedAPI/webwebpackbuild đạt. Chưa push/deploy; cả3ATpartial. Đã nhờ mở lại cửa sổ SafariQA vì nativegetApp không nhận cửa sổ (không phải yêu cầu đăng nhập lại), chưa có phản hồi; UI lượt này chỉ Chrome. TrialHAS_PENALTY tiếp tục kiểm chứng:3approvedabsenceCó/Không trảCOUNT3/SUM0; caseKhông/Không ở nhân sự khác không có ca nênkhông cónguồnMEETINGS, không dùng để suy flag0/1. Giữ thiếu case1 rõ ràng.

## 12/12 — AT-26/36: ngày điều chỉnh lương theo kỳ đang hiệu lực

Đối chiếu trực tiếp Trial hồ sơ QA13147 bằng form Sửa → Công việc: hai khoản net1,234,567/P12,345,678 đã lưu trong kỳ01/12/2026; thêm kỳ tương lai01/01/2027 và mở lại xác nhận cả hai kỳ. Điều kiện Ngày điều chỉnh lương bằng01/12 khớp1, bằng12/12 hoặc01/01/2027 khớp0. Đây là ngày bắt đầu kỳ đang hiệu lực, không phải ngày thao tác hay kỳ mới nhất tương lai. Đính chính ghi chú trước nói các khoản không lưu: popup Lương không hiển thị đủ; form đầy đủ đã chứng minh chúng tồn tại. Tất cả chỉ trên nhân sự QA, các bản nháp mẫu551 đều Hủy.

Thêm builtin:salaryEffectiveDate vào metadata chung theo đúng thứ tự Trial, dùng lịch chọn ngày/gõ ngày/toán tử ngày chung. Reader chỉ select employeeId/effectiveFrom của SalaryProfile đang hiệu lực theo ngày công ty, giới hạn candidateIds, không đọc hay giải mã khoản tiền. Quyền HR+hồ sơ nhạy cảm hiện có được giữ; thêm grant xem lương toàn công ty. Metadata không có quyền lương ẩn đúng trường này nhưng vẫn giữ các bộ lọc hồ sơ khác.

Thêm quan hệ AttendanceTemplateAccessRestriction(kind=salary), ghi/xóa cùng transaction lưu mẫu; không thêm scalar vào model mẫu. Bộ lọc quyền chạy trước phân trang và chặn cả chủ mẫu khi bị thu hồi quyền, áp cho danh mục/chi tiết/people/report, Import, mẫu phân ca/lịch phân ca, nguồn bảng lương và báo cáo tổng hợp theo mẫu. Phát hiện báo cáo theo mẫu trước đây tự dùng predicate người xem; đã chuyển sang predicate chung để không vòng qua quyền HR/nhạy cảm/lương. Migration20261212032500 chỉ đã áp trên clone QA, chưa production.

QA API thật5ca ngày hiện tại/ngày tương lai/trống/không trống/ngày tương đối qua preview→lưu→mở lại→people/report đạt. Chuyển grant sangdepartment rồi thu hồi: metadata ẩn, preview403, detail/people/report404, danh mục và bộ chọn phân ca/lương không có mẫu, lịch phân ca và báo cáo work-time404; khôi phụccompany mở được. Xóa riêng điều kiện lương gỡ restriction atomic, các điều kiện tác giả vẫn dùng được dưới quyền HR. Chốt kỳ, đổi ngày nguồn riêngQA01/12→02/12: preview0, báo cáo chốt vẫn1 và không lộcriteria; mở chốt0, finally khôi phục ngày nguồn01/12. Các script/log/tmp/at262736-salary-date-* giữ bằng chứng, fixture92df586a-1e4e-4251-a082-0a1b2dc8b122.

Chrome3184: mở Sửa thấy01/12, đổi01/01/2027/lưu→0; mở lại giữ01/01/2027; đổi về01/12/lưu và chờ danh sách→đúng1QA. Không thay style, dùng control chung đã đối chiếu. Safari retry vẫn cgWindowNotFound, chưa kiểm lượt mới trên Safari. 1367unit/166suites,115e2e/18,typesAPI,lint0errors85baselinewarnings,audit0,isolatedAPIbuild đạt. GitNexus visibleAttendanceTemplates CRITICAL7direct/7flows và builtinreaderHIGH2direct đã thông báo trước sửa. Chưa phát hành, cả3item giữpartial; còn17nhãn hệ thống chưa có nguồn tương đương và HAS_PENALTY case1 chưa chứng minh.

## 12/12 — AT-26/36: ngày bắt đầu làm việc gốc

TrialQA13147: tạo kỳ nghỉ không lương dài hạn04–06/12 qua Trạng thái, để checkboxđóngtàikhoản khôngchọn. Hệ thống tự thêm mốc quay lại07/12; hồ sơ hiệnĐanglàmviệc, không có tài khoản, ngày bắt đầu gốc01/01/2026 giữ nguyên. Trên draftmẫu551 với mãQA: Ngày quay trở lại làm việc=07/12 khớp1; Ngày bắt đầu làm việc=07/12 khớp0 nhưng=01/01 khớp1. Hai điều kiện Nghỉ việc từ ngày=04/12 vàđếnngày=06/12 đều0 khiđãquaylại; chưađượcphépsuylàlấykỳnghỉlịchsửgầnnhất. Cácdraft551vàpopuptrạngthái đãHủy; kỳnghỉQA lịch sử giữchođốichiếuvàcleanupcuốitask.

Thêm workStartDate đúng nhãn/thứ tự Trial, ánh xạ Employee.startDate trong SQL/các toán tử trống/ngày, options và nguồn so sánh ngày tương đối; không lấy ngày của lần quay lại. Giữquyềnngàyvàolàm hiện có. Không migrationmới. API5ca eqngàygốc/eqngàyquaylại/trống/khôngtrống/ngàyhiệntạitươngđối qua metadata→preview→save/reopen→people/reportđạt. Fixturec95017ff-adb4-4184-ac13-a18738c814d4, chỉQA-AT26-WORKSTART. Chrome3184bảnwebpackmới:Sửa01/01→07/12/lưu0; mở lại07/12; đổi01/01/lưu1. Controlngàychung, khôngsửastylemới. Safari vẫnthiếucửasổ, khôngclaimđãkiểmSafari.

Gates1368unit/166,115e2e/18,58UIpolicy,typesAPI vàwebbuildtypecheck,lint0/85,audit0,API+webpackbuildPASS. GitNexus trước sửa compiler/facts CRITICAL2direct/8flows đãthôngbáo. Chưapháthành,3itemvẫnpartial. Tổng84nhãnhệthốngđãcónguồn, còn16nhãn. NguồnChứngchỉđãxemriêng: Loạichứngchỉthamchiếudanhmụcthật19lựachọn,khôngphảitên/sốhiệuchứngchỉ;Helioshiện5lựachọntĩnhvàQualification.namefallback, cầnnốidanhmục/kiểuthậtthayvìaliasname. SourceUIcũnghiệnkhốiNgạchbậcvịtrítrongdònglương,khôngsuyLươngvịtrí=P1nhậptay.


## 12/12/2026 — AT-26/36 + HR-24: danh mục loại chứng chỉ

Đã đối chiếu Trial hồ sơ/chọn loại/dấu cộng và bộ lọc ID, thực hiện danh mục có guard/audit/version và liên kết dữ liệu riêng. Form thêm và sửa chứng chỉ dùng API thật; bộ lọc dùng đúng loại, giữ loại ngừng dùng và không đoán từ dữ liệu cũ. Chrome3184 đã kiểm tra tạo loại→lưu/mở chứng chỉ→lưu/mở bộlọc→đúngnhân sự; form thêm hồ sơ mới giữ loại; Escape/Hủy/mởlại đạt. API preview/save/membership/report, freeze/self và thu hồi quyền đạt.1376unit/169,115e2e/18,58UI,types/lint0errors/audit0/API+webbuild đạt. Safari chưa có cửa sổ điều khiển, chưa ghi đạt. Migration chỉcloneQA;3AT vàHR24 giữpartial, chưapush/deploy. Chi tiết trong báo cáo nghiệm thu AT26/27/36.


## 12/12 — AT-26/36: hạn thử việc theo lần khai báo cuối (đã nghiệm thu)

Trial: QA13147 chỉ hợp đồng thử việc7307 loại67,12/12/2026–09/02/2027: filter ngày09/02 khớp1,10/02 khớp0. Phép thử sửa7307 thành quá hạn KHÔNG lưu vì kiểm tra lương/ngày ký (hồ sơ có các kỳ lương QA cũ); đã bỏ bản nháp bằng mở lại view và xác nhận kỳ gốc còn12/12–09/02. Không lấy phép thử lỗi làm bằng chứng.

Tạo riêng QA13149 codeQA_AT26_PROBATION_1212/nameQA AT26 Probation1212/join01/01/2026, không cấp tài khoản/không quy trình tiếp nhận. HĐ7308 loại67,01–11/12/2026 đãHết hiệu lực: ngàyhếtthửviệc11/12khớp1. HĐ7309 loại67 tươnglai01/01–01/03/2027: filter01/03/2027khớp1,11/12/2026khớp0. HĐ7310 loại8 chínhthức02/03/2027–01/03/2028 khôngthayhạnthửviệc:01/03/2027vẫn1. Cuối cùng nhập lùi HĐ7311 loại67,01–30/11/2026 (viewĐãthanh lý):30/11khớp1,01/03/2027khớp0. Như vậy dùng lần khai báo thử việc gần nhất, không ngày có hiệu lực mới nhất/currentcontract, không cả tập ngày; giữ cả hợp đồng hết hạn/đã thanh lý. Tất cả chỉQA, bỏ nhóm lương trống trước mỗi tạo, Ký số không chọn, không gửi tài liệu/thông báo. Mẫu551 mọi bảnnhápHủy, giữformula300/thànhviên13147.

Helios thêm builtin:probationExpiresOn kiểu date, nguồnContractType.isProbation; truy vấn chỉemployeeId/endDate, theocreatedAt/idgiảm, lấy1mỗiứngviên. Không lọc ngày hiện tại/trạngthái, không suy từtênloạihợpđồng haylương. Nguồn cấu hình/nhập hợp đồng sẵn có, không cần migration. Metadata/menu/ngày/tươngđối/quyền HR+Sensitive dùng chung, không thêm quyền xem lương.

QA API clone4182 5ca eq/ngàytrước/empty/notEmpty: preview→save/reopen→people/report đạt;Abackdated/Bordinary/Cfuture/Dexpired; trạng thái terminated vẫn giữ hạn. Thu hồiSensitivecompany: metadataẩn/preview403/detail404; khôngSalarygrant vẫnđúng. Freeze/self: đổiendDate riênghợpđồngQA bằngDB trongphépthử→preview0,report/selfchốtgiữ1vàkhôngcriteria, mởchốt→0/self404;finallykhôi phụcendDate vàliên kếtHaianhclone. Đây là thử snapshot khi nguồn thay đổi, không khẳng định UI cho sửa hợp đồng đã thanh lý. `/tmp/at262736-probation-{qa,freeze-qa}.log`.

Chrome3184 metadataAPItrực tiếp trênbảnwebhiệncó: sửa mẫu c40d5f25 ngày01/03/2027→lưuđúngQA-C, mởlạigiữngày, đổi30/11/2026→lưuđúngQA-A. KhôngsửaCSS/componentweb tại bước này; thứ tự menu/ngàytyped wrapper sẵn có.1378unit/170suites,115e2e/18,58UIpolicy,APItypes/APIbuild,lint0/85,audit0 đạt. Web đang dùng build chứngchỉ đãđạt, không cówebcodechange. Safari chưacówindow, chưađạtSafari.86nhãnhệthống/100,còn14;3ATpartial/chưa phát hành.

Lưu ý trạng tháiTrialQA13147 mới: tạoHĐ7307 đãđưaĐanglàmviệc từ12/12 vàthay sựkiệnreturn16/12 tươnglai trongtimeline; nghỉ10/12 vẫntronghistory. Vì vậy proofleavefrom10/to15/return7 bên trên thuộc thờiđiểmTRƯỚC tạoHĐ7307, không dùngcho current sauhợpđồng. QA13147vẫngiữngàygốc01/01,birth29/02,bankFIRST/SECOND,certificateIELTS và2kỳ lương cũ.13149+7307–7311cũngcầnthu hồi recoverable cuốitask.
