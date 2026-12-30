"use client";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { CollapseButton } from "./collapse-button";
import { ModalDialog } from "@/components/ui/primitives";
import { useFloatingMenu } from "@/components/ui/form-controls";
import { Eye, Info } from "@/lib/icons";
import { boardIndicators, type BoardIndicators } from "@/lib/personal-profile-actions";
import css from "./personal-profile.module.css";

type Board = { id: string; name: string };
export type OverviewData = {
  canReadAttendance?: boolean;
  performance: { early: number; onTime: number; late: number; unfinished: number };
  assets: { id: string; assignedAt: string; asset: { code: string; name: string } }[];
  courses: { id: string; status: string; course: { title: string; startDate: string; endDate?: string | null } }[];
  figures: {
    company: number | null;
    employee: number | null;
    assets: number | null;
    sales: number | null;
    roi: number | null;
    skills: { name: string; score: number }[];
  };
};
const fmt = (n: number) => n.toLocaleString("vi-VN", { maximumFractionDigits: 2 });
const date = (s: string) => s.slice(0, 10).split("-").reverse().join("/");

export function TrainingList({ courses }: { courses: OverviewData["courses"] }) {
  const status: Record<string, string> = {
    completed: "Hoàn thành",
    done: "Hoàn thành",
    passed: "Hoàn thành",
    failed: "Không hoàn thành",
    cancelled: "Đã hủy",
    enrolled: "Đã đăng ký",
    in_progress: "Đang học",
  };
  if (!courses.length) return <p className={css.empty}>Chưa có khóa đào tạo.</p>;
  return (
    <div className={css.list}>
      <strong>Các khóa đào tạo</strong>
      {courses.map(({ course: c, id, status: s }) => (
        <div key={id}>
          <span>
            {c.title}
            <small>
              {date(c.startDate)}
              {c.endDate && " – " + date(c.endDate)}
            </small>
          </span>
          <span className={css.pill} data-active={status[s] === "Hoàn thành"}>
            {status[s] ?? "Chưa hoàn thành"}
          </span>
        </div>
      ))}
    </div>
  );
}
export function AssetList({ assets }: { assets: OverviewData["assets"] }) {
  if (!assets.length) return <p className={css.empty}>Chưa được bàn giao tài sản.</p>;
  return (
    <div className={css.list}>
      {assets.map((a) => (
        <div key={a.id}>
          <span>
            {a.asset.name}
            <small>Mã tài sản {a.asset.code}</small>
          </span>
          <span>
            Ngày bàn giao<small>{date(a.assignedAt)}</small>
          </span>
        </div>
      ))}
    </div>
  );
}
const raters = ["Điểm chuẩn", "Nhân viên", "HCNS", "Quản lý", "Ban giám đốc", "Đồng nghiệp đánh giá", "Điểm"];
const colors = ["#7387eb", "#16a690", "#e69929", "#ae6cd4", "#db6093", "#4d91b2", "var(--color-primary)"];

