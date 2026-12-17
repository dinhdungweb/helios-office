# LV-40 · Cài đặt chung của Đơn từ: phần tính công và phần duyệt

Ngày 17–18/12/2026. Đối chiếu 1Office Trial (chỉ xem, không lưu dữ liệu). Chưa kiểm tra production.

## Đã làm

- **Đơn xin nghỉ**: cho phép xin nghỉ theo giờ; chặn ngày chưa phân ca; chặn ngày nghỉ tuần, nghỉ lễ; công tính theo ngày thực tế; tách hoặc giữ nguyên dòng nghỉ nhiều ngày. Bật một trong hai kiểu chặn thì cách tính theo ngày thực tế tự tắt, như Trial.
- **Đơn vắng mặt**: tính đi muộn, về sớm theo giờ chấm công thật với đơn yêu cầu chốt.
- **Đơn checkin/out**: lý do chọn từ danh mục, giới hạn số lần theo ngày, tuần, tháng; tháng tính theo chu kỳ phép hoặc tháng tự nhiên.
- **Đơn công tác**: lý do, phương tiện và công tác phí chọn từ danh mục. Lý do quyết định Yêu cầu chốt và giới hạn số đơn.
- **Danh mục**: 4 trang `/user/requests/settings/catalogs/checkin`, `trip`, `transport`, `fee`, có sửa, xóa, nhân bản, lịch sử và tạo nhanh từ form.
- **Tự động không duyệt** đơn còn chờ sau khi chốt đơn 1, 3, 5, 7 hoặc 10 ngày, đặt riêng được theo loại đơn. Mặc định không giới hạn.
- **Người được phép tạo hộ** theo 5 mức của Trial. Người tạo hộ xem được đơn mình đã tạo.
- **Nhãn đơn**: tạo trong cài đặt, gắn và lọc ở danh sách đơn.

Migration `20261217220000_lv40_request_labels` chỉ thêm cột `Request.labelIds`. Danh mục và cài đặt lưu trong `AdminSetting`.

## Thay đổi khi phát hành

- Lý do checkin/out phải thuộc danh mục. Đơn đã gửi giữ chữ cũ; đơn nháp có lý do gõ tay vẫn gửi được, nhưng khi sửa phải chọn lại.
- Lý do công tác "Đi việc công ty" có Yêu cầu chốt là Có, như Trial.
- Đơn xin nghỉ theo nửa ca không còn nhận giờ, trừ khi bật xin nghỉ theo giờ.

## Cách hiểu đã chọn

- Giới hạn checkin/out đếm từng giờ vào và ra. Giới hạn công tác đếm theo đơn, tính vào ngày đầu.
- Loại nghỉ vốn tính theo giờ vẫn theo giờ khi cài đặt tắt. Loại nghỉ cả ngày vẫn cả ngày khi bật.
- "Quản lý tất cả" và "Quản lý công ty" như nhau vì hệ thống có một công ty.
- Giờ chấm thật của đơn vắng mặt chỉ đổi số phút đi muộn, về sớm, không trừ giờ công. Áp dụng cho ca cố định và đoạn vắng nằm giữa ca.
- Tự động không duyệt chỉ chạy khi mọi ngày của đơn đã chốt, tính từ lần chốt muộn nhất.

## Giới hạn

- "Phạt tiền" mới lưu và hiển thị, chưa tự trừ tiền.
- Hai giờ vào, ra trên cùng một form checkin/out dùng chung một lý do; Trial chọn lý do cho từng dòng.
- Công tác dài ngày từ trước đến nay không cộng công cho ngày không có ca. "Không tính công ngày không có phân ca" vì vậy chỉ có tác dụng với đơn ngắn có ghi giờ vào ngày không có ca.
- Chưa đo được trên Trial: cách tách dòng nghỉ nhiều ngày trong bảng công.

## Kết quả

- 2.117 test đơn vị, 119 e2e, 113 test giao diện đạt.
- DB QA: các kiểu chặn và cách tính ngày nghỉ; hai đơn gửi cùng lúc với giới hạn 2 lần chỉ nhận một; giới hạn theo phòng ban và theo người; tạo hộ ở bốn mức; gắn và lọc nhãn; tự động không duyệt theo hạn riêng; đơn vắng mặt về muộn 25 phút được tính đi muộn 25 phút khi bật. Dữ liệu thử đã xóa, cài đặt về mặc định.
- Chrome: bật tắt và lưu cài đặt; bật chặn thì cách tính theo ngày thực tế tự tắt; form xin nghỉ đổi sang nhập giờ và báo ngày nghỉ tuần; sửa, tạo và xem lịch sử danh mục; tạo nhanh lý do từ form checkin/out; Yêu cầu chốt của đơn công tác đổi theo lý do; tạo, gắn và lọc nhãn.
- Sửa kèm: Ngày tạo của đơn tạo từ 0 đến 7 giờ sáng bị lùi một ngày; cột Lý do của đơn công tác hiện lý do đã chọn; nhãn form công tác và tab "Lý do tăng ca" theo chữ của Trial.
