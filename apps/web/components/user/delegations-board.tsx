"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { cancelDelegationAction, createDelegationAction, endDelegationAction, searchDelegatesAction } from "@/lib/request-actions";
import { DELEGABLE_REQUEST_TYPES, DELEGATION_STATE_LABEL, formatDate, type Delegation, type DelegationPerson } from "@/lib/request-format";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";

function today() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
}

// Search-as-you-type picker over GET /delegations/candidates.
function PersonPicker({ label, value, onChange, exclude }: { label: string; value: DelegationPerson | null; onChange: (person: DelegationPerson | null) => void; exclude?: string | null }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<DelegationPerson[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (value || query.trim().length < 2) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const result = await searchDelegatesAction(query.trim());
      if (cancelled) return;
      if (result.ok) {
        setResults(result.data.filter((person) => person.id !== exclude));
        setError(null);
      } else setError(result.error);
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, value, exclude]);

  if (value) {
    return (
      <div className="leave-field">
        <span>{label}</span>
        <div className="delegation-picked">
          <strong>{value.fullName}</strong> <small>{[value.code, value.department?.name].filter(Boolean).join(" · ")}</small>
          <button className="secondary-button" type="button" onClick={() => onChange(null)}>
            Đổi
          </button>
        </div>
      </div>
    );
  }
  return (
    <label className="leave-field delegation-picker">
      <span>
        {label} <strong>*</strong>
      </span>
      <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Gõ ít nhất 2 ký tự của tên hoặc mã" aria-label={label} />
      {error ? <small role="alert">{error}</small> : null}
      {query.trim().length >= 2 && results.length > 0 ? (
        <ul className="delegation-picker-results" role="listbox" aria-label={`Kết quả tìm ${label.toLocaleLowerCase("vi")}`}>
          {results.map((person) => (
            <li key={person.id}>
              <button type="button" role="option" aria-selected={false} onClick={() => onChange(person)}>
                <strong>{person.fullName}</strong> <small>{[person.code, person.title, person.department?.name].filter(Boolean).join(" · ")}</small>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </label>
  );
}

function CreateForm({ canManage, onDone }: { canManage: boolean; onDone: () => void }) {
  const router = useRouter();
  const [delegator, setDelegator] = useState<DelegationPerson | null>(null);
  const [delegate, setDelegate] = useState<DelegationPerson | null>(null);
  const [fromDate, setFromDate] = useState(today());
  const [toDate, setToDate] = useState(today());
  const [types, setTypes] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const [forOther, setForOther] = useState(false);

  const submit = () => {
    if (!delegate) return setError("Hãy chọn người nhận uỷ quyền.");
    if (forOther && !delegator) return setError("Hãy chọn người uỷ quyền.");
    if (toDate < fromDate) return setError("Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.");
    setError(null);
    startSaving(async () => {
      const result = await createDelegationAction({ delegatorId: forOther ? delegator?.id : undefined, delegateId: delegate.id, fromDate, toDate, requestTypes: types, note: note.trim() || undefined });
      if (!result.ok) return setError(result.error);
      onDone();
      router.refresh();
    });
  };

  return (
    <form
      className="leave-create-section delegation-form"
      aria-label="Tạo uỷ quyền"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {canManage ? (
        <label className="delegation-checkbox">
          <input type="checkbox" checked={forOther} onChange={(event) => setForOther(event.target.checked)} /> Tạo uỷ quyền thay cho người khác
        </label>
      ) : null}
      <div className="leave-create-grid leave-create-grid--summary">
        {forOther ? <PersonPicker label="Người uỷ quyền" value={delegator} onChange={setDelegator} exclude={delegate?.id} /> : null}
        <PersonPicker label="Người nhận uỷ quyền" value={delegate} onChange={setDelegate} exclude={delegator?.id} />
      </div>
      <div className="leave-create-grid leave-create-grid--time">
        <label className="leave-field">
          <span>
            Từ ngày <strong>*</strong>
          </span>
          <input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} aria-label="Từ ngày" required />
        </label>
        <label className="leave-field">
          <span>
            Đến ngày <strong>*</strong>
          </span>
          <input type="date" value={toDate} min={fromDate} onChange={(event) => setToDate(event.target.value)} aria-label="Đến ngày" required />
        </label>
      </div>
      <fieldset className="delegation-types">
        <legend>Loại đơn (để trống là tất cả)</legend>
        {DELEGABLE_REQUEST_TYPES.map((item) => (
          <label key={item.type}>
            <input
              type="checkbox"
              checked={types.includes(item.type)}
              onChange={(event) => setTypes((current) => (event.target.checked ? [...current, item.type] : current.filter((type) => type !== item.type)))}
            />{" "}
            {item.label}
          </label>
        ))}
      </fieldset>
      <label className="leave-field leave-description">
        <span>Ghi chú</span>
        <textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={1000} placeholder="Ví dụ: đi công tác Đà Nẵng" aria-label="Ghi chú uỷ quyền" />
      </label>
      {error ? (
        <p className="leave-save-error" role="alert">
          {error}
        </p>
      ) : null}
      <footer className="leave-create-actionbar">
        <button className="primary-button" type="submit" disabled={saving}>
          {saving ? "Đang lưu…" : "Lưu uỷ quyền"}
        </button>
        <button className="secondary-button" type="button" onClick={onDone}>
          Đóng
        </button>
      </footer>
    </form>
  );
}

// AU-21 / AP-22: hand one's approvals to someone else while away. In effect, the delegate gets the
// requests waiting for the delegator and approves in their place; the delegator still can too.
export function DelegationsBoard({
  items,
  canManage,
  scope,
  me,
  loadError,
  moduleTabs
}: {
  items: Delegation[];
  canManage: boolean;
  scope: "mine" | "all";
  me: string | null;
  loadError?: string;
  moduleTabs?: ReactNode;
}) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [working, startWorking] = useTransition();
  const run = (work: () => Promise<{ ok: boolean; error?: string }>) =>
    startWorking(async () => {
      const result = await work();
      if (!result.ok) return setError(result.error ?? "Không thực hiện được.");
      setError(null);
      router.refresh();
    });

  return (
    <main className="requests-board-page delegations-page" aria-label="Uỷ quyền duyệt">
      {moduleTabs}
      <header className="requests-toolbar">
        <div className="requests-toolbar-left">
          {canManage ? (
            <nav className="delegation-scope" aria-label="Phạm vi">
              <Link aria-current={scope === "mine" ? "page" : undefined} className={scope === "mine" ? "is-active" : undefined} href={"/user/requests/delegations" as Route}>
                Của tôi
              </Link>
              <Link aria-current={scope === "all" ? "page" : undefined} className={scope === "all" ? "is-active" : undefined} href={"/user/requests/delegations?scope=all" as Route}>
                Tất cả
              </Link>
            </nav>
          ) : null}
        </div>
        <ToolbarMenu className="requests-toolbar-right">
          {me || canManage ? (
            <button className="primary-button" type="button" onClick={() => setCreating(true)} disabled={creating}>
              Tạo uỷ quyền
            </button>
          ) : null}
        </ToolbarMenu>
      </header>

      {creating ? <CreateForm canManage={canManage} onDone={() => setCreating(false)} /> : null}
      <p className="leave-type-hint">Trong thời gian uỷ quyền, người nhận thấy các đơn đang chờ bạn duyệt và duyệt thay bạn; bạn vẫn duyệt được. Người nhận không uỷ quyền tiếp cho người khác.</p>
      {loadError || error ? <p role="alert">{loadError ?? error}</p> : null}

      <div className="requests-table-shell" role="region" aria-label="Bảng uỷ quyền" tabIndex={0}>
      <table className="requests-table delegations-table">
        <thead>
          <tr>
            <th scope="col">Người uỷ quyền</th>
            <th scope="col">Người nhận</th>
            <th scope="col">Thời gian</th>
            <th scope="col">Loại đơn</th>
            <th scope="col">Trạng thái</th>
            <th scope="col">Ghi chú</th>
            <th scope="col" />
          </tr>
        </thead>
        <tbody>
          {items.length === 0 ? (
            <tr>
              <td colSpan={7}><span className="table-empty">Chưa có uỷ quyền nào.</span></td>
            </tr>
          ) : null}
          {items.map((item) => {
            const editable = item.status === "active" && item.state !== "expired" && (item.delegator.id === me || canManage);
            return (
              <tr key={item.id}>
                <td>
                  {item.delegator.fullName} {item.delegator.id === me ? <small>(tôi)</small> : null}
                </td>
                <td>
                  {item.delegate.fullName} {item.delegate.id === me ? <small>(tôi)</small> : null}
                </td>
                <td>
                  {formatDate(item.fromDate)} – {formatDate(item.toDate)}
                </td>
                <td>{item.requestTypeLabels.length > 0 ? item.requestTypeLabels.join(", ") : "Tất cả"}</td>
                <td>
                  <span className={`delegation-state delegation-state--${item.state}`}>{DELEGATION_STATE_LABEL[item.state]}</span>
                </td>
                <td>{item.note ?? ""}</td>
                <td>
                  {editable && item.state === "in_effect" ? (
                    <button className="secondary-button" type="button" disabled={working} onClick={() => run(() => endDelegationAction(item.id))}>
                      Kết thúc
                    </button>
                  ) : null}
                  {editable && item.state === "upcoming" ? (
                    <button className="secondary-button" type="button" disabled={working} onClick={() => run(() => cancelDelegationAction(item.id))}>
                      Huỷ
                    </button>
                  ) : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
    </main>
  );
}
