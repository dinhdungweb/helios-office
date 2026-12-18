# WF-13 Cài đặt quy trình — đối chiếu 1Office Trial

Ngày kiểm tra 18/12/2026. Trial mở bằng Chrome và chỉ xem, không lưu thay đổi. Helios chạy local trên DB QA với tài khoản quản trị.

## Trial

Trang Công việc › Cài đặt đối tượng › Quy trình có bốn phần:

- Danh sách nhân sự có quyền tạo mới quy trình mẫu.
- Áp dụng mã quy trình. Mục Mã công việc mở ra ba dòng: Cấu trúc mã, Bộ đếm tự tăng bắt đầu từ, Cho phép chỉnh sửa.
- Cho phép thu hồi hồ sơ ký số.
- Nút CẬP NHẬT.

Hộp "Từ khóa mã tự động" liệt kê các từ khóa sau:

- count
- user_person_code, user_department_code, user_branch_code, user_company_code
- date
- process_code, process_count
- parent_code, project_code

Helios chưa có công việc cha và dự án, nên chưa hỗ trợ parent_code và project_code.

## Helios

| Phần | Kết quả |
| --- | --- |
| Trang `/settings/work-task-settings-process_settings` | Bố cục và chữ theo Trial. Chỉ quản trị hệ thống mở được. Nút Cài đặt nằm trên danh sách quy trình. |
| Người được tạo mẫu | Thêm Nguyễn Hải Anh. Hải Anh tạo được mẫu và chỉ thấy, sửa, xoá mẫu mình tạo. Mở mẫu của quản trị trả 404. Lê Minh Khang không có trong danh sách nên tạo mẫu bị 403. Người được tạo mẫu không đọc được trang cài đặt (403). |
| Cấu trúc mã | Đặt `{process_code}-{count,3}`, bộ đếm từ 12. Tạo quy trình từ mẫu QA_WF01 ra mã QA_WF01-012. Lần sau bỏ qua mã đã có và tăng bộ đếm. Cấu trúc có từ khóa sai bị từ chối. |
| Cho phép chỉnh sửa | Khi bật, ô Mã công việc trên trang tạo quy trình cho nhập; mã QA-TAY-01 được lưu đúng. Khi tắt, mã nhập tay bị từ chối (400). |
| Tắt Áp dụng mã quy trình | Giữ mã QT + số thứ tự như WF-05. |
| Thu hồi hồ sơ ký số | Chỉ lưu cài đặt. Có hiệu lực khi làm Trình và ký (WF-11). |
| Audit | Mỗi lần lưu ghi `workflow_settings.update` vào AdminSetting `workflow.process`. |

Test đơn vị trong `workflows.service.spec.ts` có 3 ca mới cho quyền, sinh mã và mã nhập tay.
