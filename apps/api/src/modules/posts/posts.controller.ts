import { Body, Controller, Get, Param, Post, UploadedFiles } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { CommentUploads } from "../../common/discussion/comment.dto";
import { PostCommentDto } from "./post-comment.dto";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { PostsService } from "./posts.service";

// The global JwtAuthGuard verifies the account. Publication and audience are checked by PostsService.
@ApiTags("posts")
@ApiBearerAuth()
@Controller("posts")
export class PostsController {
  constructor(private readonly postsService: PostsService) {}

  @Get()
  @ApiOkResponse({ description: "Published company feed posts." })
  findFeed(@CurrentUser() user: AuthenticatedUser) {
    return this.postsService.findFeed(user);
  }

  @Get(":id/comments")
  comments(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.postsService.comments(user, id);
  }

  @Post(":id/comments")
  @CommentUploads(1)
  addComment(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string,
    @Body() dto: PostCommentDto, @UploadedFiles() files?: Express.Multer.File[]) {
    return this.postsService.addComment(user, id, dto.body ?? "", dto.bodyHtml, files, dto.parentId);
  }
}
