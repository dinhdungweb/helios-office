"use client";

import { useEffect, useRef, useState } from "react";
import { FormCheckbox } from "@/components/ui/form-controls";
import { Button, ModalDialog } from "@/components/ui/primitives";
import { CloudUpload } from "@/lib/icons";
import { formatDay } from "@/lib/employee-records";
import { readPersonnelCardImage, resolvePersonnelCards, type PersonnelCard } from "@/lib/personnel-id-scan";
import { PersonnelFileSlot } from "./personnel-file-slot";
import css from "./personnel-id-dialog.module.css";

export type PersonnelIdScan = {
  revision?: string | number;
  fullName?: string;
  birthDate?: string;
  gender?: string;
  permanentAddress?: string;
};
type Images = {front?: File; back?: File};
export type PersonnelIdResult = Images & PersonnelIdScan & {number?: string; issuedDate?: string};

type Props = Images & {
  onCancel: () => void;
  onConfirm: (result: PersonnelIdResult) => void;
};

function Side({label, file, onChange}: {label: string; file?: File; onChange: (file?: File) => void}) {
  return <div className={css.side}>
    <PersonnelFileSlot kind="identity" file={file} label={label} onChange={onChange}/>
    {!file && <span aria-hidden="true"><CloudUpload size={32}/>{label}</span>}
  </div>;
}

function Review({card, apply, onChange}: {card: PersonnelCard; apply: boolean; onChange: (value: boolean) => void}) {
  return <section className={css.review}>
    <h3>Thông tin đọc được từ mã QR</h3>
    <dl>
      <dt>Số căn cước</dt><dd>{card.number}</dd>
      <dt>Ngày cấp</dt><dd>{formatDay(card.issuedDate)}</dd>
      <dt>Họ và tên</dt><dd>{card.fullName}</dd>
      <dt>Ngày sinh</dt><dd>{formatDay(card.birthDate)}</dd>
      <dt>Giới tính</dt><dd>{card.gender === "male" ? "Nam" : "Nữ"}</dd>
      <dt>Thường trú</dt><dd>{card.permanentAddress}</dd>
    </dl>
    <FormCheckbox checked={apply} onChange={event => onChange(event.target.checked)}
      label="Dùng thông tin trên để thay thế các ô tương ứng trong hồ sơ"/>
  </section>;
}

export function PersonnelIdDialog({front, back, onCancel, onConfirm}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [images, setImages] = useState<Images>({front, back});
  const [review, setReview] = useState<ReturnType<typeof resolvePersonnelCards>>();
  const [apply, setApply] = useState(false);
  const hasImage = !!(images.front || images.back);

  useEffect(() => {
    const current = dialog.current;
    current?.showModal();
    return () => current?.close();
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function read() {
      const scan = (file?: File) => file ? readPersonnelCardImage(file).catch(() => null) : null;
      const first = await scan(images.front);
      if (cancelled) return;
      const second = await scan(images.back);
      if (!cancelled) setReview(resolvePersonnelCards(first, second));
    }
    void read();
    return () => { cancelled = true; };
  }, [images]);

  function change(side: keyof Images, file?: File) {
    setApply(false);
    setReview(undefined);
    setImages(previous => ({...previous, [side]: file}));
  }
  return <ModalDialog ref={dialog} title="Cập nhật hồ sơ nhân sự từ CCCD" className={css.dialog}
    onCloseRequest={onCancel} onCancel={event => {event.preventDefault(); onCancel();}}>
    <div className={css.body}>
      <p className={css.info}>Đọc mã QR từ ảnh CCCD để điền nhanh hồ sơ nhân sự</p>
      <h3>Ảnh CCCD</h3>
      <div className={css.images}>
        <Side label="Tải ảnh mặt trước CCCD" file={images.front} onChange={file => change("front", file)}/>
        <Side label="Tải ảnh mặt sau CCCD" file={images.back} onChange={file => change("back", file)}/>
      </div>
      <div className={css.hints}>
        <p>Ảnh cần rõ nét, đủ bốn góc và không bị lóa ở phần mã QR.</p>
        <p>Vui lòng kiểm tra lại địa chỉ thường trú nếu đơn vị hành chính đã thay đổi.</p>
      </div>
      {hasImage && (!review
        ? <p role="status">Đang đọc mã QR…</p>
        : review.conflict
          ? <p role="alert">Thông tin trên hai mã QR không khớp. Vui lòng kiểm tra và chọn lại ảnh.</p>
          : review.card
            ? <Review card={review.card} apply={apply} onChange={setApply}/>
            : <p role="status">Không đọc được mã QR. Bạn có thể giữ ảnh và nhập thông tin thủ công.</p>)}
    </div>
    <div className={"account-dialog-actions " + css.actions}>
      <Button onClick={onCancel}>HỦY BỎ</Button>
      <Button variant="primary" disabled={!hasImage || !review || review.conflict}
        onClick={() => onConfirm(apply && review?.card ? {...images, ...review.card} : images)}>
        CẬP NHẬT
      </Button>
    </div>
  </ModalDialog>;
}
