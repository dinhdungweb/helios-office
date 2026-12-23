"use client";
import { AppendixDescription } from "./appendix-description";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ModalDialog } from "@/components/ui/primitives";
import { addAppendixAction, editAppendixAction, getContractGradesAction } from "@/lib/contract-actions";
import type { ContractFormOptions, Option } from "@/lib/contract-form-options";
import { WORK_MODE_OPTIONS, type ContractAppendix, type ContractDetail } from "@/lib/contracts";
import type { PositionGrades } from "@/lib/personnel-grades";
import { DateInput, Field, Section, Select } from "./personnel-contract-create-board";
import { SalaryGroupEditor, emptySalaryGroup, salaryGroupsPayload } from "./salary-group-editor";
import css from "./contracts.module.css";
import ui from "./appendix.module.css";

export type AppendixProps = { templates?:{id:string;name:string}[]; templateError?:string; contract: ContractDetail; options: ContractFormOptions & { levels?: Option[] } };
const choices = (items: Option[]) => items.map(({ id, name }) => ({ value: id, label: name }));

export function AppendixCopy(props: AppendixProps & { item: ContractAppendix }) {
  const router = useRouter();
  return (
    <AppendixDialog
      {...props}
      copy
      onClose={() =>
        router.push(
          ("/apps/personnel-contract-contract/view?ID=" + encodeURIComponent(props.contract.id)) as import("next").Route
        )
      }
    />
  );
}

