import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
require('ts-node').register({transpileOnly:true,skipProject:true,compilerOptions:{module:'CommonJS',moduleResolution:'node'}});
const {attendanceTemplateExport}=require('./attendance-template-export.ts');
const row={employee:{id:'e',code:'E',fullName:'QA',department:{name:'HR'},position:null},totalUnits:2,cells:[{date:'2026-12-01',displayValue:8,result:{status:'leave'},leave:[{code:'annual',name:'Phép',paid:true,symbol:'P'}]},{date:'2026-12-02',displayValue:0,result:{status:'absent'}}],formulaValues:{TOTAL:6}};
test('template workbook includes all supplied people, segment numbering, symbols and computed columns',()=>{
 const data={template:{displayColumns:['department','dates','totalUnits']},today:'2026-12-11',dates:['2026-12-01','2026-12-02'],formulaColumns:[{scope:'MONTH',key:'TOTAL',label:'Giờ tính'}],items:[{...row,segment:{from:'2026-12-01',to:'2026-12-05'}},{...row,segment:{from:'2026-12-06',to:'2026-12-31'}},{...row,employee:{...row.employee,id:'f',code:'F'}}]};
 const exported=attendanceTemplateExport(data);
 assert.deepEqual(exported.headers,['STT','Mã NV','Họ và tên','Khoảng hiệu lực','Phòng ban','2026-12-01','2026-12-02','Công tổng','Giờ tính']);
 assert.equal(exported.rows.length,3);assert.deepEqual(exported.rows.map(row=>row[0]),[1,1,2]);
 assert.deepEqual(exported.rows[0].slice(5),['8P','x',2,6]);
});

const {projectSharedBoard}=require('./shared-attendance.ts');
test('shared attendance only sends visible board columns and offsets split rows by person',()=>{
 const report={page:2,limit:50,pageCount:2,total:51,template:{displayColumns:['dates'],viewerIds:['private'],formulaRows:[{expression:'private'}]},
  today:'2026-12-11',dates:['2026-12-01','2026-12-02'],formulaColumns:[{scope:'MONTH',key:'TOTAL',label:'Tổng'}],
  items:[{...row,segment:{from:'2026-12-01',to:'2026-12-02'}},{...row,segment:{from:'2026-12-03',to:'2026-12-31'}}]};
 const page=projectSharedBoard(report);
 assert.deepEqual(page.rows.map(r=>r[0]),[51,51]);
 assert.deepEqual(page.rows[0].slice(-3),['8P','x',6]);
 assert.equal(page.days[0]['2026-12-02'].tone,'danger');
 assert.equal(JSON.stringify(page).includes("private"),false);
 const exported=projectSharedBoard(report,true);
 assert.deepEqual(exported.days,[]);
 assert.deepEqual(exported.rows,page.rows);
 const hidden=projectSharedBoard({...report,template:{displayColumns:['position']}});
 assert.deepEqual(hidden.days,[]);
 assert.equal(JSON.stringify(hidden).includes('8P'),false);
});

test('group headers and values align on shared board and in Excel across leave catalogs',()=>{
 const sample={...row,summary:{daysOff:[{label:'P',value:0.5}],compensatoryUnits:[{label:'Đầu kỳ',value:2.5},{label:'Đã dùng',value:-0.75}]}};
 const report={page:1,limit:50,pageCount:1,total:2,template:{displayColumns:['daysOff','compensatoryUnits']},
  today:'2026-12-11',dates:[],items:[sample,{...sample,summary:{...sample.summary,daysOff:[{label:'KL',value:1}]}}]};
 const page=projectSharedBoard(report);
 assert.deepEqual(page.headers.slice(3),['Nghỉ · P','Nghỉ · KL','Nghỉ bù · Đầu kỳ','Nghỉ bù · Đã dùng']);
 assert.equal(page.subheaders[5].span,2);
 assert.equal(page.subheaders[6].span,0);
 assert.deepEqual(page.rows.map(r=>r.slice(3)),[[0.5,null,2.5,-0.75],[null,1,2.5,-0.75]]);
 assert.deepEqual(page.rows,attendanceTemplateExport(report).rows);
});

test('Trial 568 preserves six decimals and the overtime marker in shared and exported rows',()=>{
 const data={page:1,limit:50,total:1,pageCount:1,template:{displayColumns:['dates']},today:'2026-12-14',dates:['2026-12-11'],
  items:[{...row,cells:[{date:'2026-12-11',displayValue:0.015625,result:{status:'on_time',overtimeMinutes:60}}]}]};
 assert.equal(attendanceTemplateExport(data).rows[0].at(-1),'0.015625+');
 assert.equal(projectSharedBoard(data).rows[0].at(-1),'0.015625+');
});
