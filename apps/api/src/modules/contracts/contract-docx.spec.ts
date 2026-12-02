import PizZip from "pizzip";
import { includesSalary, renderContractDocx, validateContractTemplate, type ContractTemplateField } from "./contract-docx";

function template(paragraphs: string[], extra?: string) {
  const zip = new PizZip();
  zip.file("[Content_Types].xml", '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file("_rels/.rels", '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file("word/document.xml", '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
    paragraphs.map((line) => `<w:p><w:r><w:t>${line}</w:t></w:r></w:p>`).join("") + "</w:body></w:document>");
  if (extra) zip.file(extra, "fixture");
  return zip.generate({ type: "nodebuffer" });
}

describe("contract DOCX", () => {
  it("validates Word fields and escapes employee text while preserving Vietnamese", async () => {
    const source = template(["Hợp đồng {{contract.code}}", "Nhân viên {{employee.full</w:t></w:r><w:r><w:t>Name}}", "Lương {{contract.basicSalary}}"]);
    const fields = await validateContractTemplate(source);
    expect(fields).toEqual(["contract.code", "employee.fullName", "contract.basicSalary"]);
    expect(includesSalary(fields)).toBe(true);
    const values = { "employee.fullName": "Đỗ & Nguyễn <A>", "contract.code": "HĐ-123", "contract.basicSalary": "12.000.000" } as Record<ContractTemplateField, string>;
    const rendered = new PizZip(renderContractDocx(source, values).body).file("word/document.xml")!.asText();
    expect(rendered).toContain("Đỗ &amp; Nguyễn &lt;A&gt;");
    expect(rendered).toContain("HĐ-123");
    expect(rendered).toContain("12.000.000");
    expect(rendered).not.toContain("{{");
  });

  it("rejects unknown fields and raw XML tags", async () => {
    await expect(validateContractTemplate(template(["{{contract.unknown}}"]))).rejects.toThrow(/không được hỗ trợ/);
    await expect(validateContractTemplate(template(["{{@employee.fullName}}"]))).rejects.toThrow(/không được hỗ trợ/);
  });

  it("rejects invalid Word files and embedded macros", async () => {
    await expect(validateContractTemplate(Buffer.from("not Word"))).rejects.toThrow(/docx/);
    await expect(validateContractTemplate(template(["{{employee.fullName}}"], "word/vbaProject.bin"))).rejects.toThrow(/macro/);
  });
});
