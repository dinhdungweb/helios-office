import type { AuthenticatedUser } from "../auth/auth.types";
import { AttendanceTemplateSharesService } from "./attendance-template-shares.service";

const user = { account: { id: "a", employeeId: "e", accountStatus: "active" } } as AuthenticatedUser;
const person = {department:{status:"active"},position:{status:"active"},jobTitle:{status:"active"}, status: "active", departmentId: "d", positionId: "p", userAccount: {
  accountStatus: "active", id: "a", permissionGroup: { id: "g", status: "active" }
} };
const row = {
  id: "t", name: "Board", fromDay: 26, toDay: 25, endNextMonth: true, effectiveFrom: new Date("2026-11-28"),
  effectiveTo: new Date("2026-12-20"), periods: [{ lockedAt: new Date() }], subjectMode: "criteria",
  departmentIds: [], positionIds: [], criteriaGroups: [{ conditions: [
    { field: "department", operator: "in", ids: ["d"] }, { field: "position", operator: "notIn", ids: ["p"] }
  ] }], viewerIds: ["secret"], formulaRows: ["secret"]
};
function fixture(limit = 0) {
  const prisma = {
    employee: { findUnique: jest.fn().mockResolvedValue(person) },
    attendanceTemplate: { findMany: jest.fn().mockResolvedValue([row]) },
    department: { findMany: jest.fn().mockResolvedValue([{ id: "d", name: "QA" }]) },
    jobPosition: { findMany: jest.fn().mockResolvedValue([{ id: "p", name: "Excluded" }]) }
  };
  const scopes = { grantsFor: jest.fn().mockResolvedValue([]) };
  const calculation = { getPolicy: async () => ({ timezone: "Asia/Ho_Chi_Minh", personalTimesheetMonths: limit }) };
  return { prisma, service: new AttendanceTemplateSharesService(prisma as never, scopes as never, calculation as never, {} as never) };
}
describe("AT-26 shared month list", () => {
  afterEach(() => { jest.restoreAllMocks(); });
  it("requires current direct/group shares and applies salary and HR restrictions", async () => {
    const { service, prisma } = fixture();
    expect(await service.list(user, "2026-11")).toEqual({ items: [
      { id: "t", name: "Board", from: "2026-11-28", to: "2026-12-20", locked: true, departments: ["QA"], positions: [] }
    ] });
    const query = prisma.attendanceTemplate.findMany.mock.calls[0][0];
    expect(query.where.AND[0]).toEqual({active:true, viewerIds:{hasSome:["e","@department:d","@position:p","@positionAt:p:d","@permission:g","@departmentPosition:d:p","@positionRelative:p:department","@positionRelative:p:branch","@positionRelative:p:company"]}});
    expect(query.where.AND[1].AND).toEqual(expect.arrayContaining([
      { hrFilters: false }, { customFilters: false }, { accessRestrictions: { none: { kind: "salary" } } }
    ]));
    expect(query.select.periods.where).toEqual({ month: "2026-11" });
    expect((await service.list(user, "2027-01")).items).toEqual([]);
  });
  it("excludes stale, disabled and resigned principals before loading any template", async () => {
    const { service, prisma } = fixture();
    for (const account of [null, { id: "stale", accountStatus: "active" }, { id: "a", accountStatus: "disabled" }]) {
      prisma.employee.findUnique.mockResolvedValueOnce({ ...person, userAccount: account });
      expect(await service.list(user, "2026-11")).toEqual({ items: [] });
    }
    prisma.employee.findUnique.mockResolvedValueOnce({ ...person, status: "resigned" });
    expect((await service.list(user, "2026-11")).items).toEqual([]);
    expect((await service.list({} as AuthenticatedUser, "2026-11")).items).toEqual([]);
    expect(prisma.attendanceTemplate.findMany).not.toHaveBeenCalled();
  });
  it("honors the local locked-period window, list subjects and legacy criteria", async () => {
    jest.spyOn(Date, "now").mockReturnValue(Date.parse("2026-11-30T18:00:00Z"));
    const { service, prisma } = fixture(1);
    prisma.attendanceTemplate.findMany.mockResolvedValueOnce([
      { ...row, periods: [] }, { ...row, subjectMode: "list" }, { ...row, criteriaGroups: [], positionIds: ["p"] }
    ]);
    const data = await service.list(user, "2026-11");
    expect(data.items.map(i => [i.departments, i.positions])).toEqual([[[], []], [[], ["Excluded"]]]);
    jest.spyOn(Date, "now").mockReturnValue(Date.parse("2027-01-01T00:00:00Z"));
    expect((await service.list(user, "2026-11")).items).toEqual([]);
  });
});
