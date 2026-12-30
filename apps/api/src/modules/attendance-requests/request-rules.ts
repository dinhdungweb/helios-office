import { BadRequestException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { addDays } from "../attendance/engine/zoned-time";
import { resolveEmploymentTimeline, type EmployeeEmploymentStatus } from "../employees/employee-employment-timeline";
import { overtimePunchModes, type OvertimePunchMode } from "./overtime-rules";
import { isoDate, timeZoneOf, todayIn, type Tx } from "./request-day";
import { getWorkRegimeReasons } from "./work-regime-reasons";

export const requestRulesKey = "requests.general_rules";

// LV-38: 1Office → Đơn từ → Cài đặt chung. `noun` and `time` are the words it uses for each type and
// `description` is where the form's "Mô tả" is kept. `describe` keeps what each form asked for before.
export const ruledRequests = {
  leave: { name: "Đơn xin nghỉ", noun: "xin nghỉ", time: "nghỉ", description: "reason", describe: false },
  absence: { name: "Đơn vắng mặt", noun: "vắng mặt", time: "vắng mặt", description: "reason", describe: true },
  overtime: { name: "Đơn làm thêm", noun: "làm thêm", time: "làm thêm", description: "reason", describe: true },
  checkin_out: { name: "Đơn checkin/out", noun: "checkin/out", time: "quên checkin/out", description: "description", describe: false },
  shift_change: { name: "Đơn đổi ca", noun: "đổi ca", time: "đổi ca", description: "reason", describe: true },
  shift_extension: { name: "Đơn tăng ca", noun: "tăng ca", time: "tăng ca", description: "reason", describe: false },
  shift_registration: { name: "Đơn đăng ký ca", noun: "đăng ký ca", time: "đăng ký ca", description: "reason", describe: true },
  business_trip: { name: "Đơn công tác", noun: "công tác", time: "công tác", description: "purpose", describe: true },
  work_regime: { name: "Đơn theo chế độ", noun: "theo chế độ", time: "nghỉ chế độ", description: "reason", describe: true },
  resignation: { name: "Đơn thôi việc", noun: "thôi việc", time: "thôi việc", description: "handover", describe: true }
} as const;
export type RuledRequestType = keyof typeof ruledRequests;
export const ruledRequestTypes = Object.keys(ruledRequests) as RuledRequestType[];
export const isRuledRequest = (type: string): type is RuledRequestType => Object.hasOwn(ruledRequests, type);

export type RequestRule = { enabled: boolean; minDays: number | null; maxDays: number | null; descriptionRequired: boolean; blockLongLeave: boolean };
// LV-40: settings that change how leave and time out are counted.
export type LeaveRequestRules = { hourly: boolean; blockUnassigned: boolean; blockDayOff: boolean; actualDays: boolean; splitDays: boolean };
export const autoRejectDays = [1, 3, 5, 7, 10] as const;
// `days` null = never ("Không giới hạn").
export type AutoRejectRule = { days: number | null; overrides: { types: RuledRequestType[]; days: number | null }[] };
// Who may create a request for someone else. null = whoever manages requests.
export const onBehalfModes = ["all", "company", "branch", "department", "everyone"] as const;
export type OnBehalfMode = (typeof onBehalfModes)[number];
export type RequestRules = {
  types: Record<RuledRequestType, RequestRule>;
  blockLateEdit: boolean;
  extensionPunchMode: Exclude<OvertimePunchMode, "by_reason">;
  leave: LeaveRequestRules;
  absenceActualPunches: boolean;
  checkinNaturalMonth: boolean;
  autoReject: AutoRejectRule;
  onBehalf: OnBehalfMode | null;
};
export const extensionPunchModes = overtimePunchModes.filter((mode) => mode !== "by_reason");

const longLeaveStatuses = new Set<EmployeeEmploymentStatus>(["LEAVE_UNPAID", "LEAVE_ARMY", "LEAVE_STUDY", "LEAVE_SICK"]);
const dayCount = (value: unknown) => typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;
const shown = (date: string) => date.split("-").reverse().join("/");

export async function readRequestRules(db: Pick<Prisma.TransactionClient, "adminSetting">): Promise<RequestRules> {
  const saved = (await db.adminSetting.findUnique({ where: { key: requestRulesKey }, select: { payload: true } }))?.payload as
    { types?: Partial<Record<RuledRequestType, Partial<RequestRule>>>; blockLateEdit?: boolean; extensionPunchMode?: string;
      leave?: Partial<LeaveRequestRules>; absenceActualPunches?: boolean; checkinNaturalMonth?: boolean; autoReject?: Partial<AutoRejectRule>; onBehalf?: string | null } | null | undefined;
  const types = Object.fromEntries(ruledRequestTypes.map((type) => {
    const rule = saved?.types?.[type];
    return [type, {
      enabled: rule?.enabled !== false,
      minDays: type === "checkin_out" ? null : dayCount(rule?.minDays),
      maxDays: dayCount(rule?.maxDays),
      descriptionRequired: typeof rule?.descriptionRequired === "boolean" ? rule.descriptionRequired : ruledRequests[type].describe,
      blockLongLeave: type !== "resignation" && rule?.blockLongLeave === true
    }];
  })) as Record<RuledRequestType, RequestRule>;
  return {
    types,
    blockLateEdit: saved?.blockLateEdit === true,
    extensionPunchMode: extensionPunchModes.find((mode) => mode === saved?.extensionPunchMode) ?? "default_no",
    leave: normalizeLeaveRules(saved?.leave),
    absenceActualPunches: saved?.absenceActualPunches === true,
    checkinNaturalMonth: saved?.checkinNaturalMonth === true,
    autoReject: {
      days: rejectDays(saved?.autoReject?.days),
      overrides: (saved?.autoReject?.overrides ?? []).map(({ types, days }) => ({ types: types.filter(isRuledRequest), days: rejectDays(days) })).filter(({ types }) => types.length)
    },
    onBehalf: onBehalfModes.find((mode) => mode === saved?.onBehalf) ?? null
  };
}

const rejectDays = (value: unknown) => autoRejectDays.find((days) => days === value) ?? null;

// Counting days off needs them to be allowed, so either block switches it off (as 1Office says).
export function normalizeLeaveRules(saved?: Partial<LeaveRequestRules> | null): LeaveRequestRules {
  const blockUnassigned = saved?.blockUnassigned === true;
  const blockDayOff = saved?.blockDayOff === true;
  return {
    hourly: saved?.hourly === true, blockUnassigned, blockDayOff,
    actualDays: saved?.actualDays === true && !blockUnassigned && !blockDayOff,
    splitDays: saved?.splitDays !== false
  };
}

export async function assertRequestTypeEnabled(tx: Tx, type: string) {
  if (!isRuledRequest(type)) return;
  if (!(await readRequestRules(tx)).types[type].enabled) throw new BadRequestException(`${ruledRequests[type].name} đang tắt, không tạo được đơn này.`);
}

// `starts` are the first days to check against the creation window, `dates` every day the request touches.
export async function assertRequestTiming(tx: Tx, type: string, requesterId: string, starts: (Date | null | undefined)[], dates: string[]) {
  if (!isRuledRequest(type)) return;
  const rule = (await readRequestRules(tx)).types[type];
  const { name } = ruledRequests[type];
  if (rule.minDays || rule.maxDays !== null) {
    const today = todayIn(await timeZoneOf(tx));
    for (const start of starts) {
      if (!start) continue;
      // The request keeps the last working day; the resignation itself starts the day after.
      const from = type === "resignation" ? addDays(isoDate(start), 1) : isoDate(start);
      if (rule.minDays && addDays(today, rule.minDays) > from) {
        throw new BadRequestException(`${name} từ ngày ${shown(from)} phải tạo trước ${rule.minDays} ngày, muộn nhất ngày ${shown(addDays(from, -rule.minDays))}.`);
      }
      if (rule.maxDays !== null && today > addDays(from, rule.maxDays)) {
        throw new BadRequestException(`${name} từ ngày ${shown(from)} chỉ được tạo muộn nhất ngày ${shown(addDays(from, rule.maxDays))}.`);
      }
    }
  }
  if (rule.blockLongLeave && dates.length) await assertNotOnLongLeave(tx, requesterId, dates, name);
}

async function assertNotOnLongLeave(tx: Tx, employeeId: string, dates: string[], name: string) {
  const person = await tx.employee.findUnique({
    where: { id: employeeId },
    select: {
      startDate: true, status: true,
      employmentState: { select: { baseStatus: true } },
      employmentEvents: { where: { cancelledAt: null } },
      terminations: { where: { cancelledAt: null }, select: { id: true, lastWorkingDate: true, createdAt: true } }
    }
  });
  if (!person?.employmentEvents.length) return;
  const timeline = { ...person, baseStatus: person.employmentState?.baseStatus, events: person.employmentEvents };
  for (const date of [...new Set(dates)].sort()) {
    const { status, label } = resolveEmploymentTimeline(timeline, date);
    if (longLeaveStatuses.has(status)) throw new BadRequestException(`Ngày ${shown(date)} nhân sự đang ${label.toLocaleLowerCase("vi")}, không tạo được ${name.toLocaleLowerCase("vi")}.`);
  }
}

// Check the normalized payload on submission. Drafts may be incomplete and
// old approved requests must remain readable and reversible.
export async function assertAttendanceSubmission(tx: Tx, type: string, payload: unknown) {
  if (type === "shift_change") {
    // An exchange may include a day off. A direct change needs a source shift on each date.
    type Change = { fromShift?: { id: string } | null; exchange?: { employeeId: string } };
    const item = payload as Change & { entries?: Change[] };
    if ((item.entries ?? [item]).some(({ fromShift, exchange }) => !exchange && !fromShift?.id)) {
      throw new BadRequestException("Ngày cần đổi chưa được phân ca. Hãy chọn ngày có ca làm việc.");
    }
  }
  if (type === "business_trip") {
    const ranges = (payload as { ranges?: Array<{ fromTime?: string; toTime?: string }> })?.ranges;
    if (!ranges?.length || ranges.some(({ fromTime, toTime }) => !fromTime || !toTime)) {
      throw new BadRequestException("Hãy nhập đủ giờ bắt đầu và giờ kết thúc cho từng khoảng công tác.");
    }
  }
  if (type === "shift_extension") {
    const entries = (payload as { entries?: Array<{ rowReason?: string }> })?.entries;
    if (!entries?.length || entries.some(({ rowReason }) => !rowReason?.trim())) {
      throw new BadRequestException("Hãy chọn lý do cho từng ca tăng.");
    }
  }
  if (type === "work_regime") {
    const form = payload as { reasonCode: string; flexible: boolean; late: number; early: number };
    const rule = (await getWorkRegimeReasons(tx)).find(({ code }) => code === form.reasonCode);
    if (!rule) throw new BadRequestException("Chọn lý do đang dùng.");
    if (!form.flexible && rule.late > 0 && !form.late) throw new BadRequestException("Hãy nhập thời gian đi muộn.");
    if (!form.flexible && rule.early > 0 && !form.early) throw new BadRequestException("Hãy nhập thời gian về sớm.");
  }
}

export async function assertRequestDescription(tx: Tx, type: string, payload: unknown) {
  if (!isRuledRequest(type) || !(await readRequestRules(tx)).types[type].descriptionRequired) return;
  const text = (payload as Record<string, unknown> | null)?.[ruledRequests[type].description];
  if (typeof text !== "string" || !text.trim()) throw new BadRequestException(`Hãy nhập mô tả ${ruledRequests[type].name.toLocaleLowerCase("vi")}.`);
}
