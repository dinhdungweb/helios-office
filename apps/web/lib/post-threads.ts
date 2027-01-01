import type { PostComment } from "./post-actions";
import type { SavedPostEdit } from "./discussion";

// The API returns rows oldest first. Only the top-level list runs newest first.
export function postThreads(comments: PostComment[]) {
  const threads = comments.filter(comment => !comment.parentId)
    .map(root => ({ root, replies: [] as PostComment[] }));
  const roots = new Map(threads.map(thread => [thread.root.id, thread]));
  for (const comment of comments) {
    if (comment.parentId) roots.get(comment.parentId)?.replies.push(comment);
  }
  return threads.reverse();
}

export function postDiscussion(comments: PostComment[]) {
  const threads = postThreads(comments);
  const count = threads.reduce((total, thread) => total + 1 + thread.replies.length, 0);
  return { comments, threads, count };
}

export type PostDiscussion = ReturnType<typeof postDiscussion>;
export type PostDiscussionChange = PostComment[] | SavedPostEdit | null;

// Apply only the fields confirmed by the write. Never restore a deleted row
// or replace a newer edit with an older response.
export function applyDiscussionChange(current: PostDiscussion | undefined, change: PostDiscussionChange) {
  if (!change) return current;
  if (Array.isArray(change)) return postDiscussion(change);
  if (!current) return current;
  const index = current.comments.findIndex(row => row.id === change.id);
  const previous = current.comments[index];
  if (!previous || (previous.updatedAt && Date.parse(previous.updatedAt) >= Date.parse(change.updatedAt))) return current;
  const { body, bodyHtml, attachments, updatedAt, editedAt } = change;
  const comments = current.comments.slice();
  comments[index] = { ...previous, body, bodyHtml, attachments, updatedAt, editedAt };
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
