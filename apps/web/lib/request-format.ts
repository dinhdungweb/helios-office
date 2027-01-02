import type { ThreadFields } from "./discussion";

// Types and labels of requests (Phase 3), shared by server loaders and client components.

export type RequestStatus = "draft" | "pending" | "returned" | "approved" | "rejected" | "cancelled";
export type RequestBox = "mine" | "to_approve" | "processed" | "following" | "department" | "all";

export type Person = { id: string; code?: string; fullName: string; avatarUrl?: string | null; department?: { id: string; name: string } | null;
  position?: { id: string; name: string } | null; jobTitle?: { id: string; name: string } | null };

export type RequestSummary = {
  id: string;
  code: string;
  type: string;
  typeLabel: string;
  subType: string | null;
  status: RequestStatus;
  title: string;
  fromDate: string | null;
  toDate: string | null;
  quantity: number | null;
  unit: string | null;
  round: number;
  version: number;
  needsAttention: boolean;
  usedDefaultWorkflow: boolean;
  submittedAt: string | null;
  decidedAt: string | null;
  cancelReason: string | null;
  createdAt: string;
};

export type RequestListItem = RequestSummary & {
  requester: Person;
  currentStep: { id: string; name: string; dueAt: string | null; assignees: Array<Person & { status: string }> } | null;
  myStepId: string | null;
  reason?: string | null;
  approverOpinion?: string | null;
  approvers?: string[];
  dates?: string[];
  labels?: RequestLabel[];
  canLabel?: boolean;
  progress?: { completed: number; opened: number; followers: number };
};

export type RequestList = { items: RequestListItem[]; total: number; page: number; limit: number; pageCount: number; counts?: Record<string, number> };

export type StepAssignee = Person & { status: string; resolvedFrom: string; onBehalfOfId: string | null; actedAt: string | null };

export type RequestStep = {
  id: string;
  nodeId: string;
  name: string;
  mode: "any" | "all";
  status: "active" | "approved" | "rejected" | "returned" | "skipped" | "cancelled";
  round: number;
  dueAt: string | null;
  openedAt: string;
  closedAt: string | null;
  assignees: StepAssignee[];
};

export type LeaveDay = { date: string; minutes: number; units: number };
export type LeaveHalf = "first" | "second";
export type RequestCreationTarget = { id: string; code: string; fullName: string; department: { name: string } };
export type RequestCreationResult = { id: string; code: string };
export type RequestCloudFile = { id: string; fileName: string; size: number; mimeType: string };
export type RequestFormField = { key: string; label: string; kind: "text" | "number" | "date" | "choice"; required: boolean; options: string[] };
export type RequestRelatedItem = { id: string; code: string; title: string };
export type StoredRequestExtras = { fields: Array<{ key: string; label: string; value: string }>; relatedRequestIds: string[] };
export type WorkRegimeReason = { code: string; label: string; late: number; early: number; total: number };
export type LeaveRange = { fromDate: string; toDate: string; fromTime?: string | null; toTime?: string | null; fromHalf?: LeaveHalf; toHalf?: LeaveHalf };

export type LeavePayload = {
  leaveTypeCode: string;
  leaveTypeName: string;
  paid: boolean;
  deductsBalance: boolean;
  ranges: LeaveRange[];
  reason: string | null;
  descriptionFormat?: "markdown";
  days: LeaveDay[];
  // LV-40: shown as entered, not one line per day.
  wholeRanges?: true;
};

export type WorkflowDiagram = {
  nodes: {
    id: string;
    type: "start" | "approval" | "condition" | "notification" | "email" | "approved" | "rejected";
    label?: string;
    x?: number;
    y?: number;
  }[];
  edges: { source: string; target: string; branch?: "success" | "failure" }[];
};

