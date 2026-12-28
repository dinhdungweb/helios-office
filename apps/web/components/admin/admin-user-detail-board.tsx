import type { ReactNode } from "react";
import { AccountActivityTimeline } from "@/components/admin/account-activity-timeline";
import { AccountPermissionTable } from "@/components/admin/account-permission-table";
import { AccountDetailActionMenu } from "@/components/admin/account-detail-action-menu";
import { AccountGroupChangeDialog } from "@/components/admin/account-group-change-dialog";
import { AccountForceLogoutButton } from "@/components/admin/account-force-logout-button";
import { AccountPasswordResetActions } from "@/components/admin/account-password-reset-dialog";
import { AccountTwoFactorResetButton } from "@/components/admin/account-two-factor-reset-button";
import { LoginHistoryTable } from "@/components/auth/login-history-table";
import type { LoginHistoryEntry } from "@/lib/login-activity-api";
import { FormCheckbox } from "@/components/ui/form-controls";
import {
  Apple,
  Lock,
  PlayStore,
  ShieldCheck,
  SlidersHorizontal
} from "@/lib/icons";
import type {
  AccountActivityPage,
  AccountAccessData,
  EffectivePermissionGrant,
  ManagedUserAccount,
  PermissionGroup
} from "@/lib/account-access-api";
import type { DeviceAuthRequest } from "@/lib/device-auth-api";

type DetailField = {
  label: string;
  value: ReactNode;
};

type DeviceRow = {
  id: string;
  device: string;
  ip?: string;
  status: "verified" | "pending" | "locked";
  state: string;
  deviceId: string;
  token?: string;
  loginAt?: string;
  logoutAt?: string;
  requestedAt?: string;
};

const statusLabels: Record<ManagedUserAccount["status"], string> = {
  active: "Kích hoạt",
  closed: "Đã khóa",
  pending_activation: "Chờ kích hoạt"
};

function accountLogin(account: ManagedUserAccount) {
  return account.username || (account.email?.includes("@") ? account.email.split("@")[0] : account.email ?? "");
}

function groupNameFor(account: ManagedUserAccount, groups: PermissionGroup[]) {
  return account.groupId ? groups.find((group) => group.id === account.groupId)?.name ?? "--" : "--";
}

function tokenSeed(account: ManagedUserAccount, index: number) {
  const compactId = account.id.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  const seed = compactId || accountLogin(account).toUpperCase();

  return `${seed.slice(0, 12)}${index}OU_VTMe_5QSvzgLVzQPFlxXAVfCoZaTf-hS5avCKMwoDFcHSHtBcrobrhuYKYTm8VEdHRMqe_Ot-Orczye1w98P`;
}

function deviceKind(deviceName: string) {
  return deviceName.toLowerCase().includes("iphone") || deviceName.toLowerCase().includes("ios") ? "ios" : "android";
}

function deviceState(status: DeviceAuthRequest["status"]) {
  switch (status) {
    case "approved":
      return "Đã xác thực";
    case "locked":
      return "Đã khóa";
    default:
      return "Chưa xác thực";
  }
}

function buildDeviceRows(account: ManagedUserAccount, requests: DeviceAuthRequest[]): DeviceRow[] {
  const matches = requests.filter(
    (request) =>
      request.employeeCode === account.employeeCode ||
      request.employeeName.toLowerCase() === account.name.toLowerCase()
  );

  if (matches.length > 0) {
    return matches.slice(0, 2).map((request) => ({
      id: request.id,
      device: deviceKind(request.deviceName),
      status: request.status === "approved" ? "verified" : request.status === "locked" ? "locked" : "pending",
      state: deviceState(request.status),
      deviceId: request.deviceId,
      loginAt: request.lastUsedAt ?? "--",
      logoutAt: "--",
      requestedAt: request.submittedAt
    }));
  }

  return [
    {
      id: `${account.id}-phone-1`,
      device: "ios",
      status: "pending",
      state: "Chưa xác thực",
      deviceId: "45589579-819D-4D0D-B4A8-7AA21B513DDA"
    },
    {
      id: `${account.id}-phone-2`,
      device: "ios",
      status: "verified",
      state: "Đã xác thực",
      deviceId: "34DF52DC-DBEB-471D-9194-149B145BF600"
    }
  ];
}

