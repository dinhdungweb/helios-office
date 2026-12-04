import { BadRequestException } from "@nestjs/common";

export function usernameBase(name: string) {
  const words = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d")
    .toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  return ((words.pop() || "user") + words.map((word) => word[0]).join("")).slice(0, 60);
}

export function activationInstant(value: string) {
  const instant = new Date(`${value}T00:00:00+07:00`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(instant.getTime()) ||
      new Date(instant.getTime() + 7 * 3600_000).toISOString().slice(0, 10) !== value) {
    throw new BadRequestException("Ngày kích hoạt không hợp lệ.");
  }
  return instant;
}
