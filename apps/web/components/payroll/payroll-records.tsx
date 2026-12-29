"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { Button, ModalDialog, ToolbarActions } from "@/components/ui/primitives";
import { ArrowSquareOut, Copy, Eye, LinkSimple, Reload } from "@/lib/icons";
import { changePayrollRecords } from "@/lib/payroll-template-actions";
import type { PayrollListUrl } from "./payroll-list-controls";
import { PayrollRowSubmenu } from "./payroll-row-menu";
import styles from "./payroll-list.module.css";

type Records = {
  pending: boolean;
  setStatus: (ids: string[], active: boolean, done?: () => void) => void;
  // From an open record, "leaveTo" goes back to the list instead of reloading a page that no longer exists.
  askDelete: (ids: string[], done?: () => void, leaveTo?: PayrollListUrl) => void;
  notify: (message: string) => void;
};
const RecordsContext = createContext<Records | null>(null);

export function usePayrollRecords() {
  const records = useContext(RecordsContext);
  if (!records) throw new Error("PayrollRecords is missing");
  return records;
}

// Status changes apply at once and only deleting asks first, as on Trial.
export function PayrollRecords({ kind, children }: { kind: "templates" | "products"; children: ReactNode }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [target, setTarget] = useState<{ ids: string[]; done?: () => void; leaveTo?: PayrollListUrl }>({ ids: [] });
  const [notice, setNotice] = useState<{ text: string; failed?: boolean } | null>(null);
  const [pending, run] = useTransition();

  useEffect(() => {
    if (!notice || notice.failed) return;
    const timer = setTimeout(() => setNotice(null), 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  function change(ids: string[], action: { active: boolean } | "delete", done?: () => void, leaveTo?: PayrollListUrl) {
    if (!ids.length || pending) return;
    setNotice(null);
    run(async () => {
      try {
        const result = await changePayrollRecords(kind, ids, action, !leaveTo);
        setNotice(result.ok ? { text: action === "delete" ? "Xóa thành công" : "Cập nhật trạng thái thành công" } : { text: result.error, failed: true });
        if (result.ok) {
          done?.();
          if (leaveTo) router.push(leaveTo);
        }
      } catch {
        setNotice({ text: "Không cập nhật được. Vui lòng thử lại.", failed: true });
      }
      dialog.current?.close();
    });
  }

  return <RecordsContext.Provider value={{
    pending,
    setStatus: (ids, active, done) => change(ids, { active }, done),
    askDelete: (ids, done, leaveTo) => { setTarget({ ids, done, leaveTo }); dialog.current?.showModal(); },
    notify: (text) => setNotice({ text })
  }}>
    {children}
    {notice && <div className={styles.notice} role={notice.failed ? "alert" : "status"}>
      {notice.text}{notice.failed && <button type="button" onClick={() => setNotice(null)}>Đóng</button>}
    </div>}
    <ModalDialog ref={dialog} title="Xác nhận" className={styles.confirmDialog}
      onCloseRequest={() => { if (!pending) dialog.current?.close(); }} onCancel={(event) => { if (pending) event.preventDefault(); }}>
      <div className={styles.confirm}>
        <p>Bạn có chắc muốn xóa {target.ids.length > 1 ? `${target.ids.length} bản ghi` : "bản ghi"} này</p>
        <ToolbarActions>
          <Button variant="primary" isLoading={pending} onClick={() => change(target.ids, "delete", target.done, target.leaveTo)}>ĐỒNG Ý</Button>
          <Button disabled={pending} onClick={() => dialog.current?.close()}>HỦY BỎ</Button>
        </ToolbarActions>
      </div>
    </ModalDialog>
  </RecordsContext.Provider>;
}

const statuses = [{ active: true, label: "Hoạt động" }, { active: false, label: "Không hoạt động" }];

export function PayrollStatusMenu({ className, panelClassName, disabled, onSelect }: {
  className: string; panelClassName: string; disabled?: boolean; onSelect: (active: boolean) => void;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  return <details className={className} ref={menu}>
    <summary><Reload size={15} aria-hidden="true" /> Trạng thái</summary>
    <div className={panelClassName}>{statuses.map(({ active, label }) => <button key={label} type="button" disabled={disabled} onClick={() => {
      if (menu.current) menu.current.open = false;
      onSelect(active);
    }}>{label}</button>)}</div>
  </details>;
}

/** Status choices inside an open record, where the current one is only highlighted. */
export function PayrollStatusChoices({ current, disabled, onSelect }: { current: boolean; disabled?: boolean; onSelect: (active: boolean) => void }) {
  return statuses.map(({ active, label }) => <button key={label} type="button" disabled={disabled} aria-current={current === active || undefined}
    onClick={() => { if (current !== active) onSelect(active); }}>{label}</button>);
}

export function PayrollStatusSubmenu({ current, onSelect }: { current: boolean; onSelect: (active: boolean) => void }) {
  return <PayrollRowSubmenu icon={<Reload size={16} aria-hidden="true" />} label="Trạng thái">
    {statuses.map(({ active, label }) => <button key={label} type="button" disabled={current === active} onClick={() => onSelect(active)}>{label}</button>)}
  </PayrollRowSubmenu>;
}

export function PayrollDetailSubmenu({ href, onDone }: { href: Route; onDone: () => void }) {
  const { notify } = usePayrollRecords();
  return <PayrollRowSubmenu icon={<ArrowSquareOut size={16} aria-hidden="true" />} label="Chi tiết">
    <Link href={href} onClick={onDone}><Eye size={16} aria-hidden="true" />Xem chi tiết</Link>
    <button type="button" onClick={() => {
      onDone();
      void navigator.clipboard.writeText(new URL(href, window.location.origin).href)
        .then(() => notify("Đã sao chép đường dẫn"), () => notify("Trình duyệt không cho sao chép đường dẫn"));
    }}><LinkSimple size={16} aria-hidden="true" />Sao chép đường dẫn</button>
    <a href={href} target="_blank" rel="noreferrer" onClick={onDone}><Copy size={16} aria-hidden="true" />Mở tab mới</a>
  </PayrollRowSubmenu>;
}
