"use client";

import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { EmptyState, ResponsiveTable } from "@/components/ui/primitives";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import type {
  AdminApprovalAlertsData,
  AdminApprovalCategory,
  AdminApprovalItem,
  AdminApprovalPriority,
  AdminApprovalStatus,
  AdminSystemNotification
} from "@/lib/admin-approval-alerts-api";
import { ArrowSquareOut, Bell, ClipboardText, Clock, ShieldCheck, SlidersHorizontal, Users, WarningCircle } from "@/lib/icons";

type AdminApprovalAlertsBoardProps = {
  data: AdminApprovalAlertsData;
};

const statusLabels: Record<AdminApprovalStatus, string> = {
  pending: "Chờ xử lý",
  assigned: "Đã gán",
  approved: "Đã duyệt",
  rejected: "Từ chối",
  resolved: "Đã xử lý"
};

const priorityLabels: Record<AdminApprovalPriority, string> = {
  normal: "Bình thường",
  high: "Cần chú ý",
  critical: "Quan trọng"
};

const notificationStatusLabels: Record<AdminSystemNotification["status"], string> = {
  info: "Thông tin",
  warning: "Cần chú ý",
  critical: "Quan trọng"
};

const priorityBadgeTones: Record<AdminApprovalPriority, BadgeTone> = {
  critical: "danger",
  high: "warning",
  normal: "neutral"
};

const statusBadgeTones: Record<AdminApprovalStatus, BadgeTone> = {
  assigned: "neutral",
  approved: "success",
  pending: "warning",
  rejected: "danger",
  resolved: "neutral"
};

const notificationBadgeTones: Record<AdminSystemNotification["status"], BadgeTone> = {
  critical: "danger",
  info: "info",
  warning: "warning"
};

function SummaryCard({ icon: Icon, label, value }: { icon: typeof Users; label: string; value: number }) {
  return (
    <article className="admin-approval-summary-card">
      <span>
        <Icon size={20} weight="duotone" aria-hidden="true" />
      </span>
      <div>
        <strong>{value}</strong>
        <p>{label}</p>
      </div>
    </article>
  );
}

function SectionHeader({ action, eyebrow, id, title }: { action?: ReactNode; eyebrow: string; id?: string; title: string }) {
  return (
    <header className="admin-approval-panel-header">
      <div>
        <p>{eyebrow}</p>
        <h2 id={id}>{title}</h2>
      </div>
      {action}
    </header>
  );
}

// AP-24: read-only. Each row opens where the problem is handled (the request, the device queue,
// the profile...); nothing is approved or "resolved" on this page itself.
export function AlertTable({ emptyText, items, tableLabel }: { emptyText: string; items: AdminApprovalItem[]; tableLabel: string }) {
  if (items.length === 0) {
    return <EmptyState title={emptyText}>Khi có dữ liệu phát sinh, hệ thống sẽ hiển thị trong mục này.</EmptyState>;
  }

  return (
    <ResponsiveTable className="admin-approval-table-shell" label={tableLabel}>
      <table className="admin-approval-table admin-approval-table--alerts">
        <thead>
          <tr>
            <th scope="col">Nội dung</th>
            <th scope="col">Người / nguồn</th>
            <th scope="col">Hạn xử lý</th>
            <th scope="col">Mức</th>
            <th scope="col">Đang chờ</th>
            <th scope="col">Mở</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <th scope="row">
                <strong>{item.title}</strong>
                <small>{item.description}</small>
              </th>
              <td>
                <strong>{item.requester}</strong>
                <small>
                  {item.department} · {item.source}
                </small>
              </td>
              <td>
                <span>{item.dueAt}</span>
                <small>{item.createdAt}</small>
              </td>
              <td>
                <Badge tone={priorityBadgeTones[item.priority]}>{priorityLabels[item.priority]}</Badge>
              </td>
              <td>
                <Badge tone={statusBadgeTones[item.status]}>{statusLabels[item.status]}</Badge>
                <small>{item.assignee}</small>
              </td>
              <td>
                <div className="admin-approval-row-actions">
                  <a className="icon-button" href={item.href} aria-label={`Mở chi tiết ${item.title}`}>
                    <ArrowSquareOut size={15} weight="duotone" aria-hidden="true" />
                  </a>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </ResponsiveTable>
  );
}

function AlertSection({ category, description, emptyText, items, title }: { category: AdminApprovalCategory; description: string; emptyText: string; items: AdminApprovalItem[]; title: string }) {
  return (
    <section className="admin-approval-panel" id={`section-${category}`} aria-labelledby={`section-${category}-title`}>
      <SectionHeader eyebrow={description} id={`section-${category}-title`} title={title} />
      <AlertTable emptyText={emptyText} items={items} tableLabel={`Bảng ${title.toLowerCase()}`} />
    </section>
  );
}

