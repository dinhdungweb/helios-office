import {setCertificateType} from "./certificate-type-link";
import { pictureMetadata, recordFileNames, validateIdentityPictures, validateRecordFiles } from "./employee-record-files";
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PiiCipherService, normalizePiiNumber, type PiiField } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { EMPLOYEE_DIRECTORY_KEYS, EMPLOYEE_MANAGE_KEYS } from "../employees/employee-permissions";
import type {
  BankAccountsDto,
  ExperienceDto,
  IdentityDocumentDto,
  QualificationDto,
  RelativeDto,
  TaxInsuranceDto,
  UpdateExperienceDto,
  UpdateIdentityDocumentDto,
  UpdateQualificationDto,
  UpdateRelativeDto
} from "./employee-records.dto";

export const SENSITIVE_VIEW_PERMISSIONS = ["permission.employees-sensitive.view", "permission.employees-sensitive.manage"] as const;
export const SENSITIVE_MANAGE_PERMISSIONS = ["permission.employees-sensitive.manage"] as const;

export type RecordAccess = { isSelf: boolean; canView: boolean; canManage: boolean; canViewSensitive: boolean; canManageSensitive: boolean };

export const RECORD_PII_FIELDS = {
  document: { table: "EmployeeIdentityDocument", column: "number" },
  taxCode: { table: "Employee", column: "taxCode" },
  socialInsurance: { table: "Employee", column: "socialInsuranceNumber" },
  bank: { table: "EmployeeBankAccount", column: "accountNumber" },
  relativeIdentity: { table: "EmployeeRelative", column: "identityNumber" },
  relativeTax: { table: "EmployeeRelative", column: "taxCode" }
} satisfies Record<string, PiiField>;
const F = RECORD_PII_FIELDS;

const day = (value: string | null | undefined) => (value === undefined ? undefined : value ? new Date(`${value}T00:00:00.000Z`) : null);
const iso = (value: Date | null) => (value ? value.toISOString().slice(0, 10) : null);
const ENCRYPTED_KEYS = new Set(["number", "taxCode", "socialInsuranceNumber", "accountNumber", "identityNumber", "numberIndex", "taxCodeIndex", "socialInsuranceIndex"]);
const PRIVATE_ADDRESSES = new Set(["permanentAddress", "temporaryAddress", "currentAddress"]);

// Never puts a number (encrypted or not) into the audit log; the last 4 digits say which one changed.
function auditSafe(row: Record<string, unknown> | null) {
  if (!row) return null;
  return JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(row).map(([key, value]) => {
    if (PRIVATE_ADDRESSES.has(key) && value) return [key, "[đã ẩn]"];
    return [key, ENCRYPTED_KEYS.has(key) && value ? "[đã mã hoá]" : value];
  }))));
}

