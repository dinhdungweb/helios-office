"use client";

import { useMemo, useState, useTransition, type ReactNode } from "react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { FormDatePicker, FormSelect, formatDateInputValue } from "@/components/ui/form-controls";
import type { ContractFormOptions } from "@/lib/contract-form-options";
import { createDecisionAction, type DecisionInput } from "@/lib/decision-actions";
import { DECISION_KIND_OPTIONS, DECISION_STATUS_LABEL, DECISION_STATUS_TONE, type DecisionDetail, type DecisionKind, type DecisionSummary } from "@/lib/decisions";
import { formatDay } from "@/lib/employee-records";
import { CaretDown, CheckCircle, FileText, Plus, X } from "@/lib/icons";
import { formatMoney } from "@/lib/salary-profiles";
import { SalaryGroupEditor, emptySalaryGroup, salaryGroupsPayload, type SalaryGroupDraft } from "./salary-group-editor";
import { useScrollToError } from "@/components/ui/use-scroll-to-error";

// HR-19 (Phase 4 task 7): the "Quyết định" module, like 1Office: list with Tất cả / Chờ duyệt /
// Đã duyệt / Không duyệt, a form with one row per employee (old terms → new terms, or new salary),
// and a detail page. Approval happens in the approvals inbox like any request.

const TABS = [
  { key: "all", label: "Tất cả" },
  { key: "pending", label: "Chờ duyệt" },
  { key: "approved", label: "Đã duyệt" },
  { key: "rejected", label: "Không duyệt" }
] as const;

function StatusBadge({ status }: { status: string }) {
  return <span className={`personnel-contract-status ${DECISION_STATUS_TONE[status] ?? ""}`}>{DECISION_STATUS_LABEL[status] ?? status}</span>;
}

