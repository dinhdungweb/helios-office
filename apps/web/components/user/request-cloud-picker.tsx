"use client";

import { useEffect, useRef, useState } from "react";
import { requestCloudFilesAction } from "@/lib/request-actions";
import type { RequestCloudFile } from "@/lib/request-format";

export function RequestCloudPicker({ id, onSelect, onClose, disabled }: { id: string; onSelect: (file: File) => void; onClose: () => void; disabled: boolean }) {
  const [search, setSearch] = useState("");
  const [files, setFiles] = useState<RequestCloudFile[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState("");
  const searchInput = useRef<HTMLInputElement>(null);
  const download = useRef<AbortController | null>(null);

  useEffect(() => {
    searchInput.current?.focus();
    return () => download.current?.abort();
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      const result = await requestCloudFilesAction(search);
      if (!active) return;
      setFiles(result.ok ? result.data : []);
      setState(result.ok ? "ready" : "error");
    }, 200);
    return () => { active = false; window.clearTimeout(timer); };
  }, [search]);

  async function choose(file: RequestCloudFile) {
    const request = new AbortController();
    download.current = request;
    setError("");
    setPicking(true);
    try {
      const response = await fetch(`/api/requests/cloud-files/${encodeURIComponent(file.id)}`, { signal: request.signal });
      if (!response.ok) throw new Error("Không đọc được tệp đã chọn.");
      const bytes = await response.arrayBuffer();
      onSelect(new File([bytes], file.fileName, { type: file.mimeType }));
      onClose();
    } catch {
      if (!request.signal.aborted) setError("Không đọc được tệp đã chọn. Vui lòng thử lại.");
    } finally {
      if (!request.signal.aborted) setPicking(false);
    }
  }

  return (
    <section id={id} className="request-cloud-panel" aria-label="Thư viện tệp" onKeyDown={(event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    }}>
      <label className="leave-field">
        <span>Tệp đã tải lên trong Đơn từ</span>
        <input ref={searchInput} value={search} placeholder="Tìm theo tên tệp"
          onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }}
          onChange={(event) => { setState("loading"); setSearch(event.currentTarget.value); }} />
      </label>
      {state === "loading" && <p role="status">Đang tìm tệp…</p>}
      {state === "error" && <p role="alert">Không tải được thư viện.</p>}
      {state === "ready" && files.length === 0 && <p>Không tìm thấy tệp.</p>}
      {state === "ready" && files.length > 0 && (
        <ul className="leave-files">
          {files.map((file) => (
            <li key={file.id}>
              <span>{file.fileName}</span>
              <button className="secondary-button" type="button" disabled={disabled || picking} aria-label={`Thêm tệp ${file.fileName}`} onClick={() => choose(file)}>Thêm</button>
            </li>
          ))}
        </ul>
      )}
      {picking && <p role="status">Đang thêm tệp…</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
