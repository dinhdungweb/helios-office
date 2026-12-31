import type { AuthenticatedUser } from "../../modules/auth/auth.types";
import { FILE_PURPOSES } from "../files/file-purposes";
import type { FileAccessPolicy } from "../files/file-access-policy";
import type { CommentPurpose } from "./comment-content";

// Attachments can only be created by publishing a comment. Never let the uploader
// bypass the current audience of the parent record via the generic files API.
export function commentPolicy(
  purpose: CommentPurpose, canRead: (user: AuthenticatedUser, commentId: string) => Promise<boolean>
): FileAccessPolicy {
  return {
    purpose,
    async canUpload() { return false; },
    async canDelete() { return false; },
    async canRead(user, file) {
      if (!file.ownerId || file.purpose !== purpose || file.ownerType !== FILE_PURPOSES[purpose].ownerType) return false;
      return canRead(user, file.ownerId);
    }
  };
}
