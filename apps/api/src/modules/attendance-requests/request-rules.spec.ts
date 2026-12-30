import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { changedSettings, OvertimePolicyController } from "./overtime-policy.controller";
import { assertAttendanceSubmission, assertRequestDescription, assertRequestTiming, assertRequestTypeEnabled, readRequestRules } from "./request-rules";
import { dbDate } from "./request-day";

function db(payload: unknown, events: Record<string, unknown>[] = []) {
  return {
    adminSetting: { findUnique: async () => ({ payload }) },
    attendancePolicy: { findUnique: async () => ({ timezone: "Asia/Ho_Chi_Minh" }) },
    employee: { findUnique: async () => ({ startDate: new Date("2020-01-01"), status: "active", employmentState: null, employmentEvents: events, terminations: [] }) }
  } as never;
}
const rule = (type: string, patch: object) => ({ types: { [type]: patch } });

describe("AT-24 attendance submission", () => {
  it("checks every source shift but preserves a paired exchange with a day off", async () => {
    const tx = db(null);
    const assigned = { fromShift: { id: "morning" } };
    await expect(assertAttendanceSubmission(tx, "shift_change", assigned)).resolves.toBeUndefined();
    await expect(assertAttendanceSubmission(tx, "shift_change", { entries: [assigned, { fromShift: null }] })).rejects.toThrow("chưa được phân ca");
    await expect(assertAttendanceSubmission(tx, "shift_change", { fromShift: null, exchange: { employeeId: "other" } })).resolves.toBeUndefined();
  });

  it("requires both times in every trip and a reason for each extra shift, independent of the description", async () => {
    const tx = db(null);
    const full = { fromTime: "08:00", toTime: "17:00" };
    for (const partial of [{}, { fromTime: "08:00" }, { toTime: "17:00" }]) {
      await expect(assertAttendanceSubmission(tx, "business_trip", { ranges: [full, partial] })).rejects.toThrow("giờ kết thúc");
    }
    await expect(assertAttendanceSubmission(tx, "business_trip", { ranges: [full] })).resolves.toBeUndefined();
    const valid = { rowReason: "Hỗ trợ" };
    await expect(assertAttendanceSubmission(tx, "shift_extension", { entries: [valid, { rowReason: "  " }], reason: "Mô tả" })).rejects.toThrow("từng ca tăng");
    await expect(assertAttendanceSubmission(tx, "shift_extension", { entries: [valid] })).resolves.toBeUndefined();
    await expect(assertAttendanceSubmission(tx, "shift_registration", { entries: [{}] })).resolves.toBeUndefined();
  });

  it("checks only enabled directions for a fixed regime and accepts a flexible total", async () => {
    const tx = db([{ code: "both", late: 30, early: 30 }, { code: "late", late: 30, early: 0 }]);
    const form = { reasonCode: "both", flexible: false, late: 15, early: 0 };
    await expect(assertAttendanceSubmission(tx, "work_regime", form)).rejects.toThrow("về sớm");
    await expect(assertAttendanceSubmission(tx, "work_regime", { ...form, late: 0, early: 15 })).rejects.toThrow("đi muộn");
    await expect(assertAttendanceSubmission(tx, "work_regime", { ...form, early: 15 })).resolves.toBeUndefined();
    await expect(assertAttendanceSubmission(tx, "work_regime", { ...form, reasonCode: "late" })).resolves.toBeUndefined();
    await expect(assertAttendanceSubmission(tx, "work_regime", { ...form, flexible: true, late: 0, total: 15 })).resolves.toBeUndefined();
  });
});

