// What each kind of stored file may be (docs/design/file-storage.md §5). Limits come from env
// (FILE_MAX_IMAGE_MB / FILE_MAX_DOCUMENT_MB, defaults 10 / 25 as agreed on 2026-10-20).

export const IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export const DOCUMENT_MIME_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ...IMAGE_MIME_TYPES
] as const;

// Imports accept .xlsx only; exports are always generated as .xlsx.
export const SPREADSHEET_MIME_TYPES = ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"] as const;

export type FileKind = "image" | "document" | "spreadsheet";

export const FILE_PURPOSES = {
  employee_document: { kind: "document", ownerType: "Employee" },
  employee_record_image: { kind: "image", ownerType: "Employee" },
  employee_certificate: { kind: "document", ownerType: "Employee" },
  employee_avatar: { kind: "image", ownerType: "Employee" },
  contract_scan: { kind: "document", ownerType: "Contract" },
  contract_template: { kind: "document", ownerType: "ContractTemplate" },
  contract_generated: { kind: "document", ownerType: "Contract" },
  contract_generated_salary: { kind: "document", ownerType: "Contract" },
  shift_plan_attachment: { kind: "document", ownerType: "UserAccount" },
  request_attachment: { kind: "document", ownerType: "Request" },
  request_comment_attachment: { kind: "document", ownerType: "RequestComment" },
  contract_comment_attachment: { kind: "document", ownerType: "ContractComment" },
  appendix_comment_attachment: { kind: "document", ownerType: "ContractAppendixComment" },
  post_comment_attachment: { kind: "document", ownerType: "Comment" },
  payroll_cycle_attachment: { kind: "document", ownerType: "PayrollCycle" },
  payroll_product_photo: { kind: "image", ownerType: "PayrollProduct" },
  // Owned by the employee checking in: the photo is taken before the punch exists (AT-14).
  checkin_photo: { kind: "image", ownerType: "Employee" },
  post_media: { kind: "image", ownerType: "Post" },
  workflow_attachment: { kind: "document", ownerType: "ApprovalWorkflowDefinition" },
  document: { kind: "document", ownerType: "Document" },
  // Owned by the account that uploads / requests them (docs/design/import-export.md).
  import_file: { kind: "spreadsheet", ownerType: "UserAccount" },
  export_file: { kind: "spreadsheet", ownerType: "UserAccount" }
} as const satisfies Record<string, { kind: FileKind; ownerType: string }>;

export type FilePurpose = keyof typeof FILE_PURPOSES;

export function isFilePurpose(value: unknown): value is FilePurpose {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(FILE_PURPOSES, value);
}

export function allowedMimeTypes(purpose: FilePurpose): readonly string[] {
  if (purpose === "contract_scan") return ["application/pdf", ...IMAGE_MIME_TYPES];
  const kind: FileKind = FILE_PURPOSES[purpose].kind;
  return kind === "image" ? IMAGE_MIME_TYPES : kind === "spreadsheet" ? SPREADSHEET_MIME_TYPES : DOCUMENT_MIME_TYPES;
}

export function maxBytes(purpose: FilePurpose, limitsMb: { image: number; document: number }) {
  if (purpose === "contract_scan") return Math.min(10, limitsMb.document) * 1024 * 1024;
  if (purpose === "import_file") return 100 * 1024 * 1024;
  return (FILE_PURPOSES[purpose].kind === "image" ? limitsMb.image : limitsMb.document) * 1024 * 1024;
}

// Object keys never use the original name directly (odd characters, path tricks); it only survives
// as a short ASCII slug for readability. The original name lives in StoredFile.fileName.
export function safeFileSlug(fileName: string) {
  // Some clients send a path; keep only the last segment.
  const name = fileName.split(/[\\/]/).pop() ?? "";
  const dot = name.lastIndexOf(".");
  const extension = dot > 0 ? name.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 10) : "";
  const base = (dot > 0 ? name.slice(0, dot) : name)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, 60);

  return [base || "file", extension].filter(Boolean).join(".");
}
