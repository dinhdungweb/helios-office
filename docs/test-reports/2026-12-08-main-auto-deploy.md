# CORE-31 — tự deploy main, 08/12/2026

## Phạm vi

- Worktree riêng từ production `bfd197c`; không gộp local dirty payroll/AU/AT16.
- Main từ `649504a` fast-forward qua đúng71commit production tới `1625b5d` (bộ deploy/tài liệu), không force push.
- GitHub Actions job không bắt đầu vì account billing lock; dùng systemd timer VPS160, không lưu khóa SSH VPS/token GitHub trên CI hoặc mở webhook.
- Không đổi UI/API nghiệp vụ, dữ liệu nhân sự, mật khẩu, DNS, volume hoặc compose production.

## Kiểm tra

- Local: 23 test deploy; 877 unit/102suite và87e2e/14suite; webpack web/API build, typecheck, lint (0lỗi/82cảnh báo có sẵn), audit features strict đạt.
- GitNexus impact orchestration LOW/1caller, retention LOW/3caller/1flow, installer LOW/1caller. Detect staged10tệp/36symbol/5flow MEDIUM, đúng bộ deploy/tài liệu. Compare main722tệp/860flow CRITICAL phản ánh lịch sử đã production; đã báo trước khi cập nhậtmain.
- VPS: 23 test Python đạt, installer không restart app; health DB/Redis/worker vẫn up sau chuyển source thành symlink baseline. Bare Git clone một lần4.22MiB, không clone mỗi release.
- Lượt đầu chạy từ main qua systemd; build container uid1000, cap-drop/no-new-privileges,5GiB/3CPU, không secret production/Docker socket. Kiểm tra lúc e2e dùng~1009MiB, không vượt giới hạn.
- Fail injection: build lỗi không restart live, lỗi health rollback app, không restore DB, ngắt giữa deploy phục hồi journal, SHA lỗi không buildlặp, main đổi bỏ candidate, chỉ giữ2release/3dump và backup lỗi ghim, bảo vệ source đang mounted/đường dẫn/symlink.

## Nghiệm thu production

- `DEPLOY_OK 1625b5d532a67fcce5a624572eac382fbe90c3bb` lúc12:55:41+07; lượt đầu bắt đầu12:43. API/web/worker revision khớp,3lần health/login/guard liên tiếp đạt và heartbeat mới. Không có migration pending ở lần này.
- Timer enabled lúc12:57:06, tự gọi service và trả `UP_TO_DATE` lúc12:57:07; không build lại khi SHA không đổi.
- Backup566599byte, `pg_restore --list` exit0. Releases đúng2: baselinebfd197c và1625b5d; DB/Redis/storage volume không thay.
- Public HTTPS login200/TLSverify0; Chrome mở trang cần quyền chuyển đúng về login và giao diện tải đầy đủ. Phiên Admin hết hạn sau khởi động lại Chrome, chưa kiểm tra trang hồ sơ có đăng nhập ở lượt này; không dùng mật khẩu khác/không tạo nghiệp vụ.
- Lint0lỗi/82cảnhbáo có sẵn. Cổng kiểm tra hoàn tất trên VPS. Rollback lỗi được kiểm qua23test chèn lỗi, không cố gây lỗi trên production.
- GitHub Actions billing lock vẫn còn; không tuyên bố Actions đã được sửa. Tự deploy không phụ thuộc Actions.