describe("LV-38 request rules", () => {
  beforeAll(() => jest.useFakeTimers({ now: new Date("2026-12-17T03:00:00Z") }));
  afterAll(() => jest.useRealTimers());
  const timing = (type: string, patch: object, date: string, events?: Record<string, unknown>[], dates = [date]) =>
    assertRequestTiming(db(rule(type, patch), events), type, "staff", [dbDate(date)], dates);

  it("keeps what each form asked for when nothing is saved", async () => {
    const rules = await readRequestRules(db(null));
    expect(rules).toMatchObject({ blockLateEdit: false, extensionPunchMode: "default_no" });
    expect(Object.entries(rules.types).filter(([, { descriptionRequired }]) => !descriptionRequired).map(([type]) => type)).toEqual(["leave", "checkin_out", "shift_extension"]);
    expect(Object.values(rules.types).every(({ enabled, minDays, maxDays, blockLongLeave }) => enabled && minDays === null && maxDays === null && !blockLongLeave)).toBe(true);
  });

  it("turns a request type off, and leaves internal types alone", async () => {
    const off = db(rule("absence", { enabled: false }));
    await expect(assertRequestTypeEnabled(off, "absence")).rejects.toThrow("Đơn vắng mặt đang tắt");
    await expect(assertRequestTypeEnabled(off, "leave")).resolves.toBeUndefined();
    await expect(assertRequestTypeEnabled(off, "profile_change")).resolves.toBeUndefined();
  });

  it("asks for the request a number of days ahead, as in the 1Office example", async () => {
    await expect(timing("leave", { minDays: 2 }, "2026-12-19")).resolves.toBeUndefined();
    await expect(timing("leave", { minDays: 2 }, "2026-12-18")).rejects.toThrow("phải tạo trước 2 ngày, muộn nhất ngày 16/12/2026");
    await expect(timing("leave", { minDays: 0 }, "2026-12-01")).resolves.toBeUndefined();
  });

  it("stops a request made too long after", async () => {
    await expect(timing("overtime", { maxDays: 2 }, "2026-12-15")).resolves.toBeUndefined();
    await expect(timing("overtime", { maxDays: 2 }, "2026-12-14")).rejects.toThrow("chỉ được tạo muộn nhất ngày 16/12/2026");
    await expect(timing("overtime", { maxDays: 0 }, "2026-12-16")).rejects.toThrow("muộn nhất");
    await expect(timing("checkin_out", { minDays: 5, maxDays: 3 }, "2026-12-14")).resolves.toBeUndefined();
  });

  it("counts a resignation from the day after the last working day", async () => {
    await expect(timing("resignation", { minDays: 30 }, "2027-01-15")).resolves.toBeUndefined();
    await expect(timing("resignation", { minDays: 30 }, "2027-01-14")).rejects.toThrow("từ ngày 15/01/2027");
  });

  it("refuses days on long leave, but not maternity leave", async () => {
    const away = (status: string) => [{ id: "e", status, startsOn: new Date("2026-12-10"), endsOn: new Date("2026-12-20"), createdAt: new Date("2026-12-01") }];
    const on = { blockLongLeave: true };
    await expect(timing("leave", on, "2026-12-18", away("LEAVE_SICK"))).rejects.toThrow("Ngày 18/12/2026 nhân sự đang nghỉ ốm đau");
    await expect(timing("leave", on, "2026-12-09", away("LEAVE_UNPAID"), ["2026-12-09", "2026-12-10"])).rejects.toThrow("Ngày 10/12/2026");
    await expect(timing("leave", on, "2026-12-21", away("LEAVE_SICK"))).resolves.toBeUndefined();
    await expect(timing("leave", on, "2026-12-18", away("LEAVING"))).resolves.toBeUndefined();
    await expect(timing("leave", {}, "2026-12-18", away("LEAVE_SICK"))).resolves.toBeUndefined();
    await expect(timing("resignation", on, "2026-12-18", away("LEAVE_SICK"))).resolves.toBeUndefined();
  });

  it("reads the description where each form keeps it", async () => {
    await expect(assertRequestDescription(db(null), "business_trip", { purpose: " " })).rejects.toThrow("Hãy nhập mô tả đơn công tác.");
    await expect(assertRequestDescription(db(null), "resignation", { reason: "x", handover: "y" })).resolves.toBeUndefined();
    await expect(assertRequestDescription(db(rule("checkin_out", { descriptionRequired: true })), "checkin_out", { reason: "quên" })).rejects.toThrow("mô tả");
    await expect(assertRequestDescription(db(rule("absence", { descriptionRequired: false })), "absence", {})).resolves.toBeUndefined();
  });
});

