"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { CaretRight, CloudUpload, UploadSimple, X } from "@/lib/icons";
import { uploadMyDocument } from "@/lib/employee-profile-actions";
import { RequestCloudPicker } from "./request-cloud-picker";
import css from "./personal-profile.module.css";

export function PersonalUpload({ employeeId }: { employeeId: string }) {
  const router = useRouter();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [position, setPosition] = useState<{ top: number; right: number }>();
  const [mode, setMode] = useState<"menu" | "drives" | "files">("menu");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  function close() {
    setPosition(undefined);
    trigger.current?.focus();
  }
  useEffect(() => {
    if (!position) return;
    const dismiss = (event: PointerEvent) => {
      if (!panel.current?.contains(event.target as Node) && !trigger.current?.contains(event.target as Node))
        setPosition(undefined);
    };
    const reset = () => setPosition(undefined);
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    window.addEventListener("resize", reset);
    panel.current?.querySelector("button")?.focus();
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("resize", reset);
    };
  }, [position]);
  async function upload(files: File[]) {
    close();
    if (!files.length) return;
    setBusy(true);
    setMessage("");
    let sent = 0;
    const failed: string[] = [];
    for (const f of files) {
      if (!f.size || f.size > 5 * 1024 * 1024) {
        failed.push(f.name + " (tối đa 5 MB)");
        continue;
      }
      const body = new FormData();
      body.append("file", f);
      try {
        const error = await uploadMyDocument(employeeId, body);
        if (error) failed.push(f.name + " – " + error);
        else sent++;
      } catch {
        failed.push(f.name);
      }
    }
    setMessage(
      "Đã tải lên " +
        sent +
        "/" +
        files.length +
        " tài liệu." +
        (failed.length ? " Không tải được " + failed.join(", ") : ""),
    );
    setBusy(false);
    if (sent) router.refresh();
  }
  return (
    <>
      <button
        type="button"
        title="Thêm tài liệu"
        disabled={busy}
        ref={trigger}
        aria-expanded={!!position}
        aria-controls={position ? "profile-upload-panel" : undefined}
        onClick={(event) => {
          if (position) return close();
          const box = event.currentTarget.getBoundingClientRect();
          setMode("menu");
          setMessage("");
          setPosition({
            top: box.bottom + 6,
            right: Math.max(8, Math.min(window.innerWidth - 258, window.innerWidth - box.right)),
          });
        }}
      >
        <CloudUpload size={16} />
        {busy ? "Đang tải…" : "Tải lên"}
      </button>
      <input
        type="file"
        multiple
        hidden
        ref={file}
        aria-label="Tài liệu cá nhân"
        onChange={(e) => {
          void upload(Array.from(e.currentTarget.files ?? []));
          e.currentTarget.value = "";
        }}
      />
      {position &&
        createPortal(
          <div ref={panel} className={css.upload} style={position} id="profile-upload-panel">
            {mode === "files" ? (
              <RequestCloudPicker
                id="my-files"
                disabled={busy}
                onSelect={(f) => void upload([f])}
                onClose={close}
              />
            ) : mode === "drives" ? (
              <>
                <button type="button" onClick={() => setMode("menu")}>
                  ‹ Quay lại
                </button>
                {["Google Drive", "Dropbox", "OneDrive"].map((d) => (
                  <button key={d} disabled title="Chưa kết nối">
                    {d}
                    <small>Chưa kết nối</small>
                  </button>
                ))}
                <button type="button" onClick={() => setMode("files")}>
                  HOffice <CaretRight size={14} />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    close();
                    file.current?.click();
                  }}
                >
                  <UploadSimple size={16} />
                  Tải lên trực tiếp
                </button>
                <button type="button" onClick={() => setMode("drives")}>
                  <CloudUpload size={16} />
                  Chọn từ drive khác
                  <CaretRight size={14} />
                </button>
              </>
            )}
          </div>,
          document.body,
        )}
      {message &&
        createPortal(
          <div role="status" className={css.toast}>
            {message}
            <button aria-label="Đóng thông báo" onClick={() => setMessage("")}>
              <X size={16} />
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}
