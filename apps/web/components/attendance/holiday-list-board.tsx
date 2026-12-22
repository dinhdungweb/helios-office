"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AssignmentMultiSelect } from "@/components/hcns/assignment-multi-select";
import { useState } from "react";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { Plus, X, GearSix } from "@/lib/icons";
import type { HolidayList, HolidayTargets } from "@/lib/shift-api";
import { updateHolidayRowAction, deleteHolidayAction, createHolidayBatchAction } from "@/lib/shift-actions";
import { displayDate, DaysOffExport, DaysOffModal, RowActions, useDaysOffPage } from "./days-off-ui";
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
  displayDate(r.date),
  r.name,
  r.paid ? "Có" : "Không",
  r.repeatUntil ? "Hàng năm đến " + r.repeatUntil : "Không",
  scopeName(options, r, "departmentIds"),
  scopeName(options, r, "positionIds"),
  r.creator || "--",
];
const url = (mode: string, r: Day) => `${path}?mode=${mode}&id=${encodeURIComponent(r.id)}` as const;
const blank = () => ({
  date: "",
  paid: true,
  repeat: false,
  until: "",
  departmentIds: [] as string[],
  positionIds: [] as string[],
  jobTitleIds: [] as string[],
});
function HolidayEditor({ row, edit, options }: { row?: Day; edit: boolean; options: HolidayList["targets"] }) {
  const router = useRouter();
  const [lines, setLines] = useState([
    {
      ...blank(),
      departmentIds: row?.departmentIds ?? [],
      positionIds: row?.positionIds ?? [],
      jobTitleIds: row?.jobTitleIds ?? [],
      date: edit ? row!.date : "",
      paid: row?.paid ?? true,
    },
  ]);
  const [type, setType] = useState<string>(row ? kind(row) : "holiday");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  function update(index: number, changes: Partial<ReturnType<typeof blank>>) {
    setLines(lines.map((r, i) => (i === index ? { ...r, ...changes } : r)));
  }
  return (
    <main className={ui.page}>
      <div className={s.panel}>
        <form
          className={s.form}
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            const form = new FormData(e.currentTarget);
            const name = String(form.get("name")).trim(),
              note = String(form.get("note")).trim() || null;
            if (
              name.length < 2 ||
              lines.some((r) => !r.date || (r.repeat && Number(r.until) <= Number(r.date.slice(0, 4))))
            )
              return setError("Nhập lý do, ngày nghỉ và năm kết thúc hợp lệ.");
            const rows = lines.map((r) => ({
              departmentIds: r.departmentIds,
              positionIds: r.positionIds,
              jobTitleIds: r.jobTitleIds,
              name,
              note,
              type: type === "exceptional" ? "company_off" : type,
              exceptional: type === "exceptional",
              date: r.date,
              paid: type !== "compensatory_workday" && r.paid,
              repeatUntil: r.repeat ? Number(r.until) : undefined,
            }));
            setBusy(true);
            setError("");
            try {
              const result = edit
                ? await updateHolidayRowAction(row!.id, rows[0])
                : await createHolidayBatchAction(rows);
              if (!result.ok) {
                setError(result.error);
                setBusy(false);
                return;
              }
              router.replace(path);
              router.refresh();
            } catch {
              setError("Không kết nối được máy chủ.");
              setBusy(false);
            }
          }}
        >
          <h3>Thông tin chung</h3>
          <div className={s.fields}>
            <label>
              Lý do *<input required name="name" maxLength={100} defaultValue={row?.name} />
            </label>
            <div className={s.field}>
              <span className={s.small}>Loại nghỉ *</span>
              <FormSelect
                floating
                ariaLabel="Loại nghỉ"
                menuLabel="Loại nghỉ"
                value={type}
                onValueChange={setType}
                placeholder="Chọn loại nghỉ"
                options={Object.entries(types).map(([value, label]) => ({ value, label }))}
              />
            </div>
          </div>
          <strong>Danh sách ngày nghỉ</strong>
          <div className={s.small}>
            Để trống cả ba mục để áp dụng cho toàn công ty.{" "}
            {edit
              ? "Thay đổi chỉ áp dụng cho ngày đang sửa."
              : "Mỗi ngày lặp sẽ được lưu riêng để tính công và chỉnh sửa."}
          </div>
          <div className={s.scroll}>
            <div className={s.line}>
              {["Ngày nghỉ", "Tính công", "Lặp", "Phòng ban", "Vị trí", "Chức vụ"].map((h) => (
                <span key={h}>{h}</span>
              ))}
            </div>
            {lines.map((r, i) => (
              <div className={s.line} key={i}>
                <FormDatePicker
                  floating
                  required
                  ariaLabel={"Ngày nghỉ " + (i + 1)}
                  placeholder="dd/mm/yyyy"
                  value={r.date}
                  onValueChange={(date) => update(i, { date })}
                />
                <label>
                  <input
                    type="checkbox"
                    disabled={type === "compensatory_workday"}
                    checked={type !== "compensatory_workday" && r.paid}
                    onChange={(e) => update(i, { paid: e.target.checked })}
                  />
                  {type !== "compensatory_workday" && r.paid ? "Có" : "Không"}
                </label>
                {edit ? (
                  <span>{values(options, row!)[3]}</span>
                ) : (
                  <div className={s.field}>
                    <FormSelect
                      floating
                      ariaLabel={"Lặp " + (i + 1)}
                      menuLabel="Lặp"
                      placeholder="Không lặp"
                      options={[
                        { value: "annual", label: "Hàng năm" },
                        { value: "once", label: "Không lặp" },
                      ]}
                      value={r.repeat ? "annual" : "once"}
                      onValueChange={(value) => update(i, { repeat: value === "annual" })}
                    />
                    {r.repeat && (
                      <input
                        type="number"
                        aria-label="Đến hết năm"
                        placeholder="Đến hết năm"
                        min={Number(r.date.slice(0, 4)) + 1}
                        max={2100}
                        value={r.until}
                        onChange={(e) => update(i, { until: e.target.value })}
                        required
                      />
                    )}
                  </div>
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
                    aria-label="Bỏ dòng"
                    type="button"
                    onClick={() => setLines(lines.filter((_, j) => j !== i))}
                  >
                    <X />
                  </button>
                )}
              </div>
            ))}
          </div>
          {!edit && lines.length < 60 && (
            <div>
              <button type="button" aria-label="Thêm ngày nghỉ" onClick={() => setLines([...lines, blank()])}>
                <Plus size={20} />
              </button>
            </div>
          )}
          <label>
            Ghi chú
            <textarea name="note" defaultValue={row?.note ?? ""} maxLength={500} />
          </label>
          {error && (
            <div role="alert" className={s.error}>
              {error}
            </div>
          )}
          <footer className={s.footer}>
            <button type="submit" disabled={busy}>
              CẬP NHẬT
            </button>
            <Link href={path}>HỦY BỎ</Link>
          </footer>
        </form>
      </div>
    </main>
  );
}
export function HolidayListBoard({ data, q, mode, row }: { data: HolidayList; q: string; mode?: string; row?: Day }) {
  const router = useRouter();
  const fields = (r: Day) => values(data.targets, r);
  const rows = data.rows.filter((r) => fields(r).join(" ").toLowerCase().includes(q.trim().toLowerCase()));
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
          <div className={s.footer}>
            {data.manage && <Link href={url("edit", row)}>Sửa</Link>}
            <Link href={path}>Quay lại</Link>
          </div>
        </div>
      </main>
    );
  if (mode) return <HolidayEditor options={data.targets} row={row} edit={mode === "edit"} />;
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
                  <th key={h}>{h}</th>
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
                const result = await deleteHolidayAction(deleting.id);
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
            Xóa {deleting.name} ngày {displayDate(deleting.date)}?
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
