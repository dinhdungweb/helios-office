# Thiết kế: Hồ sơ mở rộng, hợp đồng, hồ sơ lương và mã hoá dữ liệu nhạy cảm (Phase 4)

Trạng thái: **đã duyệt** 2026-11-30 (chủ dự án đồng ý toàn bộ đề xuất ở mục 12). Phạm vi: module `HR`, `CT`, `CORE-21`, `AU-22` theo [roadmap](../roadmap.md) Phase 4, cộng `PY-07` (hồ sơ lương) vì roadmap yêu cầu chốt cùng `CT-09`.

## 1. Vấn đề

- **Dữ liệu nhạy cảm đang lưu dạng chữ thường.** Form tạo hồ sơ (`personnel-profile-create-board.tsx` → `employee-profile-actions.ts`) dồn mọi trường không phải cột lõi vào cột JSON `Employee.profileData`: số CCCD, hộ chiếu, visa, giấy phép lao động, mã số thuế, số tài khoản ngân hàng, CCCD và MST người thân, số tiền lương / phụ cấp (`compensationAmount`). Ai đọc được bảng `Employee` (backup, log SQL, quyền xem hồ sơ) là đọc được hết.
- **Nhóm lặp bị dồn vào JSON.** Người thân, bằng cấp, quá trình học, kinh nghiệm, lương và phụ cấp được lưu thành mảng song song (`familyName: [...]`, `familyRelation: [...]`). Không lọc, không kiểm tra, không dùng được cho tính lương (giảm trừ gia cảnh cần biết ai là người phụ thuộc, từ ngày nào).
- **Hợp đồng quá mỏng.** `Contract` chỉ có `type` (chuỗi tự do), ngày bắt đầu / kết thúc, `status`, `fileUrl`. Không có số hợp đồng, người ký, mức lương, phụ lục, gia hạn, chấm dứt.
- **Chưa có hồ sơ lương.** Phase 5 cần biết lương cơ bản, lương đóng bảo hiểm và phụ cấp của mỗi người **tại một ngày bất kỳ** trong kỳ lương; hiện không có chỗ nào lưu.

Dữ liệu hiện có: DB local có 3 hồ sơ (chưa hồ sơ nào có `profileData`) và 2 hợp đồng (`fixed_term`, `indefinite`). Chưa biết dữ liệu ở môi trường thật: bước chuyển dữ liệu (mục 9) phải chạy được nhiều lần và không mất gì.

## 2. Mục tiêu và ngoài phạm vi

Mục tiêu (tiêu chí hoàn thành của roadmap): HR quản lý trọn vòng đời một nhân sự — tạo hồ sơ → ký hợp đồng → điều chuyển → gia hạn → nghỉ việc; nhân viên tự xem và đề nghị cập nhật hồ sơ của mình.

Ngoài phạm vi Phase 4:
- Công thức lương, thành phần khấu trừ, thuế, bảo hiểm (Phase 5). Phase 4 chỉ tạo **danh mục thành phần lương tối thiểu** để phụ cấp có mã (mục 5.3).
- Ký số hợp đồng điện tử. Phase 4 chỉ upload bản scan đã ký (CT-12).
- Sinh PDF từ mẫu (cần LibreOffice trên máy chủ) — Phase 4 sinh `.docx` (câu hỏi 7).

## 3. Quyết định chính

