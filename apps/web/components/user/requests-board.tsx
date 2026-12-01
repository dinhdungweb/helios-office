"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { bulkApprovalAction } from "@/lib/request-actions";
import { FormCheckbox } from "@/components/ui/form-controls";
import { Button, FormField, FormTextarea, ToolbarActions } from "@/components/ui/primitives";
import { Badge } from "@/components/ui/badge";
import { CaretDown, CaretLeft, CaretRight, SlidersHorizontal } from "@/lib/icons";
import {
  REQUEST_TYPE_OPTIONS,
  REQUEST_BOX_LABEL,
  REQUEST_STATUS_LABEL,
  REQUEST_STATUS_TONE,
  formatDate,
  initials,
  requestRange,
  type RequestBox,
  type RequestList,
  type RequestStatus
} from "@/lib/request-format";

export type RequestsBoardProps = {
  box: RequestBox;
  boxes: RequestBox[];
  companyYear: number;
  tabs: { box: RequestBox; label: string; status?: RequestStatus; total: number | null }[];
  list: RequestList | null;
  error?: string;
  filters: { status?: string; type?: string; q?: string; createdYear?: number };
  moduleTabs?: ReactNode;
};

const STATUS_FILTERS: Array<RequestStatus | ""> = ["", "pending", "approved", "rejected", "returned", "cancelled", "draft"];
// Every request type the API accepts as a filter (REQUEST_TYPES), not only leave.
const TYPE_FILTERS = [{ value: "", label: "Mọi loại đơn" }, ...REQUEST_TYPE_OPTIONS.map((item) => ({ value: item.type, label: item.label }))];

function href(box: RequestBox, filters: RequestsBoardProps["filters"], page = 1) {
  const query = new URLSearchParams({ box });
  if (filters.status) query.set("status", filters.status);
  if (filters.type) query.set("type", filters.type);
  if (filters.q) query.set("q", filters.q);
  if (filters.createdYear !== undefined) query.set("year", String(filters.createdYear));
  if (page > 1) query.set("page", String(page));
  return `/user/requests?${query}` as Route;
}

export function StatusBadge({ status }: { status: RequestStatus }) {
  return (
    <Badge className={`request-badge request-badge--${status}`} tone={REQUEST_STATUS_TONE[status]}>
      {REQUEST_STATUS_LABEL[status]}
    </Badge>
  );
}

