import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
require('ts-node').register({transpileOnly:true,skipProject:true,compilerOptions:{module:'CommonJS',moduleResolution:'node'}});
const {templateCellDisplay}=require('./attendance-template-cell-display.ts');
const cell=(status,value,leave=[])=>({date:'2026-12-01',displayValue:value,result:{status},leave});
test('template day figures retain formula results, absence and rest-day symbols',()=>{
 assert.equal(templateCellDisplay(cell('on_time',6.5),'2026-12-11').text,'6.5');
 assert.equal(templateCellDisplay(cell('absent',0),'2026-12-11').text,'x');
 assert.equal(templateCellDisplay(cell('day_off',0),'2026-12-11').text,'N');
 assert.equal(templateCellDisplay(cell('on_time',null),'2026-12-11').text,'—');
 assert.equal(templateCellDisplay(cell('on_time',8),'2026-11-30').text,'');
 assert.equal(templateCellDisplay(undefined,'2026-12-11').text,'');
});
test('an approved next-morning checkout shows 0 IO without duplicating a same-day explanation',()=>{
 const morning={...cell('day_off',0),overnightCheckOut:true};
 assert.deepEqual(templateCellDisplay(morning,'2026-12-11'),{text:'0',tone:'normal',symbols:['IO']});
 const sameDay=cell('on_time',1);
 sameDay.result.flags=['explained'];
 assert.deepEqual(templateCellDisplay({...sameDay,overnightCheckOut:true},'2026-12-11'),{text:'1',tone:'normal',symbols:['IO']});
});
test('template approved leave markers distinguish paid leave, unpaid leave, online and holidays',()=>{
 const paid={code:'annual',name:'Nghỉ phép',paid:true,symbol:'P'};
 assert.deepEqual(templateCellDisplay(cell('leave',8,[paid]),'2026-12-11'),{text:'8',tone:'success',symbols:['P']});
 assert.deepEqual(templateCellDisplay(cell('leave',0,[{...paid,code:'unpaid',paid:false,symbol:'SIL'}]),'2026-12-11').symbols,['KL']);
 assert.deepEqual(templateCellDisplay(cell('leave',8,[{...paid,code:'online',name:'Xin làm online',symbol:'ONLINE'}]),'2026-12-11').symbols,['ONL']);
 assert.deepEqual(templateCellDisplay(cell('holiday',8),'2026-12-11').symbols,['L']);
 assert.equal(templateCellDisplay(cell('late',8),'2026-12-11').tone,'danger');
 assert.deepEqual(templateCellDisplay(cell('missing_checkout',6.5),'2026-12-11').symbols,['V']);
});
test('Trial 565 displays 0CT and 1CT on approved shift-free travel days, with no marker on other days',()=>{
 for(const value of [0,1]){
  const trip={...cell('day_off',value),mission:true};
  assert.deepEqual(templateCellDisplay(trip,'2026-12-14'),{text:String(value),tone:'normal',symbols:['CT']});
  assert.deepEqual(templateCellDisplay(trip,'2026-11-30').symbols,[]);
 }
 assert.equal(templateCellDisplay(cell('day_off',0),'2026-12-14').text,'N');
});

test('Trial 576 monthly numeric errors apply only to the failing column',()=>{
 const {templateMonthDisplay}=require('./attendance-template-cell-display.ts');
 const row={formulaValues:{BANK:'',NEXT:null,SAFE:42,ZERO:0},formulaIssues:[
   'MONTH!NEXT: Phép tính cần giá trị dạng số.',
   'MONTH!NESTED: MONTH!NEXT: Phép tính cần giá trị dạng số.',
   'MONTH!OTHER: Thiếu dữ liệu MONTH!OTHER.',
   'DATES!DAILY: Phép tính cần giá trị dạng số.'
 ]};
 assert.deepEqual(['BANK','NEXT','SAFE','ZERO','NESTED','NE','OTHER','DAILY'].map(key=>templateMonthDisplay(row,key)),
   ['','#VALUE!',42,0,'#VALUE!','—','—','—']);
});

const {dayFigures,dayAmount,dayPunches}=require('./attendance-day-figures.ts');
test('Trial 328 combines approved times in order and keeps a raw timestamp and its direction authoritative',()=>{
 const checkIn='2026-12-21T01:09:00Z', checkOut='2026-12-21T09:49:00Z';
 const request={type:'explanation',active:true,sourceRequestId:'328',checkIn,checkOut};
 const approved=dayPunches({punches:[],adjustments:[request]});
 assert.deepEqual(approved.map(p=>[p.direction,p.punchTime,p.source]),[['in',checkIn,'request'],['out',checkOut,'request']]);
 const raw={punchTime:'2026-12-21T09:49:00.000Z',direction:'in',source:'web'};
 const mixed=dayPunches({punches:[raw],adjustments:[request]});
 assert.deepEqual(mixed,[approved[0],raw]);
 assert.deepEqual(dayPunches({punches:[],adjustments:[{...request,active:false},{...request,type:'absence'},{...request,sourceRequestId:null}]}),[]);
 assert.deepEqual(dayPunches({punches:[],adjustments:[{...request,checkIn:null}]}),[approved[1]]);
 const corrected=cell('late_and_early',0.9583);
 corrected.result.flags=['explained'];
 assert.deepEqual(templateCellDisplay(corrected,'2026-12-31'),{text:'0.9583',tone:'danger',symbols:['IO']});
});
test('Trial 552 and a seven-hour shift keep the shift separate from the overtime totals',()=>{
 for(const hours of [7,8]){
  const raw={workUnits:1,workedMinutes:hours*60,overtimeMinutes:60};
  const calculatedCore={CAL_WORKDAY:1.125,CAL_WORKHOUR:hours+1,CAL_WORKDAY_OVERTIME:0.125,CAL_WORKHOUR_OVERTIME:1};
  const cell={result:raw,calculatedCore,shiftFigures:{units:1,hours},displayValue:hours};
  assert.deepEqual(dayFigures(raw,cell),{units:1.125,hours:hours+1,shiftHours:hours,shiftUnits:1,overtimeHours:1,overtimeUnits:0.125,showOvertime:true});
 }
});
test('day totals respect custom formulas, zeroes, errors and a locked report snapshot',()=>{
 const day={workedMinutes:480,workUnits:1,overtimeMinutes:60};
 const cell={result:{workedMinutes:240,workUnits:0.5,overtimeMinutes:0},calculatedCore:{
  CAL_WORKDAY:0,CAL_WORKHOUR:null,CAL_WORKDAY_OVERTIME:0,CAL_WORKHOUR_OVERTIME:0}};
 const figures=dayFigures(day,cell);
 assert.equal(figures.showOvertime,false);
 assert.equal(figures.shiftHours,4);
 assert.equal(figures.units,0);
 assert.equal(dayAmount(figures.hours),'—');
 assert.equal(dayFigures(day,undefined,0.25).units,1.25);
 assert.equal(dayAmount(1.12499999999),'1.125');
});
