import { applyDecorators, UseInterceptors } from "@nestjs/common";
import { FilesInterceptor } from "@nestjs/platform-express";
import { ApiConsumes, ApiPropertyOptional } from "@nestjs/swagger";
import { IsOptional, IsString, MaxLength } from "class-validator";
import { MAX_COMMENT_BYTES, MAX_COMMENT_FILES } from "./comment-content";

export function CommentUploads(extraFields = 0) {
  return applyDecorators(
    ApiConsumes("application/json", "multipart/form-data"),
    UseInterceptors(FilesInterceptor("files", MAX_COMMENT_FILES, {
      limits: { fileSize: MAX_COMMENT_BYTES, files: MAX_COMMENT_FILES, fields: 2 + extraFields, fieldSize: 200000 }
    }))
  );
}

export class CommentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  body?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(50000)
  bodyHtml?: string;
}
