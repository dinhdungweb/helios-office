"use client";
import {useEffect,useRef,useState} from "react";
import {RichNoteEditor} from "./rich-note-editor";
import css from "./rich-note-editor.module.css";

// The Trial field is a compact preview until editing, then collapses again when
// the user moves to another field. Draft HTML is never injected into the preview.
export function RichNoteField({value,onChange,label,disabled=false,maxLength=4000}:{value:string;onChange:(value:string)=>void;label:string;disabled?:boolean;maxLength?:number}){
 const [expanded,setExpanded]=useState(false),[preview,setPreview]=useState("");
 const ref=useRef<HTMLDivElement>(null),previewRef=useRef<HTMLButtonElement>(null);
 useEffect(()=>{
  const document=new DOMParser().parseFromString(value,"text/html");
  setPreview(document.body.textContent??"");
 },[value]);
 useEffect(()=>{
  if(!expanded)return;
  const close=(event:PointerEvent)=>{if(event.target instanceof Node&&!ref.current?.contains(event.target)&&!(event.target instanceof Element&&event.target.closest('.helios-rich-note-link-editor')))setExpanded(false);};
  document.addEventListener("pointerdown",close);
  const focus=()=>ref.current?.querySelector<HTMLElement>('[role="textbox"]')?.focus();
  const timer=window.setTimeout(focus,0);
  return()=>{document.removeEventListener("pointerdown",close);window.clearTimeout(timer);};
 },[expanded]);
 return <div ref={ref} className={css.field} onBlur={event=>{if(event.relatedTarget&&!event.currentTarget.contains(event.relatedTarget as Node)&&!(event.relatedTarget instanceof Element&&event.relatedTarget.closest('.helios-rich-note-link-editor')))setExpanded(false);}} onKeyDown={event=>{if(event.key==="Escape"&&!(event.target instanceof Element&&event.target.closest('.helios-rich-note-link-editor'))){event.preventDefault();event.stopPropagation();setExpanded(false);window.setTimeout(()=>previewRef.current?.focus(),0);}}}>
  {expanded?<><span className={css.fieldLabel}>{label}</span><RichNoteEditor value={value} onChange={onChange} disabled={disabled} label={label} maxLength={maxLength}/></>:<button ref={previewRef} className={css.preview} type="button" disabled={disabled} aria-label={label} aria-expanded={false} onClick={()=>setExpanded(true)}><span className={value?css.previewLabel:undefined}>{label}</span>{value&&<span className={css.previewValue}>{preview}</span>}</button>}
 </div>;
}