export function DecisionListBoard({ decisions, error }: { decisions: DecisionSummary[]; error?: string }) {
  const router = useRouter();
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("all");
  const count = (key: string) => (key === "all" ? decisions.length : decisions.filter((item) => item.statusGroup === key).length);
  const rows = tab === "all" ? decisions : decisions.filter((item) => item.statusGroup === tab);
  return (
    <section className="personnel-catalog-panel decision-list-panel" aria-labelledby="decision-list-title">
      <h2 className="sr-only" id="decision-list-title">Danh sách quyết định</h2>
      <nav className="admin-group-list-strip personnel-contract-list-strip" aria-label="Trạng thái quyết định">
        {TABS.map((item) => (
          <button className={tab === item.key ? "is-active" : ""} key={item.key} type="button" onClick={() => setTab(item.key)}>
            {item.label} ({count(item.key)})
          </button>
        ))}
        <a className="decision-create-link" href="/apps/personnel-decision/add">
          <Plus size={15} weight="duotone" aria-hidden="true" />
          <span>Tạo quyết định</span>
        </a>
      </nav>
      {error ? (
        <p className="account-dialog-error contract-panel-message" role="alert">{error}</p>
      ) : rows.length === 0 ? (
        <div className="personnel-level-empty workplace-empty">
          <FileText size={32} weight="duotone" aria-hidden="true" />
          <span>Chưa có quyết định nào</span>
        </div>
      ) : (
        <div className="personnel-catalog-table-shell" tabIndex={0} aria-label="Bảng quyết định có thể cuộn ngang">
          <table className="personnel-catalog-table decision-table">
            <thead>
              <tr>
                <th scope="col">Số quyết định</th>
                <th scope="col">Ngày hiệu lực</th>
                <th scope="col">Ngày quyết định</th>
                <th scope="col">Loại quyết định</th>
                <th scope="col">Nhân viên</th>
                <th scope="col">Phòng ban</th>
                <th scope="col">Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="is-clickable" onClick={() => router.push(`/apps/personnel-decision/view?ID=${row.id}` as Route)}>
                  <td>
                    <a href={`/apps/personnel-decision/view?ID=${row.id}`} onClick={(event) => event.stopPropagation()}>
                      <strong>{row.number}</strong>
                    </a>
                  </td>
                  <td>{formatDay(row.effectiveDate)}</td>
                  <td>{formatDay(row.decidedDate)}</td>
                  <td>{row.kindLabel}</td>
                  <td>{row.employees.map((employee) => `${employee.code} - ${employee.fullName}`).join(", ")}</td>
                  <td>{[...new Set(row.employees.map((employee) => employee.departmentName).filter(Boolean))].join(", ") || "--"}</td>
                  <td>
                    <StatusBadge status={row.status} />
                    {row.status === "approved" && !row.applied ? <small className="decision-pending-apply">Chờ tới ngày hiệu lực</small> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// --- create ---------------------------------------------------------------------------------------

type Row = { key: number; employeeId: string; departmentId: string; positionId: string; jobTitleId: string; managerId: string; salary: SalaryGroupDraft[] };

const emptyRow = (key: number): Row => ({ key, employeeId: "", departmentId: "", positionId: "", jobTitleId: "", managerId: "", salary: [emptySalaryGroup(key * 100, key * 100 + 1)] });

function Field({ label, required, children, className }: { label: string; required?: boolean; children: ReactNode; className?: string }) {
  return (
    <label className={["personnel-create-field", className].filter(Boolean).join(" ")}>
      <span>
        {label}
        {required ? " *" : ""}
      </span>
      {children}
    </label>
  );
}

export function DecisionCreateBoard({ options, presetEmployeeId, canSetSalary = false }: { options: ContractFormOptions; presetEmployeeId?: string; canSetSalary?: boolean }) {
  // Salary adjustments only for those who may set salaries (the API checks the scope too).
  const kindOptions = canSetSalary ? DECISION_KIND_OPTIONS : DECISION_KIND_OPTIONS.filter((option) => option.value !== "salary_adjustment");
  const router = useRouter();
  const today = formatDateInputValue(new Date());
  const [kind, setKind] = useState<DecisionKind>("transfer");
  const [head, setHead] = useState({ number: "", decidedDate: today, effectiveDate: today, issuer: "", reason: "", note: "" });
  const [rows, setRows] = useState<Row[]>(() => [{ ...emptyRow(1), employeeId: presetEmployeeId ?? "" }]);
  const [nextKey, setNextKey] = useState(2);
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();
  const errorRef = useScrollToError(error);
  const opts = (items: { id: string; name: string }[], current?: string | null) => items.filter((item) => item.id !== current).map((item) => ({ value: item.id, label: item.name }));
  const employeeOptions = useMemo(() => options.employees.map((item) => ({ value: item.id, label: `${item.code} - ${item.fullName}` })), [options.employees]);
  const nameIn = (items: { id: string; name: string }[], id: string | null | undefined) => items.find((item) => item.id === id)?.name ?? "--";
  const isSalary = kind === "salary_adjustment";
  const updateRow = (key: number, change: Partial<Row>) => setRows((current) => current.map((row) => (row.key === key ? { ...row, ...change } : row)));

  const submit = () => {
    setError(null);
    const filled = rows.filter((row) => row.employeeId);
    if (!filled.length) return setError("Chọn ít nhất một nhân viên.");
    if (!head.decidedDate || !head.effectiveDate) return setError("Chọn ngày quyết định và ngày hiệu lực.");
    const items: DecisionInput["items"] = [];
    for (const row of filled) {
      if (isSalary) {
        const payload = salaryGroupsPayload(row.salary.map((group) => ({ ...group, effectiveFrom: head.effectiveDate })));
        if (!payload.ok) return setError(payload.error);
        const group = payload.groups[0];
        if (!group) return setError("Nhập mức lương mới cho từng nhân viên.");
        items.push({ employeeId: row.employeeId, salary: { lines: group.lines, insuranceSalary: group.insuranceSalary } });
      } else {
        if (!row.departmentId && !row.positionId && !row.jobTitleId && !row.managerId) return setError("Chọn phòng ban, vị trí, chức vụ hoặc quản lý mới cho từng nhân viên.");
        items.push({ employeeId: row.employeeId, departmentId: row.departmentId, positionId: row.positionId, jobTitleId: row.jobTitleId, managerId: row.managerId });
      }
    }
    start(async () => {
      const result = await createDecisionAction({ kind, ...head, items });
      if (!result.ok) return setError(result.error);
      router.push(`/apps/personnel-decision/view?ID=${result.id}` as Route);
    });
  };

  return (
    <main className="personnel-profile-create-page decision-create-page" aria-label="Tạo mới quyết định">
      <form
        className="personnel-create-form"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <section className="personnel-create-section">
          <h2>
            <span className="personnel-create-section-toggle">
              <CaretDown size={16} weight="duotone" aria-hidden="true" />
              <span>Thông tin chung</span>
            </span>
          </h2>
          <div className="personnel-create-section-body">
            <div className="personnel-create-grid personnel-create-grid--labor-contract">
              <Field className="is-wide" label="Loại quyết định" required>
                <FormSelect ariaLabel="Chọn loại quyết định" defaultValue={kind} menuLabel="Loại quyết định" options={kindOptions} placeholder="Chọn loại quyết định" onValueChange={(value) => setKind(value as DecisionKind)} />
              </Field>
              <Field label="Số quyết định">
                <input value={head.number} placeholder="Tự sinh khi để trống" onChange={(event) => setHead({ ...head, number: event.target.value })} />
              </Field>
              <Field className="personnel-create-field--date" label="Ngày quyết định" required>
                <FormDatePicker defaultValue={head.decidedDate} placeholder="dd/mm/yyyy" onValueChange={(value) => setHead((current) => ({ ...current, decidedDate: value }))} />
              </Field>
              <Field className="personnel-create-field--date" label="Ngày hiệu lực" required>
                <FormDatePicker defaultValue={head.effectiveDate} placeholder="dd/mm/yyyy" onValueChange={(value) => setHead((current) => ({ ...current, effectiveDate: value }))} />
              </Field>
              <Field className="is-span-2" label="Cấp ra quyết định">
                <input value={head.issuer} placeholder="VD: Giám đốc" onChange={(event) => setHead({ ...head, issuer: event.target.value })} />
              </Field>
              <Field className="is-wide" label="Lý do">
                <input value={head.reason} maxLength={1000} placeholder="Nhập lý do" onChange={(event) => setHead({ ...head, reason: event.target.value })} />
              </Field>
            </div>
          </div>
        </section>

        <section className="personnel-create-section">
          <h2>
            <span className="personnel-create-section-toggle">
              <CaretDown size={16} weight="duotone" aria-hidden="true" />
              <span>{isSalary ? "Nhân viên điều chỉnh lương" : "Nhân viên trong quyết định"}</span>
            </span>
          </h2>
          <div className="personnel-create-section-body decision-rows">
            {rows.map((row, index) => {
              const employee = options.employees.find((item) => item.id === row.employeeId);
              return (
                <div className={index > 0 ? "decision-row is-repeat" : "decision-row"} key={row.key} role="group" aria-label={`Nhân viên ${index + 1}`}>
                  <div className="personnel-create-wide-row decision-row-terms">
                    <Field label="Nhân viên" required>
                      <FormSelect ariaLabel="Chọn nhân viên" defaultValue={row.employeeId || undefined} menuLabel="Nhân viên" options={employeeOptions} placeholder="Nhân viên" onValueChange={(value) => updateRow(row.key, { employeeId: value, departmentId: "", positionId: "", jobTitleId: "", managerId: "" })} />
                    </Field>
                    {isSalary ? null : (
                      <>
                        <Field label="Phòng ban cũ">
                          <input value={employee ? nameIn(options.departments, employee.departmentId) : ""} readOnly placeholder="Phòng ban cũ" />
                        </Field>
                        <Field label="Vị trí cũ">
                          <input value={employee ? nameIn(options.positions, employee.positionId) : ""} readOnly placeholder="Vị trí cũ" />
                        </Field>
                        <Field label="Chức vụ cũ">
                          <input value={employee ? nameIn(options.jobTitles, employee.jobTitleId) : ""} readOnly placeholder="Chức vụ cũ" />
                        </Field>
                        <Field label="Phòng ban mới">
                          <FormSelect ariaLabel="Chọn phòng ban mới" menuLabel="Phòng ban mới" key={`d-${row.employeeId}`} options={opts(options.departments, employee?.departmentId)} placeholder="Không đổi" onValueChange={(value) => updateRow(row.key, { departmentId: value })} />
                        </Field>
                        <Field label="Vị trí mới">
                          <FormSelect ariaLabel="Chọn vị trí mới" menuLabel="Vị trí mới" key={`p-${row.employeeId}`} options={opts(options.positions, employee?.positionId)} placeholder="Không đổi" onValueChange={(value) => updateRow(row.key, { positionId: value })} />
                        </Field>
                        <Field label="Chức vụ mới">
                          <FormSelect ariaLabel="Chọn chức vụ mới" menuLabel="Chức vụ mới" key={`t-${row.employeeId}`} options={opts(options.jobTitles, employee?.jobTitleId)} placeholder="Không đổi" onValueChange={(value) => updateRow(row.key, { jobTitleId: value })} />
                        </Field>
                        <Field label="Quản lý mới">
                          <FormSelect ariaLabel="Chọn quản lý mới" menuLabel="Quản lý mới" key={`m-${row.employeeId}`} options={employeeOptions.filter((option) => option.value !== row.employeeId)} placeholder="Không đổi" onValueChange={(value) => updateRow(row.key, { managerId: value })} />
                        </Field>
                      </>
                    )}
                    <button className="personnel-create-row-remove" type="button" aria-label={`Xóa nhân viên ${index + 1}`} onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))}>
                      <X size={18} weight="duotone" aria-hidden="true" />
                    </button>
                  </div>
                  {isSalary ? <SalaryGroupEditor allowMultiple={false} hideDate components={options.salaryComponents} groups={row.salary} onChange={(salary) => updateRow(row.key, { salary })} /> : null}
                </div>
              );
            })}
            <button
              className="personnel-create-add-row"
              type="button"
              aria-label="Thêm nhân viên"
              title="Thêm nhân viên"
              onClick={() => {
                setRows((current) => [...current, emptyRow(nextKey)]);
                setNextKey((value) => value + 1);
              }}
            >
              <Plus size={17} weight="duotone" aria-hidden="true" />
            </button>
          </div>
        </section>

        <Field className="personnel-create-note" label="Mô tả">
          <textarea value={head.note} maxLength={5000} placeholder="Nhập mô tả" onChange={(event) => setHead({ ...head, note: event.target.value })} />
        </Field>
        <p className="contract-form-hint">Quyết định được gửi duyệt ngay. Khi được duyệt, thay đổi áp vào hồ sơ (và hồ sơ lương) từ ngày hiệu lực, và ghi vào quá trình công tác.</p>
        {error ? <p className="employee-create-error personnel-create-message" ref={errorRef} role="alert">{error}</p> : null}
        <footer className="personnel-create-actionbar">
          <button className="primary-button" disabled={saving} type="submit">
            <CheckCircle size={16} weight="duotone" aria-hidden="true" />
            {saving ? "ĐANG GỬI" : "CẬP NHẬT"}
          </button>
          <a className="secondary-button" href="/apps/personnel-decision">HỦY BỎ</a>
        </footer>
      </form>
    </main>
  );
}

// --- detail ---------------------------------------------------------------------------------------

const refName = (ref: { name: string } | null) => ref?.name ?? "--";

export function DecisionDetailBoard({ decision }: { decision: DecisionDetail }) {
  const fields: [string, ReactNode][] = [
    ["Số quyết định", decision.number],
    ["Loại quyết định", decision.kindLabel],
    ["Ngày quyết định", formatDay(decision.decidedDate)],
    ["Ngày hiệu lực", formatDay(decision.effectiveDate)],
    ["Cấp ra quyết định", decision.issuer ?? "--"],
    ["Lý do", decision.reason ?? "--"],
    ["Người lập", decision.requester.fullName],
    ["Trạng thái", <StatusBadge key="status" status={decision.status} />],
    ["Áp dụng", decision.appliedAt ? `Đã áp vào hồ sơ ${formatDay(decision.appliedAt.slice(0, 10))}` : decision.status === "approved" ? "Chờ tới ngày hiệu lực" : "Chưa"],
    ["Mô tả", decision.note ?? "--"]
  ];
  return (
    <main className="admin-group-detail-page personnel-contract-detail-page" aria-label={`Quyết định ${decision.number}`}>
      <section className="admin-group-detail-tabbar personnel-contract-detail-tabbar" aria-label="Điều hướng quyết định">
        <nav className="admin-group-detail-tabs" aria-label="Tab quyết định">
          <a className="is-active" href={`/apps/personnel-decision/view?ID=${decision.id}`}>Chi tiết</a>
          <a href={`/user/requests/detail?id=${decision.id}`}>Quy trình duyệt</a>
        </nav>
      </section>
      <div className="admin-group-detail-layout personnel-contract-detail-layout">
        <div className="admin-group-detail-main personnel-contract-detail-main">
          <section className="admin-account-detail-panel personnel-contract-detail-panel" aria-labelledby="decision-general">
            <header className="admin-account-detail-panel-header">
              <h2 id="decision-general">Thông tin chung</h2>
            </header>
            <dl className="admin-account-field-grid personnel-contract-detail-field-grid">
              {fields.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="admin-account-detail-panel personnel-contract-detail-panel" aria-labelledby="decision-items">
            <header className="admin-account-detail-panel-header">
              <h2 id="decision-items">Thông tin chi tiết</h2>
            </header>
            <div className="personnel-contract-detail-table-shell" tabIndex={0} aria-label="Bảng nhân viên trong quyết định có thể cuộn ngang">
              <table className="personnel-contract-detail-table">
                <thead>
                  {decision.kind === "salary_adjustment" ? (
                    <tr>
                      <th scope="col">Họ và tên</th>
                      <th scope="col">Phòng ban</th>
                      <th scope="col">Lương mới</th>
                      <th scope="col">Lương đóng BHXH</th>
                    </tr>
                  ) : (
                  <tr>
                    <th scope="col">Họ và tên</th>
                    <th scope="col">Phòng ban cũ</th>
                    <th scope="col">Vị trí cũ</th>
                    <th scope="col">Chức vụ cũ</th>
                    <th scope="col">Phòng ban mới</th>
                    <th scope="col">Vị trí mới</th>
                    <th scope="col">Chức vụ mới</th>
                    <th scope="col">Quản lý mới</th>
                  </tr>
                  )}
                </thead>
                <tbody>
                  {decision.kind === "salary_adjustment" ? decision.items.map((item) => (
                    <tr key={item.employeeId}>
                      <td>
                        <a href={`/user?customMenu=employee-profile&employeeId=${item.employeeId}&tab=work`}>{item.employeeName}</a>
                      </td>
                      <td>{refName(item.before.department)}</td>
                      <td>{item.salary ? (item.salary.hidden ? `Có điều chỉnh (${item.salary.lines.map((line) => line.name).join(", ")})` : item.salary.lines.map((line) => `${line.name}: ${formatMoney(line.amount)}`).join(" · ")) : "--"}</td>
                      <td>{item.salary && !item.salary.hidden ? formatMoney(item.salary.insuranceSalary) : "--"}</td>
                    </tr>
                  )) : decision.items.map((item) => (
                    <tr key={item.employeeId}>
                      <td>
                        <a href={`/user?customMenu=employee-profile&employeeId=${item.employeeId}&tab=work`}>{item.employeeName}</a>
                      </td>
                      <td>{refName(item.before.department)}</td>
                      <td>{refName(item.before.position)}</td>
                      <td>{refName(item.before.jobTitle)}</td>
                      <td>{refName(item.after.department)}</td>
                      <td>{refName(item.after.position)}</td>
                      <td>{refName(item.after.jobTitle)}</td>
                      <td>{item.after.manager?.id !== item.before.manager?.id ? refName(item.after.manager) : "--"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
        <aside className="admin-group-detail-side personnel-contract-detail-side" aria-label="Quy trình duyệt">
          <section className="admin-account-detail-panel personnel-contract-detail-panel" aria-labelledby="decision-steps">
            <header className="admin-account-detail-panel-header">
              <h2 id="decision-steps">Bước duyệt</h2>
              <a className="contract-upload-button" href={`/user/requests/detail?id=${decision.id}`}>Mở trong Đơn từ</a>
            </header>
            {decision.steps.length ? (
              <ul className="contract-file-list">
                {decision.steps.map((step) => (
                  <li key={step.id}>
                    <span>{step.name}</span>
                    <small>
                      {step.assignees.map((assignee) => assignee.fullName).join(", ") || "Chưa có người duyệt"} · {DECISION_STATUS_LABEL[step.status] ?? step.status}
                    </small>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="personnel-contract-detail-empty">Chưa gửi duyệt.</div>
            )}
          </section>
        </aside>
      </div>
    </main>
  );
}
