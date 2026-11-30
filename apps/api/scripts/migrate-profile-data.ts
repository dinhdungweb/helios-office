import { resolve } from "node:path";
import { ConfigService } from "@nestjs/config";
import { config as loadEnv } from "dotenv";
import { PiiCipherService } from "../src/common/pii/pii-cipher.service";
import { PrismaService } from "../src/common/prisma/prisma.service";
import { ProfileDataImportService } from "../src/modules/employee-records/profile-data-import.service";
import { migrateProfileData } from "../src/modules/employee-records/profile-data-migration";
import { SalaryProfilesService } from "../src/modules/salary-profiles/salary-profiles.service";

// Phase 4 task 6: moves personal data out of Employee.profileData into the encrypted record tables
// and scrubs the audit log values that copied it. Needs the same PII_* keys as the API.
// usage: npm run migrate:profile-data -- [--dry-run]
// Run it on a copy of the database first; it can be run again safely.

async function main() {
  for (const path of [resolve(process.cwd(), ".env"), resolve(process.cwd(), "../../.env")]) loadEnv({ path, quiet: true });
  const dryRun = process.argv.includes("--dry-run");
  const prisma = new PrismaService();
  const pii = new PiiCipherService(new ConfigService());
  pii.onModuleInit();
  try {
    const report = await migrateProfileData(prisma, new ProfileDataImportService(pii, new SalaryProfilesService(prisma, pii, {} as never, {} as never)), { dryRun, log: (line) => console.log(line) });
    console.log(`\n${dryRun ? "[Chạy thử — chưa ghi gì] " : ""}Đã đọc ${report.scanned} hồ sơ: chuyển ${report.migrated}, bỏ qua ${report.skipped} (không còn gì để chuyển), giữ nguyên ${report.conflicts.length} (trùng số).`);
    console.log(`Số dòng: ${Object.entries(report.counts).map(([key, count]) => `${key} ${count}`).join(", ") || "0"}`);
    if (!dryRun) console.log(`Audit log đã xoá số: ${report.auditLogsRedacted}`);
    for (const conflict of report.conflicts) console.log(`  TRÙNG  ${conflict.employee}: ${conflict.reason}`);
    for (const problem of report.problems) console.log(`  CẦN XEM ${problem.employee}: ${problem.problem}`);
    if (report.leftovers.length) {
      console.error(`Còn khoá nhạy cảm dạng chữ thường trong profileData: ${report.leftovers.join(", ")}`);
      process.exitCode = 1;
    } else if (!dryRun) console.log("Kiểm tra cuối: không còn khoá nhạy cảm dạng chữ thường trong profileData.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
