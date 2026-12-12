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
