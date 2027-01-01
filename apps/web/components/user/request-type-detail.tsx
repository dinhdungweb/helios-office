import Link from "next/link";
import styles from "./request-type-detail.module.css";
import { punchDay } from "@/lib/checkin-punch-date";
import {
  formatDate,
  formatMoney,
  minuteLabel,
  shiftChangeDetail,
  type BusinessTripPayload,
  type ProposalPayload,
  formatHours,
  formatTime,
  type AbsencePayload,
  type CheckinOutPayload,
  type LeavePayload,
  type LeaveRange,
  type OvertimePayload,
  type RequestDetail,
  type ResignationPayload,
  type ShiftChangePayload
} from "@/lib/request-format";

// What each request type shows on its detail page (LV-04 for leave, Phase 3b task 9 for the others).

const hours = (minutes: number) => formatHours(Math.round((minutes / 60) * 100) / 100);

// The type's own fact next to "Loại đơn" (e.g. paid or not).
export function typeFact(request: RequestDetail): { label: string; value: string } {
  const payload = request.payload as Record<string, unknown>;
  switch (request.type) {
    case "absence":
      return { label: "Loại vắng mặt", value: String(payload.kindLabel ?? "") };
    case "shift_extension":
    case "overtime":
      return { label: "Loại làm thêm", value: String(payload.kindLabel ?? "") };
    case "shift_registration":
      return { label: "Kiểu đăng ký", value: payload.registrationMode === "fixed" ? "Theo ngày cố định" : "Theo khoảng ngày" };
    case "work_regime":
      return { label: "Chế độ", value: payload.flexible ? "Thời gian linh hoạt" : "Đi muộn / Về sớm" };
    case "shift_change":
      return { label: "Ca hiện tại", value: (payload as Partial<ShiftChangePayload>).fromShift?.code ?? "Ngày nghỉ" };
    case "resignation":
      return { label: "Báo trước", value: `${(payload as Partial<ResignationPayload>).noticeDays ?? 0} ngày` };
    case "checkin_out":
      return { label: "Ca làm việc", value: (payload as Partial<CheckinOutPayload>).shiftCode ?? "Không có ca" };
    case "business_trip":
      return { label: "Nơi công tác", value: (payload as Partial<BusinessTripPayload>).destination ?? "" };
    case "proposal":
      return { label: "Tổng tiền", value: formatMoney((payload as Partial<ProposalPayload>).totalAmount ?? 0) };
    case "profile_change":
      return { label: "Thông tin cần cập nhật", value: String(payload.label ?? "") };
    case "labor_contract":
      return { label: "Thao tác", value: payload.operation === "update" ? "Chỉnh sửa" : payload.operation === "renew" ? "Gia hạn" : "Tạo mới" };
    case "personnel_decision":
      return { label: "Quyết định", value: `${String(payload.kindLabel ?? "")} ${String(payload.number ?? "")} — hiệu lực ${formatDate(String(payload.effectiveDate ?? ""))}` };
    default:
      return { label: "Tính công", value: payload.paid === undefined ? "" : payload.paid ? "Có lương" : "Không lương" };
  }
}

type Table = { label: string; headers: string[]; rows: Array<{ key: string; cells: string[] }> };

// Percentages from the Trial detail grids. The last column takes the remaining space.
const columnWidths: Record<string, number[]> = {
  shift_change: [35, 14, 17],
  checkin_out: [18.49, 14.69, 14.68, 11.89, 25.89],
  leave: [30.65, 30.65, 16.87],
  absence: [16.52, 10, 10, 19.31, 16.82, 12.51],
  shift_extension: [14.87, 22.08, 13.68, 13.54, 14.78],
  overtime: [10.56, 11.72, 10.06, 9.96, 7.73, 6.51, 19.19, 16.44]
};

