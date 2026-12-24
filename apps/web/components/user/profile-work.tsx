"use client";
import { useState, useRef, useEffect } from "react";
import { FunnelSimple, Columns } from "@/lib/icons";
import { FormDatePicker } from "@/components/ui/form-controls";
import { ModalDialog } from "@/components/ui/primitives";
import type { WorkHistoryEntry } from "@/lib/work-history";
import { WORK_HISTORY_KIND_LABEL } from "@/lib/work-history";
import { WorkHistoryTimeline } from "./work-history-timeline";
import { WorkSalaryTabsPanel } from "./salary-history-panel";
import type { SalaryHistory, SalaryComponent } from "@/lib/salary-profiles";
import css from "./profile-detail.module.css";
import table from "./imported-history.module.css";

type ContractRow = {
  id: string;
  href?: string;
  creator: string;
  name: string;
  department: string;
  status: string;
  signedAt: string;
  effectiveFrom: string;
  effectiveTo: string;
  createdAt: string;
};
export function ProfileContracts({ rows }: { rows: ContractRow[] }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [copied, setCopied] = useState("");
  const all = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (all.current) all.current.indeterminate = selected.length > 0 && selected.length < rows.length;
  }, [selected, rows]);
  function change(ids: string[]) {
    setSelected(ids);
    setCopied("");
  }
  return (
    <>
      {selected.length > 0 && (
        <div className={css.footer}>
          Đã chọn {selected.length}
          <button
            type="button"
            className="secondary-button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(selected.join("\n"));
                setCopied("Đã sao chép");
              } catch {
                setCopied("Không thể sao chép. Kiểm tra quyền trình duyệt.");
              }
            }}
          >
            Sao chép mã HĐ
          </button>
          <span role="status">{copied}</span>
        </div>
      )}
      <div className="profile-contract-table-shell">
        <table className="profile-contract-table">
          <thead>
            <tr>
              <th>
                <input
                  ref={all}
                  type="checkbox"
                  aria-label="Chọn tất cả hợp đồng"
                  checked={selected.length === rows.length}
                  onChange={(e) => change(e.target.checked ? rows.map((r) => r.id) : [])}
                />
              </th>
              {[
                "Người tạo",
                "Mã HĐ",
                "Tên hợp đồng",
                "Phòng ban",
                "Tình trạng",
                "Ngày ký",
                "Hiệu lực từ ngày",
                "Đến ngày",
                "Ngày tạo",
              ].map((label) => (
                <th scope="col" key={label}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <input
                    type="checkbox"
                    aria-label={"Chọn hợp đồng " + r.id}
                    checked={selected.includes(r.id)}
                    onChange={(e) =>
                      change(e.target.checked ? [...selected, r.id] : selected.filter((id) => id !== r.id))
                    }
                  />
                </td>
                <td>
                  {r.creator === "--" ? (
                    "--"
                  ) : (
                    <span className="request-avatar" title={r.creator} aria-label={r.creator}>
                      {r.creator
                        .split(" ")
                        .slice(-2)
                        .map((s) => s[0])
                        .join("")
                        .toUpperCase()}
                    </span>
                  )}
                </td>
                <td>{r.href ? <a href={r.href}>{r.id}</a> : r.id}</td>
                <td>{r.href ? <a href={r.href}>{r.name}</a> : r.name}</td>
                <td>{r.department}</td>
                <td>
                  <span className={r.status === "Đang hiệu lực" ? "profile-status-pill" : ""}>{r.status}</span>
                </td>
                <td>{r.signedAt}</td>
                <td>{r.effectiveFrom}</td>
                <td>{r.effectiveTo}</td>
                <td>{r.createdAt}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
const sourceLabels = {
  contract: "Hợp đồng",
  decision: "Quyết định",
  manual: "Thủ công",
  salary_profile: "Lương",
  profile: "Hồ sơ",
  appendix: "Phụ lục",
};
const source = (e: WorkHistoryEntry) => (e.id.startsWith("import-") ? "Hồ sơ nhập" : sourceLabels[e.sourceType]);
const status = (e: WorkHistoryEntry) => (e.id.startsWith("import-") ? e.title : WORK_HISTORY_KIND_LABEL[e.kind]);
const initial = { from: "", to: "", sources: [] as string[], statuses: [] as string[] };
export function ProfileTimeline({
  entries,
  employeeId,
  error,
  salary,
}: {
  entries: WorkHistoryEntry[];
  employeeId: string;
  error?: string;
  salary?: { history: SalaryHistory | null; components: SalaryComponent[]; error?: string };
}) {
  const [filter, setFilter] = useState(initial);
  const dialog = useRef<HTMLDialogElement>(null);
  const [version, reset] = useState(0);
  const [message, setMessage] = useState("");
  const filtered = entries.filter((e) => {
    const day = e.effectiveDate.slice(0, 10);
    return (
      (!filter.from || day >= filter.from) &&
      (!filter.to || day <= filter.to) &&
      (!filter.sources.length || filter.sources.includes(source(e))) &&
      (!filter.statuses.length || filter.statuses.includes(status(e)))
    );
  });
  const close = () => {
    dialog.current?.close();
    setMessage("");
    reset((n) => n + 1);
  };
  return (
    <>
      <WorkSalaryTabsPanel
        employeeId={employeeId}
        salary={salary?.history ?? null}
        components={salary?.components ?? []}
        salaryError={salary?.error}
        workActions={
          <button
            type="button"
            className="icon-button"
            aria-label="Lọc quá trình làm việc"
            aria-pressed={filter !== initial}
            onClick={() => dialog.current?.showModal()}
          >
            <FunnelSimple size={16} />
          </button>
        }
        workTimeline={
          <>
            {filter !== initial && (
              <div className={css.footer}>
                {filtered.length}/{entries.length} sự kiện
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => {
                    setFilter(initial);
                    close();
                  }}
                >
                  Bỏ lọc
                </button>
              </div>
            )}
            <WorkHistoryTimeline entries={filtered} error={error} />
          </>
        }
      />
      <ModalDialog
        title="Lọc quá trình làm việc"
        ref={dialog}
        onCloseRequest={close}
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
      >
        <form
          key={version}
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const from = String(data.get("from") || ""),
              to = String(data.get("to") || "");
            if (from && to && from > to) {
              setMessage("Tới ngày phải từ ngày bắt đầu trở đi.");
              return;
            }
            const sources = data.getAll("sources").map(String),
              statuses = data.getAll("statuses").map(String);
            setFilter(from || to || sources.length || statuses.length ? { from, to, sources, statuses } : initial);
            close();
          }}
        >
          <div className={css.grid}>
            <label>
              Từ ngày
              <FormDatePicker placeholder="Chọn ngày" name="from" defaultValue={filter.from} />
            </label>
            <label>
              Tới ngày
              <FormDatePicker placeholder="Chọn ngày" name="to" defaultValue={filter.to} />
            </label>
            {(["sources", "statuses"] as const).map((k) => (
              <fieldset className={css.choices} key={k}>
                <legend>{k === "sources" ? "Nguồn từ" : "Trạng thái"}</legend>
                {[...new Set(entries.map(k === "sources" ? source : status))].map((label) => (
                  <label key={label}>
                    <input type="checkbox" name={k} defaultChecked={filter[k].includes(label)} value={label} />
                    {label}
                  </label>
                ))}
              </fieldset>
            ))}
          </div>
          {message && <p role="alert">{message}</p>}
          <div className={css.footer}>
            <button className="primary-button">Cập nhật</button>
            <button className="secondary-button" type="button" onClick={close}>
              Hủy bỏ
            </button>
          </div>
        </form>
      </ModalDialog>
    </>
  );
}

export function InsuranceColumns({ rows }: { rows: string[][] }) {
  const labels = ["Từ tháng", "Lý do", "Mức đóng BH (đ)"];
  const [visible, setVisible] = useState(labels);
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <div className={css.tools}>
        <button
          className="icon-button"
          type="button"
          aria-label="Tùy chọn cột mức đóng"
          onClick={() => dialog.current?.showModal()}
        >
          <Columns size={16} />
        </button>
      </div>
      <ModalDialog title="Tùy chọn cột mức đóng" ref={dialog} onCloseRequest={() => dialog.current?.close()}>
        <div className={css.choices}>
          {labels.map((label) => (
            <label key={label}>
              <input
                type="checkbox"
                checked={visible.includes(label)}
                disabled={visible.length === 1 && visible.includes(label)}
                onChange={(e) =>
                  setVisible(e.target.checked ? [...visible, label] : visible.filter((x) => x !== label))
                }
              />
              {label}
            </label>
          ))}
        </div>
      </ModalDialog>
      <div className={table.scroll}>
        <table className={table.table}>
          <thead>
            <tr>{labels.map((label) => visible.includes(label) && <th key={label}>{label}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>{row.map((value, j) => visible.includes(labels[j]) && <td key={j}>{value}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
