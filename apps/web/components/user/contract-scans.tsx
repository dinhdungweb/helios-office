"use client";

import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ModalDialog, FormInput } from "@/components/ui/primitives";
import {
  CaretDown,
  CaretRight,
  CloudUpload,
  DotsThree,
  MagnifyingGlass,
  FileDownload,
  FileImport,
  FileText,
  Paperclip,
  PaperPlaneTilt,
  PencilSimple,
  SquaresFour,
  Trash,
  UploadSimple,
  X,
} from "@/lib/icons";
import { changeContractScanAction, deleteContractScanAction } from "@/lib/contract-actions";
import { scanTypes, scanError, uploadScans } from "@/lib/contract-scans";
import type { ContractDetail } from "@/lib/contracts";
import { RequestCloudPicker } from "./request-cloud-picker";
import css from "./contract-scans.module.css";

type Attachment = ContractDetail["files"][number];
type Point = { left: number; top: number };
const baseName = (f: Attachment) => f.fileName.replace(/\.[^.]+$/, "");
const scanUrl = (id: string, files: Attachment[], inline = false) =>
  "/api/contract-scans/" +
  encodeURIComponent(id) +
  "?ids=" +
  files.map((f) => encodeURIComponent(f.id)).join(",") +
  (inline ? "&inline=1" : "");
function metadata(file: Attachment) {
  const n = file.size;
  const amount = n >= 1048576 ? n / 1048576 : n / 1024;
  const date = new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(file.createdAt));
  return Number(amount.toFixed(2)) + (n >= 1048576 ? " MB" : " KB") + "  •  " + date;
}
function point(x: number, y: number, w: number, h: number) {
  return { left: Math.max(4, Math.min(x, innerWidth - w - 4)), top: Math.max(4, Math.min(y, innerHeight - h - 4)) };
}
function beside(el: HTMLElement, w: number, h: number) {
  const r = el.getBoundingClientRect();
  const nested = el.closest("details,[role=menu]");
  return nested
    ? point(r.right + w < innerWidth - 4 ? r.right : r.left - w, r.top - 12, w, h)
    : point(r.right - w, r.bottom + 4, w, h);
}

function useDismiss(open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    function outside(e: Event) {
      if (!(e.target as Element)?.closest?.("[data-scan-menu]")) close();
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") close();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", outside, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", outside, true);
    };
  }, [open, close]);
}

