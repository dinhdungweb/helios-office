import { ForbiddenException } from "@nestjs/common";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { COMPANY_SCOPE } from "../../common/data-scope/data-scope.types";
import type { ImportExportRegistry } from "../../common/import-export/import-export.registry";
import type { SheetRow, TransferContext } from "../../common/import-export/import-export.types";
import type { PrismaService } from "../../common/prisma/prisma.service";
import { EmployeeImportHandler } from "./employee-import.handler";

describe("EmployeeImportHandler", () => {
  const context: TransferContext = {
    accountId: "hr", employeeId: null, scope: { level: "department", departmentIds: ["sales"], employeeIds: ["hr-profile"] }
  };
  const db = {
    userAccount: { findUnique: jest.fn() },
    department: { findMany: jest.fn().mockResolvedValue([
      { id: "sales", code: "SALES", name: "Kinh doanh" },
      { id: "operations", code: "OPS", name: "Vận hành" }
    ]) },
    employee: { findMany: jest.fn().mockResolvedValue([]) },
    jobPosition: { findMany: jest.fn().mockResolvedValue([{ id: "pos-staff", code: "POS-STAFF", name: "Chuyên viên" }]) },
    jobTitle: { findMany: jest.fn().mockResolvedValue([]) }
  };
  const scopes = new DataScopeService(db as unknown as PrismaService);
  const handler = new EmployeeImportHandler(db as unknown as PrismaService, {} as ImportExportRegistry, scopes);
  const grant = jest.spyOn(scopes, "grantsFor");
  jest.spyOn(scopes, "resolve").mockResolvedValue(COMPANY_SCOPE);
  const row: SheetRow = {
    row: 2,
    values: { code: "HL-NEW", fullName: "Nhân viên thử", departmentCode: "SALES", startDate: new Date("2026-12-01"), positionCode: "pos-staff" }
  };

  beforeEach(() => {
    db.userAccount.findUnique.mockResolvedValue({
      id: "hr", adminRole: "user", accountStatus: "active", employee: { id: "hr-profile" }
    });
    grant.mockResolvedValue([
      { key: "employees.department.manage", scopable: true, scope: "company", sources: ["group"] }
    ]);
  });

  it("keeps the original department limit if the current grant broadens", async () => {
    const [allowed, denied] = await handler.validate([
      row,
      { row: 3, values: { ...row.values, code: "HL-NEW-2", departmentCode: "OPS" } }
    ], context);
    expect(allowed.data).toMatchObject({ startDate: "2026-12-01", attendanceCode: "HL-NEW", jobTitleCode: null });
    expect(denied.errors).toEqual([expect.objectContaining({ column: "departmentCode" })]);
  });

  it("rejects a job when the account's management permission was revoked", async () => {
    grant.mockResolvedValue([]);
    await expect(handler.validate([row], context)).rejects.toBeInstanceOf(ForbiddenException);
  });
});
