import { type Prisma } from "@prisma/client";
import { type CreateContractDto } from "../contracts/contracts.dto";
import { parsePeriod, type Issue, type Component } from "../contracts/contract-sheet";
import { contractKeys } from "./profile-import-fields";
import { date, reject, type Cells } from "./profile-import-cells";

export function one<T extends { id: string; name: string; code?: string | null }>(
  rows: T[],
  value: string,
  label: string,
) {
  const matches = rows.filter((r) =>
    [r.id, r.code, r.name].some((v) => v?.trim().toLowerCase() === value.toLowerCase()),
  );
  if (matches.length !== 1) reject("Không xác định duy nhất " + label + ". Kiểm tra lại tên hoặc mã.");
  return matches[0];
}

export function salaryPeriods(value: string, components: Component[], startDate: string) {
  const seen = new Set<string>();
  return value
    .trim()
    .split(/\r?\n\s*\r?\n/)
    .map((block) => {
      const period: Cells = { effectiveFrom: startDate };
      let section = "salary",
        name = "",
        step: string | undefined;
      for (const line of block.split(/\r?\n/)) {
        const part = line.trim().replace(/^-\s*/, "");
        if (/^lương$/i.test(part)) {
          section = "salary";
          name = "";
          continue;
        }
        if (/^phụ cấp$/i.test(part)) {
          section = "allowance";
          name = "";
          continue;
        }
        const at = part.indexOf(":");
        const key = at < 0 ? "số tiền" : part.slice(0, at).trim().toLowerCase(),
          text = part.slice(at + 1).trim();
        if (!text) continue;
        if (key === "từ ngày") period.effectiveFrom = date(text, "Từ ngày");
        else if (key === "ghi chú") period.note = text;
        else if (["loại", "hình thức"].includes(key)) name = text;
        else if (key.includes("step_id") || key === "bậc") {
          if (step || section !== "salary") reject("Chỉ chọn một bậc cho lương cơ bản.");
          step = text;
        } else {
          const ref = key === "số tiền" ? name : key;
          const component = ref || (section === "salary" ? "basic" : "");
          const item = one(
            components.filter((r) => r.kind === section),
            component,
            section === "salary" ? "khoản lương" : "phụ cấp",
          );
          if (period["component:" + item.id]) reject("Khoản lương lặp trong kỳ.");
          period["component:" + item.id] = text;
          name = "";
        }
      }
      const issues: Issue[] = [];
      const result = parsePeriod(period, components, true, issues);
      if (!result || issues.length) reject(issues[0]?.message || "Kiểm tra lương và phụ cấp.");
      if (seen.has(result.effectiveFrom)) reject("Kỳ lương bị lặp.");
      seen.add(result.effectiveFrom);
      return { ...result, step };
    })
    .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
}

export async function contractInput(db: Prisma.TransactionClient, c: Cells, signerId?: string, workplaceId?: string) {
  if (!contractKeys.some((k) => c[k])) return;
  if (!c.contractStart || !(c.contractType || c.contractKind)) reject("Nhập loại hợp đồng và ngày bắt đầu.");
  if (c.contractEnd && c.contractEnd < c.contractStart) reject("Ngày kết thúc hợp đồng trước ngày bắt đầu.");
  if (c.contractCode && (c.contractCode.length < 2 || c.contractCode.length > 60))
    reject("Mã hợp đồng phải có 2–60 ký tự.");
  const types = await db.contractType.findMany({
    where: { status: "active" },
    select: { id: true, code: true, name: true },
  });
  const type = one(types, c.contractType || c.contractKind, "loại hợp đồng");
  if (c.contractType && c.contractKind && one(types, c.contractKind, "hợp đồng").id !== type.id)
    reject("Hai cột loại hợp đồng không khớp.");
  if (c.contractCode && (await db.contract.count({ where: { code: { equals: c.contractCode, mode: "insensitive" } } })))
    reject("Mã hợp đồng đã tồn tại. Sửa hợp đồng hiện có tại Hợp đồng lao động.");
  const result: Omit<CreateContractDto, "employeeId"> = {
    code: c.contractCode,
    contractTypeId: type.id,
    startDate: c.contractStart,
    endDate: c.contractEnd,
    signedDate: c.signedDate,
    signerId,
    workplaceId,
    workMode: c.workMode,
    note: c.contractNote,
  };
  return result;
}
