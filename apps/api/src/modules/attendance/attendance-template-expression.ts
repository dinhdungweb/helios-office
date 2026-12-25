import { PayrollDecimal, PayrollFormulaError, parsePayrollNumber, payrollNumeric, type PayrollScalar } from "../payroll/payroll-expression";

// Attendance tables are evaluated as data, never JavaScript. Keep payroll's decimal
// arithmetic and error contract while adding typed table ranges and lazy branches.
type Value = PayrollScalar | PayrollScalar[];
type Ref = { scope?: string; key: string };
type Node = { kind: "literal"; value: PayrollScalar } | { kind: "ref"; ref: Ref } |
  { kind: "unary"; sign: string; child: Node } | { kind: "binary"; op: string; left: Node; right: Node } |
  { kind: "call"; name: string; args: Node[] };
// Long enough for the nested penalty rules written in 1Office, which sets no limit.
export const ATTENDANCE_EXPRESSION_LIMIT = 4000;
const precedence: Record<string, number> = { "=": 0, "<>": 0, "<": 0, ">": 0, "<=": 0, ">=": 0, "&": 1, "+": 2, "-": 2, "*": 3, "/": 3, "^": 4 };
const arity: Record<string, readonly [number, number]> = {
  IF: [3, 3], IFERROR: [2, 2], AND: [1, 30], OR: [1, 30], NOT: [1, 1],
  SUM: [1, 30], MIN: [1, 30], MAX: [1, 30], COUNT: [1, 30], COUNTA: [1, 30], AVERAGE: [1, 30],
  SUMIF: [2, 3], SUMIFS: [3, 31], COUNTIF: [2, 2], COUNTIFS: [2, 30], AVERAGEIF: [2, 3], AVERAGEIFS: [3, 31],
  ROUND: [2, 2], ROUNDUP: [2, 2], ROUNDDOWN: [2, 2], ABS: [1, 1], INT: [1, 1], MOD: [2, 2], CEILING: [2, 2], FLOOR: [2, 2],
  DATE: [3, 3], DATEVALUE: [1, 1], DAY: [1, 1], MONTH: [1, 1], YEAR: [1, 1], WEEKDAY: [1, 2], HOUR: [1, 1], MINUTE: [1, 1], SECOND: [1, 1],
  LEN: [1, 1], UPPER: [1, 1], LOWER: [1, 1], TRIM: [1, 1], CONCATENATE: [1, 30], LEFT: [1, 2], RIGHT: [1, 2], MID: [3, 3], VALUE: [1, 1],
};
const aggregates = new Set(["SUM", "MIN", "MAX", "COUNT", "COUNTA", "AVERAGE", "AND", "OR"]);
/** Whether this argument accepts a range. Everywhere else a spreadsheet reads one value. */
export function takesRange(name: string, argument: number) {
  if (aggregates.has(name)) return true;
  if (name === "COUNTIFS") return argument % 2 === 0;
  if (name === "SUMIFS" || name === "AVERAGEIFS") return argument === 0 || argument % 2 === 1;
  return ["SUMIF", "COUNTIF", "AVERAGEIF"].includes(name) && argument !== 1;
}
const scalar = (value: Value): PayrollScalar => {
  if (Array.isArray(value)) throw new PayrollFormulaError("Tham chiếu bảng cần nằm trong hàm tổng hợp hoặc điều kiện.");
  return value;
};
const decimal = (value: Value) => payrollNumeric(scalar(value));
const list = (value: Value) => Array.isArray(value) ? value : [value];
const text = (value: Value) => scalar(value).toString();
const truth = (value: Value) => typeof value === "string" ? value.length > 0 : !decimal(value).isZero();
function compare(left: PayrollScalar, right: PayrollScalar) {
  // Trial 571 orders a blank monthly cell before a number. It is still
  // text for arithmetic, so IFERROR can catch a missing amount.
  if (left === "" && typeof right !== "string") return -1;
  if (right === "" && typeof left !== "string") return 1;
  if (typeof left === "string" || typeof right === "string") {
    if (typeof left !== "string" || typeof right !== "string") throw new PayrollFormulaError("So sánh cần hai giá trị cùng kiểu.");
    return left.toLocaleUpperCase("vi").localeCompare(right.toLocaleUpperCase("vi"), "vi");
  }
  return left.comparedTo(right);
}
function matches(value: PayrollScalar, condition: PayrollScalar): boolean {
  if (typeof condition !== "string") return typeof value !== "string" && value.eq(condition);
  const parsed = /^(<=|>=|<>|=|<|>)?(.*)$/s.exec(condition)!;
  const op = parsed[1] ?? "=", literal = parsed[2];
  let target: PayrollScalar = literal;
  if (typeof value !== "string" && /^-?\d+(?:\.\d+)?$/.test(literal)) target = new PayrollDecimal(literal);
  if (typeof value !== typeof target) return op === "<>";
  if (typeof value === "string" && typeof target === "string" && (op === "=" || op === "<>") && /[*?~]/.test(target)) {
    let pattern = "";
    for (let i = 0; i < target.length; i++) {
      const char = target[i];
      if (char === "~" && i + 1 < target.length) pattern += target[++i].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      else pattern += char === "*" ? ".*" : char === "?" ? "." : char.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }
    const found = new RegExp(`^${pattern}$`, "iu").test(value);
    return op === "<>" ? !found : found;
  }
  const result = compare(value, target);
  return op === "<>" ? result !== 0 : op === ">" ? result > 0 : op === "<" ? result < 0 : op === ">=" ? result >= 0 : op === "<=" ? result <= 0 : result === 0;
}
function conditional(name: string, args: Value[]): PayrollScalar {
  const single = name.endsWith("IF"), count = name.startsWith("COUNT"), average = name.startsWith("AVERAGE");
  const output = count ? null : list(single ? args[2] ?? args[0] : args[0]);
  const pairs: Array<{ values: PayrollScalar[]; criterion: PayrollScalar }> = [];
  if (single) pairs.push({ values: list(args[0]), criterion: scalar(args[1]) });
  else for (let i = count ? 0 : 1; i < args.length; i += 2) pairs.push({ values: list(args[i]), criterion: scalar(args[i + 1]) });
  const length = pairs[0].values.length;
  if (pairs.some(pair => pair.values.length !== length) || output && output.length !== length) throw new PayrollFormulaError("Các vùng điều kiện phải có cùng số dòng.");
  let total = new PayrollDecimal(0), found = 0;
  for (let i = 0; i < length; i++) if (pairs.every(pair => matches(pair.values[i], pair.criterion))) {
    if (count) found++;
    else if (output && typeof output[i] !== "string") { total = total.plus(payrollNumeric(output[i])); found++; }
  }
  if (average && !found) throw new PayrollFormulaError("Không có dòng phù hợp để tính trung bình.");
  return count ? new PayrollDecimal(found) : average ? total.div(found) : total;
}
function dateParts(value: Value) {
  const input = text(value), parsed = /^\d{4}-\d{2}-\d{2}/.test(input) ? Date.parse(input.slice(0, 10) + "T00:00:00Z") : NaN;
  if (!Number.isFinite(parsed)) throw new PayrollFormulaError("Ngày phải có định dạng YYYY-MM-DD.");
  return new Date(parsed);
}