| # | Quyết định | Lý do |
|---|---|---|
| D1 | **Hồ sơ lương (`SalaryProfile`) là nguồn sự thật về lương.** Hợp đồng và phụ lục chỉ *chụp lại* mức lương khi ký, và khi có hiệu lực thì tạo một dòng hồ sơ lương mới. | Lương thay đổi giữa hai lần ký hợp đồng (tăng lương, đổi phụ cấp, quyết định). Phase 5 chỉ cần một câu hỏi: "lương của X ngày D là gì" → một bảng có `effectiveFrom`. |
| D2 | **Tách dữ liệu nhạy cảm và nhóm lặp ra bảng riêng**, mã hoá theo trường; `profileData` chỉ còn các trường phụ không nhạy cảm (sức khoẻ, Đảng, sở thích…). | Có kiểu, kiểm tra được, phân quyền theo bảng, mã hoá đúng chỗ. |
| D3 | **Mã hoá ở tầng ứng dụng** (AES-256-GCM, khoá riêng `PII_ENCRYPTION_KEY`), **không** dùng tính năng mã hoá của Postgres hay Prisma extension tự động. | Rõ ràng, test được, khoá không nằm trong DB; một service duy nhất mã hoá / giải mã. |
| D4 | **Yêu cầu cập nhật hồ sơ (HR-28) và quyết định điều chuyển / bổ nhiệm (HR-19) là loại đơn mới của engine phê duyệt** (`profile_change`, `personnel_decision`). | Dùng lại quy trình, người duyệt, uỷ quyền, quá hạn, timeline đã có ở Phase 3; không viết luồng duyệt thứ hai. |
| D5 | **Nghỉ việc là một luồng chung** cho cả đơn thôi việc (LV-21) và HR cho nghỉ (HR-17): ghi ngày nghỉ, chấm dứt hợp đồng đang hiệu lực, khoá tài khoản tự động sau ngày làm việc cuối (AU-22). | Hiện LV-21 chỉ ghi `endDate`; cần một chỗ duy nhất làm phần còn lại. |

## 4. Mô hình dữ liệu (tóm tắt)

Kiểu `Encrypted` dưới đây là cột `String` chứa chuỗi đã mã hoá (mục 6.2). Tên bảng / cột tiếng Anh như phần còn lại của schema.

### 4.1 Giấy tờ tuỳ thân và mã số (CORE-21)

```prisma
// Một dòng mỗi loại giấy tờ của một người (CCCD, hộ chiếu, visa, giấy phép lao động).
model EmployeeIdentityDocument {
  id           String    @id @default(uuid())
  employeeId   String
  kind         String    // national_id | passport | visa | work_permit
  number       String    // Encrypted
  numberLast4  String    // để hiện "•••• 1234"
  numberIndex  String    // HMAC để tìm đúng số và chặn trùng (mục 6.3)
  issuedDate   DateTime? @db.Date
  issuedPlace  String?
  expiryDate   DateTime? @db.Date
  frontFileId  String?   // ảnh mặt trước / trang hộ chiếu (file service)
  backFileId   String?
  @@unique([kind, numberIndex])
  @@index([employeeId])
}
```

Mã số thuế cá nhân và số sổ BHXH thêm thẳng vào `Employee`: `taxCode` (Encrypted), `taxCodeIndex`, `socialInsuranceNumber` (Encrypted), `socialInsuranceIndex`.

### 4.2 Ngân hàng (HR-26)

```prisma
model EmployeeBankAccount {
  id                String  @id @default(uuid())
  employeeId        String
  bankName          String
  bankBranch        String?
  accountName       String
  accountNumber     String  // Encrypted
  accountNumberLast4 String
  isPrimary         Boolean @default(false)   // tài khoản nhận lương
}
```

### 4.3 Người thân / người phụ thuộc (HR-23)

```prisma
model EmployeeRelative {
  id             String    @id @default(uuid())
  employeeId     String
  fullName       String
  relation       String    // father | mother | spouse | child | sibling | other
  birthDate      DateTime? @db.Date
  phone          String?
  identityNumber String?   // Encrypted
  taxCode        String?   // Encrypted
  // Người phụ thuộc giảm trừ gia cảnh (PY-12) trong khoảng ngày này.
  isDependent    Boolean   @default(false)
  dependentFrom  DateTime? @db.Date
  dependentTo    DateTime? @db.Date
}
```

### 4.4 Bằng cấp, kinh nghiệm (HR-24, HR-25)

`EmployeeQualification` (loại: học vấn / chứng chỉ, tên, nơi cấp, chuyên ngành, xếp loại, từ / đến, số hiệu, ngày hết hạn, file đính kèm) và `EmployeeExperience` (công ty, vị trí, từ / đến, mô tả, người tham chiếu). Không mã hoá.

### 4.5 Hợp đồng (CT-01 → CT-15)

