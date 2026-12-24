import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { Workbook } from "exceljs";
import PizZip from "pizzip";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { PrismaService } from "../../common/prisma/prisma.service";
import { sharedMembership } from "../attendance/attendance-template-relative-viewers";
import { appendixDescription } from "./appendix-content";
import { aliases, extraFields } from "./template-keywords";
import { CONTRACT_TEMPLATE_FIELDS } from "./contract-docx";

// Legacy notes may be plain text. Only the separate, allowlisted value is
// safe to restore in the rich text control. Never interpret a plain note as markup.
export function templateDescriptionHtml(value: string) {
  if (!/^<(?:div|p|span|b|i|em|strong|strike|s|u|a|ol|ul|blockquote|table|font|h[123]|br)(?:\s|\/?>)/i.test(value)) return "";
  try {
    return appendixDescription(value).html;
  } catch (error) {
    if (error instanceof BadRequestException) return "";
    throw error;
  }
}

export const objectName = (key: string) =>
  key === "contract" ? "Hợp đồng lao động" : key === "appendix" ? "Phụ lục hợp đồng" : "Hợp đồng và phụ lục";
export async function principals(db: PrismaService, user: AuthenticatedUser) {
  const account = user.account;
  if (!account || account.accountStatus !== "active") return [];
  const m = await sharedMembership(db, user);
  return ["@user:" + account.id, ...(m?.keys ?? [])];
}
export function canApply(
  row: { audience?: string[]; target?: string; signing?: boolean },
  target: "contract" | "appendix",
  keys: string[],
) {
  return (
    (!row.signing || target === "contract") &&
    (!row.target || row.target === "both" || row.target === target) &&
    (!row.audience?.length || row.audience.some((k) => keys.includes(k)))
  );
}
export async function audienceOptions(db: PrismaService) {
  const opts = {
    where: { status: "active" as const, archivedAt: null },
    select: { id: true, name: true },
    orderBy: { name: "asc" as const },
  };
  const [people, departments, positions, titles, groups] = await Promise.all([
    db.userAccount.findMany({
      where: { accountStatus: "active" },
      select: { id: true, displayName: true, employee: { select: { code: true } } },
      orderBy: { displayName: "asc" },
    }),
    db.department.findMany(opts),
    db.jobPosition.findMany(opts),
    db.jobTitle.findMany(opts),
    db.permissionGroup.findMany(opts),
  ]);
  const pack = (type: string, category: string, rows: { id: string; name: string }[]) =>
    rows.map((r) => ({ key: "@" + type + ":" + r.id, category, name: r.name }));
  return [
    ...pack(
      "user",
      "Nhân sự",
      people.map((p) => ({ id: p.id, name: p.displayName + (p.employee ? " · " + p.employee.code : "") })),
    ),
    ...pack("department", "Phòng ban", departments),
    ...pack(
      "supervisor",
      "Phòng ban",
      departments.map((d) => ({ ...d, name: "Giám sát " + d.name })),
    ),
    ...pack("position", "Vị trí", positions),
    ...pack("jobTitle", "Chức vụ", titles),
    ...pack("permission", "Nhóm người dùng", groups),
  ];
}
export async function configure(
  db: PrismaService,
  user: AuthenticatedUser,
  dto: { audience?: string; target?: string; description?: string; signing?: string },
  previous: string[] = [],
) {
  let audience: string[] | undefined;
  if (dto.audience !== undefined) {
    const keys = [...new Set(dto.audience.split(",").filter(Boolean))];
    if (keys.length > 100 || (dto.audience !== "" && !keys.length))
      throw new BadRequestException("Phạm vi không hợp lệ.");
    if (user.account?.adminRole !== "system_admin" && (previous.length || keys.length))
      throw new ForbiddenException("Cần quyền quản trị để chỉnh phạm vi áp dụng.");
    const valid = new Set([...previous, ...(keys.length ? (await audienceOptions(db)).map((o) => o.key) : [])]);
    if (keys.some((k) => !valid.has(k))) throw new BadRequestException("Đối tượng áp dụng không còn hợp lệ.");
    audience = keys;
  }
  return {
    target: dto.target,
    description: dto.description?.trim(),
    audience,
    signing: dto.signing === undefined ? undefined : dto.signing === "true",
    updatedById: user.account?.id,
  };
}
export async function keywords(db: PrismaService) {
  const components = await db.salaryComponent.findMany({
    where: { status: "active" },
    select: { catalogNumber: true, kind: true, name: true },
  });
  const canonical = CONTRACT_TEMPLATE_FIELDS as Record<string, string>;
  return {
    ...Object.fromEntries(Object.entries(aliases).map(([k, v]) => [k, canonical[v]])),
    ...extraFields,
    ...Object.fromEntries(
      components.map((c) => [(c.kind === "salary" ? "salary_" : "allow_") + c.catalogNumber, c.name]),
    ),
  };
}
export async function workbook(
  rows: {
    name: string;
    target: string;
    audience: string[];
    updatedAt: Date;
    createdAt: Date;
    updatedBy: string;
    createdBy: string;
  }[],
  options: { key: string; name: string }[],
) {
  const w = new Workbook(),
    s = w.addWorksheet("Biểu mẫu");
  const names = new Map(options.map((o) => [o.key, o.name]));
  s.columns = [
    "Loại",
    "Tên biểu mẫu",
    "Đối tượng",
    "Áp dụng cho",
    "Ngày sửa",
    "Ngày tạo",
    "Người sửa",
    "Người tạo",
  ].map((header, i) => ({ header, width: [12, 44, 26, 38, 18, 18, 25, 25][i] }));
  s.getRow(1).font = { bold: true };
  s.views = [{ state: "frozen", ySplit: 1 }];
  const date = (d: Date) => d.toLocaleDateString("en-GB", { timeZone: "Asia/Ho_Chi_Minh" });
  for (const r of rows)
    s.addRow([
      "DOCX",
      r.name,
      objectName(r.target),
      r.audience.map((k) => names.get(k) || "Đã ngừng dùng").join(", "),
      date(r.updatedAt),
      date(r.createdAt),
      r.updatedBy,
      r.createdBy,
    ]);
  return Buffer.from(await w.xlsx.writeBuffer());
}

