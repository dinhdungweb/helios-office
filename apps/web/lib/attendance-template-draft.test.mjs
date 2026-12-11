import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
require('ts-node').register({transpileOnly:true,skipProject:true,compilerOptions:{module:'CommonJS',moduleResolution:'node'}});
const {completeTemplateFormulaRows}=require('./attendance-template-draft.ts');
const complete={scope:'MONTH',kind:'column',key:'TOTAL',label:'Tổng',expression:'SUM(DATES.CAL_WORKDAY)'};
test('empty editing rows do not become meal formulas or saved calculations',()=>{
 assert.deepEqual(completeTemplateFormulaRows([{},{}]),{ok:true,rows:[]});
});
test('keyword can precede scope in a draft, but saving reports its exact incomplete row',()=>{
 assert.match(completeTemplateFormulaRows([{}, {key:'QA_DRAFT'}]).error,/dòng 2/);
 assert.equal(completeTemplateFormulaRows([{...complete,key:'QA_DRAFT'}]).ok,true);
});
test('saving completes optional fields without erasing legacy audience settings',()=>{
 const result=completeTemplateFormulaRows([complete,{}, {...complete,scope:'SHIFTS',company:true,result:'text'}]);
 assert.equal(result.ok,true);assert.equal(result.rows.length,2);
 assert.equal(result.rows[0].personal,false);assert.equal(result.rows[0].company,false);
 assert.equal(result.rows[1].company,true);assert.equal(result.rows[1].result,'text');
});
test('constants remain restricted to monthly scope',()=>{
 assert.equal(completeTemplateFormulaRows([{...complete,scope:'SHIFTS',kind:'constant'}]).ok,false);
 assert.equal(completeTemplateFormulaRows([{...complete,kind:'constant'}]).ok,true);
});
