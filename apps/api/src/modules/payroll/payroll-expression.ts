import { Prisma } from "@prisma/client";
import { localDate } from "../attendance/engine/zoned-time";
import { dateDifference, formatDate, isoDay, shiftDate } from "./payroll-dates";
import { personalIncomeTax, personalIncomeTaxRate } from "./personal-income-tax";

export const PayrollDecimal = Prisma.Decimal.clone({ precision: 40 });
export class PayrollFormulaError extends Error {}

const operators = { "||": -2, "&&": -1, "=": 0, "<>": 0, "!=": 0, "<": 0, ">": 0, "<=": 0, ">=": 0, IN: 0, "NOT IN": 0, CONTAIN: 0, START: 0, END: 0,
  "+": 1, "-": 1, "*": 2, "/": 2, "%": 2, "^": 3 } as const;
type Operator = keyof typeof operators;
const dataFunctions = ["GET_DATA_VALUE", "SUM_DATA_VALUE", "MIN_DATA_VALUE", "MAX_DATA_VALUE", "AVG_DATA_VALUE"] as const;
type DataFunction = (typeof dataFunctions)[number];
const payrollFunctions = ["SA_SUM", "SA_AVG", "SA_MIN", "SA_MAX", "SA_COUNT", "SA_VALUE"] as const;
type PayrollFunction = (typeof payrollFunctions)[number];
const splitFunctions = ["SUB_SUM", "SUB_AVG", "SUB_MIN", "SUB_MAX"] as const;
type SplitFunction = (typeof splitFunctions)[number];
const dateFunctions = ["DATE", "DAY_WEEK", "WEEK", "MONTH", "YEAR", "GET_MONTH", "GET_YEAR", "DATE_DIF"] as const;
type DateFunction = (typeof dateFunctions)[number];
type FunctionName = "SUM" | "MIN" | "MAX" | "AVG" | "ROUND" | "IF" | "CEIL" | "FLOOR" | "SAFE_DIV" | "UPPER" | "REMOVE_ACCENT" | "SA_PIT" | "SA_RATE_TAX" | "DATA_FIELD"
  | DataFunction | PayrollFunction | SplitFunction | DateFunction;
const isPayrollFunction = (name: string): name is PayrollFunction => (payrollFunctions as readonly string[]).includes(name);
const isSplitFunction = (name: string): name is SplitFunction => (splitFunctions as readonly string[]).includes(name);
const isDateFunction = (name: string): name is DateFunction => (dateFunctions as readonly string[]).includes(name);
const isDataFunction = (name: string): name is DataFunction => (dataFunctions as readonly string[]).includes(name);
export type PayrollScalar = Prisma.Decimal | string;
export type PayrollData = { columns: string[]; rows: string[][] };
// One line of another payroll: its column keywords and their saved values.
export type PayrollSheetRow = { employeeId: string; values: Record<string, string> };
// Which payrolls a formula reads: the type's keyword and the month counted from the current payroll.
export type PayrollSheetRead = { alias: string; offset: number; own: boolean };
export const payrollSheetKey = (alias: string, offset: number) => `${alias}|${offset}`;
export type PayrollFormulaContext = {
  // YYYY-MM-DD; date functions count from the day of the calculation, as on 1Office.
  today?: string;
  employeeId?: string;
  payrolls?: ReadonlyMap<string, PayrollSheetRow[]>;
  // The rows of one employee when the payroll is split, for SUB_*.
  segments?: readonly ReadonlyMap<string, PayrollScalar>[];
  // YYYY-MM of the payroll cycle; picks the tax brackets.
  month?: string;
  data?: ReadonlyMap<string, PayrollData>;
};
type DataRow = { data: PayrollData; cells: string[] } | { sheet: PayrollSheetRow };
type Expression =
  | { kind: "literal"; value: PayrollScalar }
  | { kind: "reference"; name: string }
  | { kind: "negative" | "not"; expression: Expression }
  | { kind: "list"; items: Expression[] }
  | { kind: "binary"; operator: Operator; left: Expression; right: Expression }
  | { kind: "call"; name: FunctionName; args: (Expression | undefined)[] };

