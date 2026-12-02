import { Prisma } from "@prisma/client";

export const PayrollDecimal = Prisma.Decimal.clone({ precision: 40 });
export class PayrollFormulaError extends Error {}

const operators = { "+": 1, "-": 1, "*": 2, "/": 2 } as const;
type Operator = keyof typeof operators;
type FunctionName = "SUM" | "MIN" | "MAX" | "ROUND";
type Expression =
  | { kind: "number"; value: Prisma.Decimal }
  | { kind: "reference"; name: string }
  | { kind: "negative"; expression: Expression }
  | { kind: "binary"; operator: Operator; left: Expression; right: Expression }
  | { kind: "call"; name: FunctionName; args: Expression[] };

const isNumber = /^\d{1,20}(?:\.\d{1,10})?$/;
const isName = /^[A-Z][A-Z0-9_]{0,39}$/;
const functions: Record<FunctionName, [number, number]> = { SUM: [1, 20], MIN: [1, 20], MAX: [1, 20], ROUND: [2, 2] };

export function parsePayrollNumber(text: unknown) {
  if (typeof text !== "string" || !isNumber.test(text.startsWith("-") ? text.slice(1) : text)) {
    throw new PayrollFormulaError("Dùng số thập phân với dấu chấm và tối đa 10 chữ số sau dấu chấm.");
  }
  return new PayrollDecimal(text);
}

export function compilePayrollExpression(input: string) {
  const source = input.trim().replace(/^=/, "").toUpperCase();
  if (!source || source.length > 500) throw new PayrollFormulaError("Công thức cần có từ 1 đến 500 ký tự.");
  const tokens = source.match(/\d+(?:\.\d+)?|[A-Z][A-Z0-9_]*|[^\s]/g) ?? [];
  const references = new Set<string>();
  let cursor = 0;
  const next = () => tokens[cursor++];
  const consume = (token: string) => tokens[cursor] === token && Boolean(next());

  function parse(min = 0): Expression {
    const token = next();
    let left: Expression;
    if (token === "-" || token === "+") {
      const expression = parse(3);
      left = token === "-" ? { kind: "negative", expression } : expression;
    } else if (token === "(") {
      left = parse();
      if (!consume(")")) throw new PayrollFormulaError("Công thức thiếu dấu đóng ngoặc.");
    } else if (token && isNumber.test(token)) {
      left = { kind: "number", value: parsePayrollNumber(token) };
    } else if (token && isName.test(token)) {
      if (consume("(")) {
        if (!Object.hasOwn(functions, token)) throw new PayrollFormulaError(`Hàm ${token} chưa được hỗ trợ.`);
        const name = token as FunctionName;
        const args: Expression[] = [];
        if (!consume(")")) {
          do { args.push(parse()); } while (consume(",") || consume(";"));
          if (!consume(")")) throw new PayrollFormulaError("Hàm thiếu dấu đóng ngoặc.");
        }
        const [minArgs, maxArgs] = functions[name];
        if (args.length < minArgs || args.length > maxArgs) throw new PayrollFormulaError(`Sai số đối số của hàm ${name}.`);
        left = { kind: "call", name, args };
      } else {
        references.add(token);
        left = { kind: "reference", name: token };
      }
    } else {
      throw new PayrollFormulaError("Công thức sai cú pháp.");
    }

    while (Object.hasOwn(operators, tokens[cursor])) {
      const operator = tokens[cursor] as Operator;
      const priority = operators[operator];
      if (priority < min) break;
      next();
      left = { kind: "binary", operator, left, right: parse(priority + 1) };
    }
    return left;
  }
  const expression = parse();
  if (cursor !== tokens.length) throw new PayrollFormulaError("Công thức còn ký tự sau biểu thức.");
  return { references, evaluate: (values: ReadonlyMap<string, Prisma.Decimal>) => evaluate(expression, values) };
}

function evaluate(expression: Expression, values: ReadonlyMap<string, Prisma.Decimal>): Prisma.Decimal {
  switch (expression.kind) {
    case "number": return expression.value;
    case "reference": {
      const value = values.get(expression.name);
      if (value === undefined) throw new PayrollFormulaError(`Thiếu giá trị cột ${expression.name}.`);
      return value;
    }
    case "negative": return evaluate(expression.expression, values).negated();
    case "binary": {
      const left = evaluate(expression.left, values);
      const right = evaluate(expression.right, values);
      switch (expression.operator) {
        case "+": return left.plus(right);
        case "-": return left.minus(right);
        case "*": return left.times(right);
        case "/":
          if (right.isZero()) throw new PayrollFormulaError("Không thể chia cho 0.");
          return left.div(right);
      }
      break;
    }
    case "call": {
      const args = expression.args.map((arg) => evaluate(arg, values));
      switch (expression.name) {
        case "SUM": return PayrollDecimal.sum(...args);
        case "MIN": return PayrollDecimal.min(...args);
        case "MAX": return PayrollDecimal.max(...args);
        case "ROUND": {
          const places = args[1];
          if (!places.isInteger() || places.lt(0) || places.gt(10)) {
            throw new PayrollFormulaError("ROUND cần số chữ số làm tròn nguyên từ 0 đến 10.");
          }
          return args[0].toDecimalPlaces(places.toNumber(), PayrollDecimal.ROUND_HALF_UP);
        }
      }
    }
  }
}
