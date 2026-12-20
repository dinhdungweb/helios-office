"use client";

import { useRef, useState, useTransition } from "react";
import { FormSwitch } from "@/components/ui/form-controls";
import { Button, FormInput, ModalDialog } from "@/components/ui/primitives";
import { CaretDown, CaretRight, Clock } from "@/lib/icons";
import { getContractSettingsHistory, saveContractGeneralSettings } from "@/lib/contract-general-actions";
import type { ContractGeneralSettings } from "@/lib/contract-general-settings";
import { PersonnelCategoryHistoryDialog } from "./personnel-category-history";
import css from "./contract-general-board.module.css";

const keywords = [
  ["count", "Bộ đếm tự tăng. Dùng {count} để lấy số hiện tại hoặc {count,5} để thêm số 0 ở đầu. Ví dụ, khi bộ đếm bằng 5, kết quả là 00005."],
  ["user_person_code", "Mã nhân sự của người tạo hợp đồng"],
  ["user_department_code", "Mã phòng ban của người tạo hợp đồng"],
  ["user_branch_code", "Mã chi nhánh của người tạo hợp đồng"],
  ["user_company_code", "Mã công ty của người tạo hợp đồng"],
  ["date", <>Lấy ra giá trị thời gian hiện tại, format theo nhu cầu. Ví dụ : <b>{'{date,"d/m/Y"}'}</b> sẽ hiển thị là <b>25/10/2024</b>.<br/>
    Các ký tự dùng để format bao gồm:<br/>
    <b>d</b>: ngày định với dạng 2 chữ số<br/>
    <b>m</b>: tháng định với dạng 2 chữ số<br/>
    <b>y</b>: năm định dạng 2 chữ số<br/>
    <b>Y</b>: năm định dạng 4 chữ số</>],
  ["date_start", "Ngày bắt đầu hiệu lực"],
  ["department_code", "Mã phòng ban của nhân sự"],
  ["person_code", "Mã nhân sự"],
  ["attendance_code", "Mã chấm công của nhân sự"],
  ["contract_count", "Số thứ tự hợp đồng của nhân sự, gồm 2 chữ số"],
  ["contract_type", "Loại hợp đồng, LAODONG hoặc THUVIEC"],
  ["contract_type_code", "Mã loại hợp đồng, ví dụ HDTV, HDCT, HDVTH"],
  ["branch_code", "Mã chi nhánh của nhân sự"],
  ["branch_count", "Bộ đếm tự tăng theo số nhân sự thuộc cùng chi nhánh"]
] as const;

const switches = [
  {
    key: "requireApproval", title: "Áp dụng quy trình duyệt vào hợp đồng",
    help: "Khi bật cài đặt này, hợp đồng sẽ được áp dụng tính năng duyệt. Chỉ khi hợp đồng được duyệt thì mọi thông tin về công việc, lương, phụ cấp, phép... mới được cập nhật"
  },
  {
    key: "allowSalaryView", title: "Quyền được xem thông tin lương trong hợp đồng",
    help: "Khi bật cài đặt này, người tạo hợp đồng và nhân sự áp dụng trên hợp đồng có thể xem thông tin lương"
  },
  {
    key: "excludeExpiredSalary", title: "Không lấy thông tin lương, phụ cấp từ hợp đồng/phụ lục đã hết hiệu lực hoặc thanh lý",
    help: "Khi bật cài đặt này, hệ thống không lấy thông tin lương, phụ cấp từ các hợp đồng lao động hoặc phụ lục đã hết hiệu lực hoặc thanh lý để tính bảng lương, tính từ thời điểm hết hiệu lực, thanh lý."
  }
] as const;