const isNumber = /^\d{1,20}(?:\.\d{1,10})?$/;
const isSignedNumber = (text: string) => isNumber.test(text.startsWith("-") ? text.slice(1) : text);
const isName = /^[A-Z][A-Z0-9_]{0,39}$/;
const functions: Record<FunctionName, [number, number]> = { SUM: [1, 20], MIN: [1, 20], MAX: [1, 20], AVG: [1, 20], ROUND: [1, 2], IF: [3, 3], CEIL: [1, 1], FLOOR: [1, 1],
  SAFE_DIV: [2, 3], UPPER: [1, 1], REMOVE_ACCENT: [1, 1], SA_PIT: [1, 1], SA_RATE_TAX: [1, 1], DATA_FIELD: [1, 1],
  SA_SUM: [3, 4], SA_AVG: [3, 4], SA_MIN: [3, 4], SA_MAX: [3, 4], SA_COUNT: [3, 4], SA_VALUE: [3, 3],
  SUB_SUM: [1, 1], SUB_AVG: [1, 1], SUB_MIN: [1, 1], SUB_MAX: [1, 1],
  DATE: [0, 2], DAY_WEEK: [0, 2], WEEK: [0, 1], MONTH: [0, 1], YEAR: [0, 1], GET_MONTH: [0, 1], GET_YEAR: [0, 1], DATE_DIF: [3, 3],
  GET_DATA_VALUE: [2, 3], SUM_DATA_VALUE: [2, 3], MIN_DATA_VALUE: [2, 3], MAX_DATA_VALUE: [2, 3], AVG_DATA_VALUE: [2, 3] };

export function parsePayrollNumber(text: unknown) {
  if (typeof text !== "string" || !isSignedNumber(text)) {
    throw new PayrollFormulaError("Dùng số thập phân với dấu chấm và tối đa 10 chữ số sau dấu chấm.");
  }
  return new PayrollDecimal(text);
}

