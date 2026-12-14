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
