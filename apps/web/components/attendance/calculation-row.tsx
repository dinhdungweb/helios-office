"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Clock, Export, Reload, X } from "@/lib/icons";
import { recalculateAttendanceAction } from "@/lib/shift-actions";
import { HandPunchDialog } from "./hand-punch-dialog";
import { AttendanceDayDrawer } from "./attendance-day-drawer";
import css from "./calculation-row.module.css";

type Props = {
  children: ReactNode;
  month: string;
  employeeId: string;
  employeeName: string;
  templateId?: string;
  segmentFrom?: string;
  from: string;
  to: string;
  locked: boolean;
  canEdit: boolean;
  canCalculate: boolean;
  position?: string;
};
type Anchor = { x: number; y: number; dayId?: string; date?: string };
const errors: Record<number, string> = {
  401: "Phiên đăng nhập đã hết hạn.",
  403: "Bạn không có quyền xuất dữ liệu này.",
  404: "Không tìm thấy dòng chấm công. Tải lại bảng công.",
  409: "Dữ liệu hiện tại khác bảng đã chốt. Không thể xuất file tính công.",
};

export function CalculationRow({
  children,
  month,
  employeeId,
  employeeName,
  templateId,
  segmentFrom,
  from,
  to,
  locked,
  canEdit,
  canCalculate,
  position,
}: Props) {
  const router = useRouter();
  const origin = useRef<HTMLTableRowElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [edit, setEdit] = useState<Anchor | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const close = () => {
    setAnchor(null);
    origin.current?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (!anchor) return;
    const node = menu.current;
    if (!node) return;
    node.style.left = Math.max(8, Math.min(anchor.x, window.innerWidth - node.offsetWidth - 8)) + "px";
    node.style.top = Math.max(8, Math.min(anchor.y, window.innerHeight - node.offsetHeight - 8)) + "px";
    node.querySelector<HTMLButtonElement>("button:enabled")?.focus({ preventScroll: true });
    const dismiss = (e: Event) => {
      if (e.target instanceof Node && !node.contains(e.target)) setAnchor(null);
    };
    document.addEventListener("pointerdown", dismiss, true);
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [anchor]);
  async function download() {
    close();
    if (busy) return;
    setBusy(true);
    setMessage("Đang xuất file tính công…");
    try {
      const query = new URLSearchParams({
        employeeId,
        month,
        ...(templateId ? { templateId } : {}),
        ...(segmentFrom ? { segmentFrom } : {}),
      });
      const res = await fetch("/api/attendance/calculation-file?" + query, { cache: "no-store" });
      if (!res.ok) {
        setMessage(errors[res.status] ?? "Không thể xuất file tính công. Vui lòng thử lại.");
        return;
      }
      const filename = res.headers.get("content-disposition")?.match(/filename="([^"]+\.xlsx)"/i)?.[1];
      if (!filename) throw new Error();
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      setMessage("");
    } catch {
      setMessage("Không tải được file tính công. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }
  async function recalculate() {
    const start = anchor?.date ?? from,
      end = anchor?.date ?? to;
    close();
    const range = [...new Set([start, end])].map((d) => d.split("-").reverse().join("/")).join(" – ");
    if (!window.confirm("Tính toán lại công, phạt cho " + employeeName + " (" + range + ")?")) return;
    setBusy(true);
    try {
      const result = await recalculateAttendanceAction({ from: start, to: end, employeeIds: [employeeId] });
      setMessage(result.ok ? "Đã yêu cầu tính lại công." : result.error);
      if (result.ok) router.refresh();
    } catch {
      setMessage("Không thể yêu cầu tính lại công.");
    } finally {
      setBusy(false);
    }
  }
  function open(target: EventTarget, x: number, y: number) {
    const cell = target instanceof Element ? target.closest<HTMLElement>("td[data-work-date]") : null;
    setAnchor({ x, y, dayId: cell?.dataset.dayId, date: cell?.dataset.workDate });
  }
  return (
    <>
      <tr
        ref={origin}
        tabIndex={0}
        aria-haspopup="menu"
        aria-label={employeeName}
        onContextMenu={(e) => {
          if (!e.currentTarget.contains(e.target as Node)) return;
          e.preventDefault();
          open(e.target, e.clientX, e.clientY);
        }}
        onKeyDown={(e) => {
          if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
            e.preventDefault();
            const rect = (e.target as HTMLElement).getBoundingClientRect();
            open(e.target, rect.left + 12, rect.bottom);
          }
        }}
      >
        {children}
      </tr>
      {anchor &&
        createPortal(
          <div
            ref={menu}
            role="menu"
            aria-label={"Tác vụ chấm công của " + employeeName}
            className={css.menu}
            style={{ left: anchor.x, top: anchor.y }}
            onKeyDown={(e) => {
              if (e.key === "Escape" || e.key === "Tab") {
                e.preventDefault();
                close();
                return;
              }
              if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
              e.preventDefault();
              const entries = Array.from(
                e.currentTarget.querySelectorAll<HTMLButtonElement>("button:enabled"),
              );
              const index = entries.indexOf(document.activeElement as HTMLButtonElement);
              entries[
                e.key === "Home"
                  ? 0
                  : e.key === "End"
                    ? entries.length - 1
                    : (index + (e.key === "ArrowDown" ? 1 : -1) + entries.length) % entries.length
              ]?.focus();
            }}
          >
            {canCalculate && (
              <button
                type="button"
                role="menuitem"
                disabled={locked || busy}
                onClick={() => void recalculate()}
              >
                <Reload size={17} aria-hidden />
                Tính toán lại công, phạt
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              title="Xuất file chấm công trong tháng của nhân sự này"
              disabled={busy}
              onClick={() => void download()}
            >
              <Export size={17} aria-hidden />
              Xuất file tính công
            </button>
            {canEdit && (
              <button
                type="button"
                role="menuitem"
                disabled={templateId ? !anchor.date : locked || !anchor.dayId}
                title={templateId ? undefined : anchor.dayId ? undefined : "Chọn ô ngày đã có dữ liệu chấm công"}
                onClick={() => {
                  setEdit(anchor);
                  close();
                }}
              >
                <Clock size={17} aria-hidden />
                Cập nhật chốt vân tay
              </button>
            )}
          </div>,
          document.body,
        )}
      {templateId && edit?.date && createPortal(
        <HandPunchDialog employeeId={employeeId} date={edit.date} locked={locked}
          onClose={() => setEdit(null)} onSaved={() => { setEdit(null); router.refresh(); }} />,
        document.body,
      )}
      {!templateId && edit?.dayId &&
        createPortal(
          <AttendanceDayDrawer
            dayId={edit.dayId}
            anchor={edit}
            initialTab="edit"
            positionName={position}
            canEdit={canEdit}
            locked={locked}
            onChanged={() => router.refresh()}
            onClose={() => setEdit(null)}
          />,
          document.body,
        )}
      {message &&
        createPortal(
          <div className={css.notice} role={busy ? "status" : "alert"}>
            {message}
            {!busy && (
              <button type="button" aria-label="Đóng thông báo" onClick={() => setMessage("")}>
                <X size={15} />
              </button>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