export function compilePayrollExpression(input: string) {
  const source = input.trim().replace(/^=/, "");
  if (!source || source.length > 500) throw new PayrollFormulaError("Công thức cần có từ 1 đến 500 ký tự.");
  const tokens = source.match(/"(?:[^"]|"")*"|\d+(?:\.\d+)?|[A-Z][A-Z0-9_]*|<=|>=|<>|!=|&&|\|\||[^\s]/gi) ?? [];
  const references = new Set<string>();
  let cursor = 0;
  let inCondition = false;
  // Keywords inside SA_* belong to the payroll being read, not to this one.
  let inSheet = false;
  // The value depends on more than the columns, so it cannot be worked out while saving a template.
  let dynamic = false;
  // Needs a payroll around it; attendance formulas cannot use it.
  let payrollOnly = false;
  const payrollReads: PayrollSheetRead[] = [];
  const next = () => tokens[cursor++];
  const consume = (token: string) => tokens[cursor] === token && Boolean(next());

  // Word operators only count after an operand, so a column may still be named IN or END.
  function operator() {
    const token = tokens[cursor]?.toUpperCase();
    const name = token === "NOT" && tokens[cursor + 1]?.toUpperCase() === "IN" ? "NOT IN" : token;
    if (!name || !Object.hasOwn(operators, name)) return null;
    const words = name === "NOT IN" || ((name === "START" || name === "END") && tokens[cursor + 1]?.toUpperCase() === "WITH") ? 2 : 1;
    return { name: name as Operator, words };
  }

  function parseList(): Expression {
    if (!consume("[")) throw new PayrollFormulaError("Phép in và not in cần một mảng, ví dụ [1, 2].");
    const items: Expression[] = [];
    do items.push(parse()); while (consume(",") || consume(";"));
    if (!consume("]")) throw new PayrollFormulaError("Mảng thiếu dấu đóng ].");
    return { kind: "list", items };
  }

  function parse(min = -2): Expression {
    const raw = next();
    const token = raw?.startsWith('"') ? raw : raw?.toUpperCase();
    let left: Expression;
    if (token === "-" || token === "+") {
      const expression = parse(3);
      left = token === "-" ? { kind: "negative", expression } : expression;
    } else if (token === "!") {
      left = { kind: "not", expression: parse(3) };
    } else if (token === "(") {
      left = parse();
      if (!consume(")")) throw new PayrollFormulaError("Công thức thiếu dấu đóng ngoặc.");
    } else if (token && isNumber.test(token)) {
      left = { kind: "literal", value: parsePayrollNumber(token) };
    } else if (token?.startsWith('"') && token.length >= 2 && token.endsWith('"')) {
      left = { kind: "literal", value: token.slice(1, -1).replaceAll('""', '"') };
    } else if (token && isName.test(token)) {
      if (consume("(")) {
        if (!Object.hasOwn(functions, token)) throw new PayrollFormulaError(`Hàm ${token} chưa được hỗ trợ.`);
        const name = token as FunctionName;
        if (name === "DATA_FIELD" && !inCondition) throw new PayrollFormulaError("DATA_FIELD chỉ dùng trong điều kiện của hàm lấy dữ liệu.");
        if (isDataFunction(name) && inCondition) throw new PayrollFormulaError(`Không lồng hàm ${name} trong điều kiện.`);
        if (inSheet && (isPayrollFunction(name) || isSplitFunction(name) || isDataFunction(name))) throw new PayrollFormulaError(`Không lồng hàm ${name} trong hàm lấy bảng lương khác.`);
        const args: (Expression | undefined)[] = [];
        if (!consume(")")) {
          do {
            const outer = { inCondition, inSheet };
            if (isDataFunction(name)) inCondition = args.length === 2;
            if (isPayrollFunction(name)) inSheet = true;
            // The editor writes a comma for every parameter, so an optional one may be left empty.
            args.push([",", ";", ")"].includes(tokens[cursor]) ? undefined : parse());
            ({ inCondition, inSheet } = outer);
          } while (consume(",") || consume(";"));
          if (!consume(")")) throw new PayrollFormulaError("Hàm thiếu dấu đóng ngoặc.");
        }
        while (args.length && !args[args.length - 1]) args.pop();
        const [minArgs, maxArgs] = functions[name];
        if (args.length < minArgs || args.length > maxArgs) throw new PayrollFormulaError(`Sai số đối số của hàm ${name}.`);
        const gap = args.findIndex((arg, index) => !arg && (index < minArgs || maxArgs === 20));
        if (gap >= 0) throw new PayrollFormulaError(`Hàm ${name} chưa nhập tham số thứ ${gap + 1}.`);
        if (name === "SA_PIT" || name === "SA_RATE_TAX" || isDataFunction(name) || isPayrollFunction(name) || isSplitFunction(name)) payrollOnly = dynamic = true;
        if (isDateFunction(name)) dynamic = true;
        if (isPayrollFunction(name)) payrollReads.push(payrollRead(name, args));
        if (isSplitFunction(name) && args[0]!.kind !== "reference") throw new PayrollFormulaError(`Hàm ${name} cần một từ khóa cột.`);
        if (isDataFunction(name) || name === "DATA_FIELD") {
          if (args.slice(0, 2).some((arg) => arg?.kind !== "literal" || typeof arg.value !== "string")) {
            throw new PayrollFormulaError(`Hàm ${name} cần tên dữ liệu và tên cột đặt trong dấu ngoặc kép.`);
          }
        }
        left = { kind: "call", name, args };
      } else if (token === "TRUE" || token === "FALSE") {
        left = { kind: "literal", value: new PayrollDecimal(token === "TRUE" ? 1 : 0) };
      } else {
        if (!inSheet) references.add(token);
        left = { kind: "reference", name: token };
      }
    } else {
      throw new PayrollFormulaError("Công thức sai cú pháp.");
    }

    for (let found = operator(); found; found = operator()) {
      const priority = operators[found.name];
      if (priority < min) break;
      cursor += found.words;
      left = { kind: "binary", operator: found.name, left, right: found.name === "IN" || found.name === "NOT IN" ? parseList() : parse(priority + 1) };
    }
    return left;
  }
  const expression = parse();
  if (cursor !== tokens.length) throw new PayrollFormulaError("Công thức còn ký tự sau biểu thức.");
  return { references, dynamic, payrollOnly, payrollReads,
    evaluate: (values: ReadonlyMap<string, PayrollScalar>, context: PayrollFormulaContext = {}) => evaluate(expression, values, context) };
}