export function SkillList({ skills }: { skills: OverviewData["figures"]["skills"] }) {
  const [hidden, setHidden] = useState<string[]>([]);
  const series = skills.flatMap((item) => {
    const parts = item.name.split(":").map((s) => s.trim());
    const rater = parts.length > 1 && raters.includes(parts.at(-1)!) ? parts.pop()! : "Điểm";
    const name = parts.join(": ");
    return name && item.score >= 0 ? [{ name, rater, score: item.score }] : [];
  });
  if (!series.length) return <p className={css.empty}>Chưa có đánh giá kỹ năng.</p>;
  const axes = [...new Set(series.map((s) => s.name))];
  const groups = raters.filter((r) => series.some((s) => s.rater === r));
  const max = Math.max(1, ...series.map((s) => s.score));
  const point = (i: number, distance: number) => {
    const a = (2 * Math.PI * i) / axes.length;
    return { x: Math.round(270 + Math.sin(a) * distance), y: Math.round(158 - Math.cos(a) * distance) };
  };
  const score = (name: string, rater: string) => series.find((s) => s.name === name && s.rater === rater)?.score;
  return (
    <div className={css.skills}>
      {axes.length >= 2 && (
        <>
          <div>
            {groups.map((g) => (
              <button
                type="button"
                key={g}
                aria-pressed={!hidden.includes(g)}
                onClick={() => setHidden(hidden.includes(g) ? hidden.filter((h) => h !== g) : [...hidden, g])}
              >
                <i style={{ background: colors[raters.indexOf(g)] }} />
                {g}
              </button>
            ))}
          </div>
          <svg viewBox="0 0 540 320" aria-hidden="true">
            {[30, 60, 90, 120].map((r) => (
              <circle key={r} cx="270" cy="158" r={r} fill="none" stroke="var(--color-border-subtle)" />
            ))}
            {axes.map((axis, i) => {
              const p = point(i, 120),
                label = point(i, 140);
              return (
                <g key={axis}>
                  <line x1="270" y1="158" x2={p.x} y2={p.y} stroke="var(--color-border-subtle)" />
                  <text
                    x={label.x}
                    y={label.y + 4}
                    textAnchor={label.x === 270 ? "middle" : label.x > 270 ? "start" : "end"}
                  >
                    {axis.length > 16 ? axis.slice(0, 15) + "…" : axis}
                    <title>{axis}</title>
                  </text>
                </g>
              );
            })}
            {groups
              .filter((g) => !hidden.includes(g))
              .map((g) => {
                const points = axes.map((name, i) => {
                  const value = score(name, g);
                  return value == null ? null : { ...point(i, (120 * value) / max), value, name };
                });
                const color = colors[raters.indexOf(g)];
                return (
                  <g key={g} fill={color}>
                    {points.every((p) => p !== null) && (
                      <polygon
                        points={points.map((p) => p.x + "," + p.y).join(" ")}
                        stroke={color}
                        fill="none"
                        strokeWidth="2"
                      />
                    )}
                    {points.map(
                      (p) =>
                        p && (
                          <circle key={p.name} cx={p.x} cy={p.y} r="4">
                            <title>{p.name + " · " + g + " · " + fmt(p.value)}</title>
                          </circle>
                        ),
                    )}
                  </g>
                );
              })}
          </svg>
        </>
      )}
      <details open={axes.length < 2}>
        <summary>Điểm kỹ năng</summary>
        <div className={css.scroll}>
          <table className={css.table}>
            <thead>
              <tr>
                <th>Kỹ năng</th>
                {groups.map((g) => (
                  <th key={g}>{g}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {axes.map((n) => (
                <tr key={n}>
                  <td>{n}</td>
                  {groups.map((g) => {
                    const value = score(n, g);
                    return <td key={g}>{value == null ? "--" : fmt(value)}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

const metricTotal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2, useGrouping: false });
const metricAverage = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1, useGrouping: false });

function AttendanceBoardPicker({
  boards,
  selected,
  busy,
  onSelect,
}: {
  boards: Board[];
  selected?: string | null;
  busy: boolean;
  onSelect: (id: string) => void;
}) {
  const id = useId();
  const anchor = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useFloatingMenu(open, anchor, menu, 240, undefined, { gap: 0 });

  // The native button can open the popover before React attaches its toggle handler.
  useLayoutEffect(() => {
    if (menu.current?.matches(":popover-open")) setOpen(true);
  }, []);

  return (
    <div className={css.boardPicker}>
      <button
        type="button"
        className="icon-button"
        title="Chọn bảng chấm công"
        aria-label="Chọn bảng chấm công"
        popoverTarget={id}
        disabled={busy}
      >
        <Eye size={16} aria-hidden="true" />
      </button>
      {/* Align the menu's right edge to the eye, including within a scrolling card. */}
      <div ref={anchor} className={css.boardAnchor} aria-hidden="true" />
      <div
        ref={menu}
        id={id}
        popover="auto"
        className={css.boardMenu}
        role="group"
        aria-label="Bảng chấm công"
        data-open={open}
        onToggle={(event) => setOpen(event.currentTarget.matches(":popover-open"))}
      >
        {!boards.length ? (
          <span>Không có bảng chấm công được xem.</span>
        ) : (
          boards.map(({ id, name }) => (
            <button
              key={id}
              type="button"
              disabled={id === selected}
              aria-pressed={id === selected}
              onClick={() => {
                menu.current?.hidePopover();
                onSelect(id);
              }}
            >
              {name}
            </button>
          ))
        )}
      </div>
    </div>
  );
}

export function AttendanceMetrics({
  initial,
  employeeId,
}: {
  initial: { data?: BoardIndicators; error?: string };
  employeeId?: string;
}) {
  const details = useRef<HTMLDialogElement>(null);
  const [metric, setMetric] = useState(0);
  const [selection, setSelection] = useState<BoardIndicators>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initial.error);
  const retryBoard = useRef<string | undefined>(undefined);
  const [hint, setHint] = useState(true);
  const report = selection ?? initial.data;
  const metrics = report?.metrics ?? [];
  const current = metrics[metric];
  async function selectBoard(id?: string) {
    retryBoard.current = id;
    setError(undefined);
    setBusy(true);
    try {
      const r = await boardIndicators(id, employeeId);
      if ("data" in r && r.data) setSelection(r.data);
      else setError(r.error ?? "Không đọc được bảng công.");
    } catch {
      setError("Không tải được bảng công.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="employee-profile-panel" aria-labelledby="profile-awareness">
      <header className={["employee-profile-panel-header", css.metricsHeader].join(" ")}>
        <h2 id="profile-awareness">Ý thức làm việc</h2>
        <div className="employee-profile-panel-actions">
          <AttendanceBoardPicker
            boards={report?.boards ?? []}
            selected={report?.boardId}
            busy={busy}
            onSelect={selectBoard}
          />
          <CollapseButton label="Ý thức làm việc" />
        </div>
      </header>
      {hint && (
        <div className={css.hint}>
          <Info size={18} aria-hidden="true" />
          <span>Bấm vào từng dòng chỉ số để xem chi tiết.</span>
          <button type="button" onClick={() => setHint(false)}>
            Đã hiểu
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className={css.note}>
          {error}{" "}
          <button type="button" className="text-button" onClick={() => void selectBoard(retryBoard.current)}>
            Thử lại
          </button>
        </p>
      )}
      <div className={css.metrics} aria-busy={busy}>
        <div>
          <span>Chỉ số</span>
          <span>Tổng số</span>
          <span>TB Cá nhân / tháng</span>
        </div>
        {metrics.map((m, i) => {
          return (
            <button
              type="button"
              disabled={busy || !m.items.length}
              key={m.name}
              onClick={() => {
                setMetric(i);
                details.current?.showModal();
              }}
            >
              <span>{m.name}</span>
              <span>
                {metricTotal.format(m.total)} {m.unit}
              </span>
              <span>{metricAverage.format(m.average)}</span>
            </button>
          );
        })}
      </div>
      {current && (
        <ModalDialog
          title="Chi tiết"
          ref={details}
          className={css.details}
          onCloseRequest={() => details.current?.close()}
        >
          <div className={css.scroll}>
            <table className={css.table}>
              <thead>
                <tr>
                  <th>#</th>
                  <th>{current.monthly ? "Tháng" : "Ngày"}</th>
                  <th>{current.name}</th>
                </tr>
              </thead>
              <tbody>
                {current.items.map((d, i) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    <td>
                      {current.monthly ? Number(d.date.slice(5, 7)) + "/" + d.date.slice(0, 4) : date(d.date)}
                    </td>
                    <td>
                      {typeof d.value === "number" ? metricTotal.format(d.value) : d.value}
                      {current.detailUnit && " " + current.detailUnit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ModalDialog>
      )}
    </section>
  );
}
