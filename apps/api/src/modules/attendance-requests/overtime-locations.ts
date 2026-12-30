import { appliesToPerson } from "../attendance/engine/attendance-place-scope";
import { BadRequestException } from "@nestjs/common";
import type { ResolvedDay, Tx } from "./request-day";

type Place = { id: string; type: "gps" | "wifi" | "ip"; name: string };
type Selection = { gpsLocationIds?: string[]; wifiLocationIds?: string[] };

// Only names and identifiers belong in the picker. Never send coordinates,
// network identifiers or IP rules to an employee creating a request.
export async function overtimeLocations(tx: Tx, employeeId: string, day: ResolvedDay) {
  if (!day.employed) return [];
  const policy = await tx.deviceAuthPolicy.findUnique({ where: { id: "default" }, select: {
    requireGpsForAttendance: true, requireWifiForOffice: true, gpsCheckEntities: true, wifiCheckEntities: true
  } });
  const ids = new Set<string>();
  let departmentId = "";
  let hasShift = false;
  if (policy?.gpsCheckEntities || policy?.wifiCheckEntities) {
    const shiftIds = (day.shifts ?? (day.shift ? [day.shift] : [])).map(shift => shift.id);
    const [person, shifts] = await Promise.all([
      tx.employee.findUnique({ where: { id: employeeId }, select: { departmentId: true, positionId: true, jobTitleId: true } }),
      tx.shift.findMany({ where: { id: { in: shiftIds }, status: "active" },
        select: { locationIds: true, applyDepartmentIds: true, applyPositionIds: true, applyJobTitleIds: true } })
    ]);
    if (!person) return [];
    departmentId = person.departmentId;
    hasShift = shiftIds.length > 0;
    for (const shift of shifts) {
      if (shift.applyDepartmentIds.length && !shift.applyDepartmentIds.includes(person.departmentId)) continue;
      if (shift.applyJobTitleIds?.length && (!person.jobTitleId || !shift.applyJobTitleIds.includes(person.jobTitleId))) continue;
      if (shift.applyPositionIds.length && (!person.positionId || !shift.applyPositionIds.includes(person.positionId))) continue;
      for (const id of shift.locationIds) ids.add(id);
    }
  }
  const filters = [];
  if (policy?.requireGpsForAttendance !== false) filters.push({ type: "gps" as const, ...(hasShift && policy?.gpsCheckEntities && { id: { in: [...ids] } }) });
  if (policy?.requireWifiForOffice !== false) filters.push({ type: {in:["wifi" as const, "ip" as const]}, ...(hasShift && policy?.wifiCheckEntities && { id: { in: [...ids] } }) });
  if (!filters.length) return [];
  const locations = await tx.attendanceLocation.findMany({
    where: { status: "active", OR: filters }, select: { id: true, type: true, name: true, departmentIds:true, employeeIds:true },
    orderBy: [{ name: "asc" }, { id: "asc" }]
  });
  return locations.filter(site => !(site.type==="gps" ? policy?.gpsCheckEntities : policy?.wifiCheckEntities)
    || appliesToPerson(site,{id:employeeId,departmentId}))
    .map(({id,name,type})=>({id,name,type:type==="ip" ? "wifi" as const : type}));
}

export function selectedOvertimeLocations(row: Selection, places: Place[]) {
  const labels = (ids: string[], type: "gps" | "wifi") => ids.map(id => {
    const place = places.find(place => place.id === id && (place.type === type || (type === "wifi" && place.type === "ip")));
    if (!place) throw new BadRequestException("Địa điểm chấm công không còn áp dụng. Hãy chọn lại địa điểm.");
    return place.name;
  }).join(", ");
  return {
    ...(row.gpsLocationIds?.length && { gpsLocationIds: row.gpsLocationIds, attendanceLocation: labels(row.gpsLocationIds, "gps") }),
    ...(row.wifiLocationIds?.length && { wifiLocationIds: row.wifiLocationIds, attendancePosition: labels(row.wifiLocationIds, "wifi") })
  };
}
