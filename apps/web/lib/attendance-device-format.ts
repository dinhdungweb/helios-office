import type { AttendanceDeviceRecord } from "./attendance-device-api";
export const MACHINE_TYPES = [
  { value: "hanet", label: "Hanet" }, { value: "zk", label: "ZK Device" }, { value: "soyal", label: "Soyal Device" },
  { value: "zd", label: "ZD Device (Gurdian GDS - AF001)" }, { value: "zd_v2", label: "ZD Device (Gurdian GDS - AF001) v2" },
  { value: "sunbeam_device", label: "Sunbeam Device" }, { value: "ronald_jack", label: "Ronald Jack Device" },
  { value: "morpho", label: "Morpho Sigma Device" }, { value: "somac", label: "Somac Device" }, { value: "hiki", label: "Hiki Device" },
  { value: "dahahi", label: "Dahahi" }, { value: "sunbeam", label: "Sunbeam" }, { value: "hanet_on_premise", label: "Hanet On-premise" }, { value: "other", label: "Loại khác" }
];
export const PUNCH_MODES = [{ value: "both", label: "Checkin/Checkout" }, { value: "in", label: "Chỉ checkin" }, { value: "out", label: "Chỉ checkout" }];
export const machineLabel = (d: AttendanceDeviceRecord) => d.deviceName || MACHINE_TYPES.find(t => t.value === d.machineType)?.label || d.deviceId;
export const typeLabel = (value?: string | null) => MACHINE_TYPES.find(t => t.value === value)?.label ?? "Loại khác";
export const punchLabel = (value?: string) => PUNCH_MODES.find(t => t.value === value)?.label ?? PUNCH_MODES[0].label;
export const deviceDate = (value?: string | null, time = false) => value ? new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", ...(time ? { hour: "2-digit", minute: "2-digit", hour12: false } : {}) }).format(new Date(value)) : "—";
export const IMPORT_DEVICE_COLUMNS = [{ key: "deviceId", header: "Mã máy" }, { key: "deviceName", header: "Tên máy" }, { key: "machineType", header: "Loại máy", valueLabels: Object.fromEntries(MACHINE_TYPES.map(t => [t.value, t.label])) }, { key: "status", header: "Trạng thái", valueLabels: { active: "Hoạt động", inactive: "Tạm dừng" } }, { key: "locationName", header: "Tên địa điểm" }, { key: "storeCode", header: "Mã địa điểm" }, { key: "ipAddress", header: "IP/Domain máy chấm công" }, { key: "syncFromDate", header: "Tải từ ngày" }, { key: "allowedPunches", header: "Cho phép", valueLabels: Object.fromEntries(PUNCH_MODES.map(t => [t.value, t.label])) }, { key: "note", header: "Ghi chú" }];
