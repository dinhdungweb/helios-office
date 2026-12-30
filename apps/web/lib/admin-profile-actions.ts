"use server";
import { getSessionAccessToken } from "@/lib/auth-session";
import { getApiBaseUrl } from "@/lib/api-base";
import { revalidatePath } from "next/cache";
import { activateAccount, closeAccount } from "./account-access-api";
import { getCurrentSessionUser } from "./auth-user";
import { getEmployeeForEdit } from "./employee-directory-api";
import { getEmployeeEditOptions } from "./employee-profile-api";
import { getEmployeeDisciplines } from "./employee-disciplines-api";
import { getReceiptsAction } from "./personnel-category-actions";
import { updateEmployeeDirectoryAction } from "./employee-directory-actions";
import { searchWorkflowOptions, createWorkflowRun } from "./workflow-actions";

async function editable(id: string) {
  if (typeof id !== "string" || !/^[\w-]{1,128}$/.test(id)) throw Error();
  const emp = await getEmployeeForEdit(id);
  if (emp.id !== id || emp.profileData == null) throw Error();
  return emp;
}

export async function loadAdminTool(id: string, tool: "receipt" | "related" | "discipline" | "create") {
  try {
    const emp = await editable(id);
    const profile = emp.profileData ?? {};
    if (tool === "receipt") {
      const receipts = await getReceiptsAction();
      if (!receipts.ok) return { kind: "error", error: receipts.error } as const;
      const employee = {
        id,
        profileData: Object.fromEntries(Object.entries(profile).filter(([key]) => key.startsWith("onboarding"))),
        documents: emp.documents?.filter(
          (d) => d.fieldName?.startsWith("onboardingFile") || d.receiptFields?.length,
        ),
      };
      return { kind: "receipt", employee, receipts } as const;
    }
    if (tool === "discipline") {
      const result = await getEmployeeDisciplines(id);
      if (!result?.ok || !result.data.permissions.canAdd)
        return {
          kind: "error",
          error: result && !result.ok ? result.error : "Bạn không có quyền thêm kỷ luật.",
        } as const;
      if (!result.data.permissions.canSetCompensation)
        return { kind: "error", error: "Bạn cần quyền quản lý lương để ghi số tiền phạt." } as const;
      if (!result.data.penalties.length)
        return { kind: "error", error: "Danh mục chưa có hình thức kỷ luật đang hoạt động." } as const;
      return { kind: "discipline", data: { ...result.data, entries: [] as typeof result.data.entries } } as const;
    }
    if (tool === "related") {
      const { managers } = await getEmployeeEditOptions(emp);
      return { kind: "related", profile: { relatedObjects: profile.relatedObjects }, managers } as const;
    }
    if (tool === "create") {
      const result = await searchWorkflowOptions("template", "");
      if (!result.ok) return { kind: "error", error: result.error } as const;
      if (!result.data.length)
        return { kind: "error", error: "Chưa có quy trình đang hoạt động để tạo công việc." } as const;
      return { kind: "create", templates: result.data } as const;
    }
  } catch {}
  return { kind: "error", error: "Không thể mở thao tác này. Hãy kiểm tra quyền quản lý hồ sơ." } as const;
}

export async function changeProfileAccount(id: string, accountId: string, action: "close" | "activate") {
  try {
    const account = (await getCurrentSessionUser())?.account;
    if (
      !account ||
      account.accountStatus !== "active" ||
      account.id === accountId ||
      (account.adminRole !== "system_admin" && !account.effectivePermissionKeys.includes("system.accounts.manage"))
    )
      return { error: "Bạn không có quyền thay đổi tài khoản này." };
    const emp = await editable(id);
    if (
      !accountId ||
      emp.accountId !== accountId ||
      emp.accountRole === "system_admin" ||
      !(
        (action === "close" && emp.accountStatus === "active") ||
        (action === "activate" && emp.accountStatus === "closed")
      )
    )
      return { error: "Tài khoản đã thay đổi hoặc không thể thao tác. Vui lòng tải lại hồ sơ." };
    if (action === "activate") await activateAccount(accountId);
    else await closeAccount(accountId);
    revalidatePath("/user");
    return { error: "" };
  } catch {
    return { error: "Không thể thay đổi trạng thái tài khoản. Vui lòng kiểm tra lại quyền truy cập." };
  }
}
export async function createProfileTask(id: string, templateId: string, title: string) {
  let created = "";
  try {
    const emp = await editable(id);
    const existing = emp.profileData?.relatedObjects;
    if (!title.trim() || !templateId || (existing != null && !Array.isArray(existing)))
      return { error: "Kiểm tra tên công việc và các liên kết trên hồ sơ." };
    const result = await createWorkflowRun({ templateId, title: title.trim(), followerIds: [], formValues: {} });
    if (!result.ok) return { error: result.error };
    created = result.data.code || result.data.id;
    const targetId = result.data.tasks[0]?.id;
    if (!targetId) throw Error();
    const current = (await editable(id)).profileData?.relatedObjects;
    if (JSON.stringify(current) !== JSON.stringify(existing)) throw Error();
    const form = new FormData();
    form.set("employeeId", id);
    form.set(
      "profileChanges",
      JSON.stringify({
        relatedObjects: [...(Array.isArray(existing) ? existing : []), { kind: "task", targetId }],
      }),
    );
    const link = await updateEmployeeDirectoryAction({ ok: false }, form);
    if (!link.ok) throw Error();
    return { error: "" };
  } catch {
    if (created)
      return {
        error:
          "Đã tạo quy trình " +
          created +
          " nhưng chưa liên kết được. Dùng Liên kết đối tượng liên quan để chọn công việc vừa tạo.",
        created: true,
      };
    return { error: "Không thể tạo công việc từ quy trình." };
  }
}

export async function profileMailSenders(id: string) {
  const emp = await editable(id);
  const to = emp.workEmail?.trim();
  if (!to || !/^[^\s@?&,;:]+@[^\s@?&,;:]+$/.test(to)) return null;
  const { mailAccounts } = await import("@/components/admin/mailing/mail-actions");
  const data = await mailAccounts().catch(() => null);
  const senders =
    data?.accounts.flatMap(({ id, fromName, fromEmail }) =>
      id && fromEmail ? [{ id, fromName, fromEmail }] : [],
    ) ?? [];
  return { to, senders };
}

export async function saveInternalDisciplines(
  id: string,
  batchId: string,
  rows: Array<{ date: string; penaltyId: string; compensation: number; execution: string; reason: string }>,
) {
  if (!/^[\w-]{1,128}$/.test(id) || !Array.isArray(rows) || !rows.length || rows.length > 100)
    return { error: "Kiểm tra thông tin kỷ luật." };
  try {
    const token = await getSessionAccessToken();
    if (!token) return { error: "Bạn cần đăng nhập lại." };
    const response = await fetch(
      getApiBaseUrl() + "/employees/" + encodeURIComponent(id) + "/disciplines/internal",
      {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ batchId, rows }),
        cache: "no-store",
      },
    );
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      return {
        error:
          response.status < 500 && typeof body?.message === "string"
            ? body.message
            : "Không thể lưu. Kiểm tra ngày vi phạm, số tiền và hình thức phạt.",
      };
    }
    revalidatePath("/user");
    return { error: "" };
  } catch {
    return { error: "Chưa xác nhận được kết quả. Tải lại hồ sơ để kiểm tra trước khi nhập lại." };
  }
}
