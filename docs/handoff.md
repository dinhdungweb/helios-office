# Bàn giao phiên làm việc

Đọc file này trước tiên khi bắt đầu một phiên mới (máy mới, người mới, hoặc Claude Code ở phiên khác). Cập nhật nó mỗi khi dừng giữa chừng. Cập nhật lần cuối: 2026-12-02.

## Đang ở đâu

- **`main`:** Phase 0–3 đã đóng (Phase 3 đóng 2026-11-30). Phase 2 có 33/33 item `done` nhưng chưa đóng: còn task 24 (đối chiếu một tháng log máy chấm công thật với bảng HR tính tay), xem `docs/plans/phase-2.md`.
- **Kiểm thử giao diện Phase 3b:** Codex, PR #7, `docs/test-reports/phase-3b-ui.md` (25/26 PASS; lỗi bộ lọc loại đơn đã sửa ở nhánh `fix/LV-03-type-filter`).
- **Môi trường Codex riêng:** thư mục `../helios-office-task10`, DB `helios_task10`, Redis db 10, realm `helios-office-task10`, API :4100, web :3100.
- **Phase 4 (hồ sơ mở rộng & hợp đồng):** hoàn tất 53/53 mục và đã nghiệm thu cục bộ. Đang chờ review [PR #9](https://github.com/dinhdungweb/helios-office/pull/9) từ `feat/phase-4` vào `main`. CORE-21 đã thử chuyển dữ liệu, xoay khóa, quyền và audit bằng dữ liệu thử. CT-15 đã thử nhập và xuất Excel trên Safari với HCNS, xác minh file xuất trên MinIO và audit qua DB. Task 10 đã áp migration dev, thử Safari luồng mẫu và bảng hết hạn, đọc nội dung Word qua MinIO và thử worker ở các mốc 30/15/7 ngày. Task 9 đã thử trên Safari luồng lưu liên hệ, gửi và duyệt ngày sinh, xem hợp đồng. API đã thử quyền bản thân / HCNS / quản lý và dọn dữ liệu thử. Task 7 commit `9c082e0`; mở form hồ sơ và chi tiết quyết định trên Safari, thử tạo → duyệt → áp dụng quyết định điều chuyển → đọc lịch sử qua API với hồ sơ thử riêng. Task 8 đã thử form HR, hai nguồn lập lịch, hoàn tác và khóa tài khoản qua API và worker.
- **Bản sửa UI theo 1Office:** commit `a5078a3` đã push lên nhánh riêng `fix/AP-17-request-ui`.
- **PY-03 / PY-06:** nhánh `feat/PY-06-payroll-formula` cho tạo kỳ nháp theo tháng tại `/apps/payroll/templates` và mở phiên bản đã gắn từ `/apps/payroll/cycles`. Migration `20261202100000_payroll_cycle_template_version` đã áp lên DB dev. Đã thử hai tháng với hai phiên bản của một mẫu và mở lại đúng công thức cũ trên Safari. PY-03 còn sửa thông tin kỳ.
- **PY-08:** API tính thử đã nối bảng công đã chốt vào mẫu gắn trên kỳ nháp. Đã thử local kỳ vắt qua hai tháng, mở chốt, thiếu ngày và tính lại trên bản mẫu cũ. Bước tiếp theo là nối hồ sơ lương theo ngày hiệu lực và tách giai đoạn đổi lương khi quy tắc đã được xác nhận.

## Nguồn sự thật

| Cần biết | Đọc |
|---|---|
| Phạm vi và trạng thái từng chức năng | `docs/backlog.yaml` (`npm run audit:features`, thêm `-- --phase 3`) |
| Thứ tự phase, điều kiện bắt đầu / đóng | `docs/roadmap.md` |
| Task chi tiết của phase đang làm | `docs/plans/phase-4.md` |
| Thiết kế hồ sơ / hợp đồng / mã hoá (Phase 4) | `docs/design/employee-profile-contract.md` |
| Thiết kế engine phê duyệt (đã duyệt cùng mục 13) | `docs/design/approval-engine.md` |
| Đã làm gì, theo ngày | `docs/progress-changelog.md` |
| Quy tắc làm việc trong repo | `CLAUDE.md` / `AGENTS.md` |

## Việc tiếp theo (theo thứ tự)

1. **Review PR Phase 4.** Đã nghiệm thu trên cùng hồ sơ thử (tạo hồ sơ → lập hợp đồng → điều chuyển → gia hạn → nghỉ việc). Kết quả và lỗi đã sửa nằm ở [báo cáo nghiệm thu](test-reports/phase-4-acceptance.md). Phụ lục hợp đồng hiện ghi điều khoản vào quá trình công tác. Áp điều khoản vào hồ sơ vẫn còn mở, riêng quyết định điều chuyển đã có.
   - HR-34 thêm tab **Lịch sử thay đổi** trên hồ sơ quản lý. API kiểm tra `employees.department.manage` trong phạm vi. Chỉ các giá trị công việc nằm trong danh sách cho phép được hiển thị trước và sau.
   - HR-33 đã chuyển phản hồi mặc định của `GET /employees` sang phân trang. Các màn cần mảng cũ dùng `?view=legacy`. Bộ lọc hồ sơ nằm trên URL và cũng được áp dụng khi export.
   - Để dùng đơn Task 9, quản trị mở Cài đặt quy trình duyệt, bật loại “Đề nghị cập nhật hồ sơ” và chỉ định HCNS có quyền trong phạm vi. Đơn giấy tờ, thuế, BHXH và tài khoản ngân hàng cần quyền quản lý dữ liệu nhạy cảm. Giao diện cấu hình loại mới còn cần kiểm tra trực tiếp trên Safari.
   - Điểm UX còn theo dõi từ task 7: khung "Chuyển tiếp duyệt" mở mặc định, ô chọn kiểu trình duyệt kéo hết chiều ngang và người lập quyết định có thể chọn chính mình.
   - Engine: bước duyệt có thể không có người nhận khi người lập không có quản lý và admin dự phòng không gắn hồ sơ (gặp khi thử quyết định do Hải Anh lập) — cần cấu hình quy trình cho loại "Quyết định nhân sự" hoặc gắn admin với một hồ sơ. Trước khi làm UI: xem chức năng tương ứng trên https://trial.1office.vn/ (Claude in Chrome, trình duyệt "Browser 2" — máy khác, đã đăng nhập 1Office). Thử giao diện local trên "Browser 1" (máy này, http://localhost:3000, tài khoản thử trong .env).
   - Môi trường thật: chạy `npm run migrate:profile-data -w @helios/api -- --dry-run` trên bản sao DB trước, rồi chạy thật. Thoát mã 1 nếu còn hồ sơ trùng số (HR xử lý rồi chạy lại).
2. Chủ dự án xác nhận OT tính theo giờ duyệt. Đối chiếu giờ chấm và đổi ca với đồng nghiệp vẫn còn mở. HR-32 đã chuyển các bộ chọn người sang `GET /directory`. Hai route cũ dùng chung truy vấn tới khi dọn ở Phase 9.
3. Chưa gửi thử email quy trình qua SMTP thật (AP-26).
4. **Đóng Phase 2** khi có dữ liệu thật cho task 24. Ngày 02/12/2026 chưa có máy chấm công và bảng tính tay của HR. Trong lúc chờ, rà soát [bản nháp thiết kế Phase 5](design/payroll.md) trên nhánh `docs/phase-5-payroll-design`.

## Dựng môi trường trên máy mới

```bash
git clone https://github.com/dinhdungweb/helios-office.git
cd helios-office
# .env KHÔNG có trong git (chứa secret): chép tay từ máy cũ vào thư mục gốc repo.
npm install
docker compose up -d postgres redis keycloak minio
npm run prisma:generate
cd apps/api && npx prisma migrate deploy && cd ../..
npm run db:seed
npm run keycloak:bootstrap
npm run dev            # web :3000, API :4000, worker
```

- Tài khoản thử (mật khẩu `KEYCLOAK_SEED_PASSWORD` trong `.env`, mặc định `Welcome@123`): `admin` (system admin, không gắn hồ sơ nhân sự), `khanglm` (trưởng phòng Bán hàng online), `haianh` (trưởng phòng HCNS).
- **DB trên máy mới là DB mới**: dữ liệu thử trên máy Windows không đi theo (quy trình NP-HCNS / NP-NAM, các đơn NP-2026-000003 → 000005, quản lý trực tiếp của Khang = Hải Anh). Muốn thử luồng duyệt thì đặt quản lý trực tiếp cho `khanglm` hoặc tạo quy trình duyệt cho Đơn xin nghỉ (Nhân sự → Cài đặt → Quy trình duyệt). Trong seed không ai vừa có quyền quản trị quy trình vừa gắn hồ sơ nhân sự, nên đơn không có người duyệt sẽ bị đánh dấu "cần kiểm tra".
- Worker cộng phép năm mỗi giờ: muốn có số dư thì để `npm run dev` chạy worker ít nhất 1 phút.

## Quy ước đã thống nhất với chủ dự án

- **Kiểm tra UI trước khi báo xong.** Với mỗi thay đổi ảnh hưởng đến giao diện, mở bản chạy trên Safari, xem lại bố cục và thao tác trực tiếp qua luồng vừa sửa. Báo rõ những gì đã kiểm tra và phần nào chưa kiểm tra được.
- **Trả lời bằng tiếng Việt** (tên kỹ thuật giữ nguyên).
- **HCNS là nhóm quyền, không phải khu riêng**: màn hình HR đặt trong phân hệ, ẩn hiện theo quyền như 1Office; `/hcns` không dùng nữa.
- **UI và chức năng theo 1Office Trial.** Trước mỗi thay đổi, mở chức năng tương ứng trên https://trial.1office.vn/ với vai trò phù hợp. Đối chiếu vị trí menu, bố cục, thứ tự thao tác, trạng thái và quyền. Dùng các component sẵn có của Helios, rồi thử lại luồng trên trình duyệt. Ghi rõ phần chưa đối chiếu được trước khi báo xong.
- **Cài đặt nằm trong phân hệ của nó** (như 1Office): ví dụ Đơn từ → Cài đặt → Loại nghỉ, Công → Cài đặt. Không đưa vào Cài đặt Nhân sự.
- Thiết kế Phase 3: đã đồng ý toàn bộ đề xuất ở mục 13 của `docs/design/approval-engine.md` (VÀ trong nhóm / HOẶC giữa nhóm; không có quy trình thì quản lý trực tiếp duyệt; người duyệt trùng người tạo thì bỏ qua, bước cuối thì lên cấp trên; gửi lại thì chạy từ đầu; thời hạn theo giờ đồng hồ; 12 ngày phép + thâm niên, tồn hết hạn 31/03, thử việc chưa dùng được, cấm vượt quỹ; nhân viên không tự huỷ đơn đã duyệt).

## Mẹo đã rút ra

- `nest start --watch` (trong `npm run dev`) có lúc không nạp lại sau khi đổi nhánh: route mới trả 404 dù `dist` đã build. Chạy thử bằng một bản API tạm: `cd apps/api && API_PORT=4050 node dist/main`.

- `note` trong `docs/backlog.yaml` luôn đặt trong ngoặc kép (dấu `: ` làm hỏng YAML). Chạy `npm run audit:features -- --strict` sau mỗi lần sửa backlog.
- Lọc kết quả Jest bằng `grep -E "Tests:|Suites:|failed to run"`; Jest báo "worker ran out of memory" là do máy thiếu RAM, chạy lại với `--runInBand`.
- Không xoá `.next` / `dist` và không chạy `npm run build` khi `npm run dev` đang chạy. Nếu Next báo lỗi lạ (Module not found với package đã cài, "Manifest file is empty", "adapterFn is not a function") thì cache dev hỏng: dừng dev rồi xoá `apps/web/.next/dev`.
- Trang thiết kế quy trình (`approval-workflow-create-board.tsx`, ~2.800 dòng) biên dịch lần đầu rất lâu; máy ít RAM có thể làm treo trình duyệt / dev server.
- Script sửa file có ký tự `\` hoặc regex: viết ra file `.cjs` rồi chạy bằng `node`, không dùng heredoc / `node -e` (Git Bash nuốt dấu `\`).
- Cấu hình node trong sơ đồ quy trình: màn thiết kế gửi `config` / `conditions`; server chuẩn hoá về `approvalConfig` / `notificationConfig` / `emailConfig` / `conditionSlots` (`apps/api/src/modules/approvals/engine/flow.ts`).

## PR

- Tiêu đề: `Phase 2 (chấm công) + Phase 3a (engine phê duyệt, nghỉ phép)`.
- Nội dung chính:
  - Phase 2: các phần đã làm, chưa đóng vì còn task 24.
  - Phase 3a: engine phê duyệt, quy trình, nghỉ phép, bảng công, giao diện Đơn từ.
  - Cần chú ý khi review:
    - Migration `20261126010000_approval_engine` chép `LeaveRequest` sang `Request` rồi xoá bảng cũ, xoá `ApprovalRequest`; nên sao lưu DB trước khi áp.
    - `GET /approvals` giờ chỉ cần đăng nhập; quyền duyệt là "được giao ở bước".
    - Đã sửa lỗi định dạng `config` của màn thiết kế.
    - Sửa tay của HR không còn đụng tới ngày nghỉ theo đơn.
  - Kiểm tra: số liệu ở mục "Đang ở đâu". CI GitHub chưa chạy được vì tài khoản bị khoá billing.
  - Chưa làm: Phase 3b.
