import test from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
require("ts-node").register({transpileOnly:true,skipProject:true,compilerOptions:{module:"CommonJS",moduleResolution:"node"}});
const {personnelLabelIds,personnelListParams,readPersonnelListQuery}=require("./personnel-list-query.ts");
const a="11111111-1111-4111-8111-111111111111",b="22222222-2222-4222-8222-222222222222";
test("first label selection from an empty URL survives navigation and reload",()=>{
 const query=readPersonnelListQuery({q:"QA"});assert.deepEqual(personnelLabelIds(query.labelIds),[]);
 const ids=[...personnelLabelIds(query.labelIds),a,b];
 const params=personnelListParams({...query,labelIds:ids.join(","),labelMode:"all"});
 assert.equal(params.get("labelIds"),a+","+b);
 assert.deepEqual(personnelLabelIds(readPersonnelListQuery(Object.fromEntries(params)).labelIds),[a,b]);
 assert.equal(readPersonnelListQuery(Object.fromEntries(params)).labelMode,"all");
});
test("clearing labels removes their query and stale AND mode",()=>{
 const params=personnelListParams({...readPersonnelListQuery({q:"QA"}),labelIds:"",labelMode:"all"});
 assert.equal(params.has("labelIds"),false);assert.equal(params.has("labelMode"),false);
 assert.deepEqual(personnelLabelIds(", "),[]);
});