export function payrollNumeric(value: PayrollScalar): Prisma.Decimal {
  if (typeof value === "string") throw new PayrollFormulaError("Phép tính cần giá trị dạng số.");
  return value;
}

// Excel may hold a code as a number or an amount as text, so conditions on imported rows compare across both.
function dataComparison(left: PayrollScalar, right: PayrollScalar) {
  // An empty cell counts as 0 against a number, as in Excel.
  const amount = (value: string) => !value.trim() ? new PayrollDecimal(0) : isSignedNumber(value.trim()) ? new PayrollDecimal(value.trim()) : value;
  if (typeof left === "string" && typeof right !== "string") left = amount(left);
  else if (typeof right === "string" && typeof left !== "string") right = amount(right);
  if (typeof left !== "string" && typeof right !== "string") return comparison(left, right);
  const text = (value: PayrollScalar) => (typeof value === "string" ? value : value.toFixed()).trim();
  const [a, b] = [text(left), text(right)];
  // Codes 0012 and 12 are different, yet 9 sorts before 10.
  const order = isSignedNumber(a) && isSignedNumber(b) ? new PayrollDecimal(a).comparedTo(b) : 0;
  return order || comparison(a, b);
}

const wholeNumber = /^-?\d{1,4}$/;
function literalText(arg: Expression | undefined) {
  if (arg?.kind === "literal") return typeof arg.value === "string" ? arg.value.trim() : arg.value.toFixed();
  return arg?.kind === "negative" && arg.expression.kind === "literal" && typeof arg.expression.value !== "string" ? arg.expression.value.negated().toFixed() : null;
}

function payrollRead(name: PayrollFunction, args: (Expression | undefined)[]): PayrollSheetRead {
  const [alias, time] = args.map(literalText);
  if (!alias || args[0]!.kind !== "literal") throw new PayrollFormulaError(`Hàm ${name} cần từ khóa đại diện của loại bảng lương đặt trong dấu ngoặc kép.`);
  if (!time || !wholeNumber.test(time) || Math.abs(Number(time)) > 120) throw new PayrollFormulaError(`Hàm ${name} cần tháng dạng "0", "-1", "-2"…`);
  if (args[2]!.kind !== "reference") throw new PayrollFormulaError(`Hàm ${name} cần từ khóa cột của bảng lương được lấy.`);
  return { alias: alias.toUpperCase(), offset: Number(time), own: name === "SA_VALUE" };
}

function sheetCell({ values }: PayrollSheetRow, keyword: string): PayrollScalar {
  if (!Object.hasOwn(values, keyword)) throw new PayrollFormulaError(`Bảng lương được lấy không có cột ${keyword}.`);
  const cell = values[keyword].trim();
  // Codes such as 0012 stay text.
  return isSignedNumber(cell) && !/^-?0\d/.test(cell) ? new PayrollDecimal(cell) : cell;
}

function payrollValue(name: PayrollFunction, args: (Expression | undefined)[], values: ReadonlyMap<string, PayrollScalar>, context: PayrollFormulaContext): PayrollScalar {
  const { alias, offset } = payrollRead(name, args);
  const keyword = (args[2] as { name: string }).name;
  if (!context.payrolls) throw new PayrollFormulaError(`Hàm ${name} chỉ tính được trong bảng lương.`);
  const sheet = context.payrolls.get(payrollSheetKey(alias, offset)) ?? [];
  if (name === "SA_VALUE") {
    const own = sheet.find(({ employeeId }) => employeeId === context.employeeId);
    return own ? sheetCell(own, keyword) : new PayrollDecimal(0);
  }
  const rows = args[3] ? sheet.filter((row) => !payrollNumeric(evaluate(args[3]!, values, context, { sheet: row })).isZero()) : sheet;
  const cells = rows.map((row) => sheetCell(row, keyword));
  if (name === "SA_COUNT") return new PayrollDecimal(cells.length);
  return summarize(name, cells.filter((cell) => cell !== "").map(payrollNumeric));
}

