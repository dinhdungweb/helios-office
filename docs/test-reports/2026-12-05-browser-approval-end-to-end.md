# Kiểm thử quản trị và nhân viên trên trình duyệt — 05/12/2026

Phạm vi: office.sunrockgroup.vn, thao tác UI như người dùng. Gắn AP-02/AP-08/AP-10/AP-11/AP-14/AP-15, HR-03, AU-01/AU-05/AU-06, AT-07 và LV-02/LV-03/LV-04/LV-28. Không thay trạng thái partial của LV-28 chỉ dựa vào một ca thử.

## Kịch bản và tiêu chí

1. Quản trị tạo quy trình duyệt có dấu hiệu QA, giới hạn cho hồ sơ thử và loại đơn cần kiểm tra; chỉ định người duyệt thật, kích hoạt và đọc lại cấu hình.
2. Tạo hồ sơ thử mới, kiểm tra công ty/phòng ban/vị trí/quản lý và lịch ca nền. Không dùng mã chấm công 23 đang được chủ dự án thử máy.
3. Cấp tài khoản nhóm Nhân viên qua UI, không gửi email; ghi mã hồ sơ/username nhưng không ghi mật khẩu. Xác nhận cấp quyền tại thời điểm cấp theo yêu cầu công cụ trình duyệt.
4. Dùng phiên tách biệt đăng nhập bằng tài khoản mới. Tới bước đổi mật khẩu lần đầu phải để người dùng tự nhập và gửi mật khẩu mới theo yêu cầu bàn giao của công cụ, không thay bằng API/terminal.
5. Nhân viên tạo và gửi đơn đăng ký ca cho ngày phù hợp; ghi mã đơn, ngày, ca, trạng thái và bước/người đang chờ duyệt.
6. Quản trị vào hộp cần duyệt, đọc đúng hồ sơ/nội dung rồi duyệt. Kiểm tra lịch sử có người quyết định và thời gian, trạng thái kết thúc, không còn trong hộp chờ duyệt.
7. Quay lại nhân viên tải lại đơn và lịch ca; đối chiếu ca/ngày đã duyệt với lịch thực tế. Chỉ kết luận đạt khi quan sát được cả kết quả đơn và lịch ca.

## Nhật ký trước khi bắt đầu (đã được cập nhật bởi kết quả cuối bên dưới)

- Safari riêng tư còn đăng nhập browserqfl từ ca trước; giữ nguyên, chưa dùng thay tài khoản mới.
- Safari thường đã hết phiên quản trị, hiện form đăng nhập tại office.sunrockgroup.vn. Đã yêu cầu chủ dự án tự đăng nhập, đang chờ phản hồi; chưa tạo hồ sơ/quy trình/tài khoản/đơn của ca này.
- Không thao tác tạo/sửa tại SRG hoặc Trial. Chưa sửa code, chưa build/deploy.


## Kết quả giữa chừng sau khi chủ dự án đăng nhập Admin

Toàn bộ thao tác ghi bên dưới thực hiện qua UI Safari trên production; không gọi API/DB để thay thao tác người dùng.

- Tạo hồ sơ **QA-E2E-0512 / QA Nhân viên duyệt ca**, employeeId `488ee280-a25d-4bbd-a747-45bcf576b09c`, Phòng HCNS (thuộc Helios), HR Executive, chức danh Nhân viên, ngày vào 05/12/2026. Mã chấm công QA-E2E-0512, không dùng mã 23.
- Chủ dự án xác nhận cấp quyền ở thời điểm cấp. UI Nhân sự → chuột phải → Tạo tài khoản đã cấp **qa.e2e0512**, nhóm Nhân viên STANDARD; accountId `ce45f465-0be5-42ae-ac54-db5b4979333b`. Tắt tự đặt username, tắt gửi email. Mật khẩu tạm được sinh ngẫu nhiên trong phiên công cụ rồi nhập ô ban đầu; không ghi mật khẩu trong tài liệu, không lưu vào Safari.
- **Lỗi quan sát được:** tắt gửi email nhưng để email trống rồi CẬP NHẬT vẫn bị browser validation “Điền vào trường này”. Để đi tiếp ca thử đã nhập email giả `qa.e2e0512@example.invalid`, không gửi thư. Vì vậy chưa thể nghiệm thu cấp tài khoản không email; không tuyên bố đã sửa.
- Admin không xuất hiện bộ chọn người duyệt do không gắn nhân sự. Chủ dự án chọn gắn Admin hiện tại với hồ sơ QA người duyệt riêng, giữ quyền. Đã tạo **QA-APPROVER-0512 / QA Quản trị duyệt ca**, id `19bb7a6a-aef3-478e-b673-fdca25754f5c`, Phòng HCNS/HR Executive/05-12. Nhân sự → Sửa → Liên kết tài khoản chọn đúng Admin có email admin@helios.vn, lưu; đọc lại hồ sơ thấy “Tài khoản HOffice: Admin”. Không đổi nhóm hoặc mật khẩu Admin.
- Đã tạo và đọc lại quy trình **QA-E2E-0512 / QA E2E 0512 - Duyệt đăng ký ca**, id `4ae71cd5-cc81-4e2e-8e21-f376e1a95605`, danh sách hiện **Hoạt động**, chỉ loại Đơn đăng ký ca, bật hiển thị sơ đồ. Sơ đồ Bắt đầu → Điều kiện “Đúng hồ sơ QA-E2E-0512”: Người tạo bằng giá trị employeeId QA trên. Nhánh thỏa mãn → Admin duyệt ca QA (hồ sơ đã liên kết Admin) → Đã duyệt; nhánh không thỏa mãn → Quản lý trực tiếp duyệt (bộ nhận quản lý người tạo) → Đã duyệt. Một người duyệt đủ, mặc định bỏ qua tự duyệt, cho trả lại, không tự xử lý quá hạn. Kích hoạt có lưu trên server, dù tab tạo ban đầu còn ĐANG LƯU; đã mở danh sách tab khác thấy 2 quy trình và mở lại đúng id để xác nhận. Không thay quy trình đơn nghỉ hiện hữu.
- Phân ca tuần 30/11–06/12: trước thử QA 05/12 và 06/12 đều Nghỉ. Qua UI chọn đúng một ô **QA-E2E-0512 ngày 05/12**, chọn HC — Hành chính, Xếp ca, thấy “Đã xếp ca cho 1 ô”. Tải lại xác nhận ô 05/12 **HC xanh đậm**, còn 06/12 **Nghỉ**. HC 08:00–17:00. Dự kiến nhân viên đăng ký HC cho 06/12, duyệt rồi đối chiếu ô 06/12.

