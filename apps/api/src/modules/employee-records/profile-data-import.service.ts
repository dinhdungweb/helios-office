import {setCertificateType} from "./certificate-type-link";
import { ConflictException, Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PiiCipherService, type PiiField } from "../../common/pii/pii-cipher.service";
import { RECORD_PII_FIELDS as F } from "./employee-records.service";
import { SalaryProfilesService } from "../salary-profiles/salary-profiles.service";
import { COMPENSATION_AMOUNT_KEY, COMPENSATION_UNREADABLE_KEY, PROFILE_DATA_MIGRATED_KEY, readAmount, splitProfileData, type ProfileDataSplit } from "./profile-data-split";

// Phase 4 task 6: writes what splitProfileData() took out of Employee.profileData into the encrypted
// record tables (task 3) and returns the profileData to keep. Used when a profile is created and by
// `npm run migrate:profile-data`. The caller runs it in the same transaction as the profileData
// update, so a second run finds nothing left to move and creates no duplicates.

// Task 6 encrypted the old salary amount in place with this field; task 4 moves it to a salary profile.
export const COMPENSATION_PII_FIELD: PiiField = { table: "Employee", column: `profileData.${COMPENSATION_AMOUNT_KEY}` };

export type ProfileDataImportResult = {
  profileData: Record<string, unknown>;
  counts: { identityDocuments: number; taxInsurance: number; bankAccounts: number; relatives: number; qualifications: number; experiences: number; compensation: number };
  problems: string[];
};

const day = (value: string | null) => (value ? new Date(`${value}T00:00:00.000Z`) : null);

// A number already used by another profile: nothing is written, the caller decides (409 on create,
// reported and left for HR by the migration).
export class ProfileDataConflict extends ConflictException {}

@Injectable()
export class ProfileDataImportService {
  constructor(
    private readonly pii: PiiCipherService,
    private readonly salary: SalaryProfilesService
  ) {}

  split(profileData: unknown) {
    return splitProfileData(profileData);
  }