export type RequestDetail = RequestSummary & {
  overtimeReview?: {month?:string;monthHours?:number;yearHours?:number;canRecordRows:boolean} | null;
  payload: Partial<LeavePayload> & { formExtras?: StoredRequestExtras; compensatory?: CompensatoryCredit } & Record<string, unknown>;
  requester: Person;
  workflow: { id: string; name: string; version: number } | null;
  workflowDiagram?: WorkflowDiagram | null;
  steps: RequestStep[];
  followers: (Person & { source?: string })[];
  attachments: { id: string; fileName: string; size: number }[];
  permissions: {
    canMakeFinalDecision?: boolean;
    canForward: boolean;
    canManageFollowers: boolean;
    canAttach: boolean;
    canEdit: boolean;
    canSubmit: boolean;
    canSubmitOnBehalf?: boolean;
    canRecall: boolean;
    canCancel: boolean;
    myStepId: string | null;
    canReturn: boolean;
    canComment: boolean;
  };
};

export type TimelineEntry =
  | {
      kind: "action";
      id: string;
      action: string;
      actorType: "user" | "system";
      actor: Person | null;
      step: { id: string; name: string; round: number } | null;
      reason: string | null;
      data: Record<string, unknown> | null;
      at: string;
    }
  | (ThreadFields & { kind: "comment"; id: string; author: Person | null; body: string; bodyHtml?: string | null;
      attachments?: RequestDetail["attachments"]; at: string });

export type LeaveType = {
  id: string;
  code: string;
  name: string;
  symbol: string | null;
  paid: boolean;
  deductsBalance: boolean;
  minUnit: "day" | "half_day" | "hour";
  maxDaysPerRequest: string | number | null;
  requiresDocument: boolean;
  gender: "all" | "male" | "female";
  allowDuringProbation: boolean;
  minDaysBefore: number | null;
  maxDaysWeek: string | number | null;
  maxDaysMonth: string | number | null;
  maxDaysQuarter: string | number | null;
  maxDaysYear: string | number | null;
  requireAnnualUsed: boolean;
  annualUsedThreshold: string | number | null;
  status: "active" | "archived";
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

// LV-37: what HR sees and edits on top of what the leave form needs.
export type LeaveReason = LeaveType & {
  departmentIds: string[];
  positionIds: string[];
  accountIds: string[];
  description: string;
  creatorName: string | null;
  updaterName: string | null;
  // Comes with the system: it can be turned off but not deleted.
  system: boolean;
};

type NamedRow = { id: string; name: string };
export type LeaveReasonCatalog = { items: LeaveReason[]; catalogs: { departments: NamedRow[]; positions: NamedRow[]; accounts: NamedRow[] } };

// "3 Ngày / Tháng", or null when the type has no limit.
export function leaveLimitText(type: LeaveType) {
  const limits = [[type.maxDaysPerRequest, "Đơn"], [type.maxDaysWeek, "Tuần"], [type.maxDaysMonth, "Tháng"], [type.maxDaysQuarter, "Quý"], [type.maxDaysYear, "Năm"]] as const;
  return limits.filter(([days]) => days !== null).map(([days, period]) => `${Number(days)} Ngày / ${period}`).join(", ") || null;
}

export type LeaveBalance = {
  leaveType: { id: string; code: string; name: string };
  entitled: number;
  carriedOver: number;
  adjusted: number;
  used: number;
  pending: number;
  expired: number;
  available: number;
  carryOverExpiresAt: string | null;
};

export type BalanceRow = { employee: Person; balances: LeaveBalance[] };
export type BalanceList = { year: number; items: BalanceRow[]; total: number; page: number; limit: number; pageCount: number };

export type LeavePreview = { total: number; days: LeaveDay[]; deductsBalance: boolean; remaining: Array<{ year: number; available: number; afterRequest: number }> };

export const REQUEST_STATUS_LABEL: Record<RequestStatus, string> = {
  draft: "Nháp",
  pending: "Chờ duyệt",
  returned: "Bị trả lại",
  approved: "Đã duyệt",
  rejected: "Không duyệt",
  cancelled: "Đã huỷ"
};

export const REQUEST_STATUS_TONE: Record<RequestStatus, "warning" | "success" | "danger" | "neutral"> = {
  draft: "neutral",
  pending: "warning",
  returned: "warning",
  approved: "success",
  rejected: "danger",
  cancelled: "neutral"
};

export const REQUEST_BOX_LABEL: Record<RequestBox, string> = {
  mine: "Đơn của tôi",
  to_approve: "Cần tôi duyệt",
  processed: "Tôi đã xử lý",
  following: "Tôi theo dõi",
  department: "Đơn từ phòng ban bạn",
  all: "Tất cả đơn"
};

export const ACTION_LABEL: Record<string, string> = {
  create: "đã tạo đơn",
  submit: "đã gửi đơn",
  resubmit: "đã gửi lại đơn",
  approve: "đã duyệt",
  reject: "đã từ chối",
  supreme_approve: "đã duyệt toàn đơn với quyền Người duyệt tối cao",
  supreme_reject: "đã từ chối toàn đơn với quyền Người duyệt tối cao",
  return: "đã trả lại để bổ sung",
  forward: "đã chuyển tiếp",
  recall: "đã rút đơn",
  cancel: "đã huỷ đơn",
  auto_skipped: "Bỏ qua bước (người duyệt trùng người tạo)",
  auto_approve: "Tự động duyệt khi quá hạn",
  auto_reject: "Tự động từ chối khi quá hạn",
  notify: "Đã gửi thông báo theo quy trình",
  complete: "Quy trình kết thúc",
  error: "Quy trình gặp lỗi",
  reminder: "Đã nhắc người duyệt",
  delegate: "Thêm người duyệt thay theo uỷ quyền",
  substitute: "Thêm người duyệt thay khi quá hạn"
};

export const MIN_UNIT_LABEL: Record<LeaveType["minUnit"], string> = { day: "Cả ngày", half_day: "Nửa ngày", hour: "Theo giờ" };

export function formatDate(value: string | null | undefined) {
  if (!value) return "";
  // A timestamp is shown as its day in Vietnam (UTC+7); midnight UTC, how plain dates arrive, keeps its day.
  const date = value.length > 10 ? new Date(Date.parse(value) + 7 * 3_600_000).toISOString() : value;
  const [year, month, day] = date.slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
}

export function formatDateTime(value: string | null | undefined) {
  if (!value) return "";
  return new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(value));
}

