import { BadRequestException } from "@nestjs/common";
import { AttendanceLocationsService } from "./attendance-locations.service";
import { distanceMeters, ipInRange, matchLocations, parseIpRange, type LocationRule } from "./engine/location-check";

const place = (overrides: Partial<LocationRule>): LocationRule => ({
  id: "p",
  name: "Văn phòng",
  type: "gps",
  latitude: 21.0285,
  longitude: 105.8542,
  radiusMeters: 100,
  ssid: null,
  bssid: null,
  ipRanges: [],
  ...overrides
});

describe("check-in place matching (DV-07)", () => {
  it("measures distance on the Earth's surface", () => {
    // 0.0043° north-south and 0.0033° east-west around Hà Nội: about 590 m.
    const diagonal = distanceMeters({ latitude: 21.0285, longitude: 105.8542 }, { latitude: 21.0242, longitude: 105.8575 });
    expect(diagonal).toBeGreaterThan(580);
    expect(diagonal).toBeLessThan(600);
    expect(distanceMeters({ latitude: 21.0285, longitude: 105.8542 }, { latitude: 21.0285, longitude: 105.8542 })).toBe(0);
    // 0.001° of latitude ≈ 111 m.
    expect(Math.round(distanceMeters({ latitude: 21, longitude: 105 }, { latitude: 21.001, longitude: 105 }))).toBe(111);
  });

  it("checks IPv4 and IPv6 addresses and ranges", () => {
    expect(ipInRange("113.160.12.77", "113.160.12.0/24")).toBe(true);
    expect(ipInRange("113.160.13.1", "113.160.12.0/24")).toBe(false);
    expect(ipInRange("::ffff:10.0.0.5", "10.0.0.0/8")).toBe(true);
    expect(ipInRange("10.0.0.5", "10.0.0.5")).toBe(true);
    expect(ipInRange("2001:db8::1", "2001:db8::/32")).toBe(true);
    expect(ipInRange("2001:db9::1", "2001:db8::/32")).toBe(false);
    expect(ipInRange("10.0.0.5", "2001:db8::/32")).toBe(false);
    expect(parseIpRange("300.1.1.1")).toBeNull();
    expect(parseIpRange("10.0.0.0/33")).toBeNull();
  });

  it("finds the GPS point within its radius (without expanding by reported accuracy), the wifi and the network", () => {
    const office = place({ id: "office" });
    const far = place({ id: "far", latitude: 21.05, longitude: 105.8 });
    const wifi = place({ id: "wifi", type: "wifi", ssid: "Helios", bssid: "a4:2b:b0:12:34:56" });
    const ssidOnly = place({ id: "ssid", type: "wifi", ssid: "Helios-Guest" });
    const ip = place({ id: "ip", type: "ip", ipRanges: ["113.160.12.0/24"] });
    const all = [far, office, wifi, ssidOnly, ip];

    // ~111 m north: outside 100 m even with 20 m accuracy.
    const north = { latitude: 21.0295, longitude: 105.8542 };
    expect(matchLocations(all, { ...north, accuracy: 0 }).gps).toBeNull();
    expect(matchLocations(all, { ...north, accuracy: 0 }).nearest?.location.id).toBe("office");
    expect(matchLocations(all, { ...north, accuracy: 20 }).gps).toBeNull();
    // A poor fix never expands the authorized radius.
    expect(matchLocations(all, { latitude: 21.032, longitude: 105.8542, accuracy: 5000 }).gps).toBeNull();

    expect(matchLocations(all, { bssid: "A4:2B:B0:12:34:56" }).wifi?.id).toBe("wifi");
    expect(matchLocations(all, { ssid: "Helios", bssid: "00:00:00:00:00:00" }).wifi).toBeNull();
    expect(matchLocations(all, { ssid: "helios-guest" }).wifi?.id).toBe("ssid");
    expect(matchLocations(all, { ip: "113.160.12.9" }).network?.id).toBe("ip");
    expect(matchLocations(all, { ip: "8.8.8.8" }).network).toBeNull();
  });
});

