"use client";

import { useCallback, useEffect, useRef, useState, useTransition, type CSSProperties } from "react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ModalDialog, StateBlock } from "@/components/ui/primitives";
import { ExportStatus, useServerExport } from "@/components/ui/use-server-export";
import { AttendanceDayDrawer, STATUS_LABELS } from "@/components/attendance/attendance-day-drawer";
import { addTimesheetPeopleAction, lockPeriodAction, resolveFeedbackAction, setConfirmationWindowAction, setRequestsLockAction, unlockPeriodAction } from "@/lib/attendance-actions";
import { ConfirmTaskDialog, TimesheetHistoryPanel } from "./timesheet-toolbar-actions";
import { recalculateAttendanceAction } from "@/lib/shift-actions";
import type { AttendancePeriod, Timesheet, TimesheetCell, TimesheetData, TimesheetRow } from "@/lib/timesheet-api";
import { clockLabel, type TimeFormat } from "@/lib/attendance-clock";
import { CaretDown, CaretLeft, CaretRight, Check, Clock, Eye, Export, FileImport, GearSix, Lock, Reload, Plus } from "@/lib/icons";
import {FormMonthPicker} from "@/components/ui/form-month-picker";
import { TimesheetDetails, TimesheetSearch } from "./timesheet-controls";
import { useAttendanceToolsMenu } from "./attendance-tools-menu";
import styles from "./timesheet.module.css";
import { TIMESHEET_IMPORTS, type TimesheetImportType } from "./timesheet-imports";

const TIMESHEET_IMPORT_MENU: TimesheetImportType[] = ["attendance-punches", "attendance-workdays", "attendance-punch-logs", "attendance-overtime-hours", "attendance-day-fields"];

