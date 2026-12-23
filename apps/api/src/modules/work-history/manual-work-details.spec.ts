import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import { CreateWorkHistoryDto, WorkHistoryService } from "./work-history.service";

const manual = { effectiveDate: "2026-12-08", title: "Chuyển vị trí" };
const details = {
  status: "Đang làm việc",
  department: "QA",
  position: "Kiểm thử",
  title: "Trưởng nhóm",
  level: "2",
  mode: "Theo ca",
  reason: "",
};
test("HR-44 validates the manual snapshot without breaking existing history callers", () => {
  const errors = (data: unknown) =>
    validateSync(plainToInstance(CreateWorkHistoryDto, { ...manual, details: data }), {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
  expect(errors(undefined)).toEqual([]);
  expect(errors(details)).toEqual([]);
  for (const invalid of [
    { ...details, position: " " },
    { ...details, department: 1 },
    { ...details, reason: "a".repeat(251) },
    { ...details, salary: 42 },
    [],
    {},
  ])
    expect(errors(invalid).length).toBeGreaterThan(0);
});

test("HR-44 checks management scope and writes a separate snapshot and audit in one transaction", async () => {
  const create = jest.fn(({ data }) => ({ ...data, id: "row" }));
  const audit = jest.fn();
  const db = {
    employee: { findUnique: async () => ({ id: "emp", departmentId: "qa" }) },
    $transaction: jest.fn(async (cb) => cb({ employeeWorkHistory: { create }, auditLog: { create: audit } })),
  };
  const scope = { resolve: jest.fn(async () => ({ level: "company" })), grantsFor: jest.fn(async () => []) };
  const service = new WorkHistoryService(db as never, scope as never);
  const input = { ...manual, details };
  await expect(service.create({ account: { id: "a" } } as never, "emp", input)).rejects.toThrow("quyền");
  expect(db.$transaction).not.toHaveBeenCalled();
  await service.create({ account: { id: "admin", adminRole: "system_admin" } } as never, "emp", input);
  expect(create.mock.calls[0][0].data).toMatchObject({
    employeeId: "emp",
    kind: "manual",
    after: { manualWork: details },
  });
  expect(audit).toHaveBeenCalledWith({
    data: expect.objectContaining({ entityId: "emp", action: "work_history.create" }),
  });
});
