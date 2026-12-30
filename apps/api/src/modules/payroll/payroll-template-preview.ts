import { compilePayrollExpression, parsePayrollNumber, PayrollDecimal, PayrollFormulaError, payrollNumeric, type PayrollFormulaContext, type PayrollScalar } from "./payroll-expression";
import { implicitPayrollSystemKeys, isPersonKey, NUMBER_DEPENDENT, PERSON_KEYS, payrollSystemRules, PIECEWORK_AMOUNT } from "./payroll-system-keys";
import type { PayrollPreviewColumnDto, PayrollTemplatePreviewDto } from "./payroll-template-preview.dto";

export type PayrollRowContext = PayrollFormulaContext & { person?: Partial<Record<(typeof PERSON_KEYS)[number], string>> };
export type PayrollFormulaProblem = { key: string; message: string };
type CompiledColumn = PayrollPreviewColumnDto & {
  formula?: ReturnType<typeof compilePayrollExpression>;
  totalFormula?: ReturnType<typeof compilePayrollExpression>;
  constant?: ReturnType<typeof parsePayrollNumber>;
};

function compile(input: PayrollPreviewColumnDto): CompiledColumn {
  const person = input.source === "system" && isPersonKey(input.value?.trim());
  const column: PayrollPreviewColumnDto = person ? { ...input, inputType: "text" } : input;
  const key = column.key.toUpperCase();
  const label = column.label.trim();
  const value = column.value?.trim();
  if (!label) throw new PayrollFormulaError(`Cột ${key} cần tiêu đề.`);
  try {
    const aggregateFormula = column.aggregateFormula?.trim();
    if (column.inputType === "text" && ((!person && !["import", "formula"].includes(column.source)) || column.aggregate !== "last" || aggregateFormula)) {
      throw new PayrollFormulaError("Cột chữ nhận từ dữ liệu nhập hoặc công thức và lấy giá trị dòng cuối.");
    }
    const normalized = { ...column, key, label, value, aggregateFormula,
      totalFormula: aggregateFormula ? compilePayrollExpression(aggregateFormula) : undefined };
    switch (column.source) {
      case "system":
        if (person) return normalized;
        if (!value || !payrollSystemRules.has(value)) throw new PayrollFormulaError("Chọn một nguồn hệ thống hợp lệ.");
        if (value === PIECEWORK_AMOUNT && (normalized.aggregate !== "sum" || aggregateFormula)) {
          throw new PayrollFormulaError("Nguồn Tổng tiền sản phẩm cần tổng hợp bằng Tổng.");
        }
        if (value === NUMBER_DEPENDENT && normalized.aggregate === "sum" && !aggregateFormula) {
          throw new PayrollFormulaError("Số người phụ thuộc giống nhau ở mọi dòng, chọn Giá trị của hàng cuối cùng.");
        }
        return normalized;
      case "constant": return { ...normalized, constant: parsePayrollNumber(value) };
      case "formula": return { ...normalized, formula: compilePayrollExpression(value ?? "") };
      case "import":
        if (value) throw new PayrollFormulaError("Cột nhập tay nhận giá trị từ từng dòng.");
        return normalized;
    }
  } catch (error) {
    if (!(error instanceof PayrollFormulaError)) throw error;
    throw new PayrollFormulaError(`Cột ${key}: ${error.message}`);
  }
}

// Adds the system keywords that formulas read directly; they are computed but never shown.
function compileAll(input: PayrollPreviewColumnDto[]) {
  const implicit = implicitPayrollSystemKeys(input).map((key): PayrollPreviewColumnDto => ({
    key, label: key, source: "system", value: key, aggregate: payrollSystemRules.get(key)!
  }));
  const columns = input.map(compile);
  return { columns, all: [...columns, ...implicit.map(compile)] };
}

