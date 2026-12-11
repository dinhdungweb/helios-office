import Link from "next/link";
import ui from "@/components/attendance/timesheet.module.css";
import { ShiftPlanWithdraw } from "@/components/hcns/shift-plan-withdraw";
import { PlanningSettingsLink } from "@/components/hcns/shift-planning-controls";
import styles from "@/components/hcns/shift-planning.module.css";
import { StateBlock } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import { ASSIGNMENT_FIELDS, DATE_OPERATORS, type AssignmentSaved } from "@/lib/assignment-plan";
import { assignmentFindAction, assignmentHistoryAction, assignmentOptionsAction } from "@/lib/assignment-plan-actions";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { formatDate, formatDateTime } from "@/lib/request-format";
import { getShiftSettingsData } from "@/lib/shift-api";
import { planColumns } from "@/lib/shift-plan";
import { PLAN_CATEGORIES, PLAN_KINDS, PLAN_MODES, SHIFT_PLANS_PATH, SHIFT_SETUP_PERMISSION, canEditShiftPlan, shiftPlanStatus, shiftPlanSteps, type PlanApproval } from "@/lib/shift-planning";

const otherOperators: Record<string, string> = {
  in: "thuộc", not_in: "không thuộc", eq: "bằng", neq: "khác", contains: "chứa",
  empty: "chưa có dữ liệu", not_empty: "có dữ liệu", any: "không áp dụng"
};

