import { Injectable, OnModuleInit } from "@nestjs/common";
import type { StoredFile } from "@prisma/client";
import type { FileAccessPolicy, FileOwner } from "../../common/files/file-access-policy";
import { FilesService } from "../../common/files/files.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { ContractsService } from "./contracts.service";

// CT-12: signed contract scans. Read by the employee and by whoever may read the contract; uploaded
// and deleted by contract managers with the employee in scope.
@Injectable()
export class ContractScanFilePolicy implements FileAccessPolicy, OnModuleInit {
  readonly purpose = "contract_scan" as const;

  constructor(
    private readonly files: FilesService,
    private readonly contracts: ContractsService
  ) {}

  onModuleInit() {
    this.files.registerPolicy(this);
  }

  async canUpload(user: AuthenticatedUser, owner: FileOwner) {
    return (await this.contracts.fileAccess(user, owner.ownerId)).manage;
  }

  async canRead(user: AuthenticatedUser, file: StoredFile) {
    return Boolean(file.ownerId) && (await this.contracts.fileAccess(user, file.ownerId!)).read;
  }

  async canDelete(user: AuthenticatedUser, file: StoredFile) {
    return Boolean(file.ownerId) && (await this.contracts.fileAccess(user, file.ownerId!)).manage;
  }
}
