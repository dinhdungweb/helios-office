"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { Button, IconButton, ModalDialog } from "@/components/ui/primitives";
import { UploadSimple, X } from "@/lib/icons";
import { updateEmployeeDirectoryAction } from "@/lib/employee-directory-actions";
import { profileEditorChanges } from "@/lib/employee-directory-edit";
import type { personnelDetailHref, personnelListHref } from "@/lib/personnel-list-query";
import type { EmployeeDirectoryRecord } from "@/lib/employee-directory-api";
import { uploadEmployeeDocumentAction } from "@/lib/employee-profile-actions";
import { formatDay, type EmployeeRecords } from "@/lib/employee-records";
import { welfareMethodLabel, type EmployeeWelfareResult } from "@/lib/employee-welfare";
import { discardGradeChoices } from "@/lib/personnel-salary-drafts";
import { saveSalaryEditAction } from "@/lib/salary-profile-actions";
import type { getSalaryHistory } from "@/lib/salary-profiles-api";
import { formatMoney, type SalaryComponent } from "@/lib/salary-profiles";
import { EmployeeCustomCreateFields } from "./employee-custom-create-fields";
import { PersonnelEditSalary, PersonnelSalaryForm, makeSalaryDrafts, salaryEditPayload } from "./personnel-edit-salary";
import { IssuerOptions } from "./personnel-issuer-select";
import { PersonnelFileSlot } from "./personnel-file-slot";
import type { PersonnelIdScan, PersonnelIdResult } from "./personnel-id-dialog";
import { uploadPersonnelFile } from "@/lib/personnel-file-actions";
import { RequestCloudPicker } from "./request-cloud-picker";
import {
  Contacts, EditSection, EndDate, HealthFields, JobFields, JobSettings, Notes,
  PartyFields, PersonalFields, type EditOptions
} from "./personnel-edit-fields";
import {
  makePersonnelRecordDrafts, PersonnelEditRecords, PersonnelTaxCode, savePersonnelRecords, validatePersonnelRecords
} from "./personnel-edit-records";
import { PersonnelEditRelated } from "./personnel-edit-related";
import css from "./personnel-profile-edit.module.css";

const tabs = [
  "Sơ yếu lý lịch", "Công việc", "Chứng chỉ", "Công tác đảng", "Phúc lợi",
  "Sức khỏe", "Tiếp nhận", "Thôi việc", "Đính kèm", "Đối tượng liên quan"
];
import {ReceiptFields,type ReceiptResult,uploadReceipts} from "./receipt-fields";
type Props = {
  receipts: ReceiptResult;
  employee: EmployeeDirectoryRecord;
  options: EditOptions;
  canLinkAccount: boolean;
  returnHref: ReturnType<typeof personnelListHref>;
  detailHref: ReturnType<typeof personnelDetailHref>;
  records: EmployeeRecords | null;
  welfare?: EmployeeWelfareResult;
  salary: Awaited<ReturnType<typeof getSalaryHistory>>;
  salaryComponents: SalaryComponent[];
};

function Welfare({result}: {result?: EmployeeWelfareResult}) {
  return <EditSection title="Chính sách phúc lợi">
    {!result ? <p>Bạn không có quyền xem phúc lợi.</p> : !result.ok ? <p role="alert">{result.error}</p> :
      !result.data.entries.length ? <div className={css.empty}>Không tìm thấy kết quả nào</div> :
      <div className={css.horizontal}><table>
        <thead><tr><th>Từ ngày</th><th>Phúc lợi</th><th>Hình thức</th>
          {result.data.permissions.canViewAmount && <th>Số tiền</th>}</tr></thead>
        <tbody>{result.data.entries.map(entry => <tr key={entry.id}>
          <td>{formatDay(entry.effectiveDate)}</td><td>{entry.benefitName}</td><td>{welfareMethodLabel(entry.paymentMethod)}</td>
          {result.data.permissions.canViewAmount && <td>{formatMoney(entry.amount)}</td>}
        </tr>)}</tbody>
      </table></div>}
  </EditSection>;
}

