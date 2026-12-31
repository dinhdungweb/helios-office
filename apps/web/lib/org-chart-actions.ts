"use server";

import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

export type DepartmentFormState = {
  ok: boolean;
  error?: string;
  message?: string;
};

function readOptionalString(formData: FormData, key: string) {
  const value = formData.get(key);

  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed !== "none" ? trimmed : undefined;
}

function readRequiredString(formData: FormData, key: string) {
  const value = readOptionalString(formData, key);

  if (!value) {
    throw new Error(`Missing ${key}`);
  }

  return value;
}

function friendlyDepartmentError(status: number) {
  if (status === 401) {
    return "Bạn cần đăng nhập bằng tài khoản admin để quản lý phòng ban.";
  }

  if (status === 403) {
    return "Tài khoản hiện tại không có quyền quản lý phòng ban.";
  }

  if (status === 404) {
    return "Không tìm thấy phòng ban hoặc nhân sự được chọn.";
  }

  if (status === 409) {
    return "Không thể lưu phòng ban. Hãy kiểm tra mã hoặc tên trùng, cấp cha và dữ liệu liên kết.";
  }

  return "Không lưu được phòng ban. Hãy kiểm tra dữ liệu và thử lại.";
}

async function mutateDepartment(path: string, method: "DELETE" | "POST" | "PATCH", payload?: Record<string, unknown>) {
  const accessToken = await getSessionAccessToken();
  const headers = new Headers();

  if (payload) {
    headers.set("Content-Type", "application/json");
  }

  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    method,
    headers,
    body: payload ? JSON.stringify(payload) : undefined,
    cache: "no-store"
  });

  if (!response.ok) {
    const body = response.status === 409 ? await response.json().catch(() => null) : null;
    return {
      ok: false,
      error: typeof body?.message === "string" ? body.message : friendlyDepartmentError(response.status)
    };
  }

  revalidatePath("/admin/settings/org-chart");
  revalidatePath("/apps/personnel-profile-profile/add");

  return { ok: true };
}

export async function createDepartmentAction(
  _state: DepartmentFormState,
  formData: FormData
): Promise<DepartmentFormState> {
  try {
    return mutateDepartment("/departments", "POST", {
      code: readOptionalString(formData, "code"),
      name: readRequiredString(formData, "name"),
      parentId: readOptionalString(formData, "parentId"),
      ...(formData.has("supervisorsConfigured")
        ? {supervisorIds: formData.getAll("supervisorIds").map(String)}
        : {}),
      headId: readOptionalString(formData, "headId"),
      permissionStructure: readOptionalString(formData, "permissionStructure") ?? "department",
      departmentType: readOptionalString(formData, "departmentType"),
      businessUnit: readOptionalString(formData, "businessUnit"),
      description: readOptionalString(formData, "description"),
      isManagementUnit: formData.get("isManagementUnit") === "on"
    });
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Không tạo được phòng ban."
    };
  }
}

export async function updateDepartmentAction(
  _state: DepartmentFormState,
  formData: FormData
): Promise<DepartmentFormState> {
  try {
    const id = readRequiredString(formData, "id");

    return mutateDepartment(`/departments/${encodeURIComponent(id)}`, "PATCH", {
      name: readRequiredString(formData, "name"),
      parentId: readOptionalString(formData, "parentId") ?? null,
      ...(formData.has("permissionStructure") ? {
        code: readRequiredString(formData, "code"),
        permissionStructure: readRequiredString(formData, "permissionStructure"),
        businessUnit: readOptionalString(formData, "businessUnit") ?? null,
        departmentType: readOptionalString(formData, "departmentType") ?? null,
        description: readOptionalString(formData, "description") ?? null,
        isManagementUnit: formData.has("isManagementUnit")
      } : {}),
      ...(formData.has("supervisorsConfigured")
        ? {supervisorIds: formData.getAll("supervisorIds").map(String)}
        : {}),
      ...(formData.has("headId") ? {headId: readOptionalString(formData, "headId") ?? null} : {})
    });
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Không cập nhật được phòng ban."
    };
  }
}

export async function archiveDepartmentAction(formData: FormData) {
  const id = readRequiredString(formData, "id");
  await mutateDepartment(`/departments/${encodeURIComponent(id)}/archive`, "POST");
}

export async function restoreDepartmentAction(formData: FormData) {
  const id = readRequiredString(formData, "id");
  await mutateDepartment(`/departments/${encodeURIComponent(id)}/restore`, "POST");
}

export async function loadSupervisorGroups() {
  const {getDepartmentSupervisorGroups} = await import("./org-chart-api");
  return getDepartmentSupervisorGroups();
}
