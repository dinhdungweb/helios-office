# AT-26 · Lương vị trí · 15/12/2026

## Đối chứng trên Chrome HELIOSOFFICIAL

Trong Nhân sự → Tất cả, trước khi tạo hồ sơ mới, danh sách có 3.487 người. Tìm kiếm nâng cao với điều kiện Lương vị trí lớn hơn 0 cho kết quả 0 ở mọi trạng thái. URL do giao diện tạo chứa trường `salary_real`, toán tử `greater` và giá trị `0`.

Đã mở [Ngạch bậc lương](https://trial.1office.vn/settings/personnel-contract-settings-salary_grade) và bật tạm QA_AT26_1512 duy nhất cho vị trí QA_AT26_FIXED_1512. Tạo [hồ sơ QA 13161](https://trial.1office.vn/apps/personnel-profile-profile/view?ID=13161&name=visual-2473&tab=work) mã QA_AT26_GRADE_1512. Không tạo tài khoản hoặc ký số. Mở form mới sau khi bật ngạch, chọn Lương theo ngạch từ đầu, chọn phòng và vị trí QA, chọn bậc 1. Trial tự điền 1.820.164 đồng. Hợp đồng QA có hiệu lực từ 15/12/2026. Lịch sử thỏa thuận hiển thị bậc 1 và Lương cơ bản gross 1.820.164 đồng từ hợp đồng. Trên danh sách nhân sự giới hạn đúng mã QA, tạm bật hai cột cùng nhãn Lương vị trí. Ô salaries trống và ô salary_real kiểu money có 1,820,164. Đã tắt lại cả hai và xác nhận bố cục.

Trong Sửa hồ sơ → Công việc, khai trực tiếp cùng ngạch, bậc và ngày cho 13161. Mở lại lịch sử thấy nguồn Từ cập nhật hồ sơ nhân sự và cùng số tiền. Đã chuyển ngạch QA về Không hoạt động, tải lại và kiểm tra. Không sửa ngạch khác. Hồ sơ và hợp đồng QA được giữ để đối chiếu. Form nhập Excel có mục Lương và phụ cấp, chưa kiểm tra được với tệp mới do quyền tệp trong Chrome.

## Danh sách nhân sự trên mẫu bảng công

Nhân bản [582](https://trial.1office.vn/apps/timekeep-attendance-template/view?ID=582), dùng Mã NS chứa QA_AT26_GRADE_1512. Xác nhận mã đơn lẻ tìm đúng một người, sau đó kết hợp Lương vị trí. Hủy bỏ sau thử, không lưu hoặc bật mẫu. Đối chiếu với hồ sơ có dòng cb trong Helios QA. Cột cuối là mẫu kiểm soát độc lập nhập qua danh mục Helios.

| Điều kiện | Trial 13161 | Helios chỉ có cb | Helios nhập Lương vị trí |
|---|---:|---:|---:|
| Bằng 1.820.164 | 0 | 0 | 1 |
| Khác 1.820.164 | 1 | 1 | 0 |
| Lớn hơn 0 | 0 | 0 | 1 |
| Lớn hơn hoặc bằng 1.820.164 | 0 | 0 | 1 |
| Nhỏ hơn 0 | 1 | 1 | 0 |
| Nhỏ hơn hoặc bằng 1.820.164 | 1 | 1 | 1 |
| Khoảng 1.820.163 đến 1.820.165 | 0 | 0 | 1 |
| Để trống | 0 | 0 | 0 |
| Nhỏ hơn 1.820.163 | 1 | 1 | 0 |
| Khoảng −1 đến 0 | 1 | 1 | 0 |

Đã thử bằng và lớn hơn 0 ở cả hai nguồn trên Trial. Kết quả như nhau. Xác định được nguồn hiển thị dương nhưng chưa có bằng chứng nguồn nào làm điều kiện bằng số dương trả đúng người trên Trial. Không suy ra nhân sự nhận lương âm. Không dùng chỉ tiêu MONTH, dải vị trí, gross hay P1 để suy đoán thay cho giá trị lọc.

## Lỗi tái hiện tại Helios

Thao tác tạo thành phần lương của web gửi tên và loại, không gửi mã. API sinh mã luong_vi_tri cho tên Lương vị trí. Trước sửa, cùng dữ liệu qua API đọc hồ sơ có 1.820.164 nhưng people-preview bằng 1820164 trả rỗng. Sau sửa trả đúng một ID. Chỉ xét dòng loại salary trong kỳ hiệu lực. Ưu tiên position_salary, tiếp theo salary_real, sau đó luong_vi_tri. Không cộng chồng giữa các mã, giữ nguyên giá trị 0. Không thay đổi cách tính lương, quyền, schema hoặc dữ liệu đã chốt.

QA dùng PostgreSQL và Redis riêng, migration đầy đủ, Nest và Supertest. Mô phỏng danh tính ở bước xác minh token. Tạo danh mục và 10 kỳ lương bằng HTTP. Đối chiếu 16 tập ID, bao gồm mức 0, ngoài kỳ, lịch sử, kỳ tương lai, số thập phân, lương có nhiều mã và hồ sơ nhập. Thử đồng thời mã và số lương, xác nhận phản hồi không trả mức lương. Lưu danh sách, đọc lại thành viên và báo cáo đúng một người. Thiếu quyền trả 403. Kiểm thử mới thất bại trước sửa rồi đạt sau sửa. 1.796 unit API, 117 E2E, 90 web đạt. Build API và typecheck đạt, lint 0 lỗi và 84 cảnh báo.