function Attachments({employee, files, setFiles}: {
  employee: EmployeeDirectoryRecord; files: File[]; setFiles: (value: File[]) => void
}) {
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  function add(items: File[]) {
    const all = [...files, ...items];
    setFiles(all.filter((item, index) => all.findIndex(other => other.name === item.name &&
      other.size === item.size && other.lastModified === item.lastModified) === index));
  }
  return <div className={css.attachments}>
    <section className="personnel-create-attachment-dropzone" aria-label="Đính kèm"
      onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault(); add(Array.from(event.dataTransfer.files));}}>
      <span className="personnel-create-attachment-legend">Đính kèm</span>
      <UploadSimple size={27} aria-hidden="true"/>
      <div className="personnel-create-attachment-content">
        <p>Kéo thả file vào đây để tải lên hoặc</p>
        <div className="personnel-create-attachment-actions">
          <input type="file" multiple ref={input} hidden onChange={event=>{
            add(Array.from(event.target.files ?? [])); event.target.value="";
          }}/>
          <Button variant="primary" onClick={()=>input.current?.click()}>CHỌN TỪ MÁY</Button>
          <Button aria-expanded={open} aria-controls={id} onClick={()=>setOpen(!open)}>CHỌN TỪ CLOUD</Button>
        </div>
        <small>Tối đa 5 MB mỗi tệp</small>
      </div>
    </section>
    {open && <RequestCloudPicker id={id} onClose={()=>setOpen(false)} onSelect={file=>add([file])} disabled={false}/>}
    {employee.documents?.map(document=><a key={document.id}
      href={"/api/employees/"+encodeURIComponent(employee.id)+"/documents/"+encodeURIComponent(document.id)}>
      {document.fileName}
    </a>)}
    {files.map((file,index)=><div key={index}>{file.name}
      <IconButton label={"Bỏ tệp " + file.name} onClick={()=>setFiles(files.filter((_,i)=>i!==index))}><X size={15}/></IconButton>
    </div>)}
  </div>;
}

function Notice({message, onClose}: {message:string; onClose:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{dialog.current?.showModal();},[]);
  return <ModalDialog title="Thông báo" ref={dialog} className={css.notice} onCloseRequest={onClose}
    onCancel={event=>{event.preventDefault();onClose();}}>
    <p role="alert">{message}</p>
  </ModalDialog>;
}

