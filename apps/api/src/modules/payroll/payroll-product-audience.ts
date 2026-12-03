import { ArrayMaxSize, ArrayUnique, IsArray, IsString, MaxLength } from "class-validator";

export class ProductAudienceDto {
  @IsArray() @ArrayMaxSize(500) @ArrayUnique() @IsString({ each: true }) @MaxLength(100, { each: true })
  employeeIds!: string[];

  @IsArray() @ArrayMaxSize(500) @ArrayUnique() @IsString({ each: true }) @MaxLength(100, { each: true })
  departmentIds!: string[];

  @IsArray() @ArrayMaxSize(500) @ArrayUnique() @IsString({ each: true }) @MaxLength(100, { each: true })
  positionIds!: string[];
}

export function matchesProductAudience(value: unknown, employee: { id: string; departmentId: string; positionId: string | null },
  parents: ReadonlyMap<string, string | null>) {
  const audience = value as ProductAudienceDto | null;
  if (!audience || (!audience.employeeIds.length && !audience.departmentIds.length && !audience.positionIds.length)) return true;
  if (audience.employeeIds.includes(employee.id) || (employee.positionId && audience.positionIds.includes(employee.positionId))) return true;
  const seen = new Set<string>();
  for (let id: string | null = employee.departmentId; id && !seen.has(id); id = parents.get(id) ?? null) {
    if (audience.departmentIds.includes(id)) return true;
    seen.add(id);
  }
  return false;
}
