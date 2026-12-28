"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Route } from "next";
import Link from "next/link";
import css from "@/components/attendance/attendance-template.module.css";
import { TemplateActionSubmenu } from "@/components/attendance/template-action-submenu";
import { RowActionConfiguration } from "@/components/ui/row-action-configuration";
import { ArrowBack, ArrowSquareOut, Check, CloudUpload, Copy, FileDownload, LinkSimple, MagicWand, PencilSimple, Trash } from "@/lib/icons";
import { SHIFT_PLANS_PATH } from "@/lib/shift-planning";
import { ShiftPlanAddFiles } from "./shift-plan-add-files";
import { ShiftPlanDecide } from "./shift-plan-decide";
import { ShiftPlanDelete } from "./shift-plan-delete";
import { ShiftPlanWithdraw } from "./shift-plan-withdraw";
import { ATTACHMENT_TYPES } from "@/lib/assignment-plan";
import type { SelectablePlan } from "./shift-plan-selection";

const ENDPOINT = "/api/user-preferences/attendance.shift-plans.row-actions";
const ACTIONS = {
  approve: { label: "Duyệt", Icon: Check },
  withdraw: { label: "Hoàn duyệt", Icon: ArrowBack },
  files: { label: "Thêm tài liệu", Icon: CloudUpload },
  edit: { label: "Sửa", Icon: PencilSimple },
  copy: { label: "Nhân bản", Icon: Copy },
  delete: { label: "Xóa", Icon: Trash },
  detail: { label: "Chi tiết", Icon: ArrowSquareOut }
};
type Action = keyof typeof ACTIONS;
const DEFAULTS: Action[][] = [["approve", "withdraw"], ["files"], ["edit", "copy", "delete", "detail"]];
const valid = (value: unknown): value is Action[][] => Array.isArray(value) && value.every((group) => Array.isArray(group) && group.every((action) => typeof action === "string" && Object.hasOwn(ACTIONS, action)));

