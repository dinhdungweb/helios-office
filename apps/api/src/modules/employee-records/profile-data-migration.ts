import { Prisma, type PrismaClient } from "@prisma/client";
import { redactDeep } from "../employees/employee-redaction";
import { ProfileDataConflict, type ProfileDataImportService } from "./profile-data-import.service";
import { SENSITIVE_PROFILE_KEYS, hasMovableProfileData } from "./profile-data-split";

// Phase 4 task 6 (docs/design/employee-profile-contract.md §9): moves the personal data the old
// create form left in Employee.profileData into the encrypted record tables, then removes it from
// the audit log values that copied it. Safe to run again: a profile with nothing left to move is
// skipped, and each profile is moved in one transaction (records + profileData together).

export type MigrationReport = {
  dryRun: boolean;
  scanned: number;
  migrated: number;
  skipped: number;
  conflicts: { employee: string; reason: string }[];
  counts: Record<string, number>;
  problems: { employee: string; problem: string }[];
  auditLogsRedacted: number;
  // Profiles still holding a plain-text personal key after the run: must be empty.
  leftovers: string[];
};

const isEncrypted = (value: unknown) => typeof value === "string" && value.startsWith("pii:");


export function plainSensitiveKeys(data: unknown) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return [];
  return SENSITIVE_PROFILE_KEYS.filter((key) => {
    const value = (data as Record<string, unknown>)[key];
    return value !== undefined && value !== null && value !== "" && !(isEncrypted(value) || (Array.isArray(value) && value.every(isEncrypted)));
  });
}

export async function migrateProfileData(prisma: PrismaClient, importer: ProfileDataImportService, options: { dryRun?: boolean; log?: (line: string) => void } = {}): Promise<MigrationReport> {
  const log = options.log ?? (() => undefined);
  const report: MigrationReport = { dryRun: Boolean(options.dryRun), scanned: 0, migrated: 0, skipped: 0, conflicts: [], counts: {}, problems: [], auditLogsRedacted: 0, leftovers: [] };
  const add = (counts: Record<string, number>) => {
    for (const [key, value] of Object.entries(counts)) report.counts[key] = (report.counts[key] ?? 0) + value;
  };

  const employees = await prisma.employee.findMany({ select: { id: true, code: true, fullName: true, startDate: true, profileData: true }, orderBy: { code: "asc" } });
  for (const employee of employees) {
    report.scanned += 1;
    if (!hasMovableProfileData(employee.profileData, isEncrypted)) {
      report.skipped += 1;
      continue;
    }
    const split = importer.split(employee.profileData);
    if (options.dryRun) {
      add({
        identityDocuments: split.identityDocuments.length,
        taxInsurance: Number(Boolean(split.taxCode)) + Number(Boolean(split.socialInsuranceNumber)),
        bankAccounts: split.bankAccounts.length,
        relatives: split.relatives.length,
        qualifications: split.qualifications.length,
        experiences: split.experiences.length,
        compensation: Number(Boolean(split.compensation))
      });
      for (const problem of split.problems) report.problems.push({ employee: employee.code, problem });
      report.migrated += 1;
      continue;
    }
    try {
      const result = await prisma.$transaction(async (tx) => {
        const imported = await importer.apply(tx, employee, split, { markMigrated: true });
        await tx.employee.update({ where: { id: employee.id }, data: { profileData: imported.profileData as Prisma.InputJsonValue } });
        return imported;
      });
      add(result.counts);
      for (const problem of result.problems) report.problems.push({ employee: employee.code, problem });
      report.migrated += 1;
      log(`${employee.code}: đã chuyển ${Object.entries(result.counts).filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join(", ") || "(chỉ xoá khoá trống)"}`);
    } catch (error) {
      if (!(error instanceof ProfileDataConflict)) throw error;
      report.conflicts.push({ employee: employee.code, reason: error.message });
      log(`${employee.code}: GIỮ NGUYÊN — ${error.message}`);
    }
  }

  if (!options.dryRun) {
    // Audit values written before this change may hold the same numbers.
    let cursor: string | undefined;
    for (;;) {
      const batch = await prisma.auditLog.findMany({
        // Employee entries, and account entries whose snapshot carried the employee row.
        where: { entityType: { in: ["Employee", "UserAccount"] } },
        select: { id: true, beforeValue: true, afterValue: true },
        orderBy: { id: "asc" },
        take: 500,
        ...(cursor ? { skip: 1, cursor: { id: cursor } } : {})
      });
      if (!batch.length) break;
      for (const entry of batch) {
        const beforeValue = redactDeep(entry.beforeValue);
        const afterValue = redactDeep(entry.afterValue);
        if (JSON.stringify(beforeValue) === JSON.stringify(entry.beforeValue) && JSON.stringify(afterValue) === JSON.stringify(entry.afterValue)) continue;
        await prisma.auditLog.update({
          where: { id: entry.id },
          data: { beforeValue: (beforeValue ?? Prisma.DbNull) as Prisma.InputJsonValue, afterValue: (afterValue ?? Prisma.DbNull) as Prisma.InputJsonValue }
        });
        report.auditLogsRedacted += 1;
      }
      cursor = batch[batch.length - 1].id;
    }
  }

  const after = options.dryRun ? [] : await prisma.employee.findMany({ select: { code: true, profileData: true } });
  report.leftovers = after.filter((employee) => plainSensitiveKeys(employee.profileData).length).map((employee) => employee.code);
  return report;
}
