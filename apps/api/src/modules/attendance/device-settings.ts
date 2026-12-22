import { BadRequestException } from "@nestjs/common";
import { parseCalendarDate } from "../shifts/assignment-date";
import type { CreateAttendanceDeviceDto } from "./attendance-devices.dto";

export const DEVICE_TYPES = ["zk", "ronald_jack", "hanet", "soyal", "zd", "zd_v2", "sunbeam_device", "morpho", "somac", "hiki", "dahahi", "sunbeam", "hanet_on_premise", "other"] as const;
export const DEVICE_TYPE_LABELS: Record<string, string> = { zk: "ZK Device", ronald_jack: "Ronald Jack Device", hanet: "Hanet", soyal: "Soyal Device", zd: "ZD Device (Gurdian GDS - AF001)", zd_v2: "ZD Device (Gurdian GDS - AF001)", sunbeam_device: "Sunbeam Device", morpho: "Morpho Sigma Device", somac: "Somac Device", hiki: "Hiki Device", dahahi: "Dahahi", sunbeam: "Sunbeam", hanet_on_premise: "Hanet On-premise", other: "Loại khác" };
// Trial stores the leading decimal digits as the location ID. Keep legacy
// device codes on unrelated edits, and never coerce external sync payloads.
export function deviceLocationCode(code: string, type?: string | null) {
  if (type !== "ronald_jack") return code;
  return code.match(/^\d+/)?.[0].replace(/^0+(?=\d)/, "") ?? "0";
}

export function normalizeDeviceSettings(dto: Partial<CreateAttendanceDeviceDto>, previous?: {
  machineType: string | null; storeCode: string | null;
}) {
  const result: Record<string, string | Date | null> = {};
  for (const key of ["deviceName", "storeCode", "workplaceId", "note", "machineType", "locationName", "ipAddress"] as const) {
    if (dto[key] !== undefined) result[key] = dto[key]?.trim() || null;
  }
  if (typeof result.storeCode === "string" && result.storeCode !== previous?.storeCode)
    result.storeCode = deviceLocationCode(result.storeCode, dto.machineType === undefined ? previous?.machineType : dto.machineType);
  if (dto.machineType && !DEVICE_TYPES.includes(dto.machineType as typeof DEVICE_TYPES[number])) throw new BadRequestException("Loại máy không hợp lệ.");
  if (dto.allowedPunches !== undefined) {
    if (!["both", "in", "out"].includes(dto.allowedPunches)) throw new BadRequestException("Lựa chọn Cho phép không hợp lệ.");
    result.allowedPunches = dto.allowedPunches;
  }
  if (dto.syncFromDate !== undefined) {
    if (dto.syncFromDate) parseCalendarDate(dto.syncFromDate);
    result.syncFromDate = dto.syncFromDate ? new Date(`${dto.syncFromDate}T00:00:00Z`) : null;
  }
  return { ...result, ...(dto.scanInterval !== undefined ? { scanInterval: dto.scanInterval } : {}), ...(dto.scanPageSize !== undefined ? { scanPageSize: dto.scanPageSize } : {}) };
}
