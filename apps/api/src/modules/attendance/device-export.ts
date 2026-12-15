import { BadRequestException } from "@nestjs/common";
import type { SheetColumn } from "../../common/import-export/import-export.types";
import type { PrismaService } from "../../common/prisma/prisma.service";
import type { ResolvedScope } from "../../common/data-scope/data-scope.types";
import { DataScopeService } from "../../common/data-scope/data-scope.service";

// The import template is intentionally separate. Only these public attributes
// can be selected, even when a client posts arbitrary field names.
const catalog = [
  ["machineType", "Loại máy"],
  ["creator", "Người tạo"],
  ["created", "Ngày tạo"],
  ["from", "Tải từ ngày"],
  ["name", "Tên máy"],
  ["code", "Mã máy"],
  ["place", "Tên địa điểm"],
  ["location", "Mã địa điểm"],
  ["address", "IP/Domain máy chấm công"],
  ["connection", "Tình trạng"],
  ["allow", "Cho phép"],
  ["status", "Trạng thái"],
  ["logs", "Số log"],
  ["people", "Số nhân sự"],
  ["employees", "Nhân sự"],
  ["sync", "Thời gian tải cuối"],
].map(([key, header]) => ({
  key,
  header,
  width: key === "employees" ? 44 : Math.max(header.length + 6, 20),
}));

export function deviceExportFields(input: unknown): SheetColumn[] {
  if (input === undefined) return catalog;
  if (typeof input === "string") {
    try {
      input = JSON.parse(input);
    } catch {
      throw new BadRequestException("Danh sách trường không hợp lệ.");
    }
  }
  if (
    !Array.isArray(input) ||
    !input.length ||
    input.length > catalog.length ||
    new Set(input).size !== input.length
  )
    throw new BadRequestException("Chọn các trường không trùng nhau.");
  return input.map((key) => {
    const col = catalog.find((item) => item.key === key);
    if (!col) throw new BadRequestException("Trường xuất không hợp lệ.");
    return col;
  });
}

export async function deviceEmployeeLabels(
  prisma: PrismaService,
  scope: ResolvedScope,
  facts: Map<string, { employees: string[] }>,
) {
  const ids = [...new Set([...facts.values()].flatMap((item) => item.employees).filter(Boolean))];
  const labels = new Map<string, string>();
  if (!ids.length) return labels;
  const people = await prisma.employee.findMany({
    where: { AND: [new DataScopeService(prisma).employeeWhere(scope), { id: { in: ids } }] },
    select: { id: true, code: true, fullName: true },
  });
  const byId = new Map(people.map((e) => [e.id, e.code + " - " + e.fullName]));
  for (const [key, item] of facts)
    labels.set(
      key,
      item.employees
        .flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []))
        .sort((a, b) => a.localeCompare(b, "vi"))
        .join(", "),
    );
  return labels;
}
