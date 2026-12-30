# Đối chiếu Hồ sơ của tôi · 30/12/2026

## Phạm vi AU-05, HR-27, HR-28

Đã mở trên Chrome [HOFF local](http://127.0.0.1:3276/user/profile) từ `e7d4466` và [1Office Trial](https://trial.1office.vn/user?customMenu=user-board-profile) trong cùng hồ sơ trình duyệt. Kiểm tra thêm [1Office công ty](https://srg.1office.vn/user?customMenu=user-board-profile) bằng phiên đăng nhập sẵn trong hồ sơ Chrome khác. Cả hai phiên 1Office đều vào mục Hồ sơ cá nhân. Quyền hai phiên có khác nhau. Không cấp tài khoản mới trên 1Office, không ghi dữ liệu ở đó.

HOFF dùng cơ sở dữ liệu QA riêng. Tài khoản `qahoso3012` liên kết hồ sơ `QA-HR27-3012`, trạng thái hoạt động, nhóm Nhân viên, vai trò user. Đã xác nhận đăng nhập, đúng mã và tên tài khoản trên hồ sơ. Không gửi thư mời. Đã lưu địa chỉ giả, tải lại để xác nhận ghi thành công, xóa địa chỉ thử rồi tải lại và kiểm tra giá trị trống.

## Khác biệt trước khi sửa

| Mục | 1Office | HOFF local |
| --- | --- | --- |
| Điều hướng | 7 tab. Bảo hiểm & Phúc lợi đứng thứ 4, kế tiếp là Lương & Phụ cấp, Thông tin phép, Thông tin nghỉ bù. | 6 tab. Bảo hiểm & Phúc lợi đứng cuối. Thiếu tab nghỉ bù. |
| Thông tin chung | Có Đào tạo. Các thẻ ý thức, hiệu quả, công nợ, tài sản hiển thị số. Trial còn có Kỹ năng làm việc. | Có thông tin nhân sự, tiếp nhận hồ sơ và quá trình làm việc. Thiếu thẻ Đào tạo. Một số chỉ số cố định ở dấu gạch ngang, kể cả khi gắn nhân viên thật. |
| Sơ yếu lý lịch | Thông tin, giấy tờ, ngân hàng và ảnh. Trial còn có gia đình, chứng chỉ, học tập và kinh nghiệm. | QA thấy thông tin, giấy tờ và ảnh. Hồ sơ trống nên chưa kết luận về các nhóm có điều kiện. |
| Công việc & Hợp đồng | Công việc, danh sách hợp đồng và quá trình làm việc. | Mở trực tiếp tab thành công. Liên kết từ thẻ ở tổng quan lại dẫn đến trang quản trị và báo không tìm thấy hồ sơ. |
| Bảo hiểm & Phúc lợi | Cả hai phiên có Mức đóng BHXH và Lịch sử khai báo. Trial có Chế độ phúc lợi. | Có thông tin cơ bản, bảo hiểm và phúc lợi. Lịch sử khai báo chỉ tải khi có quyền quản lý. Mức đóng phụ thuộc dữ liệu và chưa được so với hồ sơ có phát sinh. |
| Lương & Phụ cấp | Bản công ty có tổng quan, lương thực nhận, tổng lương, thưởng, phạt và lịch sử. | Đủ sáu nhóm tương ứng. QA chưa phát sinh lương nên chỉ đối chiếu được bố cục. |
| Thông tin phép | Có bảng năm, bảng tháng và lịch sử sử dụng ngay trong Hồ sơ. | Chuyển sang Đơn từ → Quỹ phép tại `/user/requests/balances`. Mất thanh tab hồ sơ. |
| Thông tin nghỉ bù | Có bảng năm, bảng tháng và lịch sử riêng. | Không có tab tương ứng trong Hồ sơ. Chưa đánh giá phép tính ở phân hệ Đơn từ. |
| Cập nhật | Trial có Thông tin, Thông tin chờ duyệt, Lịch sử. Xem được giá trị cũ và mới, bước duyệt, người duyệt. Nút bị khóa trong phiên công ty. | Liên hệ cho lưu ngay điện thoại, email cá nhân và chỗ ở hiện nay. Đề nghị sửa từng trường kèm lý do. QA có 15 lựa chọn. Thiếu hai tab theo dõi ngay trong hộp cập nhật. |
| Tải lên | Cả hai phiên có nút Tải lên với nhãn Thêm tài liệu. | Thanh thao tác cá nhân QA chỉ có Cập nhật. |

## Cách tái hiện trên bản gốc

1. Mở Thông tin chung → Quá trình làm việc → Xem quá trình làm việc. HOFF báo “Không tìm thấy hồ sơ nhân sự”. Trong `apps/web/components/user/profile-board.tsx`, `WorkHistoryPanel` gọi `profileTabHref("work", employee)` nên mặc định `isSelf=false`. Trang `apps/web/app/user/page.tsx` chuyển sang `UserProfile` khi có `employee-profile` và mã hồ sơ. Bấm tab Công việc & Hợp đồng dùng `user-board-profile` và mở được `MyProfile`. Cần giữ ngữ cảnh cá nhân và giữ nguyên phân quyền.
2. Kiểm tra `AwarenessPanel`, `WorkEffectPanel`, `DebtPanel`, `AssetPanel` trong `profile-board.tsx`. Với đối tượng employee, mã đặt cố định dấu gạch ngang ở chỉ số ý thức, tỷ lệ hoàn thành công việc, tổng công nợ và tổng giá trị tài sản.
3. Kiểm tra `profileTabs`, `profileTabHref` và chuyển hướng `furlough` trong `my-profile.tsx`. Khi bổ sung hồ sơ cá nhân, cần giữ quyền xem dữ liệu của chính mình.
4. Kiểm tra `ProfileBenefitContent` ở nhánh `manage` và `my-profile-update.tsx`. Cần xác định quyền và cấu hình cập nhật của công ty trước khi thay đổi trường được phép lưu trực tiếp.

## Kiểm thử ban đầu

Bộ `apps/api/test/my-profile.e2e-spec.ts` đạt 6/6 với xác thực và dữ liệu mô phỏng. Đăng nhập, điều hướng và lưu liên hệ được kiểm tra riêng với dịch vụ local thật. Chưa gửi đề nghị cho người duyệt, chưa tải tài liệu, chưa so số tiền hoặc số dư với dữ liệu tương đương.

## Bản đã sửa trên HOFF local

Đã mở lại 7 tab trên 1Office Trial và kiểm tra trên Chrome với tài khoản nhân viên HOFF. Chỉ quan sát các màn hình và hộp thoại của Trial. Các thao tác ghi, duyệt và từ chối dùng dữ liệu giả trong môi trường QA riêng.

| Khu vực | Thay đổi và kết quả |
| --- | --- |
| Điều hướng | Hai điểm vào `/user/profile` và `/user?customMenu=user-board-profile` dùng chung 7 tab. Xem quá trình làm việc mở Công việc & Hợp đồng ngay trong hồ sơ nhân viên. |
| Thông tin chung | Hiển thị khóa đào tạo, tài sản đã giao, công việc theo hạn, đánh giá kỹ năng, công nợ và tài chính. Đã thử bật tắt hai nhóm điểm trên ba kỹ năng. Có thể xem chi tiết sáu chỉ số ý thức làm việc và chọn bảng chấm công bằng biểu tượng mắt. Mẫu ngày 23/12 có 0,75 công và một lần đi muộn 12 phút. |
| Sơ yếu lý lịch và Công việc & Hợp đồng | Tải một tệp PDF từ máy, thấy thông báo thành công 1/1 và tài liệu trong hồ sơ. Học vấn đã duyệt tách riêng trình độ Đại học và hình thức Từ xa, có tệp minh chứng. |
| Bảo hiểm & Phúc lợi | Nhân viên xem lịch sử khai báo của chính mình, không cần quyền quản trị sổ. QA thấy báo tăng ngày 23/12. Bảng tỷ lệ chia công ty và người lao động. Số liệu giả 13% và 6% cho tổng 19%. |
| Lương & Phụ cấp | Giữ giao diện lương hiện có. Thẻ tài chính và tab lương cùng thấy phiếu công bố tháng 11 trị giá 3.000.000 VND. Phiếu nháp 1.234.567 VND không vào tổng. Bình quân ngày lấy thu nhập thực nhận chia số ngày lịch của kỳ đã công bố, cho 100.000 VND/ngày. Các kỳ chồng nhau chỉ đếm ngày và tháng một lần cho từng loại tiền. |
| Thông tin phép và Thông tin nghỉ bù | Xem năm, tháng, lịch sử riêng ngay trong hồ sơ. Trước khi sửa, quỹ bù riêng cộng 4 giờ rồi dùng 1 giờ làm phép năm tăng 0,37 ngày. Sau khi sửa, Chrome hiển thị phép năm 2026 bằng 0, nghỉ bù năm và tháng 12 cùng còn 3 giờ. Lịch sử ghi cộng 4 giờ ngày 20/12 và dùng 1 giờ ngày 23/12. Báo cáo tổng hợp và chi tiết dùng chung cách tách. Giữ giao dịch gốc và trường hợp dùng chung quỹ phép năm. |

## Cập nhật, phân quyền và tài liệu

- Trong ngăn Cập nhật có Thông tin, Thông tin chờ duyệt và Lịch sử. Kiểm tra chọn danh mục, lịch và vị trí menu trong ngăn. Đề nghị hiển thị giá trị cũ, mới, người duyệt, bước và mốc thời gian.
- Nhân viên lưu trực tiếp điện thoại, email cá nhân và chỗ ở hiện nay. Các thay đổi khác cần lý do và quy trình duyệt HCNS. Mỗi đề nghị thay một trường hoặc một bản ghi giấy tờ, gia đình hay học tập. Quyền chỉnh sửa phụ thuộc cấu hình từng hệ thống.
- Đã gửi qua giao diện nhân viên. Kiểm tra bước quyết định bằng dịch vụ phê duyệt HOFF trên cơ sở dữ liệu QA với người duyệt mô phỏng, chưa thao tác bằng một phiên Chrome HCNS riêng. Đề nghị học tập chỉ ghi vào hồ sơ sau khi duyệt. Từ chối thay nguyên quán giữ nguyên dữ liệu. Thử tự duyệt nhận 403. Có kiểm thử phát hiện bản gốc bị sửa trong lúc chờ duyệt.
- Dữ liệu đề nghị được mã hóa. API cá nhân xác định nhân viên theo tài khoản đăng nhập. Tệp cá nhân phải đúng chủ sở hữu và người tải lên. Nhân viên không được xóa tài liệu do HCNS quản lý. Minh chứng học tập gắn vào bản ghi sau khi duyệt.
- Sau kiểm tra, đã đóng tài khoản duyệt giả, bỏ quyền tạm và lưu trữ quy trình thử. Giữ tài khoản nhân viên, dữ liệu mẫu và hai kết quả duyệt trong môi trường QA. Muốn thử gửi tiếp cần có quy trình duyệt đang hoạt động với người xử lý phù hợp.

## Nguồn dữ liệu và giới hạn

Dữ liệu công, đơn đã duyệt, đào tạo, nhiệm vụ, bàn giao tài sản, lịch sử bảo hiểm và lương lấy từ các phân hệ HOFF. Thời gian xem công tuân theo cấu hình bảng công cá nhân. Các chỉ số dưới đây dùng trường tùy chỉnh đã lưu mà người xem được phép đọc. Chưa có đồng bộ tự động với sổ công nợ, doanh số, định giá tài sản hoặc hệ thống chấm điểm riêng.

| Dữ liệu | Tên trường trong HOFF |
| --- | --- |
| Số tiền và doanh số | `Công ty nợ`, `Bạn nợ`, `Tổng giá trị tài sản`, `Tổng doanh số`, `Doanh số / lương (ROI)` |
| Đánh giá | `Kỹ năng: <tên>` hoặc `Kỹ năng: <tên>: <nguồn>`. Nguồn gồm Điểm chuẩn, Nhân viên, HCNS, Quản lý, Ban giám đốc và Đồng nghiệp đánh giá. |
| Tỷ lệ bảo hiểm | Ghép `Công ty đóng` hoặc `Người LĐ đóng` với BHXH, Bảo hiểm TNLĐ-BNN, BHYT hoặc Bảo hiểm thất nghiệp. Ví dụ `Công ty đóng BHXH`. Chỉ cộng khi đủ dữ liệu, phân biệt số 0 với ô trống. |

Tải lên từ máy hỗ trợ nhiều tệp, tối đa 5 MB mỗi tệp. HOFF dùng thư viện tệp nội bộ hiện có. Google Drive, Dropbox và OneDrive chưa có kết nối. Hai mục Tiếp nhận 1 và Tiếp nhận 2 là cấu hình riêng quan sát được tại Trial, chưa có trường tương ứng trên HOFF. Cách tính bình quân lương dùng ngày lịch như mô tả trên, chưa đối chứng được công thức nội bộ của 1Office với cùng dữ liệu.

## Kiểm thử sau sửa

- API đạt 131 kiểm thử trong 12 bộ, gồm hồ sơ, tệp, dữ liệu nhạy cảm, duyệt, báo cáo phép và nghỉ bù. Hai bộ kiểm thử đầu cuối với xác thực mô phỏng đạt 9/9.
- Web đạt 253 kiểm thử quy ước UI và 2 kiểm thử tính thu nhập. Kiểm tra kiểu và build cả web lẫn API thành công.
- Phạm vi triển khai chỉ ở HOFF local. Không thay đổi 1Office hoặc production.

## HR-45 · Hồ sơ cá nhân và góc nhìn quản trị trước bản sửa HR-47

Đã kiểm tra trên Google Chrome với cùng một hồ sơ ở mỗi hệ thống. Trên 1Office Trial, mở Hồ sơ cá nhân và Nhân sự → Hồ sơ nhân sự của chính tài khoản đang đăng nhập. Trên HOFF local, dùng hai phiên nhân viên và Admin hệ thống cùng xem QA-HR27-3012. Không sửa dữ liệu. Quyền và cách sắp xếp của Trial có thể phụ thuộc cấu hình.

| Mục | 1Office Trial | HOFF local |
| --- | --- | --- |
| Thanh tab | Cá nhân có 7 tab, bảo hiểm thứ 4 và nghỉ bù cuối. Quản trị có 6 tab, lương thứ 4, Phép năm thứ 5, bảo hiểm cuối. | Cùng số lượng và thứ tự theo vai trò. Tab thứ 5 của quản trị ghi Thông tin phép. |
| Tổng quan | Cả hai đều có Đào tạo, Kỹ năng làm việc và 6 chỉ số ý thức làm việc. So từng chỉ số cho kết quả trùng nhau. | Nhân viên thấy khóa học, biểu đồ kỹ năng, 0,75 công và 1 lần muộn. Quản trị thiếu hai thẻ, có 5 chỉ số hiện dấu gạch ngang, thiếu Làm thêm. Hiệu quả công việc chưa có số ở phía quản trị. |
| Tài chính và tài sản | Cả hai giao diện có thẻ công nợ, tài sản và tài chính. | Nhân viên thấy 10.000 đ công nợ, 200.000 đ tài sản và 3.000.000 đ lương đã nhận. Thẻ tổng quan quản trị báo thiếu dữ liệu, dù phần trường tùy chỉnh có các trường nguồn và tab lương có số. |
| Sơ yếu lý lịch, công việc | Các nhóm lý lịch và cột hợp đồng tương ứng giữa hai giao diện. | Cùng có học vấn đã duyệt, PDF và trạng thái chưa có hợp đồng. Quyền xóa tệp thuộc quản trị. Chưa đối chiếu trên bản ghi HOFF có hợp đồng thực tế. |
| Bảo hiểm | Hai bên có bảng tỷ lệ đóng, chế độ và lịch sử khai báo. Quản trị còn có Gói phúc lợi. | Cùng thấy báo tăng ngày 23/12. Tỷ lệ mẫu 13% + 6% = 19% chỉ hiển thị ở trang cá nhân. Quản trị phụ thuộc lịch sử nhập bảo hiểm. |
| Lương, phép và nghỉ bù | Trang cá nhân tách hai quỹ. Tab Phép năm của quản trị Trial trên bản ghi đã mở chỉ hiện lịch sử +80 giờ giống ở tab nghỉ bù cá nhân. Chưa đủ cơ sở suy ra quy tắc hiển thị chung. | Hai vai trò cùng thấy 3.000.000 VND tháng 11 và phép năm 0 ngày. Nhân viên có tab nghỉ bù riêng còn 3 giờ. |
| Thao tác | Nhân viên có Cập nhật và Tải lên. Quản trị có Trạng thái, Lương, Ký số, Học vấn, Cập nhật thông tin gia đình và menu mở rộng. | Nút Ký số đang khóa. Menu quản trị thiếu các lối tắt so với Trial như cập nhật tiếp nhận, tạo hợp đồng, khóa tài khoản, tải hồ sơ, biểu mẫu, nhân bản, sắp xếp bố cục và tùy chỉnh. Chỉ so sự hiện diện trong menu. Lịch sử hoạt động quản trị và lịch sử đề nghị nhân viên là hai chức năng khác nhau. |

Hai điểm vào dùng chung `ProfileBoard`. Trong `apps/web/components/user/profile-board.tsx`, `ProfileOverviewContent` chỉ tải tổng quan và phiếu lương khi `self` được bật. `ProfileBenefitContent` chỉ lấy tỷ lệ đóng từ trường tùy chỉnh cho nhánh này. Nếu sửa, cần dùng mã nhân sự đang xem và kiểm tra quyền theo từng loại dữ liệu ở phía máy chủ. Không dùng đường dẫn `/me` để lấy dữ liệu của người khác. Giữ bố cục lương và phép đã thống nhất.

Trong lúc kiểm tra, máy chủ phát triển tự khởi động lại khi gần ngưỡng bộ nhớ. Đã tải lại và xem được cả hai phiên. Khi thoát phiên quản trị local, Keycloak báo `Invalid redirect uri`. Kiểm tra lại liên kết quản trị HOFF đã chuyển về trang đăng nhập. Chưa xác minh đăng xuất toàn bộ phiên SSO. Không thử đăng xuất trên production.

## HR-47 và AU-01 · Kiểm tra sau khi sửa trên HOFF local

Dùng cùng hồ sơ Chrome cho [1Office Trial](https://trial.1office.vn/apps/personnel-profile-profile/view?ID=708) và [HOFF local ở quyền quản trị](http://localhost:3276/user?customMenu=employee-profile&employeeId=8cd4581d-2545-4515-9b60-2d6f7424b08a). Hai phiên HOFF riêng biệt xem cùng nhân viên QA-HR27-3012. Chỉ xem và hủy bản nháp trên Trial. Không ghi lên production.

| Hạng mục | Kết quả trực tiếp trên Chrome |
| --- | --- |
| Quyền truy cập | Admin thấy 6 tab theo thứ tự Trial. Nhân viên có 7 tab trong hồ sơ cá nhân. Mở đường dẫn quản trị bằng phiên nhân viên QA bị từ chối. |
| Thông tin chung | 3 cột, 14 thẻ có thể sắp xếp. Hiện đào tạo, kỹ năng và chuyển sang phép năm tại chỗ. 6 chỉ số chấm công, tổng 0,75 công và 1 lần đi muộn 12 phút ngày 23/12/2026. Chọn Bảng công toàn bộ công ty tháng 12 vẫn đúng người. Công nợ 10.000 đ, tài sản 200.000 đ, lương đã công bố 3.000.000 VND. |
| Sơ yếu lý lịch | Có thông tin cá nhân, giấy tờ, quá trình học tập và tệp. Mở tải tài liệu và chọn tệp có sẵn trong HOffice. Thư viện tài khoản thử trống. |
| Công việc và hợp đồng | Mở được hộp Thêm kiêm nhiệm. Tạo hợp đồng chọn trước đúng mã QA. Nhân bản điền tên, sử dụng thông tin tổ chức khi có trong danh mục, để trống mã và dữ liệu hồ sơ riêng như tài khoản, giấy tờ, lương. Đã mở biểu mẫu và thoát trước khi lưu. |
| Lương và phép | Giữ bố cục đã thống nhất. Lương có 6 nhóm. Phép năm của admin gồm năm, tháng và lịch sử. Không gộp quỹ nghỉ bù vào quỹ phép dựa trên một ví dụ của Trial. |
| Bảo hiểm và phúc lợi | Tỷ lệ QA 13% + 6% = 19%. Có lịch sử khai báo và thẻ Gói phúc lợi. Khi danh mục rỗng nút gán bị khóa và nêu lý do. |
| Bố cục và tác vụ | Chuyển thẻ Đào tạo sang cột 2, tải lại vẫn đúng vị trí. Ẩn Kiêm nhiệm, thấy tác vụ biến mất. Đã khôi phục cả hai tùy chỉnh. Cấu hình gắn với người xem thông qua user-preferences và luôn lọc lại theo quyền. |
| Menu quản trị | Mở tiếp nhận 9 mục, liên kết, tạo công việc từ quy trình, nhãn và hộp xác nhận khóa tài khoản. Không khóa tài khoản, không chạy quy trình hay gửi thư. Tải thành công Excel một nhân viên QA. Hai mẫu Excel dựng từ các trường công việc và liên hệ được phép hiển thị. |
| Kỷ luật nội bộ | Trial có ngày, lỗi, số tiền, hình thức và ghi chú. Số 1,000,000 là nội dung gợi ý khi để trống. Đã thêm hai dòng trên HOFF, xác nhận dòng thiếu tiền chặn lưu, bỏ dòng thiếu rồi lưu lại một dòng QA 25.000 đ, trạng thái Đã phạt. Đọc lại từ UI và DB, kiểm tra một sự kiện audit không chứa số tiền và ghi chú. Số tiền lưu mã hóa. Cả năm trường cao 48 px, hiển thị trọn ngày. |
| Đăng xuất | Đã tái hiện và khắc phục Invalid redirect uri khi cổng web 3276 không có trong danh sách cho phép của Keycloak local. Đã đăng xuất về /login, mở lại link admin bị yêu cầu đăng nhập, đăng nhập lại và đăng xuất lần hai. Giữ cách chuyển hướng qua trình duyệt ở môi trường công khai. Chưa kiểm tra SSO liên ứng dụng hoặc production. |

### Phân quyền và giới hạn

- GET /employees/:id/profile-overview dùng mã hồ sơ đang xem và xác minh quyền trong phạm vi. Kiểm tra quyền trường nhạy cảm và quyền chấm công riêng. Thu nhập tiếp tục qua API lịch sử lương có kiểm tra quyền. Không gửi dữ liệu riêng của nhân viên khác qua /me.
- POST /employees/:id/disciplines/internal dùng quyền quản lý nhân sự và lương. Một đợt có tối đa 100 dòng, kiểm tra danh mục đang hoạt động, ghi cùng giao dịch và dùng mã nội bộ theo đợt để chống lưu lặp. Quyết định có số riêng vẫn dùng biểu mẫu cũ. Chưa chạy tính lương với phương án Trừ vào lương.
- Email dùng tài khoản gửi được cấp quyền. Máy QA chưa có tài khoản gửi nên chỉ kiểm tra địa chỉ điền sẵn và màn hình dự phòng mở ứng dụng email. Chưa có tệp đính kèm trực tiếp trong trình gửi HOFF, ổ đĩa ngoài, nhà cung cấp ký số hoặc SMS/Zalo.
- Xóa hồ sơ đang khóa. Tạo công việc mở quy trình và liên kết bước đầu, chưa có công việc độc lập như Trial. Mẫu Excel có sẵn chưa thay thế được danh mục mẫu do người dùng cấu hình trên Trial. Các trường tùy chỉnh và nguồn dữ liệu không có sẽ không phát sinh số giả.
- Đã dọn bản ghi kỷ luật QA, địa chỉ thử nghiệm, danh mục kỷ luật và mẫu quy trình tạo tạm. Giữ audit và hồ sơ thử sẵn có. Môi trường QA chỉ chạy web và API. Kiểm tra sức khỏe trả về DB, Redis hoạt động và worker chưa chạy. Không kiểm tra tác vụ nền.
- Build API và web thành công, web tạo 190 trang. 189 kiểm thử API, 38 kiểm thử e2e, 253 kiểm thử giao diện theo bộ ui-policy và 9 kiểm thử riêng về đăng xuất, bố cục, tài chính và Excel đều đạt. Kiểm tra backlog ở chế độ strict không có lỗi hoặc cảnh báo.

## 30/12/2026 · HR-27 và HR-47 · Ý thức làm việc

Mở lại trang [quản trị Trial](https://trial.1office.vn/apps/personnel-profile-profile/view?ID=708) và [cá nhân Trial](https://trial.1office.vn/user?customMenu=user-board-profile) trong cùng hồ sơ Chrome. Cả hai có hướng dẫn “Bấm vào từng dòng chỉ số để xem chi tiết.” và biểu tượng mắt để chọn bảng công. Trên hồ sơ admin Trial, chuyển từ bảng toàn công ty sang bảng TAH1 rồi chọn lại bảng ban đầu, tổng ngày công lần lượt là 455.75, 10 và 455.75. Chi tiết đi muộn có nhiều năm dữ liệu.

Đã gỡ hai bộ lọc nằm trong thẻ của bản local trước. Trên HOFF local cổng 3276, kiểm tra lại bằng admin mở QA-HR27-3012 và bằng tài khoản nhân viên mẫu mở hồ sơ của mình.

- Hai tiêu đề số và cả sáu dòng cùng mép phải, cách viền ngoài thẻ lần lượt 167 và 17 px, tính cả viền 1 px. Tiêu đề cột 12 px độ đậm 500, nhãn 14 px độ đậm 400, giá trị 14 px độ đậm 500. Nhãn số cao 29 px và co theo nội dung. Trung bình hiển thị tối đa một chữ số thập phân như mẫu.
- Thử mở ngay khi tải trang, chọn bảng công, mở lại để kiểm tra mục đã chọn, đóng bằng Escape và bấm ra ngoài. Menu rộng 240 px, mép phải trùng nút mắt. Thử Đã hiểu và thu gọn, mở rộng thẻ ở cả hai vai trò.
- Đã mở đủ 6 hộp chi tiết ở mỗi vai trò, gồm trạng thái trống và mẫu admin có 0.75 công, đi muộn 12 phút ngày 23/12/2026. Không ghi dữ liệu chấm công. Đã đăng xuất hai phiên QA sau kiểm tra.

## 30/12/2026 · HR-27 và HR-47 · Nhiều kỳ theo bảng công

Trên Chrome, mở lại hai trang Trial ở trên. Kiểm tra bảng mặc định, chọn từng bảng từ biểu tượng mắt, mở Chi tiết rồi trở lại bảng toàn công ty. Kết quả trên hồ sơ mẫu như sau.

| Bảng Trial | Số kỳ trong Chi tiết | Kỳ 0 công | Tổng công | TB cá nhân / tháng |
| --- | ---: | ---: | ---: | ---: |
| Bảng công toàn bộ công ty | 48 | 21 | 455,75 | 9,5 |
| Bảng Chấm công TAH1 | 19 | 17 | 10 | 0,5 |
| BCC | 17 | 15 | 10 | 0,6 |
| Dự án Pepsico | 6 | 6 | 0 | 0 |
| BC1 | 14 | 14 | 0 | 0 |
| BC | 14 | 14 | 0 | 0 |

- Bảng toàn công ty có 48 kỳ trong khoảng 4/2019 đến 4/2024. Các tháng khuyết không tính vào mẫu số. Đi muộn 12 lần, trung bình 0,3. Về sớm 40 lần, trung bình 0,8. Xin nghỉ 6 lần, trung bình 0,1. Cộng các số tháng hiển thị được 455,76, chênh 0,01 với tổng trên thẻ. Có thể do làm tròn. HOFF cộng số công từ báo cáo từng kỳ trước khi định dạng số hiển thị.
- Bảng TAH1 và BCC cùng có 5 công ở mỗi tháng 8 và 9/2025, nhưng kỳ đầu của hai bảng lần lượt là 6/2025 và 8/2025. Bảng chỉ có kỳ 0 công vẫn mở được chi tiết ngày công. Các chỉ số không có chi tiết ngày không mở hộp trống.
- API `GET /employees/me/attendance-indicators` và `GET /employees/:id/attendance-indicators` dùng cùng phép tính. Khi đổi bảng, cả tổng, trung bình và chi tiết đều theo bảng đó. Kỳ mở dùng báo cáo theo chu kỳ và công thức bảng, cộng các dòng tách của đúng nhân viên. Kỳ đã chốt dùng danh sách và báo cáo đã lưu. Trường hợp báo cáo thiếu giờ tăng ca, chỉ lấy đơn tăng ca đã duyệt, cập nhật muộn nhất vào thời điểm chốt. Tài khoản nhân viên chịu giới hạn xem kỳ đã chốt. Quản trị cần quyền hồ sơ, quyền chấm công và phạm vi xem tương ứng.
- Trên HOFF local cổng 3276 trong cùng hồ sơ Chrome, dùng quản trị xem HL-003 và nhân viên xem hồ sơ của mình. Tái hiện 19 và 17 kỳ cho đúng hai trung bình trên, 6 kỳ 0 công và một bảng có tháng 11/2026 đã chốt với tháng 12 bằng 0. Bảng cuối có 3,75 công, trung bình 1,9 và 1,5 giờ làm thêm, trung bình 0,8. Kiểm tra ngày 01/11/2026 có ký hiệu P và chi tiết làm thêm. Thử đổi bảng, tải lại, chọn bảng mặc định và mở hộp rộng 600 px. Ngày công theo tháng tăng dần, các chỉ số còn lại theo ngày. Hồ sơ QA-HR27-3012 chỉ thấy bảng toàn công ty, 0,75 công và một lần đi muộn.
- Không thay đổi dữ liệu trên Trial hay production. Đã đăng xuất cả hai phiên HOFF và dọn đúng 27 ngày công, 3 bảng và 1 kỳ chốt tạm. DB local trở về 1 bảng, 0 kỳ lưu, HL-003 có 0 ngày công và QA-HR27-3012 giữ 1 ngày như trước.
- Build API, kiểm tra kiểu TypeScript của API và web, 83 kiểm thử API trong 7 bộ và 262 kiểm thử web đạt. Có kiểm thử kỳ vắt tháng, thay đổi phòng ban, tách dòng, đơn tăng ca không có chốt vân tay, dữ liệu thay đổi sau khi chốt, công thức thiếu kết quả và giới hạn quyền.
- Trial chưa có số giờ dương ở Tăng ca và Làm thêm để đối chiếu trực tiếp. Đã kiểm tra số dương của Tăng ca bằng kiểm thử API và Làm thêm bằng dữ liệu QA. Chức năng chia màn hình riêng ở trang cá nhân Trial nằm ngoài lần đối chiếu này.
