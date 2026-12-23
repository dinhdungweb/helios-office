import type { Workbook, Worksheet } from "exceljs";
import { createHash } from "node:crypto";

export type SheetImage = { field: string; cell: string; index: number; digest: string; mime: string; size: number };
export type ImageOptions = { imageFields?: string[]; skipImageConflicts?: boolean };

export function pictureBytes(book: Workbook, index: number) {
  const data = book.getImage(index)?.buffer;
  return data && Buffer.isBuffer(data) ? data : Buffer.alloc(0);
}
export const digestPicture = (data: Buffer) => createHash("sha256").update(data).digest("hex");
export function collectImages(
  book: Workbook,
  sheet: Worksheet,
  columns: { field: string; index: number }[],
  from: number,
  to: number | null,
  options: ImageOptions,
) {
  const images = new Map<number, SheetImage[]>();
  if (!options.imageFields?.length) return images;
  const mapped = new Map(columns.filter((c) => options.imageFields!.includes(c.field)).map((c) => [c.index, c.field]));
  const seen = new Map<number, { mime: string; size: number; digest: string }>();
  for (const { range, imageId } of sheet.getImages()) {
    const col = range.tl.nativeCol + 1,
      row = range.tl.nativeRow + 1;
    const field = mapped.get(col);
    if (!field || row < from || (to !== null && row > to)) continue;
    const index = Number(imageId);
    if (!seen.has(index)) {
      const buffer = pictureBytes(book, index);
      const magic = buffer.subarray(0, 12).toString("hex");
      const mime = magic.startsWith("89504e470d0a1a0a")
        ? "image/png"
        : magic.startsWith("ffd8ff")
          ? "image/jpeg"
          : magic.startsWith("52494646") && magic.endsWith("57454250")
            ? "image/webp"
            : "";
      seen.set(index, { mime, size: buffer.length, digest: digestPicture(buffer) });
    }
    const refs = images.get(row) ?? [];
    refs.push({ field, cell: sheet.getCell(row, col).address, index, ...seen.get(index)! });
    images.set(row, refs);
  }
  return images;
}
