"use client";

import { useEffect, useLayoutEffect, useRef, useState, useTransition, type Dispatch, type SetStateAction } from "react";
import { DiscussionBody, DiscussionComposer, DiscussionList } from "@/components/discussion/discussion";
import { Button, IconButton, ModalDialog } from "@/components/ui/primitives";
import { RequestPersonAvatar } from "@/components/user/request-person-avatar";
import { DotsThree, PencilSimple, Trash } from "@/lib/icons";
import type { ThreadMessage } from "@/lib/discussion";
import { commentAge, type PostDiscussion } from "@/lib/post-threads";
import { formatDateTime } from "@/lib/request-format";
import css from "./discussion-thread.module.css";

// Trial uses a full date and time down to the second for the edited timestamp.
const editedTime = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit"
});

type Result = Promise<{ ok: true } | { ok: false; error: string }>;
type ThreadActions = {
  reply: (id: string, html?: string, files?: FormData) => Result;
  edit: (id: string, version: string, removed: string[], html?: string, files?: FormData) => Result;
  remove: (id: string, version: string) => Result;
};

function CommentTools({ actions, comment, edit }: {
  actions: ThreadActions; comment: ThreadMessage; edit: () => void;
}) {
  const tools = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [menu, setMenu] = useState(false);
  const [error, setError] = useState("");
  const [busy, startDelete] = useTransition();
  const version = useRef("");
  const popup = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const panel = popup.current;
    const anchor = tools.current;
    if (!panel || !anchor) return;
    const place = () => {
      const rect = anchor.getBoundingClientRect();
      const below = window.innerHeight - parseFloat(getComputedStyle(panel).scrollMarginBottom) - rect.bottom;
      const above = rect.top - 60;
      panel.dataset.above = String(below < panel.offsetHeight && above > below);
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [menu]);
  useEffect(() => {
    if (!menu) return;
    function outside(event: PointerEvent) {
      if (!tools.current?.contains(event.target as Node)) setMenu(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [menu]);

  function closeMenu() {
    setMenu(false);
    tools.current?.querySelector("button")?.focus();
  }
  function remove() {
    if (busy) return;
    setError("");
    startDelete(async () => {
      try {
        const result = await actions.remove(comment.id, version.current);
        if (!result.ok) return setError(result.error);
        dialog.current?.close();
      } catch {
        setError("Chưa xác nhận được kết quả xóa. Vui lòng kiểm tra lại bình luận.");
      }
    });
  }
  return (
    <div className={css.tools} ref={tools}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setMenu(false); }}
      onKeyDown={event => {
        if (menu && event.key === "Escape") {
          event.preventDefault();
          closeMenu();
        }
      }}>
      <IconButton label="Tùy chọn bình luận" aria-expanded={menu} onClick={() => setMenu(!menu)}>
        <DotsThree size={18} aria-hidden="true" />
      </IconButton>
      {menu && <div ref={popup} className={css.menu} role="group" aria-label="Tác vụ bình luận">
        {comment.canEdit && <button type="button" onClick={() => { closeMenu(); edit(); }}>
          <PencilSimple size={16} aria-hidden="true" />Sửa bình luận
        </button>}
        {comment.canDelete && <button type="button" onClick={() => {
          closeMenu();
          version.current = comment.updatedAt ?? "";
          setError("");
          dialog.current?.showModal();
        }}><Trash size={16} aria-hidden="true" />Xóa bình luận</button>}
      </div>}
      <ModalDialog ref={dialog} title="Xác nhận" className={css.confirm}
        onCloseRequest={() => { if (!busy) dialog.current?.close(); }}
        onCancel={event => { if (busy) event.preventDefault(); }}>
        <div className="account-dialog-form">
          <p>Bạn có chắc chắn muốn xóa bình luận này không?</p>
          {error && <p role="alert" className={css.error}>{error}</p>}
          <div className={css.actions}>
            <Button variant="primary" isLoading={busy} onClick={remove}>ĐỒNG Ý</Button>
            <Button disabled={busy} onClick={() => dialog.current?.close()}>HỦY BỎ</Button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}

type ActiveDraft = { id: string; mode: "reply" | "edit" } | null;
type ThreadProps = {
  actions?: ThreadActions;
  keywords: Record<string, string>;
};
type RowProps = ThreadProps & {
  comment: ThreadMessage;
  now: number;
  active: ActiveDraft;
  activate: Dispatch<SetStateAction<ActiveDraft>>;
};

function CommentRow({ keywords: context, comment, now, active, activate, actions }: RowProps) {
  // The two composers have independent contentEditable and File state. Keep both when switching targets.
  const [started, setStarted] = useState(false);
  const [snapshot, setSnapshot] = useState<ThreadMessage | null>(null);
  const composer = useRef<HTMLDivElement>(null);
  const reply = useRef<HTMLButtonElement>(null);
  const { author, id, at } = comment;
  const name = author?.fullName ?? "Nhân viên";
  const mode = active?.id === id ? active.mode : null;
  const editing = !!actions && mode === "edit";
  const replying = mode === "reply";
  const withinLimit = !comment.editableUntil || now < Date.parse(comment.editableUntil);
  const version = snapshot?.updatedAt;
  useEffect(() => {
    if (!mode) return;
    const field = composer.current?.querySelector<HTMLElement>('[role="textbox"]');
    field?.focus({ preventScroll: true });
    const el = composer.current;
    if (!el) return;
    const reveal = () => el.scrollIntoView({ block: "nearest", behavior: "instant" });
    const resize = new ResizeObserver(reveal);
    resize.observe(el);
    return () => resize.disconnect();
  }, [mode]);

  function finish(which: "reply" | "edit") {
    if (which === "reply") setStarted(false);
    else setSnapshot(null);
    activate(current => current?.id === id && current.mode === which ? null : current);
  }
  function cancel() {
    if (!mode || composer.current?.querySelector('[aria-busy="true"]')) return;
    finish(mode);
    requestAnimationFrame(() => reply.current?.focus({ preventScroll: true }));
  }
  const keywords = { ...context, "Người bình luận": name };
  return (
    <div className={css.row} data-comment-id={id}>
      <RequestPersonAvatar person={author} />
      <div className={css.content}>
        <div className={css.heading}>
          <div className={css.person}>
            <strong>{name}</strong>
            {author?.department && <span>{author.department}</span>}
          </div>
          <time className={css.meta} dateTime={at} title={formatDateTime(at)}>
            {now ? commentAge(at, now) : formatDateTime(at)}
          </time>
          {actions && withinLimit && (comment.canEdit || comment.canDelete) && comment.updatedAt &&
            <CommentTools actions={actions} comment={comment} edit={() => {
              setSnapshot(current => current ?? comment);
              activate({ id, mode: "edit" });
            }} />}
        </div>
        {!editing && <>
          <DiscussionBody message={comment} />
          <div className={css.footer}>
            {actions && <button type="button" ref={reply} className={css.action} aria-expanded={replying} onClick={() => {
              if (replying) return cancel();
              setStarted(true);
              activate({ id, mode: "reply" });
            }}>{replying ? "Hủy" : "Trả lời"}</button>}
            {comment.editedAt && <time dateTime={comment.editedAt}
              title={editedTime.format(new Date(comment.editedAt))} aria-label={"Đã sửa lúc " + formatDateTime(comment.editedAt)}>Đã sửa</time>}
          </div>
        </>}
      </div>
      {actions && started && <div ref={replying ? composer : undefined} hidden={!replying} className={css.inline}
        onKeyDown={event => { if (event.key === "Escape" && !event.defaultPrevented) cancel(); }}>
        <DiscussionComposer label={"Trả lời " + name} keywords={keywords} refreshOnSuccess={false} onSend={async (html, files) => {
          const result = await actions.reply(id, html, files);
          if (result.ok) finish("reply");
          return result;
        }} />
      </div>}
      {actions && snapshot && version && <div ref={editing ? composer : undefined} hidden={!editing} className={css.inline}
        onKeyDown={event => { if (event.key === "Escape" && !event.defaultPrevented) cancel(); }}>
        <DiscussionComposer label="Sửa bình luận" keywords={keywords} editing={snapshot} refreshOnSuccess={false}
          onSend={async (html, files, removed) => {
            const result = await actions.edit(id, version, removed, html, files);
            if (result.ok) finish("edit");
            return result;
          }} />
        <span className={css.saving} role="status">Đang lưu…</span>
        <button type="button" className={css.action} onClick={cancel}>Hủy</button>
      </div>}
    </div>
  );
}

export function DiscussionThread({ discussion, keywords, actions }: ThreadProps & { discussion: PostDiscussion }) {
  const { comments, threads } = discussion;
  const [active, activate] = useState<ActiveDraft>(null);
  // Start with a stable timestamp on both server and client. The first tick runs
  // immediately after hydration, even if the browser clock is ahead of the server.
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!comments.length) return;
    // Hide the menu at the first deadline, even on a tab that stays open.
    let next = now ? now + 60000 : 0;
    for (const comment of comments) {
      if (!comment.editableUntil) continue;
      const deadline = Date.parse(comment.editableUntil);
      if (deadline > now && deadline < next) next = deadline;
    }
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, next - Date.now()));
    return () => clearTimeout(timer);
  }, [comments, now]);
  const common = { keywords, now, active, activate, actions };
  return <DiscussionList className={css.threads}>
    {threads.map(({ root, replies }) => (
      <li key={root.id}>
        <CommentRow {...common} comment={root} />
        {replies.length > 0 && <ol className={css.replies} aria-label="Các câu trả lời">
          {replies.map(comment =>
            <li key={comment.id}><CommentRow {...common} comment={comment} /></li>
          )}
        </ol>}
      </li>
    ))}
  </DiscussionList>;
}
