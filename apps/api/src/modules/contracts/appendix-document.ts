import { ServiceUnavailableException } from "@nestjs/common";
import PizZip from "pizzip";
import { CONTRACT_TEMPLATE_FIELDS, type ContractTemplateField } from "./contract-docx";

// A neutral summary when the company hasn't uploaded a form. No signatures or legal clauses.
export function appendixSummary() {
  const zip = new PizZip();
  zip.file(
    "[Content_Types].xml",
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
  );
  zip.file(
    "_rels/.rels",
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
  );
  const run = (value: string, bold = false, size = 24) =>
    `<w:r><w:rPr><w:rFonts w:ascii="Liberation Serif" w:hAnsi="Liberation Serif"/>${bold ? "<w:b/>" : ""}<w:sz w:val="${size}"/></w:rPr><w:t xml:space="preserve">${value}</w:t></w:r>`;
  const p = (content: string, center = false) =>
    `<w:p><w:pPr><w:spacing w:after="145"/>${center ? '<w:jc w:val="center"/>' : ""}</w:pPr>${content}</w:p>`;
  const fields: ContractTemplateField[] = [
    "appendix.parentCode",
    "employee.code",
    "employee.fullName",
    "contract.department",
    "contract.position",
    "contract.jobTitle",
    "contract.workplace",
    "contract.workMode",
    "contract.workingHours",
    "contract.startDate",
    "contract.endDate",
    "contract.basicSalary",
    "contract.insuranceSalary",
    "contract.allowances",
    "contract.signedDate",
    "contract.signer",
    "appendix.terminatedAt",
    "appendix.note"
  ];
  const content =
    p(run("PHỤ LỤC HỢP ĐỒNG", true, 34), true) +
    p(run("{{contract.code}}", true, 27), true) +
    fields.map((key) => p(run(CONTRACT_TEMPLATE_FIELDS[key] + "   ", true) + run("{{" + key + "}}"))).join("");
  zip.file(
    "word/document.xml",
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${content}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1300" w:right="1280" w:bottom="1300" w:left="1500"/></w:sectPr></w:body></w:document>`
  );
  return zip.generate({ type: "nodebuffer" });
}

export async function appendixPdf(docx: Buffer) {
  const form = new FormData();
  form.append("files", new Blob([new Uint8Array(docx)]), "appendix.docx");
  try {
    const host = process.env.APPENDIX_PDF_ORIGIN || "http://helios-appendix-pdf:3000";
    const response = await fetch(host + "/forms/libreoffice/convert", {
      method: "POST",
      body: form,
      redirect: "error",
      signal: AbortSignal.timeout(42000)
    });
    if (!response.ok || !response.body || !response.headers.get("content-type")?.startsWith("application/pdf"))
      throw new Error();
    const reader = response.body.getReader();
    let length = 0;
    const parts: Uint8Array[] = [];
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > 40 * 1024 * 1024) {
        await reader.cancel();
        throw new Error();
      }
      parts.push(value);
    }
    const pdf = Buffer.concat(parts);
    if (pdf.subarray(0, 5).toString() !== "%PDF-") throw new Error();
    return pdf;
  } catch {
    throw new ServiceUnavailableException(
      "Không chuyển được biểu mẫu sang PDF. Hãy thử lại hoặc chọn Xuất file để tải Word."
    );
  }
}
