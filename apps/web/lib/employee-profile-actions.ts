"use server";

import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import { employeeJobError, readEmployeeJob } from "@/lib/employee-profile-job";
import { RECORD_FIELDS, ROW_FIELD, readRecords, readRows, type Row } from "@/lib/employee-profile-form";

export type EmployeeCreateFormState = {
  ok: boolean;
  error?: string;
  refreshJobOptions?: boolean;
  employeeId?: string;
  // Set when the profile was created but some attachments could not be uploaded.
  warning?: string;
};

const employeeCoreFields = new Set([
  "code", "fullName", "title", "positionId", "jobTitleId", "departmentId", "managerId",
  "startDate", "status", "employeeType", "officialStartDate", "avatarUrl", "attendanceCode",
  "isDigitalContract", "minimumWageRegionId", "attendanceMode", "payrollTemplate", "standardWorkdays", "workEmail", "workPhone", "createAccount", "username",
  "initialPassword", "requirePasswordChange", "adminRole", "accountStatus",
  "permissionGroupId", "sendInviteEmail", "customFieldsJson"
]);

// PY-07: the salary groups, checked by the form and by the API (CreateSalaryProfileDto).
function readSalaryProfiles(formData: FormData) {
  const raw = formData.get("salaryProfilesJson");
  if (typeof raw !== "string" || !raw.trim()) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("Thông tin lương không hợp lệ.");
  }
  return Array.isArray(parsed) && parsed.length ? parsed : undefined;
}

function readProfileData(formData: FormData, rows: (group: string) => Row[]) {
  const profileData: Record<string, unknown> = {};

  for (const [key, rawValue] of formData.entries()) {
    if (key.startsWith("$ACTION_") || key.startsWith("custom-") || key === "salaryProfilesJson" || employeeCoreFields.has(key) || RECORD_FIELDS.has(key) || ROW_FIELD.test(key) || typeof rawValue !== "string") continue;
    const value = rawValue.trim();
    if (!value || value === "none") continue;

    const current = profileData[key];
    profileData[key] = current === undefined
      ? value
      : Array.isArray(current)
        ? [...current, value]
        : typeof current === "string"
          ? [current, value]
          : value;
  }

  for (const key of Object.keys(profileData)) {
    if (/^onboardingItem\d+$/.test(key)) profileData[key] = profileData[key] === "true";
  }

  // Not personal numbers: kept with the profile as they are.
  const party = rows("party");
  if (party.length) profileData.partyHistory = party;
  const related = rows("related");
  if (related.length) profileData.relatedObjects = related;
  return profileData;
}

type PendingDocument = { fieldName: string; file: File };

function readDocuments(formData: FormData) {
  const documents: PendingDocument[] = [];
  let totalSize = 0;

  for (const [fieldName, value] of formData.entries()) {
    if (typeof value === "string" || value.size === 0) continue;
    if (value.size > 5 * 1024 * 1024) {
      throw new Error(`Tệp ${value.name} vượt quá giới hạn 5 MB.`);
    }
    totalSize += value.size;
    if (totalSize > 20 * 1024 * 1024) {
      throw new Error("Tổng dung lượng tệp đính kèm vượt quá giới hạn 20 MB.");
    }

    documents.push({ fieldName, file: value });
  }

  return documents;
}

// Uploads each attachment straight to object storage (presign → PUT → complete) and attaches it to
// the new profile; the API never receives the bytes. Returns the names of files that failed.
async function uploadDocuments(employeeId: string, documents: PendingDocument[], headers: Headers, personal = false) {
  const apiBase = getApiBaseUrl();
  const failed: string[] = [];

  for (const { fieldName, file } of documents) {
    try {
      const presign = await fetch(`${apiBase}/files/presign`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type || "application/octet-stream",
          size: file.size,
          purpose: "employee_document",
          ownerId: employeeId
        }),
        cache: "no-store"
      });
      if (!presign.ok) throw new Error(`presign ${presign.status}`);
      const upload = (await presign.json()) as { file: { id: string }; uploadUrl: string; headers: Record<string, string> };

      const stored = await fetch(upload.uploadUrl, { method: "PUT", headers: upload.headers, body: Buffer.from(await file.arrayBuffer()) });
      if (!stored.ok) throw new Error(`storage ${stored.status}`);

      const completed = await fetch(`${apiBase}/files/${upload.file.id}/complete`, { method: "POST", headers, cache: "no-store" });
      if (!completed.ok) throw new Error(`complete ${completed.status}`);

      const attached = await fetch(personal ? `${apiBase}/employees/me/attachments` : `${apiBase}/employees/${employeeId}/documents`, {
        method: "POST",
        headers,
        body: JSON.stringify(personal ? { fileId: upload.file.id } : { fileId: upload.file.id, fieldName }),
        cache: "no-store"
      });
      if (!attached.ok) throw new Error(`attach ${attached.status}`);
    } catch {
      failed.push(file.name);
    }
  }

  return failed;
}

