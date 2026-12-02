import { Injectable, OnModuleInit } from "@nestjs/common";
import type { StoredFile } from "@prisma/client";
import { FilesService } from "../../common/files/files.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { SalaryProfilesService } from "../salary-profiles/salary-profiles.service";
import { hasContractCatalogPermission } from "./contract-templates.service";
import { ContractsService } from "./contracts.service";

@Injectable()
export class ContractTemplateFilePolicy implements OnModuleInit {
  constructor(
    private readonly files: FilesService,
    private readonly prisma: PrismaService,
    private readonly contracts: ContractsService,
    private readonly salary: SalaryProfilesService
  ) {}

  onModuleInit() {
    this.files.registerPolicy({
      purpose: "contract_template",
      canUpload: async () => false,
      canRead: (user, file) => this.canReadTemplate(user, file.id),
      // Only the catalogue can replace or remove a template source.
      canDelete: async () => false
    });
    for (const purpose of ["contract_generated", "contract_generated_salary"] as const) {
      this.files.registerPolicy({
        purpose,
        canUpload: async () => false,
        canRead: (user, file) => this.canAccessGenerated(user, file, "read"),
        canDelete: (user, file) => this.canAccessGenerated(user, file, "manage")
      });
    }
  }

  private async canReadTemplate(user: AuthenticatedUser, fileId: string) {
    if (!hasContractCatalogPermission(user, true)) return false;
    return Boolean(await this.prisma.contractTemplate.findUnique({ where: { fileId }, select: { id: true } }));
  }

  private async canAccessGenerated(user: AuthenticatedUser, file: StoredFile, permission: "read" | "manage") {
    if (!file.ownerId) return false;
    const access = await this.contracts.fileAccess(user, file.ownerId);
    if (!access[permission]) return false;
    if (file.purpose !== "contract_generated_salary") return true;
    const contract = await this.prisma.contract.findUnique({ where: { id: file.ownerId }, select: { employeeId: true } });
    return Boolean(contract && (await this.salary.access(user, contract.employeeId)).canView);
  }
}
