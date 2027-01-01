import { BadRequestException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { Workbook, type Cell } from "exceljs";
import PizZip from "pizzip";
import { calculationLabels } from "./calculation-labels";
import { calculationMonthTail, calculationOrder, catalogueOrder } from "./calculation-layout";
import type { CalculationTrace } from "./calculation-data";
import { compileAttendanceExpression, takesRange } from "./attendance-template-expression";
import { templateConstantIsLiteral } from "./attendance-template-constant";
import { ATTENDANCE_FORMULA_TABLES, ATTENDANCE_KEYWORDS, type AttendanceKeyword } from "./attendance-template-keywords";
import { replacedTrips, TRIP_FORMULAS, type TemplateFormulaScope, type TemplateValues } from "./attendance-template-formulas";
import { zonedInstant } from "./engine/zoned-time";

type Sheet = keyof typeof calculationOrder;
const sheets = Object.keys(calculationOrder) as Sheet[];
const validKey = /^[A-Z][A-Z0-9_]{0,100}$/;
const letters = (index: number): string =>
  index > 26
    ? letters(Math.floor((index - 1) / 26)) + String.fromCharCode(65 + ((index - 1) % 26))
    : String.fromCharCode(64 + index);
const refName = (key: string) =>
  /^(?:[A-Z]{1,3}\d+|R\d*C\d*|R|C|TRUE|FALSE)$/i.test(key) ? "_AT_" + key : key;
export function calculationFilename(code: string, name: string) {
  const clean = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .replace(/[^A-Za-z0-9_]+/g, "-")
      .slice(0, 100)
      .replace(/^-+|-+$/g, "");
  return "[" + (clean(code) || "NV") + "]" + (clean(name) || "Cham-cong") + ".xlsx";
}

// AT-63. 1Office writes these as formulas, while the board takes them from its own sources. Trip credit
// can differ: Helios counts the minutes inside the shift, the formula rounds to half days. A cell gets
// the formula only when it gives the number on the board, so recalculating the file never changes pay.
const sourceFormulas: Partial<Record<TemplateFormulaScope, Record<string, string>>> = {
  MONTH: Object.fromEntries(Array.from({ length: 7 }, (_, i) => ["DEPARTMENT_DEEP" + i, "DEPART_DEEP" + i])),
  DATES: TRIP_FORMULAS,
  SHIFTS: { REAL_WORKMINUTE: "WORKMINUTE" },
};

function timestamp(row: TemplateValues, timezone: string) {
  const m = String(row.TIME).match(/^(\d\d?):(\d\d)(?::(\d\d))?$/);
  return m && row.DATE
    ? Math.floor(zonedInstant(String(row.DATE), Number(m[1]) * 60 + Number(m[2]), timezone) / 1000) +
        Number(m[3] ?? 0)
    : null;
}

function givesValue(
  expression: ReturnType<typeof compileAttendanceExpression>,
  fields: TemplateValues,
  recorded: boolean,
  expected: string | number | null,
  column: (scope: string, key: string) => (string | number | null)[],
) {
  if (expected == null) return false;
  // A day without an attendance record counts as zero, as on the board. Any other gap is unknown.
  const field = (key: string) => fields[key] ?? (recorded ? null : 0);
  const gaps = [
    ...[...expression.references].map(field),
    ...expression.tableReferences.flatMap((ref) => column(ref.scope!, ref.key)),
  ];
  if (gaps.includes(null)) return false;
  const typed = (value: string | number | null) => (typeof value === "number" ? new Prisma.Decimal(value) : value!);
  const result = expression.evaluate((ref) =>
    ref.scope ? column(ref.scope, ref.key).map(typed) : typed(field(ref.key)),
  );
  return typeof result === "string"
    ? result === expected
    : typeof expected === "number" && Math.abs(Number(result) - expected) < 1e-6;
}

const OPERATORS = new Set(["+", "-", "*", "/", "^", "&", "=", "<>", "<", ">", "<=", ">="]);
// An operator always reads one value. A leading plus keeps the whole reference.
function besideOperator(parts: string[], i: number) {
  if (OPERATORS.has(parts[i + 1])) return true;
  if (!OPERATORS.has(parts[i - 1])) return false;
  const before = parts[i - 2];
  return parts[i - 1] !== "+" || (before != null && !["(", ",", ";"].includes(before) && !OPERATORS.has(before));
}

// Each sheet owns its names. Like the 1Office file, a field of the current row is
// written as SHEET!NAME and the spreadsheet picks the cell on that row. Where a
// function would read the whole column instead, keep the address of the cell.
export function calculationWorkbook(
  trace: CalculationTrace,
  keywords: AttendanceKeyword[] = ATTENDANCE_KEYWORDS,
  timezone = "Asia/Ho_Chi_Minh",
) {
  const wb = new Workbook();
  wb.calcProperties.fullCalcOnLoad = true;
  wb.views = [
    { activeTab: 2, firstSheet: 0, visibility: "visible", x: 0, y: 0, width: 18000, height: 10000 },
  ];
  const columns = new Map<Sheet, Map<string, { index: number; label: string; expression?: string }>>();
  const names: string[] = [];
  const shifted = trace.tables.SHIFTS.map((r, i) => ({ ...r, i })).sort(
    (a, b) => Number(!!a.extension) - Number(!!b.extension),
  );
  const ordinary = shifted.filter((r) => !r.extension).length;
  const more = shifted.filter((r) => r.extension);
  const rowsFor = (sheet: TemplateFormulaScope) =>
    sheet === "SHIFTS" ? shifted : trace.tables[sheet].map((r, i) => ({ ...r, i }));
  const custom = new Map(trace.rows.map((row) => [row.scope + "!" + row.key, row]));
  const nightDates = new Set(shifted.filter(r => r.values.IS_OVERDAY === 1).map(r => r.date));
  const usesClockText = trace.rows.some(row => /\b(?:START|END)\b/i.test(row.expression));
  const usesNightHours = trace.rows.some(row => /\bWORKHOUR_NIGHT\b/i.test(row.expression));
  // Trial 553 exports the shift inputs to four decimals. For unadjusted
  // totals cache the sum of those cells, as a spreadsheet will on opening.
  // Keep other credits, user formulas and payroll precision untouched.
  const exportedTotals = new Map<string, { raw: number; exported: number }>();
  for (const unit of ["WORKDAY", "WORKHOUR"]) {
    if (trace.rows.some(row => row.key === unit || row.key.startsWith("CAL_" + unit))) continue;
    for (const { date, values, extension } of shifted) {
      const value = values[unit];
      if (extension || typeof value !== "number") continue;
      for (const scope of [date, "MONTH"]) {
        const key = scope + "!" + unit;
        const total = exportedTotals.get(key) ?? { raw: 0, exported: 0 };
        total.raw += value;
        total.exported += Number(value.toFixed(4));
        exportedTotals.set(key, total);
      }
    }
  }
  const add = (s: Sheet, key: string, label = key, expression?: string) => {
    const fields = columns.get(s)!;
    if (!validKey.test(key)) return;
    const prior = fields.get(key);
    fields.set(key, {
      index: prior?.index ?? fields.size + 1,
      label: label === key && prior ? prior.label : label,
      expression: expression ?? prior?.expression,
    });
  };
  for (const s of sheets) {
    columns.set(s, new Map());
    for (const key of calculationOrder[s].split(" ")) add(s, key, calculationLabels[s][key]);
    if (s === "SHIFTMORES") continue;
    const items = keywords.filter((item) => item.scopes.includes(s));
    for (const key of catalogueOrder(s, items.map((item) => item.key))) add(s, key);
    if (s === "MONTH") for (const key of calculationMonthTail) add(s, key);
    for (const row of trace.rows) if (row.scope === s) add(s, row.key);
    // Fields that 1Office does not have follow the columns of the template.
    for (const item of items) add(s, item.key, item.label, item.defaults?.[s]);
    for (const row of trace.rows) if (row.scope === s) add(s, row.key, row.label, row.expression);
    // AT-65. A column of the template keeps the name its author gave it.
    for (const [key, label] of Object.entries(calculationLabels[s]))
      if ((custom.get(s + "!" + key)?.kind ?? "formula") === "formula") {
        add(s, key);
        // Set it directly: 1Office shows the key itself for TOTAL_SATURDAY.
        columns.get(s)!.get(key)!.label = label;
      }
  }
  const trips = replacedTrips((id) => custom.has(id));
  const matched = new Map<string, ReturnType<typeof compileAttendanceExpression>>();
  for (const s of ATTENDANCE_FORMULA_TABLES)
    for (const [key, expression] of Object.entries(sourceFormulas[s] ?? {})) {
      if (custom.has(s + "!" + key)) continue;
      add(s, key, key, expression);
      if (s !== "DATES" || !trips.has(key)) matched.set(s + "!" + key, compileAttendanceExpression(expression));
    }
  // The board keeps each day's leave by type, so compare that formula as well.
  for (const item of keywords) {
    const expression = item.defaults?.DATES;
    if (expression && item.key.startsWith("LEAVE_TYPE_") && item.key.length <= 40)
      matched.set("DATES!" + item.key, compileAttendanceExpression(expression));
  }
  const column = (scope: string, key: string) =>
    trace.tables[scope as TemplateFormulaScope].filter((row) => !row.extension).map((row) => row.values[key] ?? null);
  // A formula saved under a former name reads the current column, so the file has no duplicate.
  const renamed = new Map(keywords.flatMap((item) => (item.alias ? [[item.alias, item.key] as const] : [])));
  const current = (key: string) => renamed.get(key) ?? key;
  // A saved expression may use legacy aliases or inactive catalog codes.
  // Revalidate all expressions before emitting any live Excel formula.
  const tokens = new Map<string, string[]>();
  for (const [sheet, fields] of columns) {
    for (const [key, { expression }] of fields) {
      const row = custom.get(sheet + "!" + key);
      if (!expression || (row?.kind === "constant" && templateConstantIsLiteral(expression))) continue;
      // Catalog leave codes can exceed the 40-character expression limit.
      // Validate only the generated aggregate with a short placeholder.
      const longLeave = !row && key.startsWith("LEAVE_TYPE_") && key.length > 40;
      const parsed = compileAttendanceExpression(
        longLeave ? expression.replaceAll(key, "LEAVE_TYPE_CODE") : expression,
        sheet,
      );
      for (const local of parsed.references) add(sheet, current(local));
      for (const ref of parsed.tableReferences) {
        if (!columns.has(ref.scope as Sheet)) throw new BadRequestException("Bảng tính không hợp lệ.");
        add(ref.scope as Sheet, longLeave && ref.key === "LEAVE_TYPE_CODE" ? key : current(ref.key));
      }
      tokens.set(
        sheet + "!" + key,
        parsed.tokens.map(v => longLeave && v === "LEAVE_TYPE_CODE" ? key
          : v.startsWith('"') ? v : current(v.toUpperCase())),
      );
    }
  }
  const formula = (sheet: TemplateFormulaScope, key: string, line: number, parts: string[]) => {
    const output: string[] = [];
    const calls: { name: string; argument: number }[] = [];
    for (let i = 0; i < parts.length; i++) {
      const token = parts[i];
      if (token === "(") calls.push({ name: validKey.test(parts[i - 1] ?? "") ? parts[i - 1] : "", argument: 0 });
      else if (token === ")") calls.pop();
      else if ((token === "," || token === ";") && calls.length) calls[calls.length - 1].argument++;
      if (parts[i + 1] === "!") {
        const target = token as Sheet,
          field = parts[i + 2];
        i += 2;
        if (target === "SHIFTS" && more.length && !trace.includesExtensions(sheet, key)) {
          const col = letters(columns.get(target)!.get(field)!.index);
          const first = ordinary ? 2 : shifted.length + 2;
          output.push("SHIFTS!$" + col + "$" + first + ":$" + col + "$" + (ordinary ? ordinary + 1 : first));
        } else output.push(target + "!" + refName(field));
      } else if (!validKey.test(token) || parts[i + 1] === "(") output.push(token === ";" ? "," : token);
      else if (token === "TRUE" || token === "FALSE") output.push(token === "TRUE" ? "1" : "0");
      else {
        const named =
          sheet === "MONTH" ||
          besideOperator(parts, i) ||
          !calls.some((call) => takesRange(call.name, call.argument));
        output.push(
          named ? sheet + "!" + refName(token) : letters(columns.get(sheet)!.get(token)!.index) + line,
        );
      }
    }
    const result = output.join("");
    if (result.length > 8192) throw new BadRequestException("Công thức vượt giới hạn Excel.");
    return result;
  };
  const header = (cell: Cell, label: string) => {
    cell.value = label;
    cell.font = { bold: true, name: "Calibri", size: 11 };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE6E6E6" } };
  };
  for (const [sheet, fields] of columns) {
    const ws = wb.addWorksheet(sheet);
    const month = sheet === "MONTH";
    const records = sheet === "SHIFTMORES" ? more : rowsFor(sheet);
    // Approved corrections and device logs arrive from separate queries. Retain
    // each original trace index when merging them chronologically for Excel.
    if (sheet === "CHECKINOUTS") {
      records.sort((a, b) => a.date.localeCompare(b.date) || String(a.values.TIME).localeCompare(String(b.values.TIME)));
    }
    if (records.length > 100000 || records.length * fields.size > 500000)
      throw new BadRequestException("Quá nhiều dòng dữ liệu trong kỳ xuất.");
    if (month) {
      ws.getColumn(1).width = 44;
      ws.getColumn(2).width = 32;
    }
    for (const [key, { index, label }] of fields) {
      const col = letters(index);
      const name = refName(key);
      const range = month ? "$B$" + index : "$" + col + "$2:$" + col + "$" + Math.max(2, records.length + 1);
      names.push(
        '<definedName name="' +
          name +
          '" localSheetId="' +
          sheets.indexOf(sheet) +
          "\">'" +
          sheet +
          "'!" +
          range +
          "</definedName>",
      );
      if (month) {
        const caption = ws.getCell(index, 1);
        caption.value = label;
        if (index === 1) header(caption, label);
      } else {
        ws.getColumn(index).width = Math.min(45, Math.max(15, label.length + 4));
        const caption = ws.getCell(1, index);
        header(caption, label);
        caption.note = `${name}: ${range} `;
      }
      const id = sheet + "!" + key,
        parts = tokens.get(id),
        override = custom.get(id);
      records.forEach(({ values, i, extension, date }, r) => {
        const cell = month ? ws.getCell(index, 2) : ws.getCell(r + 2, index);
        if (sheet === "SHIFTMORES") {
          cell.value =
            key === "DATE"
              ? date
              : key === "SHIFT"
                ? (values.CODE ?? values.NAME ?? "")
                : (values.REASON ?? "");
          return;
        }
        if (sheet === "CHECKINOUTS" && key === "DATETIME") {
          cell.value = timestamp(values, timezone);
          return;
        }
        // Trial includes the ending date on overnight shifts. Leave clock-only
        // inputs intact when a configured formula depends on the original text.
        if (sheet === "SHIFTS" && values.IS_OVERDAY === 1 && !override && !usesClockText && (key === "START" || key === "END")) {
          const stamp = values[key === "START" ? "TIME_START" : "TIME_END"];
          if (typeof stamp === "string" && stamp.endsWith(" " + values[key])) {
            cell.value = stamp;
            return;
          }
        }
        if (sheet === "CHECKINOUTS" && key === "TYPE" && values.TYPE === "APP") {
          // Keep the source code for COUNTIF and show the Trial label in Excel.
          cell.numFmt = 'General;General;General;"Đơn từ"';
        }
        const raw = month ? trace.monthInputs : values;
        const compared = matched.get(id);
        if (compared) {
          const value = Object.hasOwn(raw, key) ? raw[key] : trace.read(sheet, i, key);
          if (!givesValue(compared, raw, trace.tables[sheet][i].source, value, column)) {
            cell.value = value;
            return;
          }
          const reference = formula(sheet, key, r + 2, parts!);
          // A direct link to an empty department cell recalculates as numeric zero in Calc.
          const emptyLevel = month && value === "" && /^DEPARTMENT_DEEP[0-6]$/.test(key);
          cell.value = {
            formula: emptyLevel ? `IF(ISBLANK(${reference}),"",${reference})` : reference,
            result: value!,
          };
          return;
        }
        const trip = sheet === "DATES" && trips.has(key);
        const calculated = !!override || trip || (!!parts && !Object.hasOwn(raw, key));
        const source = calculated ? trace.read(sheet, i, key) : (values[key] ?? null);
        // Trial 553 rounds the displayed work totals, but keeps WORKHOUR_DAY
        // at full precision. Never round a configured formula or its inputs in the engine.
        const digits = sheet === "DATES" && key === "WORKDAY_ON_REAL" ? 3
          : (sheet === "SHIFTS" || sheet === "DATES") && key === "WORKHOUR_NIGHT" && nightDates.has(date)
            && !usesNightHours && !custom.has("SHIFTS!WORKHOUR_NIGHT") ? 4
          : sheet === "SHIFTS" && ["REAL_WORKHOUR", "WORKHOUR_LIGHT", "WORKHOUR", "WORKDAY"].includes(key) ? 4
          : sheet === "DATES" && key === "REAL_WORKHOUR" ? 4 : null;
        let value = !override && digits != null && typeof source === "number"
          ? Number(source.toFixed(digits)) : source;
        if (!override && calculated && typeof source === "number" && exportedTotals.size) {
          const unit = /^(?:TOTAL_)?(?:CAL_)?(WORKDAY|WORKHOUR)(?:_SHIFT)?$/.exec(key)?.[1];
          if (unit && sheet === "SHIFTS" && exportedTotals.has("MONTH!" + unit) && typeof values[unit] === "number") {
            value = Number(values[unit].toFixed(4));
          } else if (unit && (sheet === "DATES" || month)) {
            const total = exportedTotals.get((month ? "MONTH" : date) + "!" + unit);
            if (total && Math.abs(total.raw - source) < 1e-6) value = Number(total.exported.toFixed(4));
          }
        }
        if (
          parts &&
          calculated &&
          !(trip && !trace.tables[sheet][i].source) &&
          !(override && sheet === "DATES" && key !== "CAL_MEALDAY" && trace.skipCustom(i)) &&
          !(override && extension && !trace.includesExtensions(sheet, key))
        ) {
          cell.value = {
            formula: formula(sheet, key, r + 2, parts),
            ...(value != null ? { result: value } : {}),
          };
        } else cell.value = value;
      });
    }
  }
  return async () => {
    // ExcelJS exposes global names only. Save sheet-local names directly in
    // OOXML, including a one-cell empty range for tables without source rows.
    const zip = new PizZip(Buffer.from(await wb.xlsx.writeBuffer()));
    const xml = zip.file("xl/workbook.xml")!.asText();
    zip.file(
      "xl/workbook.xml",
      xml.replace("</sheets>", "</sheets><definedNames>" + names.join("") + "</definedNames>"),
    );
    return zip.generate({ type: "nodebuffer", compression: "DEFLATE" });
  };
}
