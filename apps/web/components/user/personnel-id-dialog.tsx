"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { Button, FormInput, IconButton, ModalDialog } from "@/components/ui/primitives";
import { CloudUpload, Plus, X } from "@/lib/icons";
import { formatDay } from "@/lib/employee-records";
import { readPersonnelCardImage, resolvePersonnelCards } from "@/lib/personnel-id-scan";
import { convertPersonnelAddress } from "@/lib/personnel-address-conversion";
import { recognizePersonnelImages, type PersonnelOcrResult } from "@/lib/personnel-ocr";
import {
  reviewFields, reviewLabels, reviewIdentity, reviewedIdentityValues,
  type ReviewField, type ReviewRow, type IdentityReview
} from "@/lib/personnel-ocr-review";
import { PersonnelFileSlot } from "./personnel-file-slot";
import css from "./personnel-id-dialog.module.css";

export type PersonnelIdScan = {
  revision?: string | number;
  fullName?: string;
  birthDate?: string;
  gender?: string;
  nationality?: string;
  hometown?: string;
  permanentAddress?: string;
  permanentWard?: string;
};
type Images = {front?: File; back?: File};
export type PersonnelIdResult = Images & PersonnelIdScan & {number?: string; issuedDate?: string; issuedPlace?: string};

type Props = Images & {
  current?: PersonnelIdResult;
  onCancel: () => void;
  onConfirm: (result: PersonnelIdResult) => void;
};

function Side({label, file, onChange}: {label: string; file?: File; onChange: (file?: File) => void}) {
  return <div className={css.side}>
    <PersonnelFileSlot kind="identity" file={file} label={label} onChange={onChange}/>
    {!file && <span aria-hidden="true"><CloudUpload size={32}/>{label}</span>}
  </div>;
}

const genders = [{value: "male", label: "Nam"}, {value: "female", label: "Nữ"}, {value: "other", label: "Khác"}];

function currentText(field: ReviewField, value?: string) {
  if (!value) return "";
  if (field === "birthDate" || field === "issuedDate") return formatDay(value);
  if (field === "gender") return genders.find(g => g.value === value)?.label ?? value;
  return value;
}

function ExtractedInput({field, value, choices, change}: ReviewRow & {choices: string[]; change: (value: string) => void}) {
  const label = "Giá trị bóc tách " + reviewLabels[field];
  if (field === "birthDate" || field === "issuedDate") {
    return <FormDatePicker floating ariaLabel={label} placeholder="dd/mm/yyyy" value={value} onValueChange={change}/>;
  }
  if (field === "gender" || (field === "permanentWard" && choices.length > 0)) {
    return <FormSelect floating ariaLabel={label} menuLabel={label} placeholder={"Chọn " + reviewLabels[field].toLowerCase()}
      options={field === "gender" ? genders : choices.map(ward => ({value: ward, label: ward}))}
      value={value} onValueChange={change}/>;
  }
  return <FormInput aria-label={label} value={value} title={value} placeholder="Nhập giá trị"
    inputMode={field === "number" ? "numeric" : "text"}
    maxLength={field === "number" ? 12 : field === "issuedPlace" ? 300 : field === "fullName" ? 200 : 512}
    onChange={event => change(event.target.value)}/>;
}

function Review({draft, current, onChange}: {
  draft: IdentityReview; current: PersonnelIdResult; onChange: (rows: ReviewRow[]) => void;
}) {
  const {rows, choices} = draft;
  const used = new Set(rows.map(row => row.field));
  const next = reviewFields.find(field => !used.has(field));
  function edit(index: number, row: ReviewRow) {
    onChange(rows.map((entry, i) => i === index ? row : entry));
  }
  return <div className={css.review}>
    {draft.note && <p role="status">{draft.note}</p>}
    <div className={css.headings} aria-hidden="true">
      <span>Tên trường</span><span>Giá trị hiện tại</span><span>Giá trị bóc tách</span>
    </div>
    {rows.map(({field, value}, index) => {
      const label = reviewLabels[field];
      const previous = currentText(field, current[field]);
      return <div key={field} className={css.row} role="group" aria-label={label}>
        <FormSelect floating ariaLabel={"Tên trường " + (index + 1)} menuLabel="Tên trường" placeholder="Chọn trường"
          options={reviewFields.map(key => ({value: key, label: reviewLabels[key], disabled: field !== key && used.has(key)}))}
          value={field} onValueChange={key => edit(index, {field: key as ReviewField, value: key === field ? value : ""})}/>
        <FormInput disabled aria-label={"Giá trị hiện tại " + label} value={previous} title={previous}/>
        <ExtractedInput field={field} value={value} choices={choices} change={text => edit(index, {field, value: text})}/>
        <IconButton className={css.remove} label={"Bỏ dòng " + label} onClick={() => onChange(rows.filter(row => row.field !== field))}>
          <X size={16} aria-hidden="true"/>
        </IconButton>
      </div>;
    })}
    {next && <IconButton className={css.add} label="Thêm trường" onClick={() => onChange([...rows, {field: next, value: ""}])}>
      <Plus size={16} aria-hidden="true"/>
    </IconButton>}
  </div>;
}