export function AppendixDialog({
  contract,
  options,
  item,
  copy = false,
  onClose
}: AppendixProps & {
  item?: ContractAppendix;
  copy?: boolean;
  onClose: () => void;
}) {
  const edit = !!item && !copy,
    locked = edit && !!(item.hasSalary || item.termination);
  const canPay = contract.permissions.canManageSalary && !edit;
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [busy, run] = useTransition();
  const [error, fail] = useState("");
  let code = item?.code ?? contract.nextAppendixCode ?? "";
  if (copy && item) {
    let sequence = 1;
    do {
      code = item.code + "_PL" + String(sequence++).padStart(2, "0");
    } while (contract.appendices.some((row) => row.code === code));
  }
  const source = item?.changes ?? contract;
  const [values, setValues] = useState({
    code,
    effectiveFrom: item?.effectiveFrom ?? contract.startDate,
    effectiveTo: item ? (item.effectiveTo ?? "") : (contract.effectiveEnd ?? ""),
    signedDate: item?.signedDate ?? "",
    noteHtml: item?.noteHtml ?? (item?.note??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll("\n","<br>"),
    departmentId: source.department?.id ?? "",
    positionId: source.position?.id ?? "",
    jobTitleId: source.jobTitle?.id ?? "",
    jobLevelId: (item ?? contract).jobLevel?.id ?? "",
    workplaceId: source.workplace?.id ?? "",
    signerId: item?.signer?.id ?? "",
    workMode: item?.changes.workMode ?? "",
    workingHours: item?.changes.workingHours ?? ""
  });
  const set = (field: keyof typeof values) => (value: string) => setValues((prev) => ({ ...prev, [field]: value }));
  const [groups, change] = useState([emptySalaryGroup(1, 2)]);
  const [grades, grade] = useState<PositionGrades | null>(null);
  const [loading, load] = useState(canPay);
  useEffect(() => {
    if (copy) return;
    const dialog = ref.current!;
    dialog.showModal();
    dialog.scrollTop = 0;
    return () => dialog.close();
  }, [copy]);
  useEffect(() => {
    if (!canPay) return;
    let live = true;
    getContractGradesAction(contract.employee.id)
      .then((result) => {
        if (live && result.ok) grade(result.data.catalog);
      })
      .catch(() => {
        if (live) fail("Không tải được ngạch bậc lương.");
      })
      .finally(() => {
        if (live) load(false);
      });
    return () => {
      live = false;
    };
  }, [canPay, contract.employee.id]);
  function save() {
    const { code, effectiveFrom, effectiveTo, signedDate, noteHtml, ...changes } = values;
    if (edit && !code.trim()) return fail("Nhập mã hợp đồng.");
    if (!effectiveFrom) return fail("Chọn ngày bắt đầu hiệu lực.");
    if (
      effectiveFrom < contract.startDate ||
      (contract.effectiveEnd && (effectiveFrom > contract.effectiveEnd || effectiveTo > contract.effectiveEnd))
    )
      return fail("Phụ lục phải có hiệu lực trong thời hạn hợp đồng.");
    if (effectiveTo && effectiveTo < effectiveFrom) return fail("Ngày kết thúc phải từ ngày bắt đầu trở đi.");
    const payload = salaryGroupsPayload(canPay ? groups : []);
    if (!payload.ok) return fail(payload.error);
    if (payload.groups.some((g) => g.effectiveFrom < effectiveFrom || (effectiveTo && g.effectiveFrom > effectiveTo)))
      return fail("Ngày áp dụng lương phải nằm trong thời hạn phụ lục.");
    const input = {
      effectiveFrom,
      effectiveTo,
      signedDate,
      noteHtml,
      changes,
      code: edit || copy ? code.trim() : undefined
    };
    fail("");
    run(async () => {
      const result =
        edit && item
          ? await editAppendixAction(contract.id, item.id, input)
          : await addAppendixAction(contract.id, {
              ...input,
              salaryProfiles: payload.groups.length ? payload.groups : undefined
            });
      if (!result.ok) return fail(result.error);
      router.refresh();
      onClose();
    });
  }
  const choose = (label: string, key: keyof typeof values, items: Option[]) => (
    <Select label={label} value={values[key]} onChange={set(key)} options={choices(items)} />
  );
  const close = () => {
    if (!busy) onClose();
  };
  const form = (
    <form
      noValidate
      className={ui.form}
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy && !loading) save();
      }}
    >
      <div className={ui.body + " " + css.createPage}>
        <Section title="Thông tin chung">
          <div className={ui.grid}>
            <div className={ui.person}>
              <Field label="Mã NS" required className={css.filled}>
                <input disabled value={contract.employee.code} title={contract.employee.code} />
              </Field>
              <Field label="Nhân sự" required className={css.filled}>
                <input disabled value={contract.employee.fullName} />
              </Field>
            </div>
            <div className={ui.contract}>
              <Field label="Mã HĐ" required className={css.filled}>
                <input
                  disabled={!edit && !copy}
                  maxLength={80}
                  value={values.code}
                  title={values.code}
                  placeholder="Nhập mã"
                  onChange={(e) => set("code")(e.target.value)}
                />
              </Field>
              <Field label="Hợp đồng" required className={css.filled}>
                <input disabled value={contract.contractType.name} />
              </Field>
              <Select
                label="Hình thức làm việc"
                value={values.workMode}
                options={WORK_MODE_OPTIONS}
                placeholder="Chọn hình thức"
                onChange={set("workMode")}
              />
            </div>
            <div className={ui.dates}>
              {locked ? (
                <Field label="Hiệu lực từ ngày" required className={css.filled}>
                  <input disabled value={values.effectiveFrom.split("-").reverse().join("/")} />
                </Field>
              ) : (
                <DateInput
                  label="Hiệu lực từ ngày"
                  required
                  value={values.effectiveFrom}
                  onChange={set("effectiveFrom")}
                />
              )}
              {locked ? (
                <Field label="Hiệu lực đến ngày" className={css.filled}>
                  <input disabled value={values.effectiveTo.split("-").reverse().join("/")} />
                </Field>
              ) : (
                <DateInput label="Hiệu lực đến ngày" value={values.effectiveTo} onChange={set("effectiveTo")} />
              )}
              <Field label="Giờ làm việc">
                <input
                  placeholder="40 giờ"
                  maxLength={200}
                  value={values.workingHours}
                  onChange={(e) => set("workingHours")(e.target.value)}
                />
              </Field>
            </div>
            {choose("Phòng ban", "departmentId", options.departments)}
            <div className={ui.two}>
              {choose("Vị trí", "positionId", options.positions)}
              {choose("Chức vụ", "jobTitleId", options.jobTitles)}
            </div>
            {choose("Cấp bậc", "jobLevelId", options.levels ?? [])}
            {choose("Nơi làm việc", "workplaceId", options.workplaces)}
            <div className={ui.two}>
              <DateInput label="Ngày ký" value={values.signedDate} onChange={set("signedDate")} />
              <Select
                label="Người ký"
                value={values.signerId}
                options={options.employees.map((e) => ({ value: e.id, label: e.code + " - " + e.fullName }))}
                onChange={set("signerId")}
              />
            </div>
            <label className={css.digital} title="Chưa kết nối nhà cung cấp ký số">
              <input type="checkbox" disabled />
              Ký số
            </label>
          </div>
        </Section>
        {canPay && (
          <Section title="Thông tin lương và phụ cấp">
            <SalaryGroupEditor
              contractLayout
              components={options.salaryComponents}
              groups={groups}
              onChange={change}
              gradeCatalog={grades}
            />
          </Section>
        )}
        {edit && contract.permissions.canManageSalary && <p>Để thay đổi lương và phụ cấp, hãy tạo phụ lục mới.</p>}
        <AppendixDescription item={item} contract={contract} code={values.code} onChange={set("noteHtml")} />
      </div>
      {error && (
        <p className={ui.error} role="alert">
          {error}
        </p>
      )}
      <footer className={ui.footer}>
        <button className="secondary-button" disabled={busy} type="button" onClick={close}>
          HỦY BỎ
        </button>
        <button className="primary-button" type="submit" disabled={busy || loading}>
          {busy ? "ĐANG LƯU" : "CẬP NHẬT"}
        </button>
      </footer>
    </form>
  );
  if (copy)
    return (
      <main aria-label="Tạo mới phụ lục hợp đồng" className={ui.copy}>
        {form}
      </main>
    );
  return (
    <ModalDialog
      ref={ref}
      className={ui.dialog + (edit ? " " + ui.edit : "")}
      title={edit ? "Sửa phụ lục hợp đồng" : "Thêm phụ lục hợp đồng"}
      onCloseRequest={close}
      onCancel={(e) => {
        e.preventDefault();
        if (!ref.current?.querySelector(".form-menu-floating")) close();
      }}
    >
      {form}
    </ModalDialog>
  );
}
