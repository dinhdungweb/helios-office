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
test("empty viewer rows grant nothing and selecting a group requires an explicit scope",()=>{
 const {completeTemplateViewers}=require('./attendance-template-draft.ts');
 const empty={employeeId:"",mode:""}, group={employeeId:"@position:qa",mode:"department"};
 assert.deepEqual(completeTemplateViewers([empty,group]),{ok:true,rules:[group]});
 assert.equal(completeTemplateViewers([group,group]).ok,false);
 assert.match(completeTemplateViewers([empty,{...group,mode:""}]).error,/dòng 2/);
 assert.equal(completeTemplateViewers([{employeeId:"",mode:"all"}]).ok,false);
});

test("Trial position at department requires both search hits and survives reopening",()=>{
 const {selectedViewer,viewerMatches}=require('./attendance-template-viewer-options.ts');
 const pos={id:"@position:p",name:"QA P",category:"Vị trí"};
 const dept={id:"@department:d",name:"QA D",category:"Phòng ban"};
 const items=[pos,dept],id="@positionAt:p:d";
 const pair={id,name:"QA P - QA D",category:"Vị trí",code:"Vị trí tại phòng ban"};
 assert.deepEqual(viewerMatches(items,"","",new Set(),""),items);
 assert.deepEqual(viewerMatches([pos],"qa p","",new Set(),""),[pos]);
 assert.deepEqual(viewerMatches(items,"qa","Vị trí",new Set(),""),[pos,pair]);
 assert.deepEqual(viewerMatches(items,"qa","Phòng ban",new Set(),""),[dept]);
 assert.deepEqual(viewerMatches(items,"qa","",new Set([id]),""),items);
 assert.deepEqual(selectedViewer(items,id),pair);
 assert.equal(selectedViewer([dept],id),undefined);
});
