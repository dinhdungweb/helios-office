import {defaultReceipts,receiptMappings,type ReceiptConfig} from "./receipt-config";
import { normalizePiiNumber } from "../../common/pii/pii-cipher.service";
import { BadRequestException } from "@nestjs/common";
import { isEmail } from "class-validator";
import { dateCell, textCell } from "../../common/import-export/spreadsheet";
import type { SheetRow } from "../../common/import-export/import-export.types";
import { labels, originalKeys } from "./profile-import-fields";

export type Cells = Record<string, string>;
export function reject(label: string): never {
  throw new BadRequestException(label);
}
export function lookup(value: string, options: Cells, label: string) {
  const result = Object.entries(options).find(([key, name]) =>
    [key, name].some((v) => v.toLowerCase() === value.toLowerCase()),
  );
  return result?.[0] ?? reject(label + " không hợp lệ.");
}
export function flag(value: string, label: string) {
  if (/^(có|1|true|x|đã nhận|đã nộp|yes|đã tiếp nhận)$/i.test(value)) return true;
  if (/^(không|0|false|chưa nhận|chưa nộp|no|chưa tiếp nhận)$/i.test(value)) return false;
  return reject(label + " cần nhập Có hoặc Không.");
}
export function date(value: string, label: string) {
  const parsed = dateCell(value);
  if (!(parsed instanceof Date)) return reject(label + " cần nhập ngày hợp lệ dd/mm/yyyy.");
  return parsed.toISOString().slice(0, 10);
}
export const choices: Record<string, Cells> = {
  salaryForm: { fixed: "Lương thường", grade: "Lương theo ngạch", commission: "Theo doanh số", hourly: "Theo giờ" },
  gender: { male: "Nam", female: "Nữ", other: "Khác" },
  employeeType: {
    official: "Nhân viên chính thức",
    probation: "Thử việc",
    parttime: "Parttime",
    collaborator: "Cộng tác viên",
  },
  maritalStatus: { single: "Độc thân", married: "Kết hôn" },
  militaryStatus: { completed: "Đã hoàn thành", exempted: "Miễn nghĩa vụ" },
  workMode: { fulltime: "Toàn thời gian", parttime: "Bán thời gian", remote: "Làm việc từ xa" },
  onboardingStatus: { complete: "Đã nộp đủ", incomplete: "Nộp còn thiếu" },
  status: {
    active: "Đang làm việc",
    onboarding: "Đang tiếp nhận",
    offboarding: "Đang nghỉ việc",
    resigned: "Đã nghỉ việc",
  },
};
const dates = new Set([
  "leftOn","returnedOn","resignationSubmittedOn",
  "birthDate",
  "dueDate",
  "endDate",
  "officialStartDate",
  "identityIssuedDate",
  "passportIssuedDate",
  "passportExpiredDate",
  "signedDate",
  "contractStart",
  "contractEnd",
]);
const positive = new Set([
  "birthCount",
  "height",
  "weight",
  "heartRate",
  "skillCoefficient",
  "previousExperienceYears",
  "minimumWage",
]);
export function parseCells(input: SheetRow["values"],config:ReceiptConfig=defaultReceipts) {
  const receipts=config.items.map(item=>[item.code,item.name] as const);
  const active=new Map(receiptMappings(config).map(field=>[field.key,field.label]));
  const cells: Cells = {};
  for (const [key, cell] of Object.entries(input)) {
    const receipt=/^onboarding(Item|Date|File)/.test(key);
    const label = receipt ? active.get(key) : labels.get(key);
    if(receipt&&!label)reject("Danh mục tiếp nhận đã thay đổi. Kiểm tra lại cột nhập.");
    if (!label || originalKeys.has(key) || cell == null) continue;
    let value = textCell(cell);
    if (!value) continue;
    const sub = key.split(":")[2];
    if (
      value.length > (["allowanceHistory","insuranceHistory","concurrentHistory","note", "family", "degrees", "certificates", "salaryAllowances"].includes(key) ? 16000 : 1000) ||
      value.startsWith("pii:")
    )
      reject(label + " không hợp lệ.");
    if (key === "email" && !isEmail(value)) reject("Email không hợp lệ.");
    if (key === "maritalStatus" && /^đã kết hôn$/i.test(value)) value = "married";
    if (key === "status" && /^đang làm$/i.test(value)) value = "active";
    if (key === "status" && /^đang onboarding$/i.test(value)) value = "onboarding";
    if (key === "status" && /^đang bàn giao$/i.test(value)) value = "offboarding";
    if (key === "salaryForm" && /^lương cố định$/i.test(value)) value = "fixed";
    if (key === "employeeType" && /^chính thức$/i.test(value)) value = "official";
    if(key==="contractName" && value.length>250) reject("Tên hợp đồng tối đa 250 ký tự.");
    if (choices[key]) value = lookup(value, choices[key], label);
    if (dates.has(key) || key.startsWith("onboardingDate") || sub?.match(/Date$|^date$|^dependent(From|To)$/)) {
      if (sub === "birthDate" && /^\d{4}$/.test(value)) value = "01/01/" + value;
      if (/^other:(education|experience):/.test(key) && /^\d{1,2}\/\d{4}$/.test(value)) value = "01/" + value;
      value = date(value, label);
    }
    if (positive.has(key)) {
      value = value.replace(",", ".");
      if (!/^\d{1,13}(\.\d{1,4})?$/.test(value) || (key === "birthCount" && !Number.isInteger(+value)))
        reject(label + " phải là số hợp lệ.");
    }
    if (key.startsWith("onboardingItem") || key === "isDigitalContract" || sub === "isDependent")
      value = flag(value, label) ? "Có" : "Không";
    if (/^(identityNumber|passportNumber|taxCode)$/.test(key) && !/^[\p{L}\d][\p{L}\d ./-]{1,99}$/u.test(value))
      reject(label + " không hợp lệ.");
    if (
      /^(identityNumber|passportNumber|taxCode)$/.test(key) ||
      ["number", "taxCode", "identityNumber", "accountNumber"].includes(sub)
    ) {
      value = normalizePiiNumber(value);
      if (!value) reject(label + " không hợp lệ.");
    }
    cells[key] = value;
  }
  const receive = cells["other:receive:item"],
    received = cells["other:receive:date"];
  if (receive || received) {
    const item = receipts.find(([, name]) => name.toLowerCase() === receive?.toLowerCase());
    if (!item) reject("Chọn đúng loại tiếp nhận.");
    const k = "onboardingItem" + item[0],
      d = "onboardingDate" + item[0];
    if (cells[k] === "Không" || (cells[d] && received && cells[d] !== received))
      reject("Thông tin tiếp nhận mâu thuẫn.");
    cells[k] = "Có";
    if (received) cells[d] = received;
  }
  for (const [id] of receipts)
    if (cells["onboardingDate" + id] || cells["onboardingFile" + id]) {
      if (cells["onboardingItem" + id] === "Không") reject("Không thể ghi ngày hoặc tệp cho mục chưa tiếp nhận.");
      cells["onboardingItem" + id] = "Có";
    }
  if(config.autoComplete && cells.onboardingStatus==="complete"){
    for(const [id] of receipts)cells["onboardingItem"+id]="Có";
  }
  return cells;
}
export function groupCells(c: Cells, group: string): Cells | undefined {
  const entries = Object.entries(c).filter(([k]) => k.startsWith("other:" + group + ":"));
  if (entries.length) return Object.fromEntries(entries.map(([k, v]) => [k.split(":")[2], v]));
}
export function blocks(value: string | undefined, label: string) {
  if (!value) return [];
  return value
    .trim()
    .split(/\r?\n\s*\r?\n/)
    .map((block) => {
      const result: Cells = Object.create(null);
      for (const line of block.split(/\r?\n/)) {
        const colon = line.indexOf(":");
        const key = line.slice(0, colon).trim().toLowerCase();
        const text = line.slice(colon + 1).trim();
        if (colon <= 0 || !key || result[key]) reject(label + " cần nhập từng dòng theo mẫu Tên trường: giá trị.");
        if (text) result[key] = text;
      }
      return result;
    });
}