function computationOrder(columns: CompiledColumn[], formula: "formula" | "totalFormula" = "formula") {
  const byKey = new Map<string, CompiledColumn>();
  for (const column of columns) {
    if (byKey.has(column.key)) throw new PayrollFormulaError(`Trùng từ khóa cột ${column.key}.`);
    byKey.set(column.key, column);
  }

  const sorted: CompiledColumn[] = [];
  const done = new Set<string>();
  const visiting = new Set<string>();
  function visit(column: CompiledColumn) {
    if (done.has(column.key)) return;
    if (visiting.has(column.key)) throw new PayrollFormulaError(`Công thức có vòng lặp tại cột ${column.key}.`);
    visiting.add(column.key);
    for (const key of column[formula]?.references ?? []) {
      const dependency = byKey.get(key);
      if (!dependency && isPersonKey(key)) continue;
      if (!dependency) throw new PayrollFormulaError(`Cột ${column.key} tham chiếu từ khóa không có trong mẫu: ${key}.`);
      visit(dependency);
    }
    visiting.delete(column.key);
    done.add(column.key);
    sorted.push(column);
  }
  for (const column of columns) visit(column);
  return sorted;
}

function readInput(record: Record<string, string>, key: string, type?: "number" | "text") {
  if (!Object.hasOwn(record, key)) throw new PayrollFormulaError(`Thiếu dữ liệu cho ${key}.`);
  if (type === "text") {
    const value = typeof record[key] === "string" ? record[key].trim() : "";
    if (!value || value.length > 120) throw new PayrollFormulaError(`Nhập dữ liệu chữ từ 1 đến 120 ký tự cho ${key}.`);
    return value;
  }
  return parsePayrollNumber(record[key]);
}

function checked(value: PayrollScalar) {
  if (typeof value === "string") return value;
  const magnitude = value.abs();
  if (!value.isFinite() || magnitude.gte("1e30") || (!value.isZero() && magnitude.lt("1e-30"))) {
    throw new PayrollFormulaError("Giá trị vượt giới hạn tính thử.");
  }
  return value;
}

function aggregate(values: PayrollScalar[], rule: PayrollPreviewColumnDto["aggregate"]) {
  switch (rule) {
    case "sum": return PayrollDecimal.sum(...values.map(payrollNumeric));
    case "min": return PayrollDecimal.min(...values.map(payrollNumeric));
    case "max": return PayrollDecimal.max(...values.map(payrollNumeric));
    case "average": return PayrollDecimal.sum(...values.map(payrollNumeric)).dividedBy(values.length);
    case "last": return values[values.length - 1];
  }
}

export function validatePayrollTemplateColumns(input: PayrollPreviewColumnDto[]) {
  const { columns, all } = compileAll(input);
  computationOrder(all, "totalFormula");
  const known = new Map<string, PayrollScalar>();
  for (const column of computationOrder(all)) {
    try {
      if (column.constant) {
        known.set(column.key, checked(column.constant));
      } else if (column.formula && !column.formula.dynamic && [...column.formula.references].every((key) => known.has(key))) {
        known.set(column.key, checked(column.formula.evaluate(known)));
      }
    } catch (error) {
      if (!(error instanceof PayrollFormulaError)) throw error;
      throw new PayrollFormulaError(`Cột ${column.key}: ${error.message}`);
    }
  }
  return columns.map(({ key, label, source, value, aggregate, aggregateFormula, inputType, showOnPayslip, description, showInSummary, summaryAggregate }) => ({
    key, label, source, ...(value ? { value } : {}), aggregate, ...(aggregateFormula ? { aggregateFormula } : {}),
    ...(inputType && { inputType }), showOnPayslip: showOnPayslip ?? true,
    ...(description?.trim() && { description: description.trim() }),
    ...(showInSummary !== undefined && { showInSummary }), ...(summaryAggregate && { summaryAggregate })
  }));
}