function leaveDetail({ ranges = [], days = [], wholeRanges }: Partial<LeavePayload>): Table {
  // LV-40 keeps the original intervals for unsplit requests. For split ones,
  // only their first and last working dates can have a partial boundary.
  const intervals: LeaveRange[] = wholeRanges && ranges.length ? ranges : days.map(({ date }) => {
    const range = ranges.find(({ fromDate, toDate }) => fromDate <= date && toDate >= date);
    const start = range?.fromDate === date;
    const end = range?.toDate === date;
    return {
      fromDate: date, toDate: date,
      fromTime: start ? range.fromTime : null, toTime: end ? range.toTime : null,
      fromHalf: start ? range.fromHalf : range?.fromHalf && "first",
      toHalf: end ? range.toHalf : range?.toHalf && "second"
    };
  });
  const boundary = (date: string, time?: string | null, half?: LeaveRange["fromHalf"]) =>
    [time || (half === "first" ? "Nửa ca đầu" : half === "second" ? "Nửa ca sau" : ""), formatDate(date)].filter(Boolean).join(" ");
  return {
    label: "Các ngày nghỉ",
    headers: ["Bắt đầu", "Kết thúc", "Thời lượng", "Thời gian theo ca"],
    rows: intervals.map(({ fromDate, toDate, fromTime, toTime, fromHalf, toHalf }, index) => {
      const taken = days.filter(({ date }) => date >= fromDate && date <= toDate);
      const scheduled = taken.reduce((total, day) => total + day.units, 0);
      const calendarDays = 1 + (Date.parse(toDate) - Date.parse(fromDate)) / 86_400_000
        - (fromHalf === "second" ? 0.5 : 0) - (toHalf === "first" ? 0.5 : 0);
      const duration = fromHalf || toHalf ? `${calendarDays} (Ngày)` : hours(taken.reduce((sum, day) => sum + day.minutes, 0));
      return { key: String(index), cells: [
        boundary(fromDate, fromTime, fromHalf), boundary(toDate, toTime, toHalf),
        duration, `${Math.round(scheduled * 100) / 100} (Ngày)`
      ] };
    })
  };
}

