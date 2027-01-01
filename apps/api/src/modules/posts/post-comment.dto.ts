import { ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { ArrayMaxSize, ArrayUnique, IsArray, IsISO8601, IsOptional, IsString, Matches, MaxLength } from "class-validator";
import { MAX_COMMENT_FILES } from "../../common/discussion/comment-content";
import { CommentDto } from "../../common/discussion/comment.dto";

export class PostCommentDto extends CommentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^[\w-]+$/)
  @MaxLength(128)
  parentId?: string;
}

export class CommentVersionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601({ strict: true })
  updatedAt?: string;
}

export class EditPostCommentDto extends CommentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601({ strict: true })
  updatedAt?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @Transform(({ value }) => typeof value === "string" ? [value] : value)
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(MAX_COMMENT_FILES)
  @IsString({ each: true })
  @MaxLength(128, { each: true })
  removeFileIds?: string[];
}
