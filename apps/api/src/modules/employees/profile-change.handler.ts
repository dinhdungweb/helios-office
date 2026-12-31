import { fillAutoDepartmentFields } from "../employee-fields/auto-department-fields";
import { applyRecord, checkEducationFile, currentRecord, describeRecord, isProfileRecord, validateProfileRecord } from "./profile-record-change";
import { BadRequestException, ConflictException, ForbiddenException, Injectable, OnModuleInit } from "@nestjs/common";
import { Prisma, type Employee, type Request } from "@prisma/client";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { normalizePiiNumber, PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { companyDay } from "../approvals/engine/company-day";
import { RequestTypeRegistry, type HandlerContext, type RequestTypeHandler } from "../approvals/engine/request-types";
import type { AuthenticatedUser } from "../auth/auth.types";
import { EmployeeRecordsService, RECORD_PII_FIELDS } from "../employee-records/employee-records.service";
import { recordTermsChange } from "../work-history/work-history";
import { EMPLOYEE_MANAGE_KEYS } from "./employee-permissions";
import { ProfileChangeDto, type ProfileChangeField } from "./my-profile.dto";
import { lockEmployee, profileObject } from "./my-profile.service";

const LABELS: Record<ProfileChangeField, string> = {
  fullName: "Họ và tên", birthDate: "Ngày sinh", gender: "Giới tính", maritalStatus: "Hôn nhân",
  birthPlace: "Nơi sinh", hometown: "Nguyên quán", permanentAddress: "Địa chỉ thường trú", nationality: "Quốc tịch",
  ethnicity: "Dân tộc", religion: "Tôn giáo", departmentId: "Phòng ban", positionId: "Vị trí",
  jobTitleId: "Chức danh", taxCode: "Mã số thuế", socialInsuranceNumber: "Số BHXH",
  documentNumber: "Số giấy tờ", bankAccountNumber: "Số tài khoản ngân hàng",
  bloodPressure: "Huyết áp", heartRate: "Nhịp tim", bloodType: "Nhóm máu", height: "Chiều cao", weight: "Cân nặng",
  relative: "Thông tin gia đình & người phụ thuộc", education: "Quá trình học tập", nationalId: "CMT/CC/CCCD"
};
const HEALTH = ["bloodPressure", "heartRate", "bloodType", "height", "weight"] as const;
const SENSITIVE = new Set<ProfileChangeField>(["taxCode", "socialInsuranceNumber", "documentNumber", "bankAccountNumber", ...HEALTH, "relative", "nationalId"]);
const JSON_FIELDS = new Set<ProfileChangeField>([...HEALTH, "birthDate", "gender", "maritalStatus", "birthPlace", "hometown", "permanentAddress", "nationality", "ethnicity", "religion"]);
const CIPHER = { table: "Request", column: "payload.profile_change" };
export { CIPHER as PROFILE_CHANGE_CIPHER };

type Stored = { field: ProfileChangeField; sealed: string };
type Change = { before: string | null; value: string | null; reason: string; recordId?: string };

@Injectable()
export class ProfileChangeHandler implements RequestTypeHandler<Stored>, OnModuleInit {
  readonly type = "profile_change";
  readonly internalOnly = true;

  constructor(
    private readonly registry: RequestTypeRegistry,
    private readonly pii: PiiCipherService,
    private readonly audit: AuditService,
    private readonly prisma: PrismaService,
    private readonly records: EmployeeRecordsService,
    private readonly scopes: DataScopeService
  ) {}

  onModuleInit() {
    this.registry.register(this);
  }

  conditionFields() { return []; }
  conditionRecord() { return {}; }

  async prepare(payload: unknown, { tx, requesterId }: HandlerContext) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new BadRequestException("Nội dung cập nhật không hợp lệ.");
    const dto = plainToInstance(ProfileChangeDto, payload);
    if ((await validate(dto, { whitelist: true, forbidNonWhitelisted: true })).length) {
      throw new BadRequestException("Trường cập nhật, giá trị hoặc lý do không hợp lệ.");
    }
    const { field, recordId } = dto;
    if (!isProfileRecord(field) && Boolean(recordId) !== (field === "documentNumber" || field === "bankAccountNumber")) {
      throw new BadRequestException("Hãy chọn đúng giấy tờ hoặc tài khoản cần cập nhật.");
    }
    if (!isProfileRecord(field) && dto.value.length > 500) throw new BadRequestException("Giá trị đề nghị quá dài.");
    const isNumber = ["documentNumber", "bankAccountNumber", "socialInsuranceNumber", "taxCode"].includes(field);
    let value = isProfileRecord(field) ? await validateProfileRecord(field, dto.value) :
      (isNumber ? normalizePiiNumber(dto.value) : dto.value) || null;
    if (value && ["height", "weight", "heartRate"].includes(field) && !/^\d{1,3}([.,]\d{1,2})?$/.test(value)) {
      throw new BadRequestException("Chỉ số sức khỏe không hợp lệ.");
    }
    if (isNumber && value && !/^[A-Z0-9]{3,40}$/.test(value)) throw new BadRequestException("Số đề nghị không hợp lệ.");
    if (["fullName", "departmentId", "positionId", "jobTitleId", "documentNumber", "bankAccountNumber"].includes(field) && !value) {
      throw new BadRequestException("Hãy nhập giá trị đề nghị.");
    }
    if (field === "gender" && value && !["female", "male", "other"].includes(value)) throw new BadRequestException("Giới tính không hợp lệ.");
    if (field === "maritalStatus" && value && !["single", "married", "divorced", "other"].includes(value)) throw new BadRequestException("Tình trạng hôn nhân không hợp lệ.");
    if (field === "birthDate" && value) {
      const parsed = new Date(`${value}T00:00:00.000Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value || parsed > companyDay()) {
        throw new BadRequestException("Ngày sinh không hợp lệ.");
      }
    }
    const employee = await tx.employee.findUniqueOrThrow({ where: { id: requesterId } });
    const before = await this.current(tx, employee, field, recordId);
    if(field==="education")value=await checkEducationFile(tx, requesterId, employee.userAccountId, before, value!);
    if (before === value) throw new BadRequestException("Giá trị đề nghị đã có trong hồ sơ.");
    await this.catalog(tx, field, value);
    const change: Change = { before, value, recordId, reason: dto.reason };
    return { payload: { field, sealed: this.pii.encrypt(JSON.stringify(change), CIPHER) }, summary: { title: `Cập nhật ${LABELS[field].toLowerCase()}` } };
  }

  async onSubmitted(request: Request) {
    if (!request.workflowVersionId) throw new ConflictException("Hãy nhờ HCNS cấu hình quy trình duyệt cho loại Đề nghị cập nhật hồ sơ.");
  }

  async authorizeDecision(request: Request, context: HandlerContext) {
    const { field, change } = this.open(request);
    if (!context.actorId || context.actorId === request.requesterId) throw new ForbiddenException("Đề nghị phải được HCNS có thẩm quyền xử lý.");
    const account = await context.tx.userAccount.findFirst({
      where: { employee: { id: context.actorId }, accountStatus: "active" },
      select: { id: true, adminRole: true, displayName: true, email: true, accountStatus: true }
    });
    if (!account) throw new ForbiddenException("Đề nghị phải được HCNS có thẩm quyền xử lý.");
    const actor: AuthenticatedUser = {
      sub: account.id, claims: {}, roles: [], account: { ...account, employeeId: context.actorId, effectivePermissionKeys: [] }
    };
    const access = await this.records.access(actor, request.requesterId);
    if (!(SENSITIVE.has(field) ? access.canManageSensitive : access.canManage)) {
      throw new ForbiddenException("Cần quyền quản lý hồ sơ trong phạm vi để xử lý đề nghị này.");
    }
    if (field === "departmentId") {
      const scope = await this.scopes.resolve(actor, EMPLOYEE_MANAGE_KEYS);
      if (scope.level !== "company" && !scope.departmentIds.includes(change.value!)) {
        throw new ForbiddenException("Phòng ban đề nghị nằm ngoài phạm vi quản lý hồ sơ.");
      }
    }
  }

  async onApproved(request: Request, context: HandlerContext) {
    const { tx, actorId, requesterId } = context;
    const { field, change } = this.open(request);
    const employee = await lockEmployee(tx, requesterId);
    await this.authorizeDecision(request, context);
    if (change.recordId && isProfileRecord(field)) {
      const id = change.recordId;
      if(field==="education")await tx.$queryRaw`SELECT id FROM "EmployeeQualification" WHERE id=${id} AND "employeeId"=${requesterId} FOR UPDATE`;
      if(field==="relative")await tx.$queryRaw`SELECT id FROM "EmployeeRelative" WHERE id=${id} AND "employeeId"=${requesterId} FOR UPDATE`;
      if(field==="nationalId")await tx.$queryRaw`SELECT id FROM "EmployeeIdentityDocument" WHERE id=${id} AND "employeeId"=${requesterId} FOR UPDATE`;
    }
    if (await this.current(tx, employee, field, change.recordId) !== change.before) {
      throw new ConflictException("Giá trị trong hồ sơ đã thay đổi. Hãy trả lại đề nghị để nhân viên có thể tạo đề nghị mới.");
    }
    try {
      if (field==="education")change.value=await checkEducationFile(tx,requesterId,employee.userAccountId,change.before,change.value!);
      await this.apply(tx, employee, field, change, request, actorId);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("Số đề nghị đã được dùng trong hồ sơ khác.");
      }
      throw error;
    }
    await tx.auditLog.create({ data: {
      ...this.audit.contextFields(), actorId, entityType: "Employee", entityId: requesterId,
      action: "employee.profile_change.apply", afterValue: { requestId: request.id, field }
    } });
  }

  async onCancelledAfterApproval() {
    throw new ConflictException("Thay đổi đã được áp dụng. Hãy lập đề nghị cập nhật mới để điều chỉnh.");
  }

  async present(request: Request, user: AuthenticatedUser) {
    const { field } = request.payload as Stored;
    const access = await this.records.access(user, request.requesterId);
    const canRead = access.isSelf || (SENSITIVE.has(field) ? access.canViewSensitive : access.canManage);
    const canDecide = !access.isSelf && (SENSITIVE.has(field) ? access.canManageSensitive : access.canManage);
    if (!canRead) return { payload: { label: LABELS[field], restricted: true }, canDecide };
    const { change } = this.open(request);
    const [before, proposed] = await Promise.all([
      this.catalog(this.prisma, field, change.before, true), this.catalog(this.prisma, field, change.value, true)
    ]);
    if (!access.isSelf && SENSITIVE.has(field)) {
      await this.prisma.auditLog.create({ data: {
        ...this.audit.contextFields(), actorId: user.account?.employeeId, action: "employee_sensitive.view",
        entityType: "Employee", entityId: request.requesterId, afterValue: { requestId: request.id, field }
      } });
    }
    return { payload: { label: LABELS[field], field,
      before: isProfileRecord(field) ? describeRecord(field, before) : before,
      proposed: isProfileRecord(field) ? describeRecord(field, proposed) : proposed,
      reason: change.reason }, canDecide };
  }

  private open(request: Request) {
    const { field, sealed } = request.payload as Stored;
    return { field, change: JSON.parse(this.pii.decrypt(sealed, CIPHER)) as Change };
  }

  private async current(tx: Prisma.TransactionClient, employee: Employee, field: ProfileChangeField, recordId?: string) {
    const f = RECORD_PII_FIELDS;
    if (isProfileRecord(field)) return currentRecord(tx, this.pii, employee.id, field, recordId);
    switch (field) {
      case "taxCode": return this.pii.decryptOptional(employee.taxCode, f.taxCode);
      case "socialInsuranceNumber": return this.pii.decryptOptional(employee.socialInsuranceNumber, f.socialInsurance);
      case "documentNumber": {
        const row = await tx.employeeIdentityDocument.findFirst({ where: { id: recordId, employeeId: employee.id } });
        if (!row) throw new BadRequestException("Không tìm thấy giấy tờ trong hồ sơ của bạn.");
        return this.pii.decrypt(row.number, f.document);
      }
      case "bankAccountNumber": {
        const row = await tx.employeeBankAccount.findFirst({ where: { id: recordId, employeeId: employee.id } });
        if (!row) throw new BadRequestException("Không tìm thấy tài khoản ngân hàng trong hồ sơ của bạn.");
        return this.pii.decrypt(row.accountNumber, f.bank);
      }
      case "fullName": case "departmentId": case "positionId": case "jobTitleId": return employee[field];
      default: {
        const value = profileObject(employee.profileData)[field];
        return typeof value === "string" && value ? value : null;
      }
    }
  }

  private async catalog(tx: Prisma.TransactionClient, field: ProfileChangeField, value: string | null, display = false) {
    if (!value) return null;
    const where = { id: value, ...(display ? {} : { status: "active" as const }) };
    const select = { name: true };
    const row = field === "departmentId" ? await tx.department.findFirst({ where, select })
      : field === "positionId" ? await tx.jobPosition.findFirst({ where, select })
        : field === "jobTitleId" ? await tx.jobTitle.findFirst({ where, select }) : null;
    if (!display && ["departmentId", "positionId", "jobTitleId"].includes(field) && !row) {
      throw new BadRequestException(`${LABELS[field]} không tồn tại hoặc đã ngừng sử dụng.`);
    }
    return row?.name ?? value;
  }

  private async apply(tx: Prisma.TransactionClient, employee: Employee, field: ProfileChangeField, change: Change, request: Request, actorId?: string) {
    const { value, recordId } = change;
    if (isProfileRecord(field)) return applyRecord(tx, this.pii, employee.id, field, value!, recordId);
    const f = RECORD_PII_FIELDS;
    if (field === "documentNumber") {
      const row = await tx.employeeIdentityDocument.findFirstOrThrow({ where: { id: recordId, employeeId: employee.id } });
      await tx.employeeIdentityDocument.update({ where: { id: row.id }, data: {
        number: this.pii.encrypt(value!, f.document), numberLast4: this.pii.last4(value!),
        numberIndex: this.pii.index(value!, row.kind)
      } });
      return;
    }
    if (field === "bankAccountNumber") {
      await tx.employeeBankAccount.update({ where: { id: recordId, employeeId: employee.id }, data: {
        accountNumber: this.pii.encrypt(value!, f.bank), accountNumberLast4: this.pii.last4(value!)
      } });
      return;
    }

    const catalogName = await this.catalog(tx, field, value);
    const data: Prisma.EmployeeUncheckedUpdateInput = JSON_FIELDS.has(field)
      ? { profileData: { ...profileObject(employee.profileData), [field]: value } as Prisma.InputJsonObject }
      : {};
    switch (field) {
      case "taxCode":
        data.taxCode = this.pii.encryptOptional(value, f.taxCode);
        data.taxCodeLast4 = value ? this.pii.last4(value) : null;
        data.taxCodeIndex = value ? this.pii.index(value, "tax_code") : null;
        break;
      case "socialInsuranceNumber":
        data.socialInsuranceNumber = this.pii.encryptOptional(value, f.socialInsurance);
        data.socialInsuranceLast4 = value ? this.pii.last4(value) : null;
        data.socialInsuranceIndex = value ? this.pii.index(value, "social_insurance") : null;
        break;
      case "fullName": data.fullName = value!; break;
      case "departmentId": data.departmentId = value!; break;
      case "positionId": data.positionId = value!; break;
      case "jobTitleId":
        data.jobTitleId = value!;
        data.title = catalogName!;
        break;
    }
    const updated = await tx.employee.update({ where: { id: employee.id }, data });
    if (field === "departmentId") await fillAutoDepartmentFields(tx, this.pii, [employee.id]);
    await recordTermsChange(tx, employee.id, employee, updated, {
      effectiveDate: companyDay(request.decidedAt ?? new Date()).toISOString().slice(0, 10),
      sourceType: "profile", sourceId: request.id, createdById: actorId
    });
  }
}
