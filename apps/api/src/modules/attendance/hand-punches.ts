import { BadRequestException, ConflictException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsIn, IsObject, IsString, ValidateIf, Matches, ValidateNested } from "class-validator";
import { zonedInstant } from "./engine/zoned-time";

class HandPunch {
  @Matches(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
  time!: string;

  @IsIn(["", "in", "out"])
  direction!: string;
}

class PunchSet {
  @IsArray()
  @IsString({ each: true })
  previousIds!: string[];

  @IsArray()
  @ArrayMaxSize(1440)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => HandPunch)
  punches!: HandPunch[];
}

class AdditionalPunchDay extends PunchSet {
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date!: string;
}

// The existing single-date payload is still valid. Additional dates carry their own
// snapshots and must not contain nested batches.
export class HandPunchesDto extends PunchSet {
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(30)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => AdditionalPunchDay)
  additionalDays?: AdditionalPunchDay[];
}

export async function readDayPunches(db: Prisma.TransactionClient, employeeId: string, date: string, zone: string) {
  const clock = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const logs = await db.attendanceRawLog.findMany({
    where: { employeeId, punchTime: {
      gte: new Date(zonedInstant(date, 0, zone)), lt: new Date(zonedInstant(date, 1440, zone)),
    } },
    select: { id: true, punchTime: true, direction: true, source: true },
    orderBy: [{ punchTime: "asc" }, { id: "asc" }],
  });
  return logs.map(log => ({
    id: log.id, time: clock.format(log.punchTime), direction: log.direction ?? "", source: log.source,
  }));
}

export function changedPunches(current: Awaited<ReturnType<typeof readDayPunches>>, input: HandPunchesDto) {
  if (current.length !== input.previousIds.length || current.some((p, i) => p.id !== input.previousIds[i]))
    throw new ConflictException("Chốt đã thay đổi. Mở lại để kiểm tra trước khi lưu.");
  if (new Set(input.punches.map(p => p.time)).size !== input.punches.length)
    throw new BadRequestException("Giờ chấm bị trùng.");
  const manual = current.filter(p => p.source === "hand");
  const same = (a: HandPunch, b: HandPunch) => a.time === b.time && a.direction === b.direction;
  const removed = manual.filter(p => !input.punches.some(item => same(item, p)));
  const added = input.punches.filter(p => !manual.some(item => same(item, p)));
  if (added.some(p => current.some(item => item.source !== "hand" && item.time === p.time)))
    throw new BadRequestException("Đã có chốt từ nguồn khác vào giờ này.");
  return { removed, added };
}
