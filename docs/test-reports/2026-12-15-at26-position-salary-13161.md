# AT-26 · Lương vị trí · 15/12/2026

## Quy tắc đã thống nhất

Theo lựa chọn của chủ dự án ngày 15/12, bộ lọc của Helios ưu tiên số tiền hiển thị. Dùng cùng nguồn với SALARY_REAL trong kỳ lương đang hiệu lực tại thời điểm lấy danh sách. Nếu có dòng loại salary mang mã basic, cb hoặc salary_type_cb, cộng các dòng gross như công thức tháng. Có giá trị 0 thì giữ 0. Khi không có dòng gross, ưu tiên từng mã riêng position_salary, salary_real, luong_vi_tri. Không suy ra gross từ khung lương của vị trí, P1, net hoặc phụ cấp.

Điểm khác Trial được chấp nhận là Lương vị trí bằng 1.820.164 hoặc lớn hơn 0 phải tìm thấy hồ sơ có số hiển thị 1.820.164. Các mẫu lưu danh sách giữ tập ID đến khi người quản lý chọn lại. Lúc lấy danh sách dùng lương đang hiệu lực, báo cáo từng kỳ dùng ngày cuối kỳ hoặc phân đoạn. Không tính lại bảng công đã chốt.

## Đối chứng trên Chrome HELIOSOFFICIAL

Trong Nhân sự → Tất cả, trước khi tạo hồ sơ mới, danh sách có 3.487 người. Tìm kiếm nâng cao với điều kiện Lương vị trí lớn hơn 0 cho kết quả 0 ở mọi trạng thái. URL do giao diện tạo chứa trường `salary_real`, toán tử `greater` và giá trị `0`.