function readOptionalString(formData: FormData, key: string) {
  const value = formData.get(key);

  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed !== "none" ? trimmed : undefined;
}

function readRequiredString(formData: FormData, key: string, label: string) {
  const value = readOptionalString(formData, key);

  if (!value) {
    throw new Error(`Vui lòng điền ${label}.`);
  }

  return value;
}

function readBoolean(formData: FormData, key: string) {
  return formData.get(key) === "on";
}

function readNumber(formData: FormData, key: string) {
  const value = readOptionalString(formData, key);
  return value ? Number(value) : undefined;
}

function friendlyMutationError(status: number) {
  if (status === 401) {
    return "Bạn cần đăng nhập bằng tài khoản admin để tạo hồ sơ nhân sự.";
  }

  if (status === 403) {
    return "Tài khoản hiện tại không có quyền tạo hồ sơ nhân sự.";
  }

  if (status === 409) {
    return "Mã nhân sự hoặc email tài khoản đã tồn tại.";
  }

  return "Không tạo được hồ sơ nhân sự. Hãy kiểm tra dữ liệu và thử lại.";
}

export async function createEmployeeProfileAction(
  _state: EmployeeCreateFormState,
  formData: FormData
): Promise<EmployeeCreateFormState> {
  const createAccount = readBoolean(formData, "createAccount");
  const assignment = readEmployeeJob(formData);
  if (!assignment.ok) return assignment;
  let response: Response;
  let headers: Headers;
  let documents: PendingDocument[];

  try {
    const accessToken = await getSessionAccessToken();
    documents = readDocuments(formData);
    const rows = readRows(formData);
    const customFieldsJson=formData.get("customFieldsJson");
    let customFields:unknown;
    if(typeof customFieldsJson==="string"&&customFieldsJson){
      try{customFields=JSON.parse(customFieldsJson);}catch{throw new Error("Dữ liệu trường tùy biến không hợp lệ.");}
    }
    headers = new Headers({
      "Content-Type": "application/json"
    });

    if (accessToken) {
      headers.set("Authorization", `Bearer ${accessToken}`);
    }

    const fullName = readRequiredString(formData, "fullName", "họ và tên");
    const payload = {
      code: readRequiredString(formData, "code", "mã nhân sự"),
      fullName,
      ...assignment.job,
      managerId: readOptionalString(formData, "managerId"),
      startDate: readRequiredString(formData, "startDate", "ngày vào làm"),
      status: readRequiredString(formData, "status", "trạng thái nhân sự"),
      employeeType: readOptionalString(formData, "employeeType"),
      officialStartDate: readOptionalString(formData, "officialStartDate"),
      avatarUrl: readOptionalString(formData, "avatarUrl"),
      workEmail: readOptionalString(formData, "workEmail"),
      workPhone: readOptionalString(formData, "workPhone"),
      attendanceCode: readOptionalString(formData, "attendanceCode"),
      attendanceMode: readOptionalString(formData, "attendanceMode"),
      payrollTemplate: readOptionalString(formData, "payrollTemplate"),
      standardWorkdays: readNumber(formData, "standardWorkdays"),
      minimumWageRegionId:readOptionalString(formData,"minimumWageRegionId"),
      isDigitalContract:formData.has("isDigitalContract"),
      profileData: readProfileData(formData, rows),
      customFields,
      records: readRecords(formData, rows, fullName),
      salaryProfiles: readSalaryProfiles(formData),
      contract: readOptionalString(formData, "contractType") && readOptionalString(formData, "contractStartDate")
        ? {
            type: readRequiredString(formData, "contractType", "loại hợp đồng"),
            startDate: readRequiredString(formData, "contractStartDate", "ngày bắt đầu hợp đồng"),
            endDate: readOptionalString(formData, "contractEndDate")
          }
        : undefined,
      createAccount,
      account: createAccount
        ? {
            username: readRequiredString(formData, "username", "tên đăng nhập"),
            initialPassword: readOptionalString(formData, "initialPassword"),
            requirePasswordChange: readBoolean(formData, "requirePasswordChange"),
            email: readRequiredString(formData, "email", "email tài khoản"),
            phone: readOptionalString(formData, "phone"),
            adminRole: readRequiredString(formData, "adminRole", "vai trò tài khoản"),
            accountStatus: readRequiredString(formData, "accountStatus", "trạng thái tài khoản"),
            permissionGroupId: readOptionalString(formData, "permissionGroupId"),
            sendInviteEmail: readBoolean(formData, "sendInviteEmail")
          }
        : undefined
    };

    response = await fetch(`${getApiBaseUrl()}/employees`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      cache: "no-store"
    });
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Không tạo được hồ sơ nhân sự."
    };
  }

  if (!response.ok) {
    // 400 / 409 carry a message worth showing (a number already on another profile, a malformed number…).
    const body = (await response.json().catch(() => null)) as { message?: string | string[] } | null;
    // class-validator prefixes nested messages with their path ("records.bankAccounts.0.").
    const message = (Array.isArray(body?.message) ? body.message : body?.message ? [body.message] : []).map((item) => item.replace(/^(?:[A-Za-z]+\.(?:\d+\.)?)+/, "")).join(". ");
    const jobError = employeeJobError(message);
    if (jobError) return { ok: false, error: jobError, refreshJobOptions: true };
    return {
      ok: false,
      error: (response.status === 400 || response.status === 409) && message && !/already exists$/.test(message) ? message : friendlyMutationError(response.status)
    };
  }

  const employee = (await response.json()) as { id?: string };
  // The profile exists now; an attachment that fails is reported, not treated as a failed create.
  const failedUploads = employee.id && documents.length ? await uploadDocuments(employee.id, documents, headers) : [];

  revalidatePath("/admin/settings/accounts");
  revalidatePath("/hcns/employees");
  revalidatePath("/hcns/employees/new");
  revalidatePath("/apps/personnel-profile-profile");
  revalidatePath("/apps/personnel-profile-profile/add");
  revalidatePath("/personnel-profile-profile");
  revalidatePath("/personnel-profile-profile/add");

  return {
    ok: true,
    employeeId: employee.id,
    warning: failedUploads.length
      ? `Đã tạo hồ sơ, nhưng chưa tải lên được: ${failedUploads.join(", ")}. Kiểm tra định dạng (PDF, Word, Excel, ảnh) và thử lại trong hồ sơ.`
      : undefined
  };
}


