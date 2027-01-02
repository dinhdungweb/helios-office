"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { ChatCircleText, Paperclip, PaperPlaneTilt, Smiley, X } from "@/lib/icons";
import type { DiscussionContent } from "@/lib/discussion";
import { ContractDescriptionEditor } from "@/components/user/appendix-description";
import css from "./discussion.module.css";

const emojiGroups = [
  { label: "Cảm xúc", icons: "😀 😄 😅 😂 😊 😍 🥰 😉 🤔 😐 🙁 😢 😭 😮 🤩 😇 😎 🤗 😆 😌 😬 🫡 🥳 😴" },
  { label: "Cử chỉ", icons: "👍 👎 👏 🙏 👋 🤝 ✋ 👌 ✌️ 💪 🫶 🙌 🤞 👆 👇 👉" },
  { label: "Biểu tượng", icons: "❤️ 🧡 💛 💚 💙 💜 🎉 🎂 💡 📌 📎 📅 ✅ ❌ ⚠️ ⭐" }
];

function EmojiMenu({ insert }: { insert: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState(0);
  const picker = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (!picker.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  return (
    <div ref={picker} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
      onKeyDown={event => {
        if (open && event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          picker.current?.querySelector("button")?.focus();
        }
      }}>
      <button type="button" title="Biểu tượng cảm xúc" aria-label="Biểu tượng cảm xúc" aria-expanded={open}
        onClick={() => setOpen(!open)}><Smiley size={18} aria-hidden="true" /></button>
      {open && <div className={css.emoji} role="group" aria-label="Chọn biểu tượng cảm xúc">
        <div className={css.groups}>
          {emojiGroups.map(({ label, icons }, i) => (
            <button key={label} type="button" aria-pressed={group === i} title={label} aria-label={label}
              onClick={() => setGroup(i)}>{icons.split(" ")[0]}</button>
          ))}
        </div>
        {emojiGroups[group].icons.split(" ").map(icon => (
          <button type="button" key={icon} onClick={() => { insert(icon); setOpen(false); }}>{icon}</button>
        ))}
      </div>}
    </div>
  );
}

type ComposerProps = {
  keywords: Record<string, string>;
  editing?: DiscussionContent;
  label?: string;
  refreshOnSuccess?: boolean;
  onSend: (html: string | undefined, files: FormData | undefined, removed: string[]) => Promise<{ ok: true } | { ok: false; error: string }>;
};

// Hydration is the only transition. Replies mounted after a click must be ready
// on their first client render so the thread can focus them immediately.
const subscribe = () => () => {};

// Render inside a parent keyed by the record. Keep it mounted when switching tabs.
// Draft HTML and File objects never leave this instance until the author submits.
export function DiscussionComposer({ keywords, onSend, editing, label = "Nội dung thảo luận", refreshOnSuccess = true }: ComposerProps) {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const router = useRouter();
  const composer = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [html, setHtml] = useState(() => editing?.bodyHtml ??
    editing?.body.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replace(/\r?\n/g, "<br>") ?? "");
  const [removed, setRemoved] = useState<string[]>([]);
  const retained = editing?.attachments?.filter(file => !removed.includes(file.id)) ?? [];
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [pending, startSend] = useTransition();
  const sending = useRef(false);
  const empty = !html && !files.length && !retained.length;
  const sendLabel = editing ? "Cập nhật bình luận" : "Gửi thảo luận";
  useEffect(() => {
    if (!error && !files.length) return;
    // The picker returns focus to the paperclip. Wait for that scroll before revealing
    // the file or validation message above the fixed bottom navigation.
    const frame = requestAnimationFrame(() => {
      const row = composer.current?.lastElementChild;
      if (!row) return;
      const safeBottom = window.innerHeight - parseFloat(getComputedStyle(row).scrollMarginBottom);
      if (row.getBoundingClientRect().bottom > safeBottom) row.scrollIntoView({ block: "end", behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [error, files]);

  function selectFiles(selected: File[]) {
    if (!selected.length) return;
    const next = [...retained, ...files, ...selected];
    if (selected.some(file => !file.size || !/\.(pdf|docx?|xlsx?|png|jpe?g|webp)$/i.test(file.name))) {
      return setError("Chỉ nhận ảnh JPG, PNG, WebP, tệp PDF, Word hoặc Excel có nội dung.");
    }
    if (next.length > 5 || next.reduce((total, file) => total + file.size, 0) > 10 * 1024 * 1024) {
      return setError("Chọn tối đa 5 tệp với tổng dung lượng không quá 10 MB.");
    }
    setError("");
    setFiles([...files, ...selected]);
  }

  function send() {
    if (pending || sending.current || empty) return;
    sending.current = true;
    setError("");
    startSend(async () => {
      try {
        const uploads = files.length ? new FormData() : undefined;
        for (const file of files) uploads?.append("files", file);
        const result = await onSend(html || undefined, uploads, removed);
        if (!result.ok) return setError(result.error);
        // Only this composer's successful send may clear its contentEditable and attachments.
        setHtml("");
        setFiles([]);
        setRevision(value => value + 1);
        if (refreshOnSuccess) router.refresh();
      } catch {
        setError("Chưa xác nhận được kết quả gửi. Hãy kiểm tra thảo luận trước khi thử lại.");
      } finally {
        sending.current = false;
      }
    });
  }

  // A server-rendered contentEditable accepts keystrokes before React can own
  // the draft. A non-interactive placeholder also protects the file picker.
  if (!ready) return <div className={css.loading} role="status" aria-label="Đang tải ô thảo luận" />;

  return (
    <div ref={composer} className={css.composer} aria-busy={pending} inert={pending} onKeyDown={event => {
      if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing
        && (event.target as HTMLElement).isContentEditable) {
        event.preventDefault();
        send();
      }
    }}>
      <ContractDescriptionEditor key={revision} className={css.editor} collapseOnEscape
        keywords={keywords} initialHtml={editing?.bodyHtml} initialText={editing?.body}
        onChange={value => { setHtml(value); setError(""); }}
        inline={{
          className: css.controls, label, placeholder: "Viết thảo luận...", toolbarLabel: "Định dạng thảo luận",
          attachment: (
            <button type="button" title="Đính kèm tệp" aria-label="Đính kèm tệp" onClick={() => input.current?.click()}>
              <Paperclip size={18} aria-hidden="true" />
            </button>
          ),
          InsertMenu: EmojiMenu,
          submit: (
            <button type="button" className={css.send} aria-label={sendLabel} title={sendLabel + " (Ctrl/⌘ + Enter)"}
              onClick={send} disabled={pending || empty}>
              <PaperPlaneTilt size={18} aria-hidden="true" />
            </button>
          )
        }}
      />
      <input hidden ref={input} type="file" multiple aria-label="Tệp thảo luận" accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.webp"
        onChange={event => { selectFiles(Array.from(event.target.files ?? [])); event.target.value = ""; }} />
      {(files.length > 0 || retained.length > 0) && <ul className={css.files} aria-label="Tệp sắp gửi">
        {retained.map(file => (
          <li key={file.id}>
            <Paperclip size={15} aria-hidden="true" />
            <span>{file.fileName} ({Math.ceil(file.size / 1024)} KB)</span>
            <button type="button" aria-label={"Bỏ tệp " + file.fileName} className="icon-button"
              onClick={() => { setRemoved([...removed, file.id]); setError(""); }}><X size={15} /></button>
          </li>
        ))}
        {files.map((file, i) => (
          <li key={i}>
            <Paperclip size={15} aria-hidden="true" />
            <span>{file.name} ({Math.ceil(file.size / 1024)} KB)</span>
            <button type="button" aria-label={"Bỏ tệp " + file.name} className="icon-button"
              onClick={() => { setFiles(files.filter((_, index) => index !== i)); setError(""); }}><X size={15} /></button>
          </li>
        ))}
      </ul>}
      {error && <p role="alert" className={css.error}>{error}</p>}
    </div>
  );
}

export function DiscussionBody({ message: { body, bodyHtml, attachments } }: { message: DiscussionContent }) {
  return <>
    {/* Only server-sanitized markup is HTML. Historical plain text remains literal. */}
    {bodyHtml ? <div className={css.message} dangerouslySetInnerHTML={{ __html: bodyHtml }} /> :
      body && <div className={css.message}>{body}</div>}
    {attachments?.map(file => (
      <a key={file.id} className={css.download} href={"/api/files/" + encodeURIComponent(file.id) + "?download=1"}>
        <Paperclip size={14} aria-hidden="true" />{file.fileName}
      </a>
    ))}
  </>;
}

export function DiscussionList({ children, className }: { children: React.ReactNode[]; className: string }) {
  if (!children.length) return (
    <div className={css.empty}><ChatCircleText size={32} aria-hidden="true" />Không có thảo luận nào</div>
  );
  return <ol className={className} aria-label="Danh sách thảo luận">{children}</ol>;
}