const WEEKDAY_LABELS = ["", "T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const VIOLATIONS = new Set(["late", "early_leave", "late_and_early", "missing_checkin", "missing_checkout"]);

function hours(minutes: number) {
  const value = minutes / 60;
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function units(value: number) {
  return String(Number(value.toFixed(2)));
}

function vnTime(value: string | null, format: TimeFormat = "24h") {
  return value ? clockLabel(value, format) : "--:--";
}

type Display = "hours" | "units" | "minutes";

// AT-41 "Hiển thị trên bảng chấm công": the policy picks the starting figure, and whether it adds overtime.
function displayOf(setting: Timesheet["display"]): { display: Display; total: boolean } {
  const [scope, kind] = (setting ?? "shift_units").split("_");
  return { display: kind === "hours" ? "hours" : kind === "minutes" ? "minutes" : "units", total: scope === "total" };
}

function figure(display: Display, minutes: number, unitValue: number) {
  return display === "hours" ? hours(minutes) : display === "minutes" ? String(minutes) : units(unitValue);
}

// What a day cell shows, like 1Office: hours (or units) worked, a small V for a violation and S
// for a manual change; N without a shift, L on a holiday, ✕ when absent.
function cellContent(cell: TimesheetCell, display: Display, isFuture: boolean, holiday = false, total = false) {
  const minutes = cell.workedMinutes + (total ? cell.overtimeMinutes ?? 0 : 0);
  const unitValue = cell.workUnits + (total ? cell.overtimeUnits ?? 0 : 0);
  if (cell.employed === false || isFuture) return { text: "", tone: "muted" };
  if (cell.status === null) {
    if (holiday) return { text: "–", tone: "info" };
    if (!cell.shiftCode) return { text: "N", tone: "muted" };
    return { text: isFuture ? "" : "–", tone: "muted" };
  }
  if (cell.status === "holiday") return { text: figure(display, minutes, unitValue), tone: "info" };
  if (cell.status === "leave") return { text: figure(display, minutes, unitValue), tone: "info" };
  if (cell.status === "day_off") {
    if (total && unitValue > 0) return { text: figure(display, minutes, unitValue), tone: "info" };
    return cell.outsideShiftMinutes > 0 ? { text: display === "hours" ? hours(cell.outsideShiftMinutes) : display === "minutes" ? String(cell.outsideShiftMinutes) : "0", tone: "info" } : { text: "N", tone: "muted" };
  }
  // An absent day with approved overtime still shows that overtime when the total includes it.
  if (cell.status === "absent") return total && (cell.overtimeMinutes ?? 0) > 0 ? { text: figure(display, minutes, unitValue), tone: "danger" } : { text: "x", tone: "danger" };
  const value = figure(display, minutes, unitValue);
  const missing = cell.status === "missing_checkin" || cell.status === "missing_checkout";
  return { text: value, tone: missing ? "danger" : "normal" };
}

function cellTitle(cell: TimesheetCell, date: string, format: TimeFormat = "24h") {
  const parts = [date.split("-").reverse().join("/")];
  if (cell.shiftCode) parts.push(`Ca ${cell.shiftCode}`);
  if (cell.status) parts.push(STATUS_LABELS[cell.status]);
  for (const leave of cell.leave ?? []) parts.push(`${leave.name}: ${units(leave.units)} ngày (${leave.paid ? "có lương" : "không lương"})`);
  if (cell.holidayUnits) parts.push(`Công lễ ${units(cell.holidayUnits)}`);
  if (cell.leavePaidUnits) parts.push(`Công nghỉ có lương ${units(cell.leavePaidUnits)}`);
  if (cell.checkIn || cell.checkOut) parts.push(`${vnTime(cell.checkIn, format)}–${vnTime(cell.checkOut, format)}`);
  if (cell.lateMinutes) parts.push(`muộn ${cell.lateMinutes}'`);
  if (cell.earlyMinutes) parts.push(`sớm ${cell.earlyMinutes}'`);
  if (cell.adjusted) parts.push("đã sửa tay");
  return parts.join(" · ");
}

function vnDateTime(value: string) {
  return new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric", hour12: false }).format(new Date(value));
}

// AT-17: confirm locking (with what is still open on this page) or reopening (reason required).
// AT-57: 1Office has no "Khác" menu — its Chốt button is "Duyệt chốt công", so the employee confirmation
// window (open/close and who answered) lives in this dialog.
type ConfirmationControl = { open: boolean; confirmed: number; people: number; feedback: number; pending: number; busy: boolean; error: string | null; onToggle: () => void };
function PeriodDialog({ mode, month, rows, canLock, confirmation, onClose, onDone }: { mode: "lock" | "unlock"; month: string; rows: TimesheetRow[]; canLock: boolean; confirmation: ConfirmationControl | null; onClose: () => void; onDone: () => void }) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const label = `${Number(month.slice(5, 7))}/${month.slice(0, 4)}`;
  const absent = rows.reduce((total, row) => total + row.totals.absentDays, 0);
  const missing = rows.reduce((total, row) => total + row.totals.missingPunchCount, 0);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  const submit = async () => {
    setError(null);
    setIsSaving(true);
    const result = mode === "lock" ? await lockPeriodAction(month, text) : await unlockPeriodAction(month, text);
    setIsSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onDone();
    onClose();
  };

  return (
    <ModalDialog className="shift-dialog" ref={dialogRef} title={mode === "lock" ? `Chốt kỳ công tháng ${label}` : `Mở chốt kỳ công tháng ${label}`} onCloseRequest={onClose} onCancel={onClose}>
      <div className="account-dialog-form">
        {mode === "lock" ? (
          <>
            <p className="timesheet-period-text">
              Sau khi chốt, công của tháng {label} không sửa tay, không xếp ca và không tính lại được nữa; dữ liệu này dùng để tính lương.
            </p>
            {absent > 0 || missing > 0 ? (
              <p className="timesheet-period-warning">
                Trên trang đang xem còn {absent} ngày vắng và {missing} lần quên chấm chưa xử lý.
              </p>
            ) : null}
          </>
        ) : (
          <p className="timesheet-period-text">Mở chốt cho phép sửa công, xếp ca và tính lại trong tháng {label}. Hành động được ghi nhật ký.</p>
        )}
        {confirmation && mode === "lock" ? (
          <div className="timesheet-period-confirm">
            <p className="timesheet-period-text">
              Xác nhận công: {confirmation.open ? "đang mở" : "đã đóng"} · đã xác nhận <strong>{confirmation.confirmed}/{confirmation.people}</strong> người · <strong>{confirmation.feedback}</strong> phản hồi · {confirmation.pending} chưa trả lời.
            </p>
            <button className="secondary-button" disabled={confirmation.busy} type="button" onClick={confirmation.onToggle}>
              {confirmation.busy ? "ĐANG XỬ LÝ..." : confirmation.open ? "ĐÓNG XÁC NHẬN CÔNG" : "MỞ XÁC NHẬN CÔNG"}
            </button>
            {confirmation.error ? <p className="account-dialog-error" role="alert">{confirmation.error}</p> : null}
          </div>
        ) : null}
        {canLock ? <label className="account-dialog-field">
          <span>{mode === "lock" ? "Ghi chú (không bắt buộc)" : "Lý do mở chốt (bắt buộc)"}</span>
          <textarea maxLength={500} rows={2} value={text} onChange={(event) => setText(event.target.value)} />
        </label> : null}
        {error ? <p className="account-dialog-error" role="alert">{error}</p> : null}
        <div className="account-dialog-actions">
          <button className="secondary-button" type="button" onClick={onClose}>
            HỦY BỎ
          </button>
          {canLock ? <button className="primary-button" disabled={isSaving || (mode === "unlock" && text.trim().length < 3)} type="button" onClick={submit}>
            {isSaving ? "ĐANG XỬ LÝ..." : mode === "lock" ? "CHỐT CÔNG" : "MỞ CHỐT"}
          </button> : null}
        </div>
      </div>
    </ModalDialog>
  );
}

// AT-24: one person's feedback on the month and HR's handling of it.
function FeedbackDialog({ month, row, onClose, onDone }: { month: string; row: TimesheetRow; onClose: () => void; onDone: () => void }) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [resolution, setResolution] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const answer = row.confirmation!;

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  const submit = async () => {
    setError(null);
    setIsSaving(true);
    const result = await resolveFeedbackAction(month, row.employee.id, resolution);
    setIsSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onDone();
    onClose();
  };

  return (
    <ModalDialog className="shift-dialog" ref={dialogRef} title={`Phản hồi của ${row.employee.fullName}`} onCloseRequest={onClose} onCancel={onClose}>
      <div className="account-dialog-form">
        <blockquote className="timesheet-feedback-quote">
          {answer.feedback}
          <small>{vnDateTime(answer.respondedAt)}</small>
        </blockquote>
        {answer.resolvedAt ? (
          <p className="timesheet-period-text">
            Đã xử lý{answer.resolvedBy ? ` bởi ${answer.resolvedBy}` : ""} lúc {vnDateTime(answer.resolvedAt)}: {answer.resolution}
          </p>
        ) : (
          <>
            <p className="timesheet-period-text">Sửa công các ngày liên quan (bấm vào ô trên bảng) rồi ghi lại cách đã xử lý để nhân viên biết.</p>
            <label className="account-dialog-field">
              <span>Cách đã xử lý</span>
              <textarea maxLength={1000} rows={2} value={resolution} onChange={(event) => setResolution(event.target.value)} />
            </label>
          </>
        )}
        {error ? <p className="account-dialog-error" role="alert">{error}</p> : null}
        <div className="account-dialog-actions">
          <button className="secondary-button" type="button" onClick={onClose}>
            ĐÓNG
          </button>
          {answer.resolvedAt ? null : (
            <button className="primary-button" disabled={isSaving || resolution.trim().length < 3} type="button" onClick={submit}>
              {isSaving ? "ĐANG LƯU..." : "ĐÃ XỬ LÝ"}
            </button>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}

function ConfirmationBadge({ row, onOpen }: { row: TimesheetRow; onOpen: () => void }) {
  const answer = row.confirmation;
  if (!answer) return <span className="timesheet-confirm is-pending">Chưa</span>;
  if (answer.status === "confirmed") return <span className="timesheet-confirm is-confirmed">Đã xác nhận</span>;
  return (
    <button className={answer.resolvedAt ? "timesheet-confirm is-resolved" : "timesheet-confirm is-feedback"} title={answer.feedback ?? undefined} type="button" onClick={onOpen}>
      {answer.resolvedAt ? "Đã xử lý" : "Phản hồi"}
    </button>
  );
}

function PeriodBadge({ period }: { period: AttendancePeriod }) {
  return period.status === "locked" ? <span className="timesheet-period is-locked">Đã chốt</span> : <span className="timesheet-period">Đang mở</span>;
}

type Props = { data: TimesheetData; canConfirm: boolean; canEdit: boolean; canLock: boolean; departmentId: string; q: string; templates?: {id:string;name:string}[] };

// AT-16: monthly timesheet for the people in the viewer's scope (Công → Bảng chấm công).
export function TimesheetBoard({ data, canConfirm, canEdit: canEditPermission, canLock, departmentId, q, templates=[] }: Props) {
  // AT-41: an allowed department head may edit too; the API says so with the sheet.
  const canEdit = canEditPermission || (data.source === "api" && Boolean(data.sheet.access?.edit));
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [display, setDisplay] = useState<Display>(() => displayOf(data.source === "api" ? data.sheet.display : undefined).display);
  const { ref: viewMenuRef, onAction: viewMenuAction } = useAttendanceToolsMenu();
  const { ref: pageMenuRef } = useAttendanceToolsMenu();
  const [openDay, setOpenDay] = useState<{ id: string; x: number; y: number; position?: string; edit?: boolean } | null>(null);
  const [contextCell, setContextCell] = useState<{ id: string; x: number; y: number; position?: string; date: string; employeeId: string } | null>(null);
  const [periodDialog, setPeriodDialog] = useState<"lock" | "unlock" | null>(null);
  const serverExport = useServerExport();
  const [feedbackRow, setFeedbackRow] = useState<TimesheetRow | null>(null);
  const [windowError, setWindowError] = useState<string | null>(null);
  const [isTogglingWindow, setIsTogglingWindow] = useState(false);
  // AT-12, like 1Office's "Tính toán" on the timesheet: recalculate the month on screen.
  const [calculation, setCalculation] = useState<{ running: boolean; message: string | null; error: boolean }>({ running: false, message: null, error: false });
  const [isNavigating, startNavigation] = useTransition();
  // AT-40: Chốt đơn confirm, Thêm người, Lịch sử panel and the Import menu, like 1Office.
  const [requestsDialog, setRequestsDialog] = useState<{ busy: boolean; error: string } | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [addingPeople, setAddingPeople] = useState(false);
  const { ref: importMenuRef, onAction: importMenuAction } = useAttendanceToolsMenu();
  const closeHistory = useCallback(() => setHistoryOpen(false), []);

  const navigate = useCallback(
    (changes: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams.toString());
      Object.entries(changes).forEach(([key, value]) => (value ? params.set(key, value) : params.delete(key)));
      if (!("page" in changes)) params.delete("page");
      startNavigation(() => router.push(`${pathname}?${params.toString()}` as Route, { scroll: false }));
    },
    [pathname, router, searchParams]
  );
  const closeDrawer = useCallback(() => setOpenDay(null), []);
  const refresh = useCallback(() => router.refresh(), [router]);

  if (data.source === "unavailable") {
    return <StateBlock tone="error" title="Chưa tải được bảng chấm công">{data.error}</StateBlock>;
  }

  const { sheet } = data;
  const withOvertime = displayOf(sheet.display).total;
  const leaveReasons = sheet.leaveReasons ?? [];
  const openCell = openDay ? sheet.items.flatMap(row => row.cells).find(cell => cell.id === openDay.id) : undefined;
  const toggleConfirmation = async () => {
    setWindowError(null);
    setIsTogglingWindow(true);
    const result = await setConfirmationWindowAction(sheet.month, !sheet.period.confirmationOpen);
    setIsTogglingWindow(false);
    if (result.ok) refresh();
    else setWindowError(result.error);
  };
  const [year, monthNumber] = sheet.month.split("-").map(Number);
  const calculate = async () => {
    const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
    const label = departmentId ? (data.departments.find((item) => item.id === departmentId)?.name ?? "phòng ban đã chọn") : "mọi người trong phạm vi";
    if (!window.confirm(`Tính lại công tháng ${monthNumber}/${year} cho ${label}? Ngày chưa tới và tháng đã chốt được bỏ qua.`)) return;
    setCalculation({ running: true, message: null, error: false });
    const result = await recalculateAttendanceAction({ from: `${sheet.month}-01`, to: `${sheet.month}-${String(lastDay).padStart(2, "0")}`, departmentIds: departmentId ? [departmentId] : [] });
    if (!result.ok) {
      setCalculation({ running: false, message: result.error, error: true });
      return;
    }
    const job = result.data;
    setCalculation({
      running: false,
      error: false,
      message:
        job.status === "done"
          ? `Đã tính lại ${job.result?.days ?? 0} ngày công, ${job.result?.changed ?? 0} ngày thay đổi.`
          : "Đã đưa vào hàng chờ tính lại; xem tiến độ ở Lịch sử."
    });
    refresh();
  };
  const requestsLocked = Boolean(sheet.period.requestsLockedAt);
  const toggleRequestsLock = async () => {
    setRequestsDialog({ busy: true, error: "" });
    const result = await setRequestsLockAction(sheet.month, !requestsLocked);
    if (!result.ok) { setRequestsDialog({ busy: false, error: result.error }); return; }
    setRequestsDialog(null);
    setCalculation({ running: false, error: false, message: requestsLocked ? `Đã mở chốt đơn tháng ${monthNumber}/${year}.` : `Đã chốt đơn tháng ${monthNumber}/${year}: không tạo hoặc sửa đơn cho ngày trong tháng được nữa.` });
    refresh();
  };
  const addPeople = async () => {
    setAddingPeople(true);
    const result = await addTimesheetPeopleAction(sheet.month);
    setAddingPeople(false);
    if (!result.ok) { setCalculation({ running: false, error: true, message: result.error }); return; }
    setCalculation({ running: false, error: false, message: result.data.added ? `Tạo bảng chấm công thành công: đã thêm ${result.data.added} nhân sự, đang tính công.` : "Tạo bảng chấm công thành công: bảng đã đủ nhân sự." });
    refresh();
  };
  const first = (sheet.page - 1) * sheet.limit + 1;
  const last = Math.min(sheet.total, sheet.page * sheet.limit);

  const details = searchParams.get("tab") === "detail";
  const departmentName = data.departments.find((item) => item.id === departmentId)?.name ?? "toàn công ty";
  return (
    <section className={`timesheet ${styles.board}`} aria-label="Bảng chấm công tháng">
      <div className={styles.toolbar}>
        <nav className={styles.tabs} aria-label="Nội dung bảng chấm công">
          <button type="button" aria-current={!details ? "page" : undefined} onClick={() => navigate({ tab: null, page: String(sheet.page) })}>Bảng chấm công</button>
          <button type="button" aria-current={details ? "page" : undefined} onClick={() => navigate({ tab: "detail", page: String(sheet.page) })}>Chi tiết bảng chấm công</button>
        </nav>
        <div className={styles.actions} role="group" aria-label="Thao tác bảng chấm công">
          <details className={styles.viewMenu} ref={viewMenuRef} onClick={viewMenuAction}>
            <summary><Eye size={15} aria-hidden="true" />Xem theo</summary>
            <div className={styles.boardMenu}>
              <Link aria-current="page" href={`/user/attendance/timesheet?${new URLSearchParams({ month: sheet.month, ...(details ? { tab: "detail" } : {}) })}`}>Bảng chấm công toàn công ty</Link>
              {templates.map(template=><Link key={template.id} href={`/user/attendance/timesheet/boards?${new URLSearchParams({template:template.id,month:sheet.month,q,...(details?{tab:"detail"}:{})})}`}>{template.name}</Link>)}
              <hr/>
              <fieldset><legend>Hiển thị ô ngày</legend>
                <label><input type="radio" name="timesheet-display" checked={display === "units"} onChange={() => setDisplay("units")} />Số công</label>
                <label><input type="radio" name="timesheet-display" checked={display === "hours"} onChange={() => setDisplay("hours")} />Số giờ</label>
                <label><input type="radio" name="timesheet-display" checked={display === "minutes"} onChange={() => setDisplay("minutes")} />Số phút</label>
              </fieldset>
              <Link href="/user/attendance/timesheet/boards">Danh sách mẫu bảng công</Link>
            </div>
          </details>
          <div className={styles.monthCompact}><FormMonthPicker compact label="Tháng" key={sheet.month} currentYear={Number(sheet.month.slice(0,4))} value={`${sheet.month.slice(5)}/${sheet.month.slice(0,4)}`} disabled={isNavigating} onChange={next=>{if(/^(0[1-9]|1[0-2])\/(20\d{2}|2100)$/.test(next))navigate({month:`${next.slice(3)}-${next.slice(0,2)}`});}}/></div>
          {canLock || (canConfirm && sheet.period.status !== "locked") ? <button className={styles.action} title="Duyệt chốt công" type="button" onClick={() => setPeriodDialog(sheet.period.status === "locked" ? "unlock" : "lock")}>
            <Check size={15} aria-hidden="true" />{sheet.period.status === "locked" ? "Mở chốt" : "Chốt"}
          </button> : null}
          {canLock ? <button className={styles.action} type="button" title={requestsLocked ? `Đã chốt đơn${sheet.period.requestsLockedBy ? ` bởi ${sheet.period.requestsLockedBy}` : ""}` : "Không cho tạo đơn từ cho ngày trong tháng này nữa"} onClick={() => setRequestsDialog({ busy: false, error: "" })}><Lock size={15} aria-hidden="true" />{requestsLocked ? "Mở chốt đơn" : "Chốt đơn"}</button> : null}
          {canEdit ? <details className={styles.viewMenu} ref={importMenuRef} onClick={importMenuAction}>
            <summary><FileImport size={15} aria-hidden="true" />Import</summary>
            <div>{TIMESHEET_IMPORT_MENU.map((type) => <Link key={type} href={`/user/attendance/timesheet/import?type=${type}&month=${sheet.month}`}>{TIMESHEET_IMPORTS[type].title}</Link>)}</div>
          </details> : null}
          <button className={styles.action} disabled={serverExport.running} type="button" onClick={() => serverExport.run("attendance-timesheet", { month: sheet.month, ...(departmentId ? { departmentId } : {}) })}>
            <Export size={15} aria-hidden="true" />{serverExport.running ? "Đang xuất..." : "Export"}
          </button>
          {canConfirm ? <>
            <button className={styles.action} disabled={addingPeople || sheet.period.status === "locked"} title="Tính công cho nhân sự mới chưa có dữ liệu trong tháng" type="button" onClick={addPeople}><Plus size={15} aria-hidden="true" />{addingPeople ? "Đang thêm..." : "Thêm người"}</button>
            <button className={styles.action} disabled={calculation.running || sheet.period.status === "locked"} type="button" onClick={calculate}><Reload size={15} aria-hidden="true" />{calculation.running ? "Đang tính..." : "Tính toán"}</button>
          </> : null}
          <button className={styles.action} type="button" onClick={() => setHistoryOpen(true)}><Clock size={15} aria-hidden="true" />Lịch sử</button>
          <Link className={styles.action} href="/user/attendance/settings/timekeeping"><GearSix size={15} aria-hidden="true" />Cài đặt</Link>
        </div>
        <div className={styles.mobileSearch}><TimesheetSearch month={sheet.month} department={departmentId} q={q} tab={details ? "detail" : undefined} departments={data.departments} /></div>
      </div>
      {!details ? <div className={styles.pagination} aria-label="Phân trang bảng chấm công">
        <span>Hiển thị {sheet.total ? `${first} - ${last}` : "0"} / {sheet.total} bản ghi</span>
        <details className={styles.pageMenu} ref={pageMenuRef}><summary>Trang: {String(sheet.page).padStart(2, "0")} / {String(Math.max(1, sheet.pageCount)).padStart(2, "0")}<CaretDown size={12} aria-hidden="true" /></summary>
          <div>{Array.from({ length: Math.max(1, sheet.pageCount) }, (_, index) => <button key={index} aria-current={sheet.page === index + 1 ? "page" : undefined} disabled={isNavigating} type="button" onClick={(event) => { navigate({ page: String(index + 1) }); event.currentTarget.closest("details")?.removeAttribute("open"); }}>Trang {index + 1}</button>)}</div>
        </details>
        <button aria-label="Trang trước" disabled={sheet.page <= 1 || isNavigating} type="button" onClick={() => navigate({ page: String(sheet.page - 1) })}><CaretLeft size={15} /></button>
        <button aria-label="Trang sau" disabled={sheet.page >= sheet.pageCount || isNavigating} type="button" onClick={() => navigate({ page: String(sheet.page + 1) })}><CaretRight size={15} /></button>
      </div> : null}
      <ExportStatus state={serverExport.state} onDismiss={serverExport.dismiss} />
      {calculation.message ? (
        <p className={calculation.error ? "account-dialog-error" : "timesheet-confirm-summary"} role={calculation.error ? "alert" : "status"}>
          {calculation.message}
        </p>
      ) : null}
      {sheet.period.status === "locked" ? (
        <p className="timesheet-period-banner" role="status">
          Kỳ công đã chốt{sheet.period.lockedAt ? ` lúc ${vnDateTime(sheet.period.lockedAt)}` : ""}
          {sheet.period.lockedBy ? ` bởi ${sheet.period.lockedBy}` : ""}
          {sheet.period.note ? ` · ${sheet.period.note}` : ""}. Không sửa công, xếp ca hay tính lại được trong tháng này.
        </p>
      ) : null}

      {details ? <TimesheetDetails sheet={sheet} departmentName={departmentName} canManageStandard={canConfirm} /> : <div className={isNavigating ? "timesheet-table-shell is-loading" : "timesheet-table-shell"} tabIndex={0} aria-label="Bảng chấm công có thể cuộn ngang">
        <table className="timesheet-table">
          <thead>
            <tr>
              <th className="timesheet-sticky timesheet-col-index" rowSpan={2} scope="col">
                STT
              </th>
              <th className="timesheet-sticky timesheet-col-code" rowSpan={2} scope="col">
                Mã NV
              </th>
              <th className="timesheet-sticky timesheet-col-name" rowSpan={2} scope="col">
                Họ và tên
              </th>
              <th className="timesheet-sticky timesheet-col-department" rowSpan={2} scope="col">
                Phòng ban
              </th>
              <th className="timesheet-col-position" rowSpan={2} scope="col">Vị trí</th>
              {sheet.dates.map((item) => (
                <th
                  key={item.date}
                  className={[
                    "timesheet-day-head",
                    item.weekday >= 6 ? "is-weekend" : "",
                    item.holiday && item.holiday.type !== "compensatory_workday" ? "is-holiday" : "",
                    item.date === sheet.today ? "is-today" : ""
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  scope="col"
                  title={item.holiday?.name}
                >
                  {WEEKDAY_LABELS[item.weekday]}
                </th>
              ))}
              <th className="timesheet-group" colSpan={2} scope="colgroup">
                Đi muộn
              </th>
              <th className="timesheet-group" colSpan={2} scope="colgroup">
                Về sớm
              </th>
              <th className="timesheet-group" rowSpan={2} scope="col">
                Quên chấm
              </th>
              <th className="timesheet-group" rowSpan={2} scope="col">
                Vắng
              </th>
              {leaveReasons.length ? <th className="timesheet-group" colSpan={leaveReasons.length} scope="colgroup">Nghỉ</th> : null}
              <th className="timesheet-group" colSpan={3} scope="colgroup">Nghỉ phép</th>
              <th className="timesheet-group" colSpan={4} scope="colgroup">
                Công chính
              </th>
              <th className="timesheet-group" rowSpan={2} scope="col">
                Giờ ngoài ca
              </th>
              <th className="timesheet-group" colSpan={7} scope="colgroup">
                Làm thêm
              </th>
              <th className="timesheet-group" rowSpan={2} scope="col">
                Công chuẩn
              </th>
              <th className="timesheet-group" colSpan={2} scope="colgroup">
                Công tổng
              </th>
              <th className="timesheet-group" rowSpan={2} scope="col">
                Xác nhận
              </th>
            </tr>
            <tr>
              {sheet.dates.map((item) => (
                <th
                  key={item.date}
                  className={[
                    "timesheet-day-head",
                    item.weekday >= 6 ? "is-weekend" : "",
                    item.holiday && item.holiday.type !== "compensatory_workday" ? "is-holiday" : "",
                    item.date === sheet.today ? "is-today" : ""
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  scope="col"
                >
                  {item.date.slice(8)}
                </th>
              ))}
              <th scope="col">Lần</th>
              <th scope="col">Phút</th>
              <th scope="col">Lần</th>
              <th scope="col">Phút</th>
              {leaveReasons.map(reason => <th key={reason.code} className={styles.leaveReasonHead} scope="col" title={`${reason.name} — ngày nghỉ đã duyệt trong tháng`}><span>{reason.symbol ?? reason.code.toUpperCase()}</span><span className="sr-only"> — {reason.name}</span></th>)}
              <th scope="col">Đầu kỳ</th><th scope="col">Đã dùng</th><th scope="col">Cuối kỳ</th>
              <th scope="col">Công ca</th>
              <th scope="col">Công lễ</th>
              <th scope="col">Nghỉ có lương</th><th scope="col">Giờ đêm</th>
              <th scope="col">Số giờ</th>
              <th scope="col" title="Giờ làm thêm ngày thường, ca ngày">Ngày thường ca ngày</th>
              <th scope="col" title="Giờ làm thêm ngày thường, ca đêm (22:00–06:00)">Ngày thường ca đêm</th>
              <th scope="col" title="Giờ làm thêm ngày không có ca, ca ngày">Ngày nghỉ ca ngày</th>
              <th scope="col" title="Giờ làm thêm ngày không có ca, ca đêm (22:00–06:00)">Ngày nghỉ ca đêm</th>
              <th scope="col" title="Giờ làm thêm ngày lễ, ca ngày">Ngày lễ ca ngày</th>
              <th scope="col" title="Giờ làm thêm ngày lễ, ca đêm (22:00–06:00)">Ngày lễ ca đêm</th>
              <th scope="col">Giờ</th>
              <th scope="col">Công</th>
            </tr>
          </thead>
          <tbody>
            {sheet.items.map((row, rowIndex) => (
              <tr key={`${row.employee.id}:${row.segment?.from ?? "month"}`}>
                <td className="timesheet-sticky timesheet-col-index">{first + rowIndex}</td>
                <td className="timesheet-sticky timesheet-col-code">{row.employee.code}</td>
                <th className="timesheet-sticky timesheet-col-name" scope="row">
                  {row.employee.fullName}
                  {row.segment ? <small className={styles.segmentRange} title="Tách dòng chấm công">{`${row.segment.from.slice(8)}/${row.segment.from.slice(5, 7)}–${row.segment.to.slice(8)}/${row.segment.to.slice(5, 7)}`}</small> : null}
                  {row.segment && sheet.split?.includes("level") && row.employee.level ? <small className={styles.segmentRange} title="Cấp bậc của dòng">{row.employee.level.name}</small> : null}
                </th>
                <td className="timesheet-sticky timesheet-col-department">{row.employee.department.name}</td>
                <td className="timesheet-col-position">{row.employee.position?.name ?? "—"}</td>
                {row.cells.map((cell, index) => {
                  const meta = sheet.dates[index];
                  const holiday = cell.status === "holiday" || Boolean(meta.holiday && meta.holiday.type !== "compensatory_workday");
                  const content = cellContent(cell, display, cell.date > sheet.today, holiday, withOvertime);
                  const markers = cell.date <= sheet.today && cell.employed !== false ? <>
                    {holiday ? <sup className="timesheet-flag" title="Nghỉ lễ">L</sup> : null}
                    {(cell.leave ?? []).map(leave => <sup key={`${leave.code}:${leave.paid}`} className={`timesheet-flag ${styles.leaveMarker}`} title={`${leave.name} (${leave.paid ? "có lương" : "không lương"})`}>{leave.symbol ?? leave.code.toUpperCase()}</sup>)}
                    {cell.status === "leave" && !cell.leave?.length ? <sup className="timesheet-flag" title="Nghỉ phép — xem chi tiết đơn">NP</sup> : null}
                  </> : null;
                  const classes = [
                    "timesheet-cell",
                    `is-${content.tone}`,
                    meta.weekday >= 6 ? "is-weekend" : "",
                    holiday ? "is-holiday" : "",
                    cell.date === sheet.today ? "is-today" : ""
                  ]
                    .filter(Boolean)
                    .join(" ");
                  return (
                    <td key={cell.date} className={classes}>
                      {cell.id ? (
                        <button type="button" title={cellTitle(cell, cell.date, sheet.timeFormat)} aria-label={`${row.employee.fullName}, ${cellTitle(cell, cell.date, sheet.timeFormat)}: ${content.text || "Chưa có kết quả"}`} onClick={(event) => { const rect = event.currentTarget.getBoundingClientRect(); setOpenDay({ id: cell.id!, x: rect.left, y: rect.bottom, position: row.employee.position?.name }); }} onContextMenu={(event) => { event.preventDefault(); setContextCell({ id: cell.id!, x: event.clientX, y: event.clientY, position: row.employee.position?.name, date: cell.date, employeeId: row.employee.id }); }}>
                          {content.text}
                          {markers}
                          {cell.status && VIOLATIONS.has(cell.status) ? <sup className="timesheet-flag is-violation">V</sup> : null}
                          {cell.adjusted ? <sup className="timesheet-flag is-adjusted">S</sup> : null}
                        </button>
                      ) : (
                        <span title={cellTitle(cell, cell.date, sheet.timeFormat)} style={cell.shiftColor && content.text === "" ? ({ "--shift-color": cell.shiftColor } as CSSProperties) : undefined}>
                          {content.text}{markers}
                        </span>
                      )}
                    </td>
                  );
                })}
                <td className="timesheet-total">{row.totals.lateCount}</td>
                <td className="timesheet-total">{row.totals.lateMinutes}</td>
                <td className="timesheet-total">{row.totals.earlyCount}</td>
                <td className="timesheet-total">{row.totals.earlyMinutes}</td>
                <td className="timesheet-total">{row.totals.missingPunchCount}</td>
                <td className="timesheet-total">{row.totals.absentDays}</td>
                {leaveReasons.map(reason => <td key={reason.code} className="timesheet-total" title={reason.name}>{row.leaveTotals?.[reason.code] ? units(row.leaveTotals[reason.code]) : ""}</td>)}
                <td className="timesheet-total" title={`Quỹ trước ngày ${sheet.from.split("-").reverse().join("/")}`}>{row.leavePeriod ? units(row.leavePeriod.opening) : "—"}</td>
                <td className="timesheet-total" title="Phép đã dùng trong tháng theo sổ phép">{row.leavePeriod ? units(row.leavePeriod.used) : "—"}</td>
                <td className="timesheet-total" title={row.leavePeriod ? `Đầu kỳ ${units(row.leavePeriod.opening)} + phát sinh ${units(row.leavePeriod.granted)} − đã dùng ${units(row.leavePeriod.used)} − hết hạn ${units(row.leavePeriod.expired)}` : undefined}>{row.leavePeriod ? units(row.leavePeriod.closing) : "—"}</td>
                <td className="timesheet-total">{units(row.totals.shiftUnits)}</td>
                <td className="timesheet-total">{row.totals.holidayUnits ? units(row.totals.holidayUnits) : ""}</td>
                <td className="timesheet-total">{row.totals.paidLeaveUnits ? units(row.totals.paidLeaveUnits) : ""}</td>
                <td className="timesheet-total">{row.totals.nightHours || ""}</td>
                <td className="timesheet-total">{row.totals.outsideHours || ""}</td>
                <td className="timesheet-total">{row.totals.overtimeHours || ""}</td>
                <td className="timesheet-total">{row.totals.overtimeByKind?.normalDay || ""}</td>
                <td className="timesheet-total">{row.totals.overtimeByKind?.normalNight || ""}</td>
                <td className="timesheet-total">{row.totals.overtimeByKind?.restDay || ""}</td>
                <td className="timesheet-total">{row.totals.overtimeByKind?.restNight || ""}</td>
                <td className="timesheet-total">{row.totals.overtimeByKind?.holidayDay || ""}</td>
                <td className="timesheet-total">{row.totals.overtimeByKind?.holidayNight || ""}</td>
                <td
                  className="timesheet-total"
                  title={row.totals.standardMode === "schedule" ? `Theo lịch ca${row.totals.standardRule ? ` (nhóm ${row.totals.standardRule})` : ""}` : `Nhóm ${row.totals.standardRule}: ${row.totals.standardMode === "auto" ? "số ngày trong tháng trừ Chủ nhật" : "số cố định"}`}
                >
                  {units(row.totals.standardUnits)}
                </td>
                <td className="timesheet-total">{row.totals.workedHours}</td>
                <td className="timesheet-total is-strong">{units(row.totals.totalUnits)}</td>
                <td className="timesheet-total">
                  <ConfirmationBadge row={row} onOpen={() => setFeedbackRow(row)} />
                </td>
              </tr>
            ))}
            {sheet.items.length === 0 ? (
              <tr>
                <td className="timesheet-empty" colSpan={sheet.dates.length + 30 + leaveReasons.length}>
                  Không có nhân sự nào phù hợp trong phạm vi của bạn.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>}

      {!details ? <footer className="timesheet-footer">
        <PeriodBadge period={sheet.period} /><div className="timesheet-legend" aria-label="Chú thích">
          <span>
            <strong>1</strong> số công (hoặc giờ làm)
          </span>
          <span>
            <sup className="timesheet-flag is-violation">V</sup> đi muộn / về sớm / thiếu chấm
          </span>
          <span>
            <sup className="timesheet-flag is-adjusted">S</sup> HR đã sửa tay
          </span>
          <span>
            <strong className="is-danger">x</strong> vắng
          </span>
          <span>
            <strong>N</strong> không có ca
          </span>
          <span>
            <strong className="is-info">L</strong> nghỉ lễ
          </span>
          <span>Bấm vào ô để xem chi tiết{canEdit ? " và sửa công" : ""}.</span>
        </div>
      </footer> : null}

      {contextCell ? <div className={styles.contextLayer} onClick={() => setContextCell(null)} onKeyDown={(event) => { if (event.key === "Escape") setContextCell(null); }}><div className={styles.contextMenu} role="menu" aria-label="Thao tác ngày công" style={{ left: Math.max(8, Math.min(contextCell.x, window.innerWidth - 244)), top: Math.max(8, Math.min(contextCell.y, window.innerHeight - 155)) }}><button autoFocus role="menuitem" type="button" onClick={() => { setOpenDay(contextCell); setContextCell(null); }}>Chi tiết ngày công</button>{canEdit ? <button role="menuitem" disabled={sheet.period.status === "locked"} type="button" onClick={() => { setOpenDay({ ...contextCell, edit: true }); setContextCell(null); }}>Cập nhật chốt vân tay</button> : null}<button role="menuitem" type="button" disabled={!canConfirm || sheet.period.status === "locked"} onClick={async () => { const cell = contextCell; setContextCell(null); if (!window.confirm(`Tính lại công ngày ${cell.date.split("-").reverse().join("/")} của nhân sự đã chọn?`)) return; setCalculation({ running: true, message: null, error: false }); const result = await recalculateAttendanceAction({ from: cell.date, to: cell.date, employeeIds: [cell.employeeId] }); setCalculation({ running: false, message: result.ok ? "Đã yêu cầu tính lại ngày công đã chọn." : result.error, error: !result.ok }); if (result.ok) refresh(); }}>Tính toán lại công</button></div></div> : null}
      {openDay ? <AttendanceDayDrawer timeFormat={sheet.timeFormat} anchor={openDay} initialTab={openDay.edit ? "edit" : "summary"} positionName={openDay.position} canEdit={canEdit} dayId={openDay.id} leaveBreakdown={openCell} locked={sheet.period.status === "locked"} onChanged={refresh} onClose={closeDrawer} /> : null}
      {feedbackRow ? <FeedbackDialog month={sheet.month} row={feedbackRow} onClose={() => setFeedbackRow(null)} onDone={refresh} /> : null}
      {requestsDialog ? <ConfirmTaskDialog busy={requestsDialog.busy} error={requestsDialog.error} onConfirm={toggleRequestsLock} onClose={() => setRequestsDialog(null)} /> : null}
      {historyOpen ? <TimesheetHistoryPanel month={sheet.month} onClose={closeHistory} /> : null}
      {periodDialog ? <PeriodDialog mode={periodDialog} month={sheet.month} rows={sheet.items} canLock={canLock} confirmation={canConfirm && sheet.period.status !== "locked" ? { open: sheet.period.confirmationOpen, ...sheet.confirmations, busy: isTogglingWindow, error: windowError, onToggle: toggleConfirmation } : null} onClose={() => setPeriodDialog(null)} onDone={refresh} /> : null}
    </section>
  );
}
