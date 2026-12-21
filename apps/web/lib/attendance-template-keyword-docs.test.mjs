import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);require('ts-node').register({transpileOnly:true,skipProject:true,compilerOptions:{module:'CommonJS',moduleResolution:'node'}});
const {keywordDocumentation,orderedTemplateKeywords}=require('./attendance-template-keyword-docs.ts');
test('dictionary examples and documented defaults stay separate from runtime formulas',()=>{
 const source={key:'IS_AUTO',label:'Tự động',scopes:['SHIFTS']};
 assert.deepEqual(keywordDocumentation(source,'SHIFTS'),{label:'Ca phần mềm tự động nhận hay không',defaultValue:'0',example:'0|1',description:'Trả lại 1 nếu ca là ca tự động phân, 0 nếu ngược lại'});assert(!source.defaults);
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
test('active allowance amounts and dates remain adjacent in the month dictionary',()=>{
 const keys=['SALARY_ALLOW_93','ALLOW_CHANGE_93','SALARY_ALLOW_87','ALLOW_CHANGE_87'];
 const input=keys.map(key=>({key,label:key.startsWith('ALLOW_CHANGE_')?'Ngày tính phụ cấp QA':'QA',scopes:['MONTH']}));
 const ordered=orderedTemplateKeywords(input,'MONTH');
 assert.deepEqual(ordered.map(x=>x.key),keys);
 assert.equal(keywordDocumentation(ordered[1],'MONTH').description,'Trả lại ngày được tính phụ cấp QA');
 assert.equal(keywordDocumentation(ordered[0],'MONTH').example,'500000');
});
test('month examples and labels never override the configured formula or another scope',()=>{
 const row={key:'LEAVE_P',defaults:{MONTH:'SUM(DATES!LEAVE_P)'}};
 const monthly=keywordDocumentation(row,'MONTH');
 assert.equal(monthly.label,'Số công nghỉ phép');
 assert.equal(monthly.defaultValue,'=SUM(DATES!LEAVE_P)');
 assert.notEqual(keywordDocumentation(row,'SHIFTS').description,monthly.description);
 assert.equal(keywordDocumentation({key:'CONTRACT_WORK_TYPE'},'MONTH').example,'Toàn thời gian');
 assert.equal(keywordDocumentation({key:'CONTRACT_DATE_START'},'MONTH').example,'Y-m-d');
 assert.equal(keywordDocumentation({key:'TOTAL_SATURDAY_EVEN'},'MONTH').label,'Tổng số ngày thứ bảy tuần chẵn');
});
test('Trial 560 positions worked days and probation around the leave ledger',()=>{
 const keys=['WELFARE_MONEY','WORKDAY_ON','FURLOUGH_OPEN','FURLOUGH_YEAR_CLOSED','COMPENSATORY_REST','DATE_END_PROBATION','OVERTIME_NORMAL_LIGHT'];
 const rows=keys.map(key=>({key,scopes:['MONTH']})).reverse();
 assert.deepEqual(orderedTemplateKeywords(rows,'MONTH').map(row=>row.key),keys);
});
test('Trial 561 shows the hours and limits after holiday overtime and before salary',()=>{
 const keys=['SHIFT_CODE','OVERTIME_NORMAL_LIGHT','OVERTIME_HOLIDAY_NIGHT','OVERTIME_BEYOND_NORMAL_LIGHT','OVERTIME_BEYOND_HOLIDAY_NIGHT','OVERTIME_HOUR_TOTAL','OVERTIME_YEAR_HOUR_BEFORE','OVERTIME_MAX_MONTH','OVERTIME_YEAR_BEYOND_DAYOFF_NIGHT','OVERTIME_YEAR_EXEMPT_HOLIDAY_LIGHT','OVERTIME_MAX_YEAR','SALARY_TYPE_SP'];
 const rows=keys.map(key=>({key,scopes:['MONTH']})).reverse();
 assert.deepEqual(orderedTemplateKeywords(rows,'MONTH').map(row=>row.key),keys);
 assert.equal(keywordDocumentation({key:'OVERTIME_MAX_MONTH'},'MONTH').example,'40');
 assert.equal(keywordDocumentation({key:'OVERTIME_YEAR_BEYOND_DAYOFF_NIGHT'},'MONTH').defaultValue,'0');
 assert.equal(keywordDocumentation({key:'DEPARTMENT_DEEP2'},'MONTH').defaultValue,'=DEPART_DEEP2');
});
test('Trial 561 keeps prior-day metadata in overtime rows and the flag in days',()=>{
 const keys=['CAL_WORKMINUTE','CAL_WORKHOUR_EXEMPT','CAL_WORKHOUR_BEYOND','CAL_MEALDAY','OVERTIME_YESTERDAY','OVERTIME_YESTERDAY_TYPE','OVERTIME_YESTERDAY_TIME_START','OVERTIME_YESTERDAY_TIME_END','CAL_WORKHOUR_NB'];
 const rows=keys.map(key=>({key,scopes:['OVERTIMES']})).reverse();
 assert.deepEqual(orderedTemplateKeywords(rows,'OVERTIMES').map(row=>row.key),keys);
 for(const scope of ['OVERTIMES','DATES'])assert.equal(keywordDocumentation({key:'OVERTIME_YESTERDAY'},scope).example,'0|1');
});
test('Trial 562 keeps shift, day and punch metadata independent',()=>{
 const clock={key:'CHECKIN',scopes:['DATES','SHIFTS']};
 const shift=keywordDocumentation(clock,'SHIFTS');
 assert.equal(shift.label,'Thời gian check in trong ca');
 assert.match(shift.example,/^\d{4}-\d{2}-\d{2} 07:30:00$/);
 assert.equal(keywordDocumentation(clock,'DATES').label,'Giờ check in');
 assert.equal(keywordDocumentation({key:'TIME'},'CHECKINOUTS').label,'Thời gian chốt');
 assert.equal(keywordDocumentation({key:'CAL_WORKHOUR_MISSION'},'DATES').label,'Giờ làm việc của ngày công tác');
 assert.equal(keywordDocumentation({key:'WORKDAY',defaults:{DATES:'CAL_WORKDAY-1'}},'DATES').defaultValue,'=CAL_WORKDAY-1');
});

test('Trial 563 displays daily trip formulas separately from raw values and real overrides',()=>{
 const show=key=>keywordDocumentation({key},'DATES');
 assert.equal(show('JOB_STATUS').example,'WORKING');
 assert.equal(show('CAL_WORKDAY_MISSION').defaultValue,'=IF(MISSIONDAY>0,MISSIONDAY,0)');
 assert.equal(show('CAL_WORKHOUR_MISSION').defaultValue,'=IF(MISSION_ATTENDANCE=1,MISSION_HOUR,IF(MISSIONDAY>0,MISSIONDAY*8,0))');
 assert.equal(show('CAL_WORKMINUTE_MISSION').defaultValue,'=IF(MISSION_ATTENDANCE=1,MISSION_MINUTE,IF(MISSIONDAY>0,MISSIONDAY*8*60,0))');
 assert.equal(keywordDocumentation({key:'CAL_WORKDAY_MISSION',defaults:{DATES:'2'}},'DATES').defaultValue,'=2');
 assert.equal(keywordDocumentation({key:'REAL_WORKHOUR'},'SHIFTS').defaultValue,'=WORKHOUR');
 assert.equal(show('WORKDAY_BONUS').defaultValue,'=0');
});
test('AT-65 a built-in field is named per table and an unknown one keeps its own label',()=>{
 const {keywordLabel}=require('./attendance-template-keyword-docs.ts');
 assert.equal(keywordLabel('SHIFTS','CAL_WORKDAY','Công làm việc thực tính'),'Công làm việc');
 assert.equal(keywordLabel('DATES','CAL_WORKDAY','Công làm việc thực tính'),'Công làm việc trong ngày');
 assert.equal(keywordLabel('DATES','LEAVE_WORKHOUR',''),'Số ngày nghỉ phép');
 assert.equal(keywordLabel('DATES','KHONG_CO','Tên riêng'),'Tên riêng');
});
test('AT-68 choosing a field to replace starts from its formula and result type in that table',()=>{
 const {formulaTargets}=require('./attendance-template-keyword-docs.ts');
 const keywords=[
  {key:'MISSIONDAY',label:'a',scopes:['SHIFTS','DATES'],targets:['DATES']},
  {key:'CHECKIN',label:'b',scopes:['SHIFTS','DATES'],targets:['SHIFTS']},
  {key:'LATE_MINUTE',label:'c',scopes:['DATES'],targets:['DATES'],defaults:{DATES:'SUMIFS(SHIFTS!LATE_MINUTE,SHIFTS!DATE,DATE)'}},
  {key:'DEPARTMENT_DEEP1',label:'d',scopes:['MONTH'],targets:['MONTH']},
  {key:'SALARY_REAL',label:'e',scopes:['MONTH'],targets:[]},
 ];
 const pick=(scope)=>Object.fromEntries(formulaTargets(keywords,scope).map(item=>[item.value,[item.expression,item.result]]));
 assert.deepEqual(pick('DATES'),{MISSIONDAY:['0','number'],LATE_MINUTE:['=SUMIFS(SHIFTS!LATE_MINUTE,SHIFTS!DATE,DATE)','number']});
 assert.deepEqual(pick('SHIFTS'),{CHECKIN:['','text']});
 assert.deepEqual(pick('MONTH'),{DEPARTMENT_DEEP1:['=DEPART_DEEP1','text']});
});

test('AT-70 the picker searches eligible fields by Vietnamese name or code, including Helios extensions',()=>{
 const {formulaTargets,filterFormulaTargets}=require('./attendance-template-keyword-docs.ts');
 const keywords=['WORKHOUR_DAY','LATE_MINUTE','CAL_FINE_LATE','CAL_FINE_SOON','CAL_WORKDAY','WORKDAY','CHECKIN']
  .map(key=>({key,label:key,scopes:['SHIFTS'],targets:['SHIFTS']}));
 keywords.push({key:'SECRET',label:'Đi muộn',scopes:['SHIFTS'],targets:[]});
 const options=formulaTargets(keywords,'SHIFTS');
 const find=q=>filterFormulaTargets(options,q).map(item=>item.value);
 assert.deepEqual(find('  ĐI  MUỘN '),['LATE_MINUTE','CAL_FINE_LATE']);
 assert.deepEqual(find('di muon'),find('Đi muộn'));
 assert.deepEqual(find('cal_fine'),['CAL_FINE_LATE','CAL_FINE_SOON']);
 assert.equal(find('workday')[0],'WORKDAY');
 assert.deepEqual(find('workhour_day'),['WORKHOUR_DAY']);
 assert.deepEqual(find('no match'),[]);
 assert.equal(find('').length,7);
 assert.equal(options.find(item=>item.value==='CHECKIN').expression,'');
});

test('AT-70 Trial suggestions only prefill an explicit selection in the matching table',()=>{
 const {formulaTarget}=require('./attendance-template-keyword-docs.ts');
 const cases=[
  ['SHIFTS','CAL_MEALDAY','=IF(TOTAL_HOUR>=8,1,0)'],
  ['SHIFTS','CAL_FINE_LATE','=IF(LATE_MINUTE>15,50000,0)'],
  ['SHIFTS','CAL_FINE_SOON','=IF(SOON_MINUTE>15,50000,0)'],
  ['DATES','NO_CHECKINOUT','0'],
  ['DATES','CAL_MEALDAY','=SUMIFS(SHIFTS!CAL_MEALDAY,SHIFTS!DATE,DATE)'],
  ['MONTH','WORKDAY_SHIFT','=NUMBER_WORKDAY+WORKDAY_HOLIDAY'],
  ['MONTH','CAL_WORKDAY','=NUMBER_WORKDAY-LEAVE_NOWORKDAY-LEAVE_P'],
  ['OVERTIMES','CAL_WORKDAY','=ROUND(IF(HOLIDAY=1,WORKHOUR/8*3,IF(LEAVEDAY=1,WORKHOUR/8*2,WORKHOUR/8*1.5)),3)'],
 ];
 for(const [scope,key,expected] of cases){
  const keyword={key,label:key,scopes:[scope],defaults:{[scope]:'1+1'}};
  assert.equal(formulaTarget(keyword,scope).expression,expected);
  assert.equal(keyword.defaults[scope],'1+1');
 }
 assert.equal(formulaTarget({key:'CAL_WORKDAY',defaults:{SHIFTS:'WORKDAY'}},'SHIFTS').expression,'=WORKDAY');
 assert.equal(formulaTarget({key:'LEAVE_TYPE_P',defaults:{MONTH:'SUM(DATES!LEAVE_TYPE_P)'}},'MONTH').expression,'=SUM(DATES!LEAVE_TYPE_P)');
});

test('AT-70 the monthly list has one entry per name, as on Trial, and keeps a line already saved',()=>{
 const {formulaTargets,filterFormulaTargets}=require('./attendance-template-keyword-docs.ts');
 const codes=['WORKDAY_SHIFT','WORKDAY_HOLIDAY','WORKDAY_MISSION','CAL_WORKDAY_SHIFT','CAL_WORKDAY_HOLIDAY','CAL_WORKDAY_MISSION','CAL_WORKHOUR_HOLIDAY'];
 const keywords=codes.map(key=>({key,label:key,scopes:['DATES','MONTH'],targets:['DATES','MONTH']}));
 const list=(scope,current)=>formulaTargets(keywords,scope,current).map(item=>item.value);
 assert.deepEqual(filterFormulaTargets(formulaTargets(keywords,'MONTH'),'công lễ').map(item=>item.value),['WORKDAY_HOLIDAY']);
 assert.equal(list('MONTH').length,4);
 assert.ok(list('MONTH').includes('CAL_WORKHOUR_HOLIDAY'));
 assert.ok(list('MONTH','CAL_WORKDAY_HOLIDAY').includes('CAL_WORKDAY_HOLIDAY'));
 assert.equal(list('MONTH','CAL_WORKDAY_HOLIDAY').length,5);
 assert.equal(list('DATES').length,7);
});
