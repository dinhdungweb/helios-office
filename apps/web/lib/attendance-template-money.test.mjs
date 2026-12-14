import test from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
require("ts-node").register({transpileOnly:true,skipProject:true,compilerOptions:{module:"CommonJS",moduleResolution:"node"}});
const {salaryFilterInput, salaryFilterDisplay}=require("./attendance-template-money.ts");
test("AT-26 formats either end of a salary range without rounding or losing an explicit zero",()=>{
 for(const [raw,label] of [["",""],["0","0"],["4141313","4,141,313"],["2726000.00","2,726,000.00"],["123456789012345678","123,456,789,012,345,678"]]){
  assert.equal(salaryFilterDisplay(raw),label);
  assert.equal(salaryFilterInput(label),raw);
 }
 assert.equal(salaryFilterInput("1,2"),"1,2");
});
