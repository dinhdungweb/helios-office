"use client";
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import {
  BookOpenText,
  Briefcase,
  CaretDown,
  CaretRight,
  Certificate,
  ChatCircle,
  CloudUpload,
  Columns,
  Copy,
  EnvelopeSimple,
  FileClock,
  FileDownload,
  FileText,
  FormTemplate,
  GearSix,
  Key,
  LinkSimple,
  ListBullets,
  Lock,
  Paperclip,
  PencilSimple,
  Plus,
  ShieldCheck,
  Tag,
  Trash,
  User,
  Users,
} from "@/lib/icons";
import { personnelEditHref, readPersonnelListQuery } from "@/lib/personnel-list-query";
import { EmployeeDocumentDialog } from "./employee-documents-panel";
import { saveProfile } from "./profile-workbook";
import type { EmployeeDirectoryRecord } from "@/lib/employee-directory-api";
import { useProfileSettings } from "./admin-profile-settings";
import { actionNames } from "./profile-display";
import { AdminProfileTool, type ProfileTool } from "./admin-profile-tool";
import css from "./admin-profile.module.css";

export type ProfileMenuEmployee = Pick<
  EmployeeDirectoryRecord,
  | "id"
  | "fullName"
  | "code"
  | "department"
  | "positionName"
  | "jobTitleName"
  | "managerName"
  | "workPhone"
  | "workEmail"
  | "startDate"
  | "accountId"
  | "accountRole"
  | "accountStatus"
