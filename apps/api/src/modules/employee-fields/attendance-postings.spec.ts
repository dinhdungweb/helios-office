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

describe("Trial 578 – linked same-day clearance",()=>{
  const advance={kind:"advance",sourceId:"PC_2026_873",amount:1000,date:"2026-12-15",status:"posted"} as const;
  const receipt={...advance,kind:"clearance",sourceId:"PT__2026_659",advanceSourceId:advance.sourceId} as const;
  const revenue={...advance,kind:"revenue",sourceId:"DS1423",amount:151227} as const;
  const entries=table.decode(table.encode(documentPostings([advance,receipt,revenue])));
  const total=(events:Posting[],segment?:{from:string;to:string})=>
    postingTotals(events,keys,"2026-12","2026-12-01","2026-12-31",segment);
  it("replays six Trial cells and counts each linked document once",()=>{
    expect(total(entries)).toEqual({INCOME_MONEY:151227,INCOME_BEFORE_VAT_MONEY:151227,
      FINANCE_ADVANCE_MONEY:0,ADVANCE_PERIOD_MONEY:-1000,ADVANCE_CLEAR_MONEY:1000});
    expect(total(entries,{from:"2026-12-01",to:"2026-12-14"})).toMatchObject({
      ADVANCE_CLEAR_MONEY:0,ADVANCE_PERIOD_MONEY:0,FINANCE_ADVANCE_MONEY:0});
    expect(total(entries,{from:"2026-12-15",to:"2026-12-31"})).toEqual(total(entries));
    expect(total(documentPostings([advance,{...receipt,status:"void"}]))).toEqual({
      FINANCE_ADVANCE_MONEY:1000,ADVANCE_CLEAR_MONEY:0});
    expect(total(documentPostings([advance,{...receipt,advanceSourceId:undefined}]))).toEqual({
      FINANCE_ADVANCE_MONEY:1000,ADVANCE_CLEAR_MONEY:1000});
  });
  it("preserves opening balance and never carries a display adjustment into the next period",()=>{
    const withOpening=[...entries,...documentPostings([{...advance,sourceId:"B",kind:"opening",date:"2026-12-01",amount:35}])];
    expect(total(withOpening).ADVANCE_PERIOD_MONEY).toBe(35);
    expect(postingTotals(withOpening,keys,"2027-01","2027-01-01","2027-01-31").ADVANCE_PERIOD_MONEY).toBe(35);
  });
  it("loads both halves for each individual keyword without exposing other totals",async()=>{
    const field={id:"f",definition:pii.encrypt(JSON.stringify(def),definitionKey),
      values:[{employeeId:"e",value:pii.encrypt(JSON.stringify(table.encode(entries)),employeeCustomValueKey("e","f"))}]};
    for(const key of ["FINANCE_ADVANCE_MONEY","ADVANCE_PERIOD_MONEY","ADVANCE_CLEAR_MONEY"]){
      const request=new Set([key]);
      const rows=await readPostings({employeeField:{findMany:async()=>[field]}} as never,["e"],request,pii);
      expect(postingTotals(rows.get("e"),request,"2026-12","2026-12-01","2026-12-31")).toEqual({[key]:total(entries)[key]});
    }
  });
  it("rejects missing, duplicated, excessive, cancelled or backdated links",()=>{
    for(const pair of [[receipt],[advance,{...receipt,amount:1001}],[advance,{...receipt,date:"2026-12-14"}],
      [{...advance,status:"void" as const},receipt],[advance,receipt,{...receipt,sourceId:"PT2"}],
      [advance,receipt,{...receipt,advanceSourceId:undefined}]]){
      expect(()=>total(documentPostings(pair))).toThrow();
    }
    expect(()=>documentPostings([{...advance,advanceSourceId:"wrong"}])).toThrow();
    expect(()=>documentPostings([{...receipt,sourceId:"PT:659"}])).toThrow();
  });
});

