"use client";
import { readCriteria, matches } from "./days-off-search";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AssignmentMultiSelect } from "@/components/hcns/assignment-multi-select";
import { useState } from "react";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { Plus, X, GearSix } from "@/lib/icons";
import type { HolidayList, HolidayTargets } from "@/lib/shift-api";
import { saveHolidayGroupAction, deleteHolidayGroupAction } from "@/lib/shift-actions";
import { displayDate, DaysOffExport, DaysOffModal, RowActions, useDaysOffPage } from "./days-off-ui";
import f from "./days-off-form.module.css";
import ui from "./leave-reports.module.css";
import s from "./days-off.module.css";
type Day = HolidayList["rows"][number];
const path = "/user/attendance/holidays";
const types = {
  holiday: "Nghỉ lễ",
  company_off: "Nghỉ sự kiện, nghỉ bù",
  exceptional: "Nghỉ bất thường",
  compensatory_workday: "Ngày làm bù",
};
const headers = ["Ngày nghỉ", "Lý do nghỉ", "Tính công", "Lặp", "Phòng ban", "Vị trí", "Người tạo"];
const targets = { departmentIds: "phòng ban", positionIds: "vị trí", jobTitleIds: "chức vụ" };
const keys = Object.keys(targets) as (keyof HolidayTargets)[];
const kind = (r: Day) => (r.exceptional ? "exceptional" : r.type);
const scopeName = (options: HolidayList["targets"], r: Day, key: keyof HolidayTargets) =>
  r[key].length
    ? r[key].map((id) => options[key].find((item) => item.value === id)?.label ?? id).join(", ")
    : "Tất cả";
const values = (options: HolidayList["targets"], r: Day) => [
  displayDate(r.date) + (r.startMinute == null ? "" : " (" + clock(r.startMinute) + " – " + clock(r.endMinute) + ")"),
  r.name,
  r.paid ? "Có" : "Không",
  r.annual ? "Hằng năm" : r.repeatUntil ? "Hàng năm đến " + r.repeatUntil : "Không",
  scopeName(options, r, "departmentIds"),
  scopeName(options, r, "positionIds"),
  r.creator || "--",
];
const url = (mode: string, r: Day) => `${path}?mode=${mode}&id=${encodeURIComponent(r.id)}` as const;
const clock = (value: number | null) =>
  value == null ? "" : String(Math.floor(value / 60)).padStart(2, "0") + ":" + String(value % 60).padStart(2, "0");