// With `problems`, a value nobody entered counts as 0 and a formula that fails gives 0 and is listed there, as 1Office does.
export function previewPayrollTemplate(input: PayrollTemplatePreviewDto, overrides: Record<string, string>[] = [], context: PayrollRowContext = {},
  problems?: PayrollFormulaProblem[]) {
  const { columns, all } = compileAll(input.columns);
  const order = computationOrder(all);
  const rows = input.segments.map(() => new Map<string, PayrollScalar>(Object.entries(context.person ?? {})));
  const row = { ...context, segments: rows };
  const missing = input.segments.map(() => new Set<string>());
  const blank = (column: CompiledColumn) => column.inputType === "text" ? "" : new PayrollDecimal(0);
  const report = (key: string, message: string) => {
    if (!problems!.some((problem) => problem.key === key && problem.message === message)) problems!.push({ key, message });
  };
  const requireEntered = (formula: NonNullable<CompiledColumn["formula"]>, keys: Set<string>) => {
    const key = [...formula.references].find((reference) => keys.has(reference));
    if (key) throw new PayrollFormulaError(`Chưa nhập dữ liệu ${key}.`);
  };
  // Column by column, so SUB_* can read the other rows of the same employee.
  for (const column of order) {
    for (const [index, segment] of input.segments.entries()) {
      const values = rows[index];
      const manual = column.formula && overrides[index] && Object.hasOwn(overrides[index], column.key);
      const inputs = column.source === "import" ? segment.importedValues
        : column.source === "system" && !isPersonKey(column.value) ? segment.systemValues : null;
      if (problems && inputs && !inputs[column.source === "import" ? column.key : column.value!]?.trim()) {
        missing[index].add(column.key);
        values.set(column.key, blank(column));
        continue;
      }
      try {
        if (problems && column.formula && !manual) requireEntered(column.formula, missing[index]);
        const value = manual ? parsePayrollNumber(overrides[index][column.key])
          : column.formula ? column.formula.evaluate(values, row)
          : column.constant ?? (column.source !== "system" ? readInput(segment.importedValues, column.key, column.inputType)
            : isPersonKey(column.value) ? context.person?.[column.value as (typeof PERSON_KEYS)[number]] ?? ""
            : readInput(segment.systemValues, column.value!));
        values.set(column.key, checked(value));
      } catch (error) {
        if (!(error instanceof PayrollFormulaError)) throw error;
        if (problems && column.formula && !manual) {
          report(column.key, error.message);
          values.set(column.key, blank(column));
          continue;
        }
        throw new PayrollFormulaError(`Dòng ${index + 1}, cột ${column.key}: ${error.message}`);
      }
    }
  }
  const totals = new Map<string, PayrollScalar>(Object.entries(context.person ?? {}));
  const missingInTotals = new Set(missing.flatMap((keys) => [...keys]));
  const toCell = (value: PayrollScalar) => typeof value === "string" ? value : value.toFixed();
  for (const column of computationOrder(all, "totalFormula")) {
    const manual = rows.length === 1 && column.formula && overrides[0] && Object.hasOwn(overrides[0], column.key);
    try {
      if (problems && column.totalFormula && !manual) requireEntered(column.totalFormula, missingInTotals);
      const value = column.totalFormula && !manual ? column.totalFormula.evaluate(totals, row) : aggregate(rows.map((row) => row.get(column.key)!), column.aggregate);
      totals.set(column.key, checked(value));
    } catch (error) {
      if (!(error instanceof PayrollFormulaError)) throw error;
      if (problems && column.totalFormula && !manual) {
        report(column.key, error.message);
        totals.set(column.key, blank(column));
        continue;
      }
      throw new PayrollFormulaError(`Tổng hợp cột ${column.key}: ${error.message}`);
    }
  }
  return {
    columns: columns.map(({ key, label, source, aggregate, showOnPayslip }) => ({ key, label, source, aggregate, showOnPayslip: showOnPayslip ?? true })),
    segments: rows.map((row) => Object.fromEntries(columns.map(({ key }) => [key, toCell(row.get(key)!)]))),
    totals: Object.fromEntries(columns.map(({ key }) => [key, toCell(totals.get(key)!)]))
  };
}
