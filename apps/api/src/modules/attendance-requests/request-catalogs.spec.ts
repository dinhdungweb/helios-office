import { catalogFields, RequestCatalogsController } from "./request-catalogs.controller";
import { appliesToPerson, catalogPeriod, readCatalog, type CatalogItem } from "./request-catalogs";

const person = { departmentId: "d", positionId: "p", userAccountId: "a", contractTypeIds: ["c"] };
const item = (patch: Partial<CatalogItem>) => patch as CatalogItem;
const base = { name: " Quên thẻ ", active: true };

function setup(saved: unknown = null) {
  const store: { payload: unknown } = { payload: saved };
  const logs: { action: string; afterValue: { changedFields: string[] } }[] = [];
  const tx = {
    $executeRaw: async () => 0,
    adminSetting: { findUnique: async () => store, upsert: async ({ update }: { update: { payload: unknown } }) => { store.payload = JSON.parse(JSON.stringify(update.payload)); } },
    department: { count: async () => 0 },
    auditLog: { create: async ({ data }: { data: never }) => { logs.push(data); } }
  };
  const prisma = { ...tx, userAccount: { findMany: async () => [{ id: "acc", displayName: "Quản trị" }] }, $transaction: async (run: (client: typeof tx) => unknown) => run(tx) };
  const user = { account: { id: "acc", employeeId: "hr" } } as never;
  return { controller: new RequestCatalogsController(prisma as never, { contextFields: () => ({}) } as never), user, logs, store };
}

describe("LV-40 request catalogs", () => {
  it("applies to everybody, to who matches every list, or to the people named", () => {
    expect(appliesToPerson(person, item({}))).toBe(true);
    expect(appliesToPerson(person, item({ departmentIds: ["d"], contractTypeIds: ["c"] }))).toBe(true);
    expect(appliesToPerson(person, item({ departmentIds: ["d"], contractTypeIds: ["x"] }))).toBe(false);
    expect(appliesToPerson(person, item({ departmentIds: ["x"], accountIds: ["a"] }))).toBe(true);
    expect(appliesToPerson(person, item({ accountIds: ["b"] }))).toBe(false);
  });

  it("counts months from the leave settings unless calendar months are chosen", async () => {
    const tx = (checkinNaturalMonth: boolean) => ({
      adminSetting: { findUnique: async () => ({ payload: { checkinNaturalMonth } }) },
      leavePolicySettings: { findUnique: async () => ({ monthlyStartDay: 26 }) }
    }) as never;
    expect(await catalogPeriod(tx(false), "checkin", "2026-12-10", "month")).toEqual(["2026-11-26", "2026-12-26"]);
    expect(await catalogPeriod(tx(true), "checkin", "2026-12-10", "month")).toEqual(["2026-12-01", "2027-01-01"]);
    expect(await catalogPeriod(tx(false), "trip", "2026-12-10", "month")).toEqual(["2026-12-01", "2027-01-01"]);
    expect(await catalogPeriod(tx(false), "checkin", "2026-12-10", "day")).toEqual(["2026-12-10", "2026-12-11"]);
    expect(await catalogPeriod(tx(false), "checkin", "2026-12-10", "week")).toEqual(["2026-12-07", "2026-12-14"]);
  });

  it("keeps only the fields of the list", () => {
    expect(catalogFields("transport", { ...base, amount: 5 })).toEqual({ name: "Quên thẻ", active: true });
    expect(catalogFields("checkin", { ...base, period: "week" })).toMatchObject({ maximum: null, period: "week", fined: false, departmentIds: [] });
    expect(() => catalogFields("checkin", { ...base, period: "year" })).toThrow("Đơn vị không hợp lệ");
    expect(() => catalogFields("label", { ...base, color: "red" })).toThrow("Màu nhãn");
  });

  it("starts from the 1Office list, then keeps what is added, changed and deleted", async () => {
    const { controller, user, logs, store } = setup();
    const [plane] = (await controller.list("transport")).items;
    expect(plane.name).toBe("Máy bay");
    await controller.create(user, "transport", { items: [{ name: "Taxi", active: true }, { name: "Đi bộ", active: false }] });
    expect((store.payload as CatalogItem[]).map(({ name }) => name).slice(0, 3)).toEqual(["Taxi", "Đi bộ", "Máy bay"]);
    await expect(controller.create(user, "transport", { items: [{ name: "taxi", active: true }] })).rejects.toThrow("đã tồn tại");
    await controller.update(user, "transport", plane.id, { name: "Máy bay", active: false, version: 1 });
    await expect(controller.update(user, "transport", plane.id, { name: "X", active: true, version: 1 })).rejects.toThrow("đã thay đổi");
    expect(logs.at(-1)).toMatchObject({ action: "attendance.request_catalog.update", afterValue: { changedFields: ["Trạng thái"] } });
    await controller.remove(user, "transport", plane.id, { version: 2 });
    expect((await controller.list("transport")).items.some(({ id }) => id === plane.id)).toBe(false);
    expect((await controller.list("transport")).items[0]).toMatchObject({ name: "Taxi", creatorName: "Quản trị", updaterName: null });
  });

  it("refuses unknown lists and inactive targets", async () => {
    const { controller, user } = setup();
    await expect(controller.list("nope")).rejects.toThrow("Không tìm thấy danh mục");
    await expect(controller.create(user, "checkin", { items: [{ ...base, period: "day", departmentIds: ["gone"] }] })).rejects.toThrow("không còn hoạt động");
  });

  it("keeps the timesheet code of the built-in check-in reasons", async () => {
    const { controller, user } = setup();
    const changed = await controller.update(user, "checkin", "checkin-no-finger", { name: "Quên vân tay", active: true, period: "week", maximum: 3, version: 1 }) as CatalogItem;
    expect(changed).toMatchObject({ code: "NO_FINGER", maximum: 3, period: "week", version: 2 });
    expect(await readCatalog({ adminSetting: { findUnique: async () => null } } as never, "label")).toEqual([]);
  });
});
