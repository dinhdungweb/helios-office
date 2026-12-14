"use client";
import {useEffect,useRef,useState,useTransition} from "react";
import {useRouter,useSearchParams} from "next/navigation";
import {Button} from "@/components/ui/primitives";
import {RichNoteField} from "@/components/ui/rich-note-field";
import {AttendanceTemplateList} from "./attendance-template-list";
import {AttendanceTemplateStandards} from "./attendance-template-standards";
import {AttendanceTemplateFormulas} from "./attendance-template-formulas";
import {TemplateConditions,legacyConditionGroups,compactConditionGroups,emptyCondition} from "./template-conditions";
import {TemplatePicker} from "./template-picker";
import {activeRosterConditions,rosterFilterResult,replaceRosterOnFilter} from "@/lib/attendance-template-roster";
import {TemplateSettings} from "./template-report-settings";
import {AttendanceTemplateViewers} from "./attendance-template-viewers";
import {AssignmentMultiSelect} from "@/components/hcns/assignment-multi-select";
import {FormMonthPicker} from "@/components/ui/form-month-picker";
import {FormDatePicker,FormSelect,FormSwitch} from "@/components/ui/form-controls";
import {completeTemplateViewers,completeTemplateFormulaRows,type AttendanceTemplateDraft} from "@/lib/attendance-template-draft";
import {previewAttendanceTemplatePeople,saveAttendanceTemplate} from "@/lib/attendance-template-actions";
import type {AttendanceTemplate,TemplateList,TemplateOptions,TemplatePerson,TemplateFormulaRow,TemplateConditionGroup,TemplateCatalogs} from "@/lib/attendance-template-types";
import styles from "./attendance-subreport.module.css";
import editorStyles from "./attendance-template.module.css";
const legacyFormulaRows=(shift="0",overtime="0"):TemplateFormulaRow[]=>[{scope:"SHIFTS",kind:"formula",key:"CAL_MEALDAY",label:"Công ăn",expression:shift,result:"number",personal:false,company:false,description:""},{scope:"OVERTIMES",kind:"formula",key:"CAL_MEALDAY",label:"Công ăn",expression:overtime,result:"number",personal:false,company:false,description:""}];
const blank=():AttendanceTemplateDraft=>({criteriaGroups:[{conditions:[emptyCondition("department"),emptyCondition("position"),emptyCondition("jobTitle")]}],splitMode:"default",splitModes:[],displayMode:"default",overtimeAnnualLimit:null,reportNote:"",standardRules:[],formulaRows:[],name:"",active:true,fromDay:"",toDay:"",endNextMonth:true,effectiveFrom:"",effectiveTo:null,subjectMode:"",matchMode:"and",employeeIds:[],departmentIds:[],positionIds:[],jobTitleIds:[],viewerIds:[],viewerRules:[],displayColumns:[],includeSecondary:false,calculationFrom:null,mealShiftFormula:"0",mealOvertimeFormula:"0",description:""});
function TemplateRoster({people,value,change,catalogs,fields,customFields,onBusyChange}:{people:TemplatePerson[];value:string[];change:(v:string[])=>void;catalogs?:TemplateCatalogs;fields?:TemplateOptions["filterFields"];customFields?:TemplateOptions["customFields"];onBusyChange:(busy:boolean)=>void}){
  const [groups,setGroups]=useState<TemplateConditionGroup[]>([{conditions:[emptyCondition("department"),emptyCondition("position")]}]);
  const [blankRows,setBlankRows]=useState(0);
  const appliedSignature=useRef("[]");
  const previewSequence=useRef(0),previewTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const [remote,setRemote]=useState<{pending:boolean;count?:number;error?:string}>({pending:false});
  useEffect(()=>{onBusyChange(remote.pending||Boolean(remote.error));return()=>onBusyChange(false);},[remote.pending,remote.error,onBusyChange]);
  useEffect(()=>()=>{previewSequence.current++;if(previewTimer.current)clearTimeout(previewTimer.current);},[]);
  const result=rosterFilterResult(people,groups);
  const updateGroups=(next:TemplateConditionGroup[])=>{
    setGroups(next);
    const sequence=++previewSequence.current;if(previewTimer.current)clearTimeout(previewTimer.current);
    const active=activeRosterConditions(next);
    // Trial replaces a copied roster as soon as a new salary condition is added.
    const salaryCount=(rows:TemplateConditionGroup[])=>rows.flatMap(row=>row.conditions)
      .filter(c=>c.field==="customField"&&c.ids[0]==="builtin:positionSalary").length;
    if(!active.length&&salaryCount(next)>salaryCount(groups)){
      setRemote({pending:false});
      appliedSignature.current="[]";
      setBlankRows(0);
      change([]);
      return;
    }
    const custom=active.some(group=>group.conditions.some(condition=>condition.field==="customField"||condition.field==="currentDate"&&condition.ids[0]?.startsWith("custom:")));
    if(custom){
      const signature=JSON.stringify(active);
      setRemote({pending:true});
      previewTimer.current=setTimeout(async()=>{
        const response=await previewAttendanceTemplatePeople(active).catch(()=>({
          ok:false as const,error:"Không tải được danh sách nhân sự. Vui lòng thử lại."
        }));
        if(sequence!==previewSequence.current)return;
        if(!response.ok){setRemote({pending:false,error:response.error});return;}
        setRemote({pending:false,count:response.data.ids.length});
        if(appliedSignature.current!==signature){appliedSignature.current=signature;change(response.data.ids);setBlankRows(0);}
      },250);
      return;
    }
    const nextResult=rosterFilterResult(people,next);
    setRemote({pending:false,error:nextResult.ready?undefined:"Nhập đầy đủ giá trị và khoảng lọc nhân sự."});
    const replacement=replaceRosterOnFilter(appliedSignature.current,nextResult);
    if(replacement!==null){appliedSignature.current=nextResult.signature;change(replacement);setBlankRows(0);}
  };
  const byId=new Map(people.map(p=>[p.id,p]));
  const blankCount=Math.max(blankRows,value.length?0:1);
  const personOptions=(current?:string)=>people.filter(p=>p.id===current||!value.includes(p.id)).map(p=>({value:p.id,label:p.fullName,description:`${p.code} · ${p.department.name}`}));
  const count=remote.count??(result.active?result.ids.length:value.length);
  return <><div className={editorStyles.rosterFilter}><TemplateConditions customFields={customFields} fields={fields} catalogs={catalogs} people={people} value={groups} onChange={updateGroups} label="Chọn bộ lọc lấy ra danh sách nhân sự"/>{(count>0||remote.pending||remote.error)&&<p className={editorStyles.rosterCount} role="status">{remote.pending?"Đang tải danh sách":remote.error??`Tìm thấy ${count} nhân sự`}</p>}</div>
  <div hidden={remote.pending} className={editorStyles.rosterWrap}><table className={editorStyles.rosterTable}><colgroup><col className={editorStyles.rosterCode}/><col className={editorStyles.rosterPerson}/><col className={editorStyles.rosterDepartment}/><col className={editorStyles.rosterPosition}/><col className={editorStyles.rosterTitle}/><col className={editorStyles.rosterDelete}/></colgroup><thead><tr><th>Mã NV</th><th>Nhân sự</th><th>Phòng ban</th><th>Vị trí</th><th>Chức vụ</th><th aria-label="Thao tác"/></tr></thead><tbody>
    {value.map((id)=>{const p=byId.get(id);return <tr key={id}><td><input disabled aria-label={`Mã NV ${p?.code??id}`} value={p?.code??""} placeholder="Mã NV"/></td><td><TemplatePicker label={`Nhân sự ${p?.code??id}`} placeholder="Chọn nhân sự" value={[id]} options={personOptions(id)} onChange={ids=>{if(ids.length)change(value.map(current=>current===id?ids[0]:current));else{change(value.filter(current=>current!==id));setBlankRows(n=>n+1);}}}/></td><td><input disabled aria-label={`Phòng ban ${p?.code??id}`} value={p?.department.name??""} placeholder="Phòng ban"/></td><td><input disabled aria-label={`Vị trí ${p?.code??id}`} value={p?.position?.name??""} placeholder="Vị trí"/></td><td><input disabled aria-label={`Chức vụ ${p?.code??id}`} value={p?.jobTitle?.name??""} placeholder="Chức vụ"/></td><td><Button variant="text" aria-label={`Bỏ ${p?.code??"nhân sự"}`} onClick={()=>change(value.filter(x=>x!==id))}>×</Button></td></tr>;})}
    {Array.from({length:blankCount},(_,i)=><tr key={`blank-${i}`}><td><input disabled aria-label={`Mã NV dòng trống ${i+1}`} placeholder="Mã NV"/></td><td><TemplatePicker label={`Chọn nhân sự dòng trống ${i+1}`} placeholder="Chọn nhân sự" value={[]} options={personOptions()} onChange={ids=>{if(ids.length){change([...value,ids[0]]);setBlankRows(n=>Math.max(0,n-1));}}}/></td><td><input disabled aria-label={`Phòng ban dòng trống ${i+1}`} placeholder="Phòng ban"/></td><td><input disabled aria-label={`Vị trí dòng trống ${i+1}`} placeholder="Vị trí"/></td><td><input disabled aria-label={`Chức vụ dòng trống ${i+1}`} placeholder="Chức vụ"/></td><td><Button variant="text" aria-label={`Bỏ dòng trống ${i+1}`} onClick={()=>setBlankRows(n=>Math.max(0,n-1))}>×</Button></td></tr>)}
  </tbody></table><Button className={editorStyles.addRow} variant="secondary" aria-label="Thêm dòng nhân sự" onClick={()=>setBlankRows(n=>Math.max(n,value.length?0:1)+1)}>+</Button></div></>;
}
const templateDraft=(row:AttendanceTemplate):AttendanceTemplateDraft=>({criteriaGroups:legacyConditionGroups(row),splitMode:row.splitMode??"none",splitModes:row.splitModes??[],roundingStep:row.roundingStep??0,displayMode:row.displayMode??"default",overtimeDailyLimit:row.overtimeDailyLimit??"default",overtimeAnnualLimit:row.overtimeAnnualLimit??null,reportNote:row.reportNote??"",standardRules:row.standardRules??[],formulaRows:row.formulaRows??legacyFormulaRows(row.mealShiftFormula,row.mealOvertimeFormula),name:row.name,active:row.active,fromDay:row.fromDay,toDay:row.toDay,endNextMonth:row.endNextMonth,effectiveFrom:row.effectiveFrom.slice(0,10),effectiveTo:row.effectiveTo?.slice(0,10)??null,subjectMode:row.subjectMode,matchMode:row.matchMode,employeeIds:row.employeeIds,departmentIds:row.departmentIds,positionIds:row.positionIds,jobTitleIds:row.jobTitleIds,viewerIds:row.viewerIds,viewerRules:row.viewerRules?.length?row.viewerRules:row.viewerIds.map(employeeId=>({employeeId,mode:"all"})),displayColumns:row.displayColumns??[],includeSecondary:row.includeSecondary??false,calculationFrom:row.calculationFrom??null,mealShiftFormula:row.mealShiftFormula,mealOvertimeFormula:row.mealOvertimeFormula,description:row.description});
export function AttendanceTemplateBoard({panel,data,options,status,q,today,accountId,systemAdmin,initialCreate,initialEdit,initialTemplate,copyMode}:{panel?:React.ReactNode;data:TemplateList;options:TemplateOptions|null;status:string;q:string;today:string;accountId:string;systemAdmin:boolean;initialCreate:boolean;initialEdit?:string;initialTemplate?:AttendanceTemplate;copyMode?:boolean}){
  const currentParams=useSearchParams();
  const initialRow=initialTemplate??data.items.find(row=>row.id===initialEdit);
  const [editorOpen,setEditorOpen]=useState(Boolean(options&&(initialCreate||initialRow)));const router=useRouter();const [draft,setDraft]=useState<AttendanceTemplateDraft>(()=>initialRow?{...templateDraft(initialRow),...(copyMode?{name:initialRow.name+" (Bản sao)"}:{} )}:blank());const [editing]=useState(copyMode?undefined:initialRow?.id);const [message,setMessage]=useState("");const [pending,startTransition]=useTransition();
  const [rosterBusy,setRosterBusy]=useState(false);
  const errorRef=useRef<HTMLParagraphElement>(null);
  useEffect(()=>{if(message){errorRef.current?.scrollIntoView({block:"center",behavior:"smooth"});errorRef.current?.focus({preventScroll:true});}},[message]);
  const [tab,setTab]=useState<"general"|"formula">("general");
  const set=<K extends keyof AttendanceTemplateDraft>(key:K,value:AttendanceTemplateDraft[K])=>setDraft(d=>({...d,[key]:value}));
  const save=()=>{setMessage("");startTransition(async()=>{
    const {subjectMode,fromDay,toDay}=draft;
    if(subjectMode==="list"&&rosterBusy){setTab("general");setMessage("Chờ bộ lọc nhân sự hoàn tất hoặc sửa điều kiện chưa hợp lệ trước khi lưu.");return;}
    if(!draft.name.trim()){setTab("general");setMessage("Nhập tên bảng chấm công.");return;}
    if(!subjectMode||!fromDay||!toDay||!draft.effectiveFrom){setTab("general");setMessage("Chọn chu kỳ công, ngày áp dụng từ và loại đối tượng.");return;}
    if((draft.reportNote?.length??0)>4000){setTab("formula");setMessage("Ghi chú tối đa 4000 ký tự, bao gồm định dạng.");return;}
    const formulas=completeTemplateFormulaRows(draft.formulaRows);
    if(!formulas.ok){setTab("formula");setMessage(formulas.error);return;}
    const viewers=completeTemplateViewers(draft.viewerRules??[]);
    if(!viewers.ok){setTab("general");setMessage(viewers.error);return;}
    const viewerRules=viewers.rules,groups=compactConditionGroups(draft.criteriaGroups??[]);
    if(subjectMode==="criteria"&&!groups.length){setTab("general");setMessage("Chọn ít nhất một điều kiện đối tượng áp dụng.");return;}
    const result=await saveAttendanceTemplate({...draft,subjectMode,employeeIds:subjectMode==="list"?draft.employeeIds:[],includeSecondary:subjectMode==="criteria"&&draft.includeSecondary,fromDay,toDay,formulaRows:formulas.rows,criteriaGroups:subjectMode==="criteria"?groups:[],departmentIds:[],positionIds:[],jobTitleIds:[],mealShiftFormula:"0",mealOvertimeFormula:"0",viewerRules,viewerIds:viewerRules.map(row=>row.employeeId)},editing);
    if(!result.ok){setMessage(result.error);return;}
    const origin=currentParams.get("returnTo");
    const returnToDetail=editing&&(origin==="general"||origin==="formula");
    setEditorOpen(false);router.replace(returnToDetail?`/user/attendance/timesheet/boards/${editing}${origin==="formula"?"?tab=formula":""}`:"/user/attendance/timesheet/boards");router.refresh();
  });};
  const href=(page:number,tab=status)=>{const next=new URLSearchParams(currentParams.toString());["new","copy","edit","returnTo"].forEach(key=>next.delete(key));next.set("status",tab);next.set("q",q);next.set("page",String(page));return `/user/attendance/timesheet/boards?${next}` as const;};
  const cancel=()=>{setEditorOpen(false);const origin=currentParams.get("returnTo");router.replace(initialRow&&(origin==="general"||origin==="formula")?`/user/attendance/timesheet/boards/${initialRow.id}${origin==="formula"?"?tab=formula":""}`:href(data.page));};
  return <main className={styles.page}>
    {!editorOpen&&<AttendanceTemplateList panel={panel} data={data} status={status} q={q} today={today} accountId={accountId} systemAdmin={systemAdmin} canManage={Boolean(options)}/>}
    {editorOpen&&<form onInvalidCapture={event=>{const field=event.target as HTMLElement;field.closest("details")?.setAttribute("open","");}} onSubmit={event=>{event.preventDefault();save();}} className={editorStyles.workspace} aria-label={editing?"Sửa bảng chấm công":"Thêm mới bảng chấm công"}><nav className={editorStyles.formTabs}><Button aria-selected={tab==="general"} variant={tab==="general"?"primary":"text"} onClick={()=>setTab("general")}>Thông tin chung</Button><Button aria-selected={tab==="formula"} variant={tab==="formula"?"primary":"text"} onClick={()=>setTab("formula")}>Công thức chấm công</Button></nav><fieldset disabled={pending} className={editorStyles.body}>
      <fieldset className={editorStyles.generalPanel} hidden={tab!=="general"} disabled={tab!=="general"}><details open className={editorStyles.section}><summary>Thông tin chung</summary><div className={editorStyles.generalFields}><label className={`${editorStyles.wide} ${editorStyles.field}`}><span>Tên bảng chấm công <b>*</b></span><input placeholder="Tên bảng chấm công" required maxLength={200} value={draft.name} onChange={e=>set("name",e.target.value)}/></label>
      <fieldset className={editorStyles.cycle}><legend>Chu kỳ công</legend><div className={editorStyles.field}><span>Từ ngày <b>*</b></span><FormSelect floating ariaLabel="Từ ngày" menuLabel="Từ ngày" placeholder="Từ ngày" value={String(draft.fromDay)} options={Array.from({length:31},(_,i)=>({value:String(i+1),label:String(i+1)}))} onValueChange={v=>set("fromDay",Number(v))}/></div><span className={editorStyles.fixedField}>Hàng tháng</span><div className={editorStyles.field}><span>Đến ngày <b>*</b></span><FormSelect floating ariaLabel="Đến ngày" menuLabel="Đến ngày" placeholder="Đến ngày" value={String(draft.toDay)} options={Array.from({length:31},(_,i)=>({value:String(i+1),label:i===30?"Cuối tháng":String(i+1)}))} onValueChange={v=>set("toDay",Number(v))}/></div><FormSelect floating ariaLabel="Kỳ kết thúc" menuLabel="Kỳ kết thúc" placeholder="Kỳ kết thúc" value={String(draft.endNextMonth)} options={[{value:"false",label:"Hàng tháng"},{value:"true",label:"Tháng kế tiếp"}]} onValueChange={v=>set("endNextMonth",v==="true")}/></fieldset>
      <div className={editorStyles.dates}>
      <div className={`${editorStyles.field} ${!draft.effectiveFrom?editorStyles.emptyDate:""}`}><span>Ngày áp dụng từ <b>*</b></span><FormDatePicker floating required ariaLabel="Ngày áp dụng từ" value={draft.effectiveFrom} onValueChange={v=>set("effectiveFrom",v)} placeholder=""/></div>
      <div className={`${editorStyles.field} ${!draft.effectiveTo?editorStyles.emptyDate:""}`}><span>Ngày áp dụng đến</span><FormDatePicker floating ariaLabel="Ngày áp dụng đến" value={draft.effectiveTo??""} min={draft.effectiveFrom} onValueChange={v=>set("effectiveTo",v||null)} placeholder=""/></div>
      </div><div className={editorStyles.recalculationField} title="Chọn tháng bắt đầu tính lại dữ liệu công khi lưu mẫu."><FormMonthPicker label="Tính toán lại tự động bảng công từ" required={false} currentYear={Number(today.slice(0,4))} value={draft.calculationFrom&&/^\d{4}-\d{2}$/.test(draft.calculationFrom)?draft.calculationFrom.slice(5)+"/"+draft.calculationFrom.slice(0,4):draft.calculationFrom??""} onChange={value=>set("calculationFrom",/^(0[1-9]|1[0-2])\/20\d{2}$/.test(value)?value.slice(3)+"-"+value.slice(0,2):value||null)}/></div><FormSwitch label="Hoạt động" checked={draft.active} onChange={e=>set("active",e.target.checked)}/><div className={editorStyles.field}><span>Cột hiển thị</span><AssignmentMultiSelect label="Chọn cột hiển thị" options={(options?.columns??[]).map(column=>({value:column.key,label:column.label}))} value={draft.displayColumns??[]} onChange={columns=>set("displayColumns",columns)}/></div></div>
      <div className={editorStyles.generalFields}><div className={editorStyles.field}><span>Loại đối tượng <b>*</b></span><FormSelect floating ariaLabel="Loại đối tượng" menuLabel="Loại đối tượng" placeholder="Chọn loại" value={draft.subjectMode} options={[{value:"list",label:"Danh sách"},...(options?.scope==="company"?[{value:"criteria",label:"Đối tượng"}]:[])]} onValueChange={v=>set("subjectMode",v as "list"|"criteria")}/></div>
      {draft.subjectMode==="criteria"&&<TemplateConditions subjectOnly customFields={options?.customFields} fields={options?.filterFields} catalogs={options?.catalogs} required people={options?.people??[]} value={draft.criteriaGroups??[]} onChange={groups=>set("criteriaGroups",groups)}/>}
      <AttendanceTemplateViewers groups={options?.viewerGroups} people={options?.people??[]} value={draft.viewerRules??[]} onChange={rows=>set("viewerRules",rows)}/>
      {draft.subjectMode==="criteria"&&<label className={editorStyles.choice} title="Xét thêm phòng ban kiêm nhiệm còn hiệu lực trong kỳ công"><input type="checkbox" checked={draft.includeSecondary??false} onChange={e=>set("includeSecondary",e.target.checked)}/>Nhân sự kiêm nhiệm</label>}
      <RichNoteField label="Mô tả" value={draft.description} onChange={value=>set("description",value)}/></div></details>
      <fieldset className={editorStyles.generalPanel} hidden={draft.subjectMode==="criteria"} disabled={draft.subjectMode==="criteria"}><details open className={editorStyles.section}><summary>Danh sách nhân sự</summary><TemplateRoster onBusyChange={setRosterBusy} customFields={options?.customFields} fields={options?.filterFields} catalogs={options?.catalogs} people={options?.people??[]} value={draft.employeeIds} change={v=>set("employeeIds",v)}/></details></fieldset>

      </fieldset>{tab==="formula"&&<><AttendanceTemplateFormulas value={draft.formulaRows??[]} onChange={rows=>set("formulaRows",rows)} keywords={options?.formulaKeywords}/><AttendanceTemplateStandards catalogs={options?.catalogs} value={draft.standardRules??[]} onChange={rows=>set("standardRules",rows)} people={options?.people??[]}/><TemplateSettings disabled={pending} value={draft} onChange={patch=>setDraft(d=>({...d,...patch}))}/></>}{message&&<p ref={errorRef} tabIndex={-1} role="alert" className={editorStyles.error}>{message}</p>}</fieldset><footer className={editorStyles.footer}><Button disabled={pending} onClick={cancel}>HỦY BỎ</Button><Button disabled={draft.subjectMode==="list"&&rosterBusy} variant="primary" type="submit" isLoading={pending}>CẬP NHẬT</Button></footer></form>}
  </main>;
}
