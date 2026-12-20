import {
  Body, Controller, Delete, Get, Header, HttpCode, Param, Patch, Post, SetMetadata, StreamableFile,
  UploadedFile, UseGuards, UseInterceptors
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { XLSX_MIME_TYPE } from "../../common/import-export/spreadsheet";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { REQUIRED_PERMISSIONS_KEY, RequirePermissions, type PermissionRequirement } from "../auth/permissions.decorator";
import {
  CreateGradePositionDto, CreateSalaryGradeDto, DeleteSalaryGradeDto, DeleteSalaryGradesDto, ExportSalaryGradesDto,
  ImportSalaryGradesDto, UpdateSalaryGradeDto
} from "./salary-grades.dto";
import { MAX_GRADE_FILE_BYTES } from "./salary-grade-workbook";
import { SalaryGradesService } from "./salary-grades.service";

// PermissionGuard reads a single metadata value. The HR-10 position grant
// must not replace the salary requirement on this shortcut.
const positionPermissions = {
  all: ["permission.salary.manage"],
  any: ["employees.department.manage", "system.accounts.manage"]
} satisfies PermissionRequirement;

@ApiTags("salary")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionGuard)
@Controller("salary-grades")
export class SalaryGradesController {
  constructor(private readonly grades: SalaryGradesService) {}

  @Get()
  @RequirePermissions("permission.salary.manage")
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.grades.list(user);
  }

  @Get("position-options")
  @Header("Cache-Control", "private, no-store")
  @SetMetadata(REQUIRED_PERMISSIONS_KEY, positionPermissions)
  positionOptions(@CurrentUser() user: AuthenticatedUser) {
    return this.grades.positionOptions(user);
  }

  @Post("positions")
  @SetMetadata(REQUIRED_PERMISSIONS_KEY, positionPermissions)
  createPosition(@Body() dto: CreateGradePositionDto, @CurrentUser() user: AuthenticatedUser) {
    return this.grades.createPosition(user, dto);
  }

  @Post()
  @RequirePermissions("permission.salary.manage")
  create(@Body() dto: CreateSalaryGradeDto, @CurrentUser() user: AuthenticatedUser) {
    return this.grades.create(user, dto);
  }

  @Patch(":id")
  @RequirePermissions("permission.salary.manage")
  update(@Param("id") id: string, @Body() dto: UpdateSalaryGradeDto, @CurrentUser() user: AuthenticatedUser) {
    return this.grades.update(user, id, dto);
  }

  @Delete(":id")
  @RequirePermissions("permission.salary.manage")
  remove(@Param("id") id: string, @Body() dto: DeleteSalaryGradeDto, @CurrentUser() user: AuthenticatedUser) {
    return this.grades.remove(user, id, dto.updatedAt);
  }

  @Post("delete")
  @HttpCode(200)
  @RequirePermissions("permission.salary.manage")
  removeSelected(@Body() dto: DeleteSalaryGradesDto, @CurrentUser() user: AuthenticatedUser) {
    return this.grades.removeSelected(user, dto.items);
  }

  @Post("export")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  @RequirePermissions("permission.salary.manage")
  async export(@Body() dto: ExportSalaryGradesDto, @CurrentUser() user: AuthenticatedUser) {
    const body = await this.grades.exportWorkbook(user, dto.ids);
    const date = new Date().toLocaleDateString("en-GB", { timeZone: "Asia/Ho_Chi_Minh" }).replaceAll("/", "");
    return new StreamableFile(body, {
      type: XLSX_MIME_TYPE, length: body.length, disposition: 'attachment; filename="ngach_bac_luong_' + date + '.xlsx"'
    });
  }

  @Post("import")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  @RequirePermissions("permission.salary.manage")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_GRADE_FILE_BYTES, files: 1, fields: 3 } }))
  import(@Body() dto: ImportSalaryGradesDto, @CurrentUser() user: AuthenticatedUser, @UploadedFile() file?: Express.Multer.File) {
    return this.grades.importWorkbook(user, dto, file);
  }

  @Get("import-history")
  @Header("Cache-Control", "private, no-store")
  @RequirePermissions("permission.salary.manage")
  history(@CurrentUser() user: AuthenticatedUser) {
    return this.grades.importHistory(user);
  }

  @Get("import-history/:id")
  @Header("Cache-Control", "private, no-store")
  @RequirePermissions("permission.salary.manage")
  detail(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.grades.importDetail(user, id);
  }
}
