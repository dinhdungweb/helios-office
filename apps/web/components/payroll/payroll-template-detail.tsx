"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRef, useState } from "react";
import { ResponsiveTable } from "@/components/ui/primitives";
import { ArrowSquareOut, CaretDown, CaretLeft, Clock, Copy, FileImport, PencilSimple, Plus, Trash, X } from "@/lib/icons";
import { payrollTemplatePath, type PayrollDataset, type PayrollTemplateDetail as Template } from "@/lib/payroll-template";
import { PayrollCycleCreate } from "./payroll-cycle-create";
import { PayrollFormulaColumns } from "./payroll-formula-columns";
import { PayrollActivity, PayrollActivityDialog } from "./payroll-activity";
import { PayrollActiveStatus } from "./payroll-cells";
import { payrollRecordUrl, type PayrollListUrl } from "./payroll-list-controls";
import { PayrollStatusMenu, usePayrollRecords } from "./payroll-records";
import styles from "./payroll-detail.module.css";

const timestamp = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" });

export function PayrollTemplateDetail({ template, currentYear, datasets = [], keyword, listUrl, mode }: {
  template: Template; currentYear: number; datasets?: PayrollDataset[]; keyword?: string;
  listUrl: PayrollListUrl; mode: "full" | "slide" | "split";
}) {
  const records = usePayrollRecords();
  const history = useRef<HTMLDialogElement>(null);
  const more = useRef<HTMLDetailsElement>(null);
  const dataset = datasets.find((row) => row.keyword === keyword);
  const [creating, setCreating] = useState(false);
  const { snapshot, versions } = template;
  const canEdit = !template.archivedAt && snapshot.number === template.currentVersion;
  const recordUrl = `${payrollTemplatePath}?id=${template.id}` as const;
  const url = payrollRecordUrl(listUrl, template.id);
  const activity = { entries: template.activity ?? [], currentVersion: snapshot.number,
    versionHref: (version: number) => `${url}&version=${version}` as Route };
  const createdAt = versions.at(-1)?.createdAt;

  const Root = mode === "full" ? "main" : "section";

  return (
    <Root aria-label="Chi tiết loại bảng lương" className={mode === "full" ? undefined : `${styles.cycleDetail}${mode === "slide" ? ` ${styles.overlay}` : ""}`}>
      <div className={styles.detailBar}>
        {mode === "full" && <Link className={styles.iconAction} href={listUrl} aria-label="Danh sách loại bảng lương"><CaretLeft size={16} /></Link>}
        <Link className={dataset ? undefined : styles.currentTab} href={`${url}&version=${snapshot.number}` as Route} scroll={false} aria-current={dataset ? undefined : "page"}>Chi tiết</Link>
        {datasets.map((row) => <Link key={row.id} className={row === dataset ? styles.currentTab : undefined} title={row.name}
          href={`${url}&data=${row.keyword}` as Route} scroll={false} aria-current={row === dataset ? "page" : undefined}>{row.keyword}</Link>)}
        <div className={styles.detailActions}>
          {canEdit && <>
            <button type="button" onClick={() => setCreating(true)}><Plus size={16} /> Bảng lương</button>
            <details className={styles.cycleActions}>
              <summary><FileImport size={16} aria-hidden="true" /> Import</summary>
              <div className={styles.actionMenu}><div className={styles.actionGroup}>
                <Link href={`${recordUrl}&mode=import`}>Import dữ liệu tính toán lương</Link>
              </div></div>
            </details>
          </>}
          {!template.deletedAt && <>
            <PayrollStatusMenu className={styles.cycleActions} panelClassName={`${styles.actionMenu} ${styles.actionGroup}`} current={!template.archivedAt}
              disabled={records.pending} onSelect={(active) => records.setStatus([template.id], active)} />
            {canEdit && <Link href={`${recordUrl}&mode=edit`}><PencilSimple size={16} /> Sửa</Link>}
            <button type="button" onClick={() => records.askDelete([template.id], undefined, listUrl)}><Trash size={16} aria-hidden="true" /> Xóa</button>
          </>}
          {mode !== "full" && <Link href={recordUrl} title="Mở chi tiết toàn trang"><ArrowSquareOut size={16} aria-hidden="true" /> Chi tiết</Link>}
          <details className={styles.cycleActions} ref={more}>
            <summary aria-label="Thao tác khác"><CaretDown size={16} aria-hidden="true" /></summary>
            <div className={`${styles.actionMenu} ${styles.actionGroup}`}>
              <Link href={`${recordUrl}&mode=copy`}><Copy size={16} aria-hidden="true" /> Nhân bản</Link>
              <button type="button" onClick={() => { if (more.current) more.current.open = false; history.current?.showModal(); }}><Clock size={16} aria-hidden="true" /> Lịch sử hoạt động</button>
            </div>
          </details>
          {mode !== "full" && <Link className={styles.iconAction} href={listUrl} scroll={false} aria-label="Đóng chi tiết"><X size={19} /></Link>}
        </div>
      </div>
      <div className={styles.recordBody}>
      {dataset ? <ResponsiveTable label={dataset.name}>
        <table className={styles.grid}>
          <thead><tr><th>STT</th>{dataset.columns.map((column) => <th key={column}>{column}</th>)}</tr></thead>
          <tbody>{dataset.rows.map((row, index) => <tr key={index}><td>{index + 1}</td>{row.map((cell, column) => <td key={column}>{cell}</td>)}</tr>)}</tbody>
        </table>
      </ResponsiveTable> : <div className={styles.templateLayout}>
        <div className={styles.stack}>
          <details open className={styles.panel} aria-labelledby="payroll-template-summary">
            <summary><h2 id="payroll-template-summary">Thông tin chung</h2></summary>
            <dl className={styles.definition}>
              <div><dt>Mã loại bảng lương</dt><dd>{template.code}</dd></div>
              <div><dt>Tên bảng lương</dt><dd>{snapshot.name}</dd></div>
              <div><dt>Từ khoá đại diện</dt><dd>{snapshot.configuration?.keyword || "—"}</dd></div>
              <div><dt>Trạng thái</dt><dd><PayrollActiveStatus active={!template.archivedAt} /></dd></div>
              <div><dt>Người theo dõi</dt><dd>{template.people?.filter(row => snapshot.configuration?.followerIds.includes(row.id)).map(row => row.fullName).join(", ") || "—"}</dd></div>
              <div><dt>Người quản lý</dt><dd>{template.people?.filter(row => snapshot.configuration?.managerIds.includes(row.id)).map(row => row.fullName).join(", ") || "—"}</dd></div>
              <div><dt>Quyền xem loại bảng lương</dt><dd>{snapshot.configuration?.viewerRules?.length ? snapshot.configuration.viewerRules.map((rule, index) => (
                <div key={index}>{rule.subjects.map(subject => {
                  const entries = subject.type === "employee" ? template.people?.map(row => ({ id: row.id, name: row.fullName }))
                    : subject.type === "department" ? template.departments : subject.type === "position" ? template.positions
                      : subject.type === "jobTitle" ? template.jobTitles : template.permissionGroups;
                  return entries?.find(row => row.id === subject.id)?.name ?? subject.id;
                }).join(", ")} — {({ all: "Xem tất cả", company: "Xem theo công ty", branch: "Xem theo chi nhánh", department: "Xem theo phòng ban" })[rule.scope]}</div>
              )) : "—"}</dd></div>
              <div><dt>Danh sách nhân sự lấy từ</dt><dd>{snapshot.configuration?.source === "attendance" ? "Lấy từ bảng chấm công" : "Cập nhật thủ công"}</dd></div>
              <div><dt>Theo bảng chấm công</dt><dd>{snapshot.configuration?.source === "attendance" ? snapshot.configuration.attendanceTemplateId?template.attendanceTemplates?.find(row=>row.id===snapshot.configuration!.attendanceTemplateId)?.name??"Mẫu bảng công đã ngừng sử dụng":"Bảng công toàn bộ công ty" : "—"}</dd></div>
              <div><dt>Phòng ban áp dụng</dt><dd>{snapshot.configuration?.source === "attendance" ? template.departments?.filter(row => snapshot.configuration!.departmentIds.includes(row.id)).map(row => row.name).join(", ") || "Tất cả" : "—"}</dd></div>
              <div><dt>Vị trí áp dụng</dt><dd>{snapshot.configuration?.source === "attendance" ? template.positions?.filter(row => snapshot.configuration!.positionIds.includes(row.id)).map(row => row.name).join(", ") || "Tất cả" : "—"}</dd></div>
              <div><dt>Hình thức lương</dt><dd>{snapshot.configuration?.payrollMethod === "piecework" ? "Lương khoán" : "Lương ngày công"}</dd></div>
              <div><dt>Hiển thị phiếu lương</dt><dd>{snapshot.configuration?.showPayslip === false ? "Không" : "Có"}</dd></div>
              <div><dt>Liên kết bảng tổng hợp</dt><dd>{snapshot.configuration?.linkSummary === false ? "Không" : "Có"}</dd></div>
              <div><dt>Ngày tạo</dt><dd>{createdAt ? timestamp.format(new Date(createdAt)) : "—"}</dd></div>
              <div><dt>Tự động tạo vào ngày</dt><dd>{!snapshot.configuration?.autoCreate || snapshot.configuration.autoCreate.mode === "none" ? "—"
                : snapshot.configuration.autoCreate.mode === "last_day" ? "Ngày cuối cùng của tháng"
                  : `Ngày ${snapshot.configuration.autoCreate.day} — Bảng lương của tháng ${snapshot.configuration.autoCreate.month === "previous" ? "trước" : "hiện tại"}`}</dd></div>
              <div className={styles.description}><dt>Mô tả</dt><dd>{snapshot.configuration?.description || "—"}</dd></div>
            </dl>
          </details>
          <PayrollFormulaColumns columns={snapshot.columns} />
        </div>
        <details open className={styles.panel} aria-labelledby="payroll-template-history">
          <summary><h2 id="payroll-template-history">Lịch sử hoạt động</h2></summary>
          <PayrollActivity {...activity} />
        </details>
      </div>}
      </div>
      <PayrollActivityDialog ref={history} title={template.name} {...activity} />
      {creating && <PayrollCycleCreate template={template} currentYear={currentYear} onClose={() => setCreating(false)} />}
    </Root>
  );
}