function summarize(name: string, numbers: Prisma.Decimal[]) {
  if (!numbers.length) return new PayrollDecimal(0);
  if (name.includes("MIN")) return PayrollDecimal.min(...numbers);
  if (name.includes("MAX")) return PayrollDecimal.max(...numbers);
  const total = PayrollDecimal.sum(...numbers);
  return name.includes("AVG") ? total.div(numbers.length) : total;
}

function dateValue(name: DateFunction, args: (PayrollScalar | undefined)[], today: string): PayrollScalar {
  const text = (index: number) => { const arg = args[index]; return arg === undefined ? "" : typeof arg === "string" ? arg.trim() : arg.toFixed(); };
  const day = (index: number) => {
    const value = text(index);
    if (!value) return today;
    if (!isoDay(value)) throw new PayrollFormulaError(`Hàm ${name} cần ngày dạng YYYY-MM-DD.`);
    return value;
  };
  const step = () => {
    const value = text(0) || "0";
    if (!wholeNumber.test(value)) throw new PayrollFormulaError(`Hàm ${name} cần bước là số nguyên, ví dụ -1.`);
    return Number(value);
  };
  const number = (value: string | number) => new PayrollDecimal(value);
  switch (name) {
    case "DATE": return formatDate(shiftDate(today, step(), "day"), text(1) || "Y-m-d");
    case "DAY_WEEK": {
      const value = formatDate(day(0), text(1) || "N");
      return isNumber.test(value) ? number(value) : value;
    }
    case "WEEK": return number(formatDate(shiftDate(today, step() * 7, "day"), "W"));
    case "MONTH": return number(shiftDate(today, step(), "month").slice(5, 7));
    case "YEAR": return number(today.slice(0, 4)).plus(step());
    case "GET_MONTH": return number(day(0).slice(5, 7));
    case "GET_YEAR": return number(day(0).slice(0, 4));
    case "DATE_DIF": {
      const unit = text(2).toLowerCase()[0];
      if (!/^(d|m|y|days?|months?|years?)$/i.test(text(2))) throw new PayrollFormulaError('Hàm DATE_DIF cần đơn vị "d" (ngày), "m" (tháng) hoặc "y" (năm).');
      if (!text(0) || !text(1)) throw new PayrollFormulaError("Hàm DATE_DIF cần ngày bắt đầu và ngày kết thúc.");
      return number(dateDifference(day(0), day(1), unit as "d" | "m" | "y"));
    }
  }
}

const plainLabel = (value: string) => value.trim().replace(/\s+/g, " ").toUpperCase();
const columnIndexes = new WeakMap<PayrollData, Map<string, number>>();

function dataColumn(data: PayrollData, label: string) {
  let indexes = columnIndexes.get(data);
  if (!indexes) columnIndexes.set(data, indexes = new Map(data.columns.map((column, index) => [plainLabel(column), index])));
  const index = indexes.get(plainLabel(label));
  if (index === undefined) throw new PayrollFormulaError(`Dữ liệu đã import không có cột "${label}".`);
  return index;
}

function dataValue(name: DataFunction, args: (Expression | undefined)[], values: ReadonlyMap<string, PayrollScalar>, context: PayrollFormulaContext): PayrollScalar {
  const [keyword, label] = args.map((arg) => arg?.kind === "literal" ? String(arg.value) : "");
  const data = context.data?.get(keyword.trim().toUpperCase());
  if (!data) throw new PayrollFormulaError(`Chưa import dữ liệu có từ khóa ${keyword}.`);
  const index = dataColumn(data, label);
  const rows = args[2] ? data.rows.filter((cells) => !payrollNumeric(evaluate(args[2]!, values, context, { data, cells })).isZero()) : data.rows;
  const cells = rows.map((row) => row[index] ?? "");
  if (name === "GET_DATA_VALUE") {
    const cell = cells[0] ?? "";
    return !cell ? new PayrollDecimal(0) : isSignedNumber(cell) ? new PayrollDecimal(cell) : cell;
  }
  const numbers = cells.filter(Boolean).map((cell) => {
    if (!isSignedNumber(cell)) throw new PayrollFormulaError(`Cột "${label}" của dữ liệu ${keyword} có giá trị không phải số.`);
    return new PayrollDecimal(cell);
  });
  return summarize(name, numbers);
}