function NotificationPanel({ notifications }: { notifications: AdminSystemNotification[] }) {
  return (
    <section className="admin-approval-panel" id="system-notifications" aria-labelledby="system-notifications-title">
      <SectionHeader eyebrow="Sự kiện mới nhất" id="system-notifications-title" title="Thông báo từ hệ thống" />
      {notifications.length === 0 ? (
        <EmptyState title="Không có thông báo hệ thống">Các sự kiện cấu hình gần đây sẽ hiện ở đây.</EmptyState>
      ) : (
        <ResponsiveTable className="admin-approval-table-shell" label="Bảng thông báo hệ thống">
          <table className="admin-approval-table admin-approval-table--notifications">
            <thead>
              <tr>
                <th scope="col">Thông báo</th>
                <th scope="col">Nội dung</th>
                <th scope="col">Thời gian</th>
                <th scope="col">Mức</th>
              </tr>
            </thead>
            <tbody>
              {notifications.map((notification) => (
                <tr key={notification.id}>
                  <th scope="row">
                    <strong>{notification.title}</strong>
                  </th>
                  <td>{notification.description}</td>
                  <td>{notification.time}</td>
                  <td>
                    <Badge tone={notificationBadgeTones[notification.status]}>{notificationStatusLabels[notification.status]}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ResponsiveTable>
      )}
    </section>
  );
}

export function AdminApprovalAlertsBoard({ data }: AdminApprovalAlertsBoardProps) {
  const byCategory = (category: AdminApprovalCategory) => data.items.filter((item) => item.category === category);

  return (
    <section className="admin-approval-page" aria-label="Phê duyệt và cảnh báo Admin">
      <section className="admin-approval-heading" aria-labelledby="admin-approval-page-title">
        <div>
          <h2 id="admin-approval-page-title">Phê duyệt & cảnh báo</h2>
          <span>Cập nhật {data.generatedAt}</span>
        </div>
        <div className="admin-approval-heading-actions">
          <Link className="secondary-button" href={"/user/requests/delegations" as Route}>
            <Users size={16} weight="duotone" aria-hidden="true" />
            Uỷ quyền duyệt
          </Link>
          <Link className="secondary-button" href={"/admin/settings/accounts/device-auth" as Route}>
            <ShieldCheck size={16} weight="duotone" aria-hidden="true" />
            Xác thực thiết bị
          </Link>
          <Link className="secondary-button" href={"/admin/settings#audit-logs" as Route}>
            <ClipboardText size={16} weight="duotone" aria-hidden="true" />
            Nhật ký
          </Link>
        </div>
      </section>

      {data.source !== "api" ? (
        <section className="account-api-banner" role="status">
          <strong>Một phần dữ liệu chưa sẵn sàng</strong>
          <span>{data.errors.slice(0, 2).join(" · ") || "Một số nguồn dữ liệu không tải được."}</span>
        </section>
      ) : null}

      <section className="admin-approval-summary-grid" aria-label="Tổng quan phê duyệt và cảnh báo">
        <SummaryCard icon={Clock} label="Đơn đang chờ duyệt" value={data.summary.pendingApprovals} />
        <SummaryCard icon={WarningCircle} label="Đơn quá hạn duyệt" value={byCategory("approval").length} />
        <SummaryCard icon={ShieldCheck} label="Cảnh báo bảo mật" value={data.summary.securityAlerts} />
        <SummaryCard icon={SlidersHorizontal} label="Quy trình cần rà soát" value={data.summary.workflowAlerts} />
        <SummaryCard icon={Bell} label="Mốc thời hạn" value={data.summary.deadlineAlerts} />
      </section>

      <nav className="admin-dashboard-jumps" aria-label="Đi tới nhóm cảnh báo">
        <a href="#section-approval">Quá hạn duyệt</a>
        <a href="#section-workflow">Quy trình</a>
        <a href="#section-deadline">Thời hạn</a>
        <a href="#section-security">Bảo mật</a>
      </nav>

      <div className="admin-approval-section-stack">
        <AlertSection category="approval" description="Các bước đã quá thời hạn xử lý" emptyText="Không có đơn quá hạn duyệt" items={byCategory("approval")} title="Đơn quá hạn duyệt" />
        <AlertSection category="workflow" description="Các đơn và cấu hình cần rà soát" emptyText="Không có điểm nghẽn quy trình" items={byCategory("workflow")} title="Quy trình cần kiểm tra" />
        <AlertSection category="deadline" description="Các mốc cần theo dõi" emptyText="Không có mốc thời hạn cần xử lý" items={byCategory("deadline")} title="Sắp hết hạn: đơn, hợp đồng, thử việc" />
        <AlertSection category="security" description="Yêu cầu xác thực và kích hoạt" emptyText="Không có cảnh báo bảo mật" items={byCategory("security")} title="Cảnh báo bảo mật & tài khoản" />
        <NotificationPanel notifications={data.notifications} />
      </div>
    </section>
  );
}