## Bước đang chờ bàn giao mật khẩu

CUA timeout/reset kernel khi chọn dòng người duyệt bằng AX; cấu hình node chưa lưu đã làm lại bằng chuột. Mật khẩu tạm chỉ nằm biến phiên công cụ bị mất sau reset; không có bản ghi mật khẩu ở docs/file và đã chọn Để sau ở đề nghị lưu của Safari. Không thử đoán hoặc thay bằng API.

Đã mở Safari thường Admin → chi tiết qa.e2e0512 → **Đổi mật khẩu / Đặt lại mật khẩu**, radio Đặt mật khẩu tạm được chọn, ô mật khẩu trống, chưa nhập/gửi. Cửa sổ thường UUID `3D85E658-6EAB-40B7-ABA1-E24A0CEA1C5E`. Quy định công cụ bắt buộc người dùng tự nhập/gửi thay đổi credential.

Đã đăng xuất browserqfl trong Safari riêng tư (UUID `8D01EE3E-05AF-4EF9-BE03-A6F2F1550707`), mở /login và điền sẵn username **qa.e2e0512**; chưa nhập mật khẩu/chưa đăng nhập. Chủ dự án cần tự đặt mật khẩu tạm ở cửa sổ Admin rồi đăng nhập riêng tư, hoàn thành đổi mật khẩu lần đầu và báo đã vào tài khoản mới. Không yêu cầu gửi mật khẩu qua chat. Khi chờ người dùng không thao tác CUA.

**Trạng thái tại mốc bàn giao mật khẩu (đã tiếp tục và hoàn tất bên dưới):** chưa đăng nhập tài khoản mới, chưa tạo/gửi/duyệt đơn, chưa kiểm tra ca sau duyệt. Cần tiếp tục đúng hồ sơ/quy trình trên, không tạo trùng. Chưa sửa code/build/deploy trong ca này. Mục email trống là lỗi đã ghi nhận cần xử lý sau khi hoàn tất kiểm thử luồng chính.


## Kết quả cuối sau khi người dùng báo đã đăng nhập — LUỒNG DUYỆT ĐẠT

Tất cả bước nghiệp vụ dưới đây do agent thao tác bằng UI Safari production. Phần nhập/đổi mật khẩu do chủ dự án tự thực hiện theo bàn giao; không khẳng định agent đã tự đổi hoặc trực tiếp quan sát màn đổi mật khẩu lần đầu của ca này. Không dùng API/DB để tạo đơn hoặc duyệt thay UI.

