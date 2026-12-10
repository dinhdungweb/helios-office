// Device IDs are namespaces; store codes describe locations, not employee identity.
export function qualifiedAttendanceCode(deviceId: string, employeeCode: string): string {
  const raw = employeeCode.trim();
  const prefix = `${deviceId.trim()}.`;
  return raw.toLowerCase().startsWith(prefix.toLowerCase()) ? raw : prefix + raw;
}

export function attendanceCodeVariants(deviceId: string, employeeCode: string): string[] {
  const qualified = qualifiedAttendanceCode(deviceId, employeeCode);
  return [qualified, qualified.slice(deviceId.trim().length + 1)];
}

// AT-44 "Lấy theo mã nhân sự": a machine code that is exactly one employee's code (case-insensitive) belongs
// to that employee; ambiguous or unknown codes are left to the attendance-code matching.
export function matchByEmployeeCode<T extends { code: string }>(rawCodes: string[], employees: T[]): Map<string, T> {
  const byCode = new Map<string, T[]>();
  for (const employee of employees) byCode.set(employee.code.toLowerCase(), [...(byCode.get(employee.code.toLowerCase()) ?? []), employee]);
  const matches = new Map<string, T>();
  for (const raw of rawCodes) {
    const found = byCode.get(raw.toLowerCase());
    if (found?.length === 1) matches.set(raw.toLowerCase(), found[0]);
  }
  return matches;
}
