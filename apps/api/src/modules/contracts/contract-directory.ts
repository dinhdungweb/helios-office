import { rosterSalaryLines } from "../employee-fields/position-salary";
import { BadRequestException } from "@nestjs/common";

export const editorField = { table: "ContractFormDraft", column: "dataCipher" };

export function validateEditorContent(content: string, employeeId: string) {
  const invalid = new BadRequestException("Dữ liệu bản nháp không hợp lệ.");
  let payload;
  try {
    payload = JSON.parse(content);
  } catch {
    throw invalid;
  }
  if (
    !payload?.form ||
    payload.form.employeeId !== employeeId ||
    Object.values(payload.form).some((value) => typeof value !== "string" && value !== null)
  )
    throw invalid;
  if (payload.salaryGroups === undefined) return false;
  if (!Array.isArray(payload.salaryGroups) || !payload.salaryGroups.length) throw invalid;
  for (const group of payload.salaryGroups) {
    if (
      !Number.isInteger(group?.key) ||
      ![group.effectiveFrom, group.note, group.insuranceSalary].every((x) => typeof x === "string") ||
      !Array.isArray(group.lines)
    )
      throw invalid;
    for (const line of group.lines) {
      if (
        !Number.isInteger(line?.key) ||
        !["salary", "allowance"].includes(line.kind) ||
        typeof line.amount !== "string" ||
        typeof line.componentId !== "string"
      )
        throw invalid;
    }
  }
  return true;
}

export function countGroups(values: unknown[]) {
  const counts = new Map<string, number>();
  for (const value of values) {
    const key = typeof value === "string" && value.trim() ? value.trim() : "Chưa cập nhật";
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Object.fromEntries(counts);
}

export function salaryCells(lines: { id: string; kind: string; code?: string; amount: number }[], insurance: number | null) {
  const cells: Record<string, number> = {};
  for (const line of lines) {
    cells["component:" + line.id] = line.amount;
    const key = line.kind === "allowance" ? "allowance" : "salary";
    cells[key] = (cells[key] ?? 0) + line.amount;
    if (line.kind === "allowance") cells.allowanceItems = (cells.allowanceItems ?? 0) + 1;
    cells.total = (cells.total ?? 0) + line.amount;
  }
  const position = rosterSalaryLines(
    lines.filter((l) => l.kind === "salary").map((l) => ({ component: { code: l.code ?? "" }, amount: l.amount }))
  );
  if (position.length) cells.position = position.reduce((sum, l) => sum + l.amount, 0);
  if (insurance != null) cells.insurance = insurance;
  return cells;
}
export function snapshotCells(snapshot: {
  basicSalary: number | null;
  insuranceSalary: number | null;
  allowances: { componentId: string; amount: number }[];
}) {
  const cells = salaryCells(
    snapshot.allowances.map((a) => ({ id: a.componentId, amount: a.amount, kind: "allowance" })),
    snapshot.insuranceSalary
  );
  if (snapshot.basicSalary != null) {
    cells.salary = snapshot.basicSalary;
    cells.total = (cells.total ?? 0) + snapshot.basicSalary;
  }
  return cells;
}
