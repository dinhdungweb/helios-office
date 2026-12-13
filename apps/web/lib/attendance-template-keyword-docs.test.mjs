import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);require('ts-node').register({transpileOnly:true,skipProject:true,compilerOptions:{module:'CommonJS',moduleResolution:'node'}});
const {keywordDocumentation,orderedTemplateKeywords}=require('./attendance-template-keyword-docs.ts');
test('dictionary examples and documented defaults stay separate from runtime formulas',()=>{
 const source={key:'IS_AUTO',label:'Tự động',scopes:['SHIFTS']};
 assert.deepEqual(keywordDocumentation(source,'SHIFTS'),{defaultValue:'0',example:'0|1',description:'Trả lại 1 nếu ca là ca tự động phân, 0 nếu ngược lại'});assert(!source.defaults);
 assert.equal(keywordDocumentation({...source,defaults:{SHIFTS:'IF(WORKHOUR>0,1,0)'}},'SHIFTS').defaultValue,'=IF(WORKHOUR>0,1,0)');
});
test('Trial ordering is scoped and leaves source catalog untouched',()=>{
 const rows=['DATE','CAL_WORKDAY','NAME','WEEKDAY','START'].map(key=>({key,label:key,scopes:['SHIFTS']}));
 assert.deepEqual(orderedTemplateKeywords(rows,'SHIFTS').map(row=>row.key),['WEEKDAY','NAME','DATE','START','CAL_WORKDAY']);assert.equal(rows[0].key,'DATE');assert.deepEqual(orderedTemplateKeywords(rows,'MONTH'),[]);
});
test('absence dictionary follows the nine Trial columns and keeps other scopes independent',()=>{
 const keys=['START','END','TIME_START','TIME_END','OFF_HOUR','DATE','HAS_PENALTY','REASON','HAS_SALARY'];
 const rows=keys.map(key=>({key,label:key==='REASON'?'Lý do vắng mặt':key,scopes:['MEETINGS']})).reverse();
 const ordered=orderedTemplateKeywords(rows,'MEETINGS');
 assert.deepEqual(ordered.map(row=>row.key),keys);
 assert.deepEqual(ordered.map(row=>keywordDocumentation(row,'MEETINGS').label??row.label),
  ['Từ giờ','Đến giờ','Từ giờ','Đến giờ','Số giờ vắng mặt','Ngày vắng mặt','Lý do bị phạt','Lý do vắng mặt','Được tính lương']);
 assert.notEqual(keywordDocumentation(ordered[5],'SHIFTS').label,'Ngày vắng mặt');
});
test('monthly source order and salary examples are scoped to the Trial month dictionary',()=>{
 const keys=['SALARY_TYPE_P1','SALARY_REAL','COMPENSATORY_REST','COMPENSATORY_BEGIN','SALARY_TYPE_CB','SALARY_TYPE_NET','SALARY_TYPE_P2'];
 const ordered=orderedTemplateKeywords(keys.map(key=>({key,label:key==='SALARY_TYPE_P2'?'Lương P2':key,scopes:['MONTH']})),'MONTH');
 assert.deepEqual(ordered.map(row=>row.key),['SALARY_REAL','COMPENSATORY_BEGIN','COMPENSATORY_REST','SALARY_TYPE_NET','SALARY_TYPE_CB','SALARY_TYPE_P1','SALARY_TYPE_P2']);
 assert.equal(keywordDocumentation(ordered.at(-1),'MONTH').description,'Trả lại số tiền của lương p2');
 assert.equal(keywordDocumentation(ordered[0],'MONTH').defaultValue,undefined);
});
test('Trial 560 displays zero for month totals without overwriting engine formulas',()=>{
 for(const [key,source] of [['TOTAL_WORKHOUR','DATES'],['TOTAL_WORKHOUR_SHIFT','SHIFTS']]){
  const value='SUM('+source+'!WORKHOUR)';
  const item={key,scopes:['MONTH'],defaults:{MONTH:value}};
  assert.equal(keywordDocumentation(item,'MONTH').defaultValue,'0');
  assert.equal(item.defaults.MONTH,value);
 }
 assert.equal(keywordDocumentation({key:'CONTRACT_HOUR'},'MONTH').example,'Y-m-d');
});
