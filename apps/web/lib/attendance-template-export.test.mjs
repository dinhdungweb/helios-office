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
