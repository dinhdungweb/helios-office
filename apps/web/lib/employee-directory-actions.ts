"use server";

import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import { getCurrentSessionUser } from "@/lib/auth-user";
import { readDirectoryCustomValues, readProfileChanges } from "@/lib/employee-directory-edit";
import { employeeJobError } from "@/lib/employee-profile-job";

export type EmployeeDirectoryFormState = {
  ok: boolean;
  error?: string;
  savedProfile?: boolean;
};

const mutationError = "Không lưu được hồ sơ nhân sự. Hãy kiểm tra dữ liệu và thử lại.";

function readOptionalString(formData: FormData, key: string) {
  const value = formData.get(key);

  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed !== "none" ? trimmed : undefined;
}

function readNullableString(formData: FormData, key: string) {
  return readOptionalString(formData, key) ?? null;
}

function readRequiredString(formData: FormData, key: string) {
  const value = readOptionalString(formData, key);

  if (!value) {
    throw new Error(`Missing ${key}`);
  }

  return value;
}

function readNullableNumber(formData: FormData, key: string) {
  const value = readOptionalString(formData, key);
  return value ? Number(value) : null;
}

async function mutationJson(path: string, body: unknown) {
  const headers = new Headers({
    "Content-Type": "application/json"
  });
  const accessToken = await getSessionAccessToken();

  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    method: "PATCH",
    headers,
    body: JSON.stringify(body),
    cache: "no-store"
  });

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error("Bạn cần đăng nhập bằng tài khoản admin để sửa hồ sơ nhân sự.");
    }

    if (response.status === 403) {
      throw new Error("Tài khoản hiện tại không có quyền sửa hồ sơ nhân sự.");
    }

    if ([400, 404, 409].includes(response.status)) {
      const error = await response.json().catch(() => null);
      const message = typeof error?.message === "string" ? error.message : "";
      const jobError = employeeJobError(message);
      if (jobError) throw new Error(jobError);
      if (response.status === 404) throw new Error("Không tìm thấy hồ sơ. Vui lòng tải lại danh sách.");
      if (response.status === 400) {
        // Show field-level validation, never raw DTO paths or backend details.
        if (/^Nhập |^.{1,200}: (?:nhập |tối đa |lựa chọn |ngày |giờ |đối tượng )/.test(message)) throw new Error(message);
        if (/^(?:Email cá nhân|Ngày kết thúc|Đối tượng liên quan|Ngày trong hồ sơ|Giá trị trường hồ sơ)/.test(message)) throw new Error(message);
        throw new Error(mutationError);
      }
      if (message.startsWith("Không thể ghi đè dữ liệu cũ") || message.startsWith("Dữ liệu hồ sơ cũ") ||
          message.startsWith("Phòng ban đã thay đổi")) throw new Error("Dữ liệu hồ sơ đã thay đổi hoặc không thể hiển thị đầy đủ. Vui lòng tải lại hồ sơ.");
      if (message.endsWith("Tải lại hồ sơ.")) {
        throw new Error("Hồ sơ hoặc cấu hình trường đã thay đổi. Vui lòng mở lại hồ sơ trước khi sửa.");
      }
      throw new Error("Mã nhân sự, mã chấm công hoặc tài khoản liên kết đã tồn tại.");
    }

    throw new Error(mutationError);
  }

  return response.json();
}

function revalidateEmployeeDirectory() {
  revalidatePath("/hcns/employees");
  revalidatePath("/admin/settings/accounts");
  revalidatePath("/admin/settings/accounts/groups");
  revalidatePath("/hcns/employees/new");
  revalidatePath("/apps/personnel-profile-profile");
  revalidatePath("/apps/personnel-profile-profile/add");
  revalidatePath("/personnel-profile-profile");
  revalidatePath("/personnel-profile-profile/add");
  revalidatePath("/user/profile");
}

export async function updateEmployeeDirectoryAction(
  _state: EmployeeDirectoryFormState,
  formData: FormData
): Promise<EmployeeDirectoryFormState> {
  let savedProfile = false;
  try {
    const employeeId = readRequiredString(formData, "employeeId");
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(employeeId)) return { ok: false, error: "Mã hồ sơ không hợp lệ." };
    const accountId = readNullableString(formData, "accountId");
    const currentAccountId = readNullableString(formData, "currentAccountId");
    // Omitted fields are unchanged. An explicit empty optional field clears it.
    const payload: Record<string, unknown> = {};
    for (const key of ["code", "fullName", "departmentId", "status", "startDate"]) {
      if (formData.has(key)) payload[key] = readRequiredString(formData, key);
    }
    for (const key of [
      "positionId", "jobTitleId", "managerId", "employeeType", "avatarUrl", "workEmail", "workPhone",
      "officialStartDate", "endDate", "attendanceCode", "attendanceMode", "payrollTemplate", "minimumWageRegionId"
    ]) {
      if (formData.has(key)) payload[key] = readNullableString(formData, key);
    }
    if (formData.has("standardWorkdays")) {
      const days = readNullableNumber(formData, "standardWorkdays");
      if (days !== null && !Number.isFinite(days)) return { ok: false, error: "Công chuẩn không hợp lệ." };
      payload.standardWorkdays = days;
    }
    const customFields = readDirectoryCustomValues(formData);
    if (customFields) payload.customFields = customFields;
    const profileChanges = readProfileChanges(formData);
    if (profileChanges) payload.profileChanges = profileChanges;
    const linkAccount = formData.has("accountId") && accountId !== currentAccountId;
    if (linkAccount) {
      const account = (await getCurrentSessionUser())?.account;
      if (account?.accountStatus !== "active" || (account.adminRole !== "system_admin" &&
          !account.effectivePermissionKeys.includes("system.accounts.manage"))) {
        return { ok: false, error: "Bạn không có quyền liên kết tài khoản." };
      }
    }
    if (Object.keys(payload).length) {
      await mutationJson(`/employees/${employeeId}`, payload);
      savedProfile = true;
    }
    if (linkAccount) {
      await mutationJson(`/employees/${employeeId}/account`, { accountId });
    }

    revalidateEmployeeDirectory();

    revalidatePath("/user");
    return { ok: true, savedProfile: savedProfile || linkAccount };
  } catch (error) {
    if (savedProfile) {
      revalidateEmployeeDirectory();
      return { ok: false, savedProfile, error: "Đã lưu hồ sơ nhưng chưa liên kết được tài khoản. Vui lòng mở lại hồ sơ." };
    }
    return {
      ok: false,
      error: error instanceof Error && !(error instanceof TypeError) && !error.message.startsWith("Missing ")
        ? error.message : mutationError
    };
  }
}
