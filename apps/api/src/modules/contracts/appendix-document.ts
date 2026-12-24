import { ServiceUnavailableException } from "@nestjs/common";
import PizZip from "pizzip";
import { appendixLayout, type AppendixLayout } from "./appendix-layout";

// A generic form without a sample company's identity, signatures or legal terms.
export function appendixSummary(data?: AppendixLayout) {
  const zip = new PizZip();
  zip.file(
    "[Content_Types].xml",
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
  );
  zip.file(
    "_rels/.rels",
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
  );
  zip.file("word/document.xml", appendixLayout(data));
  return zip.generate({ type: "nodebuffer" });
}

export async function appendixPdf(docx: Buffer | Buffer[]) {
  const form = new FormData();
  if (Array.isArray(docx)) {
    // LibreOffice orders inputs by filename. Keep the order of the selected rows.
    form.append("merge", "true");
    docx.forEach((file, i) =>
      form.append("files", new Blob([new Uint8Array(file)]), String(i + 1).padStart(3, "0") + ".docx")
    );
  } else {
    form.append("files", new Blob([new Uint8Array(docx)]), "appendix.docx");
  }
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
