import { payrollViewerDescriptions } from "./payroll-viewer-descriptions";

it("resolves each subject category without replacing missing subjects with another person's name", async () => {
  const tx = { employee: { findMany: jest.fn().mockResolvedValue([{ id: "person", fullName: "QA Người đọc" }]) },
    department: { findMany: jest.fn().mockResolvedValue([{ id: "dept", name: "QA Phòng" }]) },
    jobPosition: { findMany: jest.fn().mockResolvedValue([]) }, jobTitle: { findMany: jest.fn().mockResolvedValue([{ id: "title", name: "QA Chức vụ" }]) },
    permissionGroup: { findMany: jest.fn().mockResolvedValue([{ id: "role", name: "QA Nhóm quyền" }]) } };
  const result = await payrollViewerDescriptions(tx as never, [{ scope: "department", subjects: [
    { type: "employee", id: "person" }, { type: "department", id: "dept" }, { type: "position", id: "removed-position" },
    { type: "jobTitle", id: "title" }, { type: "permissionGroup", id: "role" }
  ] }]);
  expect(result).toEqual([{ scope: "department", names: ["QA Người đọc", "QA Phòng", "removed-position", "QA Chức vụ", "QA Nhóm quyền"] }]);
});

it("does not load reference catalogs when the cycle has no assignments", async () => {
  expect(await payrollViewerDescriptions({} as never, [])).toEqual([]);
});
