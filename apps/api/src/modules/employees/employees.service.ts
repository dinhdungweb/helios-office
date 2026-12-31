import {applyReceipts,receiptKey} from "./receipt-config";
import {validateEmployeeMinimumWageRegion,lockEmployeeMinimumWageRegion} from "./employee-minimum-wage-region";
import {EMPLOYMENT_FACT_RELATIONS,employmentSnapshot} from "./employee-employment-facts";
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, Optional } from "@nestjs/common";
import {EmployeeFieldsService} from "../employee-fields/employee-fields.service";
import type {AuthenticatedUser} from "../auth/auth.types";
import { ConfigService } from "@nestjs/config";
import { AccountLifecycleStatus, DepartmentStatus, JobCatalogStatus, Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { employeeListDetails } from "./employee-list-profile";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { ObjectStorageService } from "../../common/files/object-storage.service";
import { COMPANY_SCOPE, type ResolvedScope } from "../../common/data-scope/data-scope.types";
import { PrismaService } from "../../common/prisma/prisma.service";
import { pageArgs, paginated, sortArgs } from "../../common/pagination/list-query";
import { AdminSettingsService } from "../admin-settings/admin-settings.service";
import { KeycloakAdminService } from "../auth/keycloak-admin.service";
import { ProfileDataImportService } from "../employee-records/profile-data-import.service";
import { validateEmployeeAvatar } from "../employee-records/employee-record-files";
import { hasMovableProfileData, splitFromRecords } from "../employee-records/profile-data-split";
import { redactDeep } from "./employee-redaction";
import { mergeEmployeeProfileChanges, parseEmployeeProfileChanges, replaceEmployeeProfileData } from "./employee-profile-changes";
import { employeeEditProfile } from "./employee-edit-profile";
import { EMPLOYEE_LIST_SORTS, employeeListWhere, employeeTabWhere, type EmployeeListQueryDto } from "./employee-list-query";
import { directContractPolicy } from "../contracts/contract-settings";
import { contractNumber } from "../contracts/contract-number";
import { suggestEndDate } from "../contracts/contract-rules";
import { companyDay } from "../approvals/engine/company-day";
import {attendanceTermsEvent} from "./attendance-terms";
import { recordTermsChange, termsOf, writeWorkHistory } from "../work-history/work-history";
import { SalaryProfilesService } from "../salary-profiles/salary-profiles.service";
import type {
  AttachEmployeeDocumentDto,
  CreateDepartmentDto,
  CreateEmployeeDto,
  CreateInternalPenaltyDto,
  CreateJobLevelDto,
  CreateJobPositionDto,
  CreateJobTitleDto,
  CreateWelfareBenefitDto,
  CreateWelfarePackageDto,
  CreateWorkplaceDto,
  LinkEmployeeAccountDto,
  UpdateDepartmentDto,
  UpdateEmployeeDto,
  UpdateInternalPenaltyDto,
  UpdateJobLevelDto,
  UpdateJobPositionDto,
  UpdateJobTitleDto,
  UpdateWelfareBenefitDto,
  UpdateWelfarePackageDto,
  UpdateWorkplaceDto
} from "./employees.dto";

const employeeInclude = {
  ...EMPLOYMENT_FACT_RELATIONS,
  labelAssignments: {select:{label:{select:{id:true,name:true,color:true,active:true}}},orderBy:{label:{sortOrder:"asc"}}},
  wageAssignment:{select:{region:{select:{id:true,name:true,amount:true,active:true}}}},
  department: true,
  position: true,
  jobTitle: true,
  manager: true,
  userAccount: true,
  // Only what profile pages show: never the salary written on a contract (CT-09, encrypted).
  contracts: {
    orderBy: { startDate: "desc" },
    select: { id: true, code: true, displayName:true, type: true, status: true, startDate: true, endDate: true, terminatedAt: true, createdAt: true, contractType: { select: { name: true } } }
  },
  documents: {
    select: {
      id: true,
      fileId: true,
      fieldName: true,
      fileName: true,
      mimeType: true,
      size: true,
      createdAt: true
    },
    orderBy: { createdAt: "asc" }
  }
} satisfies Prisma.EmployeeInclude;

type EmployeeWithDepartment = Prisma.EmployeeGetPayload<{
  include: typeof employeeInclude;
}>;

const employeeListSelect = {
  ...EMPLOYMENT_FACT_RELATIONS,
  labelAssignments: {select:{label:{select:{id:true,name:true,color:true,active:true}}},orderBy:{label:{sortOrder:"asc"}}},
  id: true, code: true, fullName: true, title: true, status: true, startDate: true, officialStartDate: true,
  endDate: true, employeeType: true, avatarUrl: true, workEmail: true, workPhone: true, attendanceCode: true,
  attendanceMode: true, payrollTemplate: true, standardWorkdays: true, departmentId: true, positionId: true,
  jobTitleId: true, managerId: true, createdAt: true, profileData: true,
  wageAssignment:{select:{region:{select:{id:true,name:true,amount:true,active:true}}}},
  department: { select: { name: true } },
  position: { select: { name: true } },
  jobTitle: { select: { name: true } },
  manager: { select: { fullName: true, code: true } },
  userAccount: { select: { id: true, email: true, accountStatus: true, displayName: true, createdAt: true } }
} satisfies Prisma.EmployeeSelect;

const departmentInclude = {
  businessUnitItem: { select: { id: true, name: true } },
  departmentTypeItem: { select: { id: true, name: true } },
  parent: {
    select: {
      id: true,
      name: true
    }
  },
  _count: {
    select: {
      children: true,
      employees: true
    }
  }
} satisfies Prisma.DepartmentInclude;

type DepartmentWithCounts = Prisma.DepartmentGetPayload<{
  include: typeof departmentInclude;
}>;

// HR-12 → HR-16: archiving through an edit stamps archivedAt like the archive routes; restoring clears it.
function archiveFields(status: "active" | "archived" | undefined) {
  if (!status) return {};
  return { status: status as JobCatalogStatus, archivedAt: status === "archived" ? new Date() : null };
}

function employeeSignatureColumns(dto: CreateEmployeeDto | UpdateEmployeeDto) {
  const metadata = dto.signatureMetadata;
  return {
    legalEntity: dto.legalEntity === undefined ? undefined : dto.legalEntity?.trim() || null,
    ...(metadata === undefined ? {} : {
      signatureState: metadata?.state ?? null,
      signatureIssuedOn: metadata?.issuedOn ? new Date(metadata.issuedOn) : null
    })
  };
}

@Injectable()
export class EmployeesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly keycloakAdmin: KeycloakAdminService,
    private readonly config: ConfigService,
    private readonly adminSettings: AdminSettingsService,
    private readonly dataScope: DataScopeService,
    private readonly audit: AuditService,
    private readonly storage: ObjectStorageService,
    private readonly profileImport: ProfileDataImportService,
    private readonly salaryProfiles: SalaryProfilesService,
    @Optional() private readonly customFields?: EmployeeFieldsService
  ) {}

  async findAll(scope: ResolvedScope = COMPANY_SCOPE) {
    const employees = await this.prisma.employee.findMany({
      where: this.dataScope.employeeWhere(scope),
      include: employeeInclude,
      orderBy: { code: "asc" }
    });

    return employees.map((employee) => this.resolveEmployee(employee));
  }

  async listPage(scope: ResolvedScope, query: EmployeeListQueryDto, profileScope: ResolvedScope | null = null) {
    const base = employeeListWhere(this.dataScope.employeeWhere(scope), query);
    const today = companyDay();
    const newHires = { AND: [base, employeeTabWhere("new", today)] };
    const where = { AND: [base, employeeTabWhere(query.filter, today)] };
    const { skip, take } = pageArgs(query);
    const countsByStatus = this.prisma.employee.groupBy({ by: ["status"], where: base, _count: { _all: true } });

    const [rows, totals, newCount] = await this.prisma.$transaction([
      this.prisma.employee.findMany({
        where, skip, take, select: employeeListSelect,
        orderBy: [sortArgs(query, EMPLOYEE_LIST_SORTS, "createdAt"), { id: "asc" }]
      }),
      countsByStatus,
      this.prisma.employee.count({ where: newHires })
    ], { isolationLevel: "RepeatableRead" });

    const all = totals.reduce((total, row) => total + row._count._all, 0);
    const resigned = totals.find(({ status }) => status === "resigned")?._count._all ?? 0;
    const counts = { all, active: all - resigned, new: newCount, resigned };
    const items = rows.map(({ department, position, jobTitle, manager, userAccount, wageAssignment, labelAssignments, employmentEvents, employmentState, terminations, profileData, ...row }) => ({
      ...row,
      ...employeeListDetails(row, profileData, profileScope),
      minimumWageRegionId:wageAssignment?.region.id??null,
      minimumWageRegion:wageAssignment?.region??null,
      name: row.fullName,
      employmentStatus:employmentSnapshot({...row,employmentEvents,employmentState,terminations},companyDay().toISOString().slice(0,10)),
      labels: (labelAssignments??[]).map(assignment=>assignment.label),
      department: department.name,
      positionName: position?.name ?? null,
      jobTitleName: jobTitle?.name ?? null,
      managerName: manager?.fullName ?? null,
      managerCode: manager?.code ?? null,
      accountId: userAccount?.id ?? null,
      accountEmail: userAccount?.email ?? null,
      accountStatus: userAccount?.accountStatus ?? null,
      accountDisplayName: userAccount?.displayName ?? null,
      accountCreatedAt: userAccount?.createdAt ?? null
    }));
    return { ...paginated(items, counts[query.filter ?? "all"], query), counts };
  }

  listManagerOptions(scope: ResolvedScope) {
    return this.prisma.employee.findMany({
      where: { AND: [this.dataScope.employeeWhere(scope), { status: "active" }] },
      select: { id: true, fullName: true, code: true, title: true },
      orderBy: [{ fullName: "asc" }, { id: "asc" }]
    });
  }

  async findOneInScope(id: string, scope: ResolvedScope) {
    await this.dataScope.assertEmployeeInScope(scope, id);
    return this.findOne(id);
  }

  private assertDepartmentInScope(scope: ResolvedScope, departmentId: string | undefined) {
    if (departmentId && !this.dataScope.departmentInScope(scope, departmentId)) {
      throw new BadRequestException("Phòng ban nằm ngoài phạm vi quản lý của bạn");
    }
  }

  async findOne(id: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { id },
      include: employeeInclude
    });

    if (!employee) {
      throw new NotFoundException(`Employee ${id} was not found`);
    }

    return this.resolveEmployee(employee);
  }

  async getDocument(employeeId: string, documentId: string, scope: ResolvedScope = COMPANY_SCOPE) {
    await this.dataScope.assertEmployeeInScope(scope, employeeId);
    const document = await this.prisma.employeeDocument.findFirst({
      where: { id: documentId, employeeId },
      include: { file: true }
    });

    if (!document || (document.file && document.file.status !== "ready")) {
      throw new NotFoundException(`Document ${documentId} was not found`);
    }

    return document;
  }

  // Links a file uploaded through /files (purpose employee_document, owner = this employee) to a
  // profile field. The bytes never pass through this API (docs/design/file-storage.md §3).
  async attachDocument(employeeId: string, dto: AttachEmployeeDocumentDto, actorId: string | undefined, scope: ResolvedScope) {
    await this.dataScope.assertEmployeeInScope(scope, employeeId);
    const file = await this.prisma.storedFile.findUnique({ where: { id: dto.fileId }, include: { employeeDocument: true } });

    if (!file || file.status !== "ready" || file.purpose !== "employee_document" || file.ownerType !== "Employee" || file.ownerId !== employeeId) {
      throw new BadRequestException("File is not an uploaded document of this employee");
    }
    if (file.employeeDocument) {
      throw new ConflictException("File is already attached");
    }

    const document = await this.prisma.$transaction(async (tx) => {
      if(dto.fieldName.startsWith("onboarding")){
        await tx.$queryRaw`SELECT pg_advisory_xact_lock_shared(46281226)::text`;
        const match=receiptKey.exec(dto.fieldName);
        const item=match?.[1]==="File"&&await tx.employeeReceipt.findFirst({where:{code:Number(match[2]),active:true,attachment:true}});
        if(!item)throw new BadRequestException("Thủ tục không hỗ trợ đính kèm.");
        const [row]=await tx.$queryRaw<{profileData:Prisma.JsonObject}[]>`SELECT "profileData" FROM "Employee" WHERE "id"=${employeeId} FOR UPDATE`;
        if(row?.profileData?.["onboardingItem"+item.code]!==true)throw new BadRequestException("Hãy đánh dấu đã nhận trước khi tải tệp.");
        await tx.employee.update({where:{id:employeeId},data:{profileData:{...row.profileData,[dto.fieldName]:file.id} as Prisma.InputJsonObject}});
      }
      const created = await tx.employeeDocument.create({
        data: { employeeId, fieldName: dto.fieldName, fileName: file.fileName, mimeType: file.mimeType, size: file.size, fileId: file.id },
        select: { id: true, fieldName: true, fileName: true, mimeType: true, size: true, createdAt: true }
      });
      await tx.auditLog.create({
        data: {
          ...this.audit.contextFields(),
          actorId,
          action: "employee.document.attach",
          entityType: "Employee",
          entityId: employeeId,
          afterValue: this.toAuditJson({ document: created, fileId: file.id })
        }
      });
      return created;
    });

    return document;
  }

  async removeDocument(employeeId: string, documentId: string, actorId: string | undefined, scope: ResolvedScope) {
    const document = await this.getDocument(employeeId, documentId, scope);

    if (document.file) {
      await this.storage.delete(document.file.objectKey);
    }

    await this.prisma.$transaction(async (tx) => {
      if(document.fileId)await tx.$executeRaw`
        UPDATE "Employee" SET "profileData" = "profileData" - ARRAY(
          SELECT key FROM jsonb_each("profileData")
          WHERE key ~ '^onboardingFile[0-9]+$' AND value=to_jsonb(${document.fileId}::text)
        ), "updatedAt"=NOW()
        WHERE id=${employeeId} AND jsonb_typeof("profileData")='object' AND EXISTS (
          SELECT 1 FROM jsonb_each(CASE WHEN jsonb_typeof("profileData")='object' THEN "profileData" ELSE '{}'::jsonb END)
          WHERE key ~ '^onboardingFile[0-9]+$' AND value=to_jsonb(${document.fileId}::text)
        )`;
      await tx.employeeDocument.delete({ where: { id: document.id } });
      if (document.file) {
        await tx.storedFile.update({ where: { id: document.file.id }, data: { status: "deleted", deletedAt: new Date() } });
      }
      await tx.auditLog.create({
        data: {
          ...this.audit.contextFields(),
          actorId,
          action: "employee.document.remove",
          entityType: "Employee",
          entityId: employeeId,
          beforeValue: this.toAuditJson({ id: document.id, fieldName: document.fieldName, fileName: document.fileName, fileId: document.fileId })
        }
      });
    });

    return { id: document.id, deleted: true };
  }

  downloadUrl(file: { objectKey: string; fileName: string; mimeType: string }, disposition: "inline" | "attachment" = "attachment") {
    return this.storage.presignDownload(file.objectKey, file.fileName, file.mimeType, disposition);
  }

  async create(dto: CreateEmployeeDto, actorId?: string, scope: ResolvedScope = COMPANY_SCOPE, user?: AuthenticatedUser) {
    this.assertDepartmentInScope(scope, dto.departmentId);
    await validateEmployeeAvatar(this.prisma, user, undefined, dto.avatarUrl);
    if (dto.records?.identityDocuments?.some(row => row.frontFileId || row.backFileId)
      || dto.records?.relatives?.some(row => row.frontFileId || row.backFileId)
      || dto.records?.qualifications?.some(row => row.attachmentFileId)) {
      throw new BadRequestException("Hãy tải tệp lên sau khi tạo hồ sơ để gắn đúng nhân sự.");
    }

    try {
      await validateEmployeeMinimumWageRegion(this.prisma,dto.minimumWageRegionId);
      await this.assertEmployeeDepartment(dto.departmentId);
      await this.assertEmployeeManager(dto.managerId, undefined);
      const jobCatalog = await this.resolveEmployeeJobCatalog(dto);
      if(dto.customFields){
        if(!user||!this.customFields)throw new ForbiddenException("Không được phép nhập trường tùy biến khi tạo hồ sơ.");
        // Validate before optional account provisioning and again under locks.
        await this.customFields.prepareCreation(user,dto.departmentId,dto.customFields);
      }
      // Personal numbers in profileData go to the encrypted record tables (Phase 4 task 6).
      const profileSplit = dto.profileData || dto.records ? splitFromRecords(dto.records, this.profileImport.split(dto.profileData ?? {})) : null;
      const provisionedAccount = dto.createAccount
        ? await this.provisionAccountIdentity(dto)
        : null;

      const created = await this.prisma.$transaction(async (tx) => {
        await lockEmployeeMinimumWageRegion(tx,dto.minimumWageRegionId);
        let userAccountId: string | undefined;

        if (dto.createAccount) {
          if (!dto.account?.email) {
            throw new BadRequestException("Account email is required when createAccount is enabled");
          }

          const accountStatus = dto.account.accountStatus ?? "pending_activation";
          const keycloakIdentity = dto.account.username?.trim() || dto.account.email;
          const requirePasswordChange = dto.account.requirePasswordChange ?? true;
          const account = await tx.userAccount.create({
            data: {
              keycloakUserId: provisionedAccount?.id ?? `local-${keycloakIdentity}`,
              username: provisionedAccount?.username ?? keycloakIdentity,
              email: dto.account.email,
              displayName: dto.fullName,
              roles: [dto.account.adminRole ?? "user"],
              adminRole: dto.account.adminRole ?? "user",
              accountStatus,
              permissionGroupId: dto.account.permissionGroupId,
              passwordResetRequired: requirePasswordChange,
              temporaryPasswordIssuedAt: dto.account.initialPassword ? new Date() : null,
              inviteEmailRequested: dto.account.sendInviteEmail ?? false,
              activatedAt: accountStatus === AccountLifecycleStatus.active ? new Date() : null
            }
          });

          userAccountId = account.id;

          await tx.auditLog.create({
            data: {
              ...this.audit.contextFields(),
              actorId,
              action: "account.create",
              entityType: "UserAccount",
              entityId: account.id,
              afterValue: this.toAuditJson(account)
            }
          });
        }

        let employee = await tx.employee.create({
          data: {
            code: dto.code,
            fullName: dto.fullName,
            title: jobCatalog.displayTitle,
            positionId: jobCatalog.positionId,
            jobTitleId: jobCatalog.jobTitleId,
            status: dto.status ?? "active",
            startDate: new Date(dto.startDate),
            officialStartDate: dto.officialStartDate ? new Date(dto.officialStartDate) : null,
            employeeType: dto.employeeType ?? null,
            avatarUrl: dto.avatarUrl ?? null,
            workEmail: dto.workEmail ?? null,
            workPhone: dto.workPhone ?? null,
            attendanceCode: dto.attendanceCode ?? dto.code,
            attendanceMode: dto.attendanceMode ?? null,
            payrollTemplate: dto.payrollTemplate ?? null,
            standardWorkdays: dto.standardWorkdays ?? null,
            wageAssignment:dto.minimumWageRegionId?{create:{regionId:dto.minimumWageRegionId}}:undefined,
            ...employeeSignatureColumns(dto),
            isDigitalContract:dto.isDigitalContract ?? (dto.profileData?.isDigitalContract === true),
            departmentId: dto.departmentId,
            managerId: dto.managerId,
            userAccountId
          },
          include: employeeInclude
        });

        if(dto.customFields)await this.customFields!.createValues(tx,user!,employee.id,dto.departmentId,dto.customFields);
        await this.customFields?.fillAutoFields(tx, [employee.id]);

        const imported = profileSplit ? await this.profileImport.apply(tx, employee, profileSplit) : null;
        if (imported) {
          await applyReceipts(tx,imported.profileData,imported.profileData);
          employee = await tx.employee.update({ where: { id: employee.id }, data: { profileData: imported.profileData as Prisma.InputJsonValue }, include: employeeInclude });
        }

        // CT-03: the contract of the form, typed from the catalog (code or id) and numbered by the contract policy.
        const contractType = dto.contract ? await tx.contractType.findFirst({ where: { OR: [{ code: dto.contract.type }, { id: dto.contract.type }] } }) : null;
        if (dto.contract && !contractType) throw new BadRequestException("Loại hợp đồng không tồn tại.");
        const contractStart = dto.contract?.startDate.slice(0, 10);
        const contractEnd = dto.contract ? (dto.contract.endDate?.slice(0, 10) ?? suggestEndDate(contractStart!, contractType!.durationMonths)) : null;
        const contract = dto.contract
          ? await tx.contract.create({
              data: {
                code: await contractNumber(tx, await directContractPolicy(tx), {
                  actorId: actorId ?? null, employeeId: employee.id, startDate: contractStart!, type: contractType
                }),
                employeeId: employee.id,
                type: contractType!.code,
                contractTypeId: contractType!.id,
                startDate: new Date(`${contractStart}T00:00:00.000Z`),
                endDate: contractEnd ? new Date(`${contractEnd}T00:00:00.000Z`) : null,
                status: "active",
                departmentId: dto.departmentId,
                positionId: jobCatalog.positionId,
                jobTitleId: jobCatalog.jobTitleId,
                createdById: actorId ?? null,
                // CT-09: the salary in force when the contract starts, printed on the contract.
                ...(await this.salaryProfiles.contractSnapshot(tx, dto.salaryProfiles ?? [], dto.contract.startDate.slice(0, 10)))
              }
            })
          : null;

        // HR-18: the history starts with the hire (and the contract of the form).
        await writeWorkHistory(tx, {
          employeeId: employee.id,
          kind: "hire",
          effectiveDate: dto.startDate.slice(0, 10),
          title: "Tiếp nhận nhân sự",
          after: { ...(await termsOf(tx, { departmentId: employee.departmentId, positionId: employee.positionId, jobTitleId: employee.jobTitleId, managerId: employee.managerId })) },
          sourceType: "profile",
          sourceId: employee.id,
          createdById: actorId ?? null
        });
        if (contract) {
          await writeWorkHistory(tx, {
            employeeId: employee.id,
            kind: "contract",
            effectiveDate: contractStart!,
            title: contractType!.name,
            after: { contract: { id: contract.id, code: contract.code, type: contractType!.name } },
            sourceType: "contract",
            sourceId: contract.id,
            createdById: actorId ?? null
          });
        }

        // PY-07: each salary group of the form becomes a salary profile row.
        const salaryRows = [];
        for (const group of dto.salaryProfiles ?? []) {
          salaryRows.push(
            await this.salaryProfiles.insert(tx, employee.id, {
              ...group,
              sourceType: contract ? "contract" : "manual",
              sourceId: contract?.id ?? null,
              createdById: actorId ?? null
            })
          );
        }

        await tx.auditLog.create({
          data: {
            ...this.audit.contextFields(),
            actorId,
            action: "employee.create",
            entityType: "Employee",
            entityId: employee.id,
            afterValue: this.toAuditJson({
              employee,
              records: imported ? { ...imported.counts, problems: imported.problems.length ? imported.problems : undefined } : undefined,
              // Which salary items from when, never the amounts.
              salaryProfiles: salaryRows.length ? salaryRows : undefined,
              auxiliary: {
                employeeType: dto.employeeType,
                officialStartDate: dto.officialStartDate,
                attendanceCode: dto.attendanceCode,
                attendanceMode: dto.attendanceMode,
                payrollTemplate: dto.payrollTemplate,
                standardWorkdays: dto.standardWorkdays,
                createdAccount: Boolean(userAccountId),
                requirePasswordChange: dto.account?.requirePasswordChange ?? true,
                sendInviteEmail: dto.account?.sendInviteEmail
              }
            })
          }
        });

        return { employee, userAccountId };
      });

      if (created.userAccountId) {
        await this.deliverInviteIfReady(created.userAccountId, actorId);
      }

      return this.findOne(created.employee.id);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("Employee code, attendance code, account username, or account email already exists");
      }

      throw error;
    }
  }

  async updateEmployee(id: string, dto: UpdateEmployeeDto, actorId?: string, scope: ResolvedScope = COMPANY_SCOPE, user?: AuthenticatedUser) {
    await this.dataScope.assertEmployeeInScope(scope, id);
    this.assertDepartmentInScope(scope, dto.departmentId);

    const before = await this.prisma.employee.findUnique({
      where: { id },
      include: employeeInclude
    });

    if (!before) {
      throw new NotFoundException(`Employee ${id} was not found`);
    }

    if (before.avatarUrl !== dto.avatarUrl) await validateEmployeeAvatar(this.prisma, user, id, dto.avatarUrl);

    if (dto.departmentId !== undefined) {
      await this.assertEmployeeDepartment(dto.departmentId);
    }

    if (dto.managerId !== undefined) {
      await this.assertEmployeeManager(dto.managerId, id);
    }

    if (dto.profileChanges !== undefined && dto.profileData !== undefined) {
      throw new BadRequestException("Không gửi đồng thời profileChanges và profileData.");
    }
    const profileChanges = dto.profileChanges === undefined ? undefined : parseEmployeeProfileChanges(dto.profileChanges);
    // Personal numbers are changed through /employees/:id/records, where they are encrypted.
    if (dto.profileData && hasMovableProfileData(dto.profileData, (value) => typeof value === "string" && value.startsWith("pii:"))) {
      throw new BadRequestException("profileData không được chứa số giấy tờ, ngân hàng, người thân, học vấn, kinh nghiệm hay lương; dùng API hồ sơ /employees/:id/records.");
    }

    await validateEmployeeMinimumWageRegion(this.prisma,dto.minimumWageRegionId,before.wageAssignment?.region.id);
    // An HR-04 or HR-35 edit must not regenerate a manually entered title from the
    // catalog or rewrite unchanged job links when the form echoes their IDs.
    const customOnly = dto.customFields && !Object.entries(dto).some(([key, value]) => key !== "customFields" && value !== undefined);
    const keepJob = dto.title === undefined
      && (dto.positionId === undefined || dto.positionId === before.positionId)
      && (dto.jobTitleId === undefined || dto.jobTitleId === before.jobTitleId);
    const jobCatalog = keepJob ? undefined : await this.resolveEmployeeJobCatalogForUpdate(before, dto);

    try {
      // HR-18: a change of department, position, title or manager is written to the work history.
      const employee = await this.prisma.$transaction(async (tx) => {
        const authorizeSalary = async () => {
          if (!user?.account || !(await this.salaryProfiles.access(user, id)).canManage ||
            (dto.departmentId && dto.departmentId !== before.departmentId &&
              !(await this.salaryProfiles.canManageDepartment(user, dto.departmentId)))) {
            throw new ForbiddenException("Cần quyền quản lý lương trong phạm vi để sửa hình thức lương.");
          }
        };
        const profileData = profileChanges
          ? await mergeEmployeeProfileChanges(tx, id, before.departmentId, profileChanges, this.dataScope, user, authorizeSalary)
          : dto.profileData === undefined ? undefined
          : await replaceEmployeeProfileData(tx, id, before.departmentId, dto.profileData, authorizeSalary);
        if (dto.customFields) {
          if (!user?.account || !this.customFields) throw new ForbiddenException("Không được phép sửa trường tùy biến.");
          await this.customFields.saveValues(user, id, dto.customFields, {
            tx, departmentId: before.departmentId, nextDepartmentId: dto.departmentId
          });
          if (customOnly) return before;
        }
        await lockEmployeeMinimumWageRegion(tx,dto.minimumWageRegionId,before.wageAssignment?.region.id,id);
        if(dto.minimumWageRegionId===null)await tx.employeeWageAssignment.deleteMany({where:{employeeId:id}});
        const updated = await tx.employee.update({
        where: { id },
        data: {
          code: dto.code,
          fullName: dto.fullName,
          title: jobCatalog?.displayTitle,
          positionId: jobCatalog?.positionId,
          jobTitleId: jobCatalog?.jobTitleId,
          status: dto.status,
          startDate: dto.startDate ? new Date(dto.startDate) : undefined,
          officialStartDate: dto.officialStartDate === undefined ? undefined : dto.officialStartDate ? new Date(dto.officialStartDate) : null,
          endDate: dto.endDate === undefined ? undefined : dto.endDate ? new Date(dto.endDate) : null,
          employeeType: dto.employeeType,
          avatarUrl: dto.avatarUrl,
          workEmail: dto.workEmail,
          workPhone: dto.workPhone,
          attendanceCode: dto.attendanceCode,
          attendanceMode: dto.attendanceMode,
          payrollTemplate: dto.payrollTemplate,
          standardWorkdays: dto.standardWorkdays,
          wageAssignment:dto.minimumWageRegionId==null?undefined
            : {upsert:{create:{regionId:dto.minimumWageRegionId},update:{regionId:dto.minimumWageRegionId}}},
          ...employeeSignatureColumns(dto),
          isDigitalContract:dto.isDigitalContract,
          profileData,
          departmentId: dto.departmentId,
          managerId: dto.managerId
        },
        include: employeeInclude
      });
        if (updated.departmentId !== before.departmentId) await this.customFields?.fillAutoFields(tx, [id]);
        const attendanceEvent=attendanceTermsEvent(before,updated);
        if(attendanceEvent)await tx.employeeWorkHistory.create({data:{...attendanceEvent,
          employeeId:id,effectiveDate:companyDay(),sourceId:id,createdById:actorId??null}});
        await recordTermsChange(
          tx,
          id,
          { departmentId: before.departmentId, positionId: before.positionId, jobTitleId: before.jobTitleId, managerId: before.managerId },
          { departmentId: updated.departmentId, positionId: updated.positionId, jobTitleId: updated.jobTitleId, managerId: updated.managerId },
          { effectiveDate: companyDay().toISOString().slice(0, 10), sourceType: "profile", sourceId: id, createdById: actorId ?? null }
        );
        if (dto.customFields || profileChanges) {
          // Keep the audit in the same transaction. Record which personal fields
          // changed, without copying their contents into audit history.
          await tx.auditLog.create({
            data: {
              ...this.audit.contextFields(), actorId, action: "employee.update", entityType: "Employee", entityId: id,
              beforeValue: this.toAuditJson(profileChanges ? { ...before, profileData: undefined } : before),
              afterValue: this.toAuditJson(profileChanges ? { ...updated, profileData: { fields: Object.keys(profileChanges) } } : updated)
            }
          });
        }
        return updated;
      });

      if (!dto.customFields && !profileChanges) await this.writeEmployeeAudit("employee.update", "Employee", employee.id, before, employee, actorId);

      const result = this.resolveEmployee(employee);
      return profileChanges ? employeeEditProfile(result) : result;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("Employee code or attendance code already exists");
      }

      throw error;
    }
  }

  async updateEmployeeAccount(id: string, dto: LinkEmployeeAccountDto, actorId?: string, scope: ResolvedScope = COMPANY_SCOPE) {
    await this.dataScope.assertEmployeeInScope(scope, id);

    const before = await this.prisma.employee.findUnique({
      where: { id },
      include: employeeInclude
    });

    if (!before) {
      throw new NotFoundException(`Employee ${id} was not found`);
    }

    const accountId = dto.accountId ?? null;

    if (accountId) {
      const account = await this.prisma.userAccount.findUnique({
        where: { id: accountId },
        include: {
          employee: true
        }
      });

      if (!account) {
        throw new NotFoundException(`User account ${accountId} was not found`);
      }

      if (account.employee && account.employee.id !== id) {
        throw new ConflictException("This account is already linked to another employee");
      }
    }

    const employee = await this.prisma.employee.update({
      where: { id },
      data: {
        userAccountId: accountId
      },
      include: employeeInclude
    });

    await this.writeEmployeeAudit("employee.account.update", "Employee", employee.id, before, employee, actorId);

    return this.resolveEmployee(employee);
  }

  async findDepartments(includeArchived = false) {
    const departments = await this.prisma.department.findMany({
      where: includeArchived ? undefined : { status: DepartmentStatus.active },
      include: departmentInclude,
      orderBy: [{ status: "asc" }, { code: "asc" }]
    });

    // "Người đóng": the account of each closed department's latest archive entry.
    const closed = departments.filter(({ status }) => status === DepartmentStatus.archived).map(({ id }) => id);
    const closings = closed.length ? await this.prisma.auditLog.findMany({
      where: { entityType: "Department", action: "department.archive", entityId: { in: closed } },
      orderBy: { createdAt: "asc" },
      select: { entityId: true, actorAccount: { select: { displayName: true } }, employee: { select: { fullName: true } } }
    }) : [];
    const closers = new Map(closings.map(({ entityId, actorAccount, employee }) => [entityId, actorAccount?.displayName ?? employee?.fullName ?? null]));

    return Promise.all(departments.map(async (department) => ({
      ...await this.resolveDepartment(department),
      archivedByName: closers.get(department.id) ?? null
    })));
  }

  private async departmentSupervisors(ids?: string[]) {
    if (ids === undefined) return {};
    if (!Array.isArray(ids) || new Set(ids).size !== ids.length) {
      throw new BadRequestException("Danh sách giám sát không hợp lệ.");
    }
    const employees = ids.filter(id => !id.startsWith("@"));
    const extract = (prefix: string) => ids.filter(id => id.startsWith(prefix)).map(id => id.slice(prefix.length));
    const positions = new Set(extract("@position:"));
    const relative = extract("@positionRelative:");
    for (const token of relative) {
      const match = /^([^:]+):(department|branch|company|management)$/.exec(token);
      if (!match) throw new BadRequestException("Phạm vi vị trí giám sát không hợp lệ.");
      positions.add(match[1]);
    }
    const directCount = extract("@position:").length;
    if (employees.length + directCount + relative.length + extract("@permission:").length !== ids.length)
      throw new BadRequestException("Loại giám sát không hợp lệ.");
    const groups = extract("@permission:");
    const counts = await Promise.all([
      employees.length ? this.prisma.employee.count({where:{id:{in:employees},status:"active"}}) : 0,
      positions.size ? this.prisma.jobPosition.count({where:{id:{in:[...positions]},status:"active",archivedAt:null}}) : 0,
      groups.length ? this.prisma.permissionGroup.count({where:{id:{in:groups},status:"active",archivedAt:null}}) : 0
    ]);
    if (counts[0] !== employees.length || counts[1] !== positions.size || counts[2] !== groups.length) {
      throw new BadRequestException("Chỉ chọn nhân sự, vị trí hoặc nhóm người dùng đang hoạt động.");
    }
    return { supervisorIds: ids, supervisorsConfigured: true };
  }

  private async assertDepartmentCatalogs(dto: { businessUnit?: string | null; departmentType?: string | null }) {
    for (const [kind, label] of [["businessUnit", "Khối nghiệp vụ"], ["departmentType", "Loại phòng ban"]] as const) {
      const id = dto[kind];
      if (id && !await this.prisma.departmentCatalog.findFirst({ where: { id, kind }, select: { id: true } }))
        throw new BadRequestException(`${label} không còn tồn tại.`);
    }
  }

  async createDepartment(dto: CreateDepartmentDto, actorId?: string) {
    await this.assertDepartmentCatalogs(dto);
    await this.assertDepartmentParent(dto.parentId);
    await this.assertDepartmentHead(dto.headId);
    const supervision = await this.departmentSupervisors(dto.supervisorIds);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = dto.code?.trim() || await this.generateDepartmentCode();

      try {
        const department = await this.prisma.department.create({
          data: {
            code,
            name: dto.name,
            parentId: dto.parentId ?? null,
            headId: dto.headId ?? null,
            ...supervision,
            permissionStructure: dto.permissionStructure ?? "department",
            departmentType: dto.departmentType || null,
            businessUnit: dto.businessUnit || null,
            description: dto.description ?? null,
            isManagementUnit: dto.isManagementUnit ?? false
          },
          include: departmentInclude
        });

        await this.writeEmployeeAudit("department.create", "Department", department.id, null, department, actorId);

        return this.resolveDepartment(department);
      } catch (error) {
        if (this.isUniqueConstraintError(error, "code")) {
          if (dto.code?.trim()) throw new ConflictException("Mã phòng ban đã tồn tại.");
          continue;
        }

        if (this.isUniqueConstraintError(error)) {
          throw new ConflictException(`Department "${dto.name}" already exists`);
        }

        throw error;
      }
    }

    throw new ConflictException("Could not generate a unique department code");
  }

  async updateDepartment(id: string, dto: UpdateDepartmentDto, actorId?: string) {
    const before = await this.prisma.department.findUnique({
      where: { id },
      include: departmentInclude
    });

    if (!before) {
      throw new NotFoundException(`Department ${id} was not found`);
    }

    if (before.status === DepartmentStatus.archived) {
      throw new ConflictException("Archived departments cannot be updated");
    }

    if (dto.code !== undefined && !dto.code?.trim()) throw new BadRequestException("Mã phòng ban không hợp lệ.");
    if (dto.parentId !== undefined) {
      await this.assertDepartmentParent(dto.parentId, id);
    }

    if (dto.headId !== undefined) {
      await this.assertDepartmentHead(dto.headId);
    }

    await this.assertDepartmentCatalogs(dto);
    try {
      const department = await this.prisma.department.update({
        where: { id },
        data: {
          code: dto.code?.trim(),
          name: dto.name,
          parentId: dto.parentId,
          headId: dto.headId,
          ...await this.departmentSupervisors(dto.supervisorIds),
          permissionStructure: dto.permissionStructure,
          departmentType: dto.departmentType === "" ? null : dto.departmentType,
          businessUnit: dto.businessUnit === "" ? null : dto.businessUnit,
          description: dto.description,
          isManagementUnit: dto.isManagementUnit
        },
        include: departmentInclude
      });

      await this.writeEmployeeAudit("department.update", "Department", department.id, before, department, actorId);

      return this.resolveDepartment(department);
    } catch (error) {
      if (this.isUniqueConstraintError(error, "code")) throw new ConflictException("Mã phòng ban đã tồn tại.");
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException(`Department "${dto.name}" already exists`);
      }

      throw error;
    }
  }

  async archiveDepartment(id: string, actorId?: string) {
    const before = await this.prisma.department.findUnique({
      where: { id },
      include: departmentInclude
    });

    if (!before) {
      throw new NotFoundException(`Department ${id} was not found`);
    }

    if (before.status === DepartmentStatus.archived) {
      return this.resolveDepartment(before);
    }

    if (before._count.employees > 0 || before._count.children > 0) {
      throw new ConflictException("Move employees and child departments before archiving this department");
    }

    const department = await this.prisma.department.update({
      where: { id },
      data: {
        status: DepartmentStatus.archived,
        archivedAt: new Date()
      },
      include: departmentInclude
    });

    await this.writeEmployeeAudit("department.archive", "Department", department.id, before, department, actorId);

    return this.resolveDepartment(department);
  }

  async restoreDepartment(id: string, actorId?: string) {
    const before = await this.prisma.department.findUnique({
      where: { id },
      include: departmentInclude
    });

    if (!before) {
      throw new NotFoundException(`Department ${id} was not found`);
    }

    if (before.status === DepartmentStatus.active) {
      return this.resolveDepartment(before);
    }

    if (before.parentId) {
      const parent = await this.prisma.department.findUnique({
        where: { id: before.parentId },
        select: { status: true }
      });

      if (parent?.status === DepartmentStatus.archived) {
        throw new ConflictException("Restore the parent department before restoring this department");
      }
    }

    const department = await this.prisma.department.update({
      where: { id },
      data: {
        status: DepartmentStatus.active,
        archivedAt: null
      },
      include: departmentInclude
    });

    await this.writeEmployeeAudit("department.restore", "Department", department.id, before, department, actorId);

    return this.resolveDepartment(department);
  }

  async deleteDepartment(id: string, actorId?: string) {
    const before = await this.prisma.department.findUnique({
      where: { id },
      include: departmentInclude
    });

    if (!before) {
      throw new NotFoundException(`Department ${id} was not found`);
    }

    if (before.status !== DepartmentStatus.archived) {
      throw new ConflictException("Archive the department before permanently deleting it");
    }

    if (before._count.employees > 0 || before._count.children > 0) {
      throw new ConflictException("Move employees and child departments before deleting this department");
    }

    await this.prisma.department.delete({ where: { id } });
    await this.writeEmployeeAudit("department.delete", "Department", id, before, null, actorId);

    return { id, deleted: true };
  }

  async findJobPositions(includeArchived = false) {
    const positions = await this.prisma.jobPosition.findMany({
      where: includeArchived ? undefined : { status: JobCatalogStatus.active },
      include: {
        _count: {
          select: {
            employees: true
          }
        }
      },
      orderBy: [{ status: "asc" }, { name: "asc" }]
    });

    return positions.map(({ _count, ...position }) => ({
      ...position,
      employeeCount: _count.employees
    }));
  }

  async createJobPosition(dto: CreateJobPositionDto, actorId?: string) {
    try {
      const position = await this.prisma.jobPosition.create({
        data: {
          code: dto.code,
          name: dto.name,
          family: dto.family ?? null,
          description: dto.description ?? null
        },
        include: {
          _count: {
            select: {
              employees: true
            }
          }
        }
      });

      await this.writeEmployeeAudit("job_position.create", "JobPosition", position.id, null, position, actorId);

      const { _count, ...positionData } = position;
      return { ...positionData, employeeCount: _count.employees };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("Position code or name already exists");
      }

      throw error;
    }
  }

  async updateJobPosition(id: string, dto: UpdateJobPositionDto, actorId?: string) {
    const before = await this.prisma.jobPosition.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            employees: true
          }
        }
      }
    });

    if (!before) {
      throw new NotFoundException(`Job position ${id} was not found`);
    }

    if (before.status === JobCatalogStatus.archived) {
      throw new ConflictException("Archived positions cannot be updated");
    }

    try {
      const position = await this.prisma.jobPosition.update({
        where: { id },
        data: {
          code: dto.code,
          name: dto.name,
          family: dto.family,
          description: dto.description
        },
        include: {
          _count: {
            select: {
              employees: true
            }
          }
        }
      });

      await this.writeEmployeeAudit("job_position.update", "JobPosition", position.id, before, position, actorId);

      const { _count, ...positionData } = position;
      return { ...positionData, employeeCount: _count.employees };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("Position code or name already exists");
      }

      throw error;
    }
  }

  async archiveJobPosition(id: string, actorId?: string) {
    const before = await this.prisma.jobPosition.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            employees: true
          }
        }
      }
    });

    if (!before) {
      throw new NotFoundException(`Job position ${id} was not found`);
    }

    if (before.status === JobCatalogStatus.archived) {
      const { _count, ...positionData } = before;
      return { ...positionData, employeeCount: _count.employees };
    }

    if (before._count.employees > 0) {
      throw new ConflictException("Move employees out of this position before archiving it");
    }

    const position = await this.prisma.jobPosition.update({
      where: { id },
      data: {
        status: JobCatalogStatus.archived,
        archivedAt: new Date()
      },
      include: {
        _count: {
          select: {
            employees: true
          }
        }
      }
    });

    await this.writeEmployeeAudit("job_position.archive", "JobPosition", position.id, before, position, actorId);

    const { _count, ...positionData } = position;
    return { ...positionData, employeeCount: _count.employees };
  }

  async restoreJobPosition(id: string, actorId?: string) {
    const before = await this.prisma.jobPosition.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            employees: true
          }
        }
      }
    });

    if (!before) {
      throw new NotFoundException(`Job position ${id} was not found`);
    }

    if (before.status === JobCatalogStatus.active) {
      const { _count, ...positionData } = before;
      return { ...positionData, employeeCount: _count.employees };
    }

    const position = await this.prisma.jobPosition.update({
      where: { id },
      data: {
        status: JobCatalogStatus.active,
        archivedAt: null
      },
      include: {
        _count: {
          select: {
            employees: true
          }
        }
      }
    });

    await this.writeEmployeeAudit("job_position.restore", "JobPosition", position.id, before, position, actorId);

    const { _count, ...positionData } = position;
    return { ...positionData, employeeCount: _count.employees };
  }

  async deleteJobPosition(id: string, actorId?: string) {
    const position = await this.prisma.jobPosition.findUnique({
      where: { id },
      include: { _count: { select: { employees: true } } }
    });

    if (!position) throw new NotFoundException(`Job position ${id} was not found`);
    if (position._count.employees > 0) {
      throw new ConflictException("Job position is still assigned to employees");
    }

    await this.prisma.jobPosition.delete({ where: { id } });
    await this.writeEmployeeAudit("job_position.delete", "JobPosition", id, position, null, actorId);
    return { id, deleted: true };
  }

  async findJobLevels(includeArchived = false) {
    return this.prisma.jobLevel.findMany({
      where: includeArchived ? undefined : { status: JobCatalogStatus.active },
      orderBy: [{ status: "asc" }, { sortOrder: "asc" }, { name: "asc" }]
    });
  }

  async createJobLevel(dto: CreateJobLevelDto, actorId?: string) {
    try {
      const level = await this.prisma.jobLevel.create({
        data: {
          name: dto.name,
          description: dto.description ?? null,
          sortOrder: dto.sortOrder ?? 0
        }
      });

      await this.writeEmployeeAudit("job_level.create", "JobLevel", level.id, null, level, actorId);
      return level;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("Job level name already exists");
      }

      throw error;
    }
  }

  // HR-12
  async updateJobLevel(id: string, dto: UpdateJobLevelDto, actorId?: string) {
    const before = await this.prisma.jobLevel.findUnique({ where: { id } });
    if (!before) throw new NotFoundException(`Job level ${id} was not found`);
    try {
      const level = await this.prisma.jobLevel.update({
        where: { id },
        data: { name: dto.name, description: dto.description, sortOrder: dto.sortOrder, ...archiveFields(dto.status) }
      });
      await this.writeEmployeeAudit("job_level.update", "JobLevel", id, before, level, actorId);
      return level;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new ConflictException("Job level name already exists");
      throw error;
    }
  }

  async deleteJobLevel(id: string, actorId?: string) {
    const level = await this.prisma.jobLevel.findUnique({ where: { id } });
    if (!level) throw new NotFoundException(`Job level ${id} was not found`);

    await this.prisma.jobLevel.delete({ where: { id } });
    await this.writeEmployeeAudit("job_level.delete", "JobLevel", id, level, null, actorId);
    return { id, deleted: true };
  }

  async findWorkplaces(includeArchived = false) {
    return this.prisma.workplace.findMany({
      where: includeArchived ? undefined : { status: JobCatalogStatus.active },
      include: {
        department: {
          select: { id: true, name: true }
        }
      },
      orderBy: [{ status: "asc" }, { name: "asc" }]
    });
  }

  async createWorkplace(dto: CreateWorkplaceDto, actorId?: string) {
    try {
      const workplace = await this.prisma.workplace.create({
        data: {
          name: dto.name,
          addressLine: dto.addressLine ?? null,
          administrativeArea: dto.administrativeArea ?? null,
          departmentId: dto.departmentId ?? null,
          description: dto.description ?? null
        },
        include: {
          department: {
            select: { id: true, name: true }
          }
        }
      });

      await this.writeEmployeeAudit("workplace.create", "Workplace", workplace.id, null, workplace, actorId);
      return workplace;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("Workplace name already exists");
      }

      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
        throw new BadRequestException("The selected department does not exist");
      }

      throw error;
    }
  }

  // HR-13
  async updateWorkplace(id: string, dto: UpdateWorkplaceDto, actorId?: string) {
    const before = await this.prisma.workplace.findUnique({ where: { id }, include: { department: { select: { id: true, name: true } } } });
    if (!before) throw new NotFoundException(`Workplace ${id} was not found`);
    try {
      const workplace = await this.prisma.workplace.update({
        where: { id },
        data: {
          name: dto.name,
          addressLine: dto.addressLine,
          administrativeArea: dto.administrativeArea,
          departmentId: dto.departmentId,
          description: dto.description,
          ...archiveFields(dto.status)
        },
        include: { department: { select: { id: true, name: true } } }
      });
      await this.writeEmployeeAudit("workplace.update", "Workplace", id, before, workplace, actorId);
      return workplace;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new ConflictException("Workplace name already exists");
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") throw new BadRequestException("The selected department does not exist");
      throw error;
    }
  }

  async deleteWorkplace(id: string, actorId?: string) {
    const workplace = await this.prisma.workplace.findUnique({
      where: { id },
      include: { department: { select: { id: true, name: true } } }
    });
    if (!workplace) throw new NotFoundException(`Workplace ${id} was not found`);

    await this.prisma.workplace.delete({ where: { id } });
    await this.writeEmployeeAudit("workplace.delete", "Workplace", id, workplace, null, actorId);
    return { id, deleted: true };
  }

  async findInternalPenalties(includeArchived = false) {
    return this.prisma.internalPenalty.findMany({
      where: includeArchived ? undefined : { status: JobCatalogStatus.active },
      include: {
        createdBy: {
          select: { id: true, fullName: true, avatarUrl: true }
        }
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }]
    });
  }

  async createInternalPenalty(dto: CreateInternalPenaltyDto, actorId?: string) {
    const penalty = await this.prisma.internalPenalty.create({
      data: {
        violation: dto.violation,
        amount: dto.amount,
        description: dto.description ?? null,
        createdById: actorId ?? null
      },
      include: {
        createdBy: {
          select: { id: true, fullName: true, avatarUrl: true }
        }
      }
    });

    await this.writeEmployeeAudit(
      "internal_penalty.create",
      "InternalPenalty",
      penalty.id,
      null,
      penalty,
      actorId
    );
    return penalty;
  }

  // HR-14
  async updateInternalPenalty(id: string, dto: UpdateInternalPenaltyDto, actorId?: string) {
    const include = { createdBy: { select: { id: true, fullName: true, avatarUrl: true } } };
    const before = await this.prisma.internalPenalty.findUnique({ where: { id }, include });
    if (!before) throw new NotFoundException(`Internal penalty ${id} was not found`);
    const penalty = await this.prisma.internalPenalty.update({
      where: { id },
      data: { violation: dto.violation, amount: dto.amount, description: dto.description, ...archiveFields(dto.status) },
      include
    });
    await this.writeEmployeeAudit("internal_penalty.update", "InternalPenalty", id, before, penalty, actorId);
    return penalty;
  }

  async deleteInternalPenalty(id: string, actorId?: string) {
    const penalty = await this.prisma.internalPenalty.findUnique({
      where: { id },
      include: {
        createdBy: {
          select: { id: true, fullName: true, avatarUrl: true }
        }
      }
    });

    if (!penalty) {
      throw new NotFoundException(`Internal penalty ${id} was not found`);
    }

    await this.prisma.internalPenalty.delete({ where: { id } });
    await this.writeEmployeeAudit(
      "internal_penalty.delete",
      "InternalPenalty",
      id,
      penalty,
      null,
      actorId
    );

    return { id, deleted: true };
  }

  async findWelfareBenefits(includeArchived = false) {
    return this.prisma.welfareBenefit.findMany({
      where: includeArchived ? undefined : { status: JobCatalogStatus.active },
      include: {
        createdBy: {
          select: { id: true, fullName: true, avatarUrl: true }
        }
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }]
    });
  }

  async createWelfareBenefit(dto: CreateWelfareBenefitDto, actorId?: string) {
    const benefit = await this.prisma.welfareBenefit.create({
      data: {
        name: dto.name,
        amount: dto.amount,
        description: dto.description ?? null,
        createdById: actorId ?? null
      },
      include: {
        createdBy: {
          select: { id: true, fullName: true, avatarUrl: true }
        }
      }
    });

    await this.writeEmployeeAudit(
      "welfare_benefit.create",
      "WelfareBenefit",
      benefit.id,
      null,
      benefit,
      actorId
    );
    return benefit;
  }

  // HR-15
  async updateWelfareBenefit(id: string, dto: UpdateWelfareBenefitDto, actorId?: string) {
    const include = { createdBy: { select: { id: true, fullName: true, avatarUrl: true } } };
    const before = await this.prisma.welfareBenefit.findUnique({ where: { id }, include });
    if (!before) throw new NotFoundException(`Welfare benefit ${id} was not found`);
    const benefit = await this.prisma.welfareBenefit.update({
      where: { id },
      data: { name: dto.name, amount: dto.amount, description: dto.description, ...archiveFields(dto.status) },
      include
    });
    await this.writeEmployeeAudit("welfare_benefit.update", "WelfareBenefit", id, before, benefit, actorId);
    return benefit;
  }

  async deleteWelfareBenefit(id: string, actorId?: string) {
    const benefit = await this.prisma.welfareBenefit.findUnique({
      where: { id },
      include: {
        createdBy: {
          select: { id: true, fullName: true, avatarUrl: true }
        }
      }
    });

    if (!benefit) {
      throw new NotFoundException(`Welfare benefit ${id} was not found`);
    }

    await this.prisma.welfareBenefit.delete({ where: { id } });
    await this.writeEmployeeAudit(
      "welfare_benefit.delete",
      "WelfareBenefit",
      id,
      benefit,
      null,
      actorId
    );

    return { id, deleted: true };
  }

  async findWelfarePackages(includeArchived = false) {
    return this.prisma.welfarePackage.findMany({
      where: includeArchived ? undefined : { status: JobCatalogStatus.active },
      include: {
        createdBy: { select: { id: true, fullName: true, avatarUrl: true } },
        position: { select: { id: true, name: true } },
        jobTitle: { select: { id: true, name: true } },
        jobLevel: { select: { id: true, name: true } },
        items: {
          include: { benefit: { select: { id: true, name: true } } },
          orderBy: { createdAt: "asc" }
        }
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }]
    });
  }

  async createWelfarePackage(dto: CreateWelfarePackageDto, actorId?: string) {
    const startDate = dto.startDate ? new Date(dto.startDate) : null;
    const endDate = dto.endDate ? new Date(dto.endDate) : null;
    if (startDate && endDate && endDate < startDate) {
      throw new BadRequestException("End date must not be earlier than start date");
    }

    try {
      const welfarePackage = await this.prisma.welfarePackage.create({
        data: {
          name: dto.name,
          startDate,
          endDate,
          positionId: dto.positionId ?? null,
          jobTitleId: dto.jobTitleId ?? null,
          jobLevelId: dto.jobLevelId ?? null,
          description: dto.description ?? null,
          createdById: actorId ?? null,
          items: {
            create: dto.items.map((item) => ({
              benefitId: item.benefitId ?? null,
              amount: item.amount,
              paymentMethod: item.paymentMethod ?? null
            }))
          }
        },
        include: {
          createdBy: { select: { id: true, fullName: true, avatarUrl: true } },
          position: { select: { id: true, name: true } },
          jobTitle: { select: { id: true, name: true } },
          jobLevel: { select: { id: true, name: true } },
          items: { include: { benefit: { select: { id: true, name: true } } } }
        }
      });

      await this.writeEmployeeAudit(
        "welfare_package.create",
        "WelfarePackage",
        welfarePackage.id,
        null,
        welfarePackage,
        actorId
      );
      return welfarePackage;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
        throw new BadRequestException("A selected catalog item does not exist");
      }
      throw error;
    }
  }

  // HR-16. Items given replace the package's items, in one transaction.
  async updateWelfarePackage(id: string, dto: UpdateWelfarePackageDto, actorId?: string) {
    const include = {
      createdBy: { select: { id: true, fullName: true, avatarUrl: true } },
      position: { select: { id: true, name: true } },
      jobTitle: { select: { id: true, name: true } },
      jobLevel: { select: { id: true, name: true } },
      items: { include: { benefit: { select: { id: true, name: true } } }, orderBy: { createdAt: "asc" as const } }
    };
    const before = await this.prisma.welfarePackage.findUnique({ where: { id }, include });
    if (!before) throw new NotFoundException(`Welfare package ${id} was not found`);
    const startDate = dto.startDate === undefined ? before.startDate : dto.startDate ? new Date(dto.startDate) : null;
    const endDate = dto.endDate === undefined ? before.endDate : dto.endDate ? new Date(dto.endDate) : null;
    if (startDate && endDate && endDate < startDate) throw new BadRequestException("End date must not be earlier than start date");

    try {
      const welfarePackage = await this.prisma.$transaction(async (tx) => {
        if (dto.items) await tx.welfarePackageItem.deleteMany({ where: { packageId: id } });
        return tx.welfarePackage.update({
          where: { id },
          data: {
            name: dto.name,
            startDate,
            endDate,
            positionId: dto.positionId,
            jobTitleId: dto.jobTitleId,
            jobLevelId: dto.jobLevelId,
            description: dto.description,
            ...archiveFields(dto.status),
            ...(dto.items
              ? { items: { create: dto.items.map((item) => ({ benefitId: item.benefitId ?? null, amount: item.amount, paymentMethod: item.paymentMethod ?? null })) } }
              : {})
          },
          include
        });
      });
      await this.writeEmployeeAudit("welfare_package.update", "WelfarePackage", id, before, welfarePackage, actorId);
      return welfarePackage;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") throw new BadRequestException("A selected catalog item does not exist");
      throw error;
    }
  }

  async deleteWelfarePackage(id: string, actorId?: string) {
    const welfarePackage = await this.prisma.welfarePackage.findUnique({
      where: { id },
      include: { items: true }
    });
    if (!welfarePackage) throw new NotFoundException(`Welfare package ${id} was not found`);

    await this.prisma.welfarePackage.delete({ where: { id } });
    await this.writeEmployeeAudit(
      "welfare_package.delete",
      "WelfarePackage",
      id,
      welfarePackage,
      null,
      actorId
    );
    return { id, deleted: true };
  }

  async findJobTitles(includeArchived = false) {
    const titles = await this.prisma.jobTitle.findMany({
      where: includeArchived ? undefined : { status: JobCatalogStatus.active },
      include: {
        level: true,
        _count: {
          select: {
            employees: true
          }
        }
      },
      orderBy: [{ status: "asc" }, { rank: "asc" }, { name: "asc" }]
    });

    return titles.map(({ _count, ...title }) => ({
      ...title,
      employeeCount: _count.employees
    }));
  }

  async createJobTitle(dto: CreateJobTitleDto, actorId?: string) {
    try {
      const title = await this.prisma.jobTitle.create({
        data: {
          code: dto.code,
          name: dto.name,
          rank: dto.rank ?? 0,
          levelId: dto.levelId ?? null,
          description: dto.description ?? null
        },
        include: {
          _count: {
            select: {
              employees: true
            }
          }
        }
      });

      await this.writeEmployeeAudit("job_title.create", "JobTitle", title.id, null, title, actorId);

      const { _count, ...titleData } = title;
      return { ...titleData, employeeCount: _count.employees };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("Job title code or name already exists");
      }

      throw error;
    }
  }

  async updateJobTitle(id: string, dto: UpdateJobTitleDto, actorId?: string) {
    const before = await this.prisma.jobTitle.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            employees: true
          }
        }
      }
    });

    if (!before) {
      throw new NotFoundException(`Job title ${id} was not found`);
    }

    if (before.status === JobCatalogStatus.archived) {
      throw new ConflictException("Archived job titles cannot be updated");
    }

    try {
      const title = await this.prisma.jobTitle.update({
        where: { id },
        data: {
          code: dto.code,
          name: dto.name,
          rank: dto.rank,
          levelId: dto.levelId,
          description: dto.description
        },
        include: {
          _count: {
            select: {
              employees: true
            }
          }
        }
      });

      await this.writeEmployeeAudit("job_title.update", "JobTitle", title.id, before, title, actorId);

      const { _count, ...titleData } = title;
      return { ...titleData, employeeCount: _count.employees };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("Job title code or name already exists");
      }

      throw error;
    }
  }

  async archiveJobTitle(id: string, actorId?: string) {
    const before = await this.prisma.jobTitle.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            employees: true
          }
        }
      }
    });

    if (!before) {
      throw new NotFoundException(`Job title ${id} was not found`);
    }

    if (before.status === JobCatalogStatus.archived) {
      const { _count, ...titleData } = before;
      return { ...titleData, employeeCount: _count.employees };
    }

    if (before._count.employees > 0) {
      throw new ConflictException("Move employees out of this job title before archiving it");
    }

    const title = await this.prisma.jobTitle.update({
      where: { id },
      data: {
        status: JobCatalogStatus.archived,
        archivedAt: new Date()
      },
      include: {
        _count: {
          select: {
            employees: true
          }
        }
      }
    });

    await this.writeEmployeeAudit("job_title.archive", "JobTitle", title.id, before, title, actorId);

    const { _count, ...titleData } = title;
    return { ...titleData, employeeCount: _count.employees };
  }

  async restoreJobTitle(id: string, actorId?: string) {
    const before = await this.prisma.jobTitle.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            employees: true
          }
        }
      }
    });

    if (!before) {
      throw new NotFoundException(`Job title ${id} was not found`);
    }

    if (before.status === JobCatalogStatus.active) {
      const { _count, ...titleData } = before;
      return { ...titleData, employeeCount: _count.employees };
    }

    const title = await this.prisma.jobTitle.update({
      where: { id },
      data: {
        status: JobCatalogStatus.active,
        archivedAt: null
      },
      include: {
        _count: {
          select: {
            employees: true
          }
        }
      }
    });

    await this.writeEmployeeAudit("job_title.restore", "JobTitle", title.id, before, title, actorId);

    const { _count, ...titleData } = title;
    return { ...titleData, employeeCount: _count.employees };
  }

  async deleteJobTitle(id: string, actorId?: string) {
    const title = await this.prisma.jobTitle.findUnique({
      where: { id },
      include: { _count: { select: { employees: true } } }
    });

    if (!title) throw new NotFoundException(`Job title ${id} was not found`);
    if (title._count.employees > 0) {
      throw new ConflictException("Job title is still assigned to employees");
    }

    await this.prisma.jobTitle.delete({ where: { id } });
    await this.writeEmployeeAudit("job_title.delete", "JobTitle", id, title, null, actorId);
    return { id, deleted: true };
  }

  async getOrgChart() {
    const departments = await this.prisma.department.findMany({
      where: { status: DepartmentStatus.active },
      include: {
        employees: {
          include: employeeInclude,
          orderBy: { fullName: "asc" }
        },
        _count: {
          select: {
            employees: true
          }
        }
      },
      orderBy: { name: "asc" }
    });
    const headIds = departments.map((department) => department.headId).filter((id): id is string => Boolean(id));
    const heads = await this.prisma.employee.findMany({
      where: { id: { in: headIds } },
      include: employeeInclude
    });
    const headsById = new Map(heads.map((employee) => [employee.id, this.resolveEmployee(employee)]));

    return departments.map((department) => ({
      ...department,
      headcount: department._count.employees,
      status: department.status,
      archivedAt: department.archivedAt,
      head: department.headId ? headsById.get(department.headId) ?? null : null,
      members: department.employees.map((employee) => this.resolveEmployee(employee))
    }));
  }

  private async resolveEmployeeJobCatalog(dto: CreateEmployeeDto) {
    const [position, jobTitle] = await Promise.all([
      dto.positionId
        ? this.prisma.jobPosition.findUnique({
            where: { id: dto.positionId },
            select: {
              id: true,
              name: true,
              status: true
            }
          })
        : null,
      dto.jobTitleId
        ? this.prisma.jobTitle.findUnique({
            where: { id: dto.jobTitleId },
            select: {
              id: true,
              name: true,
              status: true
            }
          })
        : null
    ]);

    if (dto.positionId && !position) {
      throw new NotFoundException(`Job position ${dto.positionId} was not found`);
    }

    if (dto.jobTitleId && !jobTitle) {
      throw new NotFoundException(`Job title ${dto.jobTitleId} was not found`);
    }

    if (position?.status === JobCatalogStatus.archived) {
      throw new ConflictException("Archived positions cannot be assigned to employees");
    }

    if (jobTitle?.status === JobCatalogStatus.archived) {
      throw new ConflictException("Archived job titles cannot be assigned to employees");
    }

    const explicitTitle = dto.title?.trim();
    const generatedTitle = [position?.name, jobTitle?.name].filter(Boolean).join(" - ");
    const displayTitle = explicitTitle || generatedTitle;

    if (!displayTitle) {
      throw new BadRequestException("Employee title or job catalog selection is required");
    }

    return {
      displayTitle,
      positionId: position?.id ?? null,
      jobTitleId: jobTitle?.id ?? null
    };
  }

  private async resolveEmployeeJobCatalogForUpdate(before: EmployeeWithDepartment, dto: UpdateEmployeeDto) {
    const nextPositionId = dto.positionId === undefined ? before.positionId : dto.positionId;
    const nextJobTitleId = dto.jobTitleId === undefined ? before.jobTitleId : dto.jobTitleId;
    const [position, jobTitle] = await Promise.all([
      nextPositionId
        ? this.prisma.jobPosition.findUnique({
            where: { id: nextPositionId },
            select: {
              id: true,
              name: true,
              status: true
            }
          })
        : null,
      nextJobTitleId
        ? this.prisma.jobTitle.findUnique({
            where: { id: nextJobTitleId },
            select: {
              id: true,
              name: true,
              status: true
            }
          })
        : null
    ]);

    if (nextPositionId && !position) {
      throw new NotFoundException(`Job position ${nextPositionId} was not found`);
    }

    if (nextJobTitleId && !jobTitle) {
      throw new NotFoundException(`Job title ${nextJobTitleId} was not found`);
    }

    if (position?.status === JobCatalogStatus.archived) {
      throw new ConflictException("Archived positions cannot be assigned to employees");
    }

    if (jobTitle?.status === JobCatalogStatus.archived) {
      throw new ConflictException("Archived job titles cannot be assigned to employees");
    }

    const explicitTitle = dto.title?.trim();
    const generatedTitle = [position?.name, jobTitle?.name].filter(Boolean).join(" - ");
    const displayTitle = explicitTitle || generatedTitle || before.title;

    if (!displayTitle) {
      throw new BadRequestException("Employee title or job catalog selection is required");
    }

    return {
      displayTitle,
      positionId: position?.id ?? null,
      jobTitleId: jobTitle?.id ?? null
    };
  }

  private async assertEmployeeDepartment(departmentId: string) {
    const department = await this.prisma.department.findUnique({
      where: { id: departmentId },
      select: {
        id: true,
        status: true
      }
    });

    if (!department) {
      throw new NotFoundException(`Department ${departmentId} was not found`);
    }

    if (department.status === DepartmentStatus.archived) {
      throw new ConflictException("Archived departments cannot be assigned to employees");
    }
  }

  private async assertEmployeeManager(managerId: string | null | undefined, currentEmployeeId?: string) {
    if (managerId === undefined || managerId === null) {
      return;
    }

    if (currentEmployeeId && managerId === currentEmployeeId) {
      throw new ConflictException("An employee cannot be their own manager");
    }

    const manager = await this.prisma.employee.findUnique({
      where: { id: managerId },
      select: {
        id: true,
        managerId: true,
        status: true
      }
    });

    if (!manager) {
      throw new NotFoundException(`Manager ${managerId} was not found`);
    }

    if (manager.status !== "active") {
      throw new ConflictException("Only active employees can be assigned as direct manager");
    }

    if (!currentEmployeeId) {
      return;
    }

    let nextManagerId = manager.managerId;

    while (nextManagerId) {
      if (nextManagerId === currentEmployeeId) {
        throw new ConflictException("Manager assignment would create a reporting cycle");
      }

      const nextManager = await this.prisma.employee.findUnique({
        where: { id: nextManagerId },
        select: {
          managerId: true
        }
      });

      nextManagerId = nextManager?.managerId ?? null;
    }
  }

  private async resolveDepartment(department: DepartmentWithCounts) {
    const head = department.headId
      ? await this.prisma.employee.findUnique({
          where: { id: department.headId },
          select: {
            id: true,
            code: true,
            fullName: true,
            title: true
          }
        })
      : null;

    const { _count, ...departmentData } = department;

    return {
      ...departmentData,
      parentName: department.parent?.name ?? null,
      head: head
        ? {
            id: head.id,
            code: head.code,
            name: head.fullName,
            title: head.title
          }
        : null,
      headcount: _count.employees,
      childCount: _count.children
    };
  }

  private async generateDepartmentCode() {
    const departments = await this.prisma.department.findMany({
      select: {
        code: true
      },
      where: {
        code: {
          startsWith: "DEP-"
        }
      }
    });
    const maxCodeNumber = departments.reduce((max, department) => {
      const match = /^DEP-(\d+)$/i.exec(department.code);
      return match ? Math.max(max, Number(match[1])) : max;
    }, 0);

    return `DEP-${String(maxCodeNumber + 1).padStart(3, "0")}`;
  }

  private isUniqueConstraintError(error: unknown, field?: string) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
      return false;
    }

    if (!field) {
      return true;
    }

    const target = error.meta?.target;

    if (Array.isArray(target)) {
      return target.includes(field);
    }

    return typeof target === "string" ? target.includes(field) : false;
  }

  private async assertDepartmentParent(parentId: string | null | undefined, currentDepartmentId?: string) {
    if (parentId === undefined || parentId === null) {
      return;
    }

    if (currentDepartmentId && parentId === currentDepartmentId) {
      throw new ConflictException("A department cannot be its own parent");
    }

    const parent = await this.prisma.department.findUnique({
      where: { id: parentId },
      select: {
        id: true,
        status: true
      }
    });

    if (!parent) {
      throw new NotFoundException(`Parent department ${parentId} was not found`);
    }

    if (parent.status === DepartmentStatus.archived) {
      throw new ConflictException("Archived departments cannot be used as parent departments");
    }

    if (currentDepartmentId && (await this.isDepartmentDescendant(parentId, currentDepartmentId))) {
      throw new ConflictException("A department cannot be moved under one of its child departments");
    }
  }

  private async isDepartmentDescendant(candidateId: string, ancestorId: string) {
    let current = await this.prisma.department.findUnique({
      where: { id: candidateId },
      select: {
        parentId: true
      }
    });

    while (current?.parentId) {
      if (current.parentId === ancestorId) {
        return true;
      }

      current = await this.prisma.department.findUnique({
        where: { id: current.parentId },
        select: {
          parentId: true
        }
      });
    }

    return false;
  }

  private async assertDepartmentHead(headId: string | null | undefined) {
    if (headId === undefined || headId === null) {
      return;
    }

    const head = await this.prisma.employee.findUnique({
      where: { id: headId },
      select: {
        id: true,
        status: true
      }
    });

    if (!head) {
      throw new NotFoundException(`Department head ${headId} was not found`);
    }

    if (head.status !== "active") {
      throw new ConflictException("Only active employees can be assigned as department head");
    }
  }

  private async writeEmployeeAudit(
    action: string,
    entityType: string,
    entityId: string,
    beforeValue: unknown,
    afterValue: unknown,
    actorId?: string
  ) {
    await this.prisma.auditLog.create({
      data: {
        ...this.audit.contextFields(),
        actorId,
        action,
        entityType,
        entityId,
        beforeValue: beforeValue === null ? undefined : this.toAuditJson(beforeValue),
        afterValue: afterValue === null ? undefined : this.toAuditJson(afterValue)
      }
    });
  }

  private resolveEmployee(employee: EmployeeWithDepartment) {
    const receiptFiles=Object.entries(employee.profileData??{}).filter(([key])=>/^onboardingFile[0-9]+$/.test(key));
    const documents=employee.documents?.map(({fileId,...doc})=>{
      const receiptFields=fileId?receiptFiles.filter(([,value])=>value===fileId).map(([key])=>key):[];
      return receiptFields.length?{...doc,receiptFields}:doc;
    });
    return {
      ...redactDeep({...employee,documents}),
      isDigitalContract: employee.isDigitalContract??(employee.profileData as {isDigitalContract?:unknown}|null)?.isDigitalContract===true,
      wageAssignment:undefined,
      minimumWageRegionId:employee.wageAssignment?.region.id??null,
      minimumWageRegion:employee.wageAssignment?.region??null,
      name: employee.fullName,
      employmentStatus:employmentSnapshot(employee,companyDay().toISOString().slice(0,10)),
      employmentEvents:undefined,employmentState:undefined,terminations:undefined,
      labels: (employee.labelAssignments??[]).map(assignment=>assignment.label),
      labelAssignments: undefined,
      department: employee.department.name,
      departmentCode: employee.department.code,
      positionName: employee.position?.name ?? null,
      jobTitleName: employee.jobTitle?.name ?? null,
      managerName: employee.manager?.fullName ?? null,
      managerCode: employee.manager?.code ?? null,
      accountId: employee.userAccount?.id ?? null,
      accountUsername: employee.userAccount?.username ?? null,
      accountEmail: employee.userAccount?.email ?? null,
      accountStatus: employee.userAccount?.accountStatus ?? null,
      accountDisplayName: employee.userAccount?.displayName ?? null,
      accountRole: employee.userAccount?.adminRole ?? null,
      accountCreatedAt: employee.userAccount?.createdAt ?? null,
      permissionGroupId: employee.userAccount?.permissionGroupId ?? null,
      currentContract: employee.contracts[0] ?? null
    };
  }

  private toAuditJson(value: unknown) {
    return JSON.parse(JSON.stringify(redactDeep(value))) as Prisma.InputJsonValue;
  }

  private async provisionAccountIdentity(dto: CreateEmployeeDto) {
    if (!dto.account?.email) {
      throw new BadRequestException("Account email is required when createAccount is enabled");
    }

    const accountStatus = dto.account.accountStatus ?? AccountLifecycleStatus.pending_activation;
    const adminRole = dto.account.adminRole ?? "user";
    const requirePasswordChange = dto.account.requirePasswordChange ?? true;

    return this.keycloakAdmin.provisionUser({
      email: dto.account.email,
      displayName: dto.fullName,
      enabled: accountStatus === AccountLifecycleStatus.active,
      initialPassword: dto.account.initialPassword,
      temporaryPassword: Boolean(dto.account.initialPassword && requirePasswordChange),
      requiredActions: requirePasswordChange ? ["UPDATE_PASSWORD"] : [],
      roles: [adminRole],
      username: dto.account.username ?? dto.account.email
    });
  }

  private async deliverInviteIfReady(accountId: string, actorId?: string) {
    const account = await this.prisma.userAccount.findUnique({
      where: { id: accountId },
      select: {
        id: true,
        keycloakUserId: true,
        email: true,
        accountStatus: true,
        passwordResetRequired: true,
        inviteEmailRequested: true,
        inviteSentAt: true
      }
    });

    if (!account || !account.inviteEmailRequested || account.inviteSentAt) {
      return;
    }

    if (account.accountStatus !== AccountLifecycleStatus.active) {
      await this.writeSystemAudit("account.invite.deferred", "UserAccount", account.id, null, {
        email: account.email,
        reason: "account_not_active",
        accountStatus: account.accountStatus
      }, actorId);
      return;
    }

    if (!account.passwordResetRequired) {
      await this.writeSystemAudit("account.invite.skipped", "UserAccount", account.id, null, {
        email: account.email,
        reason: "no_required_actions"
      }, actorId);
      return;
    }

    if (!(await this.isInviteEmailEnabled())) {
      await this.writeSystemAudit("account.invite.skipped", "UserAccount", account.id, null, {
        email: account.email,
        reason: "invite_email_disabled"
      }, actorId);
      return;
    }

    try {
      await this.keycloakAdmin.sendActivationEmail(account.keycloakUserId);
      const updated = await this.prisma.userAccount.update({
        where: { id: account.id },
        data: {
          inviteSentAt: new Date()
        }
      });

      await this.writeSystemAudit("account.invite.sent", "UserAccount", account.id, account, updated, actorId);
    } catch (error) {
      await this.writeSystemAudit("account.invite.failed", "UserAccount", account.id, null, {
        email: account.email,
        reason: error instanceof Error ? error.message.slice(0, 300) : "unknown_error"
      }, actorId);
    }
  }

  private async writeSystemAudit(
    action: string,
    entityType: string,
    entityId: string,
    beforeValue: unknown,
    afterValue: unknown,
    actorId?: string
  ) {
    await this.prisma.auditLog.create({
      data: {
        ...this.audit.contextFields(),
        actorId,
        action,
        entityType,
        entityId,
        beforeValue: beforeValue === null ? undefined : this.toAuditJson(beforeValue),
        afterValue: this.toAuditJson(afterValue)
      }
    });
  }

  private async isInviteEmailEnabled() {
    if (this.config.get<string>("ACCOUNT_INVITE_EMAIL_ENABLED") === "true") {
      return true;
    }

    return this.adminSettings.isSmtpEmailEnabled();
  }
}
