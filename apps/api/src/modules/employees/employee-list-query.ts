import { ApiPropertyOptional } from "@nestjs/swagger";
import type { Prisma } from "@prisma/client";
import { IsIn, IsOptional, IsString, Max, MaxLength, Matches, MinLength } from "class-validator";
import { ListQueryDto } from "../../common/pagination/list-query";
import { companyDay } from "../approvals/engine/company-day";

export const EMPLOYEE_LIST_TABS = ["all", "active", "new", "resigned"] as const;
export type EmployeeListTab = typeof EMPLOYEE_LIST_TABS[number];
export const EMPLOYEE_LIST_SORTS = ["createdAt", "code", "fullName", "startDate"] as const;
export const EMPLOYEE_LIST_FILTER_FIELDS = ["departmentId", "positionId", "jobTitleId"] as const;

export class EmployeeListQueryDto extends ListQueryDto {
  @Max(1_000_000)
  declare page?: number;

  @ApiPropertyOptional({ enum: EMPLOYEE_LIST_SORTS })
  @IsIn(EMPLOYEE_LIST_SORTS)
  declare sort?: typeof EMPLOYEE_LIST_SORTS[number];

  @ApiPropertyOptional({ enum: EMPLOYEE_LIST_TABS, default: "all" })
  @IsOptional()
  @IsIn(EMPLOYEE_LIST_TABS)
  filter?: EmployeeListTab;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  departmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  positionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  jobTitleId?: string;

  @IsOptional() @IsString() @MaxLength(4000)
  @Matches(/^[a-f0-9-]{36}(?:,[a-f0-9-]{36}){0,99}$/i)
  labelIds?: string;

  @IsOptional() @IsIn(["any","all"])
  labelMode?: "any" | "all";

  @ApiPropertyOptional({
    enum: ["legacy", "managers"],
    description: "Legacy consumers may request the original array. managers returns compact active manager options. Omit for pagination."
  })
  @IsOptional()
  @IsIn(["legacy", "managers"])
  view?: "legacy" | "managers";
}

export type EmployeeListFilters = Pick<EmployeeListQueryDto, "q" | "departmentId" | "positionId" | "jobTitleId" | "labelIds" | "labelMode">;

export function employeeListWhere(scope: Prisma.EmployeeWhereInput, filters: EmployeeListFilters): Prisma.EmployeeWhereInput {
  const term = filters.q?.trim();
  const contains = term ? { contains: term.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const } : undefined;
  const criteria: Prisma.EmployeeWhereInput = {};
  for (const field of EMPLOYEE_LIST_FILTER_FIELDS) {
    if (filters[field]) criteria[field] = filters[field];
  }
  if(filters.labelIds){
    const ids=[...new Set(filters.labelIds.split(","))];
    if(filters.labelMode==="all")criteria.AND=ids.map(labelId=>({labelAssignments:{some:{labelId}}}));
    else criteria.labelAssignments={some:{labelId:{in:ids}}};
  }
  if (contains) criteria.OR = [
    { code: contains }, { attendanceCode: contains }, { fullName: contains }, { title: contains },
    { department: { name: contains } }, { position: { name: contains } }, { jobTitle: { name: contains } }
  ];
  return Object.keys(criteria).length ? { AND: [scope, criteria] } : scope;
}

export function employeeTabWhere(filter: EmployeeListTab = "all", day = companyDay()): Prisma.EmployeeWhereInput {
  if (filter === "active") return { status: { not: "resigned" } };
  if (filter === "resigned") return { status: "resigned" };
  if (filter === "new") {
    const year = day.getUTCFullYear();
    const month = day.getUTCMonth();
    return { startDate: {
      gte: new Date(Date.UTC(year, month, 1)),
      lt: new Date(Date.UTC(year, month + 1, 1))
    } };
  }
  return {};
}