export function formatDays(value: number | null | undefined) {
  if (value === null || value === undefined) return "";
  return `${Number(value).toLocaleString("vi-VN", { maximumFractionDigits: 2 })} ngày`;
}

export function initials(name: string | null | undefined) {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  return ((parts.at(-2)?.[0] ?? "") + (parts.at(-1)?.[0] ?? "")).toUpperCase() || "?";
}

export function requestRange(request: Pick<RequestSummary, "fromDate" | "toDate">) {
  if (!request.fromDate) return "";
  return request.fromDate === request.toDate || !request.toDate ? formatDate(request.fromDate) : `${formatDate(request.fromDate)} – ${formatDate(request.toDate)}`;
}

// Phase 3b task 9: the attendance request types besides leave.

// The ?type= of /user/requests/new for each request type, and back.
export const REQUEST_FORM_SLUG: Record<string, string> = {
  leave: "leave",
  absence: "absence",
  overtime: "overtime",
  checkin_out: "checkin-out",
  shift_change: "shift-change",
  shift_extension: "shift-extension",
  shift_registration: "shift-registration",
  work_regime: "work-regime",
  resignation: "resignation",
  business_trip: "business-trip",
  proposal: "proposal",
  personnel_decision: "personnel-decision"
};

export function requestTypeOfSlug(slug: string | undefined) {
  if (!slug) return "leave";
  const entry = Object.entries(REQUEST_FORM_SLUG).find(([type, value]) => value === slug || type === slug);
  return entry?.[0] ?? null;
}

