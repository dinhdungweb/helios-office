import type { SavedDiscussionEdit, ThreadMessage } from "./discussion";

// The API returns rows oldest first. Only the top-level list runs newest first.
export function postThreads(comments: ThreadMessage[]) {
  const threads = comments.filter(comment => !comment.parentId)
    .map(root => ({ root, replies: [] as ThreadMessage[] }));
  const roots = new Map(threads.map(thread => [thread.root.id, thread]));
  for (const comment of comments) {
    if (comment.parentId) roots.get(comment.parentId)?.replies.push(comment);
  }
  return threads.reverse();
}

export function postDiscussion(comments: ThreadMessage[]) {
  const threads = postThreads(comments);
  const count = threads.reduce((total, thread) => total + 1 + thread.replies.length, 0);
  return { comments, threads, count };
}

export type PostDiscussion = ReturnType<typeof postDiscussion>;
export type PostDiscussionChange = ThreadMessage[] | SavedDiscussionEdit | null;

// A write response may update content but never the author, permissions or thread.
function withSavedEdit(row: ThreadMessage, change: SavedDiscussionEdit) {
  if (row.id !== change.id || (row.updatedAt && Date.parse(row.updatedAt) >= Date.parse(change.updatedAt))) return row;
  const { body, bodyHtml, attachments, updatedAt, editedAt } = change;
  return { ...row, body, bodyHtml, attachments, updatedAt, editedAt };
}

export function recordDiscussion(rows: ThreadMessage[], changes: ReadonlyMap<string, SavedDiscussionEdit | null>) {
  if (!changes.size) return postDiscussion(rows);
  const visible = rows.filter(row => changes.get(row.id) !== null && (!row.parentId || changes.get(row.parentId) !== null));
  return postDiscussion(visible.map(row => {
    const edit = changes.get(row.id);
    return edit ? withSavedEdit(row, edit) : row;
  }));
}

export function applyDiscussionChange(current: PostDiscussion | undefined, change: PostDiscussionChange) {
  if (!change) return current;
  if (Array.isArray(change)) return postDiscussion(change);
  if (!current) return current;
  const index = current.comments.findIndex(row => row.id === change.id);
  const previous = current.comments[index];
  if (!previous) return current;
  const saved = withSavedEdit(previous, change);
  if (saved === previous) return current;
  const comments = current.comments.slice();
  comments[index] = saved;
  return postDiscussion(comments);
}

export function commentAge(at: string, now: number) {
  const elapsed = Math.max(0, Math.floor((now - Date.parse(at)) / 1000));
  const units = [
    [31536000, "năm"], [2592000, "tháng"], [604800, "tuần"],
    [86400, "ngày"], [3600, "giờ"], [60, "phút"]
  ] as const;
  for (const [seconds, unit] of units) {
    if (elapsed >= seconds) return Math.floor(elapsed / seconds) + " " + unit + " trước";
  }
  return "vừa xong";
}
