import { Module } from "@nestjs/common";
import { CommentsController } from "./comments.controller";
import { PostsController } from "./posts.controller";
import { PostsService } from "./posts.service";

@Module({
  controllers: [PostsController, CommentsController],
  providers: [PostsService]
})
export class PostsModule {}
