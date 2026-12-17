import type { ImportJobView } from "./import-export-actions";

type Validation = Pick<ImportJobView, "status" | "totalRows" | "validRows" | "invalidRows" | "errors">;

// The preview is capped. Use the server's distinct row counts, never errors.length.
export function leaveImportDecision(job: Validation) {
  if (job.totalRows <= 0 || job.errors.some(issue => issue.row <= 1)) return "stop";
  if (job.status === "validated" && job.totalRows === job.validRows && !job.invalidRows && !job.errors.length)
    return "commit";
  if (job.status !== "invalid" || job.invalidRows <= 0 || job.validRows < 0 ||
      job.validRows + job.invalidRows !== job.totalRows) return "stop";
  return job.validRows ? "commit-valid" : "detail";
}
