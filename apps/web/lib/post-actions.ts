"use server";

import { getApiBaseUrl } from "./api-base";
import { getSessionAccessToken } from "./auth-session";
import type { DiscussionMessage } from "./discussion";
import { sendDiscussion } from "./discussion-api";

export type CompanyPost = {
  id: string;
  authorName: string;
  title: string;
  body: string;
  publishedAt: string;
  reactions: number;
  comments: number;
};

export type PostComment = DiscussionMessage & {
  parentId: string | null;
  author: (NonNullable<DiscussionMessage["author"]> & { department?: string }) | null;
  updatedAt?: string;
  editedAt?: string | null;
  editableUntil?: string | null;
  canEdit: boolean;
  canDelete: boolean;
};

async function read<T>(path: string): Promise<T[] | null> {
  const token = await getSessionAccessToken();
  if (!token) return null;
  try {
    const response = await fetch(getApiBaseUrl() + path, {
      headers: { Authorization: `Bearer ${token}` }, cache: "no-store"
    });
    const rows = response.ok ? await response.json() : null;
    return Array.isArray(rows) ? rows : null;
  } catch {
    return null;
  }
}

export async function getCompanyPosts() {
  return read<CompanyPost>("/posts");
}

export async function getPostComments(id: string) {
  if (typeof id !== "string" || !/^[\w-]+$/.test(id)) return null;
  return read<PostComment>(`/posts/${encodeURIComponent(id)}/comments`);
}

// Return the same authorized rows for both the badge and the thread in one browser round trip.
// A failed read after a committed write must only offer a read retry, never a second send.
async function withComments(postId: string, result: Awaited<ReturnType<typeof sendDiscussion>>) {
  if (!result.ok) return result;
  const comments = await getPostComments(postId).catch(() => null);
  return { ok: true as const, data: result.data, comments };
}

export async function commentOnPost(id: string, html?: string, uploads?: FormData, parentId?: string) {
  const result = await sendDiscussion("posts", id, "", html, uploads,
    parentId === undefined ? undefined : { type: "reply", parentId });
  return withComments(id, result);
}

export async function editPostComment(postId: string, id: string, updatedAt: string, removeFileIds: string[],
  html?: string, uploads?: FormData, responseMode?: "edited-row") {
  const result = await sendDiscussion("posts", id, "", html, uploads, { type: "edit", updatedAt, removeFileIds });
  if (responseMode === "edited-row" && result.ok && result.edit && result.edit.postId === postId && result.edit.id === id) {
    return { ok: true as const, edit: result.edit };
  }
  // Older tabs expect all rows and older API instances only confirm the id.
  return withComments(postId, result);
}

export async function deletePostComment(postId: string, id: string, updatedAt: string) {
  const result = await sendDiscussion("posts", id, "", undefined, undefined, { type: "delete", updatedAt });
  return withComments(postId, result);
}