| Bước | Quan sát và kết quả |
|---|---|
| Đúng hồ sơ sau đăng nhập | Safari riêng tư /user hiện QA Nhân viên duyệt ca; vào Hồ sơ thấy QA-E2E-0512, Phòng HCNS/HR Executive, email giả đúng. Danh sách cá nhân Tất cả (0). Trang chủ 05/12 có giờ ca 08:00/17:00 đúng ca Admin đã xếp. |
| Nhân viên tạo đơn | Sidebar Đơn từ → Tạo nhanh → Đơn từ → Đơn đăng ký ca, giữ sidebar cá nhân. Chọn Theo khoảng ngày, từ/đến cùng 06/12/2026, HC · Hành chính 08:00–17:00; mô tả có tiền tố QA-E2E-0512. Bấm LƯU NHÁP, chi tiết hiện đúng người/ngày/ca. |
| Mã đơn | **DKC-2026-000002**, id `99f4d9a5-901c-4142-a4ab-f6b3b0c5ce72`. Không giả định mã tăng liên tục hay suy ra dữ liệu của mã 000001. |
| Gửi duyệt | Bấm Gửi duyệt lúc **13:35 ngày 05/12/2026 UTC+7** → Chờ duyệt. Tab Quy trình duyệt hiển thị QA E2E 0512 - Duyệt đăng ký ca, phiên bản 1, đúng nhánh #3 Admin duyệt ca QA. Mở bước thấy QA Quản trị duyệt ca đang chờ; nhánh quản lý chưa chạy. Tài khoản nhân viên chỉ có Rút/Hủy khi chờ, không có nút Duyệt. |
| Admin nhận việc | Safari thường vẫn Admin; Trang chủ có Đơn cần tôi duyệt (1). Bấm vào hộp mở đúng DKC-2026-000002, QA-E2E-0512, ca HC ngày06/12. Có nút Duyệt/Từ chối/Trả lại. |
| Admin duyệt | Bấm **Duyệt lúc 13:37** → Đã duyệt. Tải lại server vẫn Đã duyệt; lịch sử ghi “QA Quản trị duyệt ca đã duyệt 13:37 05/12/2026, Bước: Admin duyệt ca QA” và “Hệ thống Quy trình kết thúc”. Sơ đồ bước #3 Đã duyệt. |
| Hộp công việc sau duyệt | Đóng chi tiết về đúng hộp cần duyệt: Đơn từ bạn duyệt - Chờ duyệt (0), Chờ duyệt (0), Đã duyệt (1), không có đơn đang chờ bạn duyệt. |
| Tác động lịch ca | Admin mở Phân ca tuần30/11–06/12: dòng QA-E2E-0512 ô06/12 đã thành **HC xanh đậm**, trước đó là Nghỉ; ô05/12 HC do Admin xếp vẫn giữ. Không xếp trực tiếp ô06/12 ngoài handler duyệt đơn. |
| Nhân viên nhận kết quả | Quay Safari riêng tư tải lại đúng đơn: Đã duyệt, lịch sử và người/thời điểm trùng Admin. Thông báo ghi “Đơn đăng ký ca DKC-2026-000002 đã được duyệt”, **13:37:04 05/12/2026**. |
| Nhân viên thấy lịch mới | Trang chủ → Ngày sau06/12: Chủ nhật06/12/2026, Giờ vào08:00, Giờ ra17:00. Chưa checkin/out, công0 và chưa có dữ liệu chấm công là đúng vì không thử máy/log. Không kết luận công thực tế hay lương đã tính. |
| Trạng thái bàn giao | Bấm sidebarĐơn từ: khu cá nhân `/user?customMenu=approval-approval`, Tất cả(1), đúng QA-E2E-0512, đơn Đăng ký ca và Đã duyệt. Giữ phiên tại danh sách này để chủ dự án xem. |

### Hai vấn đề còn lại đã tái hiện, chưa sửa trong ca nghiệm thu

1. **AU-05: form cấp tài khoản vẫn bắt email** khi tắt gửi email. Đã dùng địa chỉ giả để tiếp tục, vì vậy chuyển AU-05 về partial cho tới khi sửa và nghiệm thu lại nhánh không email. Không dùng địa chỉ giả làm bằng chứng cấp tài khoản không email thành công.
2. **LV-03 / CORE-29: điều hướng từ thông báo mất ngữ cảnh cá nhân.** Bấm thông báo đã duyệt mở `/user/requests/detail?id=99f4d9a5-901c-4142-a4ab-f6b3b0c5ce72` không có back; sidebar chuyển sang phân hệ và linkĐơn từ `/user/requests?box=mine`. Nội dung vẫn đúng và quyền không bị nâng; điểm vào sidebar từ trang chủ vẫn giữ khu cá nhân. Cần sửa đích thông báo/ngữ cảnh mặc định và kiểm tra lại, không đánh đồng module shell với quyền quản trị.

Kết luận giới hạn: **đạt một ca đăng ký ca qua quy trình điều kiện/người chỉ định thật, lưu nháp → gửi → Admin nhận → duyệt → kết thúc → thông báo → áp lịch ca và đọc lại ở nhân viên**. Chưa bao phủ từ chối/trả lại/rút/hủy, song song/nhiều bước, các loại đơn khác, log máy thật, tính công/lương, hay nhánh không khớp hồ sơ. Hai lỗi trên còn mở; không nói toàn ứng dụng không lỗi.

Giữ hồ sơ, tài khoản, quy trình Hoạt động và đơn đã duyệt/lịchca để chủ dự án kiểm tra tiếp. Không sửa dữ liệu SRG/Trial, không sửa code, không build/deploy hoặc tạo release mới trong ca này. Nhóm quyền Admin/Nhân viên giữ nguyên. Không lưu mật khẩu trong tài liệu.
