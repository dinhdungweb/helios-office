import { BadRequestException } from "@nestjs/common";
import { warningFunction, warningLiteral } from "./warning-functions";
import type PizZip from "pizzip";

// Document expressions are parsed as data. Never evaluate an expression as program code.
export const aliases: Record<string, string> = {
  code: "contract.code",
  personnel_code: "employee.code",
  personnel_name: "employee.fullName",
  personnel_id: "employee.fullName",
  "profile.code": "employee.code",
  "profile.name": "employee.fullName",
  "profile.fullname": "employee.fullName",
  "profile.department_id": "employee.department",
  representative_id: "contract.signer",
  "representative.name": "contract.signer",
  "representative.fullname": "contract.signer",
  type: "contract.type",
  type_contract: "contract.type",
  date_start: "contract.startDate",
  date_finish: "contract.endDate",
  date_reg: "contract.signedDate",
  department_id: "contract.department",
  position_id: "contract.position",
  job_title: "contract.jobTitle",
  job_title_name: "contract.jobTitle",
  hour: "contract.workingHours",
  work_type: "contract.workMode",
  work_place: "contract.workplace",
  salary: "contract.basicSalary",
  salaries: "contract.basicSalary",
  appendix_parent_code: "appendix.parentCode",
  "parent.code": "appendix.parentCode",
  "appendix.code": "contract.code",
};
export const extraFields: Record<string, string> = {
  DATE_NOW: "Ngày hiện tại",
  HOUR_NOW: "Giờ hiện tại",
  MINUTE_NOW: "Phút hiện tại",
  date_created: "Ngày tạo",
  date_luidation: "Ngày thanh lý",
  company_name: "Công ty",
  desc_contract: "Mô tả",
  num_file: "Số lượng file đính kèm",
  id_personnel: "ID nhân sự",
  id_department: "ID phòng ban",
  level_id: "Cấp bậc",
  status: "Tình trạng",
  created_by_id: "Người tạo",
  reason_luidation: "Lý do thanh lý",
  allow_salary: "Tổng phụ cấp",
  salaryAllowances: "Lương phụ cấp",
  total_salary: "Tổng lương và phụ cấp",
  "allowance.ord": "Thứ tự hàng",
  "allowance.allow_id": "Tên phụ cấp",
  "allowance.date_from": "Từ ngày",
  "allowance.money": "Số tiền",
  "salaryexport.ord": "Thứ tự hàng",
  "salaryexport.date_from": "Từ ngày",
  "salaryexport.desc": "Ghi chú",
  "salaryexport.method_id": "Hình thức lương",
  "salaryexport.money": "Số tiền",
};
export type MergeData = {
  warning?: boolean;
  values?: Record<string, string>;
  allowance?: Record<string, string>[];
  salaryexport?: Record<string, string>[];
  masked?: boolean;
};
const own = (obj: object, key: string) => Object.prototype.hasOwnProperty.call(obj, key);
const functions = new Set(
  "day Day month Month year Year upper lower remove_accent number float sum sub multip div round short_department date_format date_diff date_diff_part date_diff_text read_number read_money read_money_currency prop".split(
    " ",
  ),
);
export function salaryTag(s: string) {
  return /(?:^|[(,\s])(?:contract\.(?:basicSalary|insuranceSalary|allowances)|allow_salary|total_salary|salaryAllowances|salaries|salary|(?:salary|allow)_\d+|(?:allowance|salaryexport)\.\w+)\b/.test(
    s,
  );
}
function fail(s: string): never {
  throw new BadRequestException("Từ khóa không được hỗ trợ hoặc sai cú pháp: " + s.slice(0, 80));
}
const numeric = (x: string) => Number(x.replace(/(?<=\d)[,.](?=\d{3}(?:[.,]|$))/g, "")) || 0;
const date = (s: string) => {
  const [d, m, y] = s.split("/").map(Number);
  return d && m && y ? Date.UTC(y, m - 1, d) : NaN;
};
const pad = (n: number) => String(n).padStart(2, "0");
function moneyWords(value: number) {
  const digits = "không một hai ba bốn năm sáu bảy tám chín".split(" "),
    groups = ["", "nghìn", "triệu", "tỷ", "nghìn tỷ", "triệu tỷ"];
  let n = Math.abs(Math.trunc(value));
  if (!Number.isSafeInteger(n)) return "";
  if (!n) return "Không";
  const result: string[] = [];
  for (let i = 0; n; i++, n = Math.floor(n / 1000)) {
    const part = n % 1000;
    if (!part) continue;
    const hundreds = Math.floor(part / 100),
      tens = Math.floor(part / 10) % 10,
      ones = part % 10;
    const words: string[] = [];
    if (hundreds || n >= 1000) words.push(digits[hundreds], "trăm");
    if (tens >= 2) words.push(digits[tens], "mươi");
    else if (tens === 1) words.push("mười");
    else if (ones && words.length) words.push("lẻ");
    if (ones) words.push(ones === 5 && tens ? "lăm" : ones === 1 && tens > 1 ? "mốt" : digits[ones]);
    result.unshift([...words, groups[i]].join(" ").trim());
  }
  const text = (value < 0 ? "âm " : "") + result.join(" ");
  return text[0].toUpperCase() + text.slice(1);
}
function operate(fn: string, args: string[]) {
  const [s = "", t = "", unit = ""] = args;
  if (!s) return "";
  const [d, m, y] = s.split("/"),
    ns = args.map(numeric),
    first = ns[0];
  let n: number;
  switch (fn) {
    case "day":
      return d && y ? String(+d) : "";
    case "Day":
      return y ? pad(+d) : "";
    case "month":
      return y ? String(+m) : "";
    case "Month":
      return y ? pad(+m) : "";
    case "Year":
    case "year":
      return y ?? "";
    case "upper":
      return s.toLocaleUpperCase("vi");
    case "lower":
      return s.toLocaleLowerCase("vi");
    case "short_department":
      return s.split(/\s*[›>/]\s*/).at(-1) ?? "";
    case "remove_accent":
      return s.normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d").replaceAll("Đ", "D");
    case "date_format":
      return y
        ? (t || "d/m/Y").replace(
            /[djmnYy]/g,
            (c) => ({ d, m, Y: y, y: y.slice(2), j: String(+d), n: String(+m) })[c] ?? c,
          )
        : "";
    case "date_diff":
    case "date_diff_part":
    case "date_diff_text": {
      const a = date(s),
        b = date(t);
      if (!Number.isFinite(a + b)) return "";
      const days = Math.abs(a - b) / 86400000;
      if (fn === "date_diff") return String(days);
      const start = new Date(Math.min(a, b)),
        end = new Date(Math.max(a, b));
      let months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth();
      if (end.getUTCDate() < start.getUTCDate()) months--;
      const years = Math.floor(months / 12);
      if (fn === "date_diff_part") return String(/^y/i.test(unit) ? years : /^m/i.test(unit) ? months : days);
      start.setUTCMonth(start.getUTCMonth() + months);
      const left = Math.max(0, Math.round((+end - +start) / 86400000));
      return (
        [years && years + " năm", months % 12 && (months % 12) + " tháng", left && left + " ngày"]
          .filter(Boolean)
          .join(" ") || "0 ngày"
      );
    }
    case "prop":
      return t ? (s.split(t)[Number(unit) || 0] ?? "") : s;
    case "read_number":
      return moneyWords(first);
    case "read_money":
    case "read_money_currency":
      return moneyWords(first) + " " + (t && t !== "VND" ? t : "đồng");
    case "number":
      n = Math.trunc(first);
      break;
    case "float":
      n = first;
      break;
    case "round":
      n = Number(first.toFixed(Math.min(8, Math.max(0, ns[1] || 0))));
      break;
    case "sum":
      n = ns.reduce((a, b) => a + b, 0);
      break;
    case "sub":
      n = ns.reduce((a, b) => a - b);
      break;
    case "multip":
      n = ns.reduce((a, b) => a * b);
      break;
    case "div":
      n = ns.reduce((a, b) => a / b);
      break;
    default:
      return fail(fn);
  }
  return Number.isFinite(n) ? String(n) : "";
}
export function expression(
  tag: string,
  fields: Record<string, string>,
  values: Record<string, string>,
  data: MergeData = {},
  depth = 0,
): string {
  if (depth > 6 || !tag || tag.length > 220) fail(tag);
  const k = own(aliases, tag) ? aliases[tag] : tag;
  if (own(fields, k) || own(extraFields, k) || /^(?:salary|allow)_\d+$/.test(k))
    return own(values, k) ? values[k] : "";
  if (depth && /^(?:-?\d+(?:\.\d+)?|VND|USD|day|month|year|d|m|y|'[^']*'|"[^"]*")$/.test(tag))
    return tag.replace(/^['"]|['"]$/g, "");
  const call = /^(\w+)\((.+)\)$/.exec(tag);
  if (!call || !functions.has(call[1])) return fail(tag);
  const args: string[] = [];
  let token = "",
    nest = 0,
    quote = "";
  for (const c of call[2]) {
    if (quote) {
      if (c === quote) quote = "";
    } else if (c === "'" || c === '"') quote = c;
    else if (c === "(") nest++;
    else if (c === ")") nest--;
    if (nest < 0) fail(tag);
    if (c === "," && !quote && !nest) {
      args.push(token.trim());
      token = "";
    } else token += c;
  }
  if (nest || quote) fail(tag);
  args.push(token.trim());
  const vals = args.flatMap((a,i) => {
    if(data.warning && warningLiteral(call[1], i, a)) return [a];
    const group = a.startsWith("salaryexport.") ? "salaryexport" : a.startsWith("allowance.") ? "allowance" : null;
    if (group && (call[1] === "sum" || (data.warning && ["sub","multip","div"].includes(call[1]))) && data[group] && own(extraFields, a))
      return data[group].map((r) => r[a] || "0");
    return [expression(a, fields, values, data, depth + 1)];
  });
  if (vals.some((v) => v === "******")) return "******";
  return (data.warning ? warningFunction(call[1], vals) : undefined) ?? operate(call[1], vals);
}

// A Word run can split either brace or the token itself. Preserve the first run's formatting.
export function prepareWord(zip: PizZip, data: MergeData, fields: Record<string, string>) {
  const slots = new Map<string, { tag: string; row?: Record<string, string> }>();
  let budget = 32 * 1024 * 1024;
  for (const file of zip.file(/^word\/(?:document|header\d+|footer\d+|footnotes|endnotes)\.xml$/)) {
    const original = file.asText();
    if (!original.includes("{")) continue;
    const convert = (source: string, row?: Record<string, string>) =>
      source.replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g, (paragraph) => {
        const parts = [...paragraph.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)];
        const flat = parts.map((p) => p[1]).join("");
        if (!flat.includes("{")) return paragraph;
        const edits = [...flat.matchAll(/\{\{([^{}]+)\}\}|\{([^{}]+)\}/g)].map((m) => {
          const tag = (m[1] || m[2]).replaceAll("&quot;", '"').replaceAll("&apos;", "'").trim();
          if (slots.size >= 12000) fail("Quá nhiều trường");
          expression(tag, fields, {});
          const id = "ct_slot_" + slots.size;
          slots.set(id, { tag, row });
          return { a: m.index!, b: m.index! + m[0].length, insert: "{{" + id + "}}" };
        });
        let offset = 0,
          cur = 0;
        return paragraph.replace(/(<w:t(?:\s[^>]*)?>)([^<]*)(<\/w:t>)/g, (_, open, s, close) => {
          const start = offset;
          offset += s.length;
          let pos = start,
            out = "";
          while (cur < edits.length && edits[cur].a < offset) {
            const { a, b, insert } = edits[cur];
            if (a >= start) out += s.slice(pos - start, a - start) + insert;
            pos = b;
            if (b > offset) break;
            cur++;
          }
          return open + out + s.slice(Math.max(0, pos - start)) + close;
        });
      });
    let pos = 0,
      xml = "";
    for (const match of original.matchAll(/<w:tr(?:\s[^>]*)?>[\s\S]*?<\/w:tr>/g)) {
      const row = match[0],
        flat = row.replace(/<[^>]*>/g, "");
      xml += convert(original.slice(pos, match.index));
      const kind = flat.includes("{allowance.")
        ? "allowance"
        : flat.includes("{salaryexport.")
          ? "salaryexport"
          : null;
      const rows = kind && data[kind]?.length ? data[kind] : [undefined];
      budget -= row.length * rows.length;
      if (budget < 0) fail("Bảng quá lớn");
      for (const values of rows) xml += convert(row, values);
      pos = match.index! + row.length;
    }
    zip.file(file.name, xml + convert(original.slice(pos)));
  }
  return slots;
}
