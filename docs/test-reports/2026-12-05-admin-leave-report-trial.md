# AT-34 — Ngày nghỉ quản trị, đối chiếu Trial trực tiếp

Ngày 05/12/2026. Nhánh `fix/AT-34-trial-leave-balances`, worktree `helios-office-lv-ui`, nền `ccd9ebc`. Đã áp chọn lọc code vào localhost:3000/API:4000; chưa push/deploy VPS.

## Mẫu đã xem

Safari, vai trò Admin trên Trial. Không tạo/sửa/import dữ liệu mẫu. Đã xem bảng năm, bảng tháng, pager, 22 cột/nhóm Tổng phép–Lũy kế–Thâm niên–Phép năm, menu chuột phải, form sửa nhiều dòng, 5 loại phép, bộ chọn năm 3×3, tháng 3×4, tìm kiếm VÀ/HΟẶC, Import hàng/cột A/E/F và lịch sử 6 cột. Import là trang riêng, tệp nằm dưới ánh xạ; không thêm link tải mẫu hoặc wizard. Chưa quan sát kết quả submit Import/Export trên Trial vì không ghi dữ liệu tại đó.

Đã xem trang Cài đặt Nghỉ phép: nhiều phiên bản chính sách theo đối tượng và khoảng hiệu lực, hợp đồng, kỳ phép (Trial đang tháng 7→6), lũy kế, thâm niên, ứng phép. Đây là AT-35, chưa triển khai. Toolbar giữ nút Cài đặt ở trạng thái tắt; không mở form giả hoặc lưu chính sách mà engine không áp dụng.

## Phần đã thực hiện

- Bảng quản trị năm/tháng riêng; trang quỹ phép cá nhân và luồng tạo đơn giữ nguyên.
- 22 cột có nhóm, màu, cuộn ngang, cột cố định, phân trang, sắp xếp, tìm từ khóa và lọc theo phạm vi tài khoản.
- Sửa nhiều dòng ngày/loại/số lượng/ghi chú bằng component chung; khóa phiên bản và khóa giao dịch theo nhân sự/năm, audit before/after. Xóa là soft-delete và đảo bút toán.
- Dòng tương lai lưu lịch, chỉ cộng đúng ngày qua worker; sửa ngày/loại đảo phần đã áp dụng trước khi ghi mới. Các số thủ công là điều chỉnh tăng/giảm theo hợp đồng sổ cái LV-12. Chưa chứng minh Trial coi chúng là điều chỉnh hay giá trị ghi đè, không tuyên bố công thức đồng nhất.
- Báo cáo phát lại bút toán theo thời gian; phân bổ sử dụng từ ngày nghỉ trong đơn. Không dùng ngày phê duyệt làm tháng nghỉ. Giữ tổng số dư hiện có; phân nhóm thâm niên theo quy tắc LV-14 hiện tại.
- Tính lại từng hồ sơ dùng engine LV-13/14 hiện có, không tính lại toàn công ty.
- Import 7 trường theo ánh xạ, kiểm tra mã trong phạm vi/ngày/số âm-dương/2 số lẻ/dòng trùng; merge theo người/ngày/loại để nhập lại không cộng chồng. Export đọc cùng bộ lọc/phạm vi; lịch sử chỉ người thực hiện hoặc system admin.
- Migration `20261205140000_leave_report_entries` đã áp riêng DB dev 5433. Root Prisma giữ các thay đổi payroll đang có.

## Safari localhost đã thử

Hồ sơ giả có sẵn `QA_CALC_1796197257345` / QA Nhân sự bảng tính, số dư ban đầu 3 ngày. Mọi sửa dữ liệu QA dưới đây đều qua trình duyệt, không qua API/DB trực tiếp.