const minute = (v: string) => (v ? Number(v.slice(0, 2)) * 60 + Number(v.slice(3)) : null);
const blank = () => ({
  date: "",
  paid: true,
  repeat: "",
  start: "",
  end: "",
  departmentIds: [] as string[],
  positionIds: [] as string[],
  jobTitleIds: [] as string[],
});
function HolidayEditor({ group, edit, options }: { group: Day[]; edit: boolean; options: HolidayList["targets"] }) {
  const router = useRouter(),
    row = group[0];
  const [type, setType] = useState<string>(row ? kind(row) : "holiday");
  const timed = type === "company_off" || type === "exceptional";
  const [lines, setLines] = useState(() =>
    group.length
      ? group.map((r) => ({
          date: edit ? r.date : "",
          paid: r.paid,
          repeat: r.annual ? "annual" : "once",
          start: clock(r.startMinute),
          end: clock(r.endMinute),
          departmentIds: r.departmentIds,
          positionIds: r.positionIds,
          jobTitleIds: r.jobTitleIds,
        }))
      : [blank()],
  );
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  function update(i: number, patch: Partial<ReturnType<typeof blank>>) {
    setLines(lines.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  }
  return (
    <main className={ui.page}>
      <form
        className={f.editor}
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const form = new FormData(e.currentTarget),
            name = String(form.get("name")).trim();
          if (name.length < 2 || lines.some((r) => !r.date)) return setError("Nhập lý do và ngày nghỉ.");
          if (timed && lines.some((r) => !!r.start !== !!r.end || (r.start && r.start >= r.end)))
            return setError("Nhập cả hai mốc giờ, giờ kết thúc phải sau giờ bắt đầu.");
          const rows = lines.map((r) => ({
            date: r.date,
            name,
            note: row?.note ?? null,
            type: type === "exceptional" ? "company_off" : type,
            exceptional: type === "exceptional",
            paid: type === "holiday" || (timed && r.paid),
            annual: type === "holiday" && r.repeat === "annual",
            startMinute: timed ? minute(r.start) : null,
            endMinute: timed ? minute(r.end) : null,
            departmentIds: r.departmentIds,
            positionIds: r.positionIds,
            jobTitleIds: r.jobTitleIds,
          }));
          setBusy(true);
          setError("");
          try {
            const result = await saveHolidayGroupAction(edit ? row.id : undefined, rows);
            if (!result.ok) return setError(result.error);
            router.push(path);
            router.refresh();
          } catch {
            setError("Không thể lưu ngày nghỉ.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <details open>
          <summary>Thông tin chung</summary>
          <div className={f.fields}>
            <input
              className={f.input}
              name="name"
              required
              minLength={2}
              maxLength={100}
              aria-label="Lý do nghỉ"
              placeholder="Lý do nghỉ *"
              defaultValue={row?.name ?? ""}
            />
            <FormSelect
              floating
              required
              ariaLabel="Loại nghỉ"
              menuLabel="Loại nghỉ"
              placeholder="Loại nghỉ"
              value={type}
              options={Object.entries(types)
                .filter(([v]) => v !== "compensatory_workday" || row?.type === v)
                .map(([value, label]) => ({ value, label }))}
              onValueChange={(v) => {
                if (v && type !== v) {
                  setType(v);
                  setLines([{ ...blank(), paid: v === "holiday" }]);
                }
              }}
            />
          </div>
        </details>
        <details open>
          <summary>Danh sách ngày nghỉ</summary>
          <div className={f.lines}>
            <div className={timed ? f.timed : ""}>
              {[
                "Danh sách ngày nghỉ",
                ...(timed ? ["Bắt đầu", "Kết thúc", "Tính công"] : ["Tính công", "Lặp"]),
                "Phòng ban",
                "Vị trí",
                "Chức vụ",
              ].map((h) => (
                <span key={h} className={f.heading}>
                  {h}
                </span>
              ))}
            </div>
            {lines.map((r, i) => (
              <div key={i} className={timed ? f.timed : ""}>
                <FormDatePicker
                  floating
                  required
                  ariaLabel={"Ngày nghỉ " + (i + 1)}
                  placeholder="dd/mm/yyyy"
                  value={r.date}
                  onValueChange={(date) => update(i, { date })}
                />
                {timed ? (
                  <>
                    <input
                      type="time"
                      className={f.input}
                      aria-label="Bắt đầu"
                      value={r.start}
                      onChange={(e) => update(i, { start: e.target.value })}
                    />
                    <input
                      type="time"
                      className={f.input}
                      aria-label="Kết thúc"
                      value={r.end}
                      onChange={(e) => update(i, { end: e.target.value })}
                    />
                    <FormSelect
                      floating
                      ariaLabel="Tính công"
                      menuLabel="Tính công"
                      placeholder="Tính công"
                      options={[
                        { value: "no", label: "Không" },
                        { value: "yes", label: "Có" },
                      ]}
                      value={r.paid ? "yes" : "no"}
                      onValueChange={(v) => update(i, { paid: v === "yes" })}
                    />
                  </>
                ) : (
                  <>
                    <input
                      className={f.input}
                      disabled
                      aria-label="Tính công"
                      value={type === "holiday" ? "Có" : "Không"}
                    />
                    <FormSelect
                      floating
                      disabled={type !== "holiday"}
                      ariaLabel="Lặp"
                      menuLabel="Lặp"
                      placeholder="Lặp"
                      options={[
                        { value: "annual", label: "Hàng năm" },
                        { value: "once", label: "Không lặp" },
                      ]}
                      value={r.repeat}
                      onValueChange={(repeat) => update(i, { repeat })}
                    />
                  </>
                )}
                {keys.map((key) => (
                  <AssignmentMultiSelect
                    key={key}
                    label={"Tất cả " + targets[key]}
                    options={options[key]}
                    value={r[key]}
                    onChange={(v) => update(i, { [key]: v })}
                  />
                ))}
                {lines.length > 1 && (
                  <button
                    className={f.remove}
                    type="button"
                    aria-label="Bỏ dòng"
                    onClick={() => setLines(lines.filter((_, k) => k !== i))}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            ))}
          </div>
          <button
            type="button"
            className={f.add}
            aria-label="Thêm ngày nghỉ"
            disabled={lines.length >= 60}
            onClick={() => setLines([...lines, { ...lines[lines.length - 1], date: "" }])}
          >
            <Plus size={16} />
          </button>
        </details>
        <footer className={s.footer}>
          <button type="submit" disabled={busy}>
            CẬP NHẬT
          </button>
          <Link href={path}>HỦY BỎ</Link>
          {error && (
            <span role="alert" className={s.error}>
              {error}
            </span>
          )}
        </footer>
      </form>
    </main>
  );
}
export function HolidayListBoard({
  data,
  q,
  mode,
  row,
  filter,
}: {
  filter: string;
  data: HolidayList;
  q: string;
  mode?: string;
  row?: Day;
}) {
  const router = useRouter();
  const [order, sort] = useState(0);
  const grouped = new Map<string, Day[]>();
  for (const day of data.rows) {
    const key = day.groupId ?? day.id;
    const group = grouped.get(key) ?? [];
    group.push(day);
    grouped.set(key, group);
  }
  const groups = Array.from(grouped.values(), (g) => g.sort((a, b) => a.date.localeCompare(b.date)));
  const group = (r: Day) => grouped.get(r.groupId ?? r.id)!;
  const fields = (r: Day) => {
    const listing = group(r).map((item) => values(data.targets, item));
    return headers.map((_, i) => Array.from(new Set(listing.map((v) => v[i]))).join(", "));
  };
  const criteria = readCriteria(filter);
  const rows = groups
    .map((g) => g[0])
    .filter((r) =>
      matches(
        criteria,
        { name: r.name, type: types[kind(r)], creator: r.creator ?? "", search: fields(r).join(" ") },
        q,
      ),
    )
    .sort((a, b) => order * a.name.localeCompare(b.name, "vi"));
  const { pager, visible } = useDaysOffPage(rows);
  const [menu, setMenu] = useState<{ r: Day; x: number; y: number } | null>(null);
  const [deleting, setDeleting] = useState<Day | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  if (mode === "detail" && row)
    return (
      <main className={ui.page}>
        <div className={s.panel}>
          <h3>Thông tin chung</h3>
          <dl className={s.details}>
            {[...headers, "Chức vụ", "Loại nghỉ", "Ghi chú"].map((h, i) => (
              <div key={h}>
                <dt>{h}</dt>
                <dd>
                  {
                    [...fields(row), scopeName(data.targets, row, "jobTitleIds"), types[kind(row)], row.note || "--"][
                      i
                    ]
                  }
                </dd>
              </div>
            ))}
          </dl>
          {group(row).length > 1 && (
            <div className={s.scroll}>
              <table className={s.grid}>
                <thead>
                  <tr>
                    {[...headers, "Chức vụ"].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {group(row).map((d) => (
                    <tr key={d.id}>
                      {[...values(data.targets, d), scopeName(data.targets, d, "jobTitleIds")].map((v, i) => (
                        <td key={i}>{v}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className={s.footer}>
            {data.manage && <Link href={url("edit", row)}>Sửa</Link>}
            <Link href={path}>Quay lại</Link>
          </div>
        </div>
      </main>
    );
  if (mode) return <HolidayEditor options={data.targets} group={row ? group(row) : []} edit={mode === "edit"} />;
  return (
    <main className={ui.page + " " + s.wrap}>
      <header className={ui.toolbar}>
        <span className={s.tab}>Tất cả ({rows.length})</span>
        <div className={ui.toolbarActions}>
          <DaysOffExport
            name="Danh sách ngày nghỉ"
            headers={headers}
            rows={rows.filter((r) => !selected.length || selected.includes(r.id)).map(fields)}
          />
          {data.manage && (
            <Link href="/user/attendance/settings/holidays">
              <GearSix size={16} />
              Cài đặt
            </Link>
          )}
        </div>
      </header>
      {pager}
      <div className={ui.tableMat}>
        <div className={ui.tableScroll}>
          <table className={s.grid}>
            <thead>
              <tr>
                <th>
                  <input
                    type="checkbox"
                    aria-label="Chọn trang"
                    checked={!!visible.length && visible.every((r) => selected.includes(r.id))}
                    onChange={(e) => setSelected(e.target.checked ? visible.map((r) => r.id) : [])}
                  />
                </th>
                {headers.map((h) => (
                  <th key={h}>
                    {h === "Lý do nghỉ" ? (
                      <button onClick={() => sort(order === 1 ? -1 : 1)}>
                        {h}
                        {order === 1 ? " ↑" : order === -1 ? " ↓" : ""}
                      </button>
                    ) : (
                      h
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr
                  key={r.id}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setMenu({ r, x: e.clientX, y: e.clientY });
                  }}
                >
                  <td>
                    <input
                      type="checkbox"
                      aria-label={"Chọn " + r.date}
                      checked={selected.includes(r.id)}
                      onChange={(e) =>
                        setSelected(e.target.checked ? [...selected, r.id] : selected.filter((id) => id !== r.id))
                      }
                    />
                  </td>
                  {fields(r).map((value, i) => (
                    <td key={i}>
                      {i === 0 ? (
                        <Link href={url("detail", r)}>{value}</Link>
                      ) : i === 1 ? (
                        <button
                          onClick={(e) =>
                            setMenu({
                              r,
                              x: e.currentTarget.getBoundingClientRect().left,
                              y: e.currentTarget.getBoundingClientRect().bottom,
                            })
                          }
                        >
                          {value}
                        </button>
                      ) : (
                        value
                      )}
                    </td>
                  ))}
                </tr>
              ))}
              {!visible.length && (
                <tr>
                  <td className={s.empty} colSpan={8}>
                    Không có ngày nghỉ.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      {menu && (
        <RowActions x={menu.x} y={menu.y} close={() => setMenu(null)}>
          {data.manage && (
            <>
              <Link href={url("edit", menu.r)}>Sửa</Link>
              <button
                onClick={() => {
                  setDeleting(menu.r);
                  setError("");
                }}
              >
                Xóa
              </button>
            </>
          )}
          {data.canCreate && <Link href={url("copy", menu.r)}>Nhân bản</Link>}
          <Link href={url("detail", menu.r)}>Chi tiết</Link>
        </RowActions>
      )}
      {deleting && (
        <DaysOffModal title="Xóa ngày nghỉ" close={() => !busy && setDeleting(null)}>
          <form
            className={s.form}
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              setBusy(true);
              try {
                const result = await deleteHolidayGroupAction(deleting.id);
                if (!result.ok) return setError(result.error);
                setDeleting(null);
                setSelected([]);
                router.refresh();
              } catch {
                setError("Không thể xóa ngày nghỉ.");
              } finally {
                setBusy(false);
              }
            }}
          >
            Xóa {deleting.name} ngày {fields(deleting)[0]}?
            {error && (
              <span role="alert" className={s.error}>
                {error}
              </span>
            )}
            <footer className={s.footer}>
              <button type="submit" disabled={busy}>
                XÓA
              </button>
              <button type="button" disabled={busy} onClick={() => setDeleting(null)}>
                HỦY BỎ
              </button>
            </footer>
          </form>
        </DaysOffModal>
      )}
    </main>
  );
}
