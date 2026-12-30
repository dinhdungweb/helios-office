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

const parameters = (text: string, quoted = false): FormulaParameter[] => text ? text.split(", ").map((name, index) => ({
  name: name.replace("*", ""), required: name.endsWith("*"), ...(quoted && index < 2 && { quoted: true })
})) : [];
const fn = (name: string, list: string, description: string, quoted = false): FormulaFunction => ({ name, parameters: parameters(list, quoted), description });
const dataParameters = "data name*, column name*, condition";
const sheet = "wage_alias*, time*, keyword*, condition";
const fromSheet = "Hàm sử dụng lấy từ khóa từ bảng lương khác và trả lại";
const splitRows = "trên các dòng con của cùng một nhân sự (khi nhân sự bị tách dòng)";
export const formulaFunctions: FormulaFunction[] = [
  fn("ROUND", "value*, precision", "Trả về giá trị được làm tròn với độ chính xác đã chỉ định (số chữ số sau dấu thập phân)"),
  fn("CEIL", "value*", "Trả về giá trị số nguyên cao nhất tiếp theo bằng cách làm tròn số."),
  fn("FLOOR", "value*", "Trả về giá trị số nguyên thấp nhất tiếp theo bằng cách làm tròn số."),
  fn("IF", "bool*, if_true*, if_false*", "Tính giá trị theo điều kiện"),
  fn("SUM", "formula*", "Tính tổng các giá trị trong danh sách"),
  fn("MIN", "formula*", "Tính giá trị nhỏ nhất trong danh sách"),
  fn("MAX", "formula*", "Tính giá trị lớn nhất trong danh sách"),
  fn("AVG", "formula*", "Tính trung bình cộng của danh sách"),
  fn("SAFE_DIV", "numerator*, denominator*, default", "Chia an toàn: trả tử/mẫu; khi mẫu số = 0 thì trả giá trị mặc định (mặc định 0). Cú pháp: SAFE_DIV(tử, mẫu, [mặc định])."),
  fn("SA_VALUE", "wage_alias*, time*, keyword*", "Hàm trả lại giá trị TU_KHOA của bảng lương tháng tùy chọn mặc định tháng hiện tại (tham số month có thể là -1, -2). Lưu ý TU_KHOA phải là cột của bảng lương"),
  fn("SA_SUM", sheet, `${fromSheet} tổng giá trị của TU_KHOA.`),
  fn("SA_AVG", sheet, `${fromSheet} giá trị trung bình của TU_KHOA`),
  fn("SA_MIN", sheet, `${fromSheet} giá trị nhỏ nhất của TU_KHOA.`),
  fn("SA_MAX", sheet, `${fromSheet} giá trị lớn nhất của TU_KHOA.`),
  fn("SA_COUNT", sheet, `${fromSheet} số bản ghi của TU_KHOA.`),
  fn("SA_PIT", "assessable_income*", "Hàm tính thuế Thu nhập cá nhân"),
  fn("SA_RATE_TAX", "assessable_income*", "Hàm tính thuế thuế suất TNCN"),
  fn("SUB_SUM", "keyword*", `Trả lại tổng giá trị TU_KHOA ${splitRows}. Nhân sự không bị tách thì trả lại chính giá trị dòng đó.`),
  fn("SUB_AVG", "keyword*", `Trả lại giá trị trung bình của TU_KHOA ${splitRows}, làm tròn 2 chữ số.`),
  fn("SUB_MIN", "keyword*", `Trả lại giá trị nhỏ nhất của TU_KHOA ${splitRows}.`),
  fn("SUB_MAX", "keyword*", `Trả lại giá trị lớn nhất của TU_KHOA ${splitRows}.`),
  fn("GET_DATA_VALUE", dataParameters, "Hàm sử dụng lấy dữ liệu từ import DATA giá trị duy nhất", true),
  fn("SUM_DATA_VALUE", dataParameters, "Hàm sử dụng lấy dữ liệu từ import DATA tổng giá trị", true),
  fn("MIN_DATA_VALUE", dataParameters, "Hàm sử dụng lấy dữ liệu từ import DATA giá trị nhỏ nhất", true),
  fn("MAX_DATA_VALUE", dataParameters, "Hàm sử dụng lấy dữ liệu từ import DATA giá trị lớn nhất", true),
  fn("AVG_DATA_VALUE", dataParameters, "Hàm sử dụng lấy dữ liệu từ import DATA giá trị trung bình", true),
  fn("DATA_FIELD", "column name*", "Hàm dùng để lấy dữ liệu từ DATA import", true),
  fn("DATE", "step, format", "Trả về ngày theo điều kiện. Mặc định là ngày hiện tại"),
  fn("DAY_WEEK", "date, format", "Trả về thứ trong tuần theo ngày. Mặc định là thứ trong tuần của ngày hiện tại"),
  fn("WEEK", "step", "Trả về tuần theo điều kiện. Mặc định là tuần hiện tại (tham số step có thể là -1, -2, 1, 2 ...)"),
  fn("MONTH", "step", "Trả về tháng theo điều kiện. Mặc định là tháng hiện tại"),
  fn("YEAR", "step", "Trả về năm theo điều kiện. Mặc định là năm hiện tại"),
  fn("DATE_DIF", "start_date*, end_date*, unit*", "Tính sự chênh lệch giữa 2 giá trị thời gian"),
  fn("GET_MONTH", "keyword", "Trả về tháng theo từ khóa, ngày nhập vào, định dạng YYYY-MM-DD"),
  fn("GET_YEAR", "keyword", "Trả về năm theo từ khóa, ngày nhập vào, định dạng YYYY-MM-DD"),
  fn("UPPER", "text*", "Chuyển chuỗi ký tự thành chữ IN HOA. Cú pháp: UPPER(chuỗi)."),
  fn("REMOVE_ACCENT", "text*", "Bỏ dấu tiếng Việt của chuỗi ký tự (đ thành d), giữ nguyên chữ hoa/thường. Cú pháp: REMOVE_ACCENT(chuỗi).")
];

