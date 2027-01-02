"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { TemplateActionSubmenu } from "@/components/attendance/template-action-submenu";
import { PayrollRowMenu, usePayrollRowMenu } from "@/components/payroll/payroll-row-menu";
import { FormCheckbox } from "@/components/ui/form-controls";
import { Button, IconButton, ModalDialog, StateBlock } from "@/components/ui/primitives";
import { deleteCatalogItems, updateCatalogItem } from "@/lib/contract-catalog-actions";
import { catalogPay, catalogStatus, catalogTax, catalogTitles, filterCatalog } from "@/lib/contract-catalog-editor";
import { catalogSelection, type ContractCatalogItem, type ContractCatalogKind } from "@/lib/contract-catalogs";
import { Check, Copy, DotsThree, PencilSimple, PlusCircle, Trash, X } from "@/lib/icons";
import { ContractCatalogDialog, type CatalogEditor } from "./contract-catalog-dialog";
import { CatalogTransfer } from "./contract-catalog-transfer";
import { ContractColumns } from "./contract-columns";
import catalog from "./minimum-wage-regions.module.css";
import grade from "./salary-grade-settings-board.module.css";
import toolbar from "./salary-grade-io.module.css";
import css from "./contract-catalog.module.css";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";

type Props = { kind: ContractCatalogKind; items: ContractCatalogItem[]; query?: string; error?: string };
type Change =
  | { action: "delete"; items: ContractCatalogItem[] }
  | { action: "status"; item: ContractCatalogItem; next: ContractCatalogItem["status"] };