>;
const editors = [
  "work",
  "work_permit",
  "visa",
  "bank",
  "tax",
  "passport",
  "national_id",
  "certificate",
  "experience",
  "document",
] as const;
type Props = {
  employeeId: string;
  employee?: ProfileMenuEmployee;
  manage: boolean;
  sensitive: boolean;
  admin?: boolean;
  canEdit?: boolean;
  canViewAudit?: boolean;
  canLock?: boolean;
  returnTab?: string;
  busy: boolean;
  onEditor: (mode: (typeof editors)[number]) => void;
};
const icons: Record<string, typeof Plus> = {
  receipt: ListBullets,
  assign: Users,
  work: Briefcase,
  create: Plus,
  related: LinkSimple,
  welfare: ShieldCheck,
  work_permit: FileText,
  visa: FileText,
  discipline: ShieldCheck,
  contract: FileText,
  lock: Lock,
  certificate: Certificate,
  sign: Key,
  download: FileDownload,
  template: FormTemplate,
  document: CloudUpload,
  labels: Tag,
  email: EnvelopeSimple,
  sms: ChatCircle,
  edit: PencilSimple,
  delete: Trash,
  clone: Copy,
  audit: FileClock,
  layout: Columns,
  actions: GearSix,
  experience: BookOpenText,
  bank: FileText,
  benefit: ShieldCheck,
};
const inactive: Record<string, string> = {
  sign: "Chưa kết nối nhà cung cấp chữ ký số",
  sms: "Chưa kết nối dịch vụ SMS hoặc Zalo",
  delete: "Hệ thống chưa hỗ trợ xóa hồ sơ nhân sự",
};
const nested = ["create", "document", "template"];
const templates = ["Thông tin nhân sự", "Tóm tắt công việc"];
export function AdminProfileMenu(props: Props) {
  const { employee: emp, manage, sensitive, canEdit, employeeId } = props;
  const { actions, configure } = useProfileSettings();
  const [notice, notify] = useState("");
  const [downloading, working] = useState(false);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(""), 4800);
    return () => clearTimeout(timer);
  }, [notice]);
  const [library, setLibrary] = useState(false);
  const [tool, show] = useState<ProfileTool | null>(null);
  const trigger = useRef<HTMLButtonElement>(null),
    menu = useRef<HTMLDivElement>(null);
  const [pos, place] = useState<{ top: number; right: number } | null>(null);
  const [sub, expand] = useState<{ id: string; top: number; right: number } | null>(null);
  const [filter, search] = useState("");
  const open = !!pos;
  const id = encodeURIComponent(employeeId),
    base = "/user?customMenu=employee-profile&employeeId=" + id + "&tab=";
  const href: Record<string, string> = {
    assign: base + "work&assign=1",
    welfare: base + "benefit&welfare=1#profile-welfare-title",
    benefit: base + "benefit",
    audit: base + "audit&returnTab=" + (props.returnTab ?? "overview"),
    contract: "/apps/personnel-contract-contract/add?employeeId=" + id,
    clone: "/apps/personnel-profile-profile/add?copy=" + id,
  };
  if (open && manage && canEdit) href.edit = personnelEditHref(employeeId, readPersonnelListQuery());
  const allow = (key: string) => {
    switch (key) {
      case "audit":
        return !!props.canViewAudit;
      case "benefit":
        return true;
      case "work_permit":
      case "visa":
      case "bank":
        return sensitive;
      case "tax":
        return sensitive && (props.returnTab === "benefit" || !manage || !canEdit);
      case "national_id":
      case "passport":
        return sensitive && (!manage || !canEdit);
      case "assign":
      case "welfare":
        return !!props.admin;
      case "lock":
        return !!(
          manage &&
          canEdit &&
          props.canLock &&
          emp?.accountId &&
          emp.accountRole !== "system_admin" &&
          (emp.accountStatus === "closed" || emp.accountStatus === "active")
        );
      case "document":
      case "experience":
      case "certificate":
      case "work":
        return manage;
      default:
        return !!(manage && canEdit && emp);
    }
  };
  const groups = actions.groups
    .map((g) => g.filter((k) => allow(k) && !actions.hidden.includes(k)))
    .filter((g) => g.length);
  if (configure) groups.push(["layout", "actions"]);
  function position() {
    const rect = trigger.current?.getBoundingClientRect();
    if (rect) place({ top: rect.bottom + 6, right: Math.max(8, window.innerWidth - rect.right) });
  }
  function close() {
    place(null);
    expand(null);
    search("");
  }
  useEffect(() => {
    if (!open) return;
    function outside(e: Event) {
      if (!menu.current?.contains(e.target as Node) && !trigger.current?.contains(e.target as Node)) close();
    }
    function scroll(e: Event) {
      if (!menu.current?.contains(e.target as Node)) position();
    }
    function key(e: globalThis.KeyboardEvent) {
      if (e.key === "Escape") {
        close();
        trigger.current?.focus();
      }
    }
    document.addEventListener("focusin", outside);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    document.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", position);
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("focusin", outside);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key);
      document.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", position);
    };
  }, [open]);
  function submenu(id: string, el: HTMLElement) {
    if (!nested.includes(id)) return expand(null);
    const r = el.getBoundingClientRect();
    expand({
      id,
      top: Math.max(8, Math.min(r.top - 5, window.innerHeight - 172)),
      right: r.left > 244 ? window.innerWidth - r.left - 3 : 8,
    });
    search("");
  }
  function choose(key: string) {
    close();
    if (key === "layout" || key === "actions") {
      configure?.(key, key === "actions" ? Object.keys(actionNames).filter(allow) : undefined);
      return;
    }
    if (emp && (key === "download" || key === "summary")) {
      if (downloading) return;
      working(true);
      void saveProfile(emp, key === "summary")
        .catch(() => notify("Không tải được hồ sơ. Vui lòng thử lại."))
        .finally(() => working(false));
      return;
    }
    const editor = editors.find((name) => name === key);
    if (editor) {
      props.onEditor(editor);
      return;
    }
    if (emp) show(key as ProfileTool);
  }
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target instanceof HTMLInputElement) return;
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)'),
    );
    const i = items.indexOf(event.target as HTMLElement);
    items[
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? items.length - 1
          : (i + (event.key === "ArrowUp" ? -1 : 1) + items.length) % items.length
    ]?.focus();
  }
  const labels: Record<string, string> = {
    ...actionNames,
    layout: "Sắp xếp bố cục",
    actions: "Tùy chỉnh",
    lock: emp?.accountStatus === "closed" ? "Mở khóa tài khoản" : "Khóa tài khoản",
  };
  const item = (key: string) => {
    const Icon = icons[key] ?? User;
    const children = (
      <>
        <Icon size={16} />
        <span>{labels[key]}</span>
        {nested.includes(key) && <CaretRight size={13} />}
      </>
    );
    const propsItem = {
      role: "menuitem",
      onMouseEnter: (e: MouseEvent<HTMLElement>) => submenu(key, e.currentTarget),
    };
    const disabled =
      inactive[key] || (key === "email" && !emp?.workEmail ? "Hồ sơ chưa có email công việc" : undefined);
    if (href[key])
      return (
        <a {...propsItem} key={key} href={href[key]} onClick={close}>
          {children}
        </a>
      );
    return (
      <button
        {...propsItem}
        key={key}
        type="button"
        disabled={!!disabled || props.busy || (downloading && (key === "download" || key === "template"))}
        title={disabled}
        aria-haspopup={nested.includes(key) ? "menu" : undefined}
        aria-expanded={nested.includes(key) ? sub?.id === key : undefined}
        onClick={(e) => (nested.includes(key) ? submenu(key, e.currentTarget) : choose(key))}
        onKeyDown={(e) => {
          if (nested.includes(key) && ["ArrowLeft", "ArrowRight", "Enter", " "].includes(e.key)) {
            e.preventDefault();
            submenu(key, e.currentTarget);
            requestAnimationFrame(() =>
              menu.current?.querySelector<HTMLElement>("[data-sub] :is(input,button)")?.focus(),
            );
          }
        }}
      >
        {children}
      </button>
    );
  };
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="employee-profile-more-action"
        aria-label="Mở thêm thao tác hồ sơ"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => (open ? close() : position())}
      >
        <CaretDown size={15} />
      </button>
      {pos &&
        createPortal(
          <div ref={menu} className={css.layer} onKeyDown={navigate}>
            <div
              className={css.menu}
              role="menu"
              aria-label="Tác vụ hồ sơ"
              style={{ ...pos, maxHeight: window.innerHeight - pos.top - 12 }}
              onScroll={() => expand(null)}
            >
              {groups.map((g) => (
                <div key={g[0]} role="group">
                  {g.map(item)}
                </div>
              ))}
            </div>
            {sub && (
              <div
                data-sub=""
                className={css.menu}
                role="menu"
                aria-label={labels[sub.id]}
                style={{ top: sub.top, right: sub.right }}
              >
                {sub.id === "create" && (
                  <button role="menuitem" onClick={() => choose("create")}>
                    <Briefcase size={16} />
                    Công việc từ quy trình
                  </button>
                )}
                {sub.id === "document" && (
                  <>
                    <button role="menuitem" onClick={() => choose("document")}>
                      <Paperclip size={16} />
                      Tải lên trực tiếp
                    </button>
                    <button
                      role="menuitem"
                      onClick={() => {
                        close();
                        setLibrary(true);
                      }}
                    >
                      <CloudUpload size={16} />
                      Chọn từ drive khác
                    </button>
                  </>
                )}
                {sub.id === "template" && (
                  <>
                    <input
                      type="search"
                      aria-label="Tìm biểu mẫu"
                      placeholder="Tìm biểu mẫu"
                      value={filter}
                      onChange={(e) => search(e.target.value)}
                    />
                    {templates.map(
                      (label, i) =>
                        label.toLowerCase().includes(filter.toLowerCase()) && (
                          <button role="menuitem" key={label} onClick={() => choose(i ? "summary" : "download")}>
                            <FileDownload size={16} />
                            {label} (.xlsx)
                          </button>
                        ),
                    )}
                    {!templates.some((t) => t.toLowerCase().includes(filter.toLowerCase())) && (
                      <p>Không tìm thấy biểu mẫu.</p>
                    )}
                  </>
                )}
              </div>
            )}
          </div>,
          document.body,
        )}
      {notice &&
        createPortal(
          <div className={css.toast} role="status">
            {notice}
          </div>,
          document.body,
        )}
      {library &&
        manage &&
        createPortal(
          <EmployeeDocumentDialog
            employeeId={employeeId}
            action={{ kind: "upload" }}
            onClose={() => setLibrary(false)}
            fromLibrary
          />,
          document.body,
        )}
      {tool && emp && (
        <AdminProfileTool notify={notify} key={tool} employee={emp} tool={tool} close={() => show(null)} />
      )}
    </>
  );
}
