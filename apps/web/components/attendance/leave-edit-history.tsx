"use client";

import { useEffect, useRef, useState } from "react";
import { ModalDialog } from "@/components/ui/primitives";
import { Clock, ListBullets, PencilSimple } from "@/lib/icons";
import { getLeaveEditHistoryAction } from "@/lib/leave-report-actions";
import { LEAVE_CATEGORIES, type LeaveEdit } from "@/lib/leave-report-format";
import css from "./leave-edit-history.module.css";

const timestamp = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function EditDetail({
  item,
  name,
  close,
}: {
  item: LeaveEdit;
  name: string;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <ModalDialog
      ref={ref}
      className={css.detail}
      title="Chi tiết"
      onCloseRequest={close}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        close();
      }}
    >
      <div className={css.body}>
        <dl>
          <dt>Tác vụ</dt>
          <dd>Sửa phép</dd>
          <dt>Đối tượng</dt>
          <dd>Bảng tổng hợp phép</dd>
          <dt>Người tạo</dt>
          <dd>{item.actor}</dd>
          <dt>Ngày tạo</dt>
          <dd>{timestamp.format(new Date(item.createdAt))}</dd>
          <dt>Nội dung</dt>
          <dd>Nhân sự: {name}</dd>
        </dl>
        <table>
          <thead>
            <tr>
              <th>Tên trường</th>
              <th>Giá trị cũ</th>
              <th>Giá trị mới</th>
            </tr>
          </thead>
          <tbody>
            {item.changes.map((change, index) => (
              <tr key={index}>
                <td>
                  {
                    LEAVE_CATEGORIES.find((c) => c.value === change.category)
                      ?.label
                  }{" "}
                  {change.date.split("-").reverse().join("/")} -{" "}
                  {change.field === "note" ? "Ghi chú" : "Số lượng"}
                </td>
                <td>{change.before ?? "--"}</td>
                <td>{change.after ?? "--"}</td>
              </tr>
            ))}
            {!item.changes.length && (
              <tr>
                <td colSpan={3}>Không có giá trị thay đổi</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </ModalDialog>
  );
}

export function LeaveEditHistory({
  employee,
  close,
}: {
  employee: { id: string; code: string; fullName: string };
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [detail, setDetail] = useState<LeaveEdit>();
  const [page, setPage] = useState(1);
  const [result, setResult] =
    useState<Awaited<ReturnType<typeof getLeaveEditHistoryAction>>>();
  const name = employee.code + " - " + employee.fullName;
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  useEffect(() => {
    let active = true;
    void getLeaveEditHistoryAction(employee.id, page)
      .then((data) => {
        if (active) setResult(data);
      })
      .catch(() => {
        if (active)
          setResult({ ok: false, error: "Không tải được lịch sử sửa phép." });
      });
    return () => {
      active = false;
    };
  }, [employee.id, page]);
  const go = (value: number) => {
    setResult(undefined);
    setPage(value);
  };
  return (
    <ModalDialog
      ref={ref}
      title={"Lịch sử hoạt động: " + employee.fullName}
      className={css.drawer}
      onCloseRequest={close}
      onCancel={close}
    >
      <div className={css.body}>
        {!result ? (
          <p role="status">Đang tải…</p>
        ) : !result.ok ? (
          <p role="alert">{result.error}</p>
        ) : (
          <>
            {!result.data.items.length && <p>Chưa có lịch sử sửa phép.</p>}
            {result.data.items.map((item) => (
              <article key={item.id} className={css.item}>
                <PencilSimple size={16} />
                <div>
                  <strong>{item.actor}</strong> đã sửa phép
                  <time dateTime={item.createdAt}>
                    <Clock size={13} />{" "}
                    {timestamp.format(new Date(item.createdAt))}
                  </time>
                  Nhân sự: {name}
                </div>
                <button
                  type="button"
                  title="Chi tiết"
                  aria-label="Chi tiết"
                  onClick={() => setDetail(item)}
                >
                  <ListBullets size={17} />
                </button>
              </article>
            ))}
            {(page > 1 || result.data.hasMore) && (
              <nav aria-label="Trang lịch sử">
                <button
                  type="button"
                  disabled={page === 1}
                  onClick={() => go(page - 1)}
                >
                  Trước
                </button>
                Trang {page}
                <button
                  type="button"
                  disabled={!result.data.hasMore}
                  onClick={() => go(page + 1)}
                >
                  Sau
                </button>
              </nav>
            )}
          </>
        )}
      </div>
      {detail && (
        <EditDetail
          item={detail}
          name={name}
          close={() => setDetail(undefined)}
        />
      )}
    </ModalDialog>
  );
}
