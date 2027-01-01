"use server";

import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type { PersonCard } from "@/lib/person-card";

export async function getPersonCardAction(accountId: string): Promise<PersonCard | null> {
  try {
    const token = await getSessionAccessToken();
    if (!token) return null;
    const response = await fetch(`${getApiBaseUrl()}/employees/cards/${encodeURIComponent(accountId)}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    return response.ok ? await response.json() as PersonCard : null;
  } catch {
    return null;
  }
}
