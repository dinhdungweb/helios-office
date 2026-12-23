import { BadRequestException } from "@nestjs/common";
import Docxtemplater from "docxtemplater";
import type InspectModule from "docxtemplater/js/inspect-module";
import { createRequire } from "node:module";
import PizZip from "pizzip";
import { fromBuffer } from "yauzl";

export const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export const MAX_TEMPLATE_BYTES = 5 * 1024 * 1024;

export const CONTRACT_TEMPLATE_FIELDS = {
  "appendix.parentCode": "Mã hợp đồng cha",
  "appendix.terminatedAt": "Ngày thanh lý phụ lục",
  "appendix.note": "Mô tả phụ lục",
  "employee.fullName": "Họ và tên nhân viên",
  "employee.code": "Mã nhân viên",
  "employee.department": "Phòng ban hiện tại",
  "contract.code": "Mã hợp đồng",
  "contract.type": "Loại hợp đồng",
  "contract.startDate": "Ngày hiệu lực",
  "contract.endDate": "Ngày kết thúc",
  "contract.signedDate": "Ngày ký",
  "contract.signer": "Người ký",
  "contract.department": "Phòng ban trên hợp đồng",
  "contract.position": "Vị trí",
  "contract.jobTitle": "Chức danh",
  "contract.workplace": "Nơi làm việc",
  "contract.workMode": "Hình thức làm việc",
  "contract.workingHours": "Giờ làm việc",
  "contract.basicSalary": "Lương cơ bản (VNĐ)",
  "contract.insuranceSalary": "Lương đóng bảo hiểm (VNĐ)",
  "contract.allowances": "Phụ cấp (VNĐ)"
} as const;

export type ContractTemplateField = keyof typeof CONTRACT_TEMPLATE_FIELDS;

const FIELD_NAMES = new Set(Object.keys(CONTRACT_TEMPLATE_FIELDS));
const createInspector = createRequire(__filename)("docxtemplater/js/inspect-module") as () => InspectModule;
const REQUIRED_PARTS = ["[Content_Types].xml", "word/document.xml"];

export function includesSalary(fields: readonly string[]) {
  return fields.some((field) => field === "contract.basicSalary" || field === "contract.insuranceSalary" || field === "contract.allowances");
}

// Bound the sizes before handing the ZIP to the in-memory Word renderer.
async function checkArchive(body: Buffer) {
  if (!body.length || body.length > MAX_TEMPLATE_BYTES) {
    throw new BadRequestException("Tệp mẫu phải có dung lượng từ 1 byte đến 5 MB.");
  }
  await new Promise<void>((resolve, reject) => {
    const invalid = () => new BadRequestException("Tệp mẫu phải là tệp Word .docx hợp lệ và không chứa macro hoặc đối tượng nhúng.");
    fromBuffer(body, { lazyEntries: true, validateEntrySizes: true }, (error, zip) => {
      if (error || !zip) return reject(invalid());
      const paths = new Set<string>();
      let size = 0;
      zip.on("error", () => reject(invalid()));
      zip.on("entry", (entry) => {
        size += entry.uncompressedSize;
        if (
          paths.has(entry.fileName) || size > 32 * 1024 * 1024 || entry.uncompressedSize > 12 * 1024 * 1024 ||
          (entry.generalPurposeBitFlag & 1) !== 0 || /(?:vbaProject\.bin|^word\/(?:activeX|embeddings)\/)/i.test(entry.fileName)
        ) {
          zip.close();
          reject(invalid());
          return;
        }
        paths.add(entry.fileName);
        zip.openReadStream(entry, (streamError, stream) => {
          if (streamError || !stream) {
            zip.close();
            reject(invalid());
            return;
          }
          stream.on("error", () => {
            zip.close();
            reject(invalid());
          });
          stream.on("end", () => zip.readEntry());
          stream.resume();
        });
      });
      zip.on("end", () => REQUIRED_PARTS.every((path) => paths.has(path)) ? resolve() : reject(invalid()));
      if (zip.entryCount > 512) {
        zip.close();
        reject(invalid());
      } else {
        zip.readEntry();
      }
    });
  });
}

function compile(body: Buffer) {
  try {
    const inspector = createInspector();
    const doc = new Docxtemplater(new PizZip(body), {
      delimiters: { start: "{{", end: "}}" },
      errorLogging: false,
      linebreaks: true,
      nullGetter: () => "",
      modules: [inspector]
    });
    const tags = inspector.getAllStructuredTags();
    if (tags.some((tag) => tag.module || (typeof tag.value !== "string" || !FIELD_NAMES.has(tag.value)))) {
      throw new BadRequestException("Mẫu có trường không được hỗ trợ. Hãy kiểm tra danh sách trường mẫu.");
    }
    return { doc, fields: [...new Set(tags.map((tag) => String(tag.value)))] };
  } catch (error) {
    if (error instanceof BadRequestException) throw error;
    throw new BadRequestException("Không đọc được tệp Word hoặc cú pháp trường mẫu không hợp lệ.");
  }
}

export async function validateContractTemplate(body: Buffer) {
  await checkArchive(body);
  return compile(body).fields;
}

export function renderContractDocx(body: Buffer, values: Record<ContractTemplateField, string>) {
  const { doc, fields } = compile(body);
  return { body: doc.render(values).toBuffer(), fields };
}
