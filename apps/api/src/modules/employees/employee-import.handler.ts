import { ConflictException, ForbiddenException, Injectable, OnModuleInit } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { ImportExportRegistry } from "../../common/import-export/import-export.registry";
import type { ImportHandler, RowValidation, SheetRow, TransferContext } from "../../common/import-export/import-export.types";
import { dateCell, textCell } from "../../common/import-export/spreadsheet";
import { PrismaService } from "../../common/prisma/prisma.service";
import { EMPLOYEE_MANAGE_KEYS } from "./employee-permissions";

export const EMPLOYEE_IMPORT_TYPE = "employees";

type EmployeeImportRow = {
  code: string;
  fullName: string;
  departmentCode: string;
  startDate: string;
  positionCode: string | null;
  jobTitleCode: string | null;
  attendanceCode: string;
};

type CatalogEntry = { id: string; code: string; name: string };

const byCode = (entries: CatalogEntry[]) => new Map(entries.map((entry) => [entry.code.toLowerCase(), entry]));
const term = (entry?: CatalogEntry) => entry ? { id: entry.id, name: entry.name } : null;

@Injectable()
export class EmployeeImportHandler implements ImportHandler<EmployeeImportRow>, OnModuleInit {
  readonly type = EMPLOYEE_IMPORT_TYPE;
  readonly title = "Hồ sơ nhân sự";
  readonly permissionKeys = EMPLOYEE_MANAGE_KEYS;
  readonly columns = [
    { key: "code", header: "Mã nhân sự", required: true, aliases: ["Mã NS", "code"], example: "HL-001" },
    { key: "fullName", header: "Họ và tên", required: true, aliases: ["Họ tên", "fullName"], example: "Nguyễn Văn An", width: 30 },
    { key: "departmentCode", header: "Mã phòng ban", required: true, aliases: ["departmentCode"], example: "HCNS" },
    { key: "startDate", header: "Ngày vào làm", required: true, aliases: ["startDate"], example: "01/12/2026" },
    { key: "positionCode", header: "Mã vị trí", aliases: ["positionCode"], example: "POS-HR" },
    { key: "jobTitleCode", header: "Mã chức danh", aliases: ["jobTitleCode"], example: "STAFF" },
    { key: "attendanceCode", header: "Mã chấm công", aliases: ["attendanceCode"], example: "HL-001" }
  ];

  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: ImportExportRegistry,
    private readonly scopes: DataScopeService
  ) {}

  onModuleInit() {
    this.registry.registerImport(this);
  }

  async validate(rows: SheetRow[], context: TransferContext): Promise<RowValidation<EmployeeImportRow>[]> {
    const currentScope = await this.currentScope(context);
    const catalogs = await this.catalogs(this.prisma);
    const taken = await this.existingCodes(this.prisma, rows.map(({ values }) => ({
      code: textCell(values.code ?? null) ?? "",
      attendanceCode: textCell(values.attendanceCode ?? null) ?? textCell(values.code ?? null) ?? ""
    })));
    const seenCodes = new Map<string, number>();
    const seenAttendance = new Map<string, number>();

    return rows.map(({ row, values }) => {
      const errors: NonNullable<RowValidation<EmployeeImportRow>["errors"]> = [];
      const code = textCell(values.code ?? null) ?? "";
      const fullName = textCell(values.fullName ?? null) ?? "";
      const departmentCode = textCell(values.departmentCode ?? null) ?? "";
      const startDate = dateCell(values.startDate ?? null);
      const positionCode = textCell(values.positionCode ?? null);
      const jobTitleCode = textCell(values.jobTitleCode ?? null);
      const attendanceCode = textCell(values.attendanceCode ?? null) ?? code;
      const department = catalogs.departments.get(departmentCode.toLowerCase());
      const codeKey = code.toLowerCase();
      const attendanceKey = attendanceCode.toLowerCase();

      if (code.length < 2) errors.push({ column: "code", message: "Mã nhân sự phải có ít nhất 2 ký tự." });
      else if (taken.codes.has(codeKey)) errors.push({ column: "code", message: "Mã nhân sự đã được sử dụng." });
      else if (seenCodes.has(codeKey)) errors.push({ column: "code", message: `Mã nhân sự trùng dòng ${seenCodes.get(codeKey)}.` });

      if (fullName.length < 2) errors.push({ column: "fullName", message: "Họ và tên phải có ít nhất 2 ký tự." });
      if (!department || !this.inScope(context, currentScope, department.id)) {
        errors.push({ column: "departmentCode", message: "Phòng ban không khả dụng trong phạm vi quản lý của bạn." });
      }
      if (!(startDate instanceof Date)) errors.push({ column: "startDate", message: "Nhập ngày vào làm theo định dạng dd/mm/yyyy." });

      if (!positionCode && !jobTitleCode) errors.push({ column: "positionCode", message: "Nhập ít nhất một mã vị trí hoặc mã chức danh." });
      if (positionCode && !catalogs.positions.has(positionCode.toLowerCase())) errors.push({ column: "positionCode", message: "Mã vị trí không có trong danh mục đang hoạt động." });
      if (jobTitleCode && !catalogs.titles.has(jobTitleCode.toLowerCase())) errors.push({ column: "jobTitleCode", message: "Mã chức danh không có trong danh mục đang hoạt động." });

      if (taken.attendanceCodes.has(attendanceKey)) errors.push({ column: "attendanceCode", message: "Mã chấm công đã được sử dụng." });
      else if (seenAttendance.has(attendanceKey)) errors.push({ column: "attendanceCode", message: `Mã chấm công trùng dòng ${seenAttendance.get(attendanceKey)}.` });

      if (errors.length || !(startDate instanceof Date)) return { row, errors };
      seenCodes.set(codeKey, row);
      seenAttendance.set(attendanceKey, row);
      return { row, data: { code, fullName, departmentCode, startDate: startDate.toISOString().slice(0, 10), positionCode, jobTitleCode, attendanceCode } };
    });
  }

  async commit(rows: Array<{ row: number; data: EmployeeImportRow }>, context: TransferContext) {
    const currentScope = await this.currentScope(context);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const catalogs = await this.catalogs(tx);
        const taken = await this.existingCodes(tx, rows.map(({ data }) => data));
        const hires = rows.map(({ row, data }) => {
          const department = catalogs.departments.get(data.departmentCode.toLowerCase());
          const position = catalogs.positions.get(data.positionCode?.toLowerCase() ?? "");
          const jobTitle = catalogs.titles.get(data.jobTitleCode?.toLowerCase() ?? "");

          if (!department || !this.inScope(context, currentScope, department.id)) {
            throw new ForbiddenException(`Dòng ${row}: phòng ban không còn khả dụng trong phạm vi quản lý.`);
          }
          if ((data.positionCode && !position) || (data.jobTitleCode && !jobTitle)) {
            throw new ConflictException(`Dòng ${row}: danh mục vị trí hoặc chức danh đã thay đổi. Hãy kiểm tra lại file.`);
          }
          if (taken.codes.has(data.code.toLowerCase()) || taken.attendanceCodes.has(data.attendanceCode.toLowerCase())) {
            throw new ConflictException(`Dòng ${row}: mã nhân sự hoặc mã chấm công đã được sử dụng. Hãy kiểm tra lại file.`);
          }

          return {
            employee: {
              code: data.code,
              fullName: data.fullName,
              title: [position?.name, jobTitle?.name].filter(Boolean).join(" - "),
              departmentId: department.id,
              positionId: position?.id ?? null,
              jobTitleId: jobTitle?.id ?? null,
              attendanceCode: data.attendanceCode,
              startDate: new Date(data.startDate)
            },
            terms: { department: term(department), position: term(position), jobTitle: term(jobTitle), manager: null }
          };
        });
        const created = await tx.employee.createManyAndReturn({
          data: hires.map(({ employee }) => employee),
          select: { id: true, code: true, startDate: true, departmentId: true }
        });
        const termsByCode = new Map(hires.map(({ employee, terms }) => [employee.code, terms]));

        await tx.employeeWorkHistory.createMany({
          data: created.map(({ id, code, startDate }) => ({
            employeeId: id,
            kind: "hire",
            effectiveDate: startDate,
            title: "Tiếp nhận nhân sự",
            after: termsByCode.get(code),
            sourceType: "profile",
            sourceId: id,
            createdById: currentScope.employeeId
          }))
        });
        await tx.auditLog.createMany({
          data: created.map(({ id, code, departmentId }) => ({
            actorId: currentScope.employeeId,
            actorAccountId: context.accountId,
            action: "employee.create",
            entityType: "Employee",
            entityId: id,
            afterValue: { code, departmentId, source: "import" }
          }))
        });
        return { created: created.length };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 60_000 });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(error.code)) {
        throw new ConflictException("Dữ liệu nhân sự vừa thay đổi. Hãy kiểm tra lại file trước khi nhập.");
      }
      throw error;
    }
  }

  private async currentScope(context: TransferContext) {
    const account = await this.prisma.userAccount.findUnique({
      where: { id: context.accountId },
      select: { id: true, email: true, displayName: true, adminRole: true, accountStatus: true, employee: { select: { id: true } } }
    });
    if (!account || account.accountStatus !== "active") throw new ForbiddenException("Tài khoản không còn hoạt động.");
    const grants = await this.scopes.grantsFor(account.id, this.permissionKeys);
    if (account.adminRole !== "system_admin" && !grants.length) throw new ForbiddenException("Tài khoản không còn quyền nhập hồ sơ.");
    const employeeId = account.employee?.id ?? null;
    const scope = await this.scopes.resolve({
      sub: account.id,
      claims: {},
      roles: [],
      account: { ...account, employeeId, effectivePermissionKeys: grants.map(({ key }) => key) }
    }, this.permissionKeys);
    return { scope, employeeId };
  }

  private inScope(context: TransferContext, current: Awaited<ReturnType<EmployeeImportHandler["currentScope"]>>, departmentId: string) {
    return this.scopes.departmentInScope(context.scope, departmentId) && this.scopes.departmentInScope(current.scope, departmentId);
  }

  private async catalogs(db: Prisma.TransactionClient) {
    const select = { id: true, code: true, name: true };
    const [departments, positions, titles] = await Promise.all([
      db.department.findMany({ where: { status: "active" }, select }),
      db.jobPosition.findMany({ where: { status: "active" }, select }),
      db.jobTitle.findMany({ where: { status: "active" }, select })
    ]);
    return { departments: byCode(departments), positions: byCode(positions), titles: byCode(titles) };
  }

  private async existingCodes(db: Prisma.TransactionClient, rows: Array<{ code: string; attendanceCode: string }>) {
    const codes = [...new Set(rows.map(({ code }) => code.toLowerCase()))];
    const attendanceCodes = [...new Set(rows.map(({ attendanceCode }) => attendanceCode.toLowerCase()))];
    const existing = await db.employee.findMany({
      where: { OR: [
        { code: { in: codes, mode: "insensitive" } },
        { attendanceCode: { in: attendanceCodes, mode: "insensitive" } }
      ] },
      select: { code: true, attendanceCode: true }
    });
    return {
      codes: new Set(existing.map(({ code }) => code.toLowerCase())),
      attendanceCodes: new Set(existing.map(({ attendanceCode }) => attendanceCode?.toLowerCase()))
    };
  }
}
