"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { TemplateActionSubmenu } from "@/components/attendance/template-action-submenu";
import { PayrollRowMenu, usePayrollRowMenu } from "@/components/payroll/payroll-row-menu";
import { FormCheckbox } from "@/components/ui/form-controls";
import { Button, IconButton, ModalDialog, StateBlock } from "@/components/ui/primitives";
import { Check, Copy, DotsThree, PencilSimple, Trash, X } from "@/lib/icons";
import { GradeToolbar } from "./salary-grade-toolbar";
import { deleteSalaryGrade, deleteSalaryGrades, updateSalaryGradeStatus } from "@/lib/personnel-grade-actions";
import type { SalaryGrade } from "@/lib/personnel-grades";
import { gradeMoney } from "@/lib/salary-grade-generator";
import { SalaryGradeSettingsDialog, type GradeEditor, type GradePosition } from "./salary-grade-settings-dialog";
import catalog from "./minimum-wage-regions.module.css";
import css from "./salary-grade-settings-board.module.css";

type Props = { items: SalaryGrade[]; positions: GradePosition[]; error?: string; query: string };
const statuses = { active: "Hoạt động", archived: "Không hoạt động" };
const normalize = (value: string) => value.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d");

function salaryRange(grade: SalaryGrade) {
  const amounts = grade.levels.map(level => level.amount ?? level.min!);
  if (!amounts.length) return "—";
  const low = Math.min(...amounts);
  const high = Math.max(...amounts);
  return low === high ? gradeMoney(low) : gradeMoney(low) + " – " + gradeMoney(high);
}

