import { ConfigService } from "@nestjs/config";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { DeviceConnectorService } from "./device-connector.service";
import { matchesDeviceFilter, parseDeviceFilter } from "./device-filter";
const record={machineType:"zk",createdById:"a1",deviceName:"Custom legacy name",locationName:"Văn phòng",status:"inactive",logCount:20,employeeCount:2,createdAt:new Date("2026-12-04Z"),syncFromDate:new Date("2026-12-05Z")};
const check=(f:unknown)=>matchesDeviceFilter(record,parseDeviceFilter(JSON.stringify(f)),["e1"],"2026-12-05");
describe("AT-32 Trial condition groups",()=>{
 it("ANDs within groups and ORs between groups, ignoring empty groups",()=>{
  expect(check([[{field:"machineType",op:"in",value:["zk"]},{field:"status",op:"in",value:["active"]}]])).toBe(false);
  expect(check([[{field:"machineType",op:"in",value:["hanet"]}],[{field:"status",op:"in",value:["inactive"]}]])).toBe(true);
  expect(check([[],[{field:"status",op:"in",value:["active"]}]])).toBe(false);
 });
 it("filters employee membership and creator with negation",()=>{
  expect(check([[{field:"employeeId",op:"in",value:["e1"]},{field:"createdById",op:"not_in",value:["other"]}]])).toBe(true);
  expect(check([[{field:"employeeId",op:"in",value:["e2"]}]])).toBe(false);
 });
 it("uses type label for Tên máy and folds accents",()=>{
  expect(check([[{field:"deviceName",op:"contains",value:"ZK Device"},{field:"locationName",op:"contains",value:"van phong"}]])).toBe(true);
  expect(check([[{field:"deviceName",op:"contains",value:"Custom legacy name"}]])).toBe(false);
 });
 it("filters numeric ranges, empty values and calendar periods",()=>{
  expect(check([[{field:"logCount",op:"between",value:"10",to:"25"},{field:"ipAddress",op:"empty"}]])).toBe(true);
  expect(check([[{field:"createdAt",op:"this_month"},{field:"createdAt",op:"this_week"},{field:"syncFromDate",op:"is_today"}]])).toBe(true);
  expect(check([[{field:"createdAt",op:"prev_month"}]])).toBe(false);
  expect(check([[{field:"createdAt",op:"before",value:"2026-12-05"}]])).toBe(true);
 });
 it("rejects unknown fields/operators and overlarge groups",()=>{
  expect(()=>parseDeviceFilter('[[{"field":"connectorConfigEncrypted","op":"contains","value":"secret"}]]')).toThrow();
  expect(()=>parseDeviceFilter('[[{"field":"status","op":"drop"}]]')).toThrow();
  expect(()=>parseDeviceFilter(JSON.stringify(Array(9).fill([])))).toThrow();
  expect(()=>parseDeviceFilter("{" )).toThrow();
  expect(()=>parseDeviceFilter('[[{"field":"__proto__","op":"contains","value":"x"}]]')).toThrow();
 });
});
describe("AT-32 provider settings",()=>{
 const cipher=new PiiCipherService(new ConfigService());const service=new DeviceConnectorService(cipher);
 it("encrypts credentials and returns flags without secrets",()=>{
  const data=service.prepare({machineType:"hanet",connector:{clientId:"qa-client",clientSecret:"qa-secret-opaque",token:"qa-token-opaque"}});
  expect(data.connectorConfigEncrypted).toMatch(/^pii:v1:/);
  expect(data.connectorConfigEncrypted).not.toContain("qa-secret-opaque");
  const view=service.view(data.connectorConfigEncrypted);
  expect(view).toMatchObject({clientId:"qa-client",configuredSecrets:["clientSecret","token"]});
  expect(JSON.stringify(view)).not.toMatch(/qa-(secret|token)-opaque/);
 });
 it("preserves masked values, validates provider fields and clears unused credentials",()=>{
  const first=service.prepare({machineType:"sunbeam",connector:{username:"qa",password:"qa-password-opaque",apiUrl:"http://127.0.0.1:8080"}});
  const before={machineType:"sunbeam",connectorConfigEncrypted:first.connectorConfigEncrypted!};
  const next=service.prepare({machineType:"sunbeam",connector:{password:"",username:"qa2",apiUrl:"http://127.0.0.1:8080"}},before);
  expect(service.view(next.connectorConfigEncrypted)).toMatchObject({username:"qa2",configuredSecrets:["password"]});
  expect(service.prepare({machineType:"zk"},before)).toEqual({connectorConfigEncrypted:null});
  expect(()=>service.prepare({machineType:"hanet",connector:{clientId:"qa"}})).toThrow("ID bảo mật");
  expect(()=>service.prepare({machineType:"hanet_on_premise",connector:{apiUrl:"file:///tmp/test",token:"qa"}})).toThrow("API URL");
 });
});
