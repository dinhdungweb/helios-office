import type { PostComment } from "./post-actions";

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
