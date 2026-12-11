import Link from "next/link";
import ui from "@/components/attendance/timesheet.module.css";
import { ShiftPlanDelete } from "@/components/hcns/shift-plan-delete";
import { ShiftPlanWithdraw } from "@/components/hcns/shift-plan-withdraw";
import styles from "@/components/hcns/shift-planning.module.css";
import { StateBlock } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import { ASSIGNMENT_FIELDS, DATE_OPERATORS, type AssignmentSaved } from "@/lib/assignment-plan";
import { assignmentFindAction, assignmentHistoryAction, assignmentOptionsAction } from "@/lib/assignment-plan-actions";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { CaretLeft, Copy, PencilSimple } from "@/lib/icons";
import { formatDate, formatDateTime } from "@/lib/request-format";
import { getShiftSettingsData } from "@/lib/shift-api";
import { planColumns } from "@/lib/shift-plan";
import { PLAN_CATEGORIES, PLAN_KINDS, PLAN_MODES, SHIFT_PLANS_PATH, SHIFT_SETUP_PERMISSION, canDeleteShiftPlan, canEditShiftPlan, shiftPlanStatus, shiftPlanSteps, type PlanApproval } from "@/lib/shift-planning";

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
    "shift_plan.withdraw": "Hoàn duyệt", "shift_plan.delete": "Xóa phiếu", "shift_plan.restore": "Khôi phục lịch sau khi hoàn duyệt bản sửa"
  };
  const columns = planColumns(config.mode, config.from, config.to ?? "", config.cycle);
  const options = result.options;
  const people = new Map(options.employees.map((employee) => [employee.id, employee]));
  const departmentNames = new Map(options.departments.map(({ id, name }) => [id, name]));
  const positionNames = new Map(options.positions.map(({ id, name }) => [id, name]));
  const shiftNames = new Map<string, string>([["off", "Nghỉ tuần"], ["cancel", "Nghỉ thường/Hủy ca"], ["auto", "Tự động lấy ca"]]);
  if (result.catalogue.source === "api") result.catalogue.shifts.forEach(({ id, code, name }) => shiftNames.set(id, `${code} · ${name}`));
  const status = shiftPlanStatus(plan);
  const assignedPeople = config.rows.flatMap((row) => row.employeeIds.flatMap((id) => {
    const employee = people.get(id);
    return employee ? [employee] : [];
  }));
  const departments = config.kind === "mobile"
    ? config.rows.map((row) => departmentNames.get(row.departmentId ?? ""))
    : assignedPeople.map(({ department }) => department.name);
  const positions = config.kind === "mobile"
    ? config.rows.map((row) => positionNames.get(row.positionId ?? ""))
    : assignedPeople.map(({ position }) => position?.name);
  const approvers = approval?.steps.filter(({ round }) => round === approval.round)
    .flatMap(({ assignees }) => assignees.filter(({ status }) => status === "approved").map(({ employee }) => employee.fullName)) ?? [];
  const details = [
    ["Tiêu đề", plan.title],
    ["Phòng ban", [...new Set(departments.filter(Boolean))].join(", ") || "—"],
    ["Vị trí", [...new Set(positions.filter(Boolean))].join(", ") || "—"],
    ["Kiểu phân ca", PLAN_KINDS[config.kind]],
    ["Loại ca", PLAN_CATEGORIES[config.category]],
    ["Phân công", config.mode === "cycle" ? `${PLAN_MODES[config.mode]} · ${config.cycle} ngày` : PLAN_MODES[config.mode]],
    ["Thời gian áp dụng", config.to ? `${formatDate(config.from)} – ${formatDate(config.to)}` : `Từ ${formatDate(config.from)} · Không giới hạn`],
    ["Trạng thái", status.label],
    ...(approval ? [
      ["Người duyệt", [...new Set(approvers)].join(", ") || "—"],
      ["Bước duyệt", shiftPlanSteps(approval) || "—"]
    ] : []),
    ["Ngày tạo", formatDate(plan.createdAt)]
  ];

  return <UserFrame activeModule="attendance" sidebarItem="schedule" title={plan.title} moduleQuickCreateKeys={["attendance-shift-assignment"]}>
    <main className={styles.workspace} aria-label="Chi tiết phiếu phân ca">
      <div className={styles.viewBar}>
        <nav className={styles.tabs} aria-label="Nội dung phiếu">
          <a className={styles.tab} aria-current="page" href="#plan-overview">Chi tiết</a>
          {approval && <Link className={styles.tab} href={`/user/requests/detail?id=${approval.id}&tab=workflow`}>Quy trình duyệt</Link>}
        </nav>
        <div className={styles.actions} role="group" aria-label="Thao tác phiếu phân ca">
          {canWithdraw && <ShiftPlanWithdraw id={plan.id} title={plan.title} updatedAt={plan.updatedAt} />}
          {canDeleteShiftPlan(plan) && <ShiftPlanDelete id={plan.id} title={plan.title} updatedAt={plan.updatedAt} redirectToList />}
          {canEditShiftPlan(plan) && <Link className={ui.action} href={`/user/attendance/shift-schedule/new?id=${plan.id}`}><PencilSimple size={15} />Sửa phiếu</Link>}
          <Link className={ui.action} href={`/user/attendance/shift-schedule/new?copy=${plan.id}`}><Copy size={15} />Nhân bản</Link>
          <Link className={ui.action} href={SHIFT_PLANS_PATH}><CaretLeft size={15} />Danh sách</Link>
        </div>
      </div>
      <div className={styles.detailLayout}>
        <div className={styles.detailStack}>
          <section className={styles.panel} aria-labelledby="plan-overview">
            <h2 className={styles.sectionHeading} id="plan-overview">Thông tin chung</h2>
            <div className={styles.detail}><dl>
              {details.map(([label, value]) => <div key={label}>
                <dt>{label}</dt>
                <dd>{label === "Trạng thái" ? <span className={styles.status} data-tone={status.tone}>{value}</span> : value}</dd>
              </div>)}
            </dl></div>
          </section>
          {config.conditions.length > 0 && <section className={styles.panel} aria-labelledby="plan-conditions">
            <h2 className={styles.sectionHeading} id="plan-conditions">Điều kiện áp dụng</h2>
            <div className={styles.detail}>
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
            </div>
          </section>}
          <section className={styles.panel} aria-labelledby="plan-assignments">
            <h2 className={styles.sectionHeading} id="plan-assignments">Chi tiết phân ca</h2>
            <div className={styles.sectionTable}>
              <div className={styles.tableWrap} tabIndex={0} aria-labelledby="plan-assignments">
                <table className={styles.table}>
                  <thead><tr>{config.kind === "groups" ? <th scope="col">Đối tượng</th> : <><th scope="col">Mã NV</th><th scope="col">Họ và tên</th></>}
                    {config.kind === "individual" && <><th scope="col">Vị trí</th><th scope="col">Phòng ban</th></>}
                    {config.kind === "mobile" && <><th scope="col">Vị trí hỗ trợ</th><th scope="col">Phòng ban hỗ trợ</th><th scope="col">Chấm công tự động</th></>}
                    {config.mode === "fixed" && <th scope="col">Ngày</th>}
                    {columns.map(({ key, label }) => <th scope="col" key={key}>{label}</th>)}
                  </tr></thead>
                  <tbody>{config.rows.map((row, index) => <tr key={row.id ?? index}>
                    {config.kind === "groups"
                      ? <th scope="row">{config.conditions.length ? "Nhân sự thỏa điều kiện" : "Nhân sự trong phạm vi"}</th>
                      : <><td>{row.employeeIds.map((id) => people.get(id)?.code ?? "—").join(", ")}</td>
                        <th scope="row">{row.employeeIds.map((id) => people.get(id)?.fullName ?? "Nhân sự không còn khả dụng").join(", ")}</th></>}
                    {config.kind === "individual" && <>
                      <td>{[...new Set(row.employeeIds.map((id) => people.get(id)?.position?.name).filter(Boolean))].join(", ") || "—"}</td>
                      <td>{[...new Set(row.employeeIds.map((id) => people.get(id)?.department.name).filter(Boolean))].join(", ") || "—"}</td>
                    </>}
                    {config.kind === "mobile" && <><td>{positionNames.get(row.positionId ?? "") ?? "—"}</td><td>{departmentNames.get(row.departmentId ?? "") ?? "—"}</td><td>{row.autoAttendance ? "Có" : "Không"}</td></>}
                    {config.mode === "fixed" && <td>{formatDate(row.date)}</td>}
                    {columns.map(({ key }) => <td key={key}>{row.slots[key]?.map((shiftId) => shiftNames.get(shiftId) ?? "Ca không còn khả dụng").join(" + ") || "—"}</td>)}
                  </tr>)}</tbody>
                </table>
              </div>
            </div>
          </section>
          <section className={styles.panel} aria-labelledby="plan-files">
            <h2 className={styles.sectionHeading} id="plan-files">Đính kèm</h2>
            <div className={styles.detail}>
              {plan.files.length ? <ul>{plan.files.map((file) => <li key={file.id}><a href={`/api/files/${encodeURIComponent(file.id)}?download=1`}>{file.fileName}</a></li>)}</ul>
                : <p className={styles.muted}>Chưa có tệp đính kèm.</p>}
            </div>
          </section>
        </div>
        <aside className={styles.panel} aria-labelledby="plan-history">
          <h2 className={styles.sectionHeading} id="plan-history">Lịch sử hoạt động</h2>
          <div className={styles.detail}>
            {result.history.length ? <ol className={styles.history}>{result.history.map((entry) => <li key={entry.id}>
              <strong>{historyLabels[entry.action] ?? entry.action}</strong>
              <time dateTime={entry.createdAt}>{formatDateTime(entry.createdAt)}{entry.actor ? ` · ${entry.actor}` : ""}</time>
              {entry.reason && <p>{entry.reason}</p>}
            </li>)}</ol> : <p className={styles.muted}>Chưa có lịch sử phân ca.</p>}
          </div>
        </aside>
      </div>
    </main>
  </UserFrame>;
}
