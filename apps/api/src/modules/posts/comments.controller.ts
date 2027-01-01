import { Body, Controller, Delete, Param, Patch, Query, UploadedFiles } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { MAX_COMMENT_FILES } from "../../common/discussion/comment-content";
import { CommentUploads } from "../../common/discussion/comment.dto";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { CommentVersionDto, EditPostCommentDto } from "./post-comment.dto";
import { PostsService } from "./posts.service";

@ApiTags("posts")
@ApiBearerAuth()
@Controller("comments")
export class CommentsController {
  constructor(private readonly posts: PostsService) {}

  @Patch(":id")
  @CommentUploads(1 + MAX_COMMENT_FILES)
  edit(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string,
    @Body() dto: EditPostCommentDto, @UploadedFiles() files?: Express.Multer.File[]) {
    return this.posts.editComment(user, id, dto, files);
  }

  @Delete(":id")
  remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Query() dto: CommentVersionDto) {
    return this.posts.deleteComment(user, id, dto.updatedAt);
  }
}
