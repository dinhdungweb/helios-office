import { visibleComment } from "../../common/discussion/comment-thread";
import { Injectable, type OnModuleInit } from "@nestjs/common";
import { commentPolicy } from "../../common/discussion/comment-policy";
import { FilesService } from "../../common/files/files.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { ContractsService } from "./contracts.service";

@Injectable()
export class ContractCommentPolicies implements OnModuleInit {
  constructor(private readonly prisma: PrismaService, private readonly files: FilesService, private readonly contracts: ContractsService) {}

  onModuleInit() {
    this.files.registerPolicy(commentPolicy("contract_comment_attachment", async (user, id) => {
      const row = await this.prisma.contractComment.findUnique({ where: { id, ...visibleComment }, select: { contractId: true } });
      return !!row && (await this.contracts.fileAccess(user, row.contractId)).read;
    }));
    this.files.registerPolicy(commentPolicy("appendix_comment_attachment", async (user, id) => {
      const row = await this.prisma.contractAppendixComment.findUnique({ where: { id, ...visibleComment }, select: { appendixId: true } });
      return !!row && (await this.contracts.fileAccess(user, "appendix:" + row.appendixId)).read;
    }));
  }
}
