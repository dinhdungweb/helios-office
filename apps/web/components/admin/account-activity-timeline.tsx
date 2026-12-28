"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { AccountPermissionTable } from "@/components/admin/account-permission-table";
import { ModalDialog } from "@/components/ui/primitives";
import type { AccountActivityEntry, AccountActivityPage, AccountPermission, EffectivePermissionGrant } from "@/lib/account-access-api";
import { loadAccountActivityAction, loadActivityPermissionsAction } from "@/lib/account-activity-actions";
import { Clock, LinkSimple } from "@/lib/icons";

const activityTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric", hourCycle: "h23"
});

function formatTime(value: string) {
  const part = Object.fromEntries(activityTime.formatToParts(new Date(value)).map(({ type, value: text }) => [type, text]));
  return `${part.hour}:${part.minute} ng ${part.day}/${part.month}/${part.year}`;
}

function initials(name: string) {
  return name.split(" ").filter(Boolean).slice(-2).map((word) => word[0]).join("").toUpperCase();
}

function markerTone(action: string) {
  if (action === "đã khóa tài khoản" || action === "đã buộc đăng xuất") return "is-orange";
  return action === "đã sửa tài khoản" ? "" : "is-green";
}

function PermissionsDialog({ accountId, auditId, onClose, permissions }: {
  accountId: string;
  auditId: string;
  onClose: () => void;
  permissions: AccountPermission[];
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [grants, setGrants] = useState<EffectivePermissionGrant[] | null>();

  useEffect(() => {
    const dialog = dialogRef.current;
    let open = true;
    dialog?.showModal();
    void loadActivityPermissionsAction(accountId, auditId).then((result) => { if (open) setGrants(result); });
    return () => {
      open = false;
      if (dialog?.open) dialog.close();
    };
  }, [accountId, auditId]);

  return (
    <ModalDialog className="admin-account-activity-dialog" ref={dialogRef} title="Chi tiết quyền được phân" onCloseRequest={onClose} onCancel={onClose}>
      {grants ? <AccountPermissionTable grants={grants} permissions={permissions} />
        : <p className="login-activity-empty" role="status">{grants === null ? "Không tải được chi tiết quyền." : "Đang tải…"}</p>}
    </ModalDialog>
  );
}

// Lịch sử hoạt động as in 1Office: real audit entries, 10 at a time.
export function AccountActivityTimeline({ accountId, initialPage, permissions }: {
  accountId: string;
  initialPage: AccountActivityPage;
  permissions: AccountPermission[];
}) {
  const [older, setOlder] = useState<AccountActivityPage | null>(null);
  const [failed, setFailed] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  // A refresh after an action brings a new first page, which may overlap the older pages.
  const [firstPage, setFirstPage] = useState(initialPage);
  if (firstPage !== initialPage) {
    setFirstPage(initialPage);
    setOlder(null);
  }
  const items: AccountActivityEntry[] = [...initialPage.items, ...(older?.items ?? [])];
  const nextCursor = older ? older.nextCursor : initialPage.nextCursor;

  if (items.length === 0) return <p className="login-activity-empty">Chưa có hoạt động nào.</p>;

  const loadMore = () => startTransition(async () => {
    if (!nextCursor) return;
    const page = await loadAccountActivityAction(accountId, nextCursor);
    setFailed(!page);
    if (page) setOlder((current) => ({ items: [...(current?.items ?? []), ...page.items], nextCursor: page.nextCursor }));
  });

  return (
    <div className="admin-account-activity-list">
      {items.map((entry) => (
        <article className="admin-account-activity-item" key={entry.id}>
          <span className={`admin-account-activity-marker ${markerTone(entry.action)}`} aria-hidden="true">
            <LinkSimple size={12} weight="duotone" />
          </span>
          <section>
            <header>
              <h3><strong>{entry.actor.name}</strong> {entry.action}</h3>
              <span className="admin-account-activity-avatar" aria-hidden="true">{initials(entry.actor.name)}</span>
            </header>
            <p>
              <Clock size={13} weight="duotone" aria-hidden="true" />
              <time dateTime={entry.createdAt}>{formatTime(entry.createdAt)}</time>
            </p>
            <div>
              {entry.lines.map((line) => (
                <span key={line.label}>{line.label}{line.strong ? <strong>{line.strong}</strong> : null}</span>
              ))}
              {entry.hasPermissions ? (
                <span>
                  Phân quyền: <button className="admin-account-activity-link" type="button" onClick={() => setDetail(entry.auditId)}>Chi tiết</button>
                </span>
              ) : null}
              {entry.ipAddress ? <span>IP: {entry.ipAddress}</span> : null}
              {entry.userAgent ? <span>Trình duyệt: {entry.userAgent}</span> : null}
            </div>
          </section>
        </article>
      ))}
      {failed ? <p className="login-activity-empty" role="alert">Không tải thêm được. Vui lòng thử lại.</p> : null}
      {nextCursor ? (
        <button className="admin-account-activity-more" type="button" disabled={isPending} onClick={loadMore}>
          {isPending ? "Đang tải…" : "Xem thêm"}
        </button>
      ) : null}
      {detail ? <PermissionsDialog accountId={accountId} auditId={detail} permissions={permissions} onClose={() => setDetail(null)} /> : null}
    </div>
  );
}
