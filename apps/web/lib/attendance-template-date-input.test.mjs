import test from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
require("ts-node").register({transpileOnly:true,skipProject:true,compilerOptions:{module:"CommonJS",moduleResolution:"node"}});
const {templateDateInputIso,templateDateInputLabel}=require("./attendance-template-date-input.ts");
const {validTemplateFilter}=require("../../api/src/modules/attendance/attendance-template-filters.ts");

test("typed filter dates and calendar selections use the same API calendar value",()=>{
 for(const [typed,iso] of [["11/10/2026","2026-10-11"],["29/02/2028","2028-02-29"],["2026-01-01","2026-01-01"],[" 01/01/1900 ","1900-01-01"],["31/12/2199","2199-12-31"]]){
  assert.equal(templateDateInputIso(typed),iso);
  assert.equal(templateDateInputLabel(iso),iso.slice(8)+"/"+iso.slice(5,7)+"/"+iso.slice(0,4));
  assert.equal(validTemplateFilter({field:"hrCurrentBirthday",operator:"eq",ids:[iso]}),true);
 }
});
test("invalid or incomplete drafts cannot silently normalize to a different date or pass API validation",()=>{
 for(const raw of ["31/02/2026","29/02/2026","11/10/","11/10/20","2026-02-30","01/01/1899","01/01/2200","1/2/2026"]){
  assert.equal(templateDateInputIso(raw),null);
  assert.equal(templateDateInputLabel(raw),raw);
  assert.equal(validTemplateFilter({field:"hrCurrentBirthday",operator:"eq",ids:[raw]}),false);
 }
 assert.equal(templateDateInputIso(""),null);assert.equal(templateDateInputLabel(""),"");
 assert.equal(validTemplateFilter({field:"hrCurrentBirthday",operator:"between",ids:["2026-12-31","2026-01-01"]}),false);
});
