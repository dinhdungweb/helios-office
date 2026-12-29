export type FormulaKeyword = { value: string; label: string };
export type FormulaParameter = { name: string; required: boolean; quoted?: boolean };
export type FormulaFunction = { name: string; parameters: FormulaParameter[]; description: string };
export type FormulaOperator = { symbol: string; label: string; example: string };
export type FormulaItem =
  | { kind: "operator"; operator: FormulaOperator }
  | { kind: "keyword"; keyword: FormulaKeyword }
  | { kind: "function"; fn: FormulaFunction };
export type FormulaEdit = { text: string; caret: number };

export const formulaGroups = [
  { id: "operators", label: "PHÉP TOÁN", description: "+, -, *, /, %, ^, =, >, >=, <, <=, !=, in, not in, contain, start, end, &&, ||" },
  { id: "keywords", label: "TỪ KHÓA", description: "Các từ khóa tự động với giá trị được tính toán tự động hay cho trước" },
  { id: "functions", label: "HÀM", description: "Các hàm trợ giúp việc tính toán như tính tổng, lớn nhất, nhỏ nhất, ..." }
] as const;
export type FormulaGroup = typeof formulaGroups[number]["id"];

const operator = (symbol: string, label: string, example = `a ${symbol} b`): FormulaOperator => ({ symbol, label, example });
export const formulaOperators: { label: string; items: FormulaOperator[] }[] = [
  { label: "Toán học", items: [operator("+", "Cộng"), operator("-", "Trừ"), operator("*", "Nhân"), operator("/", "Chia"), operator("^", "Mũ số"), operator("%", "Chia lấy dư")] },
  { label: "So sánh", items: [operator("=", "Bằng"), operator("!=", "Khác"), operator(">", "Lớn hơn"), operator(">=", "Lớn hơn hoặc bằng"), operator("<", "Nhỏ hơn"), operator("<=", "Nhỏ hơn hoặc bằng")] },
  { label: "Logic", items: [operator("&&", "Và"), operator("||", "Hoặc"), operator("!", "Phủ định", "!a")] },
  { label: "Mảng, chuỗi", items: [operator("in", "Nằm trong mảng", "a in [value1, value2, value3, ...]"), operator("not in", "Không nằm trong mảng", "a not in [value1, value2, value3, ...]"),
    operator("contain", "Chứa chuỗi", "text1 contain text2"), operator("start with", "Bắt đầu bằng", "\"text1\" start with \"text2\""), operator("end with", "Kết thúc bằng", "\"text1\" end with \"text2\"")] }
];

const parameters = (text: string, quoted = false): FormulaParameter[] => text.split(", ").map((name, index) => ({
  name: name.replace("*", ""), required: name.endsWith("*"), ...(quoted && index < 2 && { quoted: true })
}));
const dataParameters = parameters("data name*, column name*, condition", true);
export const formulaFunctions: FormulaFunction[] = [
  { name: "ROUND", parameters: parameters("value*, precision*"), description: "Trả về giá trị được làm tròn với độ chính xác đã chỉ định (số chữ số sau dấu thập phân)" },
  { name: "CEIL", parameters: parameters("value*"), description: "Trả về giá trị số nguyên cao nhất tiếp theo bằng cách làm tròn số." },
  { name: "IF", parameters: parameters("bool*, if_true*, if_false*"), description: "Tính giá trị theo điều kiện" },
  { name: "SUM", parameters: parameters("formula*"), description: "Tính tổng các giá trị trong danh sách" },
  { name: "MIN", parameters: parameters("formula*"), description: "Tính giá trị nhỏ nhất trong danh sách" },
  { name: "MAX", parameters: parameters("formula*"), description: "Tính giá trị lớn nhất trong danh sách" },
  { name: "SA_PIT", parameters: parameters("assessable_income*"), description: "Hàm tính thuế Thu nhập cá nhân" },
  { name: "GET_DATA_VALUE", parameters: dataParameters, description: "Hàm sử dụng lấy dữ liệu từ import DATA giá trị duy nhất" },
  { name: "SUM_DATA_VALUE", parameters: dataParameters, description: "Hàm sử dụng lấy dữ liệu từ import DATA tổng giá trị" },
  { name: "MIN_DATA_VALUE", parameters: dataParameters, description: "Hàm sử dụng lấy dữ liệu từ import DATA giá trị nhỏ nhất" },
  { name: "MAX_DATA_VALUE", parameters: dataParameters, description: "Hàm sử dụng lấy dữ liệu từ import DATA giá trị lớn nhất" },
  { name: "AVG_DATA_VALUE", parameters: dataParameters, description: "Hàm sử dụng lấy dữ liệu từ import DATA giá trị trung bình" },
  { name: "DATA_FIELD", parameters: parameters("column name*", true), description: "Hàm dùng để lấy dữ liệu từ DATA import" }
];