// The right-click menu of a slip. Pointer and keyboard follow the attendance template list.
export function ShiftPlanContextMenu({ plan, x, y, origin, onClose }: { plan: SelectablePlan; x: number; y: number; origin: HTMLElement | null; onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<"menu" | "approve" | "withdraw" | "delete" | "files" | "configure">("menu");
  const picker = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<File[]>();
  const [groups, setGroups] = useState<Action[][]>(DEFAULTS);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [position, setPosition] = useState({ left: x, top: y });
  const finish = () => { onClose(); origin?.focus({ preventScroll: true }); };

  useEffect(() => {
    let live = true;
    void fetch(ENDPOINT).then((response) => response.ok ? response.json() : null).then((result: { value?: unknown } | null) => {
      if (live && valid(result?.value)) setGroups(result.value);
    }).catch(() => {}).finally(() => { if (live) setReady(true); });
    return () => { live = false; };
  }, []);

  useLayoutEffect(() => {
    const box = root.current?.getBoundingClientRect();
    if (box) setPosition({ left: Math.max(8, Math.min(x, window.innerWidth - box.width - 8)), top: Math.max(8, Math.min(y, window.innerHeight - box.height - 8)) });
  }, [x, y, groups]);

  useEffect(() => {
    if (stage !== "menu") return;
    const items = () => [...root.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? []].filter((item) => item.getClientRects().length > 0);
    root.current?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) onClose(); };
    const key = (event: KeyboardEvent) => {
      const focused = document.activeElement as HTMLElement;
      if (event.key === "Escape" || event.key === "Tab") { event.preventDefault(); onClose(); origin?.focus({ preventScroll: true }); return; }
      if (event.key === "ArrowRight" && focused.tagName === "SUMMARY") {
        event.preventDefault();
        const details = focused.parentElement as HTMLDetailsElement;
        details.open = true;
        details.querySelector<HTMLElement>('[role="menuitem"]:not(summary)')?.focus();
        return;
      }
      if (event.key === "ArrowLeft" && focused.closest("details")) {
        event.preventDefault();
        const details = focused.closest("details")!;
        details.open = false;
        details.querySelector("summary")?.focus();
        return;
      }
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const options = items();
      const index = options.indexOf(focused);
      options[event.key === "Home" ? 0 : event.key === "End" ? options.length - 1 : event.key === "ArrowUp" ? (index > 0 ? index : options.length) - 1 : (index + 1) % options.length]?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", key); };
  }, [stage, onClose, origin]);

  if (stage === "approve" && plan.decision) return <ShiftPlanDecide plans={[{ title: plan.title, decision: plan.decision }]} onDone={finish} />;
  if (stage === "withdraw") return <ShiftPlanWithdraw id={plan.id} title={plan.title} updatedAt={plan.updatedAt} rejected={plan.rejected} onDone={finish} />;
  if (stage === "delete") return <ShiftPlanDelete id={plan.id} title={plan.title} updatedAt={plan.updatedAt} onDone={finish} />;
  if (stage === "files") return <ShiftPlanAddFiles plan={plan} files={picked} onDone={finish} />;
  if (stage === "configure") return <RowActionConfiguration title="Tùy chỉnh tác vụ chuột phải Phân ca làm việc" groups={groups} defaults={DEFAULTS} actions={ACTIONS} endpoint={ENDPOINT} onDone={setGroups} onClose={finish} />;

  const detail = `${SHIFT_PLANS_PATH}/${plan.id}` as Route;
  const allowed: Record<Action, boolean> = { approve: Boolean(plan.decision), withdraw: plan.active || plan.rejected, files: true, edit: true, copy: true, delete: plan.deletable, detail: true };
  return <div ref={root} className={css.rowMenu} role="menu" tabIndex={-1} aria-label={`Thao tác ${plan.title}`} style={{ ...position, outline: "none" }}>
    {groups.map((group) => group.filter((action) => allowed[action])).filter((group) => group.length).map((group, index) => <div className={css.menuGroup} role="group" key={index}>
      {group.map((action) => {
        const { label, Icon } = ACTIONS[action];
        if (action === "approve" || action === "withdraw" || action === "delete") return <button key={action} type="button" role="menuitem" onClick={() => setStage(action)}><Icon size={16} />{label}</button>;
        if (action === "edit" && !plan.editable) return <button key={action} type="button" role="menuitem" disabled title={plan.active || plan.rejected ? "Hoàn duyệt phiếu trước khi sửa" : undefined}><Icon size={16} />{label}</button>;
        if (action === "files") return <TemplateActionSubmenu key={action} label={label} Icon={Icon}>
          <button type="button" role="menuitem" onClick={() => picker.current?.click()}><FileDownload size={16} />Tải lên trực tiếp</button>
          <button type="button" role="menuitem" onClick={() => setStage("files")}><CloudUpload size={16} />Chọn từ drive khác</button>
        </TemplateActionSubmenu>;
        if (action === "edit" || action === "copy") return <Link key={action} role="menuitem" href={`/user/attendance/shift-schedule/new?${action === "edit" ? "id" : "copy"}=${plan.id}` as Route}><Icon size={16} />{label}</Link>;
        return <TemplateActionSubmenu key={action} label={label} Icon={Icon}>
          <Link role="menuitem" href={detail}><ArrowSquareOut size={16} />Xem chi tiết</Link>
          <button type="button" role="menuitem" onClick={() => void navigator.clipboard.writeText(new URL(detail, window.location.origin).href).then(finish)
            .catch(() => setError("Không sao chép được đường dẫn."))}><LinkSimple size={16} />Sao chép đường dẫn</button>
          <Link role="menuitem" href={detail} target="_blank" rel="noopener noreferrer" onClick={onClose}><ArrowSquareOut size={16} />Mở tab mới</Link>
        </TemplateActionSubmenu>;
      })}
    </div>)}
    <button type="button" role="menuitem" className={css.configureMenu} disabled={!ready} onClick={() => setStage("configure")}><MagicWand size={16} />Tùy chỉnh</button>
    <input ref={picker} type="file" multiple hidden accept={ATTACHMENT_TYPES} onChange={(event) => {
      const files = [...event.target.files ?? []];
      if (files.length) { setPicked(files); setStage("files"); }
    }} />
    {error && <p role="alert">{error}</p>}
  </div>;
}