// These are neutral starter files. Never include another employer's terms or signatures.
export function starter(kind: string) {
  if (!["contract", "appendix"].includes(kind)) throw new BadRequestException("Mẫu không hợp lệ.");
  const zip = new PizZip();
  zip.file(
    "[Content_Types].xml",
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  zip.file(
    "_rels/.rels",
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  const lines = [
    objectName(kind).toUpperCase(),
    "Số {code}",
    ...(kind === "appendix" ? ["Hợp đồng gốc {parent.code}"] : []),
    "Người lao động  {personnel_name}",
    "Mã nhân sự  {personnel_code}",
    "Phòng ban  {department_id}",
    "Vị trí  {position_id}",
    "Hiệu lực từ  {date_start}     Đến ngày  {date_finish}",
    "{desc_contract}",
    "Ngày ký  {date_reg}",
    "Người ký  {representative_id}",
  ];
  zip.file(
    "word/document.xml",
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
      lines
        .map(
          (l, i) =>
            '<w:p><w:pPr><w:spacing w:after="220"/><w:jc w:val="' +
            (i < 2 ? "center" : "left") +
            '"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/>' +
            (i ? "" : "<w:b/>") +
            '<w:sz w:val="' +
            (i ? 24 : 32) +
            '"/></w:rPr><w:t xml:space="preserve">' +
            l +
            "</w:t></w:r></w:p>",
        )
        .join("") +
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>',
  );
  return zip.generate({ type: "nodebuffer" });
}
