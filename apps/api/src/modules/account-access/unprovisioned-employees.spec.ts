import { AccountAccessService } from "./account-access.service";

describe("employees without an account", () => {
  it("names the position from the job title list, falling back to the profile text", async () => {
    const row = {
      code: "QA_1", fullName: "QA Một", title: "NV cũ", workEmail: null, profileData: null,
      createdAt: new Date("2026-12-01T00:00:00Z"), department: { name: "Kho" }
    };
    const findMany = jest.fn().mockResolvedValue([
      { ...row, id: "1", jobTitle: { name: "Nhân viên Parttime" } },
      { ...row, id: "2", jobTitle: null }
    ]);
    const service = Object.assign(Object.create(AccountAccessService.prototype), { prisma: { employee: { findMany } } }) as AccountAccessService;

    const employees = await service.findUnprovisionedEmployees();

    expect(employees.map(({ title }) => title)).toEqual(["Nhân viên Parttime", "NV cũ"]);
    expect(employees[0]).toMatchObject({ name: "QA Một", department: "Kho" });
    expect(employees[0]).not.toHaveProperty("jobTitle");
  });
});
