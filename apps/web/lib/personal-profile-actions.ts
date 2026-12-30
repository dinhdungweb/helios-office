"use server";
import { profileData } from "@/components/user/profile-data";

export type ProfileHistory = {
  count: number;
  pageSize: number;
  items: {
    id: string;
    name: string;
    status: string;
    createdAt: string;
    decidedAt: string | null;
    step?: string;
    approvers: string[];
    change: {
      label: string;
      before?: string | null;
      proposed?: string | null;
      reason?: string;
      restricted?: boolean;
    };
  }[];
};

export async function profileHistory(page: number, pending: boolean) {
  const params = new URLSearchParams({ page: String(page), ...(pending ? { status: "pending" } : {}) });
  return profileData<ProfileHistory>("/employees/me/change-requests?" + params);
}

export type BoardIndicators = {
  boardId: string | null;
  boards: { id: string; name: string }[];
  metrics: {
    name: string;
    unit: string;
    detailUnit: string;
    monthly: boolean;
    total: number;
    average: number;
    items: { date: string; value: number | string }[];
  }[];
};

export async function boardIndicators(id?: string, employeeId?: string) {
  if (employeeId !== undefined && !/^[\w-]{1,128}$/.test(employeeId)) return { error: "Hồ sơ không hợp lệ." };
  if (id !== undefined && !/^[\da-f-]{36}$/i.test(id)) return { error: "Bảng công không hợp lệ." };
  const path = "/employees/" + (employeeId ?? "me") + "/attendance-indicators";
  return profileData<BoardIndicators>(id ? path + "?" + new URLSearchParams({ boardId: id }) : path);
}
