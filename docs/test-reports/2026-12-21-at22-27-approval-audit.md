# Đối chiếu chấm công và đơn từ ngày 21/12/2026

Phạm vi AT-22, AT-27, AT-41, AT-45, AT-70 và LV-06. Dùng Chrome HELIOSOFFICIAL để đọc 1Office Trial và Helios production. Kiểm thử tính công trên bản `c6dc12a` với dữ liệu giả riêng. Không lưu thay đổi trên hai hệ thống.

## Hai điểm cần kiểm tra trước khi chốt

Trong [danh sách bảng công Helios](https://office.sunrockgroup.vn/user/attendance/timesheet/boards), mẫu **Bảng công toàn bộ công ty** có hiệu lực từ 01/11/2026. Thẻ Công thức có 4 dòng ở SHIFTS gồm CAL_FINE_LEAVE_NOREASON, CAL_WORKDAY, G_T_N và S_L_M. Không đủ căn cứ để coi mẫu này là cấu hình dùng để chốt tệp 1Office tháng 11 của doanh nghiệp.

1. CAL_WORKDAY chỉ cộng lại phút đi muộn khi CAL_FINE_LATE dương. Không có dòng gán CAL_FINE_LATE trong mẫu. Giá trị mặc định của ca là 0. Thử ca 8 giờ, muộn 30 phút, WORKDAY đầu vào 0,94. Kết quả giữ 0,94 công. Khi mô phỏng có tiền phạt dương thì được 1 công. Cần xác định chính sách phạt trước khi thêm dòng. Công thức phạt cần dựa trên đầu vào độc lập để tránh tham chiếu vòng.
2. S_L_M dùng COUNTIFS với hai tên không có phạm vi nên chỉ đếm dòng hiện tại. Với bốn ngày có số phút muộn 30, 0, 30, 0, bản đang lưu cho 1, 0, 1, 0. Nếu cần đếm lũy kế theo ngày thì giữ G_T_N = DATEVALUE(DATE) và dùng hai vùng SHIFTS như dưới đây. Chạy thử được 1, 0, 2, 0. Công thức đếm lượt theo ca đến hết ngày, có thể đếm nhiều lượt trong một ngày. Đây là phương án thử trên Helios, chưa xác nhận mục đích của người lập mẫu.

```text
=IF(LATE_MINUTE=0,0,COUNTIFS(SHIFTS!LATE_MINUTE,">0",SHIFTS!G_T_N,"<="&DATEVALUE(DATE)))
```

## Cài đặt đang dùng

Đọc trực tiếp [cài đặt 1Office](https://trial.1office.vn/settings/timekeep-attendance-settings-general_setting) và [cài đặt Helios](https://office.sunrockgroup.vn/user/attendance/settings/timekeeping). Các khác biệt dưới đây là giá trị trên hai tài khoản tại thời điểm kiểm tra. Trial là môi trường mẫu, không đại diện cho quy định tính lương của công ty.

| Mục | Trial | Helios production |
|---|---|---|
| Khoảng rỗi miễn chốt giữa hai ca | 30 phút | Trống |
| Hiển thị công | Tổng gồm làm thêm | Công của ca |
| Tách dòng | Lương phụ cấp | Không tách |
| Làm tròn phép, nghỉ bù | 1 chữ số thập phân | 2 chữ số thập phân |
| Chốt đơn | Tự động sau 10 ngày | Thủ công |
| GPS khi chưa có ca hoặc đơn làm thêm | Cho phép | Tắt |
| Wi-Fi khi chưa có ca hoặc đơn làm thêm | Cho phép | Tắt |
| Chặn GPS trên thiết bị chưa xác thực | Bật | Tắt |
| Nhắc quên chấm | Tắt | Bật lúc 08h30 |
| Số ngày liên tiếp miễn chốt giữa kỳ | Ô hiện 0, hướng dẫn ghi mặc định 2 nếu không hợp lệ | 2, cho nhập 1–30 |

Cả hai bật GPS và Wi-Fi, tắt bắt buộc chụp ảnh và kiểm tra đối tượng áp dụng trên cả hai phương thức, tắt chặn thiết bị chưa xác thực riêng cho Wi-Fi. Trong 21 công tắc có thể ghép cặp, 17 trùng và 4 khác. Trial hiện thêm danh sách miễn xác thực thiết bị khi bật chặn GPS. Chưa xác minh danh sách ngoại lệ tương ứng trong Helios khi bật lựa chọn này. Không thay đổi quyền để thử.

Cả hai nhập mã chấm công riêng, không giới hạn ngày tạo hoặc sửa phân ca ở các ô quan sát được, cho xem tất cả kỳ công cá nhân, dùng 24 giờ, không tách giờ qua đêm và ghi OT qua ngày vào hôm trước. Cùng bật lấy lương lưu động từ lương chính. Cùng tắt ứng công, quyền trưởng phòng sửa công, lương phòng kiêm nhiệm, tính phút ra ngoài theo chốt, mượn mốc đơn OT cho ca chính, muộn/sớm theo giây, ưu tiên nghỉ khi trùng công tác và hủy công lễ do nghỉ không lương.

Có thể đặt các tùy chọn theo mẫu như hiển thị, tách dòng, công chuẩn theo phòng ban/vị trí, hệ số làm tròn, giới hạn OT. Không kết luận cách tính lương, quyền tạo ngày nghỉ, kết nối máy thực hay chức năng AI từ việc thấy trường cấu hình. Phần ca tự động và OT giữa ca có [biên bản riêng](2026-12-21-at22-27-28-38-attendance.md).

## Danh mục công thức

Trên [màn hình tạo mẫu Trial](https://trial.1office.vn/apps/timekeep-attendance-template/add), mở Công thức chấm công rồi Từ khóa. Ghép theo cặp bảng và mã, đọc cả dữ liệu API và giá trị hiển thị do `keywordDocumentation` bổ sung. Bỏ khoảng trắng, dấu bằng đầu biểu thức và khác biệt hoa thường khi so sánh.

| Bảng | Dòng Trial | Mã cố định đã khớp | Theo danh mục | Công thức có dấu bằng |
|---|---:|---:|---:|---:|
| SHIFTS | 109 | 92 | 17 | 16 |
| DATES | 175 | 112 | 63 | 91 |
| OVERTIMES | 32 | 32 | 0 | 5 |
| MISSIONS | 11 | 11 | 0 | 0 |
| MEETINGS | 9 | 9 | 0 | 0 |
| MONTH | 415 | 224 | 191 | 86 |
| CHECKINOUTS | 6 | 6 | 0 | 0 |
| Tổng | 757 | 486 | 271 | 198 |

- 164 biểu thức cố định khớp sau khi ghép 139 biểu thức từ danh mục và 25 từ phần giao diện. 34 công thức động khớp mẫu tổng hợp theo loại nghỉ ở DATES và MONTH. Đây là đối chiếu biểu thức mặc định, không chứng minh mọi đầu vào cho cùng kết quả hay công thức tự điền lúc chọn cột đều trùng. Ví dụ danh mục tiền phạt mặc định 0 và gợi ý khi chọn cột là hai nguồn riêng.
- 271 dòng phụ thuộc dữ liệu đơn vị gồm 17 loại nghỉ ở 3 bảng, 46 vị trí GPS, 16 loại lương, 79 phụ cấp và 79 ngày thay đổi phụ cấp. Không đối chiếu từng bản ghi riêng của công ty. Danh mục tĩnh Helios có thêm 41 cặp bảng và mã.
- Trong các hằng và ô trống trên mã cố định, MONTH!UNIT_BLOCK hiển thị 0.125 ở Trial và trống trong từ điển Helios. Helios tính theo `roundingStep` của mẫu, mặc định 0 và có tùy chọn 0.125. Cài đặt chung Trial hiện Không làm tròn. Chưa có bằng chứng cần bắt buộc hệ số 0.125 cho mọi bảng.

## Kiểm thử duyệt và hủy

Chạy [kịch bản tích hợp](../../apps/api/test/attendance-approval.integration.cjs) qua dịch vụ xử lý đơn, luồng quản lý trực tiếp, Prisma, PostgreSQL và dịch vụ tính công. Tháng 11/2026 với ca 08h–17h, nghỉ 12h–13h. Các giá trị sau hủy trở về như trước duyệt, bao gồm giờ vào ra, phút, công, ca và số lượt chấm. Tính lại thêm lần nữa vẫn giữ kết quả.

| Đơn | Trước duyệt | Sau duyệt |
|---|---|---|
| Giải trình | Thiếu giờ ra | 480 phút, 1 công |
| Làm thêm | 0 phút OT | 120 phút OT, giữ 480 phút ca chính |
| Vắng mặt có tính công | Muộn 60 phút | Hết muộn, 480 phút |
| Công tác | Vắng | 1 công |
| Đổi ca | Ca 08h, muộn 60 phút | Ca 09h, hết muộn |
| Chế độ | Muộn 15 phút | Hết muộn, giữ 465 phút thực tế |
| Nghỉ hưởng lương | Vắng | 1 ngày nghỉ hưởng lương |

- Với từng loại đơn, kiểm tra người không được giao duyệt, duyệt lặp, người tạo tự hủy sau duyệt, quản lý hủy thiếu lý do, duyệt và hủy khi đã chốt. Tất cả bị chặn, không phát sinh lượt tính ngoài dự kiến.
- Giải trình bị trả lại, bị từ chối, được rút về nháp hoặc bị hủy khi chờ duyệt đều giữ nguyên ngày công.
- OT 22h–02h ghi 240 phút vào ngày đầu hoặc 120 phút mỗi ngày theo cài đặt. Hủy giải trình khôi phục đúng 77 giây muộn khi bật chế độ giây. Ca tự động không có log giữ 480 phút và 0 lượt chấm khi thêm rồi hủy 120 phút OT. Hủy OT riêng vẫn giữ giờ ra từ giải trình, hủy tiếp giải trình trả về trạng thái thiếu giờ ra.
- 17 đơn, 13 lượt duyệt và 13 lượt hủy sau duyệt, đủ 26 tác vụ tính lại hoàn thành. Đã kiểm tra số bản ghi nhật ký và không còn điều chỉnh hiệu lực. Có cảnh báo từ trình điều khiển PostgreSQL về truy vấn đồng thời trên một kết nối. Không có tác vụ lỗi.
- Dùng dữ liệu tổng hợp, tắt gửi thông báo, chạy các tác vụ nhỏ trực tiếp. Chưa thử hàng đợi lô lớn, phân quyền HTTP của từng tài khoản thật hoặc thay đổi đơn trên production. Kiểm thử riêng trên mã đã phát hành gồm 2.373 kiểm thử đơn vị API, 154 kiểm thử API đầu cuối và 88 kiểm thử web về chấm công đều đạt.

### Chạy lại trên máy phát triển

Dùng PostgreSQL cục bộ đã cấu hình cho dự án, với cơ sở dữ liệu mới hoàn toàn. Kịch bản từ chối chạy lại trên cơ sở dữ liệu đã có người dùng hoặc đơn. Chạy trong thư mục gốc, với biến kết nối cục bộ chỉ tới cơ sở dữ liệu vừa tạo.

```sh
(
  set -e
  db="helios_at22_qa_$(date +%s)"
  docker exec helios-postgres createdb -U helios "$db"
  trap 'docker exec helios-postgres dropdb -U helios "$db"' EXIT
  cd apps/api
  export DATABASE_URL="postgresql://helios:helios@127.0.0.1:5433/$db?schema=public"
  ../../node_modules/.bin/prisma migrate deploy
  node -r ts-node/register/transpile-only test/attendance-approval.integration.cjs
)
```

Không tính lại chấm công thật. Kết quả mô phỏng Excel gần nhất vẫn là 1.980 ô khớp số, 311 ô lệch số, 143 ô chỉ có ký hiệu trên 2.434 ngày có ca. Việc khớp danh mục và kiểm thử luồng đơn chưa đủ để giải thích hết các ô lệch này.
