import { requestCreationScope } from "./request-creation-scope";

const company = { level: "company" };
const branch = { level: "branch", departmentIds: ["d"], employeeIds: [] };
const run = (onBehalf: string | null, options: { granted?: boolean; scope?: object; employeeId?: string | null; adminRole?: string } = {}) => requestCreationScope(
  { adminSetting: { findUnique: async () => ({ payload: { onBehalf } }) } } as never,
  { grantsFor: async () => options.granted === false ? [] : [{}], resolve: async () => options.scope ?? branch } as never,
  { account: { id: "acc", employeeId: options.employeeId === undefined ? "e" : options.employeeId, adminRole: options.adminRole ?? "staff" } } as never
);

// LV-40 "Người được phép tạo hộ đơn từ".
describe("requestCreationScope", () => {
  it("follows the manage permission when nothing is chosen", async () => {
    await expect(run(null)).resolves.toBe(branch);
    await expect(run(null, { granted: false })).resolves.toBeNull();
    await expect(run("everyone", { employeeId: null })).resolves.toBeNull();
  });

  it("lets everyone, or only managers of at least the chosen level", async () => {
    await expect(run("everyone", { granted: false })).resolves.toEqual(company);
    await expect(run("department")).resolves.toBe(branch);
    await expect(run("branch")).resolves.toBe(branch);
    await expect(run("company")).resolves.toBeNull();
    await expect(run("all", { scope: company })).resolves.toEqual(company);
    await expect(run("department", { granted: false })).resolves.toBeNull();
    await expect(run("all", { adminRole: "system_admin" })).resolves.toBe(branch);
  });
});