```prisma
model ContractType {
  id             String  @id @default(uuid())
  code           String  @unique      // probation | fixed_term | indefinite | seasonal | service ...
  name           String
  durationMonths Int?                 // gợi ý ngày kết thúc; null = không thời hạn
  isProbation    Boolean @default(false)
  status         String  @default("active")
}

model Contract {                       // mở rộng bảng hiện có
  id               String    @id
  code             String    @unique  // HĐ-2026-0001, tự sinh, sửa được (câu hỏi 10)
  employeeId       String
  contractTypeId   String
  status           ContractStatus  // draft | active | expired | terminated | superseded
  signedDate       DateTime? @db.Date
  startDate        DateTime  @db.Date
  endDate          DateTime? @db.Date
  signerId         String?   // người ký phía công ty
  jobTitleId / positionId / departmentId / workplaceId   // chụp lại khi ký
  // Chụp lại lương khi ký (D1). Encrypted, chuỗi số VND.
  basicSalary      String?
  insuranceSalary  String?
  allowances       Json?     // [{ componentCode, amount: Encrypted }]
  renewedFromId    String?   // gia hạn: hợp đồng mới trỏ về hợp đồng cũ (cũ → superseded)
  terminatedAt     DateTime? @db.Date
  terminationReason String?
  templateId       String?
  scanFileIds      String[]  // bản scan đã ký (CT-12)
  note             String?
}

model ContractAppendix { id, contractId, code, signedDate, effectiveDate, content, changes Json /* lương mới… */, scanFileIds }
model ContractTemplate { id, name, contractTypeId?, fileId /* .docx có {{truong}} */, status }
```

> **Sửa khi làm task 5 (2026-11-30), để giống 1Office:** không có bản nháp — hợp đồng tạo ra là có hiệu lực từ ngày bắt đầu. Trong DB chỉ lưu `active | superseded | terminated`; "Chưa hiệu lực" (chưa tới ngày bắt đầu) và "Hết hiệu lực" (qua ngày kết thúc) được đọc từ ngày khi trả về, nên không cần job hằng ngày đổi trạng thái. Mã nguồn: `apps/api/src/modules/contracts`, quy tắc ngày ở `contract-rules.ts`.

Trạng thái hợp đồng (bản đầu, trước khi sửa):

```mermaid
stateDiagram-v2
  [*] --> draft: tạo
  draft --> active: ký (ngày bắt đầu tới)
  active --> superseded: gia hạn (hợp đồng mới thay)
  active --> expired: qua ngày kết thúc (job hằng ngày)
  active --> terminated: chấm dứt / nghỉ việc
  draft --> [*]: xoá nháp
```

Một người chỉ có **một hợp đồng `active`** tại một ngày; tạo hợp đồng chồng ngày với hợp đồng đang hiệu lực thì bị chặn (trừ gia hạn, vốn đóng hợp đồng cũ).

### 4.6 Hồ sơ lương (PY-07, CT-09)

> **Sửa khi làm task 4 (2026-11-30), để giống 1Office:** hồ sơ lương lưu **theo dòng** — mỗi dòng là một khoản trong danh mục (loại `salary` hoặc `allowance`) với số tiền mã hoá, thay cho cột cố định `basicSalary` + danh sách phụ cấp; `payType` bỏ (khoản "Lương theo giờ", "Lương ngày công"… nói lên cách trả). `salaryAt` vẫn trả `basicSalary` = tổng các dòng loại `salary`, `allowances` = các dòng loại `allowance`, cùng `insuranceSalary` (cột riêng, mã hoá). Nhập lại **cùng ngày** thì dòng mới thay dòng cũ (dòng cũ có `effectiveTo` = ngày trước `effectiveFrom`, không bao giờ áp dụng, vẫn hiện trong lịch sử). Mã nguồn: `apps/api/src/modules/salary-profiles`, quy tắc ngày ở `salary-timeline.ts`.

```prisma
// Danh mục tối thiểu ở Phase 4; Phase 5 (PY-05) thêm công thức, khấu trừ.
model SalaryComponent {
  id        String  @id @default(uuid())
  code      String  @unique   // lunch | phone | fuel | position | seniority ...
  name      String
  kind      String            // allowance | bonus
  taxable   Boolean @default(true)    // tính thuế TNCN
  insurable Boolean @default(false)   // tính vào lương đóng BH
  status    String  @default("active")
}

model SalaryProfile {
  id              String    @id @default(uuid())
  employeeId      String
  effectiveFrom   DateTime  @db.Date
  effectiveTo     DateTime? @db.Date    // null = đến khi có dòng sau
  payType         String                // monthly | hourly | commission
  basicSalary     String                // Encrypted
  insuranceSalary String                // Encrypted
  components      SalaryProfileComponent[]
  sourceType      String                // contract | appendix | decision | manual
  sourceId        String?
  reason          String?
  createdById     String?
  createdAt       DateTime  @default(now())
  @@index([employeeId, effectiveFrom])
}

model SalaryProfileComponent { id, salaryProfileId, componentCode, amount /* Encrypted */ }
```

