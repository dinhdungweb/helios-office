"use server";

import { revalidatePath } from "next/cache";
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
  return read<DiscussionMessage>(`/posts/${encodeURIComponent(id)}/comments`);
}

export async function commentOnPost(id: string, html?: string, uploads?: FormData) {
  const result = await sendDiscussion("posts", id, "", html, uploads);
  if (result.ok) revalidatePath("/social");
  return result;
}
