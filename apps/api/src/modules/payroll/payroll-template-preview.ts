import type { Prisma } from "@prisma/client";
import { compilePayrollExpression, parsePayrollNumber, PayrollDecimal, PayrollFormulaError } from "./payroll-expression";
import type { PayrollPreviewColumnDto, PayrollTemplatePreviewDto } from "./payroll-template-preview.dto";

const systemKeys = new Set(["SALARY_TYPE_CB", "NUMBER_WORKDAY", "CAL_WORKDAY", "OVERTIME_MINUTES", "PAID_LEAVE_UNITS", "INSURANCE_SALARY"]);
type CompiledColumn = PayrollPreviewColumnDto & {
  formula?: ReturnType<typeof compilePayrollExpression>;
  constant?: Prisma.Decimal;
};

function compile(column: PayrollPreviewColumnDto): CompiledColumn {
  const key = column.key.toUpperCase();
  const label = column.label.trim();
  const value = column.value?.trim();
  if (!label) throw new PayrollFormulaError(`Cột ${key} cần tiêu đề.`);
  try {
    const normalized = { ...column, key, label, value };
    switch (column.source) {
      case "system":
        if (!value || !systemKeys.has(value)) throw new PayrollFormulaError("Chọn một nguồn hệ thống hợp lệ.");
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

function computationOrder(columns: CompiledColumn[]) {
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
    for (const key of column.formula?.references ?? []) {
      const dependency = byKey.get(key);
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

function readInput(record: Record<string, string>, key: string) {
  if (!Object.hasOwn(record, key)) throw new PayrollFormulaError(`Thiếu dữ liệu cho ${key}.`);
  return parsePayrollNumber(record[key]);
}

function checked(value: Prisma.Decimal) {
  const magnitude = value.abs();
  if (!value.isFinite() || magnitude.gte("1e30") || (!value.isZero() && magnitude.lt("1e-30"))) {
    throw new PayrollFormulaError("Giá trị vượt giới hạn tính thử.");
  }
  return value;
}

function aggregate(values: Prisma.Decimal[], rule: PayrollPreviewColumnDto["aggregate"]) {
  switch (rule) {
    case "sum": return PayrollDecimal.sum(...values);
    case "min": return PayrollDecimal.min(...values);
    case "max": return PayrollDecimal.max(...values);
    case "last": return values[values.length - 1];
  }
}

export function validatePayrollTemplateColumns(input: PayrollPreviewColumnDto[]) {
  const columns = input.map(compile);
  const known = new Map<string, Prisma.Decimal>();
  for (const column of computationOrder(columns)) {
    try {
      if (column.constant) {
        known.set(column.key, checked(column.constant));
      } else if (column.formula && [...column.formula.references].every((key) => known.has(key))) {
        known.set(column.key, checked(column.formula.evaluate(known)));
      }
    } catch (error) {
      if (!(error instanceof PayrollFormulaError)) throw error;
      throw new PayrollFormulaError(`Cột ${column.key}: ${error.message}`);
    }
  }
  return columns.map(({ key, label, source, value, aggregate, showOnPayslip }) => ({
    key, label, source, ...(value ? { value } : {}), aggregate, showOnPayslip: showOnPayslip ?? true
  }));
}

export function previewPayrollTemplate(input: PayrollTemplatePreviewDto) {
  const columns = input.columns.map(compile);
  const order = computationOrder(columns);
  const rows = input.segments.map((segment, index) => {
    const values = new Map<string, Prisma.Decimal>();
    for (const column of order) {
      try {
        const value = column.formula ? column.formula.evaluate(values)
          : column.constant ?? (column.source === "system"
            ? readInput(segment.systemValues, column.value!)
            : readInput(segment.importedValues, column.key));
        values.set(column.key, checked(value));
      } catch (error) {
        if (!(error instanceof PayrollFormulaError)) throw error;
        throw new PayrollFormulaError(`Dòng ${index + 1}, cột ${column.key}: ${error.message}`);
      }
    }
    return values;
  });
  return {
    columns: columns.map(({ key, label, source, aggregate, showOnPayslip }) => ({ key, label, source, aggregate, showOnPayslip: showOnPayslip ?? true })),
    segments: rows.map((row) => Object.fromEntries(columns.map(({ key }) => [key, row.get(key)!.toFixed()]))),
    totals: Object.fromEntries(columns.map(({ key, aggregate: rule }) => [key, checked(aggregate(rows.map((row) => row.get(key)!), rule)).toFixed()]))
  };
}