export function ContractGeneralBoard({ initial }: { initial: ContractGeneralSettings }) {
  const [values, setValues] = useState(initial);
  const [counter, setCounter] = useState(String(initial.counter));
  const [expanded, setExpanded] = useState(true);
  const [showHistory, setShowHistory] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [saving, startSaving] = useTransition();
  const dictionary = useRef<HTMLDialogElement>(null);
  function change(update: Partial<ContractGeneralSettings>) {
    setValues(current => ({ ...current, ...update }));
    setError("");
    setNotice("");
  }
  function submit() {
    const count = Number(counter);
    if (!/^\d+$/.test(counter) || count > 2147483646) {
      setExpanded(true);
      setError("Bộ đếm phải là số nguyên từ 0 đến 2.147.483.646.");
      return;
    }
    setError("");
    setNotice("");
    startSaving(async () => {
      const result = await saveContractGeneralSettings({ ...values, pattern: values.pattern.trim(), counter: count });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setValues(result.data);
      setCounter(String(result.data.counter));
      setNotice("Cập nhật thành công.");
    });
  }
  return <div className={css.workspace}>
    <div className={css.toolbar}>
      <Button className={css.history} variant="text" icon={<Clock size={15} aria-hidden="true" />} onClick={() => setShowHistory(true)}>
        Lịch sử hoạt động
      </Button>
    </div>
    <form className={css.panel} onSubmit={event => { event.preventDefault(); submit(); }}>
      <h2>Cài đặt hợp đồng lao động</h2>
      <div className={css.body}>
        <button className={css.disclosure} type="button" aria-expanded={expanded} aria-controls="contract-code"
          onClick={() => setExpanded(open => !open)}>
          {expanded ? <CaretDown size={14} /> : <CaretRight size={14} />}
          <span>Mã hợp đồng lao động</span>
          <i>{values.pattern.trim() || "Mã mặc định"}, bộ đếm tăng từ {counter}, {values.allowCodeEdit ? "cho phép sửa" : "không cho phép sửa"}</i>
        </button>
        <div id="contract-code" className={css.code} hidden={!expanded}>
          <div className={css.row}>
            <div>
              <label htmlFor="contract-pattern">Cấu trúc mã</label>
              <p>{"Sử dụng các từ khóa {keyword} để viết mã tự sinh theo format định sẵn"}</p>
              <button type="button" className={css.keywords} onClick={() => dictionary.current?.showModal()}>
                Xem danh sách từ khóa có thể sử dụng
              </button>
            </div>
            <FormInput id="contract-pattern" value={values.pattern} disabled={saving} maxLength={160}
              placeholder="NV_{count}" onChange={event => change({ pattern: event.target.value })} />
          </div>
          <div className={css.row}>
            <div>
              <label htmlFor="contract-count">Bộ đếm tự tăng bắt đầu từ</label>
              <p>Bộ đếm mã tự tăng có thể cài đặt từ 0 hoặc lớn hơn tùy ý</p>
            </div>
            <FormInput id="contract-count" value={counter} disabled={saving} placeholder="100" inputMode="numeric"
              onChange={event => { setCounter(event.target.value); setError(""); setNotice(""); }} />
          </div>
          <div className={css.row}>
            <div>
              <label htmlFor="allow-code-edit">Cho phép chỉnh sửa</label>
              <p>Khi tính năng này được bật, người dùng có thể thay đổi mã</p>
              <p>Hãy tắt nó nếu công ty bạn đã có quy định chuẩn về mã, tránh tình trạng xung đột mã giữa các đối tượng</p>
            </div>
            <FormSwitch className={css.toggle} id="allow-code-edit" aria-label="Cho phép chỉnh sửa" label={null}
              checked={values.allowCodeEdit} disabled={saving} onChange={event => change({ allowCodeEdit: event.target.checked })} />
          </div>
        </div>
        {switches.map(({ key, title, help }) => <div className={css.row} key={key}>
          <div>
            <label htmlFor={key}>{title}</label>
            <p id={key + "-help"}>{help}</p>
          </div>
          <FormSwitch className={css.toggle} id={key} aria-label={title} aria-describedby={key + "-help"} label={null}
            checked={values[key]} disabled={saving} onChange={event => change({ [key]: event.target.checked })} />
        </div>)}
        <footer className={css.footer}>
          <Button type="submit" variant="primary" isLoading={saving}>Cập nhật</Button>
          {notice && <span role="status">{notice}</span>}
          {error && <span role="alert">{error}</span>}
        </footer>
      </div>
    </form>
    <ModalDialog ref={dictionary} className={css.dictionary} title="Từ khóa mã tự động" onCloseRequest={() => dictionary.current?.close()}>
      <div className={css.tableWrap} tabIndex={0} aria-label="Danh sách từ khóa">
        <table>
          <thead><tr><th scope="col">Từ khóa</th><th scope="col">Mô tả</th></tr></thead>
          <tbody>{keywords.map(([name, description]) => <tr key={name}><td>{name}</td><td>{description}</td></tr>)}</tbody>
        </table>
      </div>
    </ModalDialog>
    {showHistory && <PersonnelCategoryHistoryDialog item={{ id: "contract-settings", name: "Hợp đồng lao động" }}
      loadHistory={getContractSettingsHistory} onClose={() => setShowHistory(false)} />}
  </div>;
}