export function ContractFileMenu({ id, onDone }: { id: string; onDone?: () => void }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [pos, show] = useState<Point | null>(null);
  const [drive, openDrive] = useState<Point | null>(null);
  const [cloud, setCloud] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const close = useCallback(() => {
    show(null);
    openDrive(null);
    setCloud(false);
  }, []);
  useDismiss(!!pos, close);
  useEffect(() => {
    if (!pos) return;
    const button = trigger.current;
    const parent = button?.closest("details,[role=menu]");
    function leave(event: Event) {
      const el = event.target as Element;
      if (el.closest("a,button,summary") && !button?.contains(el)) close();
    }
    parent?.addEventListener("pointerover", leave);
    return () => parent?.removeEventListener("pointerover", leave);
  }, [pos, close]);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => {
      setMessage("");
      onDone?.();
    }, 3500);
    return () => clearTimeout(timer);
  }, [message, onDone]);
  function expose() {
    if (trigger.current && !busy) show(beside(trigger.current, 240, 100));
  }
  async function attach(files: File[]) {
    if (!files.length) return;
    close();
    const parent = trigger.current?.closest("details");
    if (parent) parent.open = false;
    setBusy(true);
    const failed = await uploadScans(id, files);
    setBusy(false);
    if (failed.length) window.alert(failed.join("\n"));
    else setMessage("Upload thành công");
    router.refresh();
  }
  return (
    <>
      <button
        className={"admin-account-action-button " + css.trigger}
        ref={trigger}
        type="button"
        data-scan-menu
        aria-haspopup="menu"
        aria-expanded={!!pos}
        disabled={busy}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse" && e.currentTarget.closest("details,[role=menu]")) expose();
        }}
        onClick={expose}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight" || e.key === "ArrowDown") {
            e.preventDefault();
            expose();
          }
        }}
      >
        <CloudUpload size={16} />
        Thêm tài liệu
        <CaretRight size={13} />
      </button>
      <input
        ref={input}
        type="file"
        hidden
        multiple
        accept={scanTypes}
        onChange={(e) => {
          void attach(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      {(message || busy) &&
        createPortal(
          <div role="status" className={css.toast}>
            {busy ? "Đang tải lên…" : message}
          </div>,
          document.body,
        )}
      {pos &&
        createPortal(
          <div
            className={css.menu}
            data-scan-menu
            data-contract-menu
            role="menu"
            aria-label="Thêm tài liệu"
            style={pos}
          >
            <button type="button" onPointerEnter={() => openDrive(null)} onClick={() => input.current?.click()}>
              <UploadSimple size={16} />
              Tải lên trực tiếp
            </button>
            <button
              type="button"
              onPointerEnter={(e) => openDrive(beside(e.currentTarget, 224, 240))}
              onClick={(e) => openDrive(beside(e.currentTarget, 224, 240))}
            >
              <CloudUpload size={16} />
              Chọn từ drive khác
              <CaretRight size={13} />
            </button>
            {drive && (
              <div className={css.menu + " " + css.drive} style={drive}>
                {["Google Drive", "Dropbox", "One Drive"].map((label) => (
                  <button key={label} type="button" disabled title="Chưa kết nối">
                    <CloudUpload size={18} />
                    {label}
                  </button>
                ))}
                <button type="button" onClick={() => setCloud(true)}>
                  <FileText size={18} />
                  Helios
                </button>
              </div>
            )}
            {cloud && (
              <div className={css.cloud}>
                <RequestCloudPicker
                  id={"scan-cloud-" + id}
                  onSelect={(file) => void attach([file])}
                  onClose={close}
                  disabled={busy}
                />
              </div>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}

function ScanDialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    el?.querySelector("input")?.select();
    return () => el?.close();
  }, []);
  return createPortal(
    <ModalDialog title={title} className={css.dialog} ref={ref} onCancel={close} onCloseRequest={close}>
      {children}
    </ModalDialog>,
    document.body,
  );
}

function Thumbnail({ id, file }: { id: string; file: Attachment }) {
  return (
    <span className={css.thumb}>
      {file.mimeType.startsWith("image/") ? (
        <Image unoptimized width={52} height={52} alt="" loading="lazy" src={scanUrl(id, [file], true)} />
      ) : (
        <FileText weight="duotone" size={32} />
      )}
    </span>
  );
}
function Viewer({
  id,
  files,
  initial,
  close,
}: {
  id: string;
  files: Attachment[];
  initial: Attachment;
  close: () => void;
}) {
  const [file, view] = useState<Attachment | null>(initial);
  const frame = useRef<HTMLIFrameElement>(null);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  const url = file ? scanUrl(id, [file], true) : "";
  return createPortal(
    <dialog className={css.viewer} aria-label="Xem tài liệu" onCancel={close} ref={ref}>
      <header>
        <strong>Helios</strong>
        <span>{file?.fileName ?? "Tất cả ảnh, tài liệu"}</span>
        {file && (
          <>
            <a href={scanUrl(id, [file])} download aria-label="Tải xuống" title="Tải xuống">
              <FileDownload size={20} />
            </a>
            <button title="Tất cả ảnh, tài liệu" onClick={() => view(null)}>
              <SquaresFour size={20} />
            </button>
            <button
              title="In"
              onClick={() => {
                if (frame.current) frame.current.contentWindow?.print();
                else window.print();
              }}
            >
              In
            </button>
          </>
        )}
        <button title="Đóng" onClick={close}>
          <X size={20} />
        </button>
      </header>
      {!file ? (
        <div className={css.grid}>
          {files.map((f) => (
            <button key={f.id} onClick={() => view(f)}>
              <Thumbnail id={id} file={f} />
              {baseName(f)}
            </button>
          ))}
        </div>
      ) : file.mimeType === "application/pdf" ? (
        <iframe key={url} title={file.fileName} ref={frame} src={url} />
      ) : (
        <Image unoptimized width={1200} height={900} src={url} alt={file.fileName} />
      )}
    </dialog>,
    document.body,
  );
}

function OfficeActions({ compact = false }: { compact?: boolean }) {
  return (
    <>
      {["Tạo văn bản đi", "Tạo văn bản đến", "Tạo văn bản nội bộ", "Chuyển văn thư"].map((label, i) => {
        const Icon = [PaperPlaneTilt, FileImport, FileText, Paperclip][i];
        return (
          <button key={label} title={label + " – Chưa kết nối văn thư"} disabled aria-label={label}>
            <Icon size={16} />
            {!compact && label}
          </button>
        );
      })}
    </>
  );
}
function EmptyAttachments() {
  return (
    <div className={css.empty}>
      <span aria-hidden>
        <FileText size={29} weight="duotone" />
      </span>
      Bạn không có file đính kèm nào
    </div>
  );
}

export function ContractScanPanel({ contract }: { contract: ContractDetail }) {
  const { files, id, permissions } = contract;
  const scans = files.filter((f) => f.purpose === "contract_scan");
  const manage = permissions.canManage;
  const [selected, select] = useState<string[]>([]);
  const chosen = scans.filter((f) => selected.includes(f.id));
  const [menu, setMenu] = useState<(Point & { file?: Attachment }) | null>(null);
  const [view, setView] = useState<Attachment | null>(null);
  const [dialog, setDialog] = useState<{ rename: Attachment } | { remove: Attachment[] } | null>(null);
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const replace = useRef<HTMLInputElement>(null);
  const target = useRef<Attachment | null>(null);
  const router = useRouter();
  useDismiss(!!menu, () => setMenu(null));
  function mutate(action: () => Promise<string>) {
    setMenu(null);
    setError("");
    start(async () => {
      try {
        const problem = await action();
        setError(problem);
        if (!problem) {
          setDialog(null);
          select([]);
        }
        router.refresh();
      } catch {
        setError("Không xác nhận được kết quả. Hãy tải lại trang.");
      }
    });
  }
  function update(f: Attachment, value: FormData | string) {
    mutate(async () => {
      const r = await changeContractScanAction(id, f.id, value);
      return r.ok ? "" : r.error;
    });
  }
  function openMenu(f: Attachment, x: number, y: number) {
    const height = manage ? 368 : 100;
    const left = x + 245 > innerWidth ? x - 245 : x + 5;
    const top = y + height + 5 > innerHeight ? y - height - 5 : y + 5;
    setMenu({ ...point(left, top, 240, height), file: f });
    setError("");
  }
  function confirmRemove(list: Attachment[]) {
    setDialog({ remove: list });
    setError("");
    setMenu(null);
  }
  const current = menu?.file;
  const oversized = chosen.length > 50 || chosen.reduce((n, f) => n + f.size, 0) > 40 * 1024 * 1024;
  return (
    <section
      aria-labelledby="contract-files-title"
      className={"admin-account-detail-panel personnel-contract-detail-panel " + css.panel}
      aria-busy={busy}
    >
      <header className="admin-account-detail-panel-header">
        <h2 id="contract-files-title">Đính kèm{files.length ? " (" + files.length + ")" : ""}</h2>
      </header>
      {error && !dialog && (
        <p role="alert" className="account-dialog-error">
          {error}
        </p>
      )}
      {chosen.length > 0 && (
        <div className={css.tools}>
          {oversized ? (
            <span>Chọn tối đa 50 tệp, 40 MB</span>
          ) : (
            <a title="Tải xuống" download href={scanUrl(id, chosen)}>
              <FileDownload size={16} />
            </a>
          )}
          {manage && <OfficeActions compact />}
          {manage && (
            <button
              aria-label="Thao tác với tệp đã chọn"
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                setMenu(point(r.right - 240, r.bottom, 240, 62));
              }}
            >
              <CaretDown size={16} />
            </button>
          )}
        </div>
      )}
      {!files.length ? (
        <EmptyAttachments />
      ) : (
        <ul className={css.list}>
          {files.map((f) => {
            if (f.purpose !== "contract_scan")
              return (
                <li key={f.id}>
                  <FileText size={22} />
                  <a href={"/api/files/" + encodeURIComponent(f.id)}>{f.fileName}</a>
                  <small>{metadata(f)}</small>
                </li>
              );
            const author = f.uploadedBy?.displayName;
            return (
              <li
                key={f.id}
                onContextMenu={(e) => {
                  e.preventDefault();
                  openMenu(f, e.clientX, e.clientY);
                }}
              >
                <label>
                  <Thumbnail id={id} file={f} />
                  <input
                    type="checkbox"
                    aria-label={"Chọn " + f.fileName}
                    checked={selected.includes(f.id)}
                    onChange={() =>
                      select((prev) => (prev.includes(f.id) ? prev.filter((key) => key !== f.id) : [...prev, f.id]))
                    }
                  />
                </label>
                <button type="button" className={css.name} title={f.fileName} onClick={() => setView(f)}>
                  <span>{baseName(f)}</span>
                  <small>{metadata(f)}</small>
                </button>
                <button
                  className={css.more}
                  title={"Thao tác " + f.fileName}
                  onClick={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    openMenu(f, r.left, r.bottom);
                  }}
                >
                  <DotsThree size={18} />
                </button>
                <span className={css.avatar} title={"Người tạo" + (author ? " – " + author : "")}>
                  {author?.trim().split(/\s+/).at(-1)?.[0]?.toUpperCase() || "–"}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {menu &&
        createPortal(
          <div
            role="menu"
            aria-label="Thao tác tệp"
            data-can-edit={!!current && manage}
            data-scan-menu
            className={css.menu}
            style={{ left: menu.left, top: menu.top }}
          >
            {current && (
              <>
                <a download href={scanUrl(id, [current])} onClick={() => setMenu(null)}>
                  <FileDownload size={16} />
                  Tải xuống
                </a>
                <button
                  onClick={() => {
                    setMenu(null);
                    setView(current);
                  }}
                >
                  <MagnifyingGlass size={16} />
                  Xem
                </button>
                {manage && (
                  <>
                    <OfficeActions />
                    <button
                      disabled={busy}
                      onClick={() => {
                        target.current = current;
                        setMenu(null);
                        replace.current?.click();
                      }}
                    >
                      <UploadSimple size={16} />
                      Cập nhật lại
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => {
                        setMenu(null);
                        setName(baseName(current));
                        setDialog({ rename: current });
                      }}
                    >
                      <PencilSimple size={16} />
                      Đổi tên
                    </button>
                  </>
                )}
              </>
            )}
            {manage && (
              <button disabled={busy} onClick={() => confirmRemove(current ? [current] : chosen)}>
                <Trash size={16} />
                Xóa
              </button>
            )}
          </div>,
          document.body,
        )}
      {manage && (
        <input
          hidden
          ref={replace}
          type="file"
          accept={scanTypes}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file || !target.current) return;
            const problem = scanError(file);
            if (problem) return setError(problem);
            const body = new FormData();
            body.append("file", file);
            update(target.current, body);
          }}
        />
      )}
      {view && <Viewer id={id} initial={view} files={scans} close={() => setView(null)} />}
      {dialog && manage && (
        <ScanDialog
          title={"rename" in dialog ? "Đổi tên file" : "Xóa file"}
          close={() => {
            setDialog(null);
            setError("");
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (busy) return;
              if ("rename" in dialog) return update(dialog.rename, name);
              mutate(async () => {
                const failures: string[] = [];
                for (const file of dialog.remove) {
                  const r = await deleteContractScanAction(file.id);
                  if (!r.ok) failures.push(file.fileName + " – " + r.error);
                }
                return failures.join(" ");
              });
            }}
          >
            <div>
              {"rename" in dialog ? (
                <FormInput
                  aria-label="Tên file"
                  autoFocus
                  required
                  maxLength={254}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              ) : (
                <p>Bạn có chắc chắn muốn xóa {dialog.remove.map((f) => f.fileName).join(", ")}?</p>
              )}
              {error && (
                <p role="alert" className="account-dialog-error">
                  {error}
                </p>
              )}
            </div>
            <footer>
              <button
                type="button"
                className="secondary-button"
                onClick={() => {
                  setDialog(null);
                  setError("");
                }}
              >
                HỦY BỎ
              </button>
              <button className="primary-button" disabled={busy || ("rename" in dialog && !name.trim())}>
                {"rename" in dialog ? "CẬP NHẬT" : "ĐỒNG Ý"}
              </button>
            </footer>
          </form>
        </ScanDialog>
      )}
    </section>
  );
}
