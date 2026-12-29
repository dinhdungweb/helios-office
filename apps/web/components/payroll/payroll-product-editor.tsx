"use client";

import type { Route } from "next";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { AssignmentMultiSelect } from "@/components/hcns/assignment-multi-select";
import { FormSelect } from "@/components/ui/form-controls";
import { Button, FormField, FormInput, FormTextarea, IconButton } from "@/components/ui/primitives";
import { CaretDown, Plus, UploadSimple, X } from "@/lib/icons";
import { groupPrice, payrollProductsPath, payrollRateColumns, type PayrollProduct, type PayrollProductInput, type PayrollProductsScreen,
  type ProductAudience, type ProductRate } from "@/lib/payroll-settings";
import { savePayrollProduct } from "@/lib/payroll-template-actions";
import styles from "./payroll-product-editor.module.css";
import form from "./payroll-template-preview.module.css";

const audienceGroups = [{ key: "employeeIds", label: "Nhân sự" }, { key: "departmentIds", label: "Đơn vị / phòng ban" }, { key: "positionIds", label: "Vị trí" }] as const;
const defaultUnits = ["Gram (g)", "Kg", "Mililit (ml)", "Lít (L)", "Cái", "Miếng", "Phần", "Hộp", "Gói", "Túi"];
const blankRate = (): ProductRate => ({ typeId: "", weekday: "", weekend: "", holiday: "" });
const required = <em className={form.required}>*</em>;

function PriceInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const [focused, setFocused] = useState(false);
  return <FormInput aria-label={label} required inputMode="decimal" placeholder="Nhập giá" value={focused ? value : groupPrice(value)}
    onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onChange={(event) => {
      const next = event.target.value.replace(/,/g, "").trim();
      if (/^\d*\.?\d*$/.test(next) && next.length <= 19) onChange(next);
    }} />;
}

