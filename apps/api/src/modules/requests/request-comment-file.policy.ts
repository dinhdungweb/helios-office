import { Injectable, type OnModuleInit } from "@nestjs/common";
import type { StoredFile } from "@prisma/client";
import type { FileAccessPolicy } from "../../common/files/file-access-policy";
import { FilesService } from "../../common/files/files.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { COMMENT_FILE } from "../../common/discussion/comment-content";
import { RequestsService } from "./requests.service";

@Injectable()
export class RequestCommentFilePolicy implements FileAccessPolicy, OnModuleInit {
  readonly purpose = COMMENT_FILE;
  constructor(private readonly files: FilesService, private readonly requests: RequestsService) {}

  onModuleInit() { this.files.registerPolicy(this); }

  // No standalone uploads or mutations of a posted comment through the generic files API.
  async canUpload() { return false; }
  async canDelete() { return false; }

  async canRead(user: AuthenticatedUser, file: StoredFile) {
    if (file.ownerType !== "RequestComment" || !file.ownerId || file.purpose !== this.purpose) return false;
    return this.requests.canReadComment(user, file.ownerId);
  }
}
