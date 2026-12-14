import {compileTemplateFormulas,evaluateTemplateFormulas} from "./attendance-template-formulas";
import {shiftMoreInputs,shiftMoreRows} from "./attendance-template-shiftmore";
import {detailSources} from "./attendance-template-detail";
import {templateSourceDay} from "./attendance-template-sources";
import type {Shift} from "@prisma/client";

const dates=["2026-09-01","2026-09-02","2026-09-04","2026-09-08"];
const request={id:"109",code:"QA",requesterId:"a",payload:{
  entries:dates.map(date=>({date,shiftId:"e",code:"EXT",name:"Extension"})),
  windows:dates.map(date=>({date,start:1215,end:1335}))
}};
const row=(expression:string,index:number)=>({scope:"MONTH",kind:"column",result:"number",key:"QA_"+index,
  label:"QA",expression,personal:false,company:true,description:""});
const source={shiftId:"s",workedMinutes:480,workUnits:1,paidLeaveUnits:0,lateMinutes:0,earlyMinutes:0,
  status:"on_time",overtimeMinutes:120,flags:[],policySnapshot:null,templateValues:{TOTAL_HOUR:8}};

describe("AT-27 Trial 572",()=>{
  it("matches all six checks on the approved extension without adding overtime a second time",()=>{
    const ext=shiftMoreRows([request],dates[0],dates[3]);
    const cells=dates.map((date,i)=>({date,source,values:{HOLIDAY:Number(i<2)},extensions:ext.get("a:"+date)}));
    const rows=compileTemplateFormulas(['COUNTIF(SHIFTS!SHIFTMORE_ID,">0")','COUNTIF(SHIFTS!SHIFTMORE_DETAIL_ID,">0")',
      'SUM(SHIFTS!TYPE_NB)','SUM(SHIFTS!IS_TIMECHANGE_LEAVE)','COUNTIF(SHIFTS!SHIFTMORE_ID,109)',
      'SUMIFS(SHIFTS!TOTAL_HOUR,SHIFTS!SHIFTMORE_ID,109)'].map(row));
    const report=evaluateTemplateFormulas(rows,cells,dates);
    expect(report.month).toMatchObject({QA_0:2,QA_1:2,QA_2:0,QA_3:0,QA_4:2,QA_5:4});
    const base=evaluateTemplateFormulas([],cells.map(({date,source,values})=>({date,source,values})),dates);
    for(const key of ["CAL_WORKDAY","CAL_WORKHOUR","CAL_MEALDAY"])expect(report.month[key]).toBe(base.month[key]);
  });
  it("counts a break once, separates two same-date shifts and retains the approved compensation mode",()=>{
    const date=dates[0];
    const payload={entries:[request.payload.entries[0],{...request.payload.entries[0],shiftId:"b"}],
      windows:[{date,start:480,end:540},{date,start:575,end:635},{date,start:660,end:780}],
      ranges:[{date,fromTime:"08:00",toTime:"10:35"},{date,fromTime:"11:00",toTime:"13:00"}],compensatory:{units:0.5}};
    const rows=shiftMoreRows([{...request,id:"uuid",code:"TC-2026-000023",payload}],date,date);
    expect(rows.get("a:"+date)).toEqual([1,2].map(i=>expect.objectContaining({
      SHIFTMORE_ID:2026000023,SHIFTMORE_DETAIL_ID:202600002300+i,TOTAL_HOUR:2,WORKHOUR_NB:2,TYPE_NB:1,IS_MAIN:0
    })));
    expect(shiftMoreRows([request],"2026-10-01","2026-10-31").size).toBe(0);
  });
  it("limits requests to approved extensions of employees in the requested period",async()=>{
    const findMany=jest.fn().mockResolvedValue([]);
    const db={request:{findMany}} as unknown as Parameters<typeof shiftMoreInputs>[0];
    await shiftMoreInputs(db,[],dates[0],dates[3]);
    expect(findMany).not.toHaveBeenCalled();
    await shiftMoreInputs(db,["a"],dates[0],dates[3]);
    expect(findMany.mock.calls[0][0].where).toEqual({requesterId:{in:["a"]},status:"approved",type:"shift_extension",
      fromDate:{lte:new Date(dates[3])},toDate:{gte:new Date(dates[0])}});
  });
  it("marks timed leave only on a flexible shift",()=>{
    const rows=compileTemplateFormulas([row("SUM(SHIFTS!IS_TIMECHANGE_LEAVE)",0)]);
    expect(detailSources(rows).leave).toBe(true);
    for(const type of ["fixed","flexible"]){
      const shift={id:"s",type,startMinute:480,endMinute:960,breakStartMinute:null,breakEndMinute:null,workUnits:1,requiredMinutes:480} as unknown as Shift;
      const leave={name:"annual",code:"annual",paid:true,symbol:"P",units:0.125,
        windows:[{start:"2026-09-01T01:00:00Z",end:"2026-09-01T02:00:00Z"}]};
      const day=templateSourceDay(source,dates[0],new Map([["s",shift]]),[leave],{},"Asia/Ho_Chi_Minh");
      expect(evaluateTemplateFormulas(rows,[{date:dates[0],source:day}],[dates[0]]).month.QA_0).toBe(Number(type==="flexible"));
    }
  });
});

it("keeps unrelated shift ranges intact while supporting indirect extension fields and main shift tests",()=>{
  const rows=compileTemplateFormulas([row('COUNTIF(SHIFTS!IS_MAIN,0)',0),row("SUM(SHIFTS!TOTAL_HOUR)",1),
    {...row("IF(SHIFTMORE_ID>0,TOTAL_HOUR,0)",2),scope:"SHIFTS"},row("SUM(SHIFTS!QA_2)",3)]);
  const date=dates[2],extensions=shiftMoreRows([request],date,date).get("a:"+date);
  expect(evaluateTemplateFormulas(rows,[{date,source,extensions}],[date]).month).toMatchObject({QA_0:1,QA_1:8,QA_3:2});
});