export function PersonnelProfileEditBoard({receipts,employee,options,canLinkAccount,records,salary,salaryComponents,welfare,returnHref,detailHref}: Props) {
  const router = useRouter();
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const initial = useRef<FormData | null>(null);
  const [status, setStatus] = useState<string>(employee.status);
  const [active, setActive] = useState(0);
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);
  const [reloadRequired, setReloadRequired] = useState(false);
  const [error, setError] = useState("");
  const [files,setFiles] = useState<File[]>([]);
  const [drafts,setDrafts] = useState(()=>makePersonnelRecordDrafts(records));
  const [avatar,setAvatar] = useState<File | null | undefined>();
  const [idScan,setIdScan] = useState<PersonnelIdScan>();
  const [groups,setGroups] = useState(()=>makeSalaryDrafts(salary.ok ? salary.data : null));
  const [salaryForm,setSalaryForm] = useState(String(employee.profileData?.salaryForm || "fixed"));
  const [positionId,setPositionId] = useState(employee.positionId ?? "");
  const profile = employee.profileData ?? {};
  // Compare against this draft, including unsaved edits made before scanning.
  const readIdentity = (): PersonnelIdScan => {
    const data = form.current ? new FormData(form.current) : undefined;
    const read = (key: string) => String(data?.get(key) ?? "");
    return {
      fullName: read("fullName"), birthDate: read("birthDate"), gender: read("gender"),
      nationality: read("nationality"), hometown: read("hometown"),
      permanentAddress: read("permanentAddress"), permanentWard: read("permanentWard")
    };
  };
  const personal = {records,drafts,setDrafts, readIdentity, onScan: (result: PersonnelIdResult)=>{
    const draft = readIdentity();
    let changed = false;
    for (const key of ["fullName","birthDate","gender","nationality","hometown","permanentAddress","permanentWard"] as const) {
      if (result[key] !== undefined && result[key] !== draft[key]) {
        draft[key] = result[key];
        changed = true;
      }
    }
    if (changed) setIdScan({...draft, revision: crypto.randomUUID()});
  }};
  const target = useRef<HTMLElement | null>(null);
  const saving = useRef(false);

  useEffect(()=>{
    if (!form.current || initial.current) return;
    initial.current = new FormData(form.current);
    initial.current.set("minimumWageRegionId", employee.minimumWageRegionId ?? "");
  }, [employee.minimumWageRegionId]);

  function show(index:number) {
    setActive(index);
    if (form.current) form.current.scrollTop=0;
  }
  function keyboard(event:KeyboardEvent<HTMLButtonElement>, index:number) {
    if (!["ArrowRight","ArrowLeft","Home","End"].includes(event.key)) return;
    event.preventDefault();
    const next=event.key==="Home" ? 0 : event.key==="End" ? tabs.length-1 :
      (index+(event.key==="ArrowRight" ? 1 : -1)+tabs.length)%tabs.length;
    show(next);
    document.getElementById(id+"-tab-"+next)?.focus();
  }
  function warn(message:string,index:number,element?:HTMLElement|null) {
    show(index);
    target.current=element ?? null;
    setError(message);
  }
  function closeNotice() {
    setError("");
    const element = target.current;
    if (element) requestAnimationFrame(()=>{
      const section = element.closest(".personnel-create-section");
      section?.querySelector<HTMLButtonElement>('button[aria-expanded="false"].personnel-create-section-toggle')?.click();
      requestAnimationFrame(()=>{element.focus();element.scrollIntoView({block:"center"});});
    });
    target.current=null;
  }
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const before=initial.current;
    const el=event.currentTarget;
    if (!before || pending || saving.current || reloadRequired) return;
    if (!ready) {show(0);return;}
    const current = new FormData(el);
    for (const [name,label,index] of [["code","Mã NS",0],["fullName","Họ và tên",0],["departmentId","Phòng ban",1],["startDate","Ngày vào",1],["onboardingStatus","Tình trạng hồ sơ",6]] as const) {
      if (!String(current.get(name) ?? "").trim()) {
        const field=el.querySelector<HTMLInputElement>('input[name="'+name+'"]');
        return warn(label+" chưa nhập",index,field?.type==="hidden" ? field.parentElement?.querySelector("button") : field);
      }
    }
    if (!el.checkValidity()) {
      const field=el.querySelector<HTMLElement>(":invalid:not(fieldset)");
      const panel=field?.closest<HTMLElement>('[role="tabpanel"]');
      return warn("Vui lòng kiểm tra lại "+(field?.getAttribute("aria-label") || field?.parentElement?.querySelector("label")?.textContent || "trường đã nhập")+".",Number(panel?.dataset.index ?? 0),field);
    }
    const issue = validatePersonnelRecords(records,drafts);
    if (issue) return warn(issue,/chứng chỉ/i.test(issue)?2:0);
    const amounts=salaryEditPayload(salary.ok ? salary.data : null,groups,salaryForm,positionId);
    if (!amounts.ok) return warn(amounts.error,1);
    if (files.some(file=>!file.size || file.size>5*1024*1024)) return warn("Tệp phải có nội dung và không vượt quá 5 MB.",8);
    // A temporary switch to offboarding must not persist a date hidden again by reselecting active.
    if (!employee.endDate && !["offboarding","resigned"].includes(status)) current.delete("endDate");
    if (current.get("endDate") && String(current.get("endDate")) < String(current.get("startDate")) &&
        (current.get("endDate") !== before.get("endDate") || current.get("startDate") !== before.get("startDate"))) {
      return warn("Ngày nghỉ việc phải từ ngày vào trở đi.",7);
    }
    const changes=profileEditorChanges(before,current);
    saving.current=true;
    setPending(true);
    let saved=false;
    let leaving=false;
    function stop(message:string,partial=false) {
      if (partial || saved) setReloadRequired(true);
      setError((saved && !partial ? "Một phần hồ sơ đã được lưu. " : "") + message);
    }
    try {
      if (avatar) {
        const upload=await uploadPersonnelFile(employee.id,"employee_avatar",avatar);
        if (!upload.ok) return stop(upload.error);
        changes.set("avatarUrl","/api/files/"+upload.id);
      } else if (avatar === null) changes.set("avatarUrl","");
      const result = await updateEmployeeDirectoryAction({ok:false},changes);
      if (!result.ok) return stop(result.error || "Không lưu được hồ sơ.",result.savedProfile);
      saved=!!result.savedProfile;
      const personalResult=await savePersonnelRecords(employee.id,records,drafts);
      if (!personalResult.ok) return stop(personalResult.error,personalResult.reloadRequired);
      saved ||= personalResult.saved;
      const receiptError=await uploadReceipts(employee.id,current);
      if(receiptError)return stop(receiptError,true);
      for (const file of files) {
        const data = new FormData();
        data.set("file",file);
        data.set("fieldName","attachments");
        const upload=await uploadEmployeeDocumentAction(employee.id,data);
        if (!upload.ok) return stop(upload.error);
        saved=true;
      }
      if (amounts.changes) {
        const added=await saveSalaryEditAction(employee.id,amounts.changes);
        if (!added.ok) return stop(added.error);
        saved=true;
      }
      router.replace(detailHref);
      leaving=true;
    } catch {
      stop("Chưa xác nhận được kết quả. Vui lòng tải lại hồ sơ để kiểm tra trước khi lưu tiếp.",true);
    } finally {
      if (!leaving) {saving.current=false;setPending(false);}
    }
  }

  function resetGradeChoices() {
    setGroups(current => discardGradeChoices(salary.ok ? salary.data : null, current));
  }

  const panels = [
    <>
      <PersonalFields idScan={idScan} employee={employee} options={options} taxCode={<PersonnelTaxCode {...personal}/>}/>
      <PersonnelEditRecords section="identity" {...personal}/>
      <Contacts employee={employee} idScan={idScan}/>
      <PersonnelEditRecords section="history" {...personal}/>
      <Notes employee={employee} avatar={<PersonnelFileSlot kind="avatar" label="Ảnh đại diện"
        savedUrl={avatar === null ? undefined : employee.avatarUrl || undefined} file={avatar ?? undefined}
        onChange={file=>setAvatar(file || (avatar ? undefined : null))}/>}/>
      <EmployeeCustomCreateFields employeeId={employee.id} disabled={pending} onReady={setReady} onInvalid={()=>show(0)}/>
    </>,
    <>
      <JobFields employee={employee} options={options} onPosition={id => {
        if (positionId !== id) resetGradeChoices();
        setPositionId(id);
      }}
        salaryForm={salary.ok && salary.data.permissions.canManage ?
          <PersonnelSalaryForm value={salaryForm} onChange={value => {
            if (salaryForm !== value) resetGradeChoices();
            setSalaryForm(value);
          }}/> : null}/>
      {salary.ok ? <EditSection title="Thông tin lương và phụ cấp">
        <PersonnelEditSalary employeeId={employee.id} history={salary.data} components={salaryComponents} groups={groups}
          salaryForm={salaryForm} positionId={positionId} onChange={setGroups}/>
      </EditSection> : !salary.hidden && <p role="alert">{salary.error}</p>}
      <JobSettings employee={employee} options={options} canLinkAccount={canLinkAccount} onStatus={setStatus}/>
    </>,
    <IssuerOptions key="certificates" known={[
      ...options.departments.map(department=>department.name),
      ...drafts.certificate.map(row=>row.initial.institution)
    ]}>
      <PersonnelEditRecords section="certificate" {...personal}/>
    </IssuerOptions>,
    <PartyFields key="party" profile={profile}/>,
    <Welfare key="welfare" result={welfare}/>,
    <HealthFields key="health" profile={profile}/>,
    <ReceiptFields key="onboarding" receipts={receipts} employee={employee}/>,
    <EndDate key="termination" employee={employee} status={status}/>,
    <Attachments key="files" employee={employee} files={files} setFiles={setFiles}/>,
    <PersonnelEditRelated key="related" profile={profile} managers={options.managers}/>
  ];
  return <main className={css.page} aria-label="Sửa hồ sơ nhân sự">
    <nav className={"personnel-create-tabs "+css.tabs} role="tablist" aria-label="Nhóm thông tin hồ sơ">
      {tabs.map((label,index)=><button type="button" key={label} role="tab" id={id+"-tab-"+index}
        aria-selected={active===index} aria-controls={id+"-panel-"+index} tabIndex={active===index?0:-1}
        onClick={()=>show(index)} onKeyDown={event=>keyboard(event,index)}>{label}</button>)}
    </nav>
    <form className={"personnel-create-form "+css.form} ref={form} id={id} aria-label="Thông tin hồ sơ nhân sự"
      noValidate autoComplete="off" onSubmit={submit} inert={pending || reloadRequired}>
      <input name="employeeId" type="hidden" value={employee.id}/>
      <input name="currentAccountId" type="hidden" value={employee.accountId ?? "none"}/>
      {panels.map((content,index)=><div key={tabs[index]} className={css.panel} role="tabpanel" data-index={index}
        id={id+"-panel-"+index} aria-labelledby={id+"-tab-"+index} hidden={index!==active}>{content}</div>)}
    </form>
    <footer className={css.footer}>
      {reloadRequired ? <Button variant="primary" onClick={()=>window.location.reload()}>TẢI LẠI HỒ SƠ</Button> :
        <Button variant="primary" type="submit" form={id} isLoading={pending} disabled={!ready}>CẬP NHẬT</Button>}
      <Button disabled={pending} onClick={()=>router.replace(returnHref)}>HỦY BỎ</Button>
    </footer>
    {error && <Notice message={error} onClose={closeNotice}/>}
  </main>;
}
