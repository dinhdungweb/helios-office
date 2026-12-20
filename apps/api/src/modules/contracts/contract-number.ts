import { BadRequestException, ConflictException } from "@nestjs/common";
import type { ContractType, Prisma } from "@prisma/client";
import { companyDay } from "../approvals/engine/company-day";
import { nextContractCode } from "./contract-rules";
import { contractPolicyId, type readContractSettings } from "./contract-settings";

type Policy = Awaited<ReturnType<typeof readContractSettings>>;
type Values = {
  count: number; user_person_code: string; user_department_code: string;
  user_branch_code: string; user_company_code: string; date: string; date_start: string;
  department_code: string; person_code: string; attendance_code: string; contract_count: number;
  contract_type: string; contract_type_code: string; branch_code: string; branch_count: number;
};
const tokens = new Set<keyof Values>([
  "count", "user_person_code", "user_department_code", "user_branch_code", "user_company_code",
  "date", "date_start", "department_code", "person_code", "attendance_code", "contract_count",
  "contract_type", "contract_type_code", "branch_code", "branch_count"
]);

function parseContractNumber(pattern: string) {
  const fragments = pattern.split(/(\{[^{}]+\})/g);
  return fragments.map((part, index) => {
    if (!(index % 2)) {
      if (/[{}\r\n]/.test(part)) throw new BadRequestException("Kiểm tra lại dấu ngoặc trong cấu trúc mã.");
      return part;
    }
    const [name, arg, ...rest] = part.slice(1, -1).split(",").map(word => word.trim());
    const key = name as keyof Values;
    const isDate = key === "date" || key === "date_start";
    const isNumber = key === "count" || key === "contract_count" || key === "branch_count";
    if (!tokens.has(key) || rest.length || (arg !== undefined &&
      !(isDate ? /^"[dmyY./ _-]+"$/.test(arg) : isNumber && /^(?:[1-9]|1[0-9]|20)$/.test(arg)))) {
      throw new BadRequestException("Từ khóa hoặc định dạng mã không hợp lệ " + part);
    }
    return { key, arg };
  });
}

function renderContractNumber(parts: ReturnType<typeof parseContractNumber>, values?: Values) {
  return parts.map(part => {
    if (typeof part === "string") return part;
    if (!values) return "";
    const { key, arg } = part;
    if (key === "date" || key === "date_start") {
      const [Y, m, d] = values[key].split("-");
      const parts: Record<string, string> = { d, m, y: Y.slice(-2), Y };
      return (arg ? arg.slice(1, -1) : "d/m/Y").replace(/[dmyY]/g, ch => parts[ch]);
    }
    return String(values[key]).padStart(Number(arg ?? (key === "contract_count" ? 2 : 0)), "0");
  }).join("");
}

export function formatContractNumber(pattern: string, values?: Values) {
  return renderContractNumber(parseContractNumber(pattern), values);
}

// An empty pattern continues to use HĐ-<year>-<sequence>. For a locked
// template, reject only failures we can prove without a specific employee.
export function validateContractPattern({ pattern, allowCodeEdit, counter }: Pick<Policy, "pattern" | "allowCodeEdit" | "counter">) {
  if (!pattern) return;
  const parts = parseContractNumber(pattern);
  if (allowCodeEdit) return;
  const varies = parts.some(part => typeof part !== "string" && (
    (part.key !== "date" && part.key !== "date_start") || !part.arg || /[dmyY]/.test(part.arg)
  ));
  if (!varies) throw new BadRequestException("Khi không cho phép sửa mã, cấu trúc mã phải có từ khóa tạo giá trị thay đổi.");
  // Use minimum numeric widths, fixed date lengths and empty optional codes.
  // The fully resolved code still gets checked at insert time.
  const shortest = renderContractNumber(parts, {
    count: counter + 1, contract_count: 1, branch_count: 1, date: "2000-01-01", date_start: "2000-01-01",
    user_person_code: "", user_department_code: "", user_branch_code: "", user_company_code: "",
    department_code: "", person_code: "", attendance_code: "", contract_type: "THUVIEC", contract_type_code: "", branch_code: ""
  }).trim();
  if (shortest.length > 60) throw new BadRequestException("Cấu trúc mã tạo mã hợp đồng dài quá 60 ký tự.");
}

type Org = { id: string; code: string; departmentType: string | null; permissionStructure: string; parentId: string | null };

