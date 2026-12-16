// The shift form uses rounded hours for automatic overtime units.
// The exported overtime description keeps five places for the duration.
export function shiftHours(minutes: number, places = 2) {
  return Number((minutes / 60).toFixed(places));
}

export function overtimeUnits(minutes: number) {
  return Number((shiftHours(minutes) / 8).toFixed(5));
}

export function mainShiftHours(start: number | null, end: number | null, pause: number | null, resume: number | null) {
  if (start === null || end === null || start === end) return null;
  const length = (end - start + 1440) % 1440;
  if (pause === null && resume === null) return shiftHours(length);
  if (pause === null || resume === null) return null;
  const a = (pause - start + 1440) % 1440;
  const b = (resume - start + 1440) % 1440;
  return a < b && b <= length ? shiftHours(length - b + a) : null;
}