- Thêm một dòng có `effectiveFrom` = D thì dòng đang hiệu lực được đóng `effectiveTo = D − 1`. Không sửa dòng cũ; sửa sai thì thêm dòng `manual` có lý do (giữ lịch sử, PY-07 "lịch sử thay đổi").
- Hợp đồng `active` (ký mới / gia hạn) và phụ lục có `changes.salary` tạo dòng hồ sơ lương với `sourceType` tương ứng.
- Phase 5 đọc: `salaryAt(employeeId, date)`.

### 4.7 Quá trình công tác (HR-18)

`EmployeeWorkHistory`: `employeeId`, `kind` (`hire | transfer | promotion | title_change | salary_change | contract | termination`), `effectiveDate`, `before` / `after` (JSON: phòng ban, vị trí, chức danh, quản lý — **không** chứa số tiền; thay đổi lương trỏ tới `SalaryProfile`), `sourceType` / `sourceId` (đơn, hợp đồng, sửa tay), `note`. Ghi tự động khi: tạo hồ sơ, sửa phòng ban / vị trí / chức danh / quản lý, hợp đồng có hiệu lực, quyết định được duyệt, nghỉ việc.

## 5. Luồng

### 5.1 Nghỉ việc (HR-17, AU-22, nối LV-21) — quyết định D5

`EmployeeLifecycleService.scheduleTermination(employeeId, lastWorkingDate, reason, source)`:
1. Ghi `Employee.endDate`, trạng thái `offboarding` (đang chờ nghỉ).
2. Hợp đồng `active` → `terminated` với `terminatedAt = lastWorkingDate`, lý do.
3. Đóng dòng hồ sơ lương đang hiệu lực tại `lastWorkingDate`.
4. Ghi `EmployeeWorkHistory` kind `termination`.

Gọi từ: đơn thôi việc được duyệt (`ResignationRequestHandler.onApproved`, thay phần đang ghi `endDate`) và nút "Cho nghỉ việc" của HR (`POST /employees/:id/terminate`). Huỷ trước khi lịch có hiệu lực hoặc tài khoản bị khoá sẽ hoàn tác 1–4. Lịch do HR lập hủy trong hồ sơ. Lịch do đơn thôi việc sinh ra hủy từ đơn đã duyệt. Hệ thống chỉ hoàn tác các giá trị còn khớp lịch đã áp dụng. Đơn đã duyệt trước HR-17 giữ logic cũ và không được lên lịch khóa hồi tố.

Worker chạy lúc khởi động và mỗi đầu phút: khi đã qua ngày làm việc cuối theo giờ Việt Nam, chuyển lịch chưa hoàn thành sang `resigned`, khoá tài khoản và thu hồi phiên đăng nhập (qua `UserAccount.sessionsRevokedAt` và Keycloak), gỡ người nghỉ khỏi các bước duyệt mở và đánh dấu đơn cần kiểm tra. HR có quyền quản lý tài khoản có thể chọn "Khoá ngay" để thực hiện phần quyền truy cập trước ngày nghỉ.

### 5.2 Hợp đồng

- Tạo (CT-03): chọn loại → gợi ý ngày kết thúc theo `durationMonths`; mức lương điền sẵn từ hồ sơ lương hiện tại. Lưu `draft`; "Ký / kích hoạt" chuyển `active` (hoặc tự kích hoạt khi tới `startDate`).
- Gia hạn (CT-05): tạo hợp đồng mới `renewedFromId`, hợp đồng cũ `superseded` từ ngày trước ngày bắt đầu mới.
- Cảnh báo hết hạn (CT-13): job hằng ngày gửi `contract.expiring` (đã có trong danh mục thông báo) trước **30, 15 và 7 ngày** (câu hỏi 6); trang cảnh báo admin (AP-24) thay phần "hợp đồng sắp hết hạn" đang đọc `/employees`.
- Sinh file (CT-11): mẫu `.docx` có trường `{{employee.fullName}}`, `{{contract.basicSalary}}`…; render bằng Docxtemplater phía API, lưu kết quả qua file service. Tệp sinh từ mẫu có trường lương kiểm tra thêm quyền xem lương khi liệt kê và tải xuống.
- Nhập và xuất Excel (CT-15). Dùng job CORE-18/19 với loại `contracts`. Import tra mã nhân sự và loại hợp đồng trong phạm vi quyền, cho xem lỗi từng dòng rồi kiểm tra lại quyền và dữ liệu trong giao dịch trước khi ghi hợp đồng, audit và quá trình công tác. Export dùng bộ lọc hoặc ID đã chọn và chỉ lấy cột thông tin hợp đồng, không đưa lương vào file.