export async function uploadEmployeeDocumentAction(employeeId: string, data: FormData) {
  if (!/^[\w-]+$/.test(employeeId)) return { ok: false, error: "Hồ sơ không hợp lệ." } as const;
  const file = data.get("file");
  const fieldName = data.get("fieldName");
  if (!(file instanceof File) || !file.size || typeof fieldName !== "string" || !fieldName) {
    return { ok: false, error: "Chọn nhóm tài liệu và một tệp để tải lên." } as const;
  }
  if (file.size > 5 * 1024 * 1024) return { ok: false, error: "Tệp vượt quá giới hạn 5 MB." } as const;
  if (["identityFrontImage", "identityBackImage", "passportImage"].includes(fieldName) &&
    !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    return { ok: false, error: "Ảnh giấy tờ phải là JPG, PNG hoặc WebP." } as const;
  }
  const token = await getSessionAccessToken();
  if (!token) return { ok: false, error: "Phiên đăng nhập đã hết hạn." } as const;
  const headers = new Headers({ Authorization: `Bearer ${token}`, "Content-Type": "application/json" });
  const failed = await uploadDocuments(employeeId, [{ fieldName, file }], headers);
  if (failed.length) return { ok: false, error: "Không tải được tài liệu. Kiểm tra loại tệp và quyền quản lý hồ sơ." } as const;
  revalidatePath("/user");
  revalidatePath("/user/profile");
  return { ok: true } as const;
}

export async function deleteEmployeeDocumentAction(employeeId: string, documentId: string) {
  if (!/^[\w-]+$/.test(employeeId) || !/^[\w-]+$/.test(documentId)) {
    return { ok: false, error: "Tài liệu không hợp lệ." } as const;
  }
  const token = await getSessionAccessToken();
  if (!token) return { ok: false, error: "Phiên đăng nhập đã hết hạn." } as const;
  try {
    const response = await fetch(`${getApiBaseUrl()}/employees/${employeeId}/documents/${documentId}`, {
      method: "DELETE", headers: { Authorization: `Bearer ${token}` }, cache: "no-store"
    });
    if (!response.ok) {
      return { ok: false, error: response.status === 403 ? "Bạn không có quyền xóa tài liệu hồ sơ này." : "Không xóa được tài liệu." } as const;
    }
    revalidatePath("/user");
    revalidatePath("/user/profile");
    return { ok: true } as const;
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ." } as const;
  }
}

export async function uploadMyDocument(employeeId: string, data: FormData) {
  const file = data.get("file");
  if (!(file instanceof File) || !file.size || file.size > 5 * 1024 * 1024) return "Chọn tệp có dung lượng từ 1 byte đến 5 MB.";
  const token = await getSessionAccessToken();
  if (!token) return "Phiên đăng nhập đã hết hạn.";
  const headers = new Headers({ Authorization: `Bearer ${token}`, "Content-Type": "application/json" });
  const failed = await uploadDocuments(employeeId, [{ file, fieldName: "personalAttachment" }], headers, true);
  if (failed.length) return "Không thể thêm tài liệu. Kiểm tra định dạng và dung lượng tệp.";
  revalidatePath("/user");
  revalidatePath("/user/profile");
  return null;
}