// Choices for one parameter: which payroll type and which month SA_* reads, and the unit of DATE_DIF.
export type FormulaValue = { value: string; label: string; description: string };
export type FormulaPayroll = { keyword: string; name: string };
const times: FormulaValue[] = [["0", "Tháng hiện tại"], ["-1", "Một tháng trước"], ["-2", "Hai tháng trước"], ["-3", "Ba tháng trước"]]
  .map(([value, label]) => ({ value: `"${value}"`, label, description: `${label} của bảng lương hiện tại` }));
const units: FormulaValue[] = [["d", "Số ngày"], ["m", "Số tháng"], ["y", "Số năm"]].map(([value, label]) => ({ value: `"${value}"`, label, description: value }));

const insideText = (text: string) => (text.match(/"/g)?.length ?? 0) % 2 === 1;

// The word being typed: what stands between the last separator and the caret.
export function formulaWord(text: string, caret: number) {
  const before = text.slice(0, caret);
  const word = insideText(before) ? "" : before.match(/[\p{L}_][\p{L}\p{N}_]*$/u)?.[0] ?? "";
  return { word, start: caret - word.length };
}

// The function call around the caret, which of its parameters is being typed and where that parameter starts.
export function formulaCall(text: string, caret: number) {
  const calls: { fn?: FormulaFunction; index: number; start: number }[] = [];
  let quoted = false;
  for (let at = 0; at < caret; at++) {
    const char = text[at];
    if (char === '"') quoted = !quoted;
    if (quoted) continue;
    if (char === "(" || char === "[") {
      const name = char === "(" ? text.slice(0, at).match(/[A-Za-z_][A-Za-z0-9_]*$/)?.[0].toUpperCase() : undefined;
      calls.push({ fn: formulaFunctions.find((row) => row.name === name), index: 0, start: at + 1 });
    } else if (char === ")" || char === "]") calls.pop();
    else if ((char === "," || char === ";") && calls.length) Object.assign(calls[calls.length - 1], { index: calls[calls.length - 1].index + 1, start: at + 1 });
  }
  const call = calls.filter(({ fn }) => fn).at(-1);
  return call?.fn ? { fn: call.fn, index: Math.min(call.index, Math.max(call.fn.parameters.length - 1, 0)), start: call.start, direct: call === calls.at(-1) } : null;
}

// Where the parameter being typed ends: the next separator outside quotes.
function argumentEnd(text: string, start: number) {
  let quoted = false, depth = 0;
  for (let at = start; at < text.length; at++) {
    const char = text[at];
    if (char === '"') quoted = !quoted;
    if (quoted) continue;
    if (char === "(" || char === "[") depth++;
    else if (!depth && /[,;)\]]/.test(char)) return at;
    else if (char === ")" || char === "]") depth--;
  }
  return text.length;
}

export function parameterValues(text: string, caret: number, payrolls: FormulaPayroll[]): FormulaValue[] {
  const call = formulaCall(text, caret);
  if (!call?.direct) return [];
  const { name } = call.fn.parameters[call.index] ?? {};
  const choices = name === "wage_alias" ? payrolls.map(({ keyword, name: label }) => ({ value: `"${keyword}"`, label: keyword, description: label }))
    : name === "time" ? times : name === "unit" ? units : [];
  const typed = plain(text.slice(call.start, caret).replaceAll('"', "").trim());
  return choices.filter(({ value, label, description }) => [value, label, description].some((part) => plain(part).includes(typed)));
}