// LV-24 + LV-03 + AP-14: the request list by box (mine, to approve, processed, following, all for HR).
export function RequestsBoard({ box, boxes, companyYear, tabs, list, error, filters, moduleTabs }: RequestsBoardProps) {
  const router = useRouter();
  const quickFiltersRef = useRef<HTMLDetailsElement>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const items = list?.items ?? [];
  const [selected, setSelected] = useState<string[]>([]);
  const [confirmBulk, setConfirmBulk] = useState<"approve" | "reject" | null>(null);
  const [bulkReason, setBulkReason] = useState("");
  const [bulkResult, setBulkResult] = useState<{ text: string; errors: string[] } | null>(null);
  const [working, startWorking] = useTransition();
  const showBulk = box === "to_approve";
  const eligibleRows = items.filter((row) => row.myStepId);
  const selectedRows = eligibleRows.filter((row) => selected.includes(row.id));
  const allSelected = eligibleRows.length > 0 && selectedRows.length === eligibleRows.length;
  const clearBulk = () => {
    setConfirmBulk(null);
    setBulkReason("");
  };
  const runBulk = (action: "approve" | "reject") => {
    setBulkResult(null);
    startWorking(async () => {
      const result = await bulkApprovalAction(action, selectedRows.map((row) => ({ stepId: row.myStepId!, version: row.version })), bulkReason.trim() || undefined);
      if (!result.ok) {
        setBulkResult({ text: result.error, errors: [] });
        return;
      }
      const errors = result.data.flatMap((item) => item.ok ? [] : [
        (selectedRows.find((row) => row.myStepId === item.stepId)?.code ?? item.stepId) + ": " + item.reason
      ]);
      setSelected([]);
      clearBulk();
      setBulkResult({ text: "Đã xử lý " + (result.data.length - errors.length) + "/" + result.data.length + " đơn.", errors });
      router.refresh();
    });
  };
  const showRequester = box !== "mine";
  const open = (id: string) => router.push(`/user/requests/detail?id=${id}` as Route);
  const first = list && list.total > 0 ? (list.page - 1) * list.limit + 1 : 0;
  const last = list ? Math.min(list.total, list.page * list.limit) : 0;
  const primaryStatuses = ["pending", "approved", "rejected"] as const;
  const extraBoxes = boxes.filter((item) => item === "processed" || item === "following");
  const statuses = STATUS_FILTERS.filter((status) =>
    (status !== "draft" || box === "mine" || filters.status === "draft") &&
    (box !== "all" || !primaryStatuses.some((primary) => primary === status))
  );
  const extraStatus = statuses.find((status) => status === filters.status) ?? "";
  const latestYear = Math.min(2100, Math.max(companyYear, filters.createdYear ?? companyYear));
  const years = Array.from({ length: latestYear - 1999 }, (_, index) => latestYear - index);

  return (
    <main className="requests-board-page" aria-label="Danh sách đơn từ">
      <header className="requests-tabs requests-inbox-tabs">
        {moduleTabs}
        <nav className="requests-tab-list" aria-label="Hộp đơn và trạng thái">
          {tabs.map((view) => {
            const active = view.box === box && (box !== "all" || view.status === filters.status);
            return (
              <Link
                aria-current={active ? "page" : undefined}
                className={active ? "is-active" : undefined}
                href={href(view.box, { ...filters, status: view.status })}
                key={view.status ?? view.box}
              >
                {view.label}
                {view.total !== null ? <span className="requests-tab-count">({view.total > 999 ? "999+" : view.total})</span> : null}
              </Link>
            );
          })}
        </nav>
      </header>

      <section className="requests-toolbar" aria-label="Công cụ danh sách">
        <div className="requests-toolbar-left">
          <button
            aria-controls="requests-quick-filters"
            aria-expanded={filtersOpen}
            aria-label="Bộ lọc danh sách đơn từ"
            className={filters.type || extraStatus ? "admin-user-filter-trigger is-active" : "admin-user-filter-trigger"}
            onClick={() => {
              if (quickFiltersRef.current) quickFiltersRef.current.open = !quickFiltersRef.current.open;
            }}
            type="button"
          >
            <SlidersHorizontal size={16} aria-hidden="true" />
          </button>
          <span>{list ? (list.total > 0 ? `Hiển thị ${first} - ${last} / ${list.total} bản ghi` : "Không có đơn nào") : ""}</span>
        </div>
        <div className="requests-toolbar-right">
          <select
            aria-label="Lọc theo năm tạo"
            value={filters.createdYear ?? ""}
            onChange={(event) => router.push(href(box, { ...filters, createdYear: Number(event.target.value) || undefined }))}
          >
            <option value="">Mọi năm tạo</option>
            {years.map((year) => <option key={year} value={year}>{year}</option>)}
          </select>
          <details className="request-quick-filters" id="requests-quick-filters" ref={quickFiltersRef} onToggle={(event) => setFiltersOpen(event.currentTarget.open)}>
            <summary>Lọc nhanh <CaretDown size={14} aria-hidden="true" /></summary>
            <div className="request-quick-filters-panel">
              <FormField label="Loại đơn">
                <select aria-label="Lọc theo loại đơn" className="form-input" value={filters.type ?? ""} onChange={(event) => router.push(href(box, { ...filters, type: event.target.value || undefined }))}>
                  {TYPE_FILTERS.map((type) => (
                    <option key={type.value} value={type.value}>
                      {type.label}
                    </option>
                  ))}
                </select>
              </FormField>
              {box !== "to_approve" ? (
                <FormField label="Trạng thái">
                  <select aria-label="Lọc theo trạng thái" className="form-input" value={extraStatus} onChange={(event) => router.push(href(box, { ...filters, status: event.target.value || undefined }))}>
                    {statuses.map((status) => (
                      <option key={status} value={status}>
                        {status ? REQUEST_STATUS_LABEL[status] : box === "all" ? "Trạng thái khác" : "Mọi trạng thái"}
                      </option>
                    ))}
                  </select>
                </FormField>
              ) : null}
              {extraBoxes.length > 0 ? (
                <FormField label="Hộp đơn">
                  <select
                    aria-label="Hộp đơn khác"
                    className="form-input"
                    value={box === "processed" || box === "following" ? box : ""}
                    onChange={(event) => {
                      const nextBox = extraBoxes.find((item) => item === event.target.value);
                      if (nextBox) router.push(href(nextBox, { ...filters, status: undefined }));
                    }}
                  >
                    <option value="" disabled>Hộp đơn khác</option>
                    {extraBoxes.map((item) => <option key={item} value={item}>{REQUEST_BOX_LABEL[item]}</option>)}
                  </select>
                </FormField>
              ) : null}
            </div>
          </details>
        </div>
      </section>

      {error ? <p className="requests-error" role="alert">{error}</p> : null}

      {showBulk && selectedRows.length ? (
        <section className="requests-toolbar request-bulk-toolbar" aria-label="Xử lý các đơn đã chọn">
          <span role="status">Đã chọn {selectedRows.length} đơn</span>
          <ToolbarActions>
            <Button variant="text" disabled={working} onClick={() => { setSelected([]); clearBulk(); }}>Bỏ chọn</Button>
            <Button disabled={working} onClick={() => setConfirmBulk("reject")}>Từ chối đã chọn</Button>
            <Button variant="primary" disabled={working} onClick={() => setConfirmBulk("approve")}>Duyệt đã chọn</Button>
          </ToolbarActions>
        </section>
      ) : null}
      {showBulk && selectedRows.length && confirmBulk ? (
        <section className="request-reason-box" aria-label="Xác nhận xử lý hàng loạt">
          <strong>{confirmBulk === "approve" ? "Duyệt" : "Từ chối"} {selectedRows.length} đơn đã chọn?</strong>
          {confirmBulk === "reject" ? (
            <FormField label="Lý do từ chối">
              <FormTextarea maxLength={2000} value={bulkReason} disabled={working} onChange={(event) => setBulkReason(event.target.value)} />
            </FormField>
          ) : null}
          <ToolbarActions>
            <Button disabled={working} onClick={clearBulk}>Quay lại</Button>
            <Button variant="primary" isLoading={working} disabled={confirmBulk === "reject" && !bulkReason.trim()}
              onClick={() => runBulk(confirmBulk)}>Xác nhận {confirmBulk === "approve" ? "duyệt" : "từ chối"}</Button>
          </ToolbarActions>
        </section>
      ) : null}
      {showBulk && bulkResult ? (
        <div className="requests-error" role="status">
          {bulkResult.text}
          {bulkResult.errors.length ? <ul>{bulkResult.errors.map((message) => <li key={message}>{message}</li>)}</ul> : null}
        </div>
      ) : null}

      <section className="requests-table-shell" aria-labelledby="requests-table-title">
        <h2 className="sr-only" id="requests-table-title">
          {REQUEST_BOX_LABEL[box]}
        </h2>
        <table className="requests-table">
          <thead>
            <tr>
              {showBulk ? (
                <th scope="col">
                  <FormCheckbox label={<span className="sr-only">Chọn tất cả đơn trên trang</span>} checked={allSelected}
                    disabled={working || eligibleRows.length === 0}
                    onChange={() => {
                      setSelected(allSelected ? [] : eligibleRows.map((row) => row.id));
                      clearBulk();
                    }} />
                </th>
              ) : null}
              <th scope="col">Mã đơn</th>
              {showRequester ? <th scope="col">Người tạo</th> : null}
              <th scope="col">Trạng thái</th>
              <th scope="col">Bước duyệt</th>
              <th scope="col">Loại đơn</th>
              {showRequester ? <th scope="col">Phòng ban</th> : null}
              <th scope="col">Thời gian</th>
              <th scope="col">Ngày tạo</th>
            </tr>
          </thead>
          <tbody>
            {items.map((row) => (
              <tr
                className={`requests-table-row-link${row.myStepId ? " is-mine-to-approve" : ""}`}
                key={row.id}
                tabIndex={0}
                aria-label={`Mở ${row.title} ${row.code}`}
                onClick={() => open(row.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    open(row.id);
                  }
                }}
              >
                {showBulk ? (
                  <td onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
                    {row.myStepId ? <FormCheckbox
                      label={<span className="sr-only">Chọn đơn {row.code}</span>}
                      checked={selected.includes(row.id)}
                      disabled={working}
                      onChange={(event) => {
                        const checked = event.currentTarget.checked;
                        clearBulk();
                        setSelected((ids) => checked ? [...ids, row.id] : ids.filter((id) => id !== row.id));
                      }}
                    /> : null}
                  </td>
                ) : null}
                <td>
                  <Link className="request-table-link" href={`/user/requests/detail?id=${row.id}` as Route} onClick={(event) => event.stopPropagation()}>
                    {row.code}
                  </Link>
                </td>
                {showRequester ? (
                  <td>
                    <span className="request-person">
                      <span className="request-avatar">{initials(row.requester.fullName)}</span>
                      {row.requester.fullName}
                    </span>
                  </td>
                ) : null}
                <td>
                  <StatusBadge status={row.status} />
                  {row.needsAttention ? <span className="request-flag" title="Cần admin kiểm tra quy trình"> !</span> : null}
                </td>
                <td>
                  {row.currentStep ? (
                    <span className="request-step" title={row.currentStep.assignees.map((person) => person.fullName).join(", ")}>
                      {row.currentStep.name} · {row.currentStep.assignees.map((person) => person.fullName).join(", ")}
                    </span>
                  ) : (
                    ""
                  )}
                </td>
                <td>{row.title}</td>
                {showRequester ? <td>{row.requester.department?.name ?? ""}</td> : null}
                <td>{requestRange(row)}</td>
                <td>{formatDate(row.createdAt)}</td>
              </tr>
            ))}
            {items.length === 0 && !error ? (
              <tr>
                <td className="requests-empty" colSpan={(showRequester ? 8 : 6) + Number(showBulk)}>
                  {box === "to_approve" ? "Không có đơn nào đang chờ bạn duyệt." : "Chưa có đơn nào."}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </section>

      {list && list.pageCount > 1 ? (
        <nav className="requests-pagination" aria-label="Phân trang">
          {list.page > 1 ? (
            <Link href={href(box, filters, list.page - 1)} aria-label="Trang trước">
              <CaretLeft size={14} aria-hidden="true" />
            </Link>
          ) : null}
          <span>
            Trang {list.page} / {list.pageCount}
          </span>
          {list.page < list.pageCount ? (
            <Link href={href(box, filters, list.page + 1)} aria-label="Trang sau">
              <CaretRight size={14} aria-hidden="true" />
            </Link>
          ) : null}
        </nav>
      ) : null}
    </main>
  );
}
