import { EmployeesService } from "./employees.service";
import { MyProfileService } from "./my-profile.service";

describe("HR-02 profile login", () => {
  it.each(["qa.login", null])("keeps account username %p separate from the name and email on both profiles", async username => {
    const row = {
      id: "e", fullName: "QA Employee", department: { name: "QA" }, status: "active",
      startDate: new Date("2020-01-01"), contracts: [],
      userAccount: { username, displayName: "QA Name", email: "other@example.test" }
    };
    const catalog = { findMany: async () => [] };
    const prisma = {
      employee: { findUnique: async () => row, findMany: async () => [row] },
      department: catalog, jobPosition: catalog, jobTitle: catalog
    };
    const unused = {} as never;
    const employees = new EmployeesService(prisma as never, unused, unused, unused,
      { employeeWhere: () => ({}) } as never, unused, unused, unused, unused);
    const self = new MyProfileService(prisma as never, unused, employees,
      { records: async () => ({}) } as never, { list: async () => [] } as never, unused);
    const expected = { accountUsername: username, accountDisplayName: "QA Name", accountEmail: "other@example.test" };
    expect((await employees.findAll())[0]).toMatchObject(expected);
    const result = await self.get({ account: { employeeId: "e" } } as never);
    expect(result.employee).toMatchObject(expected);
    expect(result.employee).not.toHaveProperty("userAccount");
  });
});