// A chosen value takes the place of the whole parameter.
export function insertFormulaValue(text: string, caret: number, { value }: FormulaValue): FormulaEdit {
  const call = formulaCall(text, caret);
  if (!call) return { text, caret };
  const before = `${text.slice(0, call.start)}${/[,;]$/.test(text.slice(0, call.start)) ? " " : ""}${value}`;
  return { text: before + text.slice(argumentEnd(text, call.start)), caret: before.length };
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
      // One comma per parameter, like on 1Office; optional ones may stay empty.
      const args = item.fn.parameters.map(({ required, quoted }) => required && quoted ? '""' : "");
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

const symbols = new Set(["+", "-", "*", "/", "%", "^", "=", "<", ">", "<=", ">=", "<>", "!=", "&&", "||"]);
const formulaTokens = (text: string) => text.match(/"(?:[^"]|"")*"?|[\p{L}\p{N}_.]+|<=|>=|<>|!=|&&|\|\||\S/gu) ?? [];

// Leaving the field tidies the spaces, like on 1Office: "ROUND(A * 2, 2)". Quoted text stays as typed.
export function formatFormula(text: string) {
  const [, equals, body] = text.trim().match(/^(=?)\s*([\s\S]*)$/)!;
  let out = "", previous = "";
  for (const raw of formulaTokens(body)) {
    const word = /^[\p{L}_]/u.test(raw), wordOperator = word && wordOperators.has(raw.toUpperCase());
    const token = word && !wordOperator && /^[A-Za-z0-9_]+$/.test(raw) ? raw.toUpperCase() : raw;
    const starts = !previous || /[([,;!]$/.test(previous) || symbols.has(previous);
    const sign = (raw === "-" || raw === "+") && (starts || wordOperators.has(previous.toUpperCase()));
    if (raw === "," || raw === ";") out = `${out.trimEnd()}${raw} `;
    else if (raw === ")" || raw === "]") out = `${/[,;] $/.test(out) ? out : out.trimEnd()}${raw}`;
    else if (sign || raw === "!") out += (previous && !starts && !out.endsWith(" ") ? " " : "") + raw;
    else if (symbols.has(raw)) out = `${out.trimEnd()} ${raw} `;
    else out += `${starts || out.endsWith(" ") || (raw === "(" && /^[\p{L}_]/u.test(previous) && !wordOperators.has(previous.toUpperCase())) ? "" : " "}${token}`;
    // The number after a sign stays attached to it.
    previous = sign ? "!" : raw;
  }
  out = out.trim();
  return equals && out && !/^-?\d+(\.\d+)?$/.test(out) ? `= ${out}` : out;
}

// Worth marking red while typing: unbalanced quotes or brackets, an unknown function, an empty required parameter or a missing operand.
export function formulaIncomplete(text: string) {
  const tokens = formulaTokens(text.trim().replace(/^=\s*/, ""));
  const open: { closing: string; fn?: FormulaFunction; index: number }[] = [];
  let operand = false;
  const emptyRequired = () => { const call = open.at(-1); return !operand && Boolean(call?.fn?.parameters[call.index]?.required); };
  for (const [at, token] of tokens.entries()) {
    if (token.startsWith('"')) { if (token.length < 2 || !token.endsWith('"')) return true; operand = true; }
    else if (token === "(" || token === "[") {
      const name = token === "(" && at && /^[\p{L}_]/u.test(tokens[at - 1]) && !wordOperators.has(tokens[at - 1].toUpperCase()) ? tokens[at - 1].toUpperCase() : "";
      const fn = formulaFunctions.find((row) => row.name === name);
      if (name && !fn) return true;
      open.push({ closing: token === "(" ? ")" : "]", fn, index: 0 });
      operand = false;
    } else if (token === ")" || token === "]") {
      if (open.at(-1)?.closing !== token || emptyRequired()) return true;
      const call = open.pop()!;
      if (call.fn && call.fn.parameters.filter(({ required }) => required).length > call.index + 1) return true;
      if (!call.fn && !operand) return true;
      operand = true;
    } else if (token === "," || token === ";") {
      if (!open.length || emptyRequired()) return true;
      open.at(-1)!.index++;
      operand = false;
    } else operand = !(symbols.has(token) || token === "!" || (wordOperators.has(token.toUpperCase()) && operand));
  }
  return Boolean(open.length || (tokens.length && !operand));
}