export function ContractCatalogBoard({ kind, items, query = "", error }: Props) {
  const router = useRouter();
  const title = catalogTitles[kind];
  const allowance = kind === "allowance";
  const menu = usePayrollRowMenu<ContractCatalogItem>();
  const target = menu.menu?.row;
  const confirm = useRef<HTMLDialogElement>(null);
  const [requested, setRequested] = useState<Change>();
  const [editor, setEditor] = useState<CatalogEditor>();
  const [checked, setChecked] = useState<string[]>([]);
  const [failure, setFailure] = useState("");
  const [message, setMessage] = useState("");
  const [pending, run] = useTransition();
  const visible = filterCatalog(items, query);
  const { selectedIds, removable, all } = catalogSelection(visible, checked);

  const edit = (draft: CatalogEditor) => {
    menu.close();
    setFailure("");
    setMessage("");
    setEditor(draft);
  };
  const request = (change: Change) => {
    menu.close();
    setRequested(change);
    confirm.current?.showModal();
  };
  const saved = (message: string) => {
    setEditor(undefined);
    setMessage(message);
    setChecked([]);
    router.refresh();
  };
  const apply = () => {
    if (!requested || pending) return;
    confirm.current?.close();
    setFailure("");
    setMessage("");
    run(async () => {
      try {
        const result = requested.action === "delete"
          ? await deleteCatalogItems(kind, requested.items.map(({ id, updatedAt }) => ({ id, updatedAt })))
          : await updateCatalogItem(kind, requested.item.id, { updatedAt: requested.item.updatedAt, status: requested.next });
        if (!result.ok) {
          setFailure(result.error);
          router.refresh();
          return;
        }
        saved(requested.action === "delete" ? "Xóa thành công." : "Cập nhật thành công.");
      } catch {
        setFailure("Chưa xác nhận được kết quả. Vui lòng kiểm tra lại danh mục.");
      }
    });
  };

  return <section className={catalog.panel + " " + css.panel} aria-label={title} aria-busy={pending}>
    <header className={catalog.toolbar + " " + toolbar.toolbar}>
      {removable.length
        ? <Button variant="text" disabled={pending} onClick={() => request({ action: "delete", items: removable })}>
          <Trash size={16}/>Xóa
        </Button>
        : <nav className={catalog.tabs} aria-label={title}><span className={catalog.tab} aria-current="page">{title}</span></nav>}
      <ToolbarMenu className={toolbar.actions}>
        <Button variant="text" disabled={pending || !!error} onClick={() => edit({})}><PlusCircle size={16}/>Tạo mới</Button>
        <CatalogTransfer kind={kind}/>
      </ToolbarMenu>
    </header>
    {failure && <p role="alert" className="export-status is-error">{failure}
      <IconButton label="Đóng thông báo lỗi" onClick={() => setFailure("")}><X size={14}/></IconButton>
    </p>}
    {error ? <StateBlock title={"Chưa tải được danh mục " + title.toLocaleLowerCase("vi")} tone="error">{error}</StateBlock>
      : <>
        {message && <p role="status" className="export-status">{message}
          <IconButton label="Đóng thông báo" onClick={() => setMessage("")}><X size={14}/></IconButton>
        </p>}
        <div tabIndex={0} className={css.tableWrap} aria-label={"Danh sách " + title.toLocaleLowerCase("vi")}>
          <table className={css.table} data-kind={kind}>
            <ContractColumns kind={kind}/>
            <thead><tr>
              <th scope="col">
                <FormCheckbox label={<span className="sr-only">Chọn tất cả</span>} checked={all}
                  disabled={pending || !visible.length} onChange={() => setChecked(all ? [] : visible.map(item => item.id))}/>
              </th>
              <th scope="col">{allowance ? "Tên phụ cấp" : "Mã hình thức lương"}</th>
              <th scope="col">{allowance ? "Chịu thuế" : "Tên hình thức lương"}</th>
              <th scope="col">{allowance ? "Số tiền / Đơn vị" : "Số tiền"}</th>
              <th scope="col">Trạng thái</th>
            </tr></thead>
            <tbody>
              {!visible.length && <tr><td colSpan={5} className={css.empty}><span className="table-empty">Không tìm thấy kết quả nào</span></td></tr>}
              {visible.map(item => {
                const amount = catalogPay(item);
                return <tr key={item.id} aria-selected={selectedIds.has(item.id)}
                  onContextMenu={event => { if (!pending) menu.open(event, item, true); }}
                  onDoubleClick={event => {
                    if (!pending && !(event.target as HTMLElement).closest("button,label,input")) edit({ source: item });
                  }}>
                  <td><FormCheckbox label={<span className="sr-only">Chọn {item.name}</span>} checked={selectedIds.has(item.id)}
                    disabled={pending} onChange={() => setChecked(ids =>
                      ids.includes(item.id) ? ids.filter(id => id !== item.id) : [...ids, item.id])}/></td>
                  {!allowance && <td title={item.code}>{item.code}</td>}
                  <td title={item.name}><button type="button" className={grade.nameButton} disabled={pending}
                    onClick={() => edit({ source: item })}>{item.name}</button></td>
                  {allowance && <td data-empty={item.taxable == null}>{catalogTax(item.taxable)}</td>}
                  <td title={amount} data-empty={item.amount === null}>{amount}</td>
                  <td><span className={css.status} data-status={item.status}>{catalogStatus[item.status]}</span>
                    <IconButton className={css.more} label={"Thao tác " + item.name} disabled={pending}
                      onClick={event => menu.open(event, item, false)}><DotsThree size={18}/></IconButton></td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
      </>}

    <PayrollRowMenu controller={menu} label={"Thao tác " + title.toLocaleLowerCase("vi")}>
      {target && <>
        <TemplateActionSubmenu label="Trạng thái" Icon={Check}>
          {(["active", "archived"] as const).map(next => <button key={next} type="button"
            disabled={pending || target.status === next}
            onClick={() => request({ action: "status", item: target, next })}>
            {catalogStatus[next]}{target.status === next && <span><Check size={14}/></span>}
          </button>)}
        </TemplateActionSubmenu>
        <button type="button" onClick={() => edit({ source: target })}><PencilSimple size={16}/>Sửa</button>
        {!target.system && <button type="button" onClick={() => request({ action: "delete", items: [target] })}><Trash size={16}/>Xóa</button>}
        <button type="button" onClick={() => edit({ source: target, duplicate: true })}><Copy size={16}/>Nhân bản</button>
      </>}
    </PayrollRowMenu>
    <ModalDialog ref={confirm} title="Xác nhận" className={grade.confirm}
      onCloseRequest={() => confirm.current?.close()} onClose={() => setRequested(undefined)}>
      <div className="department-bulk-confirm-form">
        {requested?.action === "delete" ? <p>Bạn có chắc muốn xóa {requested.items.length > 1
          ? <><strong>{requested.items.length}</strong> bản ghi đã chọn</>
          : <strong>{requested.items[0].name}</strong>}?</p> : requested &&
          <p>Bạn chắc chắn muốn chuyển trạng thái sang <strong>{catalogStatus[requested.next]}</strong> ?</p>}
        <footer className="account-dialog-actions">
          <Button variant="primary" disabled={pending} onClick={apply}>Đồng ý</Button>
          <Button onClick={() => confirm.current?.close()}>Hủy bỏ</Button>
        </footer>
      </div>
    </ModalDialog>
    {editor && <ContractCatalogDialog {...editor} kind={kind} close={() => setEditor(undefined)}
      saved={() => saved("Cập nhật thành công.")}/>}
  </section>;
}
