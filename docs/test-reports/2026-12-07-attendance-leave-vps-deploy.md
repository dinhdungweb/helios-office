# AT-32 / AT-34 / AT-35 / LV-27 — Triển khai VPS 157

Ngày 07/12/2026, bản web mới khởi động lúc **14:23:05 +07** trên https://office.sunrockgroup.vn.

## Phiên bản và phạm vi

- Đã push nhánh `feat/AT-35-leave-policies`, remote xác nhận code `a32d9d4efe1bb169371fd0c320d187d3913808f5`.
- VPS `157.66.81.25`, source `/opt/helios-office-test/source`, symlink hiện hữu tới `releases/au05-4bf5823`. Git fast-forward detached HEAD từ `27368c9` đến `a32d9d4`. Không clone thêm source/release.
- Gồm Máy chấm AT-32, bảng phép quản trị AT-34, cài đặt phép AT-35 và bản sửa gửi nháp tạo hộ LV-27 đã nghiệm thu local. Giữ trạng thái partial và các giới hạn Trial trong backlog; deploy không đồng nghĩa toàn bộ nghiệp vụ đã tương đương Trial.
- Dirty trước deploy chỉ có `apps/web/next-env.d.ts` tự sinh; đã giữ patch. Không đưa các thay đổi payroll/workspace root chưa commit vào VPS.

## Sao lưu và cập nhật

- Backup `/opt/helios-office-test/rollback-at35-a32d9d4`: `before.sha`, `next-env.patch`, `before.dump` PostgreSQL 509 KB/quyền600, `api-dist`, `web-next` của bản trước. Sau dọn cache, cả thư mục khoảng46 MB; vẫn giữ artifact cần chạy lại bản trước và DB dump.
- Dùng compose thực tế `/opt/helios-office-test/compose.yaml`, `--env-file infra.env`. Không in/thay secret hay cấu hình kết nối.
- Áp đúng 4 migration bổ sung bảng/cột: `20261205113000_attendance_device_settings`, `20261205123000_attendance_device_connector_settings`, `20261205140000_leave_report_entries`, `20261206003000_leave_policy_settings`. Sau triển khai Prisma báo 92 migration, database schema up to date.
- Prisma Client v7.8.0 generate và API Nest build đạt. ExcelJS đã có trong dependency hiện hữu; không cài lại toàn bộ node_modules.
- Web build webpack compile đạt trong116 giây, TypeScript và sinh route hoàn tất. Trong lúc build đã stop web, giữ `.next` trước trong backup; có nhánh phục hồi nếu build lỗi, không phải dùng nhánh đó.
- Restart API và worker, khởi động web thành công. Marker `at35-a32d9d4-web-ready` ghi `2026-12-07T14:23:05+07:00`. Log tại `at35-a32d9d4-api.log` / `at35-a32d9d4-web.log` trên VPS.

## Xác minh production

- Health công khai: status ok, database/redis/worker đều up; heartbeat worker mới sau restart. Trang login HTTP200. Kiểm tra lại từ máy local lúc14:29 vẫn đạt.
- Chưa đăng nhập gọi `/api/v1/leave-policy` và `/api/v1/leave-reports` trả401. Lượt đầu thử nhầm path số ít `/leave-report` trả404; route đúng số nhiều đã kiểm tra lại401.
- Safari phiên Admin trên tên miền thật: Ngày nghỉ tải9hồ sơ cùng cột tổng phép/lũy kế/thâm niên/phép năm; Cài đặt mở đủ đối tượng/thời gian/hợp đồng và bộ chọn tháng chung.
- Safari Máy chấm: danh sách0máy đúng dữ liệu production hiện tại, ba tab Tất cả/Hanet/Loại khác; mở Thêm mới thấy form Hanet và danh sách loại máy, HỦY BỎ không lưu. Import mở trang riêng với chọn Excel, hàng và ánh xạ cột; HỦY BỎ về danh sách.
- Không lưu cài đặt phép, tạo/sửa máy, upload/import, tính lại số dư hay gửi/duyệt đơn production trong lượt smoke. Không mang hồ sơ/đơn/hợp đồng/policy QA local lên VPS; không sửa mật khẩu/nhóm quyền. LV-27 đã nghiệm thu hành vi lưu nháp→gửi trước deploy bằng Safari localhost, không tạo thêm đơn thật trên VPS để thử lại.

## Dung lượng và giới hạn

- Chỉ dọn hai thư mục cache webpack có thể tái tạo của build mới và `web-next` dự phòng. Giữ các phần runtime `.next`, API dist, source, storage và DB dumps. Không xóa dữ liệu nghiệp vụ.
- Đĩa sau dọn: **còn9,3 GB, dùng86%**, tốt hơn trước deploy8,6 GB/87%. Không tích lũy thêm bản source; bản dự phòng gần nhất giữ artifact runtime và DB.
- Chưa thử máy chấm vật lý/cloud connector, cấu hình phép thật hoặc phát sinh nghiệp vụ phép trên VPS sau deploy. Các giới hạn AT-32/35 nêu trong báo cáo đối chiếu vẫn còn.
