# PY-06 — Admin tự cấu hình mẫu lương, 09/12/2026

## Phạm vi

Nhánh feat/PY-06-admin-payroll-configuration, nền main29a045f. Không nhập chính sách trả lương thật của công ty. PY-06 vẫn partial; PY-11/12/13/14 chưa triển khai trong đợt này.

## Mẫu thực tế

Đã mở Trial `/apps/wage-template` và `/apps/wage-template/add` bằng vai trò quản trị: thông tin chung rộng550px, mã/tên cùng hàng, nguồn công/thủ công, phòng ban/vị trí, quản lý/theo dõi, hình thức, hiển thị phiếu, mô tả; bảng cột ngang, nguồn dữ liệu/công thức/hằng số, kiểu số/chữ, tổng hợp SUM/MIN/MAX/LAST/AVERAGE/công thức, mô tả; CẬP NHẬT/HỦY BỎ. Chỉ xem và thao tác form chưa lưu rồi Hủy; không ghi Trial.

## Thay đổi

- Cấu hình chung lưu cùng phiên bản bất biến của mẫu; kiểm tra người/phòng ban/vị trí đang hoạt động trong phạm vi payroll.manage; giữ guard2FA và audit không chứa số tiền.
- Admin tự đặt nguồn và phạm vi nhân sự, quản lý/theo dõi, phiếu lương, hình thức, mô tả; cột công thức/hằng số và phép tổng hợp trung bình. Không viết cứng công chuẩn hay tỷ lệ công ty.
- Kỳ mới kế thừa cấu hình mẫu, mặc định chỉ chọn tháng; có phần mở rộng để đổi nguồn/phạm vi. Nguồn công bắt buộc tháng đã chốt.
- THUC_LINH/TONG_THUNHAP là từ khóa đầu ra tường minh cho tính cả kỳ; mẫu cũ không bị suy đoán cột NET hoặc sửa lại.
- Migration chỉ thêm PayrollTemplateVersion.configuration JSONB nullable, tương thích dữ liệu cũ.

## Nghiệm thu Safari qua giao diện

Môi trường127.0.0.1:3100/API4100, DB helios_payroll_qa_20261208 và RedisDB5 riêng; worker chỉ nghe payroll-calculation. Đăng nhập Admin qua form, không dùngAPI thay thao tác nghiệp vụ. Dev cache cũ làm tải lại/login vòng lặp, đã dừng riêng webQA và dựng lại cache; sau đó vào form bình thường.

1. Tạo mẫu **QA Admin tự cấu hình0912**, mã tự sinhBL_0001, id89577da5-b23e-49d0-bd94-611480bac3d0. Chọn phòng banQA PY-08 Lương, quản lý Lê Minh Khang, nguồn công, phiếuCó, mô tảQA.
2. Tạo4cột: BASIC từ lương cơ bản; WORK từ công làm việc; STD hằng số26; THUC_LINH công thức BASIC*WORK/STD, tổng hợpSUM khi tách giai đoạn.
3. Bấm CẬP NHẬT, trang chi tiết hiển thị đúng cấu hình và phiên bản1.
4. Bấm Bảng lương, chọn tháng10/2026 bằng calendar; mở phạm vi xác nhận kế thừa1phòng ban; tạo kỳ15c617eb-f768-469d-8d4b-69416d2aaa35 đủ2nhân sự.
5. Thao tác khác→Tính lại→ĐỒNG Ý: đạt2/2(100%). A đổi mức lương giữa tháng cho32.000.000; B cho21.000.000; tổng53.000.000, đúng dữ liệu QA và công thức không tính phép/OT của mẫu này.
6. Sửa STD26→25 quaUI, lưu phiên bản2. Mở lại kỳ cũ→Chi tiết công thức: vẫn ghim bản1/STD26/tổng53.000.000; nguồn, phòng ban và quản lý kế thừa đúng.

Không sửa dữ liệuDB gốc, production hay credential/nhóm quyền. Không chốt/công bố kỳ thử mới.

## Kiểm tra tự động

913unit/109suite,90API e2e/15suite,15UIpolicy đạt; typesAPI/web đạt; APIbuild đạt; lint0lỗi81cảnh báo sẵn có; audit strict0lỗi0cảnh báo0route thiếu. Webbuild webpack/typecheck cuối phiên đạt. GitNexus reindex đạt27.443nodes/67.399edges; detect_changes(all) và compare với main/origin/main đã chạy. Nhánhmain local cũ649504a nên compare main gồm lịch sử; origin/main29a045f chỉ có30file của đợt này,203symbol/20flow/critical. Các flow auth/UI dùng chung là caller của trang, không sửa nguồn auth. Kiểm tra diff thực tế chỉ payroll/schema/migration/test/docs, không credential/.env.

## Chưa nghiệm thu / khác biệt còn lại

Chưa resize màn hình nhỏ và thử bộ chọn người bằng bàn phím đầy đủ. Trial có người được xem theo phạm vi dòng, lịch tự tạo kỳ, liên kết tổng hợp và cột tổng hợp riêng: chưa triển khai các phần này, không thêm control giả. Chưa cấu hình BHXH/TNCN/thưởng phạt/tạm ứng hay đối soát tháng thật. Không kết luận toàn bộ UI/chức năng đã giống Trial.

## Bổ sung sau push235b6ef

- Đã push feature branch và main235b6ef. VPS160 nhận09:26:58+07, unit913đạt09:28:41, đang các gate tiếp theo. Office Admin đăng nhập được qua thông tin đã lưu, danh sách mẫu hiện0 trước deploy.
- Safari cửa sổ574px: form vừa khung; zoom thêm một mức cho bố cục một cột, bảng cấu hình cột có cuộn ngang riêng; cuộn đáy thấy đủ CẬP NHẬT/HỦY BỎ phía trên navigation mobile. Bộ chọn Người theo dõi mở→Escape đóng và trả focus trigger, không thay lựa chọn. Hủy rời form. Chưa test thiết bị mobile thật.
- Root đã áp duy nhất migration mới thêmJSONB, Prisma generate và typecheckweb/API đạt; healthroot3000/4000/worker bình thường. Giữ nguyên.env và dirty khác. QA4100/worker Redis5 riêng.

## Nghiệm thu production09:41, 09/12/2026

VPS160 journal DEPLOY_OK09:39:33+07 cho235b6ef6812a2a1b4df60155262657f81d2c74c4. Đọc /workspace/.helios-revision trong cả API/web/worker đều đúngSHA. Các gate build/types/tests/audit/lint đạt; lint0lỗi81cảnh báo. Migration additive đã qua gate và app health DB/Redis/worker up.

Safari Admin production: tải lại danh sách0mẫu→Tạo nhanh/Loại bảng lương→form mới đúng trường; mở phòng ban tải catalog thật; chuyển Cập nhật thủ công ẩn bảng công/phòng ban/vị trí; mở Người quản lý tải danh sách thật; Escape đóng, HỦY BỎ về danh sách vẫn0. Không bấm CẬP NHẬT, không tạo mẫu/kỳ hoặc thay đổi chính sách/số lương thật. Nghiệp vụ lưu/tính/version đã QA quaUI trênDB riêng như trên.

API4100/web3100/worker QA đã dừng sau nghiệm thu; root3000/API4000/worker vẫnup. Chỉ docs nghiệm thu saupush còn dirty, không pushdocs-only để tránh kíchbuild lại. PY06 vẫnpartial theo các khoảng trống đã ghi; PY11–14 vẫntodo.