function table(request: RequestDetail): Table | null {
  const payload = request.payload;
  switch (request.type) {
    case "leave":
      return leaveDetail(payload as Partial<LeavePayload>);
    case "absence": {
      const item = payload as Partial<AbsencePayload>;
      return {
        label: "Các khoảng vắng mặt",
        headers: ["Ngày vắng mặt", "Từ", "Đến", "Lý do", "Thời lượng (giờ)", "Tính công", "Yêu cầu chốt"],
        rows: (item.ranges ?? []).map((range, index) => ({ key: String(index), cells: [
          formatDate(range.date), range.fromTime, range.toTime, range.reasonName ?? item.kindLabel ?? "",
          String(Math.round(range.minutes / 60 * 100) / 100),
          (range.kind ?? item.kind) === "company" ? "Có" : "Không",
          (range.attendanceCloseRequested ?? item.attendanceCloseRequested) ? "Có" : "Không"
        ] }))
      };
    }
    case "shift_registration": {
      // LV-28: cột và trạng thái từng dòng theo chi tiết Đơn đăng ký ca của Trial.
      const entries = Array.isArray(payload.entries) ? payload.entries as Array<{ date: string; code?: string; name?: string; startMinute?: number; endMinute?: number; minutes?: number }> : [];
      const state = request.status === "approved" ? "Đã xác thực" : "Chờ xác thực";
      return { label: "Chi tiết", headers: ["Ngày đăng ký", "Ca làm việc", "Tổng số giờ", "Trạng thái"], rows: entries.map((entry, index) => ({ key: String(index), cells: [
        formatDate(entry.date),
        entry.startMinute !== undefined && entry.endMinute !== undefined ? `${entry.code ?? ""} (${minuteLabel(entry.startMinute)} - ${minuteLabel(entry.endMinute)})` : `${entry.code ?? ""} · ${entry.name ?? ""}`,
        // Trial: đơn chưa xác thực hiện tổng số giờ 0.
        request.status !== "approved" ? "0" : entry.minutes === undefined ? "—" : String(Math.round(entry.minutes / 60 * 100) / 100),
        state
      ] })) };
    }
    case "work_regime": {
      const interval = `${formatDate(String(payload.fromDate))} – ${formatDate(String(payload.toDate))}`;
      const durations = payload.flexible ? [["Thời gian linh hoạt", payload.total]] : [["Đi muộn", payload.late], ["Về sớm", payload.early]];
      return {
        label: "Thời gian làm theo chế độ", headers: ["Từ ngày – Đến ngày", "Chế độ", "Thời lượng"],
        rows: durations.filter(([, value]) => Number(value) > 0).map(([label, minutes], index) => ({
          key: String(label), cells: [index ? "" : interval, String(label), `${minutes} Phút`]
        }))
      };
    }
    case "overtime": {
      const item = payload as Partial<OvertimePayload>;
      const ranges = item.ranges?.length ? item.ranges : [item];
      return {label:"Chi tiết",headers:["Ngày","Thời gian","Tổng số giờ","Kiểu","Chốt","Lý do","Địa điểm chấm công định vị","Địa chỉ chấm công Wifi","Ghi chú"],rows:ranges.map((range,index)=>({key:String(index),cells:[formatDate(range.date),`${range.fromTime} - ${range.toTime}${range.overnight?" (hôm sau)":""}`,Number((range.minutes??0)/60).toLocaleString("vi-VN",{maximumFractionDigits:2}),(range.compensationMode??(item.compensatory?"leave":"work")) === "leave"?"Nghỉ bù":"Tính công",(range.attendanceCloseRequested??item.attendanceCloseRequested)?"Có":"Không",range.rowReason||"",range.attendanceLocation||"",range.attendancePosition||"",range.note||""]}))};
    }
    case "shift_extension": {
      const item = payload as Partial<OvertimePayload>;
      const ranges = item.ranges?.length ? item.ranges : [item];
      const entries = payload.entries as Array<{ date: string; code: string; startMinute?: number; endMinute?: number; minutes?: number; rowReason?: string }> | undefined;
      return {
        label: "Chi tiết tăng ca",
        headers: ["Ngày", "Ca tăng", "Tổng số giờ", "Kiểu", "Yêu cầu chốt", "Lý do"],
        rows: ranges.map((range, index) => {
          // Older snapshots only stored the time range, without the extra shift's net minutes.
          const entry = entries?.[index];
          const start = entry?.startMinute === undefined ? range.fromTime : minuteLabel(entry.startMinute);
          const end = entry?.endMinute === undefined ? range.toTime : minuteLabel(entry.endMinute);
          const minutes = entry?.minutes ?? (ranges.length === 1 ? item.minutes : range.minutes);
          return { key: String(index), cells: [
            formatDate(entry?.date ?? range.date), `${entry?.code ?? ""} (${start} - ${end})${range.overnight ? " (hôm sau)" : ""}`,
            minutes === undefined ? "—" : String(Math.round(minutes / 60 * 100) / 100),
            item.compensatory ? "Nghỉ bù" : "Tính công",
            (range.attendanceCloseRequested ?? item.attendanceCloseRequested) ? "Có" : "Không",
            entry?.rowReason ?? range.rowReason ?? ""
          ] };
        })
      };
    }
    case "checkin_out": {
      const item = payload as Partial<CheckinOutPayload>;
      const row = (kind: string, time: string, date = item.date) => ({
        key: kind, cells: [formatDate(date), time, kind, item.shiftCode ?? "", item.reason ?? "", item.fined ? "Có" : "Không"]
      });
      return {
        label: "Giờ chấm công",
        headers: ["Ngày chốt", "Thời gian", "Loại chốt", "Ca", "Lý do", "Phạt tiền"],
        rows: [
          ...(item.checkIn ? [row("Vào", item.checkIn)] : []),
          ...(item.checkOut ? [row("Ra", item.checkOut, item.checkOutNextDay && item.date ? punchDay(item.date, 1) : item.date)] : [])
        ]
      };
    }
    case "shift_change":
      return shiftChangeDetail(payload as Partial<ShiftChangePayload>);
    case "business_trip": {
      const item = payload as Partial<BusinessTripPayload>;
      return {
        label: "Ngày công tác",
        headers: ["Ngày", "Thời gian", "Ca"],
        rows: [
          ...(item.days ?? []).map((day) => ({ key: day.date, cells: [formatDate(day.date), day.fromTime && day.toTime ? `Từ ${day.fromTime} đến ${day.toTime}` : day.fromTime ? `Từ ${day.fromTime}` : day.toTime ? `Đến ${day.toTime}` : "Cả ngày", day.shiftCode] })),
          { key: "info", cells: ["Phương tiện / chi phí", item.transport || "—", item.estimatedCost ? formatMoney(item.estimatedCost) : "—"] }
        ]
      };
    }
    case "profile_change": {
      const show = (value: unknown) => value
        ? payload.field === "birthDate" ? formatDate(String(value)) : String(value)
        : "—";
      return {
        label: "Nội dung cập nhật hồ sơ",
        headers: payload.restricted ? ["Thông tin", "Giá trị"] : ["Thông tin", "Trong hồ sơ", "Đề nghị"],
        rows: [{ key: "profile-change", cells: payload.restricted
          ? [String(payload.label ?? ""), "Giới hạn quyền xem"]
          : [String(payload.label ?? ""), show(payload.before), show(payload.proposed)] }]
      };
    }
    case "personnel_decision": {
      // HR-19: old → new terms per employee; salary amounts are encrypted in the payload and shown
      // on the decision page to those allowed to see salaries.
      type Ref = { name?: string } | null;
      const items = ((payload as { items?: Array<{ employeeId: string; employeeName: string; before: Record<string, Ref>; after: Record<string, Ref>; salary: { lines: { name: string }[] } | null }> }).items ?? []);
      const name = (ref: Ref | undefined) => ref?.name ?? "--";
      // "Old → new" only where the decision changes something.
      const change = (before: Ref | undefined, after: Ref | undefined) => (name(before) === name(after) ? name(after) : `${name(before)} → ${name(after)}`);
      const salaryKind = (payload as { kind?: string }).kind === "salary_adjustment";
      return {
        label: "Nhân viên trong quyết định",
        headers: salaryKind ? ["Nhân viên", "Phòng ban", "Điều chỉnh lương"] : ["Nhân viên", "Phòng ban", "Vị trí", "Chức vụ"],
        rows: items.map((item) => ({
          key: item.employeeId,
          cells: salaryKind
            ? [item.employeeName, name(item.before.department), item.salary ? `${item.salary.lines.map((line) => line.name).join(", ")} (số tiền xem ở trang quyết định)` : "--"]
            : [item.employeeName, change(item.before.department, item.after.department), change(item.before.position, item.after.position), change(item.before.jobTitle, item.after.jobTitle)]
        }))
      };
    }
    case "proposal": {
      const item = payload as Partial<ProposalPayload>;
      return {
        label: "Hạng mục đề xuất",
        headers: ["Hạng mục", "Số lượng × đơn giá", "Thành tiền"],
        rows: [
          ...(item.items ?? []).map((line, index) => ({
            key: `${index}`,
            cells: [line.note ? `${line.name} (${line.note})` : line.name, `${line.quantity.toLocaleString("vi-VN")}${line.unit ? ` ${line.unit}` : ""} × ${formatMoney(line.unitPrice)}`, formatMoney(line.amount)]
          })),
          { key: "total", cells: ["Tổng cộng", item.payee ? `Nhận tiền: ${item.payee}` : "", formatMoney(item.totalAmount ?? 0)] }
        ]
      };
    }
    case "resignation": {
      const item = payload as Partial<ResignationPayload>;
      return { label: "Thôi việc", headers: ["Ngày làm việc cuối", "Bàn giao"], rows: [{ key: "resign", cells: [formatDate(item.lastWorkingDate), item.handover || "—"] }] };
    }
    default:
      return null;
  }
}

