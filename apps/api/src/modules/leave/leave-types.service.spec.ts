import { ConflictException } from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import { CreateLeaveTypeDto, UpdateLeaveTypeDto } from "./leave.dto";
import { leaveSymbol, leaveTypeKey, previousLeaveTypeKey } from "./leave-symbol";
import { LeaveTypesService } from "./leave-types.service";

const annual = { id: "1", code: "annual", symbol: "P" as string | null, name: "Nghỉ phép năm" };
const sick = { id: "2", code: "sick", symbol: "Ô" as string | null, name: "Nghỉ ốm" };
const wedding = { id: "3", code: "marriage", symbol: null as string | null, name: "Nghỉ kết hôn" };

function setup(formula = "") {
  const all = [annual, sick, wedding];
  const prisma = {
    leaveType: {
      findMany: jest.fn(({ where }: { where?: { id: { not: string } } }) => Promise.resolve(all.filter((type) => type.id !== where?.id.not))),
      findUnique: jest.fn(({ where }: { where: { id: string } }) => Promise.resolve(all.find((type) => type.id === where.id) ?? null)),
      create: jest.fn(({ data }) => Promise.resolve({ id: "new", ...data })),
      update: jest.fn(({ where, data }) => Promise.resolve({ ...all.find((type) => type.id === where.id), ...data }))
    },
    attendanceTemplate: { findMany: jest.fn().mockResolvedValue([{ name: "Mẫu QA", formulaRows: [{ expression: formula }] }]) },
    auditLog: { create: jest.fn(), findMany: jest.fn().mockResolvedValue([]) }
  };
  return { prisma, service: new LeaveTypesService(prisma as never, { contextFields: () => ({}) } as never) };
}

describe("AT-66 leave type signs", () => {
  it("builds the column name as 1Office does and falls back to the code", () => {
    expect(["CÔ", "SÔ", "ĐT", "đt", "NB 1"].map((symbol) => leaveTypeKey({ code: "x", symbol }))).toEqual([
      "LEAVE_TYPE_CO", "LEAVE_TYPE_SO", "LEAVE_TYPE_DT", "LEAVE_TYPE_DT", "LEAVE_TYPE_NB_1"
    ]);
    expect(leaveSymbol(wedding)).toBe("MARRIAGE");
    expect(leaveTypeKey(wedding)).toBe(previousLeaveTypeKey(wedding));
  });

  it("requires a sign on create, trims it, and refuses the separators used in formulas", () => {
    const errors = (input: object, dto: new () => object = CreateLeaveTypeDto) =>
      validateSync(plainToInstance(dto, { code: "comp", name: "Nghỉ bù", ...input })).map((error) => error.property);
    expect(plainToInstance(CreateLeaveTypeDto, { symbol: " NB " }).symbol).toBe("NB");
    expect(errors({ symbol: " Ô " })).toEqual([]);
    for (const symbol of [undefined, " ", "A,B", "A:1", "{A}", "+", "A".repeat(21)]) expect(errors({ symbol })).toEqual(["symbol"]);
    expect(errors({}, UpdateLeaveTypeDto)).toEqual([]);
  });

  it("saves the sign with an audit record", async () => {
    const { prisma, service } = setup();
    await service.create({ code: "comp", name: "Nghỉ bù", symbol: "NB" }, "hr");
    expect(prisma.leaveType.create).toHaveBeenCalledWith({ data: { code: "comp", name: "Nghỉ bù", symbol: "NB" } });
    await service.update("3", { symbol: "KH" }, "hr");
    expect(prisma.auditLog.create.mock.calls[1][0].data).toMatchObject({ beforeValue: { symbol: null }, afterValue: { symbol: "KH" } });
  });

  it("makes a free code from the sign when HR gives none", async () => {
    const { prisma, service } = setup();
    await service.create({ name: "Con ốm", symbol: "CÔ" });
    expect(prisma.leaveType.create.mock.calls[0][0].data.code).toBe("leave_co");
    prisma.leaveType.findMany.mockResolvedValueOnce([{ ...annual, code: "leave_co" }]);
    await service.create({ name: "Con ốm", symbol: "CÔ" });
    expect(prisma.leaveType.create.mock.calls[1][0].data.code).toBe("leave_co_2");
  });

  it("lists what changed in each edit", async () => {
    const { prisma, service } = setup();
    const row = { id: "a", createdAt: new Date(), employee: null, actorAccount: { displayName: "HR" } };
    prisma.auditLog.findMany.mockResolvedValue([
      { ...row, action: "leave_type.update", beforeValue: { symbol: "CÔ", paid: true, updatedAt: "1" }, afterValue: { symbol: "SÔ", paid: true, updatedAt: "2" } },
      { ...row, action: "leave_type.create", beforeValue: null, afterValue: { symbol: "CÔ" } }
    ]);
    const result = await service.history("1", { action: "update" });
    expect(prisma.auditLog.findMany.mock.calls[0][0].where).toMatchObject({ entityId: "1", entityType: "LeaveType", action: { in: ["leave_type.update"] } });
    expect(result.entries.map((entry) => [entry.action, entry.actor, entry.changedFields])).toEqual([["update", "HR", ["Ký hiệu"]], ["create", "HR", []]]);
    expect(result.nextPage).toBeNull();
  });

  it.each([
    ["the same column after removing accents", { code: "other", symbol: "O" }],
    ["another type's code", { code: "other", symbol: "Sick" }],
    ["a code equal to another type's sign", { code: "p", symbol: "X" }]
  ])("rejects %s", async (_name, type) => {
    const { prisma, service } = setup();
    await expect(service.create({ name: "Khác", ...type })).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.leaveType.create).not.toHaveBeenCalled();
  });

  it("keeps a sign that a saved formula reads, but not one it only resembles", async () => {
    const used = setup("SUM(DATES!leave_type_p)");
    await expect(used.service.update("1", { symbol: "PN" })).rejects.toThrow(/Mẫu QA.*LEAVE_TYPE_ANNUAL/);
    expect(used.prisma.leaveType.update).not.toHaveBeenCalled();
    await used.service.update("1", { symbol: "p", name: "Phép năm" });
    for (const formula of ["LEAVE_TYPE_PX", "LEAVE_TYPE_ANNUAL"]) {
      const { prisma, service } = setup(formula);
      await service.update("1", { symbol: "PN" });
      expect(prisma.leaveType.update).toHaveBeenCalled();
    }
  });
});