export function PayrollProductEditor({ data, source, copy = false }: { data: PayrollProductsScreen; source?: PayrollProduct; copy?: boolean }) {
  const router = useRouter();
  const [savedId, setSavedId] = useState(copy ? undefined : source?.id);
  const [draft, setDraft] = useState<PayrollProductInput>(() => source
    ? { code: copy ? undefined : source.code, name: source.name, unit: source.unit, variant: source.variant ?? "", description: source.description ?? "",
      active: copy || source.active, rates: source.rates, audience: source.audience ?? undefined }
    : { name: "", unit: "", active: true, rates: [blankRate()] });
  const [photo, setPhoto] = useState<File>();
  const [photoUrl, setPhotoUrl] = useState(!copy && source?.photoId ? `/api/files/${encodeURIComponent(source.photoId)}` : undefined);
  const [open, setOpen] = useState({ general: true, rates: true });
  const [error, setError] = useState("");
  const [pending, run] = useTransition();
  const backTo = (source ? `${payrollProductsPath}?id=${source.id}` : payrollProductsPath) as Route;
  const activeTypes = data.types.filter(({ active }) => active);
  const units = [...new Set([...defaultUnits, ...data.items.map(({ unit }) => unit), draft.unit].filter(Boolean))];

  useEffect(() => () => { if (photoUrl?.startsWith("blob:")) URL.revokeObjectURL(photoUrl); }, [photoUrl]);

  const audience: ProductAudience = draft.audience ?? { employeeIds: [], departmentIds: [], positionIds: [] };
  function setAudience(values: string[]) {
    const pick = (key: keyof ProductAudience) => values.filter((value) => value.startsWith(`${key}:`)).map((value) => value.slice(key.length + 1)).slice(0, 500);
    setDraft({ ...draft, audience: { employeeIds: pick("employeeIds"), departmentIds: pick("departmentIds"), positionIds: pick("positionIds") } });
  }

  function updateRate(index: number, change: Partial<ProductRate>) {
    setDraft((current) => ({ ...current, rates: current.rates.map((rate, position) => position === index ? { ...rate, ...change } : rate) }));
  }

  function choosePhoto(file?: File) {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024 || !["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setError("Chọn ảnh PNG, JPEG hoặc WebP tối đa 4 MB.");
      return;
    }
    setError("");
    setPhoto(file);
    setPhotoUrl(URL.createObjectURL(file));
  }

  function save() {
    if (pending) return;
    if (!draft.unit) { setError("Chọn đơn vị."); return; }
    if (!draft.rates.length || draft.rates.some(({ typeId }) => !typeId)) { setError("Chọn loại sản phẩm cho từng dòng đơn giá."); return; }
    setError("");
    run(async () => {
      try {
        const response = await savePayrollProduct({ ...draft, audience, code: data.allowManualCode ? draft.code?.trim() || undefined : undefined }, savedId);
        if (!response.ok) { setError(response.error); return; }
        setSavedId(response.data.id);
        if (photo) {
          const body = new FormData();
          body.set("file", photo);
          const uploaded = await fetch(`/api/payroll/products/${encodeURIComponent(response.data.id)}/image`, { method: "POST", body }).catch(() => null);
          if (!uploaded?.ok) { setError("Thông tin sản phẩm đã lưu. Kiểm tra tệp ảnh rồi cập nhật lại."); return; }
        }
        router.push(`${payrollProductsPath}?id=${response.data.id}` as Route);
      } catch {
        setError("Không lưu được sản phẩm. Vui lòng thử lại.");
      }
    });
  }

  const heading = (key: keyof typeof open, label: string) => <header className={`${form.header} ${form.editorSection}`}>
    <h2><button type="button" aria-expanded={open[key]} aria-controls={`product-${key}`} onClick={() => setOpen({ ...open, [key]: !open[key] })}><CaretDown size={15} aria-hidden="true" />{label}</button></h2>
  </header>;

  return <main className={form.workspace} aria-label={savedId ? "Sửa sản phẩm khoán" : "Thêm mới sản phẩm khoán"}>
    <form onSubmit={(event) => { event.preventDefault(); save(); }} onInvalidCapture={() => setOpen({ general: true, rates: true })}>
      <div className={form.editorCanvas}><fieldset className={form.fields} disabled={pending}>
        <section className={form.panel}>
          {heading("general", "Thông tin chung")}
          <div id="product-general" className={form.metadata} hidden={!open.general}>
            <div className={form.metadataRow}>
              <FormField label={<>Mã sản phẩm {required}</>} className={form.floatingField}><FormInput maxLength={40} placeholder="Tự sinh khi lưu"
                readOnly={!data.allowManualCode} value={draft.code ?? ""} onChange={(event) => setDraft({ ...draft, code: event.target.value })} /></FormField>
              <FormField label={<>Tên sản phẩm {required}</>} className={form.floatingField}><FormInput required maxLength={160} placeholder=" "
                value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></FormField>
            </div>
            <div className={form.labeledControl}><span>Đối tượng áp dụng</span>
              <AssignmentMultiSelect label="Đối tượng áp dụng" placeholder="Chọn đối tượng" value={audienceGroups.flatMap(({ key }) => audience[key].map((id) => `${key}:${id}`))}
                options={audienceGroups.flatMap(({ key, label }) => data.audienceOptions[key].map(({ id, code, name }) => ({ value: `${key}:${id}`, label: name, description: ` ${label} · ${code}` })))}
                onChange={setAudience} disabled={pending} /></div>
            <div className={form.metadataRow}>
              <div className={form.labeledControl}><span>Đơn vị {required}</span><FormSelect floating creatable maxLength={40} ariaLabel="Đơn vị" menuLabel="Đơn vị" placeholder="Chọn đơn vị"
                value={draft.unit} options={units.map((unit) => ({ value: unit, label: unit }))} onValueChange={(unit) => setDraft({ ...draft, unit })} disabled={pending} /></div>
              <FormField label="Chủng loại/ phiên bản sản phẩm" className={form.floatingField}><FormInput maxLength={120} placeholder=" "
                value={draft.variant ?? ""} onChange={(event) => setDraft({ ...draft, variant: event.target.value })} /></FormField>
            </div>
          </div>
        </section>
        <section className={form.panel}>
          {heading("rates", "Đơn giá")}
          <div id="product-rates" className={styles.rates} hidden={!open.rates}>
            <div className={styles.rateHead} aria-hidden="true"><span>Loại sản phẩm {required}</span>{payrollRateColumns.map(({ key, label }) => <span key={key}>{label} {required}</span>)}</div>
            {draft.rates.map((rate, index) => <div key={index} className={styles.rate}>
              <FormSelect floating ariaLabel={`Loại sản phẩm dòng ${index + 1}`} menuLabel="Loại sản phẩm" placeholder="Chọn" value={rate.typeId} disabled={pending}
                options={activeTypes.filter(({ id }) => id === rate.typeId || !draft.rates.some(({ typeId }) => id === typeId)).map(({ id, name }) => ({ value: id, label: name }))}
                onValueChange={(typeId) => updateRate(index, { typeId })} />
              {payrollRateColumns.map(({ key, label }) => <PriceInput key={key} label={`${label} dòng ${index + 1}`} value={rate[key]} onChange={(value) => updateRate(index, { [key]: value })} />)}
              <IconButton label={`Bỏ dòng đơn giá ${index + 1}`} disabled={draft.rates.length === 1}
                onClick={() => setDraft({ ...draft, rates: draft.rates.filter((_, position) => position !== index) })}><X size={16} aria-hidden="true" /></IconButton>
            </div>)}
            <div><Button className={form.addColumn} aria-label="Thêm đơn giá" disabled={draft.rates.length >= Math.min(30, activeTypes.length)}
              onClick={() => setDraft({ ...draft, rates: [...draft.rates, blankRate()] })} icon={<Plus size={16} aria-hidden="true" />} /></div>
            {!activeTypes.length && <p>Thêm loại đơn giá trong Cài đặt trước khi lưu sản phẩm.</p>}
          </div>
          <div className={form.metadata}>
            <label className={styles.photo} title="Tải ảnh lên">
              {photoUrl ? <Image src={photoUrl} alt="Ảnh sản phẩm" width={96} height={96} unoptimized /> : <UploadSimple size={24} aria-hidden="true" />}
              <input className={form.hidden} type="file" aria-label="Hình ảnh" accept="image/png,image/jpeg,image/webp" onChange={(event) => choosePhoto(event.target.files?.[0])} />
            </label>
            <FormField label="Mô tả"><FormTextarea maxLength={1500} placeholder="Nhập mô tả" value={draft.description ?? ""}
              onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></FormField>
          </div>
        </section>
      </fieldset></div>
      {error && <p role="alert" className={form.error}>{error}</p>}
      <footer className={form.editorFooter}>
        <Button type="submit" variant="primary" isLoading={pending}>CẬP NHẬT</Button>
        <Link className="secondary-button" href={backTo}>HỦY BỎ</Link>
      </footer>
    </form>
  </main>;
}