export default async function ShiftPlanDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user] = await Promise.all([params, getCurrentSessionUserOrSignOut()]);
  const allowed = user?.account?.adminRole === "system_admin" || user?.account?.effectivePermissionKeys?.includes(SHIFT_SETUP_PERMISSION);
  const result = allowed ? await Promise.all([assignmentFindAction(id), assignmentOptionsAction(), getShiftSettingsData(), assignmentHistoryAction(id)])
    .then(([saved, options, catalogue, history]) => ({ ok: true as const, plan: saved as AssignmentSaved & { active: boolean; createdAt: string; withdrawnAt: string | null; approvalRequest: PlanApproval | null }, options, catalogue, history }))
    .catch((error: unknown) => ({ ok: false as const, error: error instanceof Error ? error.message : "Chưa tải được phiếu phân ca." }))
    : { ok: false as const, error: "Bạn không có quyền quản lý phân ca." };

  if (!result.ok) return <UserFrame activeModule="attendance" sidebarItem="schedule" title="Chi tiết phiếu phân ca">
    <main className={styles.page}><StateBlock tone="error" title="Chưa mở được phiếu phân ca">{result.error}</StateBlock><Link href={SHIFT_PLANS_PATH}>Về danh sách phiếu phân ca</Link></main>
  </UserFrame>;

  const { plan } = result;
  const config = plan.config;
  const approval = plan.approvalRequest;
  const canWithdraw = plan.active && (!approval || (approval.status === "approved" && (
    user?.account?.adminRole === "system_admin" || approval.steps.some((step) => step.round === approval.round &&
      step.assignees.some(({ status, employee }) => status === "approved" && employee.id === user?.account?.employeeId))
  )));
  const historyLabels: Record<string, string> = {
    "shift_plan.create": "Tạo phiếu", "shift_plan.update": "Cập nhật phiếu", "shift_plan.approve": "Duyệt phiếu",
    "shift_plan.withdraw": "Hoàn duyệt", "shift_plan.restore": "Khôi phục lịch sau khi hoàn duyệt bản sửa"
  };
  const columns = planColumns(config.mode, config.from, config.to ?? "", config.cycle);
  const options = result.options;
  const people = new Map(options.employees.map((employee) => [employee.id, employee]));
  const departmentNames = new Map(options.departments.map(({ id, name }) => [id, name]));
  const positionNames = new Map(options.positions.map(({ id, name }) => [id, name]));
  const shiftNames = new Map<string, string>([["off", "Nghỉ tuần"], ["cancel", "Nghỉ thường/Hủy ca"], ["auto", "Tự động lấy ca"]]);
  if (result.catalogue.source === "api") result.catalogue.shifts.forEach(({ id, code, name }) => shiftNames.set(id, `${code} · ${name}`));
  const details = [
    ["Kiểu phân ca", PLAN_KINDS[config.kind]],
    ["Loại ca", PLAN_CATEGORIES[config.category]],
    ["Phân công", config.mode === "cycle" ? `${PLAN_MODES[config.mode]} · ${config.cycle} ngày` : PLAN_MODES[config.mode]],
    ["Từ ngày", formatDate(config.from)], ["Đến ngày", config.to ? formatDate(config.to) : "Không giới hạn"],
    ["Trạng thái", shiftPlanStatus(plan).label], ["Ngày tạo", formatDate(plan.createdAt)],
    ...(plan.approvalRequest ? [["Bước duyệt", shiftPlanSteps(plan.approvalRequest) || "—"]] : [])
  ];

  return <UserFrame activeModule="attendance" sidebarItem="schedule" title="Chi tiết phiếu phân ca" moduleQuickCreateKeys={["attendance-shift-assignment"]}>
    <main className={styles.page} aria-label="Chi tiết phiếu phân ca">
      <section className={styles.panel} aria-labelledby="shift-plan-title">
        <div className={styles.toolbar}>
          <h1 id="shift-plan-title">{plan.title}</h1>
          <div className={styles.actions}>
            <Link className={ui.action} href={SHIFT_PLANS_PATH}>Về danh sách</Link>
            <PlanningSettingsLink />
            {plan.approvalRequest && <Link className={ui.action} href={`/user/requests/detail?id=${plan.approvalRequest.id}&tab=workflow`}>Quy trình duyệt</Link>}
            <Link className={ui.action} href={`/user/attendance/shift-schedule/new?copy=${plan.id}`}>Nhân bản</Link>
            {canWithdraw && <ShiftPlanWithdraw id={plan.id} title={plan.title} updatedAt={plan.updatedAt} />}
            {canEditShiftPlan(plan) && <Link className="primary-button" href={`/user/attendance/shift-schedule/new?id=${plan.id}`}>Sửa phiếu</Link>}
          </div>
        </div>
        <div className={styles.detail}><h2>Thông tin chung</h2><dl>
          {details.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl></div>
      </section>
      {config.conditions.length > 0 && <section className={`${styles.panel} ${styles.detail}`} aria-label="Điều kiện áp dụng">
        <h2>Điều kiện áp dụng</h2>
        {config.conditions.map((group, index) => <ul key={index} aria-label={`Nhóm điều kiện ${index + 1}`}>
          {group.map((condition, conditionIndex) => {
            const field = ASSIGNMENT_FIELDS.find(({ value }) => value === condition.field);
            const operator = (field?.type === "date" ? DATE_OPERATORS.find(({ value }) => value === condition.operator)?.label : otherOperators[condition.operator]) ?? condition.operator;
            const values = condition.values.map((value) => {
              if (field?.type === "departments") return departmentNames.get(value) ?? "Phòng ban không còn khả dụng";
              if (field?.type === "positions") return positionNames.get(value) ?? "Vị trí không còn khả dụng";
              if (field?.type === "jobTitles") return options.jobTitles.find(({ id }) => id === value)?.name ?? "Chức vụ không còn khả dụng";
              if (field?.type === "employees") return people.get(value)?.fullName ?? "Nhân sự không còn khả dụng";
              return field?.type === "date" ? formatDate(value) : value;
            });
            return <li key={conditionIndex}>{field?.label ?? condition.field} {operator} {values.join(", ")}</li>;
          })}
          {index < config.conditions.length - 1 && <li className={styles.muted}>Hoặc nhóm tiếp theo</li>}
        </ul>)}
      </section>}
      <section className={styles.panel} aria-label="Chi tiết phân ca">
        <div className={styles.toolbar}><h2 id="plan-assignments">Chi tiết phân ca</h2></div>
        <div className={styles.tableWrap} tabIndex={0} aria-labelledby="plan-assignments">
          <table className={styles.table}>
            <thead><tr><th scope="col">Đối tượng</th>
              {config.kind === "mobile" && <><th scope="col">Phòng ban hỗ trợ</th><th scope="col">Vị trí hỗ trợ</th><th scope="col">Chấm công tự động</th></>}
              {config.mode === "fixed" && <th scope="col">Ngày</th>}
              {columns.map(({ key, label }) => <th scope="col" key={key}>{label}</th>)}
            </tr></thead>
            <tbody>{config.rows.map((row, index) => <tr key={row.id ?? index}>
              <th scope="row">{config.kind === "groups" ? config.conditions.length ? "Nhân sự thỏa điều kiện" : "Nhân sự trong phạm vi" : row.employeeIds.map((employeeId) => {
                const employee = people.get(employeeId);
                return employee ? `${employee.code} · ${employee.fullName}` : "Nhân sự không còn khả dụng";
              }).join(", ")}</th>
              {config.kind === "mobile" && <><td>{departmentNames.get(row.departmentId ?? "") ?? "—"}</td><td>{positionNames.get(row.positionId ?? "") ?? "—"}</td><td>{row.autoAttendance ? "Có" : "Không"}</td></>}
              {config.mode === "fixed" && <td>{formatDate(row.date)}</td>}
              {columns.map(({ key }) => <td key={key}>{row.slots[key]?.map((shiftId) => shiftNames.get(shiftId) ?? "Ca không còn khả dụng").join(" + ") || "—"}</td>)}
            </tr>)}</tbody>
          </table>
        </div>
      </section>
      <section className={`${styles.panel} ${styles.detail}`} aria-label="Đính kèm">
        <h2>Đính kèm</h2>
        {plan.files.length ? <ul>{plan.files.map((file) => <li key={file.id}><a href={`/api/files/${encodeURIComponent(file.id)}?download=1`}>{file.fileName}</a></li>)}</ul>
          : <p className={styles.muted}>Chưa có tệp đính kèm.</p>}
      </section>
      <section className={`${styles.panel} ${styles.detail}`} aria-label="Lịch sử phân ca">
        <h2>Lịch sử phân ca</h2>
        {result.history.length ? <ul>{result.history.map((entry) => <li key={entry.id}>
          <strong>{historyLabels[entry.action] ?? entry.action}</strong> · {formatDateTime(entry.createdAt)}
          {entry.actor ? ` · ${entry.actor}` : ""}{entry.reason ? ` · ${entry.reason}` : ""}
        </li>)}</ul> : <p className={styles.muted}>Chưa có lịch sử phân ca.</p>}
      </section>
    </main>
  </UserFrame>;
}