export function SalaryGradeSettingsBoard({ items, positions, error, query }: Props) {
  const router = useRouter();
  const menu = usePayrollRowMenu<SalaryGrade>();
  const row = menu.menu?.row;
  const [editor, setEditor] = useState<GradeEditor>();
  const confirmation = useRef<HTMLDialogElement>(null);
  const [requested, setRequested] = useState<{ targets: SalaryGrade[]; status: SalaryGrade["status"] | "delete" }>();
  const [checked, setChecked] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  const [pending, start] = useTransition();
  const byId = new Map(positions.map(position => [position.id, position]));
  const needle = normalize(query);
  const visible = items.filter(item => !needle || [item.name, item.code, item.description ?? "",
    ...item.positionIds.map(id => [byId.get(id)?.name, byId.get(id)?.code].join(" "))]
    .some(value => normalize(value).includes(needle)));
  const selected = visible.filter(item => checked.includes(item.id));
  const all = visible.length > 0 && selected.length === visible.length;

  function edit(draft: GradeEditor) {
    menu.close();
    setMessage("");
    setFailure("");
    setEditor(draft);
  }

  function changeStatus(targets: SalaryGrade[], status: SalaryGrade["status"] | "delete") {
    menu.close();
    setRequested({ targets, status });
    confirmation.current?.showModal();
  }

  function confirmStatus() {
    if (!requested || pending) return;
    const { targets, status } = requested;
    confirmation.current?.close();
    setFailure("");
    setMessage("");
    start(async () => {
      const failures: string[] = [];
      if (status === "delete" && targets.length > 1) {
        try {
          const result = await deleteSalaryGrades(targets.map(({id, updatedAt}) => ({id, updatedAt})));
          if (!result.ok) failures.push(result.error);
        } catch {
          failures.push("Chưa xác nhận được kết quả xóa.");
        }
      } else for (const item of targets) {
        if (item.status === status) continue;
        try {
          const version = { id: item.id, updatedAt: item.updatedAt };
          const result = status === "delete" ? await deleteSalaryGrade(version) : await updateSalaryGradeStatus(version, status);
          if (!result.ok) failures.push(item.code + " – " + result.error);
        } catch {
          failures.push(item.code + " – Chưa xác nhận được kết quả cập nhật.");
        }
      }
      if (failures.length) setFailure(failures.join(" "));
      else setMessage(status === "delete" ? "Xóa thành công." : "Cập nhật thành công.");
      setChecked([]);
      router.refresh();
    });
  }

  return <section className={catalog.panel} aria-label="Ngạch bậc lương" aria-busy={pending}>
    <GradeToolbar selected={selected.map(item => item.id)} create={() => edit({})}
      remove={() => changeStatus(selected, "delete")} disabled={pending || !!error}/>
    {error ? <StateBlock tone="error" title="Chưa tải được danh mục ngạch bậc lương">{error}</StateBlock> : <>
      {failure && <p role="alert" className={catalog.error}>{failure}</p>}
      {message && <p role="status" className="export-status">{message}
        <IconButton label="Đóng thông báo" onClick={() => setMessage("")}><X size={14}/></IconButton></p>}
      <div className={catalog.tableWrap} tabIndex={0} aria-label="Danh sách ngạch bậc lương">
        <table className={css.table}>
          <thead><tr>
            <th><FormCheckbox label={<span className="sr-only">Chọn tất cả</span>} checked={all}
              disabled={pending || !visible.length} onChange={() => setChecked(all ? [] : visible.map(item => item.id))}/></th>
            <th>Mã ngạch</th><th>Tên ngạch</th><th>Áp dụng cho vị trí</th><th>Số bậc</th>
            <th>Dải lương (đ/tháng)</th><th>Trạng thái</th>
          </tr></thead>
          <tbody>
            {!visible.length && <tr><td className={css.empty} colSpan={7}><span className="table-empty">Không tìm thấy kết quả nào</span></td></tr>}
            {visible.map(item => {
              const applied = item.positionIds.map(id => byId.get(id)?.name || "Vị trí ngừng hoạt động").join(", ");
              return <tr key={item.id} aria-selected={checked.includes(item.id)}
                onContextMenu={event => { if (!pending) menu.open(event, item, true); }}
                onDoubleClick={event => {
                  if (!pending && !(event.target as HTMLElement).closest("button,input,label")) edit({ source: item });
                }}>
                <td><FormCheckbox label={<span className="sr-only">Chọn {item.name}</span>} checked={checked.includes(item.id)}
                  disabled={pending} onChange={() => setChecked(ids =>
                    ids.includes(item.id) ? ids.filter(id => id !== item.id) : [...ids, item.id])}/></td>
                <td title={item.code}>{item.code}</td>
                <td title={item.name}><button type="button" className={css.nameButton} onClick={() => edit({ source: item })}
                  disabled={pending}>{item.name}</button>
                  {item.description && <small className={css.description} title={item.description}>{item.description}</small>}</td>
                <td title={applied}>{applied}</td>
                <td>{item.levels.length}</td>
                <td title={salaryRange(item)}>{salaryRange(item)}</td>
                <td><span className={item.status === "active" ? catalog.active : catalog.inactive}>{statuses[item.status]}</span>
                  <IconButton className={css.more} label={"Thao tác " + item.name} disabled={pending}
                    onClick={event => menu.open(event, item, false)}><DotsThree size={18}/></IconButton></td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>
    </>}

    <PayrollRowMenu controller={menu} label="Thao tác ngạch lương">{row && <>
      <TemplateActionSubmenu label="Trạng thái" Icon={Check}>
        {(["active", "archived"] as const).map(status => <button key={status} type="button"
          disabled={pending || row.status === status} onClick={() => changeStatus([row], status)}>
          {statuses[status]}{row.status === status && <span><Check size={14}/></span>}
        </button>)}
      </TemplateActionSubmenu>
      <button type="button" onClick={() => edit({ source: row })}><PencilSimple size={16}/>Sửa</button>
      <button type="button" onClick={() => changeStatus([row], "delete")}><Trash size={16}/>Xóa</button>
      <button type="button" onClick={() => edit({ source: row, duplicate: true })}><Copy size={16}/>Nhân bản</button>
    </>}</PayrollRowMenu>
    <ModalDialog ref={confirmation} title="Xác nhận" className={css.confirm}
      onCloseRequest={() => confirmation.current?.close()} onClose={() => setRequested(undefined)}>
      <div className="department-bulk-confirm-form">
        {requested?.status === "delete" ? <p>Bạn có chắc muốn xóa bản ghi này</p> : requested && <p>Bạn chắc chắn muốn chuyển trạng thái sang <strong>{statuses[requested.status]}</strong> ?</p>}
        <footer className="account-dialog-actions">
          <Button variant="primary" disabled={pending} onClick={confirmStatus}>Đồng ý</Button>
          <Button variant="secondary" onClick={() => confirmation.current?.close()}>Hủy bỏ</Button>
        </footer>
      </div>
    </ModalDialog>
    {editor && <SalaryGradeSettingsDialog {...editor} positions={positions} close={() => setEditor(undefined)}
      saved={() => { setEditor(undefined); setChecked([]); setMessage("Cập nhật thành công."); router.refresh(); }}/>}
  </section>;
}
