# AU-05 · Cấp tài khoản không cần email — 18/12/2026

## Đối chiếu 1Office Trial (chỉ xem, không lưu)

- Hồ sơ 13155: Email "--" nhưng Tài khoản 1Office có giá trị, nên Trial cấp được tài khoản khi hồ sơ không có email.
- Hồ sơ 13156 (không email, chưa có tài khoản), menu → Tạo tài khoản: hộp "Kích hoạt tài khoản" gồm Tên đăng nhập, Nhóm người dùng, khung loại tài khoản, Mật khẩu, ba ô chọn (tự tạo tên đăng nhập, mật khẩu ngẫu nhiên, gửi email thông tin đăng nhập), Ngày kích hoạt. Không có ô Email. Đã bấm HỦY BỎ.

## Thay đổi

- DB: `UserAccount.email` cho phép null (migration `20261218090000_au05_account_without_email`, chỉ `ALTER COLUMN "email" DROP NOT NULL`). Ràng buộc unique giữ nguyên; Postgres cho nhiều giá trị null.
- Deploy: `infra/deploy/deploy.py` nhận tự động đúng một mẫu `ALTER TABLE … ALTER COLUMN … DROP NOT NULL` đứng riêng; các lệnh ALTER COLUMN khác vẫn bị chặn. Có test, README đã ghi.
- API: DTO tạo tài khoản không bắt email; dùng email hồ sơ khi có, không tự bịa địa chỉ. Keycloak tạo user theo tên đăng nhập, `emailVerified` chỉ bật khi có email. Không có email thì: bỏ qua thư mời (audit `account.invite.skipped` lý do `no_email`), gửi lại thư mời báo lỗi rõ, quên mật khẩu bỏ qua, đặt lại mật khẩu qua email bị chặn (dùng mật khẩu tạm), thông báo chỉ gửi trong ứng dụng, mã 2FA qua email bị chặn và mục email trong cài đặt 2FA hiện không khả dụng.
- Web: hộp Kích hoạt tài khoản bỏ ô Email như Trial; thông báo "Hồ sơ chưa có email nên chưa gửi thông tin đăng nhập."; các màn hình quản trị tài khoản hiển thị được tài khoản không email; hộp đặt lại mật khẩu khóa lựa chọn gửi email.

## Kiểm tra

- Deploy: `python3 -m unittest tests.test_deploy` 26/26.
- API: tsc sạch; Jest 2.121/2.121 (lần chạy đầu có 1 bài chập chờn, chạy lại đạt); E2E 119/119.
- Web: tsc sạch; ESLint 0 lỗi; build đạt; UI policy 113/0; `audit:features --strict` đạt.
- QA local (DB `helios_at38_qa_20261209`, Keycloak local): danh sách hồ sơ → HL-002 Nguyễn Hải Anh (không email) → Tạo tài khoản: không có ô Email, CẬP NHẬT tạo `anhnh`, email null, `keycloakUserId` thật; nhật ký có `account.create` và `account.invite.skipped` (`no_email`). Trang chi tiết tài khoản hiển thị được; hộp Gửi mật khẩu khóa "Gửi email đặt lại mật khẩu" ("Tài khoản chưa có email.") và chọn sẵn mật khẩu tạm. Đã đóng mà không đặt lại.
- Tài khoản `anhnh` để lại trên QA local làm dữ liệu kiểm thử.

## Lưu ý phát hành

Có migration: chỉ bỏ NOT NULL, được bộ deploy tự áp sau thay đổi trên. Chưa kiểm tra production.
