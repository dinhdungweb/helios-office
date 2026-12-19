"use client";

import { useEffect, useRef, useState } from "react";
import { IconButton } from "@/components/ui/primitives";
import { UploadSimple, X } from "@/lib/icons";
import css from "./personnel-file-slot.module.css";

type SlotProps = {
  label: string;
  kind: "identity" | "avatar" | "family" | "certificate";
  file?: File;
  savedUrl?: string;
  savedName?: string;
  disabled?: boolean;
  onChange: (file?: File) => void;
};

export function PersonnelFileSlot({label, kind, file, savedUrl, savedName, disabled, onChange}: SlotProps) {
  const [preview, setPreview] = useState<{file: File; url: string}>();
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const image = kind !== "certificate";
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    let active = true;
    queueMicrotask(()=>{ if (active) setPreview({file,url}); });
    return () => { active = false; URL.revokeObjectURL(url); };
  }, [file]);

  function pick(next?: File) {
    if (disabled) return;
    if (next && (!next.size || next.size > 5 * 1024 * 1024)) return setError("Chọn tệp có dữ liệu, tối đa 5 MB.");
    if (next && image && !["image/jpeg","image/png","image/webp"].includes(next.type)) return setError("Chọn ảnh JPG, PNG hoặc WebP.");
    if (next && !image && !/\.(pdf|docx?|xlsx?|jpe?g|png|webp)$/i.test(next.name)) return setError("Chọn ảnh, PDF, Word hoặc Excel.");
    setError("");
    onChange(next);
  }
  const url = file ? (preview?.file === file ? preview.url : undefined) : savedUrl;
  const title = file?.name || savedName || label;
  return <div className={css.wrapper} data-kind={kind}>
    {kind === "avatar" && <span className={css.caption}>{label}</span>}
    <div className={css.frame} data-filled={!!url} data-disabled={!!disabled}
      onDragOver={event=>event.preventDefault()} onDrop={event=>{
        event.preventDefault();
        if (event.dataTransfer.files[0]) pick(event.dataTransfer.files[0]);
      }}>
      {image && url &&
        // Blob previews and protected, redirecting file URLs must be loaded with the current session.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={title} referrerPolicy="no-referrer"/>}
      {image && !disabled && <UploadSimple aria-hidden="true" size={kind === "family" ? 18 : 34}/>}
      {!image && !url && <span>{disabled ? "—" : label}</span>}
      {!disabled && <input ref={input} type="file" aria-label={label} title={title}
        accept={image ? "image/jpeg,image/png,image/webp" : ".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp"}
        onChange={event=>{
          const chosen = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (chosen) pick(chosen);
        }}/>}
      {!image && url && <a href={url} download={title} title={title}>{title}</a>}
      {!disabled && url && <IconButton label={"Bỏ " + label} onClick={()=>{pick();input.current?.focus();}}><X size={14}/></IconButton>}
    </div>
    {error && <small role="alert">{error}</small>}
  </div>;
}
