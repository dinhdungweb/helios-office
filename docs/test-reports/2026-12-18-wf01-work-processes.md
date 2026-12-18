# Phân hệ Quy trình (WF-01..WF-06) — đối chiếu 1Office Trial

Ngày kiểm tra 18/12/2026. Trial mở bằng Chrome với tài khoản đang đăng nhập; Helios chạy local trên DB QA với tài khoản quản trị. Trên Trial chỉ tạo bản nháp tiền tố QA_ rồi huỷ, không đụng bản ghi thật. Không đưa dữ liệu Trial vào dự án.

## Phạm vi đợt này

| Mã | Nội dung | Kết quả |
| --- | --- | --- |
| WF-01 | Danh sách quy trình mẫu `/workflow`, tab Hoạt động / Tạm dừng / Tất cả, cột số lần chạy, thành công, thất bại, chạy lần cuối | Đạt |
| WF-02 | Thêm, sửa, tạm dừng, xoá mẫu (`/apps/workflow-workflow-workflow/add`, `view?ID=`, `update?ID=`), trang Tổng quan có lịch sử và thống kê tháng | Đạt |
| WF-03 | Form tùy chỉnh: 13 kiểu trường, alias, chiều rộng, bắt buộc, Danh sách hàng có cột con | Đạt |
| WF-04 | Sơ đồ tuần tự: Tạo công việc quy trình → Bắt đầu → node quy trình → các bước Công việc → Hoàn thành / Hủy bỏ quy trình | Đạt |
| WF-05 | Tạo quy trình `/apps/work-process-process/add`, danh sách nhóm theo mẫu và Tất cả | Đạt |
| WF-06 | Chi tiết: Công việc con có Hoàn thành / Huỷ bỏ kèm ghi chú, tiến độ, Luồng xử lý, Tài liệu & Form, Lịch sử hoạt động | Đạt |

Phần chưa làm đã tách thành WF-07..WF-15 trong backlog: kéo thả nhiều nhánh, phiên bản, trường Công thức và Autofill, tạo file docx, trình ký, thông báo, cài đặt phân hệ, trigger tự động, báo cáo và Export.

## Đối chiếu Trial

| Màn hình | Trial | Helios |
| --- | --- | --- |
| Danh sách mẫu | Ba tab theo trạng thái, cột Ngày tạo, Tạo bởi, Mã, Nhóm, Tên, Phiên bản, Tổng số lần chạy, Thành công, Thất bại, Chạy lần cuối, Mô tả | Giống |
| Thêm mẫu | Một cột: Mã + Trạng thái, Tên, Nhóm, Mô tả (tối đa 500), khối Cài đặt quy trình có sơ đồ; chân trang CẬP NHẬT / HỦY BỎ / LƯU NHÁP | Giống; LƯU NHÁP lưu ở trạng thái Tạm dừng |
| Hộp Công việc | Tên công việc, Người, bộ phận thực hiện (có "Người tạo công việc"), Thời gian + Đơn vị Ngày/Giờ, Mô tả | Giống. Các lựa chọn động khác (quản lý trực tiếp, giám sát) và "Cách tính kết quả công việc" để sau |
| Tạo quy trình | Không nhập form lúc tạo; có Bắt đầu, Kết thúc tính sẵn, Người quản lý, Người theo dõi, sơ đồ | Giống |
| Chi tiết quy trình | Sơ đồ có trạng thái, bảng Công việc con, khung Thông tin, Luồng xử lý, tab Tài liệu & Form | Giống |

## Kiểm thử trên giao diện (localhost, DB QA)

1. Tạo mẫu QA_WF02 gồm 2 bước: "QA Tìm NCC" giao Người tạo công việc, 1 ngày; "QA Duyệt báo giá" giao Lê Minh Khang, 4 giờ. Form có Ký tự, Tổng tiền (bắt buộc), Người dùng, Danh sách hàng 2 cột. Lưu xong mở đúng trang Tổng quan.
2. Tạo QT00003 lúc 12:55 ngày 18/12. Kết thúc dự kiến 16:55 ngày 19/12, tức 1 ngày + 4 giờ. Bước 1 giao đúng người tạo, hạn 12:55 ngày 19/12.
3. Lưu form khi thiếu Tổng tiền thì báo "Nhập Tổng tiền". Nhập đủ thì lưu được; lịch sử ghi "đã cập nhật form" và vẫn ở tab đang mở.
4. Hoàn thành bước 1 kèm ghi chú: tiến độ 50%, bước 2 bắt đầu 12:57, hạn 16:57.
5. Huỷ bỏ bước 2: quy trình chuyển "Hủy", bước 2 có viền đỏ trên sơ đồ.
6. Danh sách quy trình nhóm đúng theo mẫu (QA_WF02 có 1, QA_WF01 có 2). Danh sách mẫu hiển thị số lần chạy và thời điểm chạy lần cuối.

## Kiểm thử service trên DB thật

- Người không phải quản trị gọi API mẫu bị 403. Trùng mã hoặc version cũ bị 409.
- Người ngoài quy trình mở chi tiết bị 404. Người theo dõi không sửa được form. Người không thực hiện bước bị 403.
- Hoàn thành hết thì quy trình 100% và Hoàn thành. Huỷ một bước thì các bước sau là Chưa thực hiện, quy trình Hủy.
- Mẫu tạm dừng không tạo được quy trình (400). Audit ghi đủ thao tác trên WorkflowTemplate và WorkflowRun.

## Lỗi phát hiện và đã sửa trong đợt

- Nút xoá và chuyển vị trí nằm trong nút node của sơ đồ, tạo button lồng nhau. Đã tách ra khỏi node.
- Menu chọn người tính chiều cao lúc mở, nên kết quả tìm kiếm về sau bị che. Đã sửa hook menu nổi dùng chung để tính lại khi nội dung đổi.
- Ô giờ bắt đầu bị co hẹp chỉ còn hiện giờ, không hiện phút. Đã cố định độ rộng.
- Lưu form làm trang quay về tab Chi tiết. Đã giữ tab và cập nhật giá trị theo phiên bản mới.
