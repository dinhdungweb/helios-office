import {readFileSync} from "node:fs";
import {join} from "node:path";
import {ConfigService} from "@nestjs/config";
import {PiiCipherService} from "../../common/pii/pii-cipher.service";
import {definitionKey,employeeCustomValueKey} from "./employee-field-keys";
import {normalizeEmployeeField} from "./employee-field-values";
import {postingKeys,postingTable,postingTotals,readPostings,type Posting} from "./attendance-postings";
import {AttendancePostingsController} from "./attendance-postings.controller";

const def=normalizeEmployeeField(JSON.parse(readFileSync(join(__dirname,"../../../../../docs/examples/AT-27-postings.json"),"utf8")).definition);
const table=postingTable(def);
const pii=new PiiCipherService(new ConfigService({PII_ENCRYPTION_KEY:Buffer.alloc(32,27).toString("base64")}));
const event:Posting={sourceId:"QA-01",date:"2027-01-13",metric:"CRM_MONEY",amount:120,status:"posted"};
const keys=new Set([...postingKeys,"CRM_MONEY_LAST","INCOME_MONEY_LAST"]);
const posted=[event,{...event,sourceId:"QA-02",date:"2027-01-14",amount:230},
  {...event,sourceId:"QA-03",date:"2026-12-31",amount:360},
  {...event,sourceId:"QA-04",date:"2027-01-11",metric:"CRM_PURCHASE",status:"void" as const}];

it("uses the shipped configuration and rejects repeated source metrics, invalid dates and corrupted fields",()=>{
  const data=postingKeys.map(metric=>({...event,metric}));
  expect(table.decode(table.encode(data))).toEqual(data);
  expect(()=>table.encode([event,event])).toThrow("Trùng mã");
  expect(()=>table.encode([{...event,date:"2027-02-29"}])).toThrow();
  expect(()=>table.encode([{...event,metric:"CRM_CONTRACT",amount:-1}])).toThrow();
  expect(()=>postingTable({...def,children:def.children.slice(1)})).toThrow();
  expect(()=>table.encode(Array.from({length:201},(_,i)=>({...event,sourceId:String(i)})))).toThrow();
});
it("allocates each dated entry once, including cross-year and void-only feeds, without overriding absent metrics",()=>{
  const sum=(from:string,to:string)=>postingTotals(posted,keys,"2027-01","2027-01-01","2027-01-31",{from,to});
  expect(sum("2027-01-01","2027-01-13")).toEqual({CRM_MONEY:120,CRM_MONEY_LAST:360,CRM_PURCHASE:0});
  expect(sum("2027-01-14","2027-01-31")).toEqual({CRM_MONEY:230,CRM_MONEY_LAST:360,CRM_PURCHASE:0});
  expect(postingTotals(posted,keys,"2026-12","2026-12-26","2027-01-25")).toEqual({CRM_MONEY:710,CRM_PURCHASE:0});
  expect(postingTotals([],keys,"2027-01","2027-01-01","2027-01-31")).toEqual({});
  expect(()=>postingTotals([...posted,{...event,sourceId:"QA-05",amount:1e12}],keys,"2027-01","2027-01-01","2027-01-31")).toThrow("vượt");
});
it("reads encrypted HR-35 data only for requested employees and metrics and rejects invalid bindings",async()=>{
  const field={id:"f",definition:pii.encrypt(JSON.stringify(def),definitionKey),
    values:[{employeeId:"e",value:pii.encrypt(JSON.stringify(table.encode(posted)),employeeCustomValueKey("e","f"))}]};
  const findMany=jest.fn().mockResolvedValue([field]);
  const read=(requested:string[])=>readPostings({employeeField:{findMany}} as never,["e"],new Set(requested),pii);
  await read(["BANK_ID"]);expect(findMany).not.toHaveBeenCalled();
  expect((await read(["CRM_PURCHASE"])).get("e")).toEqual([posted[3]]);
  expect(findMany.mock.calls[0][0].select.values.where).toEqual({employeeId:{in:["e"]}});
  field.values[0].employeeId="another";
  await expect(read(["CRM_MONEY_LAST"])).rejects.toThrow();
  findMany.mockResolvedValue([field,field]);
  await expect(read(["CRM_MONEY"])).rejects.toThrow("nhiều bảng");
});
it("enforces scope, idempotency and optimistic locking and excludes event contents from the audit",async()=>{
  const log=jest.fn(),create=jest.fn(),findUnique=jest.fn().mockResolvedValue(null);
  const tx={$queryRaw:jest.fn(),employeeField:{findMany:async()=>[{id:"f",version:1,definition:pii.encrypt(JSON.stringify(def),definitionKey)}]},
    employeeCustomFieldValue:{findUnique,create},auditLog:{create:log}};
  const db={$transaction:jest.fn(fn=>fn(tx))},access=jest.fn().mockResolvedValue({canManageSensitive:false});
  const controller=new AttendancePostingsController(db as never,{access} as never,pii,{contextFields:()=>({})} as never);
  const user={account:{adminRole:"system_admin"}} as never;
  const batch={version:0,fieldId:"f",fieldVersion:1,entries:posted};
  await expect(controller.write({} as never,"e",batch)).rejects.toThrow("quản trị");
  await expect(controller.write(user,"e",batch)).rejects.toThrow("quản trị");
  expect(db.$transaction).not.toHaveBeenCalled();
  access.mockResolvedValue({canManageSensitive:true});
  expect(await controller.write(user,"e",batch)).toEqual({version:1,updated:true});
  const row=create.mock.calls[0][0].data;
  expect(JSON.stringify([row,log.mock.calls])).not.toContain("QA-01");
  findUnique.mockResolvedValue({...row,version:1});
  expect(await controller.write(user,"e",batch)).toEqual({version:1,updated:false});
  await expect(controller.write(user,"e",{...batch,entries:[{...event,amount:300}]})).rejects.toThrow("thay đổi");
  expect(log).toHaveBeenCalledTimes(1);
});
