import { validate } from "class-validator";
import { plainToInstance } from "class-transformer";
import { OvertimeReasonsController } from "./overtime-reasons.controller";
import { overtimePunchesRequired, readOvertimeRules, type OvertimePunchMode } from "./overtime-rules";

describe("LV-34 overtime punch rules", () => {
  const strict = { requiredPunches: true }, loose = { requiredPunches: false };
  it.each<[OvertimePunchMode, typeof strict | undefined, boolean | undefined, boolean]>([
    ["default_yes", undefined, undefined, true], ["default_yes", undefined, false, false],
    ["default_no", undefined, undefined, false], ["default_no", undefined, true, true], ["default_no", strict, false, true],
    ["always", loose, false, true], ["never", strict, true, false],
    ["by_reason", strict, false, true], ["by_reason", loose, true, false]
  ])("%s with reason %o and request %s gives %s", (mode, reason, requested, expected) => {
    expect(overtimePunchesRequired(mode, reason, requested)).toBe(expected);
  });

  it("falls back to the previous behaviour when nothing or an unknown mode is saved", async () => {
    for (const payload of [null, [], { punchMode: "other", reasonRequired: "yes" }]) {
      expect(await readOvertimeRules({ adminSetting: { findUnique: async () => ({ payload }) } } as never)).toEqual({ punchMode: "default_no", reasonRequired: false });
    }
  });
});

describe("LV-34 overtime reason catalogue", () => {
  const user = { account: { id: "acc", employeeId: "emp" } } as never;
  const draft = { name: " Giao hàng ", active: true, maximum: null, period: "month", requiredPunches: true, departmentIds: ["gone"], positionIds: [], accountIds: [],
    description: "<p>a</p><script>x</script>", breaks: [{ toTime: "13:00", fromTime: "12:00" }] };
  function setup(rows: Record<string, unknown>[]) {
    const audits: Record<string, unknown>[] = [];
    const tx = {
      $executeRaw: jest.fn(),
      overtimeReason: {
        findFirst: async ({ where }: { where: { name: { equals: string }; id?: { not: string } } | { name?: undefined; id: string; archived: boolean } }) => structuredClone(rows.find(row => where.name
          ? String(row.name).toLowerCase() === where.name.equals.toLowerCase() && row.id !== where.id?.not
          : row.id === where.id && row.archived === where.archived) ?? null),
        update: async ({ where, data }: { where: { id: string; version: number }; data: Record<string, unknown> }) => Object.assign(rows.find(row => row.id === where.id)!, data, { version: where.version + 1 }),
        create: async ({ data }: { data: Record<string, unknown> }) => { const row = { id: "new" + rows.length, version: 1, archived: false, ...data }; rows.push(row); return row; }
      },
      department: { count: async ({ where }: { where: { id: { in: string[] } } }) => where.id.in.filter((id: string) => id !== "gone").length },
      jobPosition: { count: async () => 0 }, userAccount: { count: async () => 0 },
      auditLog: { create: async ({ data }: { data: Record<string, unknown> }) => audits.push(data) }
    };
    const controller = new OvertimeReasonsController({ $transaction: <T>(run: (client: typeof tx) => Promise<T>) => run(tx) } as never, { contextFields: () => ({}) } as never);
    return { controller, audits, rows };
  }
  const saved = () => ({ id: "r", version: 2, archived: false, ...draft, name: "Giao hàng", description: "<p>a</p>" });

  it("cleans the note, records who created it and refuses an inactive target", async () => {
    const { controller, rows } = setup([]);
    await expect(controller.create(user, draft as never)).rejects.toThrow("không còn hoạt động");
    await controller.create(user, { ...draft, departmentIds: ["d"] } as never);
    expect(rows[0]).toMatchObject({ name: "Giao hàng", description: "<p>a</p>", createdById: "acc" });
    await expect(controller.create(user, { ...draft, name: "GIAO HÀNG", departmentIds: [] } as never)).rejects.toThrow("đã tồn tại");
  });

  it("updates by version, keeps a target that became inactive and logs only what changed", async () => {
    const { controller, audits } = setup([{ ...saved(), breaks: [{ toTime: "13:00", fromTime: "12:00" }] }]);
    await expect(controller.update(user, "r", { ...draft, version: 1 } as never)).rejects.toThrow("đã thay đổi");
    expect(await controller.update(user, "r", { ...draft, maximum: 3, version: 2 } as never)).toMatchObject({ version: 3 });
    expect(audits[0]).toMatchObject({ action: "attendance.overtime_reason.update", actorAccountId: "acc", afterValue: { changedFields: ["Tối đa"] } });
    await expect(controller.update(user, "other", { ...draft, version: 2 } as never)).rejects.toThrow("Không tìm thấy");
  });

  it("archives a deleted reason and lets its name be used again", async () => {
    const { controller, rows, audits } = setup([saved()]);
    await controller.remove(user, "r", { version: 2 });
    expect(rows[0]).toMatchObject({ archived: true, active: false, updatedById: "acc" });
    expect(audits[0]).toMatchObject({ action: "attendance.overtime_reason.delete", beforeValue: { name: "Giao hàng" } });
    await controller.create(user, { ...draft, departmentIds: [] } as never);
    expect(rows).toHaveLength(2);
  });

  it("accepts an empty maximum and only week or month", async () => {
    const [, dto] = Reflect.getMetadata("design:paramtypes", OvertimeReasonsController.prototype, "create");
    const errors = async (patch: object) => (await validate(plainToInstance(dto, { ...draft, ...patch }) as object)).map(error => error.property);
    expect(await errors({})).toEqual([]);
    expect(await errors({ period: "year", maximum: 0 })).toEqual(["maximum", "period"]);
  });
});
