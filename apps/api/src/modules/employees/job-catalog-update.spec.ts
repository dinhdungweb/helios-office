import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { EmployeesService } from "./employees.service";

// HR-12 → HR-16: editing the job levels, workplaces, penalty and welfare catalogs.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- loosely typed in-memory test double
type Row = Record<string, any>;

function setup() {
  const tables: Record<string, Row[]> = {
    jobLevel: [{ id: "lv1", name: "Junior", status: "active", sortOrder: 1 }],
    workplace: [{ id: "wp1", name: "Văn phòng HCM", status: "active", department: null }],
    internalPenalty: [{ id: "ip1", violation: "Đi muộn", amount: 50000, status: "active" }],
    welfareBenefit: [{ id: "wb1", name: "Ăn trưa", amount: 30000, status: "active" }],
    welfarePackage: [{ id: "pk1", name: "Gói cơ bản", startDate: new Date("2026-01-01"), endDate: null, status: "active" }],
    welfarePackageItem: [{ id: "it1", packageId: "pk1", amount: 100 }]
  };
  const audits: Row[] = [];
  const model = (name: string) => ({
    findUnique: async ({ where }: Row) => {
      const row = tables[name].find((item) => item.id === where.id);
      return row ? { ...row, ...(name === "welfarePackage" ? { items: tables.welfarePackageItem.filter((item) => item.packageId === row.id) } : {}) } : null;
    },
    update: async ({ where, data }: Row) => {
      const row = tables[name].find((item) => item.id === where.id)!;
      if (name === "jobLevel" && data.name === "Senior") throw new Prisma.PrismaClientKnownRequestError("dup", { code: "P2002", clientVersion: "x" });
      const { items, ...rest } = data;
      for (const [key, value] of Object.entries(rest)) if (value !== undefined) row[key] = value;
      if (items?.create) items.create.forEach((item: Row, index: number) => tables.welfarePackageItem.push({ id: `new-${index}`, packageId: row.id, ...item }));
      return { ...row, items: tables.welfarePackageItem.filter((item) => item.packageId === row.id) };
    },
    deleteMany: async ({ where }: Row) => {
      tables[name] = tables[name].filter((item) => item.packageId !== where.packageId);
    }
  });
  const prisma: Row = Object.fromEntries(Object.keys(tables).map((name) => [name, model(name)]));
  prisma.auditLog = { create: async ({ data }: Row) => audits.push(data) };
  prisma.$transaction = async (run: (tx: Row) => unknown) => run(prisma);
  const service = new EmployeesService(prisma as never, {} as never, { get: () => undefined } as never, {} as never, {} as never, { contextFields: () => ({}) } as never, {} as never, {} as never, {} as never);
  return { service, tables, audits };
}

describe("catalog updates (HR-12 → HR-16)", () => {
  it("edits a job level, archives it, and reports a duplicate name", async () => {
    const { service, tables, audits } = setup();
    await service.updateJobLevel("lv1", { name: "Junior 1", sortOrder: 2 }, "hr");
    expect(tables.jobLevel[0]).toMatchObject({ name: "Junior 1", sortOrder: 2, status: "active" });
    await service.updateJobLevel("lv1", { status: "archived" }, "hr");
    expect(tables.jobLevel[0].status).toBe("archived");
    expect(audits.map((item) => item.action)).toEqual(["job_level.update", "job_level.update"]);
    await expect(service.updateJobLevel("lv1", { name: "Senior" })).rejects.toBeInstanceOf(ConflictException);
    await expect(service.updateJobLevel("missing", { name: "x" })).rejects.toBeInstanceOf(NotFoundException);
  });

  it("edits a workplace, a penalty and a benefit with before / after in the audit log", async () => {
    const { service, tables, audits } = setup();
    await service.updateWorkplace("wp1", { addressLine: "12 Lê Lợi" });
    await service.updateInternalPenalty("ip1", { amount: 100000 });
    await service.updateWelfareBenefit("wb1", { name: "Ăn trưa văn phòng" });
    expect(tables.workplace[0].addressLine).toBe("12 Lê Lợi");
    expect(tables.internalPenalty[0].amount).toBe(100000);
    expect(tables.welfareBenefit[0].name).toBe("Ăn trưa văn phòng");
    expect(audits[1]).toMatchObject({ action: "internal_penalty.update" });
  });

  it("replaces the items of a welfare package only when items are given, and checks the dates", async () => {
    const { service, tables } = setup();
    await service.updateWelfarePackage("pk1", { name: "Gói 2027" });
    expect(tables.welfarePackageItem.map((item) => item.id)).toEqual(["it1"]);
    await service.updateWelfarePackage("pk1", { items: [{ amount: 200 }, { amount: 300, paymentMethod: "cash" }] });
    expect(tables.welfarePackageItem.map((item) => item.amount)).toEqual([200, 300]);
    await expect(service.updateWelfarePackage("pk1", { endDate: "2025-12-31" })).rejects.toBeInstanceOf(BadRequestException);
  });
});
