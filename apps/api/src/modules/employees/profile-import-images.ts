import { BadRequestException, ConflictException, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { Workbook } from "exceljs";
import { ObjectStorageService } from "../../common/files/object-storage.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { TransferContext, SheetRow } from "../../common/import-export/import-export.types";
import { digestPicture, pictureBytes, type SheetImage } from "../../common/import-export/sheet-images";
import type { ProfilePlan } from "./profile-import-plan";
import type { Cells } from "./profile-import-cells";

export const imageFields = [
  "avatar",
  "identityFront",
  "identityBack",
  "passportImage",
  "other:family:front",
  "other:family:back",
  "onboardingFile19",
  "onboardingFile22",
];
export function selectProfileImages(row: SheetRow, skip: boolean, limit: number, allowed=imageFields) {
  const accepted: SheetImage[] = [],
    skipped: string[] = [];
  const groups = new Map<string, SheetImage[]>();
  for (const image of row.images ?? []) {
    if (!allowed.includes(image.field)) throw new BadRequestException("Cột ảnh không hợp lệ.");
    const group = groups.get(image.field) ?? [];
    group.push(image);
    groups.set(image.field, group);
  }
  for (const [field, images] of groups) {
    const image = images[0];
    if (images.length > 1) {
      if (skip) {
        skipped.push(field);
        continue;
      }
      throw new BadRequestException(
        "Ô " + image.cell + " có " + images.length + " ảnh. Chỉ đặt một ảnh mỗi ô hoặc chọn bỏ qua ô chồng ảnh.",
      );
    }
    if (row.values[field] != null)
      throw new BadRequestException("Ô " + image.cell + " chứa cả ảnh và giá trị. Chỉ giữ một nguồn.");
    if (!image.mime || !image.size || image.size > limit)
      throw new BadRequestException(
        "Ô " + image.cell + " cần một ảnh JPG, PNG hoặc WebP tối đa " + limit / 1048576 + " MB.",
      );
    accepted.push(image);
  }
  return { accepted, skipped };
}

type ImageWrite = SheetImage & { id: string; key: string; name: string; checksum: string };
type PictureRow = { row: number; payload: { pictures?: SheetImage[] } };
@Injectable()
export class ProfileImageImport {
  readonly limit: number;
  private readonly logger = new Logger(ProfileImageImport.name);
  constructor(
    private readonly db: PrismaService,
    private readonly storage: ObjectStorageService,
    config: ConfigService,
  ) {
    this.limit = Number(config.get("FILE_MAX_IMAGE_MB") ?? 10) * 1048576;
  }

  // Reopen the account's original workbook only after confirmation. No image bytes in job JSON.
  async stage(context: TransferContext, rows: PictureRow[]) {
    const output = new Map<number, ImageWrite[]>();
    if (!rows.some((r) => r.payload.pictures?.length)) return output;
    if (!context.jobId) throw new ConflictException("Thiếu phiên import ảnh.");
    const job = await this.db.importJob.findUnique({ where: { id: context.jobId }, include: { file: true } });
    const file = job?.file;
    if (
      !file ||
      job?.createdById !== context.accountId ||
      job.status !== "committing" ||
      job.type !== "employee_mapped" ||
      file.ownerId !== context.accountId ||
      file.purpose !== "import_file" ||
      file.status !== "ready"
    )
      throw new ConflictException("Không tìm thấy tệp gốc của phiên import.");
    const book = new Workbook();
    const bytes = await this.storage.get(file.objectKey);
    if (bytes.length !== file.size) throw new ConflictException("File đã thay đổi. Kiểm tra lại.");
    await book.xlsx.load(bytes as unknown as ArrayBuffer);
    const sheet = book.worksheets[0];
    const anchors = new Map<string, number[]>();
    for (const p of sheet.getImages()) {
      const cell = sheet.getCell(p.range.tl.nativeRow + 1, p.range.tl.nativeCol + 1).address;
      const refs = anchors.get(cell) ?? [];
      refs.push(Number(p.imageId));
      anchors.set(cell, refs);
    }
    try {
      let size = 0;
      for (const { row, payload } of rows) {
        if (!payload.pictures?.length) continue;
        const writes: ImageWrite[] = [];
        output.set(row, writes);
        for (const pic of payload.pictures) {
          const body = pictureBytes(book, pic.index);
          const refs = anchors.get(pic.cell);
          if (
            refs?.length !== 1 ||
            refs[0] !== pic.index ||
            body.length !== pic.size ||
            body.length > this.limit ||
            digestPicture(body) !== pic.digest
          )
            throw new ConflictException("Ảnh tại ô " + pic.cell + " đã thay đổi. Kiểm tra lại.");
          size += body.length;
          if (size > 100 * 1048576) throw new BadRequestException("Tổng dung lượng ảnh vượt 100 MB.");
          const id = randomUUID();
          const name = "image-" + pic.cell + "." + pic.mime.split("/")[1];
          const key = "profile-import/" + job.id + "/" + id + "-" + name;
          const entry = { ...pic, id, key, name, checksum: "" };
          writes.push(entry);
          entry.checksum = (await this.storage.put(key, body, pic.mime)).etag ?? "";
        }
      }
      return output;
    } catch (error) {
      await this.discard(output);
      throw error;
    }
  }

  async discard(output: Map<number, ImageWrite[]>) {
    for (const writes of output.values())
      for (const item of writes) {
        try {
          // Do not remove objects on an ambiguous database commit.
          if (!(await this.db.storedFile.findUnique({ where: { id: item.id }, select: { id: true } })))
            await this.storage.delete(item.key);
        } catch {
          this.logger.warn("Không dọn được tệp ảnh tạm " + item.id);
        }
      }
  }

  async bind(
    tx: Prisma.TransactionClient,
    writes: ImageWrite[],
    employeeId: string,
    accountId: string,
    cells: Cells,
    plan: ProfilePlan,
  ) {
    for (const item of writes) {
      const { field, id, mime: mimeType, name: fileName, size } = item;
      const purpose =
        field === "avatar"
          ? "employee_avatar"
          : field.startsWith("onboardingFile")
            ? "employee_document"
            : "employee_record_image";
      await tx.storedFile.create({
        data: {
          id,
          purpose,
          bucket: this.storage.bucket,
          objectKey: item.key,
          mimeType,
          fileName,
          size,
          ownerId: employeeId,
          ownerType: "Employee",
          uploadedById: accountId,
          checksum: item.checksum,
          status: "ready",
        },
      });
      if (field === "avatar") continue;
      if (purpose === "employee_document") {
        await tx.employeeDocument.create({
          data: { employeeId, fileId: id, fieldName: field, fileName, mimeType, size },
        });
      } else if (field.startsWith("other:family:")) {
        const relative = plan.related.family.at(-1);
        if (!relative || !cells["other:family:fullName"]) throw new BadRequestException("Thiếu họ tên người thân.");
        relative[field.endsWith(":front") ? "front" : "back"] = id;
      } else cells[field] = id;
    }
  }
}