### 5.3 Hồ sơ của tôi và yêu cầu cập nhật (HR-27, HR-28)

- `GET /employees/me`: toàn bộ hồ sơ của chính mình, **giải mã** số giấy tờ / tài khoản / lương của mình (câu hỏi 3).
- Trường liên hệ (SĐT, email cá nhân, địa chỉ hiện tại) sửa ngay, có audit log (câu hỏi 4). Các trường còn lại: tạo đơn `profile_change` (D4) với bản đề nghị thay đổi; payload chứa trường nhạy cảm thì **mã hoá trong payload**; duyệt xong thì áp vào hồ sơ và ghi quá trình công tác nếu đổi phòng ban / chức danh.

### 5.4 Danh bạ (HR-32) và sinh nhật (HR-31)

`GET /directory`: mọi người đăng nhập, chỉ trường công khai (tên, mã, chức danh, phòng ban, email công việc, SĐT nội bộ, ảnh). **Thay** cho `GET /requests/participants` (Task 10) và `GET /delegations/candidates` (Task 11) — hai route này gọi chung service rồi đánh dấu bỏ ở Phase 9.

### 5.5 Danh sách quản lý hồ sơ (HR-33)

- `GET /employees` trả `items`, `total`, `page`, `limit`, `pageCount` và `counts` theo chuẩn CORE-10. Mỗi trang mặc định 50 bản ghi, sắp theo ngày tạo giảm dần và dùng ID để ổn định thứ tự khi trùng ngày. Có thể chọn `sort=createdAt|code|fullName|startDate` và `order=asc|desc`.
- Kết hợp `q`, `departmentId`, `positionId`, `jobTitleId` và `filter=all|active|new|resigned`. Các giá trị trong `counts` phản ánh từ khóa và bộ lọc tổ chức ở từng tab. Tab `new` tính theo tháng vào làm tại Việt Nam. API và export đều kiểm tra phạm vi quyền.
- `view=legacy` giữ phản hồi mảng cho các màn đang cần toàn bộ tập dữ liệu. `view=managers` trả mã, tên và chức danh của nhân sự đang làm việc trong phạm vi để chọn quản lý khi mở form sửa.

### 5.6 Lịch sử thay đổi hồ sơ (HR-34)

- `GET /employees/:id/audit` dùng phân trang của CORE-10, sắp mới nhất trước. Yêu cầu quyền `employees.department.manage` trong phạm vi hoặc quản trị hệ thống. Hồ sơ không tồn tại hoặc ngoài phạm vi trả 404.
- Tab đọc audit đã ghi cho hồ sơ, gồm các thao tác với giấy tờ, người thân, bằng cấp và kinh nghiệm khi audit có ID nhân sự. Mỗi dòng có thời điểm, người thực hiện và tên thao tác. Giá trị trước/sau giới hạn ở các trường công việc đã liệt kê. Dữ liệu cá nhân chỉ hiện tên mục thay đổi. Nhật ký truy cập dữ liệu nhạy cảm vẫn thuộc nhật ký hệ thống.

## 6. Mã hoá dữ liệu nhạy cảm (CORE-21)

### 6.1 Trường mã hoá

| Nhóm | Trường |
|---|---|
| Giấy tờ | số CCCD / CMND, hộ chiếu, visa, giấy phép lao động (`EmployeeIdentityDocument.number`) |
| Mã số | MST cá nhân, số sổ BHXH (`Employee`) |
| Ngân hàng | số tài khoản (`EmployeeBankAccount.accountNumber`) |
| Người thân | số CCCD, MST (`EmployeeRelative`) |
| Lương | mọi số tiền trong `SalaryProfile`, `SalaryProfileComponent`, phần lương chụp lại trong `Contract` / `ContractAppendix.changes` |