1. Tìm đúng mã → một dòng. Cộng 2 ngày 05/01 → tồn 5. Thêm đã dùng 0,5 ngày 06/01 → tồn 4,5. Thêm +1 ngày hiệu lực 20/12 → vẫn 4,5 tại ngày 05/12.
2. Mở lại giữ đủ 3 dòng và ghi chú. Lưu nguyên dữ liệu không cộng trùng.
3. Chọn tháng 1 → phát sinh 2, dùng 0,5, cuối 1,5. Tháng 12 → tồn đầu/đóng 4,5, không tính dòng 20/12 chưa đến hạn. Điều kiện nhân sự giữ cả hồ sơ có điều chỉnh thủ công trong kỳ, luôn AND với data scope.
4. Xóa 3 dòng QA và CẬP NHẬT qua form → tồn về 3; mở form sau đó không còn dòng đã lưu. Các dòng trống thêm để thử responsive đã HỦY BỎ.
5. Tính toán lại phép năm → thông báo thành công, vẫn 3 ngày.
6. Lọc phòng ban SRG cùng từ khóa → một hồ sơ đúng. Bộ chọn năm hiện 2026–2034; chuyển năm/tháng đúng dạng mẫu. Chưa thử tất cả toán tử/lối tắt trên Safari; có test AND/OR và whitelist phía API.
7. Export qua menu → hoàn tất một dòng `bang-phep-2026.xlsx`. Đọc file tải về xác nhận một hồ sơ QA, 21 cột dữ liệu (bảng UI thêm STT), tồn 4,5, tổng 5, dùng 0,5 tại thời điểm xuất.
8. Import: user đã xác nhận upload tệp `/tmp/QA-AT34-leave.xlsx` lên localhost. Chọn hàng 2–2, mặc định A/E/F, submit → lịch sử Kết thúc/1 trên 1/100%/Admin. Số dư 3→6. Nhập lại cùng file → bản ghi lịch sử thứ hai thành công, số dư vẫn 6, form chỉ một dòng 3 ngày. Xóa dòng đó và CẬP NHẬT bằng Safari → số dư về 3. Hai lịch sử QA được giữ để đối chiếu; không còn chờ upload approval. Định dạng lịch sử đã khớp giờ trước ngày như mẫu.
9. Desktop 1814px và Safari zoom 300% ≈605 CSSpx. Đã sửa form thu nhỏ: body cuộn, nút HỦY BỎ/CẬP NHẬT luôn hiển thị đầy đủ; đưa zoom về 100%. Trang Import có footer trên thanh điều hướng di động.

## Kiểm tra kỹ thuật

- 62 test / 3 suite `modules/leave` đạt; 3 test workbook đạt.
- Truy vấn đọc DB thật xác nhận điều kiện worker so sánh amount/appliedAmount hợp lệ, không còn dòng QA đến hạn chưa áp dụng.
- API isolated typecheck, web typecheck, web production build webpack đạt. ESLint phạm vi thay đổi không lỗi/cảnh báo. `audit:features --strict` đạt.
- GitNexus CLI fallback vì MCP không được cung cấp; FTS không khả dụng. Impact đã chạy trước sửa. Class ReportService có 5 caller trực tiếp, báo CRITICAL/184 processes; ReportBoard báo CRITICAL do đồ thị liên kết component chung. Đã cảnh báo trước chỉnh sửa, giới hạn code mới và chạy regression leave. Detect staged: 28 file/141 symbol, không partial/truncated, các file thuộc AT-34 và worker đã dự kiến. Compare main có 688 file/2072 symbol do nhánh kế thừa nhiều thay đổi trước; danh sách bị giới hạn 1000 symbol, không coi đây là chứng nhận sạch toàn nhánh so với main. Đã kiểm tra riêng diff staged. Kết quả thô lưu `.logs/at34-detect-*-raw.json`.

## Còn lại

AT-34 partial: UI và Import/reimport đã nghiệm thu localhost; semantics ghi đè/điều chỉnh của Trial và submit Import Trial chưa xác minh. AT-35 todo: chính sách cấu hình thật theo phạm vi/kỳ áp dụng. Không coi toàn bộ Ngày nghỉ đã tương đương mẫu. Chưa push hoặc triển khai VPS; VPS vẫn bản AT-31 `27368c9`.
