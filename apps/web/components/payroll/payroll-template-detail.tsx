"use client";

import Link from "next/link";
import { useState } from "react";
import { ResponsiveTable } from "@/components/ui/primitives";
import { CaretLeft, Clock, FileImport, PencilSimple, Plus } from "@/lib/icons";
import { payrollTemplatePath, type PayrollDataset, type PayrollTemplateDetail as Template } from "@/lib/payroll-template";
import { PayrollCycleCreate } from "./payroll-cycle-create";
import { PayrollFormulaColumns } from "./payroll-formula-columns";
import { PayrollActiveStatus } from "./payroll-template-table";
import styles from "./payroll-detail.module.css";

const timestamp = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" });

const activityLabels: Record<string, string> = {
  create: "đã tạo mới", update: "đã cập nhật", "dataset.import": "đã import dữ liệu tính toán lương", archive: "đã cập nhật trạng thái"
};

export function PayrollTemplateDetail({ template, currentYear, datasets = [], keyword }: {
  template: Template; currentYear: number; datasets?: PayrollDataset[]; keyword?: string;
}) {
  const dataset = datasets.find((row) => row.keyword === keyword);
  const [creating, setCreating] = useState(false);
  const { snapshot, versions } = template;
  const canEdit = !template.archivedAt && snapshot.number === template.currentVersion;
  const url = `${payrollTemplatePath}?id=${template.id}` as const;
  const createdAt = versions.at(-1)?.createdAt;

  return (
    <main aria-label="Chi tiết loại bảng lương">
      <div className={styles.detailBar}>
        <Link className={styles.iconAction} href={payrollTemplatePath} aria-label="Danh sách loại bảng lương"><CaretLeft size={16} /></Link>
        <Link className={dataset ? undefined : styles.currentTab} href={`${url}&version=${snapshot.number}`} aria-current={dataset ? undefined : "page"}>Chi tiết</Link>
        {datasets.map((row) => <Link key={row.id} className={row === dataset ? styles.currentTab : undefined} title={row.name}
          href={`${url}&data=${row.keyword}`} aria-current={row === dataset ? "page" : undefined}>{row.keyword}</Link>)}
        <div className={styles.detailActions}>
          {canEdit && <>
            <button type="button" onClick={() => setCreating(true)}><Plus size={16} /> Bảng lương</button>
            <details className={styles.cycleActions}>
              <summary><FileImport size={16} aria-hidden="true" /> Import</summary>
              <div className={styles.actionMenu}><div className={styles.actionGroup}>
                <Link href={`${url}&mode=import`}>Import dữ liệu tính toán lương</Link>
              </div></div>
            </details>
            <Link href={`${url}&mode=edit`}><PencilSimple size={16} /> Sửa</Link>
          </>}
        </div>
      </div>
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
          <ol className={styles.history}>{(template.activity ?? []).map((entry) => {
            const version = entry.type === "create" || entry.type === "update" ? entry.version : null;
            const text = <>
              <Clock size={17} aria-hidden="true" />
              <span className={styles.activityEntry}>
                <span>{entry.actor && <strong>{entry.actor}</strong>} {activityLabels[entry.type] ?? entry.type}</span>
                <time dateTime={entry.createdAt}>{timestamp.format(new Date(entry.createdAt))}</time>
                <small>{version ? `Xem phiên bản ${version}` : entry.keyword ? `${entry.keyword} · ${entry.rows ?? 0} dòng` : "Trạng thái: Không hoạt động"}</small>
              </span>
            </>;
            return <li key={entry.id}>{version
              ? <Link href={`${url}&version=${version}`} aria-current={version === snapshot.number ? "page" : undefined}>{text}</Link>
              : <div className={styles.historyEntry}>{text}</div>}</li>;
          })}</ol>
        </details>
      </div>}
      {creating && <PayrollCycleCreate template={template} currentYear={currentYear} onClose={() => setCreating(false)} />}
    </main>
  );
}