**Không mã hoá** (cần tìm kiếm, hiển thị thường xuyên, đã có phân quyền): họ tên, ngày sinh, SĐT, email, địa chỉ, quê quán. Ảnh giấy tờ nằm trong MinIO, quyền tải theo policy (đã có cơ chế file policy), không mã hoá thêm.

### 6.2 Cách mã hoá

- `PiiCipherService` (common): `encrypt(text) → "pii:v1:<keyId>:<iv>:<tag>:<ciphertext>"` (AES-256-GCM, IV ngẫu nhiên 12 byte, AAD = tên bảng + tên cột để không chép chuỗi mã hoá từ cột này sang cột khác được), `decrypt(value)`, `isEncrypted(value)`.
- Khoá `PII_ENCRYPTION_KEY` (32 byte, base64) bắt buộc ở production và tách khỏi `SETTINGS_SECRET_KEY`. `keyId` là 8 ký tự đầu SHA-256 của khoá. Cách mã hoá lại dữ liệu đã lưu được ghi ở [quy trình xoay khóa](#65-xoay-khóa).
- Sao lưu khóa tách khỏi bản sao lưu DB. Giữ khóa giải mã tương ứng với từng bản sao lưu còn trong thời hạn lưu trữ.
- Số tiền lưu dạng chuỗi số nguyên VND trước khi mã hoá. Hệ quả: không cộng / lọc lương bằng SQL; Phase 5 tính trong ứng dụng (≈200 người, không đáng kể).
- Ghi audit log: **không** bao giờ ghi giá trị giải mã; `beforeValue` / `afterValue` của các bảng trên chỉ ghi "đã đổi" + 4 số cuối.

### 6.3 Tìm kiếm và chặn trùng

`numberIndex` = HMAC-SHA256(`PII_INDEX_KEY`, số đã chuẩn hoá) — tìm đúng một số CCCD / MST và chặn hai hồ sơ trùng CCCD mà không lưu số gốc. Không hỗ trợ tìm theo một phần số.

### 6.4 Ai thấy số gốc

| Dữ liệu | Thấy đầy đủ | Người khác thấy |
|---|---|---|
| Giấy tờ, MST, BHXH, ngân hàng, người thân | chính mình; khoá mới `permission.employees-sensitive.view` trong phạm vi dữ liệu | `•••• 1234` |
| Lương (hồ sơ lương, lương trong hợp đồng) | chính mình; khoá mới `permission.salary.view` trong phạm vi | không thấy (ẩn cả cột) |
| Sửa | `permission.employees-sensitive.manage`, `permission.salary.manage`, `permission.hrm-contracts.manage` | — |

Quản lý trực tiếp **không** thấy lương (câu hỏi 3). Mỗi lần xem đầy đủ lương / giấy tờ của **người khác** ghi audit log `view` (để trả lời "ai đã xem lương của tôi").

### 6.5 Xoay khóa

1. Sao lưu DB và khóa hiện tại. Chạy thử việc chuyển `profileData` cũ trên bản sao DB rồi xử lý các dòng báo lỗi trước khi chuyển trên môi trường đích.
2. Chuẩn bị cấu hình với khóa mới trong `PII_ENCRYPTION_KEY` và khóa hiện tại trong `PII_ENCRYPTION_KEYS_OLD`. Giữ nguyên `PII_INDEX_KEY` để giữ khả năng tra cứu và chặn trùng. Trước khi áp dụng trên môi trường đích, dừng API, worker và các tiến trình ghi dữ liệu.
3. Chạy `npm run pii:rotate -w @helios/api -- --dry-run`, rồi dùng `--apply` để mã hoá lại. Lệnh kiểm tra giá trị hiện có bằng xác thực AES-GCM, ghi các ô dùng khóa cũ và giữ nguyên dữ liệu nghiệp vụ. Nếu có lỗi hoặc xung đột, giữ các khóa cũ và chạy lại sau khi xử lý.
4. Chạy lại `--dry-run` để xác nhận còn 0 ô cần cập nhật. Sau đó chạy thử với cấu hình chỉ có khóa mới. Khi kiểm tra qua, bỏ khóa cũ khỏi môi trường chạy và khởi động API cùng worker.

## 7. API (tóm tắt)

Theo các item backlog: `GET/POST/PATCH /contracts…`, `/contract-types`, `/contract-templates`, `POST /contracts/:id/renew|terminate|render|files`, `GET /contracts/expiring`, `GET /contracts/me`; `GET/POST /employees/:id/salary-profiles`; `/employees/:id/{dependents,qualifications,experiences,bank-accounts,work-history,rewards,disciplines,welfare}`; `GET /employees/me`; `POST /employees/:id/terminate`, `POST /employees/:id/lock-account`; `GET /directory`, `GET /employees/upcoming-events`, `GET /employees/:id/audit`. Route nào chưa có trong backlog được thêm vào item trước khi code.

## 8. Quyền

| Việc | Khoá |
|---|---|
| Xem / sửa hồ sơ (phần thường) | `employees.department.manage`, `system.accounts.manage` (đã có, `EMPLOYEE_DIRECTORY_KEYS` / `EMPLOYEE_MANAGE_KEYS`), theo phạm vi |
| Xem / sửa phần nhạy cảm | mới, theo phạm vi: `permission.employees-sensitive.view`, `permission.employees-sensitive.manage` |
| Hợp đồng | đã có, theo phạm vi: `permission.hrm-contracts.view`, `permission.hrm-contracts.manage` |
| Lương | mới, theo phạm vi: `permission.salary.view`, `permission.salary.manage` (PY-19 dùng lại) |
| Cho nghỉ việc, khoá tài khoản | `employees.department.manage`; khoá ngay cần thêm `system.accounts.manage` |
| Hồ sơ của tôi, hợp đồng của tôi, yêu cầu cập nhật | chỉ cần đăng nhập |

## 9. Chuyển dữ liệu cũ

1. Migration SQL tạo bảng / cột mới (chưa đụng dữ liệu).
2. Script `npm run migrate:profile-data` (TypeScript, cần khoá nên không viết bằng SQL): với mỗi hồ sơ, đọc `profileData` → tạo giấy tờ, ngân hàng, người thân, bằng cấp, kinh nghiệm, hồ sơ lương (dòng `manual`, lý do "chuyển từ hồ sơ cũ") → mã hoá → **xoá các khoá đã chuyển khỏi `profileData`**. Chạy lại không tạo trùng (đánh dấu `profileData._migratedAt`). In báo cáo số dòng chuyển / số giá trị không đọc được.
3. Hợp đồng: `type` chuỗi → `ContractType` theo `code` (tạo loại thiếu), sinh `code`, `status` cũ → enum.
4. Form tạo hồ sơ web chuyển sang gửi các nhóm có cấu trúc thay vì để `readProfileData` gom hết.
5. Sau khi chuyển: kiểm tra không còn khoá nhạy cảm nào trong `profileData` (test + câu truy vấn trong script).

Sao lưu DB trước bước 2 như các migration chuyển dữ liệu trước.

## 10. Thứ tự triển khai

| # | Item | Việc |
|---|---|---|
| 1 | CORE-21 | `PiiCipherService`, khoá, HMAC index, test; khoá quyền mới |
| 2 | HR-12 → HR-16 | Sửa các danh mục còn thiếu (việc nhỏ, độc lập) |
| 3 | HR-23 → HR-26 | Bảng người thân, bằng cấp, kinh nghiệm, ngân hàng, giấy tờ + API + UI trong trang hồ sơ |
| 4 | PY-07, CT-09 | Danh mục thành phần lương tối thiểu, hồ sơ lương có hiệu lực theo ngày, `salaryAt` |
| 5 | CT-02 → CT-08, CT-12 | Loại hợp đồng, hợp đồng đầy đủ, gia hạn, chấm dứt, phụ lục, scan |
| 6 | — | Script chuyển `profileData` + form tạo hồ sơ mới |
| 7 | HR-18, HR-19 | Quá trình công tác tự ghi; đơn `personnel_decision` |
| 8 | HR-17, AU-22 | Luồng nghỉ việc chung, job khoá tài khoản, nối LV-21 |
| 9 | HR-27, HR-28, CT-14 | Hồ sơ của tôi, đơn `profile_change`, hợp đồng của tôi |
| 10 | CT-10, CT-11, CT-13 | Mẫu hợp đồng, sinh .docx, cảnh báo hết hạn |
| 11 | HR-29, HR-31 → HR-34, HR-36, CT-15, HR-07, HR-20 → HR-22 | Import, danh bạ (gộp hai route chọn người), sinh nhật, tìm kiếm server, lịch sử hồ sơ, khen thưởng / kỷ luật / phúc lợi, phần còn lại |

## 11. Test bắt buộc

- `PiiCipherService`: mã hoá → giải mã, IV khác nhau mỗi lần, sai AAD (đổi cột) thì không giải mã được, xoay khoá, thiếu khoá ở production thì không khởi động.
- Bảng trường hợp hồ sơ lương: thêm dòng đóng dòng trước, `salaryAt` đúng ở mọi ngày biên, hợp đồng / phụ lục sinh dòng đúng.
- Hợp đồng: chặn hai hợp đồng active chồng ngày, gia hạn, hết hạn tự động, chấm dứt khi nghỉ việc.
- Nghỉ việc: đơn thôi việc và HR cho nghỉ đi chung một đường; job khoá đúng ngày giờ VN; huỷ thì hoàn tác.
- E2E quyền (roadmap): hồ sơ của mình vs HR vs quản lý trực tiếp; người không có quyền nhận `•••• 1234` và không có trường lương; 401 / 403 cho mọi route mới.
- Script chuyển dữ liệu: chạy hai lần không trùng, không còn khoá nhạy cảm trong `profileData`.

## 12. Cần chốt trước khi code

Đã chốt 2026-11-30: theo đúng cột "Đề xuất".

| # | Câu hỏi | Đề xuất |
|---|---|---|
| 1 | Hồ sơ lương là nguồn sự thật, hợp đồng chỉ chụp lại mức lương khi ký (D1)? | Có |
| 2 | Danh sách trường mã hoá như mục 6.1 (không mã hoá SĐT, địa chỉ, ngày sinh)? | Có |
| 3 | Ai xem lương đầy đủ: chính mình + HR có `permission.salary.view` trong phạm vi; quản lý trực tiếp **không** xem? | Có |
| 4 | Nhân viên tự sửa ngay SĐT, email cá nhân, địa chỉ hiện tại; mọi trường khác qua đơn duyệt? | Có |
| 5 | Khoá tài khoản tự động lúc 00:00 (giờ VN) ngày sau ngày làm việc cuối; HR khoá ngay được? | Có |
| 6 | Cảnh báo hợp đồng hết hạn trước 30 / 15 / 7 ngày, gửi HR có `permission.hrm-contracts.manage` trong phạm vi và quản lý trực tiếp? | Có |
| 7 | Sinh hợp đồng từ mẫu ra `.docx`; PDF để sau (cần LibreOffice trên máy chủ)? | Có |
| 8 | Yêu cầu cập nhật hồ sơ và quyết định điều chuyển / bổ nhiệm là loại đơn mới của engine phê duyệt (D4)? | Có |
| 9 | Khoá mã hoá ở biến môi trường `PII_ENCRYPTION_KEY` / `PII_INDEX_KEY`, sao lưu tách khỏi DB; chưa dùng KMS? | Có, KMS khi có hạ tầng |
| 10 | Số hợp đồng tự sinh `HĐ-<năm>-<4 số>`, HR sửa được (phải duy nhất)? | Có |
| 11 | Gộp `GET /requests/participants` và `GET /delegations/candidates` vào `GET /directory` (HR-32)? | Có |

## 13. Rủi ro

- **Mất hoặc lộ khoá mã hoá**: mất = không đọc lại được giấy tờ và lương; lộ = mã hoá vô nghĩa. Cần quy trình cất khoá trước khi lên production.
- **Chuyển `profileData` ở môi trường thật**: dữ liệu nhập tay có thể lệch dạng (mảng không đều độ dài, ngày sai định dạng). Script phải báo cáo chứ không im lặng bỏ qua; chạy thử trên bản sao DB trước.
- **Phạm vi lớn** (40 item): ưu tiên phần Phase 5 phụ thuộc (hồ sơ lương, người phụ thuộc, hợp đồng) trước phần tiện ích (danh bạ, sinh nhật, import).