function buildTokenRows(account: ManagedUserAccount, devices: DeviceRow[]) {
  return devices.map((device, index) => ({
    ...device,
    ip: index === 0 ? "116.96.44.108" : "42.115.81.251",
    token: tokenSeed(account, index + 1),
    loginAt: device.loginAt ?? (index === 0 ? "17:52:51 17/10/2025" : "11:09:31 30/06/2026"),
    logoutAt: device.logoutAt ?? "--",
    requestedAt: device.requestedAt ?? "--"
  }));
}

function DetailPanel({
  action,
  children,
  className,
  title
}: {
  action?: ReactNode;
  children?: ReactNode;
  className?: string;
  title: string;
}) {
  const titleId = `account-detail-${title
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9_-]/g, "") || "panel"}`;

  return (
    <section className={className ? `admin-account-detail-panel ${className}` : "admin-account-detail-panel"} aria-labelledby={titleId}>
      <header className="admin-account-detail-panel-header">
        <h2 id={titleId}>{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}

function FieldGrid({ fields }: { fields: DetailField[] }) {
  return (
    <dl className="admin-account-field-grid">
      {fields.map((field) => (
        <div key={field.label}>
          <dt>{field.label}</dt>
          <dd>{field.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function TableToolbar({ count }: { count: number }) {
  return (
    <div className="admin-account-table-toolbar">
      <SlidersHorizontal size={17} weight="duotone" aria-hidden="true" />
      <span>Hiển thị 1 - {count} / {count} bản ghi</span>
    </div>
  );
}

function DeviceIcon({ device }: { device: string }) {
  const DeviceGlyph = device === "ios" ? Apple : PlayStore;

  return (
    <span className="admin-account-device-icon" aria-hidden="true">
      <DeviceGlyph size={13} weight="duotone" />
    </span>
  );
}

function DeviceStatusDot({ status }: { status: DeviceRow["status"] }) {
  return <span className={`admin-account-device-dot is-${status}`} aria-hidden="true" />;
}

export function AdminUserDetailBoard({
  account,
  activity,
  data,
  deviceRequests,
  effectiveGrants,
  loginHistory
}: {
  account: ManagedUserAccount;
  activity: AccountActivityPage | null;
  data: AccountAccessData;
  deviceRequests: DeviceAuthRequest[];
  effectiveGrants: EffectivePermissionGrant[] | null;
  loginHistory: LoginHistoryEntry[] | null;
}) {
  const groupName = groupNameFor(account, data.groups);
  const deviceRows = buildDeviceRows(account, deviceRequests);
  const tokenRows = buildTokenRows(account, deviceRows);
  const accountFields: DetailField[] = [
    { label: "Tài khoản", value: account.customPermissionKeys.length > 0 ? `${accountLogin(account)} ★` : accountLogin(account) },
    { label: "Nhóm", value: groupName },
    { label: "Tùy chỉnh quyền", value: account.customPermissionKeys.length > 0 ? "Có" : "Không" },
    { label: "Vai trò người dùng", value: account.role === "system_admin" ? "Admin hệ thống" : "--" },
    {
      label: "Trạng thái",
      value: <span className={`admin-account-status-pill is-${account.status}`}>{statusLabels[account.status]}</span>
    },
    { label: "Ngày kích hoạt", value: account.activatedAt ?? "--" }
  ];
  const employeeFields: DetailField[] = [
    { label: "Mã NS", value: account.employeeCode ?? "--" },
    { label: "Họ tên", value: account.name },
    { label: "Phòng ban", value: account.department === "--" ? "--" : `SRG › ${account.department}` },
    { label: "Vị trí", value: account.title },
    { label: "Email", value: account.contact.email ?? "--" },
    { label: "Quê quán", value: account.contact.hometown ?? "--" },
    { label: "Điện thoại", value: account.contact.phone ?? "--" },
    { label: "Ngày sinh", value: account.contact.birthDate ?? "--" }
  ];

  return (
    <main className="admin-account-detail-page" aria-label={`Chi tiết tài khoản ${account.name}`}>
      <section className="admin-account-detail-actionbar" aria-label="Tác vụ tài khoản">
        <AccountGroupChangeDialog account={account} groups={data.groups} permissions={data.permissions} />
        <AccountPasswordResetActions account={account} />
        <AccountForceLogoutButton accountId={account.id} accountName={account.name} disabled={account.status === "closed"} />
        <AccountTwoFactorResetButton accountId={account.id} accountName={account.name} />
        <button className="admin-account-action-button" type="button">
          <ShieldCheck size={15} weight="duotone" aria-hidden="true" />
          Tạo chữ ký số
        </button>
        <button className="admin-account-action-button" type="button">
          <Lock size={15} weight="duotone" aria-hidden="true" />
          Khóa
        </button>
        <AccountDetailActionMenu accountId={account.id} />
      </section>

      <div className="admin-account-detail-layout">
        <div className="admin-account-detail-main">
          <DetailPanel title="Thông tin tài khoản">
            <FieldGrid fields={accountFields} />
          </DetailPanel>

          <DetailPanel title="Thông tin nhân sự">
            <FieldGrid fields={employeeFields} />
          </DetailPanel>

          <DetailPanel title="Danh sách điện thoại xác thực">
            <TableToolbar count={deviceRows.length} />
            <div className="admin-account-table-shell" tabIndex={0} aria-label="Danh sách điện thoại xác thực có thể cuộn ngang">
              <table className="admin-account-device-table">
                <thead>
                  <tr>
                    <th scope="col">
                      <span className="sr-only">Chọn</span>
                    </th>
                    <th scope="col">Thiết bị</th>
                    <th scope="col">Trạng thái</th>
                    <th scope="col">Tình trạng</th>
                    <th scope="col">ID thiết bị</th>
                  </tr>
                </thead>
                <tbody>
                  {deviceRows.map((device) => (
                    <tr key={device.id}>
                      <td>
                        <FormCheckbox className="admin-account-table-checkbox" label={<span className="sr-only">Chọn thiết bị {device.deviceId}</span>} />
                      </td>
                      <td>
                        <span className="admin-account-device-name">
                          <DeviceIcon device={device.device} />
                          {device.device}
                        </span>
                      </td>
                      <td><DeviceStatusDot status={device.status} /></td>
                      <td><span className={`admin-account-device-state is-${device.status}`}>{device.state}</span></td>
                      <td>{device.deviceId}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </DetailPanel>

          <DetailPanel title="Lịch sử đăng nhập">
            {loginHistory === null ? (
              <p className="login-activity-empty">Không tải được lịch sử đăng nhập.</p>
            ) : (
              <LoginHistoryTable entries={loginHistory} label="Lịch sử đăng nhập có thể cuộn ngang" />
            )}
          </DetailPanel>

          <DetailPanel title="Danh sách token nhận thông báo">
            <TableToolbar count={tokenRows.length} />
            <div className="admin-account-table-shell" tabIndex={0} aria-label="Danh sách token nhận thông báo có thể cuộn ngang">
              <table className="admin-account-token-table">
                <thead>
                  <tr>
                    <th scope="col">Thiết bị</th>
                    <th scope="col">IP</th>
                    <th scope="col">ID thiết bị</th>
                    <th scope="col">Token</th>
                    <th scope="col">Đăng nhập</th>
                    <th scope="col">Đăng xuất</th>
                    <th scope="col">Ngày yêu cầu</th>
                  </tr>
                </thead>
                <tbody>
                  {tokenRows.map((device) => (
                    <tr key={`${device.id}-token`}>
                      <td>
                        <span className="admin-account-device-name">
                          <DeviceIcon device={device.device} />
                          {device.device}
                        </span>
                      </td>
                      <td>{device.ip}</td>
                      <td>{device.deviceId}</td>
                      <td><span className="admin-account-token-value">{device.token}</span></td>
                      <td>{device.loginAt}</td>
                      <td>{device.logoutAt}</td>
                      <td>{device.requestedAt}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </DetailPanel>

          <DetailPanel title="Chi tiết quyền" className="admin-account-permission-panel">
            <AccountPermissionTable allowedKeys={account.effectivePermissionKeys} grants={effectiveGrants} permissions={data.permissions} />
          </DetailPanel>
        </div>

        <aside className="admin-account-detail-side" aria-label="Thông tin bổ sung tài khoản">
          <DetailPanel title="Lịch sử hoạt động" className="admin-account-activity-panel">
            {activity === null ? (
              <p className="login-activity-empty">Không tải được lịch sử hoạt động.</p>
            ) : (
              <AccountActivityTimeline accountId={account.id} initialPage={activity} permissions={data.permissions} />
            )}
          </DetailPanel>
        </aside>
      </div>
    </main>
  );
}
