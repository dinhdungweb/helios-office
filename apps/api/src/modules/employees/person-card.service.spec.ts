import { PersonCardService } from "./person-card.service";

const employee = {
  id: "e1", code: "QA-1", title: "Cũ", avatarUrl: "/a.png", workEmail: "qa@example.test", startDate: new Date("2020-01-01"), status: "active",
  employmentState: null, employmentEvents: [], terminations: [], position: { name: "Kế toán" }, department: { id: "d2", name: "Phòng Kế toán", parentId: "d1" }
};
const parents: Record<string, unknown> = { d1: { name: "Khối", parentId: "d0", permissionStructure: "department" }, d0: { name: "Chi nhánh", parentId: null, permissionStructure: "branch" } };

function setup(visible: number, person: unknown = employee) {
  const resolve = jest.fn().mockResolvedValue({ level: "department", departmentIds: ["x"], employeeIds: [] });
  const service = new PersonCardService({
    userAccount: { findUnique: jest.fn().mockResolvedValue({ id: "a1", displayName: "QA", employee: person }) },
    employee: { count: jest.fn().mockResolvedValue(visible) },
    department: { findUnique: jest.fn(({ where }) => Promise.resolve(parents[where.id] ?? null)) }
  } as never, { resolve, employeeWhere: () => ({}) } as never);
  return { service, resolve };
}
const viewer = (keys: string[], id = "me", adminRole = "user") => ({ account: { id, adminRole, effectivePermissionKeys: keys } }) as never;

describe("PersonCardService", () => {
  it("shows position, code, branch and department, with the profile link for an HR manager in scope", async () => {
    await expect(setup(1).service.get(viewer(["employees.department.manage"]), "a1")).resolves.toEqual({
      name: "QA", own: false, avatarUrl: "/a.png", status: { value: "WORKING", label: "Đang làm việc" },
      title: "Kế toán", code: "QA-1", department: "Chi nhánh › Phòng Kế toán", email: "qa@example.test", profileId: "e1"
    });
  });

  it("keeps the email and the profile link from somebody whose scope does not cover the person", async () => {
    await expect(setup(0).service.get(viewer(["employees.department.manage"]), "a1")).resolves.toMatchObject({ name: "QA", email: null, profileId: null });
  });

  it("gives an account manager the email but no profile link", async () => {
    const { service, resolve } = setup(1);
    await expect(service.get(viewer(["system.accounts.manage"]), "a1")).resolves.toMatchObject({ email: "qa@example.test", profileId: null });
    expect(resolve).toHaveBeenCalledTimes(1);
  });

  it("marks the viewer's own card, and shows only the name of an account without a profile", async () => {
    await expect(setup(0, null).service.get(viewer([], "a1", "system_admin"), "a1")).resolves.toEqual({
      name: "QA", own: true, avatarUrl: null, status: null, title: null, code: null, department: null, email: null, profileId: null
    });
  });

  it("reports an unknown account as missing", async () => {
    const service = new PersonCardService({ userAccount: { findUnique: jest.fn().mockResolvedValue(null) } } as never, {} as never);
    await expect(service.get(viewer([]), "x")).rejects.toThrow("không còn tồn tại");
  });
});
