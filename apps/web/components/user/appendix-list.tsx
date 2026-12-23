"use client";
import { useState, useEffect, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ModalDialog } from "@/components/ui/primitives";
import { appendixHref, appendixStatus } from "@/lib/appendix-detail";
import { CONTRACT_STATUS_LABEL, CONTRACT_STATUS_TONE, type ContractAppendix } from "@/lib/contracts";
import { deleteAppendixAction } from "@/lib/contract-actions";
import { formatDay } from "@/lib/employee-records";
import { PencilSimple, Trash, CaretDown, Certificate } from "@/lib/icons";
import { AppendixDialog, type AppendixProps } from "./appendix-editor";
import { AppendixTerminationDialog } from "./appendix-termination";
import { AppendixTemplates } from "./appendix-templates";
import { UploadSimple, ArchiveRestore } from "@/lib/icons";
import ui from "./appendix.module.css";

const labels = [
  "Người tạo",
  "Mã HĐ",
  "Tên hợp đồng",
  "Phòng ban",
  "Tình trạng",
  "Ngày ký",
  "Hiệu lực từ ngày",
  "Đến ngày",
  "Ngày tạo"
];
type Action = "terminate" | "edit" | "delete";
const copyUrl = (contractId: string, id: string) =>
  "/apps/personnel-contract-appendix/add?ID=" +
  encodeURIComponent(id) +
  "&parent=" +
  encodeURIComponent(contractId) +
  "&app_ctx=list";
type Row = AppendixProps & { item: ContractAppendix };

function Confirmation({ contract, item, close, detail }: { close: () => void; detail: boolean } & Row) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, run] = useTransition();
  const [error, fail] = useState("");
  const router = useRouter();
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  function remove() {
    run(async () => {
      const res = await deleteAppendixAction(item.id);
      if (!res.ok) return fail(res.error);
      if (detail) router.replace(("/apps/personnel-contract-contract/view?ID=" + contract.id) as import("next").Route);
      router.refresh();
      close();
    });
  }
  return (
    <ModalDialog
      className={ui.confirm}
      title="Xác nhận"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      onCloseRequest={() => {
        if (!busy) close();
      }}
    >
      <p>Bạn có chắc muốn xóa bản ghi này?</p>
      <p>{item.code}</p>
      {error && (
        <p role="alert" className={ui.error}>
          {error}
        </p>
      )}
      <footer className={ui.footer}>
        <button type="button" className="secondary-button" disabled={busy} onClick={close}>
          Hủy bỏ
        </button>
        <button type="button" className="primary-button" disabled={busy} onClick={remove}>
          Đồng ý
        </button>
      </footer>
    </ModalDialog>
  );
}
function Operation({
  action,
  close,
  detail = false,
  ...props
}: Row & { action: Action; close: () => void; detail?: boolean }) {
  if (!props.contract.permissions.canManage || props.contract.storedStatus !== "active") return null;
  if (action === "terminate")
    return <AppendixTerminationDialog parentId={props.contract.id} item={props.item} close={close} />;
  return action === "delete" ? (
    <Confirmation {...props} close={close} detail={detail} />
  ) : (
    <AppendixDialog {...props} onClose={close} />
  );
}
export function AppendixActions(props: Row) {
  const { contract, item } = props;
  const [action, set] = useState<Action | null>(null);
  const manage = contract.permissions.canManage && contract.storedStatus === "active";
  return (
    <div className="admin-group-detail-actions personnel-contract-detail-actions">
      <button className="admin-account-action-button" disabled title="Chưa kết nối nhà cung cấp ký số">
        <Certificate size={16} />
        Ký số
      </button>
      <button className="admin-account-action-button" disabled={!manage} onClick={() => set("terminate")}>
        <ArchiveRestore size={16} />
        Thanh lý
      </button>
      <AppendixTemplates {...props} />
      <button
        className="admin-account-action-button"
        disabled={!contract.permissions.canManage}
        onClick={() => document.querySelector<HTMLInputElement>('.contract-files-panel input[type="file"]')?.click()}
      >
        <UploadSimple size={16} />
        Tải lên
      </button>
      <button className="admin-account-action-button" disabled={!manage} onClick={() => set("edit")}>
        <PencilSimple size={16} />
        Sửa
      </button>
      {manage && (
        <>
          <details className={ui.other}>
            <summary aria-label="Thao tác khác">
              <CaretDown size={16} />
            </summary>
            <div className={ui.menu}>
              <a className="admin-account-action-button" href={copyUrl(contract.id, item.id)}>
                Nhân bản
              </a>
              <button
                className="admin-account-action-button"
                disabled={item.hasSalary}
                title={item.hasSalary ? "Phụ lục đã đổi lương được giữ trong lịch sử" : undefined}
                onClick={() => set("delete")}
              >
                <Trash size={16} />
                Xóa
              </button>
            </div>
          </details>
          {action && <Operation {...props} action={action} close={() => set(null)} detail />}
        </>
      )}
    </div>
  );
}