function comparison(left: PayrollScalar, right: PayrollScalar) {
  if (typeof left === "string" || typeof right === "string") {
    if (typeof left !== "string" || typeof right !== "string") throw new PayrollFormulaError("So sánh cần hai giá trị cùng kiểu.");
    return left.toUpperCase().localeCompare(right.toUpperCase(), "vi");
  }
  return left.comparedTo(right);
}

const plainText = (value: PayrollScalar) => (typeof value === "string" ? value : value.toFixed()).toUpperCase();

function power(base: Prisma.Decimal, exponent: Prisma.Decimal) {
  if (exponent.abs().gt(100)) throw new PayrollFormulaError("Số mũ cần nằm trong khoảng -100 đến 100.");
  const value = base.pow(exponent);
  if (!value.isFinite() || value.abs().gte("1e30")) throw new PayrollFormulaError("Phép mũ cho kết quả không hợp lệ.");
  return value;
}

function evaluate(expression: Expression, values: ReadonlyMap<string, PayrollScalar>, context: PayrollFormulaContext, row?: DataRow): PayrollScalar {
  switch (expression.kind) {
    case "literal": return expression.value;
    case "reference": {
      if (row && "sheet" in row) return sheetCell(row.sheet, expression.name);
      const value = values.get(expression.name);
      if (value === undefined) throw new PayrollFormulaError(`Thiếu giá trị cột ${expression.name}.`);
      return value;
    }
    case "negative": return payrollNumeric(evaluate(expression.expression, values, context, row)).negated();
    case "not": return new PayrollDecimal(payrollNumeric(evaluate(expression.expression, values, context, row)).isZero() ? 1 : 0);
    case "list": throw new PayrollFormulaError("Mảng chỉ dùng với phép in và not in.");
    case "binary": {
      const left = evaluate(expression.left, values, context, row);
      if (expression.operator === "&&" || expression.operator === "||") {
        const holds = !payrollNumeric(left).isZero();
        if (holds === (expression.operator === "||")) return new PayrollDecimal(holds ? 1 : 0);
        return new PayrollDecimal(payrollNumeric(evaluate(expression.right, values, context, row)).isZero() ? 0 : 1);
      }
      const compare = row ? dataComparison : comparison;
      if (expression.right.kind === "list") {
        const found = expression.right.items.some((item) => compare(left, evaluate(item, values, context, row)) === 0);
        return new PayrollDecimal(found === (expression.operator === "IN") ? 1 : 0);
      }
      const right = evaluate(expression.right, values, context, row);
      let result: boolean;
      switch (expression.operator) {
        case "=": result = compare(left, right) === 0; break;
        case "<>":
        case "!=": result = compare(left, right) !== 0; break;
        case "<": result = compare(left, right) < 0; break;
        case ">": result = compare(left, right) > 0; break;
        case "<=": result = compare(left, right) <= 0; break;
        case ">=": result = compare(left, right) >= 0; break;
        case "CONTAIN": result = plainText(left).includes(plainText(right)); break;
        case "START": result = plainText(left).startsWith(plainText(right)); break;
        case "END": result = plainText(left).endsWith(plainText(right)); break;
        case "+": return payrollNumeric(left).plus(payrollNumeric(right));
        case "-": return payrollNumeric(left).minus(payrollNumeric(right));
        case "*": return payrollNumeric(left).times(payrollNumeric(right));
        case "/": {
          const divisor = payrollNumeric(right);
          if (divisor.isZero()) throw new PayrollFormulaError("Không thể chia cho 0.");
          return payrollNumeric(left).div(divisor);
        }
        case "%": {
          const divisor = payrollNumeric(right);
          if (divisor.isZero()) throw new PayrollFormulaError("Không thể chia cho 0.");
          return payrollNumeric(left).mod(divisor);
        }
        case "^": return power(payrollNumeric(left), payrollNumeric(right));
        default: throw new PayrollFormulaError("Công thức sai cú pháp.");
      }
      return new PayrollDecimal(result ? 1 : 0);
    }
    case "call": {
      if (expression.name === "IF") {
        const condition = payrollNumeric(evaluate(expression.args[0]!, values, context, row));
        return evaluate(expression.args[condition.isZero() ? 2 : 1]!, values, context, row);
      }
      if (isDataFunction(expression.name)) return dataValue(expression.name, expression.args, values, context);
      if (expression.name === "DATA_FIELD") {
        const label = expression.args[0];
        if (!row || "sheet" in row) throw new PayrollFormulaError("DATA_FIELD chỉ dùng trong điều kiện của hàm lấy dữ liệu.");
        return row.cells[dataColumn(row.data, label?.kind === "literal" ? String(label.value) : "")] ?? "";
      }
      if (isPayrollFunction(expression.name)) return payrollValue(expression.name, expression.args, values, context);
      if (isSplitFunction(expression.name)) {
        const { name: keyword } = expression.args[0] as { name: string };
        const rows = context.segments?.map((segment) => segment.get(keyword)) ?? [values.get(keyword)];
        const result = summarize(expression.name, rows.map((value) => {
          if (value === undefined) throw new PayrollFormulaError(`Thiếu giá trị cột ${keyword}.`);
          return payrollNumeric(value);
        }));
        return expression.name === "SUB_AVG" ? result.toDecimalPlaces(2, PayrollDecimal.ROUND_HALF_UP) : result;
      }
      if (isDateFunction(expression.name)) {
        return dateValue(expression.name, expression.args.map((arg) => arg && evaluate(arg, values, context, row)), context.today ?? localDate(Date.now(), "Asia/Ho_Chi_Minh"));
      }
      if (expression.name === "UPPER" || expression.name === "REMOVE_ACCENT") {
        const value = evaluate(expression.args[0]!, values, context, row);
        const text = typeof value === "string" ? value : value.toFixed();
        return expression.name === "UPPER" ? text.toLocaleUpperCase("vi") : text.normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d").replaceAll("Đ", "D").normalize("NFC");
      }
      const args = expression.args.map((arg) => arg ? payrollNumeric(evaluate(arg, values, context, row)) : new PayrollDecimal(0));
      switch (expression.name) {
        case "SA_PIT":
        case "SA_RATE_TAX":
          if (!context.month) throw new PayrollFormulaError(`${expression.name} cần tháng của kỳ lương.`);
          return expression.name === "SA_PIT" ? personalIncomeTax(args[0], context.month) : new PayrollDecimal(personalIncomeTaxRate(args[0], context.month));
        case "AVG": return summarize("AVG", args);
        case "FLOOR": return args[0].toDecimalPlaces(0, PayrollDecimal.ROUND_FLOOR);
        case "SAFE_DIV": return args[1].isZero() ? args[2] ?? new PayrollDecimal(0) : args[0].div(args[1]);
        case "SUM": return PayrollDecimal.sum(...args);
        case "MIN": return PayrollDecimal.min(...args);
        case "MAX": return PayrollDecimal.max(...args);
        case "CEIL": return args[0].toDecimalPlaces(0, PayrollDecimal.ROUND_CEIL);
        case "ROUND": {
          const places = args[1] ?? new PayrollDecimal(0);
          if (!places.isInteger() || places.lt(-10) || places.gt(10)) {
            throw new PayrollFormulaError("ROUND cần số chữ số làm tròn nguyên từ -10 đến 10.");
          }
          if (places.isNegative()) {
            const scale = new PayrollDecimal(10).pow(places.negated());
            return args[0].div(scale).toDecimalPlaces(0, PayrollDecimal.ROUND_HALF_UP).times(scale);
          }
          return args[0].toDecimalPlaces(places.toNumber(), PayrollDecimal.ROUND_HALF_UP);
        }
      }
    }
  }
}