export function compileAttendanceExpression(input: string, sheet?: string) {
  const source = input.trim().replace(/^=/, "");
  if (!source || source.length > ATTENDANCE_EXPRESSION_LIMIT) throw new PayrollFormulaError("Công thức cần có từ 1 đến 4.000 ký tự.");
  const tokens = source.match(/"(?:[^"]|"")*"|\d+(?:\.\d+)?|[A-Z][A-Z0-9_]*|<=|>=|<>|[^\s]/gi) ?? [];
  const references = new Set<string>(), tableReferences: Ref[] = [];
  const shiftRanges = new Set<number>();
  let cursor = 0;
  const consume = (token: string) => tokens[cursor] === token && Boolean(++cursor);
  function parse(min = 0, depth = 0): Node {
    if (depth > 64) throw new PayrollFormulaError("Công thức lồng quá nhiều cấp.");
    const raw = tokens[cursor++], token = raw?.startsWith('"') ? raw : raw?.toUpperCase();
    let left: Node;
    if (token === "+" || token === "-") left = { kind: "unary", sign: token, child: parse(4, depth + 1) };
    else if (token === "(") { left = parse(0, depth + 1); if (!consume(")")) throw new PayrollFormulaError("Công thức thiếu dấu đóng ngoặc."); }
    else if (token && /^\d+(?:\.\d+)?$/.test(token)) left = { kind: "literal", value: parsePayrollNumber(token) };
    else if (token?.startsWith('"') && token.endsWith('"') && token.length >= 2) left = { kind: "literal", value: token.slice(1, -1).replaceAll('""', '"') };
    else if (token && /^[A-Z][A-Z0-9_]{0,39}$/.test(token)) {
      if (consume("(")) {
        if (!Object.hasOwn(arity, token)) throw new PayrollFormulaError(`Hàm ${token} chưa được hỗ trợ.`);
        const args: Node[] = [];
        if (!consume(")")) {
          do {
            let start = cursor;
            const arg = parse(0, depth + 1);
            // Trial 590 treats a bare column in a SHIFTS COUNTIFS range slot
            // like SHIFTS!column. Criteria and expressions still read this row.
            if (sheet === "SHIFTS" && token === "COUNTIFS" && takesRange(token, args.length)
                && arg.kind === "ref" && !arg.ref.scope) {
              arg.ref.scope = sheet;
              while (tokens[start] === "(") start++;
              shiftRanges.add(start);
            }
            args.push(arg);
          } while (consume(",") || consume(";"));
          if (!consume(")")) throw new PayrollFormulaError("Hàm thiếu dấu đóng ngoặc.");
        }
        const [low, high] = arity[token];
        if (args.length < low || args.length > high || token.endsWith("IFS") && args.length % 2 !== (token === "COUNTIFS" ? 0 : 1)) throw new PayrollFormulaError(`Sai số đối số của hàm ${token}.`);
        left = { kind: "call", name: token, args };
      } else {
        let ref: Ref = { key: token };
        if (consume("!")) {
          const key = tokens[cursor++]?.toUpperCase();
          if (!key || !/^[A-Z][A-Z0-9_]{0,39}$/.test(key)) throw new PayrollFormulaError("Tham chiếu bảng không hợp lệ.");
          ref = { scope: token, key }; tableReferences.push(ref);
        } else if (token !== "TRUE" && token !== "FALSE") references.add(token);
        left = !ref.scope && (token === "TRUE" || token === "FALSE") ? { kind: "literal", value: new PayrollDecimal(token === "TRUE" ? 1 : 0) } : { kind: "ref", ref };
      }
    } else throw new PayrollFormulaError("Công thức sai cú pháp.");
    while (Object.hasOwn(precedence, tokens[cursor]) && precedence[tokens[cursor]] >= min) {
      const op = tokens[cursor++], priority = precedence[op];
      left = { kind: "binary", op, left, right: parse(priority + (op === "^" ? 0 : 1), depth + 1) };
    }
    return left;
  }
  const ast = parse();
  if (cursor !== tokens.length) throw new PayrollFormulaError("Công thức còn ký tự sau biểu thức.");
  return {
    references, tableReferences,
    // Use the same parsed range positions when emitting live Excel formulas.
    tokens: shiftRanges.size ? tokens.flatMap((t, i) => shiftRanges.has(i) ? ["SHIFTS", "!", t] : [t]) : tokens,
    // `single` marks a place that reads one value. As in a spreadsheet, a formula may
    // name its own table there (SHIFTS!LATE_MINUTE=0 inside SHIFTS) to mean this row.
    evaluate(resolve: (ref: Ref, single: boolean) => Value): PayrollScalar {
      let steps = 0;
      function visit(node: Node, single = false): Value {
        if (++steps > 10000) throw new PayrollFormulaError("Công thức vượt giới hạn tính toán.");
        if (node.kind === "literal") return node.value;
        if (node.kind === "ref") return resolve(node.ref, single);
        if (node.kind === "unary") { const value = decimal(visit(node.child, true)); return node.sign === "-" ? value.negated() : value; }
        if (node.kind === "binary") {
          const left = scalar(visit(node.left, true)), right = scalar(visit(node.right, true));
          if (node.op === "&") return left.toString() + right.toString();
          if (node.op === "+") return payrollNumeric(left).plus(payrollNumeric(right));
          if (node.op === "-") return payrollNumeric(left).minus(payrollNumeric(right));
          if (node.op === "*") return payrollNumeric(left).times(payrollNumeric(right));
          if (node.op === "/") { if (payrollNumeric(right).isZero()) throw new PayrollFormulaError("Không thể chia cho 0."); return payrollNumeric(left).div(payrollNumeric(right)); }
          if (node.op === "^") {
            const power = payrollNumeric(right); if (!power.isInteger() || power.abs().gt(100)) throw new PayrollFormulaError("Số mũ phải nguyên từ -100 đến 100.");
            return payrollNumeric(left).pow(power.toNumber());
          }
          const result = compare(left, right);
          return new PayrollDecimal((node.op === "=" ? result === 0 : node.op === "<>" ? result !== 0 : node.op === "<" ? result < 0 : node.op === ">" ? result > 0 : node.op === "<=" ? result <= 0 : result >= 0) ? 1 : 0);
        }
        const { name } = node;
        if (name === "IF") return visit(node.args[truth(visit(node.args[0], true)) ? 1 : 2], single);
        if (name === "IFERROR") { try { return visit(node.args[0], single); } catch { return visit(node.args[1], single); } }
        if (name === "AND" || name === "OR") return new PayrollDecimal((name === "AND" ? node.args.every(arg => truth(visit(arg))) : node.args.some(arg => truth(visit(arg)))) ? 1 : 0);
        const args = node.args.map((arg, i) => visit(arg, !takesRange(name, i)));
        if (["SUMIF", "SUMIFS", "COUNTIF", "COUNTIFS", "AVERAGEIF", "AVERAGEIFS"].includes(name)) return conditional(name, args);
        if (["SUM", "MIN", "MAX", "COUNT", "COUNTA", "AVERAGE"].includes(name)) {
          const values = args.flatMap(list), numbers = values.filter(value => typeof value !== "string").map(payrollNumeric);
          if (name === "COUNT" || name === "COUNTA") return new PayrollDecimal(name === "COUNT" ? numbers.length : values.filter(value => value !== "").length);
          if (!numbers.length) { if (name === "AVERAGE") throw new PayrollFormulaError("Không có số để tính trung bình."); return new PayrollDecimal(0); }
          return name === "SUM" ? PayrollDecimal.sum(...numbers) : name === "MIN" ? PayrollDecimal.min(...numbers) : name === "MAX" ? PayrollDecimal.max(...numbers) : PayrollDecimal.sum(...numbers).div(numbers.length);
        }
        if (name.startsWith("ROUND")) {
          const places = decimal(args[1]); if (!places.isInteger() || places.lt(-10) || places.gt(10)) throw new PayrollFormulaError("Số chữ số làm tròn phải nguyên từ -10 đến 10.");
          const scale = new PayrollDecimal(10).pow(places), mode = name === "ROUNDUP" ? PayrollDecimal.ROUND_UP : name === "ROUNDDOWN" ? PayrollDecimal.ROUND_DOWN : PayrollDecimal.ROUND_HALF_UP;
          return decimal(args[0]).times(scale).toDecimalPlaces(0, mode).div(scale);
        }
        if (name === "NOT") return new PayrollDecimal(truth(args[0]) ? 0 : 1);
        if (name === "ABS") return decimal(args[0]).abs();
        if (name === "INT") return decimal(args[0]).floor();
        if (name === "MOD" || name === "CEILING" || name === "FLOOR") {
          const a = decimal(args[0]), b = decimal(args[1]); if (b.isZero()) throw new PayrollFormulaError("Không thể chia cho 0.");
          return name === "MOD" ? a.minus(a.div(b).floor().times(b)) : (name === "CEILING" ? a.div(b).ceil() : a.div(b).floor()).times(b);
        }
        if (name === "DATE") {
          const values = args.map(arg => decimal(arg).toNumber());
          if (values.some(value => !Number.isInteger(value)) || values[0] < 1900 || values[0] > 2199 || Math.abs(values[1]) > 120 || Math.abs(values[2]) > 366) throw new PayrollFormulaError("Ngày ngoài giới hạn.");
          return new Date(Date.UTC(values[0], values[1] - 1, values[2])).toISOString().slice(0, 10);
        }
        // Same serial number as a spreadsheet: day 0 is 30/12/1899.
        if (name === "DATEVALUE") return new PayrollDecimal(dateParts(args[0]).getTime() / 86_400_000 + 25569);
        if (["DAY", "MONTH", "YEAR", "WEEKDAY"].includes(name)) {
          const date = dateParts(args[0]);
          if (name === "WEEKDAY") { const mode = args[1] ? decimal(args[1]).toNumber() : 1; if (![1, 2, 3].includes(mode)) throw new PayrollFormulaError("WEEKDAY chỉ nhận kiểu 1, 2 hoặc 3."); return new PayrollDecimal(mode === 1 ? date.getUTCDay() + 1 : (date.getUTCDay() + 6) % 7 + (mode === 2 ? 1 : 0)); }
          return new PayrollDecimal(name === "DAY" ? date.getUTCDate() : name === "MONTH" ? date.getUTCMonth() + 1 : date.getUTCFullYear());
        }
        if (["HOUR", "MINUTE", "SECOND"].includes(name)) {
          const match = /(?:^|[T ])(\d{2}):(\d{2})(?::(\d{2}))?(?:$|[.+Z-])/.exec(text(args[0]));
          if (!match || Number(match[1]) > 23 || Number(match[2]) > 59 || Number(match[3] ?? 0) > 59) throw new PayrollFormulaError("Giờ không hợp lệ.");
          return new PayrollDecimal(Number(match[name === "HOUR" ? 1 : name === "MINUTE" ? 2 : 3] ?? 0));
        }
        const value = text(args[0]);
        if (name === "LEN") return new PayrollDecimal(value.length);
        if (name === "UPPER") return value.toLocaleUpperCase("vi");
        if (name === "LOWER") return value.toLocaleLowerCase("vi");
        if (name === "TRIM") return value.trim().replace(/\s+/g, " ");
        if (name === "CONCATENATE") return args.map(text).join("");
        if (name === "VALUE") return parsePayrollNumber(value);
        const n = args[name === "MID" ? 2 : 1] ? decimal(args[name === "MID" ? 2 : 1]).toNumber() : 1;
        if (!Number.isInteger(n) || n < 0 || n > 10000) throw new PayrollFormulaError("Số ký tự không hợp lệ.");
        if (name === "LEFT") return value.slice(0, n);
        if (name === "RIGHT") return n === 0 ? "" : value.slice(-n);
        const start = decimal(args[1]).toNumber();
        if (!Number.isInteger(start) || start < 1) throw new PayrollFormulaError("Vị trí bắt đầu phải là số nguyên dương.");
        return value.slice(start - 1, start - 1 + n);
      }
      const result = scalar(visit(ast, true));
      if (typeof result === "string" ? result.length > 10000 : !result.isFinite() || result.abs().gt("1e12")) throw new PayrollFormulaError("Kết quả ngoài giới hạn.");
      return result;
    },
  };
}
