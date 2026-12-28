"use server";
import { revalidatePath } from "next/cache";
import { getSessionAccessToken } from "./auth-session";
import { getApiBaseUrl } from "./api-base";
import { getCurrentSessionUserOrSignOut } from "./auth-user";
import type { AssignmentConfig, AssignmentFile, AssignmentOptions, AssignmentSaved } from "./assignment-plan";
async function call<T>(path: string, body?: unknown, method?: "POST" | "DELETE"): Promise<T> {
  const token = await getSessionAccessToken();
  if (!token) throw new Error("Phiên đăng nhập đã hết hạn.");
  const response = await fetch(`${getApiBaseUrl()}${path}`, { method: method ?? (body ? "POST" : "GET"), headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}), cache: "no-store" });
  if (!response.ok) { const data = await response.json().catch(() => null); throw new Error(response.status === 403 ? "Bạn không có quyền phân ca." : (Array.isArray(data?.message) ? data.message.join(". ") : data?.message) || "Không xử lý được phân ca."); }
  return response.json();
}
export async function assignmentOptionsAction() { return call<AssignmentOptions>("/shift-assignment-plans/options"); }
export async function assignmentFindAction(id: string) { return call<AssignmentSaved>(`/shift-assignment-plans/${encodeURIComponent(id)}`); }
export async function assignmentFilesAction() { try { return { ok: true as const, files: await call<AssignmentFile[]>("/shift-assignment-plans/files") }; } catch (e) { return { ok: false as const, error: e instanceof Error ? e.message : "Không tải được thư viện." }; } }
export async function saveAssignmentPlanAction(title: string, config: AssignmentConfig, id?: string, updatedAt?: string, extra: { source?: "import"; openedFileIds?: string[] } = {}) {
  try { const result = await call<{ id: string; from: string }>("/shift-assignment-plans", { title, config, ...(id ? { id, updatedAt } : {}), ...extra }); revalidatePath("/user/attendance/shift-schedule"); revalidatePath("/user/attendance/shift-schedule/plans"); revalidatePath("/user/attendance/timesheet"); return { ok: true as const, data: result }; }
  catch (e) { return { ok: false as const, error: e instanceof Error ? e.message : "Không lưu được phân ca." }; }
}
export async function uploadAssignmentFileAction(data: FormData) {
  try {
    const file = data.get("file");
    if (!(file instanceof File) || file.size < 1 || file.size > 10 * 1024 * 1024) throw new Error("Tệp phải có dung lượng từ 1 byte đến 10 MB.");
    const user = await getCurrentSessionUserOrSignOut();
    if (!user?.account?.id) throw new Error("Phiên đăng nhập đã hết hạn.");
    const upload = await call<{ file: AssignmentFile; uploadUrl: string; headers: Record<string, string> }>("/files/presign", { fileName: file.name, mimeType: file.type || "application/octet-stream", size: file.size, purpose: "shift_plan_attachment", ownerId: user.account.id });
    const stored = await fetch(upload.uploadUrl, { method: "PUT", headers: upload.headers, body: Buffer.from(await file.arrayBuffer()) });
    if (!stored.ok) throw new Error("Không lưu được tệp vào kho lưu trữ.");
    const completed = await call<AssignmentFile>(`/files/${upload.file.id}/complete`, {});
    return { ok: true as const, file: completed };
  } catch(e) { return { ok: false as const, error: e instanceof Error ? e.message : "Không tải lên được tệp." }; }
}


export async function assignmentApproveAction(id: string, updatedAt: string, note?: string) {
  try {
    await call(`/shift-assignment-plans/${encodeURIComponent(id)}/approve`, { updatedAt, note });
    revalidatePath("/user/attendance/shift-schedule");
    revalidatePath("/user/attendance/shift-schedule/plans");
    revalidatePath(`/user/attendance/shift-schedule/plans/${id}`);
    revalidatePath("/user/attendance/timesheet");
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Chưa duyệt được phiếu." };
  }
}

export async function assignmentWithdrawAction(id: string, updatedAt: string) {
  try {
    await call(`/shift-assignment-plans/${encodeURIComponent(id)}/withdraw`, { updatedAt });
    revalidatePath("/user/attendance/shift-schedule");
    revalidatePath("/user/attendance/shift-schedule/plans");
    revalidatePath(`/user/attendance/shift-schedule/plans/${id}`);
    revalidatePath("/user/attendance/timesheet");
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Chưa hoàn duyệt được phiếu." };
  }
}

export async function addAssignmentFilesAction(id: string, fileIds: string[]) {
  try {
    await call(`/shift-assignment-plans/${encodeURIComponent(id)}/files`, { fileIds });
    revalidatePath("/user/attendance/shift-schedule/plans");
    revalidatePath(`/user/attendance/shift-schedule/plans/${id}`);
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Chưa thêm được tài liệu." };
  }
}

export async function assignmentDeleteAction(id: string, updatedAt: string) {
  try {
    await call(`/shift-assignment-plans/${encodeURIComponent(id)}`, { updatedAt }, "DELETE");
    revalidatePath("/user/attendance/shift-schedule");
    revalidatePath("/user/attendance/shift-schedule/plans");
    revalidatePath(`/user/attendance/shift-schedule/plans/${id}`);
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Chưa xóa được phiếu." };
  }
}

export async function assignmentHistoryAction(id: string) {
  return call<import("./shift-planning").PlanHistoryEntry[]>(`/shift-assignment-plans/${encodeURIComponent(id)}/history`);
}
