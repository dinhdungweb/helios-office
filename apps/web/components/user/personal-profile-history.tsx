"use client";

import { useState, useEffect } from "react";
import { profileHistory, type ProfileHistory } from "@/lib/personal-profile-actions";
import css from "./personal-profile.module.css";

const status: Record<string, string> = {
  pending: "Chờ duyệt",
  approved: "Đã duyệt",
  rejected: "Từ chối",
  cancelled: "Đã hủy",
  withdrawn: "Đã rút",
  draft: "Nháp",
  returned: "Yêu cầu bổ sung",
};
const date = (s: string | null) =>
  s ? new Date(s).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "--";

export function PersonalProfileHistory({ pending }: { pending: boolean }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ProfileHistory>();
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setData(undefined);
    setError("");
    profileHistory(page, pending)
      .then((result) => {
        if (!active) return;
        if (result.error) setError(result.error);
        else setData(result.data);
      })
      .catch(() => {
        if (active) setError("Không tải được lịch sử.");
      });
    return () => {
      active = false;
    };
  }, [page, pending]);
  if (error)
    return (
      <p role="alert" className={css.empty}>
        {error}
      </p>
    );
  if (!data)
    return (
      <p role="status" className={css.empty}>
        Đang tải…
      </p>
    );
  const cols = pending
    ? ["Trường thay đổi", "Giá trị cũ", "Giá trị mới"]
    : [
        "Người tạo",
        "Tên nhân viên",
        "Ghi chú / Lý do",
        "Trạng thái",
        "Bước duyệt",
        "Người duyệt",
        "Ngày duyệt",
        "Ngày tạo",
      ];
  return (
    <section className={css.card}>
      <div className={css.scroll}>
        <table className={css.table}>
          <thead>
            <tr>
              {cols.map((label) => (
                <th key={label}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.items.map((row) => {
              const info = row.change;
              const url = "/user/requests/detail?id=" + encodeURIComponent(row.id);
              return (
                <tr key={row.id}>
                  {pending ? (
                    <>
                      <td>
                        <a href={url}>{info.label}</a>
                      </td>
                      <td>{info.before || "--"}</td>
                      <td>{info.proposed || "--"}</td>
                    </>
                  ) : (
                    <>
                      <td>
                        <a href={url}>{row.name}</a>
                      </td>
                      <td>{row.name}</td>
                      <td>
                        {info.label}
                        <small>{info.reason}</small>
                      </td>
                      <td>
                        <span data-active={row.status === "approved"} className={css.pill}>
                          {status[row.status] ?? "Đang xử lý"}
                        </span>
                      </td>
                      <td>{row.step ?? "--"}</td>
                      <td>{row.approvers.join(", ") || "--"}</td>
                      <td>{date(row.decidedAt)}</td>
                      <td>{date(row.createdAt)}</td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!data.items.length && <p className={css.empty}>Không tìm thấy kết quả nào</p>}
      {data.count > data.pageSize && (
        <div className={css.actions}>
          <button className="secondary-button" disabled={page === 1} onClick={() => setPage(page - 1)}>
            Trang trước
          </button>
          {page} / {Math.ceil(data.count / data.pageSize)}
          <button
            className="secondary-button"
            disabled={page * data.pageSize >= data.count}
            onClick={() => setPage(page + 1)}
          >
            Trang sau
          </button>
        </div>
      )}
    </section>
  );
}