export function numberingOrg(org: Map<string, Org>, departmentId?: string) {
  const path: Org[] = [];
  const seen = new Set<string>();
  let unit = departmentId ? org.get(departmentId) : undefined;
  while (unit && !seen.has(unit.id)) {
    path.push(unit);
    seen.add(unit.id);
    unit = unit.parentId ? org.get(unit.parentId) : undefined;
  }
  const company = path.at(-1)?.code ?? "";
  const branch = path.find(row => row.permissionStructure === "branch" || /^(branch|chi nhánh)$/iu.test(row.departmentType ?? ""));
  return { department: path[0]?.code ?? "", branch: branch?.code ?? company, company };
}

type NumberContext = {
  actorId: string | null; employeeId?: string; startDate: string;
  type?: Pick<ContractType, "code" | "isProbation"> | null; custom?: string | null;
};

// Reserve only inside the caller's contract transaction after taking the policy lock.
// Reading the preview never consumes a number.
export async function contractNumber(tx: Prisma.TransactionClient, policy: Policy, input: NumberContext, preview = false) {
  if (input.custom?.trim()) {
    if (!policy.allowCodeEdit) throw new BadRequestException("Mã được quy định tự động, không cho phép sửa.");
    return input.custom.trim();
  }
  if (!policy.pattern) {
    const year = Number(input.startDate.slice(0, 4));
    const rows = await tx.contract.findMany({ where: { code: { startsWith: "HĐ-" + year + "-" } }, select: { code: true } });
    return nextContractCode(year, rows.map(row => row.code));
  }
  let counter = policy.counter + 1;
  if (counter > 2147483647) throw new ConflictException("Bộ đếm mã hợp đồng đã đạt giới hạn.");
  const people = await tx.employee.findMany({
    where: { id: { in: [input.actorId, input.employeeId].filter((id): id is string => !!id) } },
    select: { id: true, code: true, attendanceCode: true, departmentId: true }
  });
  const actor = people.find(p => p.id === input.actorId);
  const person = people.find(p => p.id === input.employeeId);
  const departments = await tx.department.findMany({ select: { id: true, code: true, parentId: true, permissionStructure: true, departmentType: true } });
  const org = new Map(departments.map(row => [row.id, row]));
  const user = numberingOrg(org, actor?.departmentId);
  const employee = numberingOrg(org, person?.departmentId);
  const previous = person ? await tx.contract.count({ where: { employeeId: person.id } }) : 0;
  const fragments = parseContractNumber(policy.pattern);
  const uses = (key: keyof Values) => fragments.some(part => typeof part !== "string" && part.key === key);
  const branchTotal = person && uses("branch_count")
    ? await tx.employee.count({ where: { departmentId: { in: departments.filter(d => numberingOrg(org, d.id).branch === employee.branch).map(d => d.id) } } }) : 0;
  const fields: Values = {
    count: counter, user_person_code: actor?.code ?? "", user_department_code: user.department,
    user_branch_code: user.branch, user_company_code: user.company, date: companyDay().toISOString().slice(0, 10),
    date_start: input.startDate, department_code: employee.department, person_code: person?.code ?? "",
    attendance_code: person?.attendanceCode ?? "", contract_count: previous + 1,
    contract_type: input.type ? input.type.isProbation ? "THUVIEC" : "LAODONG" : "",
    contract_type_code: input.type?.code ?? "", branch_code: employee.branch, branch_count: branchTotal
  };
  let code = renderContractNumber(fragments, fields).trim();
  // A manual or imported number may have taken the next slot. Find a free
  // number under the same lock so a unique violation cannot stall the series.
  if (uses("count") && await tx.contract.findUnique({ where: { code }, select: { id: true } })) {
    const occupied = new Set((await tx.contract.findMany({ select: { code: true } })).map(row => row.code));
    do {
      if (++counter > 2147483647) throw new ConflictException("Bộ đếm mã hợp đồng đã đạt giới hạn.");
      code = renderContractNumber(fragments, { ...fields, count: counter }).trim();
    } while (occupied.has(code));
  }
  if (!preview) {
    if (!code || code.length > 60) throw new BadRequestException("Mã hợp đồng sinh ra phải có từ 1 đến 60 ký tự.");
    await tx.contractPolicy.update({ where: { id: contractPolicyId }, data: { counter } });
  }
  return code;
}