// Phase 4 task 3 (HR-23 → HR-26, HR-37; docs/design/employee-profile-contract.md §4, §6.4).
// Who sees what:
//   - the person themselves, and HR with directory permission in scope, see the records;
//   - numbers (identity, tax, social insurance, bank account, relatives') are decrypted for the
//     person and for permission.employees-sensitive.view / manage in scope, masked for others;
//   - education and experience are changed with employees.department.manage, everything holding a
//     number with permission.employees-sensitive.manage. People change their own through a profile
//     change request (HR-28), not here.
@Injectable()
export class EmployeeRecordsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dataScope: DataScopeService,
    private readonly audit: AuditService,
    private readonly pii: PiiCipherService
  ) {}

  async access(user: AuthenticatedUser, employeeId: string): Promise<RecordAccess> {
    const employee = await this.prisma.employee.findUnique({ where: { id: employeeId }, select: { id: true, departmentId: true } });
    if (!employee) throw new NotFoundException("Không tìm thấy hồ sơ nhân sự.");
    const isSelf = user.account?.employeeId === employeeId;
    const [view, manage, viewSensitive, manageSensitive] = await Promise.all([
      this.inScope(user, EMPLOYEE_DIRECTORY_KEYS, employee),
      this.inScope(user, EMPLOYEE_MANAGE_KEYS, employee),
      this.inScope(user, SENSITIVE_VIEW_PERMISSIONS, employee),
      this.inScope(user, SENSITIVE_MANAGE_PERMISSIONS, employee)
    ]);
    return { isSelf, canView: isSelf || view || viewSensitive, canManage: manage, canViewSensitive: isSelf || viewSensitive, canManageSensitive: manageSensitive };
  }

  // Everything at once for the profile page.
  async records(user: AuthenticatedUser, employeeId: string) {
    const access = await this.require(user, employeeId, "view");
    const [identity, bankAccounts, relatives, qualifications, experiences] = await Promise.all([
      this.readIdentity(employeeId, access),
      this.readBankAccounts(employeeId, access),
      this.readRelatives(employeeId, access),
      this.listQualifications(employeeId),
      this.listExperiences(employeeId)
    ]);
    await this.auditView(user, employeeId, access);
    return { permissions: access, identity, bankAccounts, relatives, qualifications, experiences };
  }

  async identity(user: AuthenticatedUser, employeeId: string) {
    const access = await this.require(user, employeeId, "view");
    const result = await this.readIdentity(employeeId, access);
    await this.auditView(user, employeeId, access);
    return result;
  }

  async addIdentityDocument(user: AuthenticatedUser, employeeId: string, dto: IdentityDocumentDto) {
    await this.require(user, employeeId, "manageSensitive");
    await validateIdentityPictures(this.prisma, user, employeeId, dto, dto.kind);
    const created = await this.uniqueNumber(() =>
      this.prisma.employeeIdentityDocument.create({
        data: { employeeId, ...this.documentFields(dto), ...this.documentNumber(dto.kind, dto.number) }
      })
    );
    await this.writeAudit(user, "employee_identity.create", "EmployeeIdentityDocument", created.id, null, created);
    return { id: created.id };
  }

  async updateIdentityDocument(user: AuthenticatedUser, employeeId: string, documentId: string, dto: UpdateIdentityDocumentDto) {
    await this.require(user, employeeId, "manageSensitive");
    const before = await this.owned(this.prisma.employeeIdentityDocument.findUnique({ where: { id: documentId } }), employeeId, "giấy tờ");
    const kind = dto.kind ?? before.kind;
    if (dto.kind && dto.kind !== before.kind && !dto.number) throw new BadRequestException("Đổi loại giấy tờ thì nhập lại số.");
    await validateIdentityPictures(this.prisma, user, employeeId, dto, kind);
    if (kind !== before.kind && ((before.frontFileId && dto.frontFileId === undefined) || (before.backFileId && dto.backFileId === undefined))) {
      throw new BadRequestException("Đổi loại giấy tờ thì cần chọn lại hoặc bỏ ảnh cũ.");
    }
    const updated = await this.uniqueNumber(() =>
      this.prisma.employeeIdentityDocument.update({
        where: { id: documentId },
        data: { ...this.documentFields(dto), ...(dto.number ? this.documentNumber(kind, dto.number) : {}), kind }
      })
    );
    await this.writeAudit(user, "employee_identity.update", "EmployeeIdentityDocument", documentId, before, updated);
    return { id: documentId };
  }

  async deleteIdentityDocument(user: AuthenticatedUser, employeeId: string, documentId: string) {
    await this.require(user, employeeId, "manageSensitive");
    const before = await this.owned(this.prisma.employeeIdentityDocument.findUnique({ where: { id: documentId } }), employeeId, "giấy tờ");
    await this.prisma.employeeIdentityDocument.delete({ where: { id: documentId } });
    await this.writeAudit(user, "employee_identity.delete", "EmployeeIdentityDocument", documentId, before, null);
    return { id: documentId, deleted: true };
  }

  async setTaxInsurance(user: AuthenticatedUser, employeeId: string, dto: TaxInsuranceDto) {
    await this.require(user, employeeId, "manageSensitive");
    const data: Prisma.EmployeeUpdateInput = {};
    if (dto.taxCode !== undefined) {
      data.taxCode = dto.taxCode ? this.seal(dto.taxCode, F.taxCode) : null;
      data.taxCodeLast4 = dto.taxCode ? this.pii.last4(dto.taxCode) : null;
      data.taxCodeIndex = dto.taxCode ? this.pii.index(dto.taxCode, "tax_code") : null;
    }
    if (dto.socialInsuranceNumber !== undefined) {
      data.socialInsuranceNumber = dto.socialInsuranceNumber ? this.seal(dto.socialInsuranceNumber, F.socialInsurance) : null;
      data.socialInsuranceLast4 = dto.socialInsuranceNumber ? this.pii.last4(dto.socialInsuranceNumber) : null;
      data.socialInsuranceIndex = dto.socialInsuranceNumber ? this.pii.index(dto.socialInsuranceNumber, "social_insurance") : null;
    }
    await this.uniqueNumber(() => this.prisma.employee.update({ where: { id: employeeId }, data }));
    await this.writeAudit(user, "employee_tax_insurance.update", "Employee", employeeId, null, {
      taxCodeLast4: data.taxCodeLast4 ?? undefined,
      socialInsuranceLast4: data.socialInsuranceLast4 ?? undefined
    });
    return this.identity(user, employeeId);
  }

  async bankAccounts(user: AuthenticatedUser, employeeId: string) {
    const access = await this.require(user, employeeId, "view");
    const result = await this.readBankAccounts(employeeId, access);
    await this.auditView(user, employeeId, access);
    return result;
  }

  // HR-26: the list is replaced; an account sent with its id and no number keeps its number.
  async replaceBankAccounts(user: AuthenticatedUser, employeeId: string, dto: BankAccountsDto) {
    const access = await this.require(user, employeeId, "manageSensitive");
    const primaryIndex = Math.max(0, dto.accounts.findIndex((item) => item.isPrimary));
    await this.prisma.$transaction(async (tx) => {
      // The parent lock serializes replacements even when the original list is
      // empty. Profile change requests take the same lock before editing a row.
      const [employee] = await tx.$queryRaw<{ id: string; departmentId: string }[]>`
        SELECT "id", "departmentId" FROM "Employee" WHERE "id" = ${employeeId} FOR UPDATE
      `;
      if (!employee || !await this.inScope(user, SENSITIVE_MANAGE_PERMISSIONS, employee)) {
        throw new ForbiddenException("Không có quyền sửa tài khoản ngân hàng trong phạm vi.");
      }
      const before = await tx.employeeBankAccount.findMany({ where: { employeeId } });
      const byId = new Map(before.map((row) => [row.id, row]));
      if (dto.expectedVersions !== undefined) {
        const versions = new Map(dto.expectedVersions.map(row => [row.id, row.updatedAt]));
        const retained = dto.accounts.flatMap(item => item.id === undefined ? [] : [item.id]);
        if (versions.size !== dto.expectedVersions.length || versions.size !== before.length
          || before.some(row => versions.get(row.id) !== row.updatedAt.toISOString())
          || new Set(retained).size !== retained.length || retained.some(id => !byId.has(id))) {
          throw new ConflictException("Danh sách tài khoản ngân hàng đã thay đổi. Vui lòng tải lại hồ sơ.");
        }
      }
      const beforeValue = { accounts: before.map(auditSafe) };
      await tx.employeeBankAccount.deleteMany({ where: { employeeId, id: { notIn: dto.accounts.map((item) => item.id).filter((id): id is string => Boolean(id && byId.has(id))) } } });
      for (const [index, item] of dto.accounts.entries()) {
        const existing = item.id ? byId.get(item.id) : undefined;
        if (!existing && !item.accountNumber) throw new BadRequestException(`Tài khoản ${item.bankName}: hãy nhập số tài khoản.`);
        const number = item.accountNumber ? { accountNumber: this.seal(item.accountNumber, F.bank), accountNumberLast4: this.pii.last4(item.accountNumber) } : {};
        const data = { bankName: item.bankName.trim(), bankBranch: item.bankBranch?.trim() || null, accountName: item.accountName.trim(), isPrimary: index === primaryIndex, ...number };
        if (existing) await tx.employeeBankAccount.update({
          where: { id: existing.id },
          data: { ...data, updatedAt: new Date(Math.max(Date.now(), existing.updatedAt.getTime() + 1)) }
        });
        else await tx.employeeBankAccount.create({ data: { employeeId, ...(data as typeof data & { accountNumber: string; accountNumberLast4: string }) } });
      }
      const after = await tx.employeeBankAccount.findMany({ where: { employeeId } });
      await tx.auditLog.create({ data: {
        ...this.audit.contextFields(), actorId: user.account?.employeeId ?? null,
        action: "employee_bank.replace", entityType: "Employee", entityId: employeeId,
        beforeValue, afterValue: { accounts: after.map(auditSafe) }
      } });
    });
    return this.readBankAccounts(employeeId, access);
  }

  async relatives(user: AuthenticatedUser, employeeId: string) {
    const access = await this.require(user, employeeId, "view");
    const result = await this.readRelatives(employeeId, access);
    await this.auditView(user, employeeId, access);
    return result;
  }

  async addRelative(user: AuthenticatedUser, employeeId: string, dto: RelativeDto) {
    await this.require(user, employeeId, "manageSensitive");
    this.checkDependent(dto);
    await validateIdentityPictures(this.prisma, user, employeeId, dto, "relative");
    const created = await this.prisma.employeeRelative.create({ data: { employeeId, ...this.relativeFields(dto) } as Prisma.EmployeeRelativeUncheckedCreateInput });
    await this.writeAudit(user, "employee_relative.create", "EmployeeRelative", created.id, null, created);
    return { id: created.id };
  }

  async updateRelative(user: AuthenticatedUser, employeeId: string, relativeId: string, dto: UpdateRelativeDto) {
    await this.require(user, employeeId, "manageSensitive");
    const before = await this.owned(this.prisma.employeeRelative.findUnique({ where: { id: relativeId } }), employeeId, "người thân");
    await validateIdentityPictures(this.prisma, user, employeeId, dto, "relative");
    this.checkDependent({ isDependent: dto.isDependent ?? before.isDependent, dependentFrom: dto.dependentFrom ?? iso(before.dependentFrom) ?? undefined, dependentTo: dto.dependentTo ?? iso(before.dependentTo) ?? undefined });
    const updated = await this.prisma.employeeRelative.update({ where: { id: relativeId }, data: this.relativeFields(dto) });
    await this.writeAudit(user, "employee_relative.update", "EmployeeRelative", relativeId, before, updated);
    return { id: relativeId };
  }

  async deleteRelative(user: AuthenticatedUser, employeeId: string, relativeId: string) {
    await this.require(user, employeeId, "manageSensitive");
    const before = await this.owned(this.prisma.employeeRelative.findUnique({ where: { id: relativeId } }), employeeId, "người thân");
    await this.prisma.employeeRelative.delete({ where: { id: relativeId } });
    await this.writeAudit(user, "employee_relative.delete", "EmployeeRelative", relativeId, before, null);
    return { id: relativeId, deleted: true };
  }

  async qualifications(user: AuthenticatedUser, employeeId: string) {
    await this.require(user, employeeId, "view");
    return this.listQualifications(employeeId);
  }

  async addQualification(user: AuthenticatedUser, employeeId: string, dto: QualificationDto) {
    await this.require(user, employeeId, "manage");
    await validateRecordFiles(this.prisma, user, employeeId, "employee_certificate", [dto.attachmentFileId]);
    if(dto.certificateTypeId!==undefined)return this.writeTypedQualification(user,employeeId,dto);
    const created = await this.prisma.employeeQualification.create({ data: { employeeId, ...this.qualificationFields(dto) } as Prisma.EmployeeQualificationUncheckedCreateInput });
    await this.writeAudit(user, "employee_qualification.create", "EmployeeQualification", created.id, null, created);
    return { id: created.id };
  }

  async updateQualification(user: AuthenticatedUser, employeeId: string, qualificationId: string, dto: UpdateQualificationDto) {
    await this.require(user, employeeId, "manage");
    await validateRecordFiles(this.prisma, user, employeeId, "employee_certificate", [dto.attachmentFileId]);
    if(dto.certificateTypeId!==undefined||dto.kind==="education")return this.writeTypedQualification(user,employeeId,dto,qualificationId);
    const before = await this.owned(this.prisma.employeeQualification.findUnique({ where: { id: qualificationId } }), employeeId, "bằng cấp");
    const updated = await this.prisma.employeeQualification.update({ where: { id: qualificationId }, data: this.qualificationFields(dto) });
    await this.writeAudit(user, "employee_qualification.update", "EmployeeQualification", qualificationId, before, updated);
    return { id: qualificationId };
  }

  private async writeTypedQualification(user:AuthenticatedUser,employeeId:string,dto:UpdateQualificationDto,qualificationId?:string){
    return this.prisma.$transaction(async tx=>{
      const before=qualificationId?await this.owned(tx.employeeQualification.findUnique({where:{id:qualificationId}}),employeeId,"bằng cấp"):null;
      const previousType=qualificationId?await tx.employeeQualificationCertificateType.findUnique({where:{qualificationId},select:{typeId:true}}):null;
      const fields=this.qualificationFields(dto);
      const row=qualificationId?await tx.employeeQualification.update({where:{id:qualificationId},data:fields}):await tx.employeeQualification.create({data:{employeeId,...fields} as Prisma.EmployeeQualificationUncheckedCreateInput});
      const typeId=await setCertificateType(tx,row.id,row.kind,dto.certificateTypeId);
      const after={...row,certificateTypeId:typeId===undefined?previousType?.typeId??null:typeId};
      const json=(value:Record<string,unknown>|null)=>value?auditSafe(value) as Prisma.InputJsonValue:Prisma.DbNull;
      await tx.auditLog.create({data:{...this.audit.contextFields(),actorId:user.account?.employeeId??null,action:qualificationId?"employee_qualification.update":"employee_qualification.create",entityType:"EmployeeQualification",entityId:row.id,beforeValue:json(before?{...before,certificateTypeId:previousType?.typeId??null}:null),afterValue:json(after)}});
      return {id:row.id};
    });
  }

  async deleteQualification(user: AuthenticatedUser, employeeId: string, qualificationId: string) {
    await this.require(user, employeeId, "manage");
    const before = await this.owned(this.prisma.employeeQualification.findUnique({ where: { id: qualificationId } }), employeeId, "bằng cấp");
    await this.prisma.employeeQualification.delete({ where: { id: qualificationId } });
    await this.writeAudit(user, "employee_qualification.delete", "EmployeeQualification", qualificationId, before, null);
    return { id: qualificationId, deleted: true };
  }

  async experiences(user: AuthenticatedUser, employeeId: string) {
    await this.require(user, employeeId, "view");
    return this.listExperiences(employeeId);
  }

  async addExperience(user: AuthenticatedUser, employeeId: string, dto: ExperienceDto) {
    await this.require(user, employeeId, "manage");
    this.checkRange(dto.fromDate, dto.toDate);
    const created = await this.prisma.employeeExperience.create({ data: { employeeId, ...this.experienceFields(dto) } as Prisma.EmployeeExperienceUncheckedCreateInput });
    await this.writeAudit(user, "employee_experience.create", "EmployeeExperience", created.id, null, created);
    return { id: created.id };
  }

  async updateExperience(user: AuthenticatedUser, employeeId: string, experienceId: string, dto: UpdateExperienceDto) {
    await this.require(user, employeeId, "manage");
    const before = await this.owned(this.prisma.employeeExperience.findUnique({ where: { id: experienceId } }), employeeId, "kinh nghiệm");
    this.checkRange(dto.fromDate ?? iso(before.fromDate) ?? undefined, dto.toDate ?? iso(before.toDate) ?? undefined);
    const updated = await this.prisma.employeeExperience.update({ where: { id: experienceId }, data: this.experienceFields(dto) });
    await this.writeAudit(user, "employee_experience.update", "EmployeeExperience", experienceId, before, updated);
    return { id: experienceId };
  }

  async deleteExperience(user: AuthenticatedUser, employeeId: string, experienceId: string) {
    await this.require(user, employeeId, "manage");
    const before = await this.owned(this.prisma.employeeExperience.findUnique({ where: { id: experienceId } }), employeeId, "kinh nghiệm");
    await this.prisma.employeeExperience.delete({ where: { id: experienceId } });
    await this.writeAudit(user, "employee_experience.delete", "EmployeeExperience", experienceId, before, null);
    return { id: experienceId, deleted: true };
  }

  // --- reading ------------------------------------------------------------------------------------

  // Numbers are kept the way they are compared: no spaces, dots or dashes, letters upper case.
  private seal(value: string, field: PiiField) {
    return this.pii.encrypt(normalizePiiNumber(value), field);
  }

  private reveal(stored: string | null, last4: string | null, field: PiiField, access: RecordAccess) {
    if (!stored) return { value: null, masked: null };
    return { value: access.canViewSensitive ? this.pii.decrypt(stored, field) : null, masked: this.pii.mask(last4) };
  }

  private async readIdentity(employeeId: string, access: RecordAccess) {
    const [employee, documents] = await Promise.all([
      this.prisma.employee.findUniqueOrThrow({ where: { id: employeeId }, select: { taxCode: true, taxCodeLast4: true, socialInsuranceNumber: true, socialInsuranceLast4: true } }),
      this.prisma.employeeIdentityDocument.findMany({ where: { employeeId }, orderBy: [{ kind: "asc" }, { createdAt: "asc" }] })
    ]);
    const images = await recordFileNames(this.prisma, employeeId, "employee_record_image",
      access.canViewSensitive ? documents.flatMap(row => [row.frontFileId, row.backFileId]) : []);
    return {
      taxCode: this.reveal(employee.taxCode, employee.taxCodeLast4, F.taxCode, access),
      socialInsuranceNumber: this.reveal(employee.socialInsuranceNumber, employee.socialInsuranceLast4, F.socialInsurance, access),
      documents: documents.map((row) => ({
        id: row.id,
        kind: row.kind,
        number: this.reveal(row.number, row.numberLast4, F.document, access),
        issuedDate: iso(row.issuedDate),
        issuedPlace: row.issuedPlace,
        expiryDate: iso(row.expiryDate),
        subType: row.subType,
        ...pictureMetadata(row, images)
      }))
    };
  }

  private async readBankAccounts(employeeId: string, access: RecordAccess) {
    const rows = await this.prisma.employeeBankAccount.findMany({ where: { employeeId }, orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] });
    return rows.map((row) => ({
      id: row.id, bankName: row.bankName, bankBranch: row.bankBranch, accountName: row.accountName,
      accountNumber: this.reveal(row.accountNumber, row.accountNumberLast4, F.bank, access), isPrimary: row.isPrimary,
      ...(access.canManageSensitive ? { updatedAt: row.updatedAt.toISOString() } : {})
    }));
  }

  private async readRelatives(employeeId: string, access: RecordAccess) {
    const rows = await this.prisma.employeeRelative.findMany({ where: { employeeId }, orderBy: [{ isDependent: "desc" }, { createdAt: "asc" }] });
    const images = await recordFileNames(this.prisma, employeeId, "employee_record_image",
      access.canViewSensitive ? rows.flatMap(row => [row.frontFileId, row.backFileId]) : []);
    return rows.map((row) => ({
      id: row.id,
      fullName: row.fullName,
      relation: row.relation,
      birthDate: iso(row.birthDate),
      phone: row.phone,
      occupation: row.occupation,
      permanentAddress: access.canViewSensitive ? row.permanentAddress : null,
      temporaryAddress: access.canViewSensitive ? row.temporaryAddress : null,
      currentAddress: access.canViewSensitive ? row.currentAddress : null,
      ...pictureMetadata(row, images),
      identityNumber: this.reveal(row.identityNumber, row.identityNumberLast4, F.relativeIdentity, access),
      taxCode: this.reveal(row.taxCode, row.taxCodeLast4, F.relativeTax, access),
      isDependent: row.isDependent,
      dependentFrom: iso(row.dependentFrom),
      dependentTo: iso(row.dependentTo),
      note: row.note
    }));
  }

  private async listQualifications(employeeId: string) {
    const rows = await this.prisma.employeeQualification.findMany({ where: { employeeId }, include:{certificateTypeLink:{include:{type:{select:{name:true}}}}}, orderBy: [{ kind: "asc" }, { fromDate: "desc" }] });
    const files = await recordFileNames(this.prisma, employeeId, "employee_certificate", rows.map(row => row.attachmentFileId));
    return rows.map((row) => ({
      id: row.id, employeeId: row.employeeId, kind: row.kind, name: row.name,
      certificateTypeId: row.certificateTypeLink?.typeId ?? null,
      certificateTypeName: row.certificateTypeLink?.type.name ?? null,
      institution: row.institution, major: row.major, level: row.level, grade: row.grade, number: row.number,
      attachmentFileId: row.attachmentFileId && files.has(row.attachmentFileId) ? row.attachmentFileId : null,
      attachmentFileName: row.attachmentFileId ? files.get(row.attachmentFileId) ?? null : null,
      note: row.note, fromDate: iso(row.fromDate), toDate: iso(row.toDate), expiryDate: iso(row.expiryDate)
    }));
  }

  private async listExperiences(employeeId: string) {
    const rows = await this.prisma.employeeExperience.findMany({ where: { employeeId }, orderBy: [{ fromDate: "desc" }] });
    return rows.map((row) => ({ id: row.id, employeeId: row.employeeId, company: row.company, position: row.position, description: row.description, reference: row.reference, referencePhone: row.referencePhone, fromDate: iso(row.fromDate), toDate: iso(row.toDate) }));
  }

  // --- writing ------------------------------------------------------------------------------------

  private documentNumber(kind: string, number: string) {
    return { number: this.seal(number, F.document), numberLast4: this.pii.last4(number), numberIndex: this.pii.index(number, kind) };
  }

  private documentFields(dto: UpdateIdentityDocumentDto) {
    return {
      ...(dto.kind ? { kind: dto.kind } : {}),
      issuedDate: day(dto.issuedDate),
      issuedPlace: dto.issuedPlace === undefined ? undefined : dto.issuedPlace.trim() || null,
      expiryDate: day(dto.expiryDate),
      subType: dto.subType === undefined ? undefined : dto.subType.trim() || null,
      frontFileId: dto.frontFileId,
      backFileId: dto.backFileId
    } as { kind: string };
  }

  private relativeFields(dto: UpdateRelativeDto) {
    const optional = (value: string | null | undefined) => (value === undefined ? undefined : value?.trim() || null);
    return {
      fullName: dto.fullName?.trim(),
      relation: dto.relation,
      birthDate: day(dto.birthDate),
      phone: optional(dto.phone),
      occupation: optional(dto.occupation),
      permanentAddress: optional(dto.permanentAddress),
      temporaryAddress: optional(dto.temporaryAddress),
      currentAddress: optional(dto.currentAddress),
      frontFileId: dto.frontFileId,
      backFileId: dto.backFileId,
      ...(dto.identityNumber !== undefined
        ? { identityNumber: dto.identityNumber ? this.seal(dto.identityNumber, F.relativeIdentity) : null, identityNumberLast4: dto.identityNumber ? this.pii.last4(dto.identityNumber) : null }
        : {}),
      ...(dto.taxCode !== undefined ? { taxCode: dto.taxCode ? this.seal(dto.taxCode, F.relativeTax) : null, taxCodeLast4: dto.taxCode ? this.pii.last4(dto.taxCode) : null } : {}),
      isDependent: dto.isDependent,
      dependentFrom: day(dto.dependentFrom),
      dependentTo: day(dto.dependentTo),
      note: optional(dto.note)
    };
  }

  private qualificationFields(dto: UpdateQualificationDto) {
    const optional = (value: string | undefined) => (value === undefined ? undefined : value.trim() || null);
    return {
      kind: dto.kind,
      name: dto.name?.trim(),
      institution: optional(dto.institution),
      major: optional(dto.major),
      level: optional(dto.level),
      grade: optional(dto.grade),
      number: optional(dto.number),
      fromDate: day(dto.fromDate),
      toDate: day(dto.toDate),
      expiryDate: day(dto.expiryDate),
      attachmentFileId: dto.attachmentFileId,
      note: optional(dto.note)
    };
  }

  private experienceFields(dto: UpdateExperienceDto) {
    const optional = (value: string | undefined) => (value === undefined ? undefined : value.trim() || null);
    return {
      company: dto.company?.trim(),
      position: optional(dto.position),
      fromDate: day(dto.fromDate),
      toDate: day(dto.toDate),
      description: optional(dto.description),
      reference: optional(dto.reference),
      referencePhone: optional(dto.referencePhone)
    };
  }

  private checkDependent(dto: { isDependent?: boolean; dependentFrom?: string; dependentTo?: string }) {
    if (dto.isDependent && !dto.dependentFrom) throw new BadRequestException("Người phụ thuộc cần có ngày bắt đầu giảm trừ.");
    this.checkRange(dto.dependentFrom, dto.dependentTo);
  }

  private checkRange(from?: string, to?: string) {
    if (from && to && to < from) throw new BadRequestException("Ngày kết thúc phải sau ngày bắt đầu.");
  }

  // Two profiles must not share an identity number or tax / insurance number.
  private async uniqueNumber<T>(write: () => Promise<T>) {
    try {
      return await write();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new ConflictException("Số này đã có ở một hồ sơ khác.");
      throw error;
    }
  }

  private async owned<T extends { employeeId: string } | null>(query: Promise<T>, employeeId: string, what: string) {
    const row = await query;
    if (!row || row.employeeId !== employeeId) throw new NotFoundException(`Không tìm thấy ${what}.`);
    return row as NonNullable<T>;
  }

  private async require(user: AuthenticatedUser, employeeId: string, need: "view" | "manage" | "manageSensitive") {
    const access = await this.access(user, employeeId);
    if (need === "view" && !access.canView) throw new NotFoundException("Không tìm thấy hồ sơ nhân sự.");
    if (need === "manage" && !access.canManage) throw new ForbiddenException("Cần quyền quản lý nhân sự trong phạm vi để sửa mục này.");
    if (need === "manageSensitive" && !access.canManageSensitive) throw new ForbiddenException("Cần quyền sửa giấy tờ, mã số, ngân hàng, người thân trong phạm vi.");
    return access;
  }

  private async inScope(user: AuthenticatedUser, keys: readonly string[], employee: { id: string; departmentId: string }) {
    const account = user.account;
    if (!account) return false;
    if (account.adminRole !== "system_admin" && (await this.dataScope.grantsFor(account.id, keys)).length === 0) return false;
    const scope = await this.dataScope.resolve(user, keys);
    if (scope.level === "company") return true;
    return scope.employeeIds.includes(employee.id) || scope.departmentIds.includes(employee.departmentId);
  }

  // Someone else's numbers shown in full: recorded, so "who looked at my data" can be answered.
  private async auditView(user: AuthenticatedUser, employeeId: string, access: RecordAccess) {
    if (access.isSelf || !access.canViewSensitive) return;
    await this.writeAudit(user, "employee_sensitive.view", "Employee", employeeId, null, null);
  }

  private async writeAudit(user: AuthenticatedUser, action: string, entityType: string, entityId: string, before: Record<string, unknown> | null, after: Record<string, unknown> | null) {
    await this.prisma.auditLog.create({
      data: {
        ...this.audit.contextFields(),
        actorId: user.account?.employeeId ?? null,
        action,
        entityType,
        entityId,
        beforeValue: auditSafe(before) ?? undefined,
        afterValue: auditSafe(after) ?? undefined
      }
    });
  }
}
