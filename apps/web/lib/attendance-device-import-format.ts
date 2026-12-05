export const DEVICE_IMPORT_FIELDS = [
  { key: "machineType", header: "Loại máy", required: true },
  { key: "syncFromDate", header: "Tải từ ngày", required: true },
  { key: "deviceName", header: "Tên máy" },
  { key: "deviceId", header: "Mã máy", required: true },
  { key: "locationName", header: "Tên địa điểm", required: true },
  { key: "storeCode", header: "Mã địa điểm", required: true },
  { key: "ipAddress", header: "IP/Domain máy chấm công" },
  { key: "connection", header: "Tình trạng", computed: true },
  { key: "allowedPunches", header: "Cho phép" },
  { key: "status", header: "Trạng thái" },
  { key: "logs", header: "Số log", computed: true },
  { key: "people", header: "Số nhân sự", computed: true },
  { key: "employees", header: "Nhân sự", computed: true },
  { key: "lastSyncAt", header: "Thời gian tải cuối", computed: true }
] as const;
export type DeviceImportMapping = { field: string; column: string };
export const DEFAULT_DEVICE_IMPORT_MAPPING: DeviceImportMapping[] = ["machineType", "syncFromDate", "deviceId", "locationName", "storeCode"].map((field, i) => ({ field, column: String.fromCharCode(65 + i) }));
export function excelColumn(index: number): string {
  let value = index + 1; let label = "";
  while (value > 0) { value--; label = String.fromCharCode(65 + value % 26) + label; value = Math.floor(value / 26); }
  return label;
}
