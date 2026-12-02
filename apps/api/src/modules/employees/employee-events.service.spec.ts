import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { COMPANY_SCOPE } from "../../common/data-scope/data-scope.types";
import type { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { EMPLOYEE_EVENTS_PERMISSION, EmployeeEventsService } from "./employee-events.service";

const user: AuthenticatedUser = {
  sub: "admin", roles: [], claims: {},
  account: {
    id: "admin", email: "admin@example.invalid", displayName: "Admin", employeeId: null,
    adminRole: "system_admin", accountStatus: "active", effectivePermissionKeys: []
  }
};

function employee(id: string, start: string, birth: string | null, end?: string) {
  return {
    id, fullName: id, startDate: new Date(start), endDate: end ? new Date(end) : null,
    profileData: { birthDate: birth, phone: "private" }
  };
}

describe("EmployeeEventsService", () => {
  const findMany = jest.fn();
  const prisma = { employee: { findMany } } as unknown as PrismaService;
  const scopes = new DataScopeService(prisma);
  const resolve = jest.spyOn(scopes, "resolve").mockResolvedValue(COMPANY_SCOPE);
  const service = new EmployeeEventsService(prisma, scopes);

  it("uses the company date near UTC midnight and includes exactly 30 calendar dates across New Year", async () => {
    findMany.mockResolvedValue([
      employee("Cuối năm", "2024-12-20", "1988-12-20"),
      employee("Đầu năm", "2022-01-05", "1990-01-18"),
      employee("Ngoài khoảng", "2023-01-19", "1991-01-19"),
      employee("Vào làm hôm nay", "2026-12-20", "invalid"),
      employee("Ngày sinh lỗi", "2026-05-01", "1999-02-31")
    ]);
    const date = new Date("2026-12-19T17:00:00Z");
    expect(await service.upcoming(user, date)).toEqual({
      today: "2026-12-20",
      events: [
        { employeeId: "Cuối năm", name: "Cuối năm", type: "birthday", date: "2026-12-20" },
        { employeeId: "Cuối năm", name: "Cuối năm", type: "work_anniversary", date: "2026-12-20" },
        { employeeId: "Đầu năm", name: "Đầu năm", type: "work_anniversary", date: "2027-01-05" },
        { employeeId: "Đầu năm", name: "Đầu năm", type: "birthday", date: "2027-01-18" }
      ]
    });
    expect(resolve).toHaveBeenCalledWith(user, [EMPLOYEE_EVENTS_PERMISSION]);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { AND: [{}, {
      status: { in: ["active", "onboarding", "offboarding"] },
      startDate: { lt: new Date("2026-12-21") },
      OR: [{ endDate: null }, { endDate: { gte: new Date("2026-12-20") } }]
    }] } }));
  });

  it("adjusts 29 February in a non-leap year and respects the last working day", async () => {
    findMany.mockResolvedValue([
      employee("Năm nhuận", "2024-02-29", "1992-02-29"),
      employee("Sắp nghỉ", "2021-02-22", "1992-02-29", "2027-02-22")
    ]);
    const nonLeap = await service.upcoming(user, new Date("2027-02-20T08:00:00Z"));
    expect(nonLeap.events.map(({ employeeId, type, date }) => ({ employeeId, type, date }))).toEqual([
      { employeeId: "Sắp nghỉ", type: "work_anniversary", date: "2027-02-22" },
      { employeeId: "Năm nhuận", type: "birthday", date: "2027-02-28" },
      { employeeId: "Năm nhuận", type: "work_anniversary", date: "2027-02-28" }
    ]);
    const leap = await service.upcoming(user, new Date("2028-02-20T08:00:00Z"));
    expect(leap.events.map(({ date }) => date)).toEqual(["2028-02-29", "2028-02-29"]);
  });
});