it("links a receipt to the same employee's saved advance and rejects a duplicate before writing",async()=>{
  const advance={kind:"advance",sourceId:"PC_2026_873",amount:1000,date:"2026-12-15",status:"posted"} as const;
  const receipt={...advance,kind:"clearance",sourceId:"PT__2026_659",advanceSourceId:advance.sourceId} as const;
  const value=pii.encrypt(JSON.stringify(table.encode(documentPostings([advance]))),employeeCustomValueKey("e","f"));
  const findUnique=jest.fn().mockResolvedValue({version:1,value});
  const updateMany=jest.fn().mockResolvedValue({count:1});
  const log=jest.fn();
  const tx={$queryRaw:jest.fn(),employeeField:{findMany:async()=>[{id:"f",version:1,definition:pii.encrypt(JSON.stringify(def),definitionKey)}]},
    employeeCustomFieldValue:{findUnique,updateMany},auditLog:{create:log}};
  const db={$transaction:jest.fn(fn=>fn(tx))};
  const controller=new AttendancePostingsController(db as never,{access:async()=>({canManageSensitive:true})} as never,pii,{contextFields:()=>({})} as never);
  const user={account:{adminRole:"system_admin"}} as never;
  const batch={version:1,fieldId:"f",fieldVersion:1,documents:[receipt]};
  await expect(controller.writeDocuments(user,"e",{...batch,documents:[{...receipt,advanceSourceId:"other"}]})).rejects.toThrow("phiếu chi");
  expect(await controller.writeDocuments(user,"e",batch)).toEqual({updated:true,version:2});
  findUnique.mockResolvedValue({version:2,value:updateMany.mock.calls[0][0].data.value});
  expect(await controller.writeDocuments(user,"e",batch)).toEqual({updated:false,version:2});
  await expect(controller.writeDocuments(user,"e",{...batch,version:2,documents:[{...receipt,sourceId:"PT_2"}]})).rejects.toThrow("đã được hoàn");
  expect(log).toHaveBeenCalledTimes(1);
  expect(updateMany).toHaveBeenCalledTimes(1);
});

describe("Trial 579 – partial and later repayments",()=>{
  const advance={kind:"advance",sourceId:"PC_2026_874",amount:1000,date:"2026-12-14",status:"posted"} as const;
  const first={...advance,kind:"clearance",sourceId:"PT__2026_660",advanceSourceId:advance.sourceId,date:"2026-12-15",amount:400} as const;
  const last={...first,sourceId:"PT__2026_661",amount:600} as const;
  const previous:AttendanceSourceDocument[]=[
    {...advance,sourceId:"PC_2026_873",date:first.date},
    {...first,sourceId:"PT__2026_659",advanceSourceId:"PC_2026_873",amount:1000},
    {...advance,kind:"revenue",sourceId:"DS1423",date:first.date,amount:151227}
  ];
  const entries=(docs:AttendanceSourceDocument[])=>table.decode(table.encode(documentPostings(docs)));
  const report=(docs:AttendanceSourceDocument[],segment?:{from:string;to:string})=>
    postingTotals(entries(docs),keys,"2026-12","2026-12-01","2026-12-31",segment);
  it("matches both intermediate and final Trial totals for 13159 in reverse import order",()=>{
    for(const [receipts,amount] of [[[first],1400],[[last,first],2000]] as const){
      expect(report([...previous,...receipts,advance])).toEqual({INCOME_MONEY:151227,INCOME_BEFORE_VAT_MONEY:151227,
        FINANCE_ADVANCE_MONEY:0,ADVANCE_PERIOD_MONEY:-amount,ADVANCE_CLEAR_MONEY:amount});
    }
  });
  it("allocates each repayment by its own date, restores cancelled amounts and isolates independent advances",()=>{
    const later={...last,date:"2026-12-16"};
    const docs=[advance,first,later];
    for(const [date,amount] of [["2026-12-14",0],["2026-12-15",400],["2026-12-16",600]] as const){
      expect(report(docs,{from:date,to:date})).toEqual({FINANCE_ADVANCE_MONEY:0,
        ADVANCE_PERIOD_MONEY:amount?-amount:0,ADVANCE_CLEAR_MONEY:amount});
    }
    expect(report([advance,first,{...later,status:"void"},{...advance,sourceId:"other"}])).toEqual({
      FINANCE_ADVANCE_MONEY:1000,ADVANCE_PERIOD_MONEY:-400,ADVANCE_CLEAR_MONEY:400});
  });
  it("keeps the genuine outstanding balance for a reconciled opening and excludes future receipts",()=>{
    const opening={...advance,kind:"opening",sourceId:"B",date:"2026-12-01",amount:0} as const;
    const future={...last,date:"2027-01-02"};
    const docs=[opening,advance,first,future];
    expect(report(docs)).toEqual({ADVANCE_PERIOD_MONEY:0,ADVANCE_CLEAR_MONEY:400,FINANCE_ADVANCE_MONEY:0});
    expect(postingTotals(entries(docs),keys,"2027-01","2027-01-01","2027-01-31")).toEqual({
      ADVANCE_PERIOD_MONEY:600,ADVANCE_CLEAR_MONEY:600});
    expect(postingTotals(entries(docs),keys,"2027-02","2027-02-01","2027-02-28")).toEqual({ADVANCE_PERIOD_MONEY:0});
    expect(report([advance,{...first,date:future.date}])).toEqual({FINANCE_ADVANCE_MONEY:1000});
  });
  it("rejects overpayment, reusing a receipt, zero or negative clearance, even across cycles",()=>{
    for(const amount of [0,-1,601]){
      expect(()=>report([advance,first,{...last,amount,date:"2027-01-01"}])).toThrow();
    }
    expect(()=>report([advance,first,{...advance,sourceId:"B"},{...first,advanceSourceId:"B"}])).toThrow("Trùng phiếu");
    expect(()=>report([advance,first,{...first,advanceSourceId:undefined}])).toThrow("Trùng phiếu");
  });
});

