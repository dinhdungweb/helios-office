import { resolve } from "node:path";
import { ConfigService } from "@nestjs/config";
import { config as loadEnv } from "dotenv";
import { PiiCipherService } from "../src/common/pii/pii-cipher.service";
import { PrismaService } from "../src/common/prisma/prisma.service";
import { rotatePii } from "../src/common/pii/pii-rotation";

async function main() {
  const flags = process.argv.slice(2);
  if (flags.length > 1 || flags.some((flag) => flag !== "--apply" && flag !== "--dry-run")) {
    throw new Error("Dùng pii:rotate với --dry-run hoặc --apply.");
  }
  const apply = flags.includes("--apply");
  for (const path of [resolve(process.cwd(), ".env"), resolve(process.cwd(), "../../.env")]) loadEnv({ path, quiet: true });
  if (!process.env.DATABASE_URL || !process.env.PII_ENCRYPTION_KEY || !process.env.PII_INDEX_KEY) {
    throw new Error("Cần cấu hình DATABASE_URL, PII_ENCRYPTION_KEY và PII_INDEX_KEY trước khi xoay khóa.");
  }
  const pii = new PiiCipherService(new ConfigService());
  pii.onModuleInit();
  const prisma = new PrismaService();
  try {
    const report = await rotatePii(prisma, pii, apply);
    console.log(`${apply ? "Đã ghi" : "Chạy thử"}: ${report.checked} giá trị đã kiểm tra, ${report.changed} ô trong DB ${apply ? "đã cập nhật" : "cần cập nhật"}.`);
    if (report.concurrent) {
      console.error(`${report.concurrent} ô thay đổi trong lúc chạy. Hãy chạy lại trước khi bỏ khóa cũ.`);
      process.exitCode = 1;
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Không thể xoay khóa PII.");
  process.exitCode = 1;
});