export function PersonnelIdDialog({front, back, current = {}, onCancel, onConfirm}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const scan = useRef<AbortController | null>(null);
  const [images, setImages] = useState<Images>({front, back});
  const [review, setReview] = useState<IdentityReview>();
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");
  const hasImage = !!(images.front || images.back);

  useEffect(() => {
    const modal = dialog.current;
    modal?.showModal();
    return () => {
      scan.current?.abort();
      modal?.close();
    };
  }, []);

  function change(side: keyof Images, file?: File) {
    scan.current?.abort();
    setError("");
    setProgress("");
    setImages(previous => ({...previous, [side]: file}));
  }

  async function read() {
    const controller = new AbortController();
    scan.current?.abort();
    scan.current = controller;
    const {signal} = controller;
    setError("");
    setProgress("Đang đọc mã QR…");
    try {
      const qr = (file?: File) => file ? readPersonnelCardImage(file).catch(() => null) : null;
      const first = await qr(images.front);
      if (signal.aborted) return;
      const second = await qr(images.back);
      if (signal.aborted) return;
      let result: PersonnelOcrResult = resolvePersonnelCards(first, second);
      if (!result.card && !result.conflict) {
        setProgress("Không tìm thấy mã QR. Đang nhận dạng chữ trên thiết bị…");
        result = await recognizePersonnelImages(Object.values(images).filter((file): file is File => !!file), signal);
      }
      if (signal.aborted) return;
      if (result.conflict) {
        setError("Thông tin trên ảnh không khớp. Vui lòng kiểm tra và chọn lại ảnh.");
        return;
      }
      const address = result.card?.permanentAddress;
      const conversion = address ? await convertPersonnelAddress(address) : undefined;
      if (!signal.aborted) setReview(result.card ? reviewIdentity(result.card, conversion) :
        {rows: [], choices: [], note: "Không đọc được thông tin. Bạn có thể thêm trường thủ công hoặc chỉ cập nhật ảnh."});
    } catch {
      if (!signal.aborted) setReview({rows: [], choices: [], note: "Không thể nhận dạng trên thiết bị. Bạn có thể thêm trường thủ công hoặc chỉ cập nhật ảnh."});
    } finally {
      if (!signal.aborted) setProgress("");
    }
  }

  function confirm() {
    if (!review) return void read();
    const result = reviewedIdentityValues(review.rows);
    if (result.error) return setError(result.error);
    onConfirm({...images, ...result.values});
  }

  return createPortal(<ModalDialog ref={dialog} className={css.dialog + (review ? " " + css.results : "")}
    title={review ? "Kết quả bóc tách thông tin CCCD" : "Cập nhật hồ sơ nhân sự từ CCCD"}
    onCloseRequest={onCancel} onCancel={event => {event.preventDefault(); onCancel();}}>
    <div className={css.body}>
      {review ? <Review draft={review} current={current} onChange={rows => {setError(""); setReview({...review, rows});}}/> : <>
        <p className={css.info}>Tự động bóc tách thông tin từ ảnh CCCD để cập nhật hồ sơ nhân sự</p>
        <h3>Ảnh CCCD</h3>
        <div className={css.images}>
          <Side label="Tải ảnh mặt trước CCCD" file={images.front} onChange={file => change("front", file)}/>
          <Side label="Tải ảnh mặt sau CCCD" file={images.back} onChange={file => change("back", file)}/>
        </div>
        <div className={css.hints}>
          <p>* Ảnh cần rõ nét, đủ 4 góc, không bị lóa hoặc che mất thông tin.</p>
          <p>* Địa chỉ thường trú được tự động chuyển sang đơn vị hành chính mới khi có một kết quả phù hợp.</p>
        </div>
        {progress && <p role="status">{progress}</p>}
      </>}
      {error && <p role="alert">{error}</p>}
    </div>
    <div className={"account-dialog-actions " + css.actions}>
      <Button onClick={onCancel}>HỦY BỎ</Button>
      <Button variant="primary" disabled={!hasImage || !!progress} onClick={confirm}>CẬP NHẬT</Button>
    </div>
  </ModalDialog>, document.body);
}