Đã mở [Ngạch bậc lương](https://trial.1office.vn/settings/personnel-contract-settings-salary_grade) và bật tạm QA_AT26_1512 duy nhất cho vị trí QA_AT26_FIXED_1512. Tạo [hồ sơ QA 13161](https://trial.1office.vn/apps/personnel-profile-profile/view?ID=13161&name=visual-2473&tab=work) mã QA_AT26_GRADE_1512. Không tạo tài khoản hoặc ký số. Mở form mới sau khi bật ngạch, chọn Lương theo ngạch từ đầu, chọn phòng và vị trí QA, chọn bậc 1. Trial tự điền 1.820.164 đồng. Hợp đồng QA có hiệu lực từ 15/12/2026. Lịch sử thỏa thuận hiển thị bậc 1 và Lương cơ bản gross 1.820.164 đồng từ hợp đồng. Trên danh sách nhân sự giới hạn đúng mã QA, tạm bật hai cột cùng nhãn Lương vị trí. Ô salaries trống và ô salary_real kiểu money có 1,820,164. Đã tắt lại cả hai và xác nhận bố cục.

Trong Sửa hồ sơ → Công việc, khai trực tiếp cùng ngạch, bậc và ngày cho 13161. Mở lại lịch sử thấy nguồn Từ cập nhật hồ sơ nhân sự và cùng số tiền. Đã chuyển ngạch QA về Không hoạt động, tải lại và kiểm tra. Không sửa ngạch khác. Hồ sơ và hợp đồng QA được giữ để đối chiếu. Form nhập Excel có mục Lương và phụ cấp, chưa kiểm tra được với tệp mới do quyền tệp trong Chrome.

## Danh sách nhân sự trên mẫu bảng công

Nhân bản [582](https://trial.1office.vn/apps/timekeep-attendance-template/view?ID=582), dùng Mã NS chứa QA_AT26_GRADE_1512. Xác nhận mã đơn lẻ tìm đúng một người, sau đó kết hợp Lương vị trí. Hủy bỏ sau thử, không lưu hoặc bật mẫu. Cột Helios QA dùng dòng lương cb 1.820.164. Bảng dưới đây ghi số người tìm thấy.

| Điều kiện | Trial 13161 | Helios QA |
|---|---:|---:|
| Bằng 1.820.164 | 0 | 1 |
| Khác 1.820.164 | 1 | 0 |
| Lớn hơn 0 | 0 | 1 |
| Lớn hơn hoặc bằng 1.820.164 | 0 | 1 |
| Nhỏ hơn 0 | 1 | 0 |
| Nhỏ hơn hoặc bằng 1.820.164 | 1 | 1 |
| Khoảng 1.820.163 đến 1.820.165 | 0 | 1 |
| Để trống | 0 | 0 |
| Nhỏ hơn 1.820.163 | 1 | 0 |
| Khoảng −1 đến 0 | 1 | 0 |

Đã thử bằng và lớn hơn 0 ở cả hai nguồn trên Trial. Kết quả như nhau. Xác định được nguồn hiển thị dương nhưng chưa có bằng chứng nguồn nào làm điều kiện bằng số dương trả đúng người trên Trial. Không suy ra nhân sự nhận lương âm.

## Lỗi tái hiện tại Helios

Thao tác tạo thành phần lương của web gửi tên và loại, không gửi mã. API sinh mã luong_vi_tri cho tên Lương vị trí. Trước sửa, cùng dữ liệu qua API đọc hồ sơ có 1.820.164 nhưng people-preview bằng 1820164 trả rỗng. Sau sửa trả đúng một ID. Chỉ xét dòng loại salary trong kỳ hiệu lực. Khi thiếu gross, ưu tiên position_salary, tiếp theo salary_real, sau đó luong_vi_tri. Không cộng chồng giữa các mã, giữ nguyên giá trị 0. Không thay đổi cách tính lương, quyền, schema hoặc dữ liệu đã chốt.

QA dùng PostgreSQL và Redis riêng, migration đầy đủ, Nest và Supertest. Mô phỏng danh tính ở bước xác minh token. Tạo danh mục và 10 kỳ lương bằng HTTP. Đối chiếu 16 tập ID, bao gồm mức 0, ngoài kỳ, lịch sử, kỳ tương lai, số thập phân, lương có nhiều mã và hồ sơ nhập. Thử đồng thời mã và số lương, xác nhận phản hồi không trả mức lương. Lưu danh sách, đọc lại thành viên và báo cáo đúng một người. Thiếu quyền trả 403. Kiểm thử mới thất bại trước sửa rồi đạt sau sửa. 1.799 unit API, 117 E2E, 90 web đạt. Build API và typecheck đạt, lint 0 lỗi và 84 cảnh báo.


## Kiểm tra chéo số hiển thị và bộ lọc

Trên bản cuối, xác nhận lại 16 tập ID và chạy thêm 10 phép cho từng hồ sơ trong ba trường hợp dưới đây. Mẫu báo cáo dùng công thức =SALARY_REAL tháng 12/2026. So sánh với kết quả people-preview khi thêm điều kiện Mã NS. Đạt 30/30 phép. Không có lỗi công thức.

| Dòng lương cùng kỳ | SALARY_REAL | Lọc bằng số hiển thị | Lọc lớn hơn 0 |
|---|---:|---:|---:|
| cb 1.820.164 | 1.820.164 | 1 | 1 |
| cb 4.151.223, P1 3.151.219 và luong_vi_tri 123.123 | 4.151.223 | 1 | 1 |
| cb 0 và position_salary 1.010.111 | 0 | 1 | 0 |

## Nghiệm thu Chrome trên Helios QA

Cùng hồ sơ HELIOSOFFICIAL, mở form AttendanceTemplateBoard bằng Next với server actions của web và API QA riêng. Phiên thử dùng danh tính mô phỏng. Có 100 điều kiện. Lọc bằng 1.820.164 trả về hai người từ hai nguồn cb và luong_vi_tri. Giới hạn theo Mã NS của từng hồ sơ để kiểm tra từng kết quả.

- NB khớp khi bằng, lớn hơn hoặc bằng, nhỏ hơn hoặc bằng 1.820.164, lớn hơn 0 và trong khoảng 1.820.163 đến 1.820.165. Không khớp khi khác 1.820.164, nhỏ hơn 0 hoặc để trống. Đã kiểm tra cả tám toán tử.
- QA_AT2627_1512_XM khớp 4.151.223, không khớp P1 3.151.219. Chuyển sang Công thức chấm công rồi quay lại vẫn còn bộ lọc và giá trị.
- ZERO_GROSS chỉ khớp bằng 0 trong ba phép bằng 0, lớn hơn 0 và để trống.

Build web thành công. 25 kiểm thử triển khai đạt, tổng cộng 2.031 kiểm thử tự động đạt. Đã dừng dịch vụ QA riêng sau kiểm tra.

## Hậu kiểm phát hành

Đầu main là 8f6e80e791c474ddc8169cafb6863e0fbb271cd2. Ghi nhận một lần 502 tại /login lúc 12h14m08. Lúc 12h14m39 web đã chuyển từ YxUtzMqVCvICMK9020nkJ sang XzCPw6VsDVxy68O6CcJ1B. Ba lượt liên tiếp thấy cùng bản mới, database, redis và worker hoạt động, heartbeat tăng. Trang đăng nhập và health trả 200. Bốn API danh sách chia sẻ, mẫu bảng công, tùy chọn và từ khóa trả 401 khi chưa đăng nhập. Kiểm tra từ bên ngoài, chưa đọc trực tiếp SHA của các container trên VPS.

## Hậu kiểm sau đăng nhập trên production

Ngày 15/12/2026, dùng lại tab Chrome HELIOSOFFICIAL đã đăng nhập. Từ danh sách 0 bảng, mở Tạo nhanh → Bảng chấm công. Có 100 điều kiện và 8 toán tử Lương vị trí. Kết hợp Mã NS chứa QA_AT26_GRADE_1512 với lớn hơn 0, thuộc khoảng 1.820.163 đến 1.820.165 và bằng 1.820.164. Trường tiền có phân nhóm hàng nghìn. Chuyển sang Công thức chấm công → Từ khóa → Từ khóa bảng đơn tháng, thấy SALARY_REAL và SALARY_TYPE_CB trong 274 dòng dữ liệu. Quay lại Thông tin chung, mã, toán tử bằng và 1,820,164 vẫn còn.

Chỉ đếm kết quả trên giao diện. Mã NS chứa chữ số 1 trả 7 dòng dữ liệu ngoài tiêu đề. Khi bỏ giới hạn theo mã, lọc Lương vị trí lớn hơn 0, bằng 0 hoặc để trống đều chỉ có dòng chờ chọn nhân sự. Kiểm tra riêng Ngày điều chỉnh lương trước 16/12/2026 cũng không có dòng khớp trong phạm vi phiên này. Trường ngày lấy từ kỳ lương đang hiệu lực. Quy tắc để trống phân biệt dòng nhập trống và hồ sơ chưa khai lương theo mẫu Trial 579. Không suy ra lương của nhân sự từ kết quả trên. Đối chứng số dương thực hiện ở QA, chưa có ca dương trên production.

Đã hủy cả hai bản nháp, danh sách sau khi hủy vẫn 0 bản ghi. Không tạo hồ sơ, sửa lương hoặc lưu bảng công trên production.