const insideText = (text: string) => (text.match(/"/g)?.length ?? 0) % 2 === 1;

// The word being typed: what stands between the last separator and the caret.
export function formulaWord(text: string, caret: number) {
  const before = text.slice(0, caret);
  const word = insideText(before) ? "" : before.match(/[\p{L}_][\p{L}\p{N}_]*$/u)?.[0] ?? "";
  return { word, start: caret - word.length };
}

// The function call around the caret and which of its parameters is being typed.
export function formulaCall(text: string, caret: number) {
  const calls: { fn?: FormulaFunction; index: number }[] = [];
  let quoted = false;
  for (let at = 0; at < caret; at++) {
    const char = text[at];
    if (char === '"') quoted = !quoted;
    if (quoted) continue;
    if (char === "(" || char === "[") {
      const name = char === "(" ? text.slice(0, at).match(/[A-Za-z_][A-Za-z0-9_]*$/)?.[0].toUpperCase() : undefined;
      calls.push({ fn: formulaFunctions.find((row) => row.name === name), index: 0 });
    } else if (char === ")" || char === "]") calls.pop();
    else if ((char === "," || char === ";") && calls.length) calls[calls.length - 1].index += 1;
  }
  const call = calls.filter(({ fn }) => fn).at(-1);
  return call?.fn ? { fn: call.fn, index: Math.min(call.index, call.fn.parameters.length - 1) } : null;
}

export function insertFormulaItem(text: string, caret: number, item: FormulaItem): FormulaEdit {
  const { word, start } = formulaWord(text, caret);
  // An operator follows the typed keyword; it only replaces the beginning of its own name, such as "con" for contain.
  const replaces = item.kind !== "operator" || (word && item.operator.symbol.startsWith(word.toLowerCase()));
  const before = text.slice(0, replaces ? start : caret);
  let inserted: string, inside: number;
  let after = text.slice(caret);
  if (item.kind === "operator") {
    const { symbol } = item.operator;
    if (symbol === "!") { inserted = "!"; inside = 1; }
    else {
      const list = symbol === "in" || symbol === "not in";
      inserted = `${before && !before.endsWith(" ") ? " " : ""}${symbol} ${list ? "[]" : ""}`;
      inside = inserted.length - (list ? 1 : 0);
      after = after.trimStart();
    }
  } else {
    // Picking a suggestion replaces the whole word under the caret.
    after = after.replace(/^[\p{L}\p{N}_]+/u, "");
    if (item.kind === "keyword") { inserted = item.keyword.value; inside = inserted.length; }
    else if (after.startsWith("(")) { inserted = item.fn.name; inside = inserted.length + 1; }
    else {
      const args = item.fn.parameters.filter(({ required }) => required).map(({ quoted }) => quoted ? '""' : "");
      inserted = `${item.fn.name}(${args.join(", ")})`;
      inside = item.fn.name.length + (args[0] ? 2 : 1);
    }
  }
  return { text: before + inserted + after, caret: before.length + inside };
}

const plain = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase();

export function searchFormula(query: string, keywords: FormulaKeyword[], group?: FormulaGroup): FormulaItem[] {
  const term = plain(query.trim());
  const matches = (...values: string[]) => !term || values.some((value) => plain(value).includes(term));
  // Names that start with the query come first.
  const rank = (value: string) => term && !plain(value).startsWith(term) ? 1 : 0;
  return [
    ...(group === "operators" || (!group && term) ? formulaOperators.flatMap(({ items }) => items)
      .filter(({ symbol, label }) => matches(symbol, label)).map((row): FormulaItem => ({ kind: "operator", operator: row })) : []),
    ...(!group || group === "keywords" ? keywords.filter(({ value, label }) => matches(value, label))
      .sort((left, right) => rank(left.value) - rank(right.value)).map((keyword): FormulaItem => ({ kind: "keyword", keyword })) : []),
    ...(!group || group === "functions" ? formulaFunctions.filter(({ name }) => matches(name))
      .sort((left, right) => rank(left.name) - rank(right.name)).map((fn): FormulaItem => ({ kind: "function", fn })) : [])
  ];
}

const wordOperators = new Set(["IN", "NOT", "CONTAIN", "START", "END", "WITH"]);

// Leaving the field tidies the formula, like on 1Office: "= ROUND(A, 2)". A plain number stays a number.
export function formatFormula(text: string) {
  const body = text.trim().replace(/^=\s*/, "");
  if (!body) return "";
  const tidy = body.split(/("(?:[^"]|"")*"?)/).map((part, index) => index % 2 ? part : part
    .replace(/[A-Za-z_][A-Za-z0-9_]*/g, (word) => wordOperators.has(word.toUpperCase()) ? word : word.toUpperCase())
    .replace(/\s+/g, " ").replace(/\s*([,;])\s*/g, "$1 ").replace(/\(\s+/g, "(").replace(/([^,;\s])\s+\)/g, "$1)")).join("");
  return /^-?\d+(\.\d+)?$/.test(tidy) ? tidy : `= ${tidy}`;
}