export function RequestTypeDetailTable({ request }: { request: RequestDetail }) {
  if (request.type === "labor_contract") {
    const { operation, employeeName, employeeCode, contractType, code, startDate, endDate, contractId,
      proposedTerms, proposedSalary, salaryHidden } = request.payload as {
      operation?: string; employeeName?: string; employeeCode?: string; contractType?: string; code?: string;
      startDate?: string; endDate?: string | null; contractId?: string;
      proposedTerms?: { label: string; value: string }[];
      proposedSalary?: { effectiveFrom: string; lines: { name: string; amount: number }[]; insuranceSalary?: number | null }[];
      salaryHidden?: boolean;
    };
    const pendingCode = operation !== "update" && !contractId;
    const pending = request.status === "pending";
    return <>
      <dl className={`request-general-grid ${styles.contract}`}>
        <div className="request-field"><dt>Nhân sự</dt><dd>{[employeeCode, employeeName].filter(Boolean).join(" - ")}</dd></div>
        <div className="request-field"><dt>{pendingCode ? "Mã HĐ dự kiến" : "Mã HĐ"}</dt><dd>{code || "—"}</dd></div>
        <div className="request-field"><dt>Loại hợp đồng</dt><dd>{contractType || "—"}</dd></div>
        <div className="request-field"><dt>Hiệu lực</dt><dd>{formatDate(startDate)} – {formatDate(endDate) || "Không xác định thời hạn"}</dd></div>
        {pending && proposedTerms?.map(({ label, value }, index) =>
          <div key={index} className="request-field"><dt>{label}</dt><dd>{value || "—"}</dd></div>
        )}
      </dl>
      {pending && pendingCode && <p className="contract-form-hint">Mã hợp đồng được cấp chính thức khi duyệt.</p>}
      {pending && (salaryHidden
        ? <p className="contract-form-hint">Bạn không có quyền xem thông tin lương của hợp đồng này.</p>
        : proposedSalary?.map(({ effectiveFrom, lines, insuranceSalary }, index) =>
          <section className={styles.proposedSalary} key={index}>
            <h3>Lương và phụ cấp từ ngày {formatDate(effectiveFrom)}</h3>
            <dl>
              {lines.map(({ name, amount }, i) =>
                <div key={i}><dt>{name}</dt><dd>{formatMoney(amount)}</dd></div>
              )}
              {insuranceSalary != null && <div><dt>Lương đóng bảo hiểm</dt><dd>{formatMoney(insuranceSalary)}</dd></div>}
            </dl>
          </section>
        ))}
      {contractId && <Link className="secondary-button" href={`/apps/personnel-contract-contract/view?ID=${encodeURIComponent(contractId)}`}>Mở hợp đồng</Link>}
    </>;
  }
  if (request.type === "shift_assignment_plan") {
    const { shiftPlanId } = request.payload as { shiftPlanId?: string };
    return shiftPlanId ? <Link className="secondary-button" href={`/user/attendance/shift-schedule/plans/${encodeURIComponent(shiftPlanId)}`}>Mở phiếu phân ca</Link> : null;
  }
  if (request.type === "payroll_cycle") {
    const { cycleId } = request.payload as { cycleId?: string };
    return cycleId ? <Link className="secondary-button" href={`/apps/payroll/cycles?cycle=${encodeURIComponent(cycleId)}`}>Mở bảng lương</Link> : null;
  }
  const data = table(request);
  if (!data) return null;
  const widths = columnWidths[request.type];
  const tableStyle = widths ? styles.calendarTable : data.headers.length > 4 ? styles.attendance : "";
  const recorded = request.type === "checkin_out" ? (request.payload as Partial<CheckinOutPayload>).recorded : undefined;
  return (
    <>
    {recorded && (recorded.checkIn || recorded.checkOut) && (
      <p className={styles.recorded}>Đã ghi nhận {formatTime(recorded.checkIn) || "—"} – {formatTime(recorded.checkOut) || "—"}</p>
    )}
    <div className={`request-detail-table ${tableStyle}`} data-request-grid={request.type} role="table" aria-label={data.label}>
      <div role="rowgroup">
        <div role="row">
          {data.headers.map((header, index) => (
            <span role="columnheader" key={index} style={widths?.[index] ? { width: `${widths[index]}%` } : undefined}>
              {header}
            </span>
          ))}
        </div>
        {data.rows.map((row) => (
          <div role="row" key={row.key}>
            {row.cells.map((cell, index) => (
              <strong role="cell" key={index}>
                {cell}
              </strong>
            ))}
          </div>
        ))}
      </div>
    </div>
    </>
  );
}
