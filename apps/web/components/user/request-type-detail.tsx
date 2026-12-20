import Link from "next/link";
import styles from "./request-type-detail.module.css";
import {
  formatDate,
  formatMoney,
  minuteLabel,
  type BusinessTripPayload,
  type ProposalPayload,
  formatHours,
  formatTime,
  type AbsencePayload,
  type CheckinOutPayload,
  type LeavePayload,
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

function table(request: RequestDetail): Table | null {
  const payload = request.payload;
  switch (request.type) {
    case "absence": {
      const ranges = (payload as Partial<AbsencePayload>).ranges ?? [];
      return { label: "Các khoảng vắng mặt", headers: ["Ngày", "Thời gian", "Số giờ"], rows: ranges.map((range, index) => ({ key: `${index}`, cells: [formatDate(range.date), `${range.fromTime} – ${range.toTime}`, hours(range.minutes)] })) };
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
      return { label: "Thời gian làm theo chế độ", headers: ["Từ ngày – Đến ngày", "Chế độ", "Thời lượng"], rows: payload.flexible ? [
        { key: "flexible", cells: [`${formatDate(String(payload.fromDate))} – ${formatDate(String(payload.toDate))}`, "Thời gian linh hoạt", hours(Number(payload.total ?? 0))] }
      ] : [
        { key: "late", cells: [`${formatDate(String(payload.fromDate))} – ${formatDate(String(payload.toDate))}`, "Đi muộn", hours(Number(payload.late ?? 0))] },
        { key: "early", cells: ["", "Về sớm", hours(Number(payload.early ?? 0))] }
      ] };
    }
    case "overtime": {
      const item = payload as Partial<OvertimePayload>;
      const ranges = item.ranges?.length ? item.ranges : [item];
      return {label:"Chi tiết",headers:["Ngày","Thời gian","Tổng số giờ","Kiểu","Chốt","Lý do","Địa điểm chấm công định vị","Địa chỉ chấm công Wifi","Ghi chú"],rows:ranges.map((range,index)=>({key:String(index),cells:[formatDate(range.date),`${range.fromTime} - ${range.toTime}${range.overnight?" (hôm sau)":""}`,Number((range.minutes??0)/60).toLocaleString("vi-VN",{maximumFractionDigits:2}),(range.compensationMode??(item.compensatory?"leave":"work")) === "leave"?"Nghỉ bù":"Tính công",(range.attendanceCloseRequested??item.attendanceCloseRequested)?"Có":"Không",range.rowReason||"",range.attendanceLocation||"",range.attendancePosition||"",range.note||""]}))};
    }
    case "shift_extension": {
      const item = payload as Partial<OvertimePayload>;
      const ranges = item.ranges?.length ? item.ranges : [item];
      return {
        label: "Chi tiết tăng ca",
        headers: ["Ngày", "Thời gian / Ca", "Số giờ / Thông tin bổ sung"],
        rows: ranges.map((range, index) => ({ key: String(index), cells: [formatDate(range.date), `${range.fromTime} – ${range.toTime}${range.overnight ? " (hôm sau)" : ""}${range.shiftCode ? ` · ${range.shiftCode}` : ""}`, [hours(range.minutes ?? 0), range.rowReason, range.attendanceLocation, range.attendancePosition, range.note].filter(Boolean).join(" · ")] }))
      };
    }
    case "checkin_out": {
      const item = payload as Partial<CheckinOutPayload>;
      return {
        label: "Giờ chấm công",
        headers: ["", "Đã ghi nhận", "Giải trình"],
        rows: [
          { key: "in", cells: ["Giờ vào", formatTime(item.recorded?.checkIn) || "—", item.checkIn ?? "—"] },
          { key: "out", cells: ["Giờ ra", formatTime(item.recorded?.checkOut) || "—", item.checkOut ? `${item.checkOut}${item.checkOutNextDay ? " (hôm sau)" : ""}` : "—"] },
          ...(item.reasonId ? [{ key: "fined", cells: ["Phạt tiền", "", item.fined ? "Có" : "Không"] }] : [])
        ]
      };
    }
    case "shift_change": {
      const item = payload as Partial<ShiftChangePayload>;
      return {
        label: "Đổi ca",
        headers: ["Ngày", "Ca hiện tại", "Đổi sang"],
        rows: (item.entries ?? [item]).map((entry, index) => ({ key: String(index), cells: [formatDate(entry.date), entry.fromShift ? `${entry.fromShift.code} · ${entry.fromShift.name}` : "Ngày nghỉ", entry.toShift ? `${entry.toShift.code} · ${entry.toShift.name}` : ""] }))
      };
    }
    case "business_trip": {
      const item = payload as Partial<BusinessTripPayload>;
      return {
        label: "Ngày công tác",
        headers: ["Ngày", "Thời gian", "Ca"],
        rows: [
          ...(item.days ?? []).map((day) => ({ key: day.date, cells: [formatDate(day.date), day.fromTime ? `Từ ${day.fromTime}` : day.toTime ? `Đến ${day.toTime}` : "Cả ngày", day.shiftCode] })),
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
    default: {
      const { days = [], ranges = [], wholeRanges } = payload as Partial<LeavePayload>;
      // LV-40 "Tách đơn nghỉ phép, nghỉ bù khi tạo nhiều ngày" was off when this was made.
      if (wholeRanges) return {
        label: "Các ngày nghỉ",
        headers: ["Thời gian", "Số ngày", "Công"],
        rows: ranges.map((range) => {
          const taken = days.filter(({ date }) => date >= range.fromDate && date <= range.toDate);
          return { key: range.fromDate, cells: [range.fromDate === range.toDate ? formatDate(range.fromDate) : `${formatDate(range.fromDate)} – ${formatDate(range.toDate)}`,
            String(taken.length), (Math.round(taken.reduce((sum, day) => sum + day.units, 0) * 100) / 100).toLocaleString("vi-VN")] };
        })
      };
      return {
        label: "Các ngày nghỉ",
        headers: ["Ngày", "Thời gian nghỉ", "Công"],
        rows: days.map((day) => ({ key: day.date, cells: [formatDate(day.date), `${Math.floor(day.minutes / 60)} giờ${day.minutes % 60 ? ` ${day.minutes % 60} phút` : ""}`, String(day.units)] }))
      };
    }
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
  return (
    <div className={`request-detail-table${request.type === "overtime" ? ` ${styles.overtime}` : ""}`} role="table" aria-label={data.label}>
      <div role="rowgroup">
        <div role="row">
          {data.headers.map((header, index) => (
            <span role="columnheader" key={index}>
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
  );
}
