import {documentPostings,type AttendanceSourceDocument} from "./attendance-source-documents";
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

describe("AT-27 reconciled CRM and finance documents",()=>{
  const doc=(kind:AttendanceSourceDocument["kind"],date:string,amount:number,sourceId="Q")=>
    ({kind,date,amount,sourceId,status:"posted" as const});
  const docs=[
    doc("opening","2026-12-01",100),doc("advance","2026-12-23",45),doc("clearance","2026-12-25",20),
    doc("advance","2026-12-26",50,"next"),doc("clearance","2027-01-25",12,"next"),
    doc("contract","2026-12-27",300),doc("order","2027-01-02",180),
    {...doc("receipt","2027-01-03",110),beforeVat:100},{...doc("receipt","2026-12-31",55,"old"),beforeVat:50},
    doc("commission","2027-01-25",9),{...doc("order","2027-01-24",600,"cancelled"),status:"void" as const}
  ];
  const sum=(events:Posting[])=>postingTotals(events,keys,"2027-01","2026-12-26","2027-01-25");
  it("separates revenue and receipts and rolls forward only reconciled balances",()=>{
    const batch=documentPostings(docs);
    const entries=table.decode(table.encode(batch));
    expect(sum(entries)).toEqual({CRM_CONTRACT:1,CRM_PURCHASE:1,CRM_MONEY:480,CRM_COMMISSION:9,
      CRM_MONEY_LAST:300,INCOME_MONEY:165,INCOME_MONEY_LAST:55,INCOME_BEFORE_VAT_MONEY:150,
      ADVANCE_PERIOD_MONEY:125,FINANCE_ADVANCE_MONEY:50,ADVANCE_CLEAR_MONEY:12});
    expect(sum(entries.slice(1))).not.toHaveProperty("ADVANCE_PERIOD_MONEY");
    expect(sum([...entries,...documentPostings([doc("opening","2026-12-26",0,"new")])]).ADVANCE_PERIOD_MONEY).toBe(0);
    expect(sum(documentPostings(docs.map(d=>({...d,status:"void"}))))).toMatchObject({CRM_CONTRACT:0,CRM_MONEY:0,INCOME_MONEY:0});
    expect(()=>documentPostings([doc("receipt","2027-01-05",1)])).toThrow("trước thuế");
    expect(()=>documentPostings([{...docs[0],beforeVat:1}])).toThrow("phiếu thu");
  });
  it("reads prior advances and clearances even when only opening debt was requested",async()=>{
    const field={id:"f",definition:pii.encrypt(JSON.stringify(def),definitionKey),
      values:[{employeeId:"e",value:pii.encrypt(JSON.stringify(table.encode(documentPostings(docs))),employeeCustomValueKey("e","f"))}]};
    const request=new Set(["ADVANCE_PERIOD_MONEY"]);
    const entries=await readPostings({employeeField:{findMany:async()=>[field]}} as never,["e"],request,pii);
    expect(postingTotals(entries.get("e"),request,"2027-01","2026-12-26","2027-01-25")).toEqual({ADVANCE_PERIOD_MONEY:125});
  });
});

it("replays DS1423 on Trial 578 without implying a contract, order, or earned commission",()=>{
  const revenue:AttendanceSourceDocument={kind:"revenue",sourceId:"DS1423",date:"2026-12-15",amount:151227,status:"posted"};
  const actual=table.decode(table.encode(documentPostings([revenue])));
  expect(postingTotals(actual,keys,"2026-12","2026-12-01","2026-12-31")).toEqual({
    INCOME_MONEY:151227,INCOME_BEFORE_VAT_MONEY:151227
  });
  expect(postingTotals(actual,keys,"2027-01","2027-01-01","2027-01-31")).toEqual({INCOME_MONEY_LAST:151227});
});
