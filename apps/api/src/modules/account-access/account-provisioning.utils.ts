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

type ContactSource = { workEmail?: string | null; workPhone?: string | null; profileData?: unknown };

// 1Office reads these from the profile, never from the account. A profile may list several emails:
// use the first valid one. The company email wins; imported profiles usually only have a personal one.
export function profileContact(employee: ContactSource | null | undefined) {
  const profile = employee?.profileData && typeof employee.profileData === "object" && !Array.isArray(employee.profileData)
    ? employee.profileData as Record<string, unknown> : {};
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "") || null;
  const email = [employee?.workEmail, profile.personalEmail, profile.email]
    .flatMap((value) => (text(value) ?? "").split(/[\s,;]+/))
    .find((value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) ?? null;
  return {
    email,
    phone: text(profile.phone) ?? text(employee?.workPhone),
    hometown: text(profile.hometown),
    birthDate: text(profile.birthDate)
  };
}
