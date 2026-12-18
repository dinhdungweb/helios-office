import { ImportsService } from "./imports.service";

it("authorizes and summarizes the whole sealed import before limiting the preview to twenty rows", async () => {
  const rows = Array.from({ length: 21 }, (_, index) => ({ row: index + 2, data: { sealed: `sealed-${index}` } }));
  const previewRows = jest.fn(async (input: typeof rows) => input.map((row, index) => ({ row: row.row, data: { code: `QA-${index}`, ...(index === 0 ? { _summary: { fields: input.length - 20 } } : {}) } })));
  const prisma = { importJob: { findFirst: jest.fn().mockResolvedValue({ id: "qa", type: "employee_mapped", createdById: "owner", scope: { level: "company" }, options: {}, rows, errors: [], totalRows: 21, validRows: 21, status: "validated" }) } };
  const service = new ImportsService(prisma as never, { importHandler: () => ({ previewRows }) } as never, {} as never, {} as never, {} as never, {} as never);
  const result = await service.get({ account: { id: "owner" } } as never, "qa");
  expect(previewRows.mock.calls[0][0]).toHaveLength(21);
  expect(result.preview).toHaveLength(20);
  expect(result.preview[0].data).toMatchObject({ _summary: { fields: 1 } });
  expect(JSON.stringify(result)).not.toContain("sealed-");
});

describe("HR-35 import report pages and cancellation", () => {
  const rows = Array.from({ length: 120 }, (_, index) => ({ row: index + 2, data: { code: `QA-${index}` } }));
  const job = { id: "qa", type: "employee_mapped", createdById: "owner", scope: { level: "company" }, options: {}, rows, errors: [], totalRows: 120, validRows: 120, status: "validated" };
  const setup = () => {
    const prisma = {
      importJob: { findFirst: jest.fn().mockResolvedValue(job), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      auditLog: { create: jest.fn() },
      $transaction: jest.fn()
    };
    prisma.$transaction.mockImplementation(async (callback: (tx: typeof prisma) => unknown) => callback(prisma));
    const assertAllowed = jest.fn();
    return { prisma, assertAllowed, service: new ImportsService(prisma as never, { importHandler: () => ({}), assertAllowed } as never, {} as never, {} as never, {} as never, {} as never) };
  };

  it("pages the whole report 50 rows at a time, as Trial's import detail does", async () => {
    const { service } = setup();
    const third = await service.get({ account: { id: "owner" } } as never, "qa", 3);
    expect(third.preview.map(row => row.row)).toEqual(rows.slice(100).map(row => row.row));
    expect(third).toMatchObject({ previewTotal: 120, previewPage: 3 });
    await expect(service.get({ account: { id: "owner" } } as never, "qa", 0)).rejects.toThrow("Trang không hợp lệ");
  });

  it("erases the staged rows of a reviewed job and refuses to cancel twice", async () => {
    const { service, prisma, assertAllowed } = setup();
    const result = await service.cancel({ account: { id: "owner" } } as never, "qa");
    expect(assertAllowed).toHaveBeenCalled();
    expect(prisma.importJob.updateMany).toHaveBeenCalledWith({ where: { id: "qa", status: { in: ["validated", "invalid"] } }, data: { status: "failed", error: "Đã hủy import.", rows: [] } });
    expect(prisma.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: "import.cancel", entityId: "qa" }) });
    expect(result).toMatchObject({ status: "failed", preview: [], previewTotal: 0 });
    prisma.importJob.updateMany.mockResolvedValueOnce({ count: 0 });
    prisma.auditLog.create.mockClear();
    await expect(service.cancel({ account: { id: "owner" } } as never, "qa")).rejects.toThrow("cannot be cancelled");
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });
});