export type AbsenceChoice = {id:string;name:string;paid:boolean;requiredPunches:boolean;maximum:number|null;period:"week"|"month"|"year"};
export type AbsencePayload = { attendanceCloseRequested?: boolean; kind: "company" | "personal"; kindLabel: string; ranges: Array<{ reasonId?:string; reasonName?:string; attendanceCloseRequested?:boolean; kind?:"company"|"personal"; date: string; fromTime: string; toTime: string; minutes: number }>; reason: string | null };
export type OvertimeRange = {
  reasonId?: string; breaks?: { fromTime: string; toTime: string }[]; workWindows?: { start: number; end: number }[];
  compensationMode?: "work" | "leave";
  attendanceCloseRequested?: boolean;
  gpsLocationIds?: string[]; wifiLocationIds?: string[];
  rowReason?: string; attendanceLocation?: string; attendancePosition?: string; note?: string; date: string; fromTime: string; toTime: string; overnight: boolean; minutes: number; kind: "weekday" | "day_off" | "holiday"; kindLabel: string; shiftCode: string | null };
export type OvertimeCompensationPolicy = { leaveTypeId: string; minutesPerDay: number };
export type OvertimeAllowance = Partial<Record<"day" | "week" | "month" | "year", number>>;
// Minutes. A null department is the whole company.
export type OvertimeLimitRow = { departmentId: string | null } & Partial<Record<"year" | "month" | "week" | "weekday" | "dayOff", number>>;
export type OvertimeLimits = { rows: OvertimeLimitRow[]; countExtensions: boolean };
export type OvertimePunchMode = "default_yes" | "default_no" | "always" | "never" | "by_reason";
export type OvertimeRules = { punchMode: OvertimePunchMode; reasonRequired: boolean };
export type RuledRequestType = "leave" | "absence" | "overtime" | "checkin_out" | "shift_change" | "shift_extension" | "shift_registration" | "business_trip" | "work_regime" | "resignation";
export type RequestRule = { enabled: boolean; minDays: number | null; maxDays: number | null; descriptionRequired: boolean; blockLongLeave: boolean };
export type LeaveRequestRules = { hourly: boolean; blockUnassigned: boolean; blockDayOff: boolean; actualDays: boolean; splitDays: boolean };
export type OnBehalfMode = "all" | "company" | "branch" | "department" | "everyone";
export type RequestRules = {
  types: Record<RuledRequestType, RequestRule>; blockLateEdit: boolean; extensionPunchMode: Exclude<OvertimePunchMode, "by_reason">;
  leave: LeaveRequestRules; absenceActualPunches: boolean; checkinNaturalMonth: boolean;
  // days null = "Không giới hạn".
  autoReject: { days: number | null; overrides: { types: RuledRequestType[]; days: number | null }[] };
  onBehalf: OnBehalfMode | null;
};

// LV-40: Lý do checkin/out, Lý do công tác, Phương tiện công tác, Công tác phí and Cài đặt nhãn.
export type RequestCatalogKind = "checkin" | "trip" | "transport" | "fee" | "label";
export type CatalogPeriod = "day" | "week" | "month" | "year";
export type RequestCatalogDraft = {
  name: string; active: boolean; maximum?: number | null; period?: CatalogPeriod; fined?: boolean; requiredPunches?: boolean; skipUnassigned?: boolean;
  amount?: number | null; color?: string; departmentIds?: string[]; positionIds?: string[]; accountIds?: string[]; contractTypeIds?: string[]; description?: string;
};
export type RequestCatalogItem = RequestCatalogDraft & {
  id: string; version: number; createdAt: string | null; updatedAt: string | null; creatorName?: string | null; updaterName?: string | null;
};
export type RequestCatalogTargets = Record<"departments" | "positions" | "accounts" | "contractTypes", { id: string; name: string }[]>;
export type RequestLabel = { id: string; name: string; color: string; active: boolean };
export type CheckinReasonChoice = { id: string; name: string; maximum?: number | null; period?: CatalogPeriod; fined?: boolean };
export type TripReasonChoice = { id: string; name: string; maximum?: number | null; period?: CatalogPeriod; requiredPunches?: boolean };
const CATALOG_PERIOD: Record<CatalogPeriod, string> = { day: "Ngày", week: "Tuần", month: "Tháng", year: "Năm" };
export const catalogLimit = ({ maximum, period }: Pick<RequestCatalogDraft, "maximum" | "period">) =>
  maximum ? `${maximum} Lần / ${CATALOG_PERIOD[period ?? "month"]}` : "Không giới hạn";
