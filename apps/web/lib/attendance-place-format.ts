import type { AttendanceLocationRecord as Place, LocationTargets, LocationTarget } from "./attendance-location-api";
import type { LocationPayload } from "./attendance-location-actions";

export type PlaceKind = "gps" | "wifi";
export const titles = { gps: "Địa điểm chấm công GPS", wifi: "Địa chỉ chấm công Wifi" };
export const ddnsLabel = "Tên miền DDNS";
export const headers = {
  gps: [
    "Mã địa điểm",
    "Địa điểm",
    "Trạng thái",
    "Đối tượng áp dụng",
    "Kinh độ",
    "Vĩ độ",
    "Bán kính cho phép (m)",
    "Ghi chú",
    "Người tạo",
    "Tạo mới",
    "Người sửa",
    "Cập nhật"
  ],
  wifi: [
    "Tên Wifi (SSID)",
    "Mã địa chỉ",
    "Loại địa chỉ",
    "BSSID/IP",
    "Địa điểm",
    "Phòng ban áp dụng",
    "Trạng thái",
    "Ghi chú",
    "Người tạo",
    "Ngày tạo",
    "Người sửa",
    "Cập nhật"
  ]
};
export const widths = {
  gps: [50, 107, 133, 122, 129, 93, 88, 150, 300, 83, 102, 85, 102],
  wifi: [50, 161, 86, 91, 139, 135, 134, 122, 300, 83, 105, 85, 104]
};
export const mandatory = { gps: [0, 1, 4, 5, 6], wifi: [0, 1, 2, 3, 4] };
export const dayText = (date: string) => new Date(date).toLocaleDateString("en-GB", { timeZone: "Asia/Ho_Chi_Minh" });
export const addresses = (place: Pick<LocationPayload, "type" | "ipRanges" | "bssid" | "bssids">) =>
  place.type === "ip" ? place.ipRanges : place.bssids?.length ? place.bssids : place.bssid ? [place.bssid] : [];
export function targetLabels(place: Pick<Place, "departmentIds" | "employeeIds">, targets: LocationTargets, forFile = false) {
  const resolve = (items: LocationTarget[], ids: string[]) =>
    ids.map((id) => {
      const found = items.find((it) => it.id === id);
      return found ? (forFile ? found.code : found.name) : "Đã lưu ngoài danh sách";
    });
  return [
    ...resolve(targets.departments, place.departmentIds ?? []),
    ...resolve(targets.employees, place.employeeIds ?? [])
  ].join("; ");
}
export function cells(p: Place, targets: LocationTargets, forFile = false) {
  const state = p.status === "active" ? "Hoạt động" : "Tạm dừng",
    audience = targetLabels(p, targets, forFile);
  return [
    ...(p.type === "gps"
      ? [p.code, p.name, state, audience, p.longitude, p.latitude, p.radiusMeters, p.note]
      : [p.ssid, p.code, p.type === "ip" ? "IP Adress" : "BSSID", addresses(p).join("; "), p.name, audience, state, p.note]),
    p.createdBy,
    dayText(p.createdAt),
    p.updatedBy,
    dayText(p.updatedAt)
  ].map((v) => v ?? "");
}

export function placeDraft(kind: PlaceKind, record?: Place): LocationPayload {
  return {
    name: record?.name ?? "",
    code: record?.code ?? "",
    type: record?.type ?? kind,
    workplaceId: record?.workplaceId ?? null,
    latitude: record?.latitude ?? null,
    longitude: record?.longitude ?? null,
    radiusMeters: record?.radiusMeters ?? 100,
    ssid: record?.ssid ?? null,
    bssid: record?.bssid ?? null,
    bssids: record ? addresses(record).filter(() => record.type === "wifi") : [],
    departmentIds: record?.departmentIds ?? [],
    employeeIds: record?.employeeIds ?? [],
    ipRanges: record?.ipRanges ?? [],
    ddnsHost: record?.ddnsHost ?? null,
    note: record?.note ?? null,
    status: record?.status ?? "active"
  };
}

export function parseAddresses(text: string) {
  return [
    ...new Set(
      text
        .trim()
        .split(/[;\s,]+/)
        .filter(Boolean)
    )
  ];
}
const clean = (value: string) => value.trim().toLocaleLowerCase("vi");
export function parsePlaceRow(kind: PlaceKind, values: string[], targets: LocationTargets): LocationPayload {
  const p = placeDraft(kind);
  const gps = kind === "gps";
  const v = (n: number) => values[n]?.trim() || "";
  const numeric = (n: number) => {
    const value = v(n).replace(",", ".");
    return value && Number.isFinite(Number(value)) ? Number(value) : null;
  };
  const raw = clean(v(gps ? 2 : 6));
  if (["inactive", "tạm dừng", "ngừng hoạt động", "không hoạt động", "0", "tắt"].includes(raw)) p.status = "inactive";
  else if (!["active", "hoạt động", "1", "bật", ""].includes(raw)) throw new Error("Trạng thái không hợp lệ");
  p.name = v(gps ? 1 : 4);
  p.code = v(gps ? 0 : 1);
  p.note = v(7) || null;
  if (gps) {
    p.longitude = numeric(4);
    p.latitude = numeric(5);
    p.radiusMeters = numeric(6) ?? 0;
  } else {
    p.ssid = v(0);
    p.ddnsHost = v(8) || null;
    if (["ip", "ip address", "ip adress"].includes(clean(v(2)))) {
      p.type = "ip";
      p.ipRanges = parseAddresses(v(3));
    } else if (["bssid", "bssid/mac", "mac"].includes(clean(v(2)))) {
      p.bssids = parseAddresses(v(3));
      p.bssid = p.bssids[0] ?? null;
    } else throw new Error("Loại địa chỉ phải là BSSID hoặc IP");
  }
  const available = [
    ...targets.departments.map((d) => ({ ...d, kind: "departmentIds" as const })),
    ...(gps ? targets.employees.map((e) => ({ ...e, kind: "employeeIds" as const })) : [])
  ];
  for (const label of v(gps ? 3 : 5)
    .split(/[;|\n]+/)
    .map(clean)
    .filter(Boolean)) {
    const codes = available.filter((o) => clean(o.code) === label);
    const found = codes.length ? codes : available.filter((o) => clean(o.name) === label);
    if (found.length !== 1) throw new Error("Không xác định được đối tượng. Hãy dùng mã nhân sự hoặc mã phòng ban duy nhất.");
    p[found[0].kind].push(found[0].id);
  }
  return p;
}
