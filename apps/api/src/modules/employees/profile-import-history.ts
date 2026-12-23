import type { Prisma } from "@prisma/client";
import { isDeepStrictEqual } from "node:util";
import type { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { date, reject, type Cells } from "./profile-import-cells";

export const historyKeys = [
  "concurrentHistory",
  "insuranceHistory",
  "allowanceHistory",
  "leftOn",
  "returnedOn",
  "resignationSubmittedOn",
];
export const historyCipher = { table: "EmployeeImportedHistory", column: "payload" };
export type HistoryRow = {
  date: string;
  label: string;
  value: string;
  detail: string;
  end?: string;
  title?: string;
  rights?: string;
};
export type Section = "concurrent" | "insurance" | "allowances" | "employment";
type History = Partial<Record<Section, HistoryRow[]>>;
const clean = (value: string) => value.normalize("NFC").trim().replace(/\s+/g, " ");
const format = (value: string) => clean(value).toLocaleLowerCase("vi");
function amount(value: string) {
  const s = value.trim().replace(/\s*(₫|đ|vnd)$/i, "");
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,3}(?:\.\d{3})+)$/.test(s) || s.replace(/[,.]/g, "").length > 12)
    reject("Số tiền trong lịch sử phải là số nguyên không âm, tối đa 12 chữ số.");
  return String(Number(s.replace(/[,.]/g, "")));
}
function entries(block: string) {
  return block
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .flatMap((line) => {
      const i = line.indexOf(":");
      if (i <= 0) reject("Lịch sử cần mỗi dòng theo mẫu Tên trường: giá trị.");
      const key = clean(line.slice(0, i)),
        value = clean(line.slice(i + 1));
      if (!key || key.length > 150 || value.length > 1000) reject("Nhãn hoặc giá trị trong lịch sử quá dài.");
      return value ? [{ key, name: format(key), value }] : [];
    });
}
function readBlocks(value: string, marker: RegExp) {
  // Some exports concatenate the last amount directly with the next month.
  return value
    .split(marker)
    .filter((s) => s.trim())
    .map(entries);
}
function required(items: ReturnType<typeof entries>, key: string) {
  const matches = items.filter((item) => item.name === key);
  if (matches.length !== 1) reject("Cần đúng một trường " + key + " trong mỗi mốc lịch sử.");
  return matches[0].value;
}
const eventLabels: Record<string, string> = {
  resignationSubmittedOn: "Nộp đơn thôi việc",
  leftOn: "Nghỉ việc",
  returnedOn: "Quay trở lại làm việc",
};
const keyBySection: Record<string, string> = {
  concurrent: "concurrentHistory",
  insurance: "insuranceHistory",
  allowances: "allowanceHistory",
};
export function parseHistory(c: Cells): History {
  const output: History = {};
  if (c.insuranceHistory) {
    output.insurance = readBlocks(c.insuranceHistory, /(?=Từ tháng\s*:)/iu).map((items) => {
      const month = required(items, "từ tháng").match(/^(\d{1,2})\/(\d{4})$/);
      if (!month || +month[1] < 1 || +month[1] > 12) reject("Từ tháng cần có dạng MM/YYYY.");
      const reason = required(items, "lý do"),
        money = items.filter((e) => /^mức đóng (bh|bảo hiểm)$/u.test(e.name));
      if (money.length > 1 || items.length !== 2 + money.length)
        reject("Kiểm tra lý do và mức đóng trong lịch sử bảo hiểm.");
      return {
        date: month[2] + "-" + month[1].padStart(2, "0"),
        label: reason,
        value: money.length ? amount(money[0].value) : "",
        detail: "",
      };
    });
  }
  if (c.allowanceHistory) {
    output.allowances = readBlocks(c.allowanceHistory, /(?=Từ ngày\s*:)/iu).flatMap((items) => {
      const from = date(required(items, "từ ngày"), "Từ ngày phụ cấp");
      const lines = items.filter((e) => e.name !== "từ ngày" && e.name !== "ghi chú");
      if (!lines.length || lines.some((e) => !e.name.startsWith("phụ cấp ")))
        reject("Kiểm tra tên phụ cấp và số tiền từng kỳ.");
      const notes = items
        .filter((e) => e.name === "ghi chú")
        .map((e) => e.value)
        .join(" ");
      return lines.map((e) => ({ date: from, label: e.key, value: amount(e.value), detail: notes }));
    });
  }
  if (c.concurrentHistory) {
    output.concurrent = readBlocks(c.concurrentHistory, /(?=Công ty kiêm nhiệm\s*:)/iu).map((items) => {
      const start = date(required(items, "ngày bắt đầu"), "Ngày bắt đầu kiêm nhiệm");
      if (
        ["ngày kết thúc", "công ty kiêm nhiệm", "chi nhánh kiêm nhiệm"].some(
          (key) => items.filter((item) => item.name === key).length > 1,
        )
      )
        reject("Có nhiều giá trị cho cùng một trường kiêm nhiệm.");
      const finish = items.find((e) => e.name === "ngày kết thúc");
      const end = finish ? date(finish.value, "Ngày kết thúc kiêm nhiệm") : "";
      if (end && end < start) reject("Ngày kết thúc kiêm nhiệm trước ngày bắt đầu.");
      const department = required(items, "phòng ban kiêm nhiệm");
      const position = required(items, "vị trí"),
        title = required(items, "chức vụ");
      const path = ["công ty kiêm nhiệm", "chi nhánh kiêm nhiệm"]
        .map((key) => items.find((e) => e.name === key)?.value)
        .filter(Boolean);
      const permissions = items
        .filter((e) => e.name === "quyền nhân sự")
        .map((e) => e.value)
        .join(", ");
      if (
        items.some(
          (e) =>
            ![
              "ngày bắt đầu",
              "ngày kết thúc",
              "phòng ban kiêm nhiệm",
              "vị trí",
              "chức vụ",
              "công ty kiêm nhiệm",
              "chi nhánh kiêm nhiệm",
              "quyền nhân sự",
            ].includes(e.name),
        )
      )
        reject("Kiểm tra các trường trong thông tin kiêm nhiệm.");
      return {
        date: start,
        label: [...path, department].join(" › "),
        value: position,
        detail: "",
        title,
        end,
        rights: permissions,
      };
    });
  }
  if (c.returnedOn && c.leftOn && c.returnedOn < c.leftOn) reject("Ngày quay trở lại trước ngày nghỉ việc.");
  const events = Object.entries(eventLabels)
    .filter(([key]) => c[key])
    .map(([key, label]) => ({ date: c[key], label, value: "", detail: "" }));
  if (events.length) output.employment = events;
  for (const rows of Object.values(output))
    if (!rows.length || rows.length > 500) reject("Mỗi nhóm cần từ 1 đến 500 dòng lịch sử.");
  return output;
}
export function decodeHistory(
  pii: PiiCipherService,
  employeeId: string,
  section: string,
  payload: string,
): HistoryRow[] {
  const data = JSON.parse(pii.decrypt(payload, historyCipher));
  if (data.employeeId !== employeeId || data.section !== section || !Array.isArray(data.rows))
    reject("Dữ liệu lịch sử không khớp hồ sơ.");
  return data.rows;
}
export async function historyPlan(
  db: Prisma.TransactionClient,
  pii: PiiCipherService,
  id: string | undefined,
  c: Cells,
) {
  const incoming = parseHistory(c);
  const changes: { section: string; fields: string[]; rows: HistoryRow[]; version: string | null }[] = [];
  for (const [section, items] of Object.entries(incoming)) {
    const old = id
      ? await db.employeeImportedHistory.findUnique({
          where: { employeeId_section: { employeeId: id, section } },
        })
      : null;
    const rows = old ? decodeHistory(pii, old.employeeId, section, old.payload) : [];
    const previous = rows.length;
    for (const item of items) {
      const match = rows.find((r) => r.date === item.date && format(r.label) === format(item.label));
      if (match && !isDeepStrictEqual(match, item))
        reject("Trùng mốc lịch sử nhưng khác nội dung. Kiểm tra lại file.");
      if (!match) rows.push(item);
    }
    const fields =
      section === "employment"
        ? Object.keys(eventLabels).filter((key) =>
            rows.slice(previous).some((row) => row.label === eventLabels[key]),
          )
        : [keyBySection[section]];
    if (rows.length > previous)
      changes.push({
        section,
        fields,
        rows: rows.sort((a, b) => b.date.localeCompare(a.date)),
        version: old?.updatedAt.toISOString() ?? null,
      });
  }
  return changes;
}
export async function saveHistory(
  tx: Prisma.TransactionClient,
  pii: PiiCipherService,
  employeeId: string,
  changes: Awaited<ReturnType<typeof historyPlan>>,
) {
  for (const { section, rows } of changes) {
    const payload = pii.encrypt(JSON.stringify({ employeeId, section, rows }), historyCipher);
    await tx.employeeImportedHistory.upsert({
      where: { employeeId_section: { employeeId, section } },
      create: { employeeId, section, payload },
      update: { payload },
    });
  }
}