export type RequestSettings = { policy: OvertimeCompensationPolicy | null; limits: OvertimeLimits; rules: OvertimeRules; general: RequestRules; canManage: boolean };
export type CompensatoryCredit = OvertimeCompensationPolicy & { leaveTypeName: string; credits: Array<{ year: number; units: number }> };
export type OvertimePayload = Omit<OvertimeRange, "kind"> & {
  kind: OvertimeRange["kind"] | "mixed";
  reason: string | null;
  ranges?: OvertimeRange[];
  compensatory?: CompensatoryCredit;
  attendanceCloseRequested?: boolean;
};
export type CheckinOutPayload = {
  description?: string;
  date: string;
  checkIn: string | null;
  checkOut: string | null;
  checkOutNextDay: boolean;
  shiftCode: string | null;
  recorded: { checkIn: string | null; checkOut: string | null; status: string | null };
  reason: string | null;
  reasonId?: string;
  fined?: boolean;
};
export type ShiftRef = { id: string; code: string; name: string; startMinute?: number; endMinute?: number };
export type ShiftChangeEntry = {
  date: string; fromShift: ShiftRef | null; toShift: ShiftRef; reason: string | null;
  fromShifts?: ShiftRef[]; toShifts?: ShiftRef[]; exchange?: { employeeId: string; employeeName?: string; date: string }
};
export type ShiftChangePayload = ShiftChangeEntry & { entries?: ShiftChangeEntry[] };
export type ResignationPayload = { lastWorkingDate: string; noticeDays: number; reason: string; reasonId?: string | null; handover: string | null };

export type RequestOptions = {
  absenceReasons?:AbsenceChoice[];
  resignationReasons?: { id: string; name: string }[];
  checkinReasons?: CheckinReasonChoice[]; tripReasons?: TripReasonChoice[]; transports?: { id: string; name: string }[]; fees?: { id: string; name: string; amount: number | null }[];
  overtimeRules?: OvertimeRules; overtimeReasons?: OvertimeReasonChoice[]; canCreateOvertimeReason?: boolean;
  locations?: Array<{ id: string; name: string; type: "gps" | "wifi" }>;
  date: string;
  employed: boolean;
  shift: (ShiftRef & { startMinute: number; endMinute: number }) | null;
  holiday: { name: string; type: string } | null;
  recorded: { checkIn: string | null; checkOut: string | null; status: string | null; workUnits: number } | null;
  scheduledShifts?: Array<ShiftRef & { startMinute: number; endMinute: number }>;
  shifts: Array<ShiftRef & { startMinute: number; endMinute: number; minutes?: number; breakStartMinute?: number | null; breakEndMinute?: number | null }>;
};

export type ShiftExchangeOptions = { people: Array<Pick<RequestCreationTarget, "id" | "code" | "fullName">>; shift: RequestOptions["shift"]; employed: boolean };

export function minuteLabel(minute: number) {
  const value = ((minute % 1440) + 1440) % 1440;
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
}

