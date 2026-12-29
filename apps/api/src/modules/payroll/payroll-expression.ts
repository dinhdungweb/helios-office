import { Prisma } from "@prisma/client";
import { personalIncomeTax } from "./personal-income-tax";

export const PayrollDecimal = Prisma.Decimal.clone({ precision: 40 });
export class PayrollFormulaError extends Error {}

const operators = { "||": -2, "&&": -1, "=": 0, "<>": 0, "!=": 0, "<": 0, ">": 0, "<=": 0, ">=": 0, IN: 0, "NOT IN": 0, CONTAIN: 0, START: 0, END: 0,
  "+": 1, "-": 1, "*": 2, "/": 2, "%": 2, "^": 3 } as const;
type Operator = keyof typeof operators;
const dataFunctions = ["GET_DATA_VALUE", "SUM_DATA_VALUE", "MIN_DATA_VALUE", "MAX_DATA_VALUE", "AVG_DATA_VALUE"] as const;
type DataFunction = (typeof dataFunctions)[number];
type FunctionName = "SUM" | "MIN" | "MAX" | "ROUND" | "IF" | "CEIL" | "SA_PIT" | "DATA_FIELD" | DataFunction;
const isDataFunction = (name: string): name is DataFunction => (dataFunctions as readonly string[]).includes(name);
export type PayrollScalar = Prisma.Decimal | string;
export type PayrollData = { columns: string[]; rows: string[][] };
export type PayrollFormulaContext = {
  // YYYY-MM of the payroll cycle; picks the tax brackets.
  month?: string;
  data?: ReadonlyMap<string, PayrollData>;
};
type DataRow = { data: PayrollData; cells: string[] };
type Expression =
  | { kind: "literal"; value: PayrollScalar }
  | { kind: "reference"; name: string }
  | { kind: "negative" | "not"; expression: Expression }
  | { kind: "list"; items: Expression[] }
  | { kind: "binary"; operator: Operator; left: Expression; right: Expression }
  | { kind: "call"; name: FunctionName; args: Expression[] };

const isNumber = /^\d{1,20}(?:\.\d{1,10})?$/;
const isSignedNumber = (text: string) => isNumber.test(text.startsWith("-") ? text.slice(1) : text);
const isName = /^[A-Z][A-Z0-9_]{0,39}$/;
const functions: Record<FunctionName, [number, number]> = { SUM: [1, 20], MIN: [1, 20], MAX: [1, 20], ROUND: [2, 2], IF: [3, 3], CEIL: [1, 1], SA_PIT: [1, 1], DATA_FIELD: [1, 1],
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
  let usesData = false;
  let usesMonth = false;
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
        const args: Expression[] = [];
        if (!consume(")")) {
          do {
            const outer = inCondition;
            if (isDataFunction(name)) inCondition = args.length === 2;
            args.push(parse());
            inCondition = outer;
          } while (consume(",") || consume(";"));
          if (!consume(")")) throw new PayrollFormulaError("Hàm thiếu dấu đóng ngoặc.");
        }
        const [minArgs, maxArgs] = functions[name];
        if (args.length < minArgs || args.length > maxArgs) throw new PayrollFormulaError(`Sai số đối số của hàm ${name}.`);
        if (name === "SA_PIT") usesMonth = true;
        if (isDataFunction(name) || name === "DATA_FIELD") {
          usesData = true;
          if (args.slice(0, 2).some((arg) => arg.kind !== "literal" || typeof arg.value !== "string")) {
            throw new PayrollFormulaError(`Hàm ${name} cần tên dữ liệu và tên cột đặt trong dấu ngoặc kép.`);
          }
        }
        left = { kind: "call", name, args };
      } else if (token === "TRUE" || token === "FALSE") {
        left = { kind: "literal", value: new PayrollDecimal(token === "TRUE" ? 1 : 0) };
      } else {
        references.add(token);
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
  return { references, usesData, usesMonth,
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

const plainLabel = (value: string) => value.trim().replace(/\s+/g, " ").toUpperCase();
const columnIndexes = new WeakMap<PayrollData, Map<string, number>>();

function dataColumn(data: PayrollData, label: string) {
  let indexes = columnIndexes.get(data);
  if (!indexes) columnIndexes.set(data, indexes = new Map(data.columns.map((column, index) => [plainLabel(column), index])));
  const index = indexes.get(plainLabel(label));
  if (index === undefined) throw new PayrollFormulaError(`Dữ liệu đã import không có cột "${label}".`);
  return index;
}

function dataValue(name: DataFunction, args: Expression[], values: ReadonlyMap<string, PayrollScalar>, context: PayrollFormulaContext): PayrollScalar {
  const [keyword, label] = args.map((arg) => arg.kind === "literal" ? String(arg.value) : "");
  const data = context.data?.get(keyword.trim().toUpperCase());
  if (!data) throw new PayrollFormulaError(`Chưa import dữ liệu có từ khóa ${keyword}.`);
  const index = dataColumn(data, label);
  const rows = args[2] ? data.rows.filter((cells) => !payrollNumeric(evaluate(args[2], values, context, { data, cells })).isZero()) : data.rows;
  const cells = rows.map((row) => row[index] ?? "");
  if (name === "GET_DATA_VALUE") {
    const cell = cells[0] ?? "";
    return !cell ? new PayrollDecimal(0) : isSignedNumber(cell) ? new PayrollDecimal(cell) : cell;
  }
  const numbers = cells.filter(Boolean).map((cell) => {
    if (!isSignedNumber(cell)) throw new PayrollFormulaError(`Cột "${label}" của dữ liệu ${keyword} có giá trị không phải số.`);
    return new PayrollDecimal(cell);
  });
  if (!numbers.length) return new PayrollDecimal(0);
  switch (name) {
    case "SUM_DATA_VALUE": return PayrollDecimal.sum(...numbers);
    case "MIN_DATA_VALUE": return PayrollDecimal.min(...numbers);
    case "MAX_DATA_VALUE": return PayrollDecimal.max(...numbers);
    case "AVG_DATA_VALUE": return PayrollDecimal.sum(...numbers).div(numbers.length);
  }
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
        const condition = payrollNumeric(evaluate(expression.args[0], values, context, row));
        return evaluate(expression.args[condition.isZero() ? 2 : 1], values, context, row);
      }
      if (isDataFunction(expression.name)) return dataValue(expression.name, expression.args, values, context);
      if (expression.name === "DATA_FIELD") {
        const label = expression.args[0];
        return row!.cells[dataColumn(row!.data, label.kind === "literal" ? String(label.value) : "")] ?? "";
      }
      const args = expression.args.map((arg) => payrollNumeric(evaluate(arg, values, context, row)));
      switch (expression.name) {
        case "SA_PIT":
          if (!context.month) throw new PayrollFormulaError("SA_PIT cần tháng của kỳ lương.");
          return personalIncomeTax(args[0], context.month);
        case "SUM": return PayrollDecimal.sum(...args);
        case "MIN": return PayrollDecimal.min(...args);
        case "MAX": return PayrollDecimal.max(...args);
        case "CEIL": return args[0].toDecimalPlaces(0, PayrollDecimal.ROUND_CEIL);
        case "ROUND": {
          const places = args[1];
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
