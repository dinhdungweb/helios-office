import { saveHistory } from "./profile-import-history";
import { ConflictException, ForbiddenException, Injectable } from "@nestjs/common";
import type { Prisma, Employee } from "@prisma/client";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { TransferContext } from "../../common/import-export/import-export.types";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { SENSITIVE_MANAGE_PERMISSIONS } from "../employee-records/employee-records.service";
import { ProfileDataImportService } from "../employee-records/profile-data-import.service";
import { splitFromRecords } from "../employee-records/profile-data-split";
import { CONTRACT_MANAGE_KEYS, ContractsService } from "../contracts/contracts.service";
import { SALARY_MANAGE_PERMISSIONS, SalaryProfilesService } from "../salary-profiles/salary-profiles.service";
import { documents } from "./profile-import-documents";
import { contractKeys, salaryKeys } from "./profile-import-fields";
import type { Cells } from "./profile-import-cells";
import type { ProfilePlan } from "./profile-import-plan";

export async function importRights(scopes: DataScopeService, user: AuthenticatedUser, keys: string[]) {
  const rights = async (fields: string[], permissions: readonly string[]) => {
    if (!fields.some((k) => keys.includes(k))) return;
    if (
      user.account?.adminRole !== "system_admin" &&
      !(await scopes.grantsFor(user.account!.id, permissions)).some((g) => permissions.includes(g.key))
    )
      throw new ForbiddenException("Không có quyền import hợp đồng hoặc lương.");
    return scopes.resolve(user, permissions);
  };
  return {
    sensitive: await scopes.resolve(user, SENSITIVE_MANAGE_PERMISSIONS),
    pay: await rights(salaryKeys, SALARY_MANAGE_PERMISSIONS),
    contracts: await rights(contractKeys, CONTRACT_MANAGE_KEYS),
  };
}
export type Rights = Awaited<ReturnType<typeof importRights>>;
export function checkRights(scopes: DataScopeService, rights: Rights, context: TransferContext, dept: string) {
  const original = context.options?.profileRights as Rights | undefined;
  for (const key of ["sensitive", "pay", "contracts"] as const) {
    const previous = original?.[key],
      current = rights[key];
    if (
      (current && !scopes.departmentInScope(current, dept)) ||
      (previous && !scopes.departmentInScope(previous, dept)) ||
      (key !== "sensitive" && !!current !== !!previous)
    )
      throw new ForbiddenException("Không còn quyền import trong phòng ban này.");
  }
}

@Injectable()
export class ProfileImportWriter {
  constructor(
    private readonly pii: PiiCipherService,
    private readonly records: ProfileDataImportService,
    private readonly salary: SalaryProfilesService,
    private readonly contracts: ContractsService,
  ) {}
  async write(tx: Prisma.TransactionClient, user: AuthenticatedUser, employee: Employee, c: Cells, plan: ProfilePlan) {
    const employeeId = employee.id;
    await saveHistory(tx,this.pii,employeeId,plan.history);
    const actor = { accountId: user.account!.id, employeeId: user.account!.employeeId ?? null };
    await documents(tx, this.pii, user, employeeId, c, true);
    if (plan.regionId)
      await tx.employeeWageAssignment.upsert({
        where: { employeeId },
        create: { employeeId, regionId: plan.regionId },
        update: { regionId: plan.regionId },
      });
    const { input, certificates, family } = plan.related;
    const { qualifications = [], relatives = [], ...rest } = input;
    if (rest.bankAccounts?.length || rest.experiences?.length)
      await this.records.apply(tx, employee, splitFromRecords(rest));
    for (const [i, relative] of relatives.entries()) {
      const { front, back } = family[i];
      const old = await tx.employeeRelative.findFirst({
        where: { employeeId, fullName: relative.fullName, relation: relative.relation },
      });
      if (old) throw new ConflictException("Người thân cùng tên và quan hệ đã tồn tại. Kiểm tra hồ sơ.");
      await this.records.apply(tx, employee, splitFromRecords({ relatives: [relative] }));
      if (front || back)
        await tx.employeeRelative.updateMany({
          where: { employeeId, fullName: relative.fullName, relation: relative.relation },
          data: { frontFileId: front, backFileId: back },
        });
    }
    let i = 0;
    for (const q of qualifications) {
      const file = q.kind === "certificate" ? certificates[i++]["đính kèm"] : undefined;
      const where = {
        employeeId,
        kind: q.kind,
        name: q.name,
        number: q.number ?? null,
        institution: q.institution ?? null,
        fromDate: q.fromDate ? new Date(q.fromDate) : null,
      };
      if (await tx.employeeQualification.findFirst({ where }))
        throw new ConflictException("Bằng cấp hoặc chứng chỉ đã tồn tại.");
      await this.records.apply(tx, employee, splitFromRecords({ qualifications: [q] }));
      if (file) await tx.employeeQualification.updateMany({ where, data: { attachmentFileId: file } });
    }
    for (const { binding, ...period } of plan.salaries) {
      const created = await this.salary.insert(tx, employeeId, {
        ...period,
        sourceType: "manual",
        createdById: actor.employeeId,
      });
      if (binding)
        await tx.salaryProfileLine.updateMany({
          where: { salaryProfileId: created.id, componentId: binding.componentId },
          data: binding.snapshot,
        });
      await tx.auditLog.create({
        data: {
          actorId: actor.employeeId,
          actorAccountId: actor.accountId,
          action: "salary_profile.create",
          entityType: "SalaryProfile",
          entityId: created.id,
          afterValue: { source: "import", employeeId },
        },
      });
    }
    if (plan.contract)
      await this.contracts.insertImported(
        tx,
        {
          ...plan.contract,
          employeeId,
          positionId: employee.positionId ?? undefined,
          jobTitleId: employee.jobTitleId ?? undefined,
        },
        actor,
      );
    if(c.contractName){
      const target=plan.named
        ? {id:plan.named.id,displayName:plan.named.displayName}
        : {code:c.contractCode,displayName:null};
      const saved=await tx.contract.updateMany({where:{employeeId,...target},data:{displayName:c.contractName}});
      if(saved.count!==1) throw new ConflictException("Không thể gán tên cho hợp đồng này.");
    }
  }
}