export function changeShiftLabel(shift: ShiftRef | null) {
  if (!shift?.id) return "Ngày nghỉ";
  if (shift.startMinute != null && shift.endMinute != null) {
    return `${shift.code} (${minuteLabel(shift.startMinute)} - ${minuteLabel(shift.endMinute)})`;
  }
  // Old requests have no timestamped hours. Don't infer them from today's catalog.
  return shift.code === shift.name ? shift.name : [shift.code, shift.name].filter(Boolean).join(" · ");
}

export function shiftChangeDetail(item: Partial<ShiftChangePayload>) {
  return {
    label: "Đổi ca",
    headers: ["Ngày cần đổi", "Người đổi", "Ngày đổi", "Ca muốn làm"],
    rows: (item.entries ?? [item]).map((entry, index) => ({
      key: String(index),
      cells: [
        `${formatDate(entry.date)} - ${changeShiftLabel(entry.fromShift ?? null)}`,
        entry.exchange?.employeeName || "-",
        formatDate(entry.exchange?.date ?? entry.date),
        (entry.toShifts ?? (entry.toShift ? [entry.toShift] : [])).map(changeShiftLabel).join("\n")
      ]
    }))
  };
}

export function changeShiftOption(shift: RequestOptions["shifts"][number]) {
  const duration = shift.minutes == null ? "" : ` (${Math.round(shift.minutes / 60 * 100) / 100}h)`;
  const rest = shift.breakStartMinute == null || shift.breakEndMinute == null
    ? "" : `\nNghỉ giữa ca (${minuteLabel(shift.breakStartMinute)} - ${minuteLabel(shift.breakEndMinute)})`;
  return {
    value: shift.id, chipLabel: shift.name,
    label: `${shift.name}\n${shift.code} ${minuteLabel(shift.startMinute)} - ${minuteLabel(shift.endMinute)}${duration}${rest}`
  };
}

export function shiftLabel(shift: { code: string; name: string; startMinute: number; endMinute: number }) {
  return `${shift.code} · ${shift.name} (${minuteLabel(shift.startMinute)} – ${minuteLabel(shift.endMinute)})`;
}

export function formatTime(value: string | null | undefined) {
  if (!value) return "";
  return new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}

export function formatHours(value: number | null | undefined) {
  if (value === null || value === undefined) return "";
  return `${Number(value).toLocaleString("vi-VN", { maximumFractionDigits: 2 })} giờ`;
}

// Quantity of a request in its own unit (days of leave, hours of overtime / time out).
export function formatQuantity(request: Pick<RequestSummary, "quantity" | "unit">) {
  if (request.quantity === null) return "";
  return request.unit === "hour" ? formatHours(request.quantity) : formatDays(request.quantity);
}

// AU-21: approval delegation.
export type DelegationPerson = { id: string; code?: string; fullName: string; title?: string | null; department?: { id: string; name: string } | null };
export type DelegationState = "upcoming" | "in_effect" | "expired" | "ended" | "cancelled";
export type Delegation = {
  id: string;
  delegator: DelegationPerson;
  delegate: DelegationPerson;
  fromDate: string;
  toDate: string;
  requestTypes: string[];
  requestTypeLabels: string[];
  note: string | null;
  status: "active" | "ended" | "cancelled";
  state: DelegationState;
  endedAt: string | null;
  createdAt: string;
};
export type DelegationList = { canManage: boolean; items: Delegation[] };

export const DELEGATION_STATE_LABEL: Record<DelegationState, string> = {
  upcoming: "Chưa bắt đầu",
  in_effect: "Đang hiệu lực",
  expired: "Đã hết hạn",
  ended: "Đã kết thúc sớm",
  cancelled: "Đã huỷ"
};

