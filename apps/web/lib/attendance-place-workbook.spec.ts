import { placeDraft, headers } from "./attendance-place-format";
import { placeImportRows, placeWorkbook, readPlaceWorkbook } from "./attendance-place-workbook";
import type { AttendanceLocationRecord, LocationTargets } from "./attendance-location-api";

const targets: LocationTargets = {
  employees: [{ id: "e", name: "Nhân viên QA", code: "QA3012" }],
  departments: [{ id: "d", name: "Phòng thử", code: "DVQA" }]
};
const columns = [1, 2, 3, 4, 5, 6, 7, 8];
const place: AttendanceLocationRecord = {
  ...placeDraft("gps"),
  id: "qa",
  code: "DVQA-G",
  name: "GPS QA",
  departmentIds: ["d"],
  employeeIds: ["e"],
  latitude: 21.0285,
  longitude: 105.8542,
  radiusMeters: 130,
  status: "inactive",
  createdAt: "2026-12-30T12:00:00.000Z",
  updatedAt: "2026-12-30T13:00:00.000Z",
  createdBy: "QA",
  updatedBy: "QA",
  workplace: null,
  note: "=1+2"
};

describe("DV-07 danh mục điểm chấm công", () => {
  it("preserves GPS column order, numeric coordinates, status, audience codes and text", async () => {
    const bytes = await placeWorkbook("gps", [place], targets);
    const sheet = await readPlaceWorkbook(new Uint8Array(bytes).buffer);
    expect(sheet.getRow(1).values).toEqual([undefined, ...headers.gps]);
    expect(sheet.getCell("E2").value).toBe(place.longitude);
    expect(sheet.getCell("F2").value).toBe(place.latitude);
    expect(sheet.getCell("H2").formula).toBeUndefined();
    expect(sheet.getCell("D2").text).toBe("DVQA; QA3012");
    expect(placeImportRows(sheet, "gps", targets, 2, 2, columns)).toEqual([placeDraft("gps", place)]);
  });
  it("keeps multiple MAC and IP addresses on different rows", async () => {
    const wifi: AttendanceLocationRecord = {
      ...place,
      ...placeDraft("wifi"),
      departmentIds: ["d"],
      code: "DVQA-W",
      name: "QA WiFi",
      ssid: "QA",
      bssids: ["02:00:00:00:00:01", "02:00:00:00:00:02"],
      bssid: "02:00:00:00:00:01"
    };
    const ip: AttendanceLocationRecord = {
      ...wifi,
      type: "ip",
      code: "DVQA-IP",
      bssids: [],
      bssid: null,
      ipRanges: ["192.0.2.0/24", "2001:db8::/32"]
    };
    const bytes = await placeWorkbook("wifi", [wifi, ip], targets);
    const sheet = await readPlaceWorkbook(new Uint8Array(bytes).buffer);
    expect(placeImportRows(sheet, "wifi", targets, 2, undefined, columns)).toEqual([
      placeDraft("wifi", wifi),
      placeDraft("wifi", ip)
    ]);
    expect(placeImportRows(sheet, "wifi", targets, 3, 3, columns)).toHaveLength(1);
  });
  it("detects ambiguous audiences, missing or repeated columns and formulas without creating a partial row", async () => {
    const sheet = await readPlaceWorkbook(new Uint8Array(await placeWorkbook("gps", [place, place], targets)).buffer);
    sheet.getCell("D2").value = "Không tồn tại";
    sheet.getCell("G3").value = { formula: "10+120", result: 130 };
    expect(placeImportRows(sheet, "gps", targets, 2, 3, columns)).toEqual([
      { invalidRow: expect.stringContaining("đối tượng") },
      { invalidRow: expect.stringContaining("công thức") }
    ]);
    expect(() => placeImportRows(sheet, "gps", targets, 2, 2, [1, 1])).toThrow("Mỗi cột");
    expect(() => placeImportRows(sheet, "gps", targets, 2, 2, [1, 2])).toThrow("Kinh độ");
    expect(() => placeImportRows(sheet, "gps", targets, 3, 2, columns)).toThrow("500");
  });
});
