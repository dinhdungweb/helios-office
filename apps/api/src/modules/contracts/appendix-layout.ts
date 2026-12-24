import type { ContractTemplateField } from "./contract-docx";

type Align = "left" | "right" | "center";
type Style = { align?: Align; bold?: boolean; italic?: boolean; before?: number; after?: number; keep?: boolean };
type Entry = { name: string; amount: string; unit?: string };
export type AppendixLayout = {
  fields: Record<ContractTemplateField, string>;
  employer: string;
  issued: string;
  allowances: Entry[];
  total: string;
};

// Only the built-in document uses this layout. Values are literal text, never template expressions.
function text(value: string) {
  return value
    .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replace(/\r\n?|\n/g, '</w:t><w:br/><w:t xml:space="preserve">');
}

function para(value: string, style: Style = {}) {
  const { align = "left", before = 0, after = 0, bold, italic, keep } = style;
  return `<w:p><w:pPr>${keep ? "<w:keepNext/>" : ""}<w:spacing w:before="${before}" w:after="${after}" w:line="264" w:lineRule="atLeast"/>
    <w:jc w:val="${align}"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
    ${bold ? "<w:b/>" : ""}${italic ? "<w:i/>" : ""}<w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">${text(value)}</w:t></w:r></w:p>`;
}

function table(widths: number[], rows: string[][], border = "", height = 360, header = false, allowSplit = false) {
  const edges = ["top", "bottom", "left", "right", "insideH", "insideV"];
  const frame = border
    ? `<w:tblBorders>${edges
        .map((side) => `<w:${side} w:val="single" w:sz="4" w:color="${border}"/>`)
        .join("")}</w:tblBorders>`
    : "";
  const grid = widths.map((w) => `<w:gridCol w:w="${w}"/>`).join("");
  const body = rows
    .map(
      (cells, i) => `<w:tr><w:trPr>${!allowSplit ? "<w:cantSplit/>" : ""}${header && !i ? "<w:tblHeader/>" : ""}
    <w:trHeight w:val="${height}" w:hRule="atLeast"/></w:trPr>${cells
      .map(
        (v, j) =>
          `<w:tc><w:tcPr><w:tcW w:w="${widths[j]}" w:type="dxa"/><w:vAlign w:val="${allowSplit ? "top" : "center"}"/></w:tcPr>${v}</w:tc>`
      )
      .join("")}</w:tr>`
    )
    .join("");
  return `<w:tbl><w:tblPr><w:tblW w:w="${widths.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:jc w:val="left"/>${frame}
    <w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar>
    </w:tblPr><w:tblGrid>${grid}</w:tblGrid>${body}</w:tbl>`;
}

export function appendixLayout(data?: AppendixLayout) {
  const value = (key: ContractTemplateField) => (data ? data.fields[key] : "{{" + key + "}}");
  const centered = (s: string) => para(s, { bold: true, align: "center" });
  const employer = data?.employer || "NGƯỜI SỬ DỤNG LAO ĐỘNG";
  const header = table(
    [4200, 5940],
    [
      [
        centered(employer.toLocaleUpperCase("vi")) +
          para("Số " + value("contract.code"), { italic: true, align: "center", before: 85 }),
        centered("CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM") +
          centered("Độc lập - Tự do - Hạnh phúc") +
          para(data?.issued ?? "", { align: "center", before: 100 })
      ]
    ]
  );
  const info = [
    ["Hợp đồng gốc", "appendix.parentCode", "Loại hợp đồng", "contract.type"],
    ["Phòng ban", "contract.department", "Nơi làm việc", "contract.workplace"],
    ["Người lao động", "employee.fullName", "Mã nhân viên", "employee.code"],
    ["Vị trí", "contract.position", "Chức danh", "contract.jobTitle"],
    ["Hình thức", "contract.workMode", "Giờ làm việc", "contract.workingHours"],
    ["Hiệu lực từ", "contract.startDate", "Đến ngày", "contract.endDate"],
    ["Ngày ký", "contract.signedDate", "Ngày thanh lý", "appendix.terminatedAt"]
  ] as const;
  const entries: Entry[] = [
    { name: "Lương cơ bản", amount: value("contract.basicSalary") },
    ...(data?.allowances.length ? data.allowances : [{ name: "Phụ cấp", amount: value("contract.allowances") }]),
    { name: "Lương đóng bảo hiểm", amount: value("contract.insuranceSalary"), unit: "Không tính vào tổng" }
  ];
  // The Trial form reserves eight detail lines. Keep unused slots empty and let longer lists grow.
  const spare = Math.max(0, 8 - entries.length);
  const pay = table(
    [680, 2376, 4320, 2560],
    [
      ["STT", "Nội dung", "Số tiền (VNĐ)", "Ghi chú"].map(centered),
      ...entries.map((row, i) => [
        para(String(i + 1), { align: "center" }),
        para(row.name),
        para(row.amount, { align: "right" }),
        para(row.unit ?? "", { italic: true })
      ]),
      ...Array.from({ length: spare }, () => [para(""), para(""), para(""), para("")]),
      [para(""), para("Tổng cộng", { bold: true }), para(data?.total ?? "", { align: "right", bold: true }), para("")]
    ],
    "000000",
    398,
    true
  );
  const signature = (role: string, name: string) =>
    centered(role) + para(name, { bold: true, align: "center", before: 995 });
  const content = [
    header,
    para("PHỤ LỤC HỢP ĐỒNG", { bold: true, align: "center", before: 495, after: 72, keep: true }),
    para("Thông tin hợp đồng và người lao động", { bold: true, after: 75, keep: true }),
    table(
      [1870, 3620, 1800, 2850],
      info.map(([a, b, c, d]) => [para(a), para(value(b)), para(c), para(value(d))]),
      "B7B7B7",
      501
    ),
    para("Điều 1. Tiền lương và phụ cấp", { bold: true, before: 434, after: 548, keep: true }),
    pay,
    para("Điều 2. Nội dung phụ lục", { bold: true, before: 225, after: 120, keep: true }),
    table([10140], [[para(value("appendix.note"), { after: 180 })]], "", 2500, false, true),
    table(
      [5070, 5070],
      [
        [
          signature("NGƯỜI LAO ĐỘNG", value("employee.fullName")),
          signature("NGƯỜI SỬ DỤNG LAO ĐỘNG", value("contract.signer"))
        ]
      ]
    )
  ].join("");
  return `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${content}
    <w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="440" w:right="580" w:bottom="440" w:left="1186"/></w:sectPr></w:body></w:document>`;
}