// Every request type, in the order the module shows them (filters, delegations).
export const REQUEST_TYPE_OPTIONS: Array<{ type: string; label: string }> = [
  { type: "leave", label: "Đơn xin nghỉ" },
  { type: "absence", label: "Đơn vắng mặt" },
  { type: "overtime", label: "Đơn làm thêm" },
  { type: "checkin_out", label: "Đơn checkin/out" },
  { type: "shift_change", label: "Đơn đổi ca" },
  { type: "shift_extension", label: "Đơn tăng ca" },
  { type: "shift_registration", label: "Đơn đăng ký ca" },
  { type: "resignation", label: "Đơn xin thôi việc" },
  { type: "business_trip", label: "Đơn công tác" },
  { type: "work_regime", label: "Đơn làm theo chế độ" },
  { type: "proposal", label: "Đề xuất" },
  { type: "personnel_decision", label: "Quyết định nhân sự" },
  { type: "profile_change", label: "Đề nghị cập nhật hồ sơ" }
];

// Phase 3b task 12: business trips (LV-22), proposals (LV-23), department leave calendar (LV-25).
export type BusinessTripPayload = {
  address?: string;
  tripReason?: string;
  tripReasonId?: string;
  attendanceLocation?: string;
  attendanceCloseRequested?: boolean;
  ranges: Array<{ fromDate: string; toDate: string; fromTime: string | null; toTime: string | null }>;
  days: Array<{ date: string; fromTime: string | null; toTime: string | null; shiftCode: string }>;
  travelType?: "domestic" | "international";
  destination: string;
  purpose: string;
  transport: string | null;
  estimatedCost: number | null;
  charges?: Array<{ name: string; amount: number }>;
};

export const BUSINESS_TRIP_TYPES = { domestic: "Công tác trong nước", international: "Công tác nước ngoài" };

export type ProposalKind = "purchase" | "advance" | "payment" | "other";
export const PROPOSAL_KIND_LABEL: Record<ProposalKind, string> = { purchase: "Đề xuất mua sắm", advance: "Đề nghị tạm ứng", payment: "Đề nghị thanh toán", other: "Đề xuất khác" };
export type ProposalPayload = {
  kind: ProposalKind;
  kindLabel: string;
  title: string;
  items: Array<{ name: string; quantity: number; unitPrice: number; unit: string | null; note: string | null; amount: number }>;
  totalAmount: number;
  neededBy: string | null;
  payee: string | null;
  paymentDetails: string | null;
  description: string | null;
};

export function formatMoney(value: number | null | undefined) {
  if (value === null || value === undefined) return "";
  return `${Math.round(value).toLocaleString("vi-VN")} đ`;
}

export type CalendarEntry = {
  date: string;
  type: "leave" | "business_trip" | "absence";
  status: "pending" | "approved";
  requestId: string;
  code: string;
  label: string;
  amount: number;
  unit: "day" | "hour";
};
export type LeaveCalendar = {
  month: string;
  department: { id: string; name: string };
  departments: Array<{ id: string; name: string }>;
  days: Array<{ date: string; weekday: number; holiday: { name: string; type: string } | null }>;
  people: Array<{
    employee: { id: string; code: string; fullName: string; title: string; avatarUrl: string | null };
    entries: CalendarEntry[];
    totals: { leaveDays: number; tripDays: number; pending: number };
  }>;
};

// Request types a delegation can be limited to (empty = all).
export const DELEGABLE_REQUEST_TYPES = REQUEST_TYPE_OPTIONS;

export type OvertimeReasonChoice = {
  id: string; name: string; requiredPunches: boolean; breaks: { fromTime: string; toTime: string }[];
};
export type OvertimeReasonTargets = Record<"departments" | "positions" | "accounts", { id: string; name: string; parentId?: string | null }[]>;
export type ReasonDraft = Omit<OvertimeReasonChoice, "id"> & {
  active: boolean; maximum?: number | null; period: "week" | "month";
  departmentIds: string[]; positionIds: string[]; accountIds: string[]; description: string;
};
type ReasonOwner = { creatorName: string | null; updaterName: string | null; createdAt: string; updatedAt: string };
export type OvertimeReason = ReasonDraft & ReasonOwner & { id: string; version: number };
export type OvertimeReasonCatalog = { items: OvertimeReason[]; catalogs: OvertimeReasonTargets };