describe("AttendanceLocationsService (DV-07)", () => {
  type Row = { scope: string; key: string; expression: string };
  function setup(places: { id: string; name: string; code: string | null; number: number }[] = [], templates: { name: string; formulaRows: Row[] }[] = []): {
    service: AttendanceLocationsService; prisma: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  } {
    const prisma: any = { // eslint-disable-line @typescript-eslint/no-explicit-any
      $transaction: jest.fn(async (run: (tx: unknown) => unknown) => run(prisma)),
      $executeRaw: jest.fn(),
      attendanceLocation: {
        findMany: jest.fn(async () => places),
        findUnique: jest.fn(async () => places[0]),
        create: jest.fn(async ({ data }) => ({ id: "l1", number: 9, ...data })),
        update: jest.fn(async ({ data }) => ({ ...places[0], ...data })),
        delete: jest.fn()
      },
      shift: {count:jest.fn().mockResolvedValue(0)},
      attendanceTemplate: { findMany: jest.fn(async () => templates) },
      workplace: { findUnique: jest.fn().mockResolvedValue({ id: "wp" }) },
      auditLog: { create: jest.fn(), findMany: jest.fn().mockResolvedValue([]) }
    };
    return { service: new AttendanceLocationsService(prisma as never, { contextFields: () => ({}) } as never), prisma };
  }

  it("DV-08 only accepts a hostname on network points and defers DNS on batch import", async () => {
    const { service, prisma } = setup();
    const point = { type: "ip" as const, name: "Shop", code: "QA08", ssid: "QA", ddnsHost: " SHOP.Example.com. " };
    const result = await service.importBatch({ kind: "wifi", firstRow: 2, fileName: "wifi.xlsx", rows: [
      point, { ...point, code: "QA09", ddnsAddresses: ["113.160.12.9"] }, { ...point, code: "QA10", ddnsHost: "http://example.com" }
    ] }, "a1", { employees: [], departments: [] });
    expect(result.created).toBe(1);
    expect(prisma.attendanceLocation.create.mock.calls[0][0].data).toMatchObject({
      ddnsHost: "shop.example.com", ddnsCheckedAt: null, ddnsAddresses: [], ipRanges: []
    });
    await expect(service.create({ ...point, type: "gps", latitude: 21, longitude: 105 })).rejects.toThrow(/DDNS/);
    await expect(service.create({ ...point, type: "wifi" })).rejects.toThrow(/BSSID/);
  });

  it("DV-08 keeps the hostname on legacy edits and explicitly clears dynamic IPs on removal", async () => {
    const row = { id: "s", name: "Shop", number: 1, code: "QA08", type: "wifi" as const, ssid: "QA", status: "active" as const,
      bssid: "02:00:00:00:08:01", bssids: ["02:00:00:00:08:01"], ddnsHost: "shop.example.com", ddnsAddresses: ["113.160.12.9"] };
    const { service } = setup([row]);
    const edit = { name: "Shop", type: row.type, ssid: row.ssid, bssid: row.bssid };
    expect(await service.update(row.id, edit)).toMatchObject({ ddnsHost: row.ddnsHost, bssids: row.bssids, ddnsAddresses: row.ddnsAddresses });
    expect(await service.update(row.id, { ...edit, ddnsHost: null })).toMatchObject({ ddnsHost: null, ddnsAddresses: [], bssids: row.bssids });
  });

  it("DV-08 hides empty address lists in history but reports actual IP removal", async () => {
    const { service, prisma } = setup([{ id: "s", name: "Shop", number: 1, code: "QA08" }]);
    prisma.auditLog.findMany.mockResolvedValue([
      { action: "attendance_location.ddns", beforeValue: { ddnsAddresses: ["113.160.12.9"] }, afterValue: { ddnsAddresses: [], ddnsError: "Lỗi" } },
      { action: "attendance_location.create", beforeValue: null, afterValue: { ddnsAddresses: [], name: "Shop" } }
    ]);
    const [failure, initial] = await service.history("s");
    expect(failure.changes.map(row => row.field)).toEqual(["ddnsAddresses", "ddnsError"]);
    expect(initial.changes.map(row => row.field)).toEqual(["name"]);
  });

  it("imports only valid in-scope rows, preserving worksheet numbers and an account-specific audit",async()=>{
    const {service,prisma}=setup();
    const row={type:"gps",code:"QA1",name:"GPS QA",latitude:21,longitude:105,radiusMeters:130};
    const result=await service.importBatch({kind:"gps",firstRow:5,fileName:"test.xlsx",rows:[
      row,{...row,code:"QA2",employeeIds:["outsider"]},{invalidRow:"Lỗi Excel"},{...row,latitude:95},{...row,type:"ip"}
    ]},"a1",{employees:[],departments:[]});
    expect(result).toMatchObject({created:1,total:5});
    expect(result.results[0]).toEqual({row:5,code:"QA1"});
    expect(result.results[1]).toMatchObject({row:6,error:expect.stringMatching(/phạm vi/)});
    expect(result.results[2]).toEqual({row:7,error:"Lỗi Excel"});
    expect(result.results[3]).toEqual({row:8,error:"Vĩ độ phải từ -90 đến 90."});
    expect(prisma.attendanceLocation.create).toHaveBeenCalledTimes(1);
    expect(prisma.auditLog.create).toHaveBeenLastCalledWith({data:expect.objectContaining({actorAccountId:"a1",action:"attendance_location.import",afterValue:result})});
  });

  it("refuses deletion of a location used by a shift and refuses out-of-scope targets", async()=>{
    const {service,prisma}=setup([{id:"p",number:3,code:"QA3",name:"QA"}]);
    prisma.shift.count.mockResolvedValue(1);
    await expect(service.remove("p")).rejects.toThrow(/ca làm việc/);
    expect(prisma.attendanceLocation.delete).not.toHaveBeenCalled();
    prisma.department={count:jest.fn().mockResolvedValue(0)};
    await expect(service.create({type:"ip",name:"QA",ipRanges:["192.0.2.1"],departmentIds:["other"]},"hr",{people:{},units:["allowed"]})).rejects.toThrow(/phạm vi/);
    expect(prisma.department.count).toHaveBeenCalledWith({where:{AND:[{id:{in:["other"]}},{id:{in:["allowed"]}}]}});
    expect(prisma.attendanceLocation.create).not.toHaveBeenCalled();
  });

  it("keeps only the fields of the chosen kind", async () => {
    const { service, prisma } = setup();
    await service.create({ name: " Cửa hàng ", type: "gps", latitude: 21, longitude: 105, radiusMeters: 150, ssid: "x", ipRanges: ["1.1.1.1"] }, "emp-hr");
    expect(prisma.attendanceLocation.create.mock.calls[0][0].data).toEqual({
      employeeIds: [], departmentIds: [], bssids: [],
      code: "DD01",
      name: "Cửa hàng",
      type: "gps",
      workplaceId: null,
      status: "active",
      note: null,
      latitude: 21,
      longitude: 105,
      radiusMeters: 150,
      ssid: null,
      bssid: null,
      ipRanges: []
    });
    expect(prisma.auditLog.create.mock.calls[0][0].data).toMatchObject({ action: "attendance_location.create", actorId: "emp-hr" });

    await service.create({ name: "Wifi", type: "wifi", bssid: "A4-2B-B0-12-34-56" });
    expect(prisma.attendanceLocation.create.mock.calls[1][0].data).toMatchObject({ ssid: null, bssid: "a4:2b:b0:12:34:56", latitude: null });

    await service.create({ name: "Mạng", type: "ip", ipRanges: [" 113.160.12.0/24 ", "113.160.12.0/24", ""] });
    expect(prisma.attendanceLocation.create.mock.calls[2][0].data.ipRanges).toEqual(["113.160.12.0/24"]);
  });

  it("explains what is missing or invalid", async () => {
    const { service } = setup();
    await expect(service.create({ name: "GPS", type: "gps" })).rejects.toThrow("Chọn vị trí trên bản đồ");
    await expect(service.create({ name: "Wifi", type: "wifi" })).rejects.toThrow("SSID");
    await expect(service.create({ name: "Wifi", type: "wifi", bssid: "abc" })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.create({ name: "IP", type: "ip", ipRanges: ["10.0.0.0/8", "999.1.1.1"] })).rejects.toThrow("999.1.1.1");
  });

  it("keeps place codes unique and stable while a formula counts them (AT-64)", async () => {
    const gps = { type: "gps" as const, latitude: 21, longitude: 105 };
    const old = { id: "a", name: "Kho", code: null, number: 1 };
    const used = [{ name: "Mẫu tháng", formulaRows: [{ scope: "DATES", key: "QA", expression: "gps_dd01*2" }] }];
    const { service, prisma } = setup([old, { id: "b", name: "Huế", code: "HUẾ", number: 2 }], used);
    expect((await service.findAll()).map((place) => place.code)).toEqual(["DD01", "HUẾ"]);
    await expect(service.create({ ...gps, name: "Trùng", code: "hue" })).rejects.toThrow('trùng với "Huế"');
    await expect(service.create({ ...gps, name: "Trùng", code: "DD01" })).rejects.toThrow('trùng với "Kho"');
    expect((await service.create({ ...gps, name: "Mới" })).code).toBe("DD03");
    await expect(service.update("a", { ...gps, name: "Kho", code: "KHO" })).rejects.toThrow("Mẫu tháng");
    await expect(service.remove("a")).rejects.toThrow("GPS_DD01");
    // Other fields, and the same code, can still be saved.
    expect((await service.update("a", { ...gps, name: "Kho 2" })).code).toBe("DD01");
    expect((await service.update("a", { ...gps, name: "Kho 2", code: "DD01" })).code).toBe("DD01");
    expect(prisma.attendanceLocation.delete).not.toHaveBeenCalled();

    // A column of the template's own with that name is not the place; a longer name is another key.
    const free = setup([old], [{ name: "Mẫu", formulaRows: [{ scope: "DATES", key: "QA", expression: "GPS_DD011" }] }]);
    expect((await free.service.update("a", { ...gps, name: "Kho", code: "KHO" })).code).toBe("KHO");
    await expect(free.service.remove("a")).resolves.toEqual({ id: "a", deleted: true });
  });
});
