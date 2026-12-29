import type { PayrollColumn, PayrollTemplateDefaults, PayrollTemplateOptions, PayrollViewerRule } from "./payroll-template.ts";

export const allPositions = "all";
export type PayrollViewerDraft = Omit<PayrollViewerRule, "scope"> & { scope: PayrollViewerRule["scope"] | "" };
// The form keeps fields empty until someone chooses, like on 1Office; saving turns them into real values.
export type PayrollTemplateDraft = Omit<PayrollTemplateDefaults, "attendanceTemplateId" | "showPayslip" | "linkSummary" | "viewerRules"> & {
  attendance: string; showPayslip?: boolean; linkSummary?: boolean; viewerRules: PayrollViewerDraft[];
};
export type DraftColumn = Omit<PayrollColumn, "source" | "showOnPayslip"> & {
  id: number; source: PayrollColumn["source"] | ""; showOnPayslip?: boolean; aggregateMode?: "formula";
};
export type DraftErrors = Record<string, string>;

export function templateDraft(saved?: PayrollTemplateDefaults | null, keyword = ""): PayrollTemplateDraft {
  if (!saved) return { keyword, source: keyword ? "manual" : "attendance", attendance: "", departmentIds: [], positionIds: [], managerIds: [], followerIds: [],
    showPayslip: true, linkSummary: true, description: "", payrollMethod: "day_work", viewerRules: [] };
  const { attendanceTemplateId, ...rest } = saved;
  return { ...rest, attendance: saved.source === "attendance" ? attendanceTemplateId ?? "company" : "", linkSummary: saved.linkSummary !== false, viewerRules: saved.viewerRules ?? [],
    positionIds: saved.source === "attendance" && !saved.positionIds.length ? [allPositions] : saved.positionIds };
}

export function savedDefaults({ attendance, ...draft }: PayrollTemplateDraft): PayrollTemplateDefaults {
  return { ...draft, attendanceTemplateId: attendance && attendance !== "company" ? attendance : null, showPayslip: draft.showPayslip ?? false,
    linkSummary: draft.linkSummary ?? false, positionIds: draft.positionIds.filter((id) => id !== allPositions),
    viewerRules: draft.viewerRules.flatMap(({ subjects, scope }) => subjects.length && scope ? [{ subjects, scope }] : []) };
}

export const emptyColumn = (id: number): DraftColumn => ({ id, key: "", label: "", source: "", aggregate: "last" });

export function savedColumns(columns: DraftColumn[]): PayrollColumn[] {
  return columns.map(({ key, label, source, value, aggregate, aggregateFormula, inputType, showOnPayslip, description, showInSummary, summaryAggregate }) => ({
    key: key.trim(), label: label.trim(), source: source || "import", value: value?.trim(), aggregate, aggregateFormula: aggregateFormula?.trim(), inputType,
    showOnPayslip: showOnPayslip ?? false, description, showInSummary: showInSummary ?? false, summaryAggregate: summaryAggregate ?? "sum"
  }));
}

export function validateTemplateDraft(input: { code: string; codeRequired: boolean; name: string; configuration: PayrollTemplateDraft; columns: DraftColumn[] }) {
  const { code, codeRequired, name, configuration, columns } = input;
  const errors: DraftErrors = {};
  if (codeRequired && !code.trim()) errors.code = "Mã loại bảng lương chưa nhập";
  else if (codeRequired && !/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(code.trim())) errors.code = "Mã loại bảng lương chỉ gồm chữ không dấu, số và dấu gạch dưới";
  if (!name.trim()) errors.name = "Tên bảng lương chưa nhập";
  if (!configuration.keyword) errors.keyword = "Từ khoá đại diện bảng lương bắt buộc phải nhập";
  else if (!/^[A-Z_][A-Z0-9_]{0,63}$/.test(configuration.keyword)) errors.keyword = "Từ khoá đại diện chỉ gồm chữ không dấu, số và dấu gạch dưới";
  if (configuration.source === "attendance") {
    if (!configuration.departmentIds.length) errors.departments = "Vui lòng cập nhật phòng ban áp dụng";
    if (!configuration.positionIds.length) errors.positions = "Vui lòng cập nhật vị trí áp dụng";
  }
  configuration.viewerRules.forEach(({ subjects, scope }, index) => { if (subjects.length && !scope) errors[`viewer:${index}`] = "Xem theo chưa nhập"; });
  for (const { id, source, label, key, value, aggregateMode, aggregateFormula } of columns) {
    if (!source) errors[`${id}:source`] = "Giá trị cột chưa nhập";
    if (!label.trim()) errors[`${id}:label`] = "Tiêu đề cột chưa nhập";
    if (!key.trim()) errors[`${id}:key`] = "Từ khóa cột chưa nhập";
    else if (!/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(key.trim())) errors[`${id}:key`] = "Từ khóa cột chỉ gồm chữ không dấu, số và dấu gạch dưới";
    if ((source === "formula" || source === "constant") && !value?.trim()) errors[`${id}:value`] = "Cách tính chưa nhập";
    if (aggregateMode === "formula" && !aggregateFormula?.trim()) errors[`${id}:aggregate`] = "Công thức tổng hợp chưa nhập";
  }
  return errors;
}

export type DepartmentNode = PayrollTemplateOptions["departments"][number] & { depth: number };

export function departmentTree(rows: PayrollTemplateOptions["departments"]): DepartmentNode[] {
  const known = new Set(rows.map(({ id }) => id));
  const seen = new Set<string>();
  const visit = (parent: string | null, depth: number): DepartmentNode[] => rows
    .filter(({ id, parentId }) => !seen.has(id) && (parentId && known.has(parentId) ? parentId : null) === parent)
    .flatMap((row) => { seen.add(row.id); return [{ ...row, depth }, ...visit(row.id, depth + 1)]; });
  const tree = visit(null, 0);
  // A damaged parent loop must not hide departments.
  return [...tree, ...rows.filter(({ id }) => !seen.has(id)).map((row) => ({ ...row, depth: 0 }))];
}

// A cycle takes exactly the chosen departments, so ticking a parent also ticks the departments under it.
export function chooseDepartments(tree: DepartmentNode[], previous: string[], next: string[]) {
  const branch = (id: string) => {
    const at = tree.findIndex((row) => row.id === id);
    if (at < 0) return [id];
    const end = tree.findIndex((row, index) => index > at && row.depth <= tree[at].depth);
    return tree.slice(at, end < 0 ? undefined : end).map((row) => row.id);
  };
  const added = next.filter((id) => !previous.includes(id)).flatMap(branch);
  const removed = new Set(previous.filter((id) => !next.includes(id)).flatMap(branch));
  return [...new Set([...next, ...added])].filter((id) => !removed.has(id));
}

export function choosePositions(previous: string[], next: string[]) {
  if (!next.includes(allPositions)) return next;
  return previous.includes(allPositions) && next.length > 1 ? next.filter((id) => id !== allPositions) : [allPositions];
}
