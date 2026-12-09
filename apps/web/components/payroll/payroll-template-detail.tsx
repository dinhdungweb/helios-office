"use client";

import Link from "next/link";
import { useState } from "react";
import { CaretLeft, Clock, PencilSimple, Plus } from "@/lib/icons";
import { payrollTemplatePath, type PayrollTemplateDetail as Template } from "@/lib/payroll-template";
import { PayrollCycleCreate } from "./payroll-cycle-create";
import { PayrollFormulaColumns } from "./payroll-formula-columns";
import styles from "./payroll-detail.module.css";

const timestamp = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" });

export function PayrollTemplateDetail({ template, currentYear }: { template: Template; currentYear: number }) {
  const [creating, setCreating] = useState(false);
  const { snapshot, versions } = template;
  const canEdit = !template.archivedAt && snapshot.number === template.currentVersion;
  const url = `${payrollTemplatePath}?id=${template.id}` as const;
  const createdAt = versions.at(-1)?.createdAt;

  return (
    <main aria-label="Chi tiết loại bảng lương">
      <div className={styles.detailBar}>
        <Link className={styles.iconAction} href={payrollTemplatePath} aria-label="Danh sách loại bảng lương"><CaretLeft size={16} /></Link>
        <Link className={styles.currentTab} href={`${url}&version=${snapshot.number}`} aria-current="page">Chi tiết</Link>
        <div className={styles.detailActions}>
          {canEdit && <>
            <button type="button" onClick={() => setCreating(true)}><Plus size={16} /> Bảng lương</button>
            <Link href={`${url}&mode=edit`}><PencilSimple size={16} /> Sửa</Link>
          </>}
        </div>
      </div>
      <div className={styles.templateLayout}>
        <div className={styles.stack}>
          <section className={styles.panel} aria-labelledby="payroll-template-summary">
            <h2 id="payroll-template-summary">Thông tin chung</h2>
            <dl className={styles.definition}>
              <div><dt>Mã loại bảng lương</dt><dd>{template.code}</dd></div>
              <div><dt>Tên bảng lương</dt><dd>{snapshot.name}</dd></div>
              {snapshot.configuration && <>
                <div><dt>Từ khóa đại diện</dt><dd>{snapshot.configuration.keyword}</dd></div>
                <div><dt>Danh sách nhân sự lấy từ</dt><dd>{snapshot.configuration.source === "attendance" ? "Bảng chấm công đã chốt" : "Cập nhật thủ công"}</dd></div>
                {snapshot.configuration.source === "attendance" && <>
                  <div><dt>Phòng ban áp dụng</dt><dd>{template.departments?.filter(row => snapshot.configuration!.departmentIds.includes(row.id)).map(row => row.name).join(", ") || "Tất cả"}</dd></div>
                  <div><dt>Vị trí áp dụng</dt><dd>{template.positions?.filter(row => snapshot.configuration!.positionIds.includes(row.id)).map(row => row.name).join(", ") || "Tất cả"}</dd></div>
                </>}
                <div><dt>Người quản lý</dt><dd>{template.people?.filter(row => snapshot.configuration!.managerIds.includes(row.id)).map(row => row.fullName).join(", ") || "—"}</dd></div>
                <div><dt>Người theo dõi</dt><dd>{template.people?.filter(row => snapshot.configuration!.followerIds.includes(row.id)).map(row => row.fullName).join(", ") || "—"}</dd></div>
                <div><dt>Nhân sự có quyền xem</dt><dd>{snapshot.configuration.viewerRules?.length ? snapshot.configuration.viewerRules.map((rule, index) => (
                  <div key={index}>{rule.subjects.map(subject => {
                    const entries = subject.type === "employee" ? template.people?.map(row => ({ id: row.id, name: row.fullName }))
                      : subject.type === "department" ? template.departments : subject.type === "position" ? template.positions
                        : subject.type === "jobTitle" ? template.jobTitles : template.permissionGroups;
                    return entries?.find(row => row.id === subject.id)?.name ?? subject.id;
                  }).join(", ")} — {({ all: "Xem tất cả", company: "Xem theo công ty", branch: "Xem theo chi nhánh", department: "Xem theo phòng ban" })[rule.scope]}</div>
                )) : "—"}</dd></div>
                <div><dt>Hình thức lương</dt><dd>{snapshot.configuration.payrollMethod === "piecework" ? "Lương khoán" : "Lương ngày công"}</dd></div>
                <div><dt>Tự động tạo vào ngày</dt><dd>{!snapshot.configuration.autoCreate || snapshot.configuration.autoCreate.mode === "none" ? "Không tạo"
                  : snapshot.configuration.autoCreate.mode === "last_day" ? "Ngày cuối cùng của tháng"
                    : `Ngày ${snapshot.configuration.autoCreate.day} — Bảng lương của tháng ${snapshot.configuration.autoCreate.month === "previous" ? "trước" : "hiện tại"}`}</dd></div>
                <div><dt>Liên kết bảng tổng hợp</dt><dd>{snapshot.configuration.linkSummary === false ? "Không" : "Có"}</dd></div>
                <div><dt>Hiển thị phiếu lương</dt><dd>{snapshot.configuration.showPayslip ? "Có" : "Không"}</dd></div>
                <div><dt>Mô tả</dt><dd>{snapshot.configuration.description || "—"}</dd></div>
              </>}
              <div><dt>Phiên bản</dt><dd>Bản {snapshot.number}</dd></div>
              <div><dt>Trạng thái</dt><dd>{template.archivedAt ? "Ngừng sử dụng" : "Đang sử dụng"}</dd></div>
              {createdAt && <div><dt>Ngày tạo</dt><dd>{timestamp.format(new Date(createdAt))}</dd></div>}
            </dl>
          </section>
          <PayrollFormulaColumns columns={snapshot.columns} />
        </div>
        <section className={styles.panel} aria-labelledby="payroll-template-history">
          <h2 id="payroll-template-history">Lịch sử phiên bản</h2>
          <ol className={styles.history}>{versions.map((version) => (
            <li key={version.number}>
              <Link href={`${url}&version=${version.number}`} aria-current={version.number === snapshot.number ? "page" : undefined}>
                <Clock size={17} aria-hidden="true" />
                <span><strong>Phiên bản {version.number}</strong><time dateTime={version.createdAt}>{timestamp.format(new Date(version.createdAt))}</time></span>
              </Link>
            </li>
          ))}</ol>
        </section>
      </div>
      {creating && <PayrollCycleCreate template={template} currentYear={currentYear} onClose={() => setCreating(false)} />}
    </main>
  );
}
