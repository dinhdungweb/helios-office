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
