"use client";
import {useEffect,useRef,type MouseEvent} from "react";

export function useAttendanceToolsMenu(){
  const ref=useRef<HTMLDetailsElement>(null);
  useEffect(()=>{
    const outside=(event:PointerEvent)=>{if(ref.current&&!ref.current.contains(event.target as Node))ref.current.open=false;};
    const escape=(event:KeyboardEvent)=>{if(event.key!=="Escape"||event.defaultPrevented||!ref.current?.open)return;ref.current.open=false;ref.current.querySelector("summary")?.focus();};
    document.addEventListener("pointerdown",outside);
    document.addEventListener("keydown",escape);
    return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape);};
  },[]);
  const onAction=(event:MouseEvent<HTMLDetailsElement>)=>{if((event.target as Element).closest("button,a")&&ref.current)ref.current.open=false;};
  return {ref,onAction};
}
