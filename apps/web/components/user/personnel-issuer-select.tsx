"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { FormSelect } from "@/components/ui/form-controls";
import { Button, FormField, FormInput, ModalDialog } from "@/components/ui/primitives";
import { createIssuer, getIssuerOptions } from "@/lib/personnel-issuer-actions";

type Catalog = { names:string[]; loading:boolean; canManage:boolean; error:string };
const Issuers = createContext<(Catalog & { add?:(name:string)=>void }) | null>(null);

export function IssuerOptions({children, known}: {children: ReactNode; known:string[]}) {
  const [catalog,set] = useState<Catalog>({names:[], loading:true, canManage:false, error:""});
  useEffect(()=>{
    let active=true;
    void getIssuerOptions().then(result=>{
      if (!active) return;
      if (result.ok) set({loading:false, names:result.data.items.map(item=>item.name), canManage:result.data.canManage,error:""});
      else set({loading:false,names:[],canManage:false,error:result.error});
    });
    return ()=>{active=false;};
  },[]);
  const names=Array.from(new Set([...known, ...catalog.names])).filter(Boolean).sort((a,b)=>a.localeCompare(b,"vi"));
  return <Issuers.Provider value={{...catalog,names,add:name=>set(prev=>({...prev,names:[...prev.names,name]}))}}>
    {children}
  </Issuers.Provider>;
}

function NewIssuer({onClose,onSelect}:{onClose:()=>void;onSelect:(name:string)=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const [name,setName]=useState("");
  const [pending,setPending]=useState(false);
  const [error,setError]=useState("");
  useEffect(()=>{
    const root=dialog.current;
    root?.showModal();
    return ()=>root?.close();
  },[]);
  return createPortal(<ModalDialog ref={dialog} title="Tạo mới cấp ban hành" className="certificate-type-create-dialog"
    onCancel={event=>{event.preventDefault();if (!pending) onClose();}} onCloseRequest={()=>{if(!pending)onClose();}}>
    <form className="account-dialog-form" onSubmit={async event=>{
      event.preventDefault();
      event.stopPropagation();
      if(pending) return;
      setPending(true);
      try {
        const result=await createIssuer(name);
        if(result.ok) onSelect(result.data.name);
        else setError(result.error);
      } catch { setError("Không lưu được đơn vị ban hành."); }
      finally {setPending(false);}
    }}>
      <FormField className="approval-workflow-floating-field" label={<>Đơn vị ban hành <b>*</b></>}>
        <FormInput required autoFocus aria-label="Đơn vị ban hành" placeholder=" " value={name}
          onChange={event=>setName(event.target.value)} disabled={pending} maxLength={200}/>
      </FormField>
      {error && <p role="alert" className="account-dialog-error">{error}</p>}
      <div className="account-dialog-actions">
        <Button disabled={pending} onClick={onClose}>HỦY BỎ</Button>
        <Button type="submit" variant="primary" isLoading={pending}>CẬP NHẬT</Button>
      </div>
    </form>
  </ModalDialog>,document.body);
}

export function PersonnelIssuerSelect({value,onChange}:{value:string;onChange:(name:string)=>void}) {
  const catalog=useContext(Issuers);
  const [open,setOpen]=useState(false);
  const names=new Set(catalog?.names);
  if(value) names.add(value);
  const options=Array.from(names,name=>({value:name,label:name}));
  if(value)options.unshift({value:"",label:"Bỏ chọn"});
  return <div>
    <FormSelect floating registeredOnly creatable value={value} ariaLabel="Chọn đơn vị ban hành"
      placeholder={catalog?.loading ? "Đang tải…" : "Chọn đơn vị ban hành"} menuLabel="Đơn vị ban hành"
      disabled={catalog?.loading} options={options} onValueChange={onChange}
      onCreateOption={catalog?.canManage ? ()=>setOpen(true) : undefined} createOptionLabel="Tạo mới cấp ban hành"/>
    {catalog?.error && <small role="alert">{catalog.error}</small>}
    {open && <NewIssuer onClose={()=>setOpen(false)} onSelect={name=>{catalog?.add?.(name);onChange(name);setOpen(false);}}/>}
  </div>;
}