describe("LV-38 general settings", () => {
  const admin = { account: { id: "acc", employeeId: "emp", adminRole: "system_admin" } } as never;
  function setup() {
    const store = new Map<string, unknown>();
    type Audit = { afterValue: { changedFields: string[] } };
    const audits: Audit[] = [];
    const tx = {
      $executeRaw: jest.fn(),
      adminSetting: {
        findUnique: async ({ where }: { where: { key: string } }) => store.has(where.key) ? { payload: structuredClone(store.get(where.key)) } : null,
        upsert: async ({ where, update }: { where: { key: string }; update: { payload: unknown } }) => { store.set(where.key, structuredClone(update.payload)); }
      },
      department: { count: async ({ where }: { where: { id: { in: string[] } } }) => where.id.in.filter((id: string) => id !== "gone").length },
      auditLog: { create: async ({ data }: { data: Audit }) => audits.push(data) }
    };
    const controller = new OvertimePolicyController({ ...tx, $transaction: <T>(run: (client: typeof tx) => Promise<T>) => run(tx) } as never, { contextFields: () => ({}) } as never);
    return { controller, audits };
  }

  it("saves the page in one go and logs only what changed", async () => {
    const { controller, audits } = setup();
    const { limits, rules, general } = await controller.policy(admin);
    const draft = { enabled: false, limits, rules, general };
    await controller.save(admin, structuredClone(draft) as never);
    expect(audits).toHaveLength(0);
    const next = structuredClone(draft);
    next.general.types.leave.minDays = 2;
    next.limits = { countExtensions: false, rows: [{ departmentId: "sales", year: 18000 }, { departmentId: "empty" }] };
    const result = await controller.save(admin, next as never);
    expect(result).toMatchObject({ general: { types: { leave: { minDays: 2 } } }, limits: { countExtensions: false, rows: [{ departmentId: "sales", year: 18000 }] } });
    expect(audits[0].afterValue.changedFields).toEqual([
      "Số ngày tối thiểu tính đến thời điểm nghỉ, nhân viên có thể làm đơn",
      "Số giờ tối đa nhân viên được phép làm thêm", "Cho phép cộng dồn giờ tăng ca vào giới hạn làm thêm"
    ]);
    expect(changedSettings(result, result)).toEqual([]);
  });

  it("saves the LV-40 settings, each request type in one row only", async () => {
    const { controller, audits } = setup();
    const { rules, limits, general } = await controller.policy(admin);
    expect(general).toMatchObject({ leave: { hourly: false, splitDays: true }, autoReject: { days: null, overrides: [] }, onBehalf: null, absenceActualPunches: false, checkinNaturalMonth: false });
    const save = (patch: object) => controller.save(admin, { enabled: false, rules, limits, general: { ...structuredClone(general), ...patch } } as never);
    const result = await save({
      leave: { ...general.leave, blockDayOff: true, actualDays: true }, onBehalf: "everyone",
      autoReject: { days: 5, overrides: [{ types: ["leave", "absence"], days: null }] }
    });
    // Blocking days off also switches counting calendar days off.
    expect(result.general).toMatchObject({ leave: { blockDayOff: true, actualDays: false }, onBehalf: "everyone", autoReject: { days: 5, overrides: [{ types: ["leave", "absence"], days: null }] } });
    expect(audits[0].afterValue.changedFields).toEqual([
      "Không cho phép tạo đơn xin nghỉ vào ngày nghỉ tuần hoặc nghỉ lễ",
      "Thời gian để hệ thống sẽ tự động chuyển các đơn từ đang ở trạng thái chờ duyệt sang không duyệt sau khi chốt đơn từ",
      "Tùy chỉnh tự động chuyển các đơn từ đang ở trạng thái chờ duyệt sang không duyệt sau khi chốt đơn từ",
      "Người được phép tạo hộ đơn từ"
    ]);
    await expect(save({ autoReject: { days: 5, overrides: [{ types: ["leave"], days: 1 }, { types: ["leave"], days: 3 }] } })).rejects.toThrow("một dòng tùy chỉnh");
  });

  it("refuses two rows for a department, an unknown department and other accounts", async () => {
    const { controller } = setup();
    const { rules, general } = await controller.policy(admin);
    const save = (rows: object[], user = admin) => controller.save(user, { enabled: false, rules, general, limits: { countExtensions: true, rows } } as never);
    await expect(save([{ departmentId: "a", year: 1 }, { departmentId: "a", month: 1 }])).rejects.toThrow("chỉ có một dòng");
    await expect(save([{ departmentId: "gone", year: 1 }])).rejects.toThrow("không tồn tại");
    await expect(save([], { account: { adminRole: "user" } } as never)).rejects.toThrow("quản trị hệ thống");
  });

  it("validates every request type", async () => {
    const { controller } = setup();
    const { rules, limits, general } = await controller.policy(admin);
    const [, dto] = Reflect.getMetadata("design:paramtypes", OvertimePolicyController.prototype, "save");
    const problems = async (value: object) => (await validate(plainToInstance(dto, { enabled: false, rules, limits, general: value }) as object, { whitelist: true, forbidNonWhitelisted: true })).length;
    expect(await problems(general)).toBe(0);
    expect(await problems({ ...general, types: { ...general.types, leave: undefined } })).toBe(1);
    expect(await problems({ ...general, types: { ...general.types, leave: { ...general.types.leave, minDays: -1 } } })).toBe(1);
    expect(await problems({ ...general, extensionPunchMode: "by_reason" })).toBe(1);
    expect(await problems({ ...general, autoReject: { days: 2, overrides: [] } })).toBe(1);
    expect(await problems({ ...general, autoReject: { days: 1, overrides: [{ types: ["leave"], days: null }] }, onBehalf: "branch" })).toBe(0);
    expect(await problems({ ...general, onBehalf: "someone" })).toBe(1);
  });
});
