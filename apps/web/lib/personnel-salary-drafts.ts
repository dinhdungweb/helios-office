import type { SalaryComponentKind, SalaryGroupInput, SalaryHistory, SalaryProfile } from "./salary-profiles";

export type SalaryEdit = {
  expectedVersions: { id: string; effectiveTo: string | null }[];
  retireIds: string[];
  groups: (SalaryGroupInput & { replacesId?: string; removedLineIds?: string[] })[];
};
type SalaryResult = { ok: true; changes?: SalaryEdit } | { ok: false; error: string };
export type EditSalaryLine = {
  gradeId?: string; gradeLevel?: number; gradeCode?: string; gradePositionId?: string;
  gradeMin?: number; gradeMax?: number;
  key: string; kind: SalaryComponentKind; componentId: string; amount: string };
export type EditSalaryPeriod = {
  key: string;
  id?: string;
  effectiveFrom: string;
  note: string;
  lines: EditSalaryLine[];
};

export function newSalaryLine(key: string): EditSalaryLine {
  return { key, kind: "salary", componentId: "", amount: "" };
}

export function newSalaryPeriod(key: string, effectiveFrom = ""): EditSalaryPeriod {
  return { key, effectiveFrom, note: "", lines: [newSalaryLine(key + "-line")] };
}

export function canEditSalaryPeriod(row: SalaryProfile) {
  return !row.replaced && (row.sourceType === "manual" || row.sourceType === "migration");
}

export function makeSalaryDrafts(history: SalaryHistory | null): EditSalaryPeriod[] {
  if (!history) return [];
  const groups = history.history.filter(row => !row.replaced).map(row => ({
    key: row.id,
    id: row.id,
    effectiveFrom: row.effectiveFrom,
    note: row.note ?? "",
    lines: row.lines.map(line => ({
      key: line.id, kind: line.kind, componentId: line.componentId, amount: String(line.amount),
      ...(line.gradeId ? {gradeId: line.gradeId, gradeLevel: line.gradeLevel, gradeCode: line.gradeCode, gradePositionId: line.gradePositionId} : {})
    }))
  }));
  return groups.length || !history.permissions.canManage ? groups : [newSalaryPeriod("first", history.today)];
}

// A pending choice belongs to the position for which its scale was loaded.
// Restore the original declaration, never the previous position's draft rate.
export function discardGradeChoices(history: SalaryHistory | null, groups: EditSalaryPeriod[]) {
  if (!groups.some(group => group.lines.some(line => line.gradeId))) return groups;
  const originals = makeSalaryDrafts(history);
  return groups.map(group => {
    const saved = group.id ? originals.find(row => row.id === group.id) : undefined;
    return { ...group, lines: group.lines.map(line => {
      if (!line.gradeId) return line;
      return saved?.lines.find(prior => prior.key === line.key) ?? newSalaryLine(line.key);
    }) };
  });
}

// Send only edited periods. Salary snapshots from contracts and decisions stay
// read-only, and insurance is carried over even though it is not a Trial column.
export function salaryEditPayload(history: SalaryHistory | null, drafts: EditSalaryPeriod[], salaryForm: string, positionId?: string): SalaryResult {
  if (!history?.permissions.canManage) return { ok: true };
  const live = history.history.filter(row => !row.replaced);
  const retained = new Set<string>();
  const dates = new Set<string>();
  const groups: SalaryEdit["groups"] = [];
  for (const draft of drafts) {
    const row = live.find(item => item.id === draft.id);
    const lines = draft.lines.filter(line => line.componentId || line.amount || row?.lines.some(item => item.id === line.key));
    // Clicking the last line's × removes the declaration, unlike clearing a
    // partially entered line, which should surface a validation error.
    if (row && canEditSalaryPeriod(row) && row.lines.length && !draft.lines.length) continue;
    if (!row && !lines.length && !draft.note.trim()) continue;
    if (!draft.effectiveFrom) return { ok: false, error: "Từ ngày chưa nhập" };
    if (dates.has(draft.effectiveFrom)) return { ok: false, error: "Các nhóm lương không được trùng ngày áp dụng." };
    dates.add(draft.effectiveFrom);
    if (row && (!canEditSalaryPeriod(row) || (
      row.effectiveFrom === draft.effectiveFrom && (row.note ?? "").trim() === draft.note.trim() &&
      row.lines.length === lines.length &&
      row.lines.every((line, i) => line.componentId === lines[i].componentId && String(line.amount) === lines[i].amount &&
        (line.gradeId ?? undefined) === lines[i].gradeId && (line.gradeLevel ?? undefined) === lines[i].gradeLevel)
    ))) {
      retained.add(row.id);
      continue;
    }
    if (!lines.length) return { ok: false, error: "Lương và phụ cấp chưa nhập" };
    if (lines.length > 30) return { ok: false, error: "Mỗi nhóm được có tối đa 30 khoản lương và phụ cấp." };
    const amounts: SalaryGroupInput["lines"] = [];
    for (const line of lines) {
      if (salaryForm === "grade" && line.kind === "salary" && !line.componentId) {
        return { ok: false, error: "Chưa có ngạch bậc cho vị trí này. Vui lòng chọn hình thức lương." };
      }
      if (!line.componentId) return { ok: false, error: "Lương và phụ cấp chưa nhập" };
      if (!/^\d{1,12}$/.test(line.amount)) return { ok: false, error: "Số tiền phải là số nguyên không âm, tối đa 12 chữ số." };
      const prior = row?.lines.find(item => item.id === line.key);
      const historical = prior && draft.effectiveFrom === row?.effectiveFrom && prior.gradeId === line.gradeId &&
        prior.gradeLevel === line.gradeLevel && String(prior.amount) === line.amount;
      if (line.gradeId && !historical && (salaryForm !== "grade" || (positionId !== undefined && positionId !== line.gradePositionId))) {
        return { ok: false, error: "Vị trí hoặc hình thức lương đã thay đổi. Vui lòng chọn lại bậc lương." };
      }
      if (line.gradeId && !line.gradeLevel) return { ok: false, error: "Vui lòng chọn bậc lương." };
      if (line.gradeId && amounts.some(item => item.gradeId)) return { ok: false, error: "Mỗi kỳ chỉ chọn một bậc lương vị trí." };
      if ((line.gradeMin != null && Number(line.amount) < line.gradeMin) || (line.gradeMax != null && Number(line.amount) > line.gradeMax)) {
        return { ok: false, error: "Số tiền nằm ngoài khoảng của bậc lương đã chọn." };
      }
      amounts.push({ componentId: line.componentId, amount: Number(line.amount),
        ...(line.gradeId ? {gradeId: line.gradeId, gradeLevel: line.gradeLevel} : {}) });
    }
    const removed = row?.lines.filter(item => !draft.lines.some(line => line.key === item.id)).map(item => item.id);
    groups.push({
      ...(row ? { replacesId: row.id } : {}),
      ...(removed?.length ? { removedLineIds: removed } : {}),
      effectiveFrom: draft.effectiveFrom, note: draft.note.trim() || undefined,
      insuranceSalary: row?.insuranceSalary ?? undefined, lines: amounts
    });
  }
  const retireIds = live.filter(row => canEditSalaryPeriod(row) && !retained.has(row.id)).map(row => row.id);
  if (!groups.length && !retireIds.length) return { ok: true };
  const expectedVersions = live.map(({ id, effectiveTo }) => ({ id, effectiveTo }));
  return { ok: true, changes: { expectedVersions, retireIds, groups } };
}