export function ContractAppendicesTable(props: AppendixProps) {
  const { contract } = props;
  const manage = contract.permissions.canManage && contract.storedStatus === "active";
  const [menu, show] = useState<{ item: ContractAppendix; x: number; y: number } | null>(null);
  const [operation, open] = useState<{ item: ContractAppendix; action: Action } | null>(null);
  const [selected, select] = useState<string[]>([]);
  const [hidden, hide] = useState<number[]>([]);
  const [sort, order] = useState({ index: 8, direction: -1 });
  const ref = useRef<HTMLDivElement>(null);
  const columns = labels.map((_, i) => i).filter((i) => !hidden.includes(i));
  const rows = contract.appendices
    .map((item) => {
      const status = appendixStatus(contract, item);
      const fields = [
        item.creatorName ?? "—",
        item.code,
        contract.contractType.name,
        item.changes.department?.name ?? contract.department?.name ?? "--",
        CONTRACT_STATUS_LABEL[status],
        item.signedDate,
        item.effectiveFrom,
        item.effectiveTo,
        item.createdAt
      ];
      return { item, status, fields };
    })
    .sort((a, b) => sort.direction * (a.fields[sort.index] ?? "").localeCompare(b.fields[sort.index] ?? "", "vi"));
  const current = selected.length === 1 ? rows.find((r) => r.item.id === selected[0])?.item : null;
  useEffect(() => {
    if (!menu) return;
    const dismiss = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) show(null);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") show(null);
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    document.addEventListener("scroll", dismiss, true);
    ref.current?.querySelector<HTMLElement>("a,button")?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
      document.removeEventListener("scroll", dismiss, true);
    };
  }, [menu]);
  const popup = (item: ContractAppendix, x: number, y: number) =>
    show({
      item,
      x: Math.max(4, Math.min(x, window.innerWidth - 222)),
      y: Math.max(4, Math.min(y, window.innerHeight - 288))
    });
  const actions = (item: ContractAppendix, nested = false) => (
    <>
      <a href={appendixHref(contract.id, item.id)}>Chi tiết</a>
      <button
        disabled={!manage}
        onClick={() => {
          show(null);
          open({ action: "terminate", item });
        }}
      >
        Thanh lý hợp đồng
      </button>
      {nested && <hr />}
      <AppendixTemplates {...props} item={item} nested={nested} />
      {manage && (
        <>
          <button
            onClick={() => {
              show(null);
              open({ action: "edit", item });
            }}
          >
            Sửa
          </button>
          <button
            disabled={item.hasSalary}
            title={item.hasSalary ? "Phụ lục đã đổi lương được giữ trong lịch sử" : undefined}
            onClick={() => {
              show(null);
              open({ action: "delete", item });
            }}
          >
            Xóa
          </button>
          <a href={copyUrl(contract.id, item.id)}>Nhân bản</a>
        </>
      )}
    </>
  );
  return (
    <div className={ui.list}>
      <div className={ui.tools}>
        <details>
          <summary title="Cài đặt danh sách" aria-label="Cài đặt danh sách">
            <span aria-hidden="true">☷</span>
          </summary>
          <div className={ui.menu}>
            {labels.map((s, i) => (
              <label key={s}>
                <input
                  type="checkbox"
                  checked={!hidden.includes(i)}
                  disabled={i === 1}
                  onChange={() => hide(hidden.includes(i) ? hidden.filter((h) => h !== i) : [...hidden, i])}
                />
                {s}
              </label>
            ))}
          </div>
        </details>
        {selected.length > 0 && <span>Đã chọn {selected.length}</span>}
        {current && actions(current)}
      </div>
      <div className={ui.scroll} tabIndex={0} aria-label="Danh sách phụ lục">
        <table>
          <colgroup>
            <col style={{ width: 50 }} />
            {columns.map((i) => (
              <col key={i} style={{ width: [83, 283, 136, 226, 125, 75, 116, 101, 101][i] }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th>
                <input
                  type="checkbox"
                  aria-label="Chọn tất cả phụ lục"
                  checked={selected.length === rows.length}
                  onChange={(e) => select(e.target.checked ? rows.map((r) => r.item.id) : [])}
                />
              </th>
              {columns.map((i) => (
                <th
                  key={i}
                  aria-sort={sort.index === i ? (sort.direction === 1 ? "ascending" : "descending") : undefined}
                >
                  <button onClick={() => order({ index: i, direction: sort.index === i ? -sort.direction : 1 })}>
                    {labels[i]}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ item, fields, status }) => (
              <tr
                key={item.id}
                onContextMenu={(e) => {
                  e.preventDefault();
                  popup(item, e.clientX, e.clientY);
                }}
              >
                <td>
                  <input
                    type="checkbox"
                    aria-label={"Chọn " + item.code}
                    checked={selected.includes(item.id)}
                    onChange={(e) =>
                      select(e.target.checked ? [...selected, item.id] : selected.filter((id) => id !== item.id))
                    }
                  />
                </td>
                {columns.map((i) => (
                  <td key={i}>
                    {i === 0 ? (
                      <span className={ui.avatar} title={fields[0] ?? ""}>
                        {fields[0]?.trim().split(" ").at(-1)?.[0]}
                      </span>
                    ) : i === 1 ? (
                      <>
                        <a href={appendixHref(contract.id, item.id)}>{item.code}</a>
                        <button
                          className={ui.more}
                          aria-label={"Thao tác " + item.code}
                          onClick={(e) => {
                            const r = e.currentTarget.getBoundingClientRect();
                            popup(item, r.left, r.bottom);
                          }}
                        >
                          <CaretDown size={14} />
                        </button>
                      </>
                    ) : i === 4 ? (
                      <span className={"personnel-contract-status " + CONTRACT_STATUS_TONE[status]}>{fields[i]}</span>
                    ) : i >= 5 ? (
                      fields[i] ? (
                        formatDay(fields[i].slice(0, 10))
                      ) : (
                        "--"
                      )
                    ) : (
                      fields[i]
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {menu && (
        <div ref={ref} className={ui.menu} style={{ position: "fixed", top: menu.y, left: menu.x }}>
          {actions(menu.item, true)}
        </div>
      )}
      {operation && <Operation {...props} {...operation} close={() => open(null)} />}
    </div>
  );
}