  async apply(
    tx: Prisma.TransactionClient,
    employee: { id: string; fullName: string; startDate: Date },
    split: ProfileDataSplit,
    options: { markMigrated?: boolean } = {}
  ): Promise<ProfileDataImportResult> {
    const problems = [...split.problems];
    const counts = { identityDocuments: 0, taxInsurance: 0, bankAccounts: 0, relatives: 0, qualifications: 0, experiences: 0, compensation: 0 };
    const seal = (value: string, field: PiiField) => this.pii.encrypt(value, field);

    for (const document of split.identityDocuments) {
      const numberIndex = this.pii.index(document.number, document.kind);
      const existing = await tx.employeeIdentityDocument.findUnique({ where: { kind_numberIndex: { kind: document.kind, numberIndex } }, select: { employeeId: true } });
      if (existing && existing.employeeId !== employee.id) throw new ProfileDataConflict(`Số giấy tờ •••• ${this.pii.last4(document.number)} đã thuộc hồ sơ khác.`);
      if (existing) continue;
      await tx.employeeIdentityDocument.create({
        data: {
          employeeId: employee.id,
          kind: document.kind,
          number: seal(document.number, F.document),
          numberLast4: this.pii.last4(document.number),
          numberIndex,
          issuedDate: day(document.issuedDate),
          issuedPlace: document.issuedPlace,
          expiryDate: day(document.expiryDate),
          subType: document.subType
        }
      });
      counts.identityDocuments += 1;
    }

    const numbers = [
      { value: split.taxCode, kind: "tax_code", label: "Mã số thuế", field: F.taxCode, column: "taxCode", last4: "taxCodeLast4", index: "taxCodeIndex" },
      { value: split.socialInsuranceNumber, kind: "social_insurance", label: "Số sổ BHXH", field: F.socialInsurance, column: "socialInsuranceNumber", last4: "socialInsuranceLast4", index: "socialInsuranceIndex" }
    ] as const;
    const current = await tx.employee.findUniqueOrThrow({ where: { id: employee.id }, select: { taxCodeIndex: true, socialInsuranceIndex: true } });
    const employeeData: Prisma.EmployeeUpdateInput = {};
    for (const number of numbers) {
      if (!number.value) continue;
      const index = this.pii.index(number.value, number.kind);
      const owner = await tx.employee.findFirst({ where: { [number.index]: index, NOT: { id: employee.id } }, select: { id: true } });
      if (owner) throw new ProfileDataConflict(`${number.label} •••• ${this.pii.last4(number.value)} đã thuộc hồ sơ khác.`);
      const stored = current[number.index];
      if (stored === index) continue;
      if (stored) {
        // The number already on the profile was entered as a structured value: it is kept.
        problems.push(`${number.label}: hồ sơ đã có số khác, giữ số hiện tại và bỏ số trong dữ liệu cũ (•••• ${this.pii.last4(number.value)}).`);
        continue;
      }
      Object.assign(employeeData, { [number.column]: seal(number.value, number.field), [number.last4]: this.pii.last4(number.value), [number.index]: index });
      counts.taxInsurance += 1;
    }
    if (Object.keys(employeeData).length) await tx.employee.update({ where: { id: employee.id }, data: employeeData });

    if (split.bankAccounts.length) {
      const hasPrimary = (await tx.employeeBankAccount.count({ where: { employeeId: employee.id, isPrimary: true } })) > 0;
      for (const account of split.bankAccounts) {
        await tx.employeeBankAccount.create({
          data: {
            employeeId: employee.id,
            bankName: account.bankName,
            bankBranch: account.bankBranch,
            accountName: account.accountName ?? employee.fullName,
            accountNumber: seal(account.accountNumber, F.bank),
            accountNumberLast4: this.pii.last4(account.accountNumber),
            isPrimary: account.isPrimary && !hasPrimary
          }
        });
        counts.bankAccounts += 1;
      }
    }

    for (const relative of split.relatives) {
      await tx.employeeRelative.create({
        data: {
          employeeId: employee.id,
          fullName: relative.fullName,
          relation: relative.relation,
          birthDate: day(relative.birthDate),
          phone: relative.phone,
          occupation: relative.occupation ?? null,
          permanentAddress: relative.permanentAddress ?? null,
          temporaryAddress: relative.temporaryAddress ?? null,
          currentAddress: relative.currentAddress ?? null,
          identityNumber: relative.identityNumber ? seal(relative.identityNumber, F.relativeIdentity) : null,
          identityNumberLast4: relative.identityNumber ? this.pii.last4(relative.identityNumber) : null,
          taxCode: relative.taxCode ? seal(relative.taxCode, F.relativeTax) : null,
          taxCodeLast4: relative.taxCode ? this.pii.last4(relative.taxCode) : null,
          isDependent: relative.isDependent,
          dependentFrom: day(relative.dependentFrom),
          dependentTo: day(relative.dependentTo),
          note: relative.note
        }
      });
      counts.relatives += 1;
    }

    for (const qualification of split.qualifications) {
      const createdQualification=await tx.employeeQualification.create({
        data: {
          employeeId: employee.id,
          kind: qualification.kind,
          name: qualification.name,
          institution: qualification.institution,
          major: qualification.major,
          level: qualification.level,
          number: qualification.number,
          fromDate: day(qualification.fromDate),
          toDate: day(qualification.toDate),
          expiryDate: day(qualification.expiryDate),
          note: qualification.note
        }
      });
      if(qualification.certificateTypeId!==undefined)await setCertificateType(tx,createdQualification.id,qualification.kind,qualification.certificateTypeId);
      counts.qualifications += 1;
    }

    for (const experience of split.experiences) {
      await tx.employeeExperience.create({
        data: {
          employeeId: employee.id,
          company: experience.company,
          position: experience.position,
          fromDate: day(experience.fromDate),
          toDate: day(experience.toDate),
          description: experience.description,
          reference: experience.reference,
          referencePhone: experience.referencePhone
        }
      });
      counts.experiences += 1;
    }

    const profileData: Record<string, unknown> = { ...split.rest };
    if (split.compensation) {
      const compensation = split.compensation;
      const amount = compensation.amount ?? (compensation.encrypted ? readAmount(this.pii.decrypt(compensation.encrypted, COMPENSATION_PII_FIELD), problems) : null);
      // The old form: "salary" (fixed / hourly / commission), "allowance" or "bonus".
      const code = compensation.type === "allowance" || compensation.type === "bonus" ? "other_allowance" : compensation.form === "hourly" ? "hourly" : "basic";
      const component = amount === null ? null : await tx.salaryComponent.findUnique({ where: { code } });
      if (amount === null || !component) {
        if (amount !== null) problems.push(`Lương / phụ cấp: không có khoản "${code}" trong danh mục, giữ số tiền đã mã hoá để HR nhập lại.`);
        profileData[COMPENSATION_UNREADABLE_KEY] = compensation.encrypted ?? this.pii.encrypt(compensation.raw ?? "", COMPENSATION_PII_FIELD);
      } else {
        await this.salary.insert(tx, employee.id, {
          effectiveFrom: compensation.startDate ?? employee.startDate.toISOString().slice(0, 10),
          note: compensation.note ?? "Chuyển từ hồ sơ cũ",
          lines: [{ componentId: component.id, amount }],
          sourceType: "migration"
        });
        counts.compensation = 1;
      }
    }
    if (options.markMigrated) profileData[PROFILE_DATA_MIGRATED_KEY] = new Date().toISOString();

    return { profileData, counts, problems };
  }
}