describe("Trial 580–582 – employee without a linked account or a manual advance",()=>{
  const advance={kind:"advance",sourceId:"PC_2026_875",amount:1000,date:"2026-11-30",status:"posted"} as const;
  const receipt={...advance,kind:"clearance",sourceId:"PT__2026_662",advanceSourceId:advance.sourceId,date:"2026-12-01"} as const;
  const totals=(entries:Posting[],from:string,to:string,requested=keys)=>
    postingTotals(entries,requested,from.slice(0,7),from,to,null,{receiptOnlyAdvances:true});
  const november=(posts:Posting[])=>totals(posts,"2026-11-01","2026-11-30");
  const december=(posts:Posting[])=>totals(posts,"2026-12-01","2026-12-31");
  const posts=table.decode(table.encode(documentPostings([receipt,advance])));
  it("keeps November blank before and after the receipt and shows an explicit December zero",()=>{
    const pending=documentPostings([advance]);
    expect(november(pending)).toEqual({});
    expect(december(pending)).toEqual({});
    expect(november(posts)).toEqual({});
    expect(december(posts)).toEqual({FINANCE_ADVANCE_MONEY:0,ADVANCE_PERIOD_MONEY:-1000,ADVANCE_CLEAR_MONEY:1000});
    expect(totals(posts,"2026-12-02","2027-01-01")).toEqual({});
  });
  it("respects custom periods, voids, explicit HR-35 amounts and reconciled balances",()=>{
    const only=new Set(["FINANCE_ADVANCE_MONEY"]);
    expect(totals(posts,"2026-11-15","2026-12-14",only)).toEqual({FINANCE_ADVANCE_MONEY:0});
    expect(totals(documentPostings([advance,{...receipt,status:"void"}]),"2026-12-01","2026-12-31",only)).toEqual({});
    expect(november([...posts,{...event,metric:"FINANCE_ADVANCE_MONEY",date:advance.date}])).toEqual({FINANCE_ADVANCE_MONEY:120});
    const ledger=[...posts,...documentPostings([{...advance,kind:"opening",sourceId:"opening",amount:0,date:"2026-11-01"}])];
    expect(december(ledger).ADVANCE_PERIOD_MONEY).toBe(1000);
    expect(totals(ledger,"2027-01-01","2027-01-31").ADVANCE_PERIOD_MONEY).toBe(0);
    expect(postingTotals(posts,only,"2026-11","2026-11-01","2026-11-30",null,{receiptOnlyAdvances:false})).toEqual({FINANCE_ADVANCE_MONEY:1000});
  });
  it("loads both documents when the only requested formula is the advance",async()=>{
    const only=new Set(["FINANCE_ADVANCE_MONEY"]);
    const field={id:"f",definition:pii.encrypt(JSON.stringify(def),definitionKey),
      values:[{employeeId:"e",value:pii.encrypt(JSON.stringify(table.encode(posts)),employeeCustomValueKey("e","f"))}]};
    const rows=await readPostings({employeeField:{findMany:async()=>[field]}} as never,["e"],only,pii);
    expect(totals(rows.get("e")!,"2026-12-01","2026-12-31",only)).toEqual({FINANCE_ADVANCE_MONEY:0});
  });
});
