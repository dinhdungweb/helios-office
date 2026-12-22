"use client";
import { useId, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { FormMonthPicker } from "@/components/ui/form-month-picker";
import { FormDatePicker, FormSwitch } from "@/components/ui/form-controls";
import { AssignmentMultiSelect } from "@/components/hcns/assignment-multi-select";
import { MachineSelect } from "./attendance-machine-select";
import { Plus, X } from "@/lib/icons";
import { saveLeavePolicyAction } from "@/lib/leave-policy-actions";
import {
  defaultLeavePolicy,
  type LeavePolicyView,
  type LeavePolicyRule,
  type LeavePolicyOptions,
  type PolicyOption,
} from "@/lib/leave-policy-format";
import { LeaveGrantExample } from "./leave-grant-example";
import { PolicyAlert, PolicyTabMenu } from "./leave-policy-tabs";
import styles from "./leave-policy.module.css";

function Row({
  title,
  help,
  children,
  wide = false,
}: {
  title: ReactNode;
  help?: ReactNode;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={`${styles.row} ${wide ? styles.wide : ""}`}>
      <div>
        <div className={styles.label}>{title}</div>
        {help ? <p>{typeof help === "string" ? help.replace(". Tuy nhiên", ".\nTuy nhiên") : help}</p> : null}
      </div>
      <div className={styles.control}>{children}</div>
    </div>
  );
}
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className={styles.section} open>
      <summary>{title}</summary>
      <div>{children}</div>
    </details>
  );
}
function NumberField({
  label,
  value,
  onChange,
  nullable = false,
  min = 0,
  max = 365,
  integer = false,
  placeholder,
  compact = false,
}: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  nullable?: boolean;
  min?: number;
  max?: number;
  integer?: boolean;
  placeholder?: string;
  compact?: boolean;
}) {
  return (
    <input
      aria-label={label}
      type="number"
      step={integer ? 1 : "0.01"}
      min={min}
      max={max}
      required={!nullable}
      value={value ?? ""}
      className={compact ? styles.dayLimit : undefined}
      placeholder={placeholder ?? (nullable ? "Tất cả" : "Số ngày")}
      onChange={(e) =>
        onChange(e.target.value === "" ? null : Number(e.target.value))
      }
    />
  );
}
function MonthField({
  label,
  value,
  onChange,
  required,
}: {
  label: string;
  value: string | null;
  onChange: (v: string | null) => void;
  required: boolean;
}) {
  const format = (v: string | null) =>
    v ? `${v.slice(5, 7)}/${v.slice(0, 4)}` : "";
  const [draft, setDraft] = useState(format(value));
  return (
    <div className={styles.month}>
      <FormMonthPicker
        label={label}
        currentYear={Number(
          new Intl.DateTimeFormat("en", {
            year: "numeric",
            timeZone: "Asia/Ho_Chi_Minh",
          }).format(new Date()),
        )}
        required={required}
        value={draft}
        onChange={(v) => {
          setDraft(v);
          if (!v && !required) onChange(null);
          else if (/^(0[1-9]|1[0-2])\/(20\d{2}|2100)$/.test(v))
            onChange(`${v.slice(3)}-${v.slice(0, 2)}`);
        }}
      />
      {value && !required ? (
        <button
          className={styles.monthClear}
          type="button"
          aria-label={`Xóa ${label}`}
          onClick={() => {
            setDraft("");
            onChange(null);
          }}
        >
          <X size={13} />
        </button>
      ) : null}
    </div>
  );
}
const choices = (pairs: string[][]): PolicyOption[] =>
  pairs.map(([value, label]) => ({ value, label }));
const days = Array.from({ length: 31 }, (_, i) => ({
  value: String(i + 1),
  label: String(i + 1),
}));
const months = days.slice(0, 12);
// Blank values belong to an unsaved tab only. They must survive tab switches
// and cloning without changing the values of an existing saved policy.
type PolicyDraft = Omit<LeavePolicyRule, "advanceMode" | "advanceDays" | "advanceMinimumMonths"> & {
  advanceMode: LeavePolicyRule["advanceMode"] | "";
  advanceDays: number | null;
  advanceMinimumMonths: number | null;
};
function newPolicyDraft(id: string, from: string): PolicyDraft {
  return {
    ...defaultLeavePolicy(id, from),
    seniorityEnabled: false,
    advanceMode: "",
    advanceDays: null,
    advanceMinimumMonths: null,
  };
}

export function LeavePolicyBoard({
  initial,
  options,
}: {
  initial: LeavePolicyView;
  options: LeavePolicyOptions;
}) {
  const router = useRouter(),
    tabsId = useId();
  const [settings, setSettings] = useState<
    Omit<LeavePolicyView, "policies"> & { policies: PolicyDraft[] }
  >(() =>
      initial.policies.length
        ? initial
        : {
            ...initial,
            policies: [
              newPolicyDraft(
                "new-policy-1",
                new Intl.DateTimeFormat("sv-SE", {
                  timeZone: "Asia/Ho_Chi_Minh",
                  year: "numeric",
                  month: "2-digit",
                }).format(new Date()),
              ),
            ],
          },
    ),
    [selected, setSelected] = useState(
      initial.policies[0]?.id ?? "new-policy-1",
    ),
    [warning, warn] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const p = settings.policies.find((p) => p.id === selected),
    index = settings.policies.findIndex((p) => p.id === selected);
  const patch = (value: Partial<PolicyDraft>) =>
    setSettings((s) => ({
      ...s,
      policies: s.policies.map((r) =>
        r.id === selected ? { ...r, ...value } : r,
      ),
    }));
  const hints: Partial<Record<keyof LeavePolicyRule, string>> = {
    minimumContractMonths: "Tất cả", joinCutoff: "Ngày", carryCap: "Số phép",
    advanceMinimumMonths: "Số tháng", advanceDays: "", minimumWorkedDays: "Ngày",
    deductionEveryDays: "", deductionDays: "",
  };
  const numeric = (
    key: keyof LeavePolicyRule,
    label: string,
    nullable = false,
    min = 0,
    max = 365,
    integer = false,
  ) =>
    p ? (
      <NumberField
        label={label}
        compact={/^(maternity|longUnpaid)(Leave|Return)Cutoff$/.test(key)}
        placeholder={/^(maternity|longUnpaid)(Leave|Return)Cutoff$/.test(key) ? "Số ngày" : hints[key]}
        value={p[key] as number | null}
        nullable={nullable}
        min={min}
        max={max}
        integer={integer}
        onChange={(v) => patch({ [key]: nullable || key === "advanceDays" ? v : (v ?? 0) })}
      />
    ) : null;
  const select = (
    key: keyof LeavePolicyRule,
    label: string,
    list: PolicyOption[],
  ) =>
    p ? (
      <MachineSelect
        label={label}
        options={list}
        placeholder={key === "advanceMode" ? "Chọn một" : undefined}
        value={String(p[key] ?? "")}
        onChange={(v) =>
          patch({
            [key]: v,
            ...(key === "carryExpiry" && v !== "custom"
              ? { carryExpiryDate: null }
              : {}),
          })
        }
      />
    ) : null;
  const multi = (
    key: keyof LeavePolicyRule,
    label: string,
    list: PolicyOption[],
  ) =>
    p ? (
      <AssignmentMultiSelect
        label={label}
        options={list}
        value={p[key] as string[]}
        onChange={(v) => patch({ [key]: v })}
      />
    ) : null;
  const toggle = (
    key: keyof LeavePolicyRule,
    title: string,
    help?: ReactNode,
  ) => (
    <Row title={title} help={help}>
      <FormSwitch
        aria-label={title}
        label={<span className="sr-only">{title}</span>}
        checked={!!p?.[key]}
        onChange={(e) => patch({ [key]: e.target.checked })}
      />
    </Row>
  );
  const source = choices([
    ["first_contract", "Ngày của hợp đồng đầu tiên được tính phép"],
    ["hire", "Ngày vào của nhân sự"],
    ["official", "Ngày vào chính thức của nhân sự"],
    ...options.contracts.map((c) => [
      `contract:${c.value}`,
      `Ngày của ${c.label}`,
    ]),
  ]);
  const year = new Intl.DateTimeFormat("sv-SE", {
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date());
  const add = (source?: PolicyDraft) => {
    if (settings.policies.length >= 50) return;
    const id = crypto.randomUUID();
    const next = source
      ? { ...structuredClone(source), id }
      : newPolicyDraft(id, "");
    setSettings((s) => ({ ...s, policies: [...s.policies, next] }));
    setSelected(next.id);
  };
  const remove = (id: string) => {
    const left = settings.policies.filter((p) => p.id !== id);
    setSettings((s) => ({ ...s, policies: left }));
    if (selected === id)
      setSelected(
        left[Math.min(Math.max(0, index - 1), left.length - 1)]?.id ?? "",
      );
  };
  return (
    <form
      className={styles.form}
      onSubmit={async (e) => {
        e.preventDefault();
        const invalid = settings.policies.findIndex(
          (r) => !r.from || (r.to !== null && r.to <= r.from),
        );
        if (invalid !== -1) {
          const row = settings.policies[invalid];
          setSelected(row.id);
          const fmt = (m: string) => m.slice(5) + "/" + m.slice(0, 4);
          warn(
            `Cài đặt ${invalid + 1}: ` +
              (!row.from
                ? "Chọn tháng bắt đầu"
                : `Thời gian áp dụng của tháng bắt đầu (${fmt(row.from)}) phải nhỏ hơn tháng kết thúc (${fmt(row.to!)})`),
          );
          return;
        }
        const missing = settings.policies.findIndex(
          (r) => r.advanceEnabled &&
            (!r.advanceMode || (r.advanceMode === "custom" && r.advanceDays === null)),
        );
        if (missing !== -1) {
          const row = settings.policies[missing];
          setSelected(row.id);
          warn(`Cài đặt ${missing + 1}: ` +
            (row.advanceMode ? "Nhập số phép ứng" : "Chọn số phép tối đa được ứng"));
          return;
        }
        setBusy(true);
        setError("");
        setNotice("");
        try {
          const result = await saveLeavePolicyAction({
            ...settings,
            policies: settings.policies.map((row) => ({
              ...row,
              advanceMode: row.advanceMode || "year",
              advanceDays: row.advanceDays ?? 0,
              // A blank optional tenure field imposes no waiting period.
              advanceMinimumMonths: row.advanceMinimumMonths ?? 0,
            })),
          });
          if (!result.ok) setError(result.error);
          else {
            setSettings(result.data);
            setNotice("Đã cập nhật cài đặt phép.");
            router.refresh();
          }
        } finally {
          setBusy(false);
        }
      }}
    >
      {warning ? (
        <PolicyAlert message={warning} close={() => warn("")} />
      ) : null}
      <fieldset disabled={busy} className={styles.body}>
        <Row
          title="Ngày bắt đầu tính phép hàng tháng"
          help="Là ngày bắt đầu chu kỳ tính phép, lấy theo tháng dương lịch"
        >
          <NumberField
            label="Ngày bắt đầu tính phép hàng tháng"
            value={settings.monthlyStartDay}
            min={1}
            max={31}
            integer
            onChange={(v) =>
              setSettings((s) => ({ ...s, monthlyStartDay: v ?? 1 }))
            }
          />
        </Row>
        <div
          className={styles.tabs}
          role="tablist"
          aria-label="Các cài đặt phép"
        >
          {settings.policies.map((r, i) => (
            <div key={r.id} className={r.id === selected ? styles.active : ""}>
              <button
                id={`${tabsId}-${r.id}`}
                role="tab"
                aria-selected={r.id === selected}
                aria-controls={`${tabsId}-panel`}
                type="button"
                onClick={() => setSelected(r.id)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                    e.preventDefault();
                    const next =
                      (i +
                        (e.key === "ArrowRight"
                          ? 1
                          : settings.policies.length - 1)) %
                      settings.policies.length;
                    setSelected(settings.policies[next].id);
                    document
                      .getElementById(`${tabsId}-${settings.policies[next].id}`)
                      ?.focus();
                  }
                }}
              >
                Cài đặt {i + 1}
              </button>
              <button
                type="button"
                aria-label={`Xóa Cài đặt ${i + 1}`}
                onClick={() => remove(r.id)}
              >
                <X size={16} />
              </button>
            </div>
          ))}
          <PolicyTabMenu items={settings.policies} add={add} />
        </div>
        {p ? (
          <div
            role="tabpanel"
            id={`${tabsId}-panel`}
            aria-labelledby={`${tabsId}-${p.id}`}
            key={p.id}
          >
            <Section title="Thời gian áp dụng">
              <Row
                wide
                title="Thời gian áp dụng"
                help={
                  <>
                    Các cài đặt bên dưới sẽ chỉ được áp dụng trong thời gian
                    này.
                    <br />
                    Khi có sự thay đổi quy định hưởng phép, bạn thêm mới cài đặt
                    khác và chọn lại thời gian áp dụng.
                    <br />
                    Nếu tháng kết thúc để trống, phép của tháng hiện tại sẽ tính
                    toán theo cài đặt này.
                  </>
                }
              >
                <div className={styles.months}>
                  <MonthField
                    label="Từ tháng"
                    value={p.from}
                    required
                    onChange={(v) => patch({ from: v ?? "" })}
                  />
                  <MonthField
                    label="Đến tháng"
                    value={p.to}
                    required={false}
                    onChange={(to) => patch({ to })}
                  />
                </div>
              </Row>
            </Section>
            <Section title="Đối tượng áp dụng">
              <Row
                title="Phòng ban áp dụng"
                help="Thường quy định phép sẽ đúng với toàn bộ phòng ban (trong trường hợp này thì bỏ trống). Tuy nhiên có doanh nghiệp sẽ có quy định khác nhau: (Tách phòng ban thành một cái riêng)"
              >
                {multi(
                  "departments",
                  "Chọn phòng ban áp dụng",
                  options.departments,
                )}
              </Row>
              <Row
                title="Vị trí áp dụng"
                help="Thường quy định phép sẽ đúng với toàn bộ vị trí (trong trường hợp này thì bỏ trống). Tuy nhiên có doanh nghiệp sẽ có quy định khác nhau: (Tách vị trí thành một cái riêng)"
              >
                {multi("positions", "Chọn vị trí áp dụng", options.positions)}
              </Row>
              <Row
                title="Chức vụ áp dụng"
                help="Thường quy định phép sẽ đúng với toàn bộ chức vụ (trong trường hợp này thì bỏ trống). Tuy nhiên có doanh nghiệp sẽ có quy định khác nhau: (Tách chức vụ thành một cái riêng)"
              >
                {multi("titles", "Chọn chức vụ áp dụng", options.titles)}
              </Row>
              <Row
                title="Cấp bậc áp dụng"
                help="Thường quy định phép sẽ đúng với toàn bộ cấp bậc (trong trường hợp này thì bỏ trống). Tuy nhiên có doanh nghiệp sẽ có quy định khác nhau: (Tách cấp bậc thành một cái riêng)"
              >
                {multi("levels", "Chọn cấp bậc áp dụng", options.levels)}
              </Row>
              <Row
                title="Người dùng áp dụng"
                help="Áp dụng cài đặt phép này cho những người dùng cụ thể (bỏ trống nếu không cần). Người dùng phải thoả cả các điều kiện đối tượng ở trên. Muốn áp riêng cho nhóm người này thì thêm cài đặt mới, chỉ chọn người dùng và bỏ trống các điều kiện còn lại."
              >
                {multi(
                  "employees",
                  "Chọn người dùng áp dụng",
                  options.employees,
                )}
              </Row>
            </Section>
            <Section title="Điều kiện áp dụng">
              <Row
                title="Loại hợp đồng được tính phép"
                help="Theo quy định, tất cả hợp đồng lao động đều được tính phép. Tuy nhiên bạn hoàn toàn có thể thay đổi theo nhu cầu thực tế của công ty."
              >
                {multi(
                  "contractTypes",
                  "Loại hợp đồng được tính phép",
                  options.contracts,
                )}
              </Row>
              <Row
                title="Ngày được bắt đầu tính phép"
                help="Nhiều công ty sẽ tính phép cho nhân sự cả hợp đồng thử việc với điều kiện nhân sự đó được ký hợp đồng chính thức. Đây là công đoạn để giải quyết bài toán này"
              >
                {select("startSource", "Ngày được bắt đầu tính phép", source)}
              </Row>
              <Row
                title="Số tháng thực hiện hợp đồng để được tính phép"
                help="Ví dụ: 1 nhân sự ký hợp đồng lao động 1 năm, nhưng phải làm 3 tháng trở lên mới được tính phép. Lựa chọn này giúp bạn thực hiện điều đó."
              >
                {numeric(
                  "minimumContractMonths",
                  "Số tháng thực hiện hợp đồng để được tính phép",
                  false,
                  0,
                  600,
                  true,
                )}
              </Row>
              <Row
                title="Cho phép cộng tăng phép từ ngày"
                help="Nhiều công ty tính phép cho nhân sự cả hợp đồng thử việc với điều kiện nhân sự đó được ký hợp đồng chính thức. Hoặc yêu cầu tính phép từ tháng thứ 3 làm việc. Đây là công đoạn để giải quyết bài toán này"
              >
                {select(
                  "accrueFrom",
                  "Cho phép cộng tăng phép từ ngày",
                  choices([
                    ["probation", "Bắt đầu thử việc"],
                    [
                      "eligibility",
                      "Thực hiện tối thiểu số tháng hợp đồng tính phép",
                    ],
                  ]),
                )}
              </Row>
            </Section>
            <Section title="Thông tin chung">
              <Row
                title="Số ngày phép tối đa trong 1 năm"
                help="Theo luật những công việc hành chính là 12 ngày/năm. Tuy nhiên đối với những công việc nặng nhọc có thể lên tới 14, 15 ngày."
              >
                {numeric("annualDays", "Số ngày phép tối đa trong 1 năm")}
              </Row>
              <Row wide title="Cài đặt số phép được hưởng hàng tháng">
                <div className={styles.radios}>
                  <label>
                    <input
                      type="radio"
                      name="monthlyMode"
                      checked={p.monthlyMode === "first"}
                      onChange={() => patch({ monthlyMode: "first" })}
                    />
                    Mỗi tháng 1 phép, còn lại thì cộng vào tháng đầu
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="monthlyMode"
                      checked={p.monthlyMode === "divide"}
                      onChange={() => patch({ monthlyMode: "divide" })}
                    />
                    Lấy tổng số phép tối đa 1 năm chia đều cho 12 tháng
                  </label>
                  <p>
                    Ví dụ: Số phép trong 1 năm của nhân sự là 15 ngày, khi cài
                    đặt lấy số phép tối đa chia đều cho 12 thì mỗi tháng nhân sự
                    được nghỉ 1.25 ngày phép. Nếu chọn mỗi tháng 1 phép, còn lại
                    thì cộng vào tháng đầu thì tháng đầu nhân sự sẽ được hưởng 4
                    phép, mỗi tháng sau được hưởng 1 phép.
                  </p>
                </div>
              </Row>
              <Row
                wide
                title="Chu kỳ tính phép năm"
                help="Thường các doanh nghiệp có chu kỳ tính phép theo năm dương lịch. Tuy nhiên có 1 số trường hợp như khối trường học, sản xuất có chu kỳ tính phép không theo năm dương lịch."
              >
                <div className={styles.cycle}>
                  <MachineSelect
                    label="Tháng bắt đầu chu kỳ"
                    value={String(p.cycleMonth)}
                    options={months}
                    onChange={(v) => {
                      const m = Number(v) || 1;
                      patch({
                        cycleMonth: m,
                        cycleEndMonth: ((m + 10) % 12) + 1,
                        cycleEndYear: m === 1 ? "same" : "next",
                      });
                    }}
                  />
                  <span>đến hết tháng</span>
                  <MachineSelect
                    label="Tháng kết thúc chu kỳ"
                    value={String(p.cycleEndMonth)}
                    options={months}
                    onChange={(v) => {
                      const end = Number(v) || 12,
                        start = (end % 12) + 1;
                      patch({
                        cycleMonth: start,
                        cycleEndMonth: end,
                        cycleEndYear: start === 1 ? "same" : "next",
                      });
                    }}
                  />
                  {select(
                    "cycleEndYear",
                    "Năm kết thúc chu kỳ",
                    choices([
                      ["same", "Trong năm"],
                      ["next", "Năm sau"],
                    ]),
                  )}
                </div>
              </Row>
              <Row
                title="Ngày được thêm phép mới của tháng"
                help="Có những doanh nghiệp đầu tháng đã tính phép cho nhân viên, có những doanh nghiệp giữa tháng. Bạn hãy lựa chọn cho phù hợp với doanh nghiệp mình"
              >
                {select("grantDay", "Ngày được thêm phép mới của tháng", [
                  ...days,
                  ...choices([
                    ["start", "Đầu tháng"],
                    ["end", "Cuối tháng"],
                    ["actual_worked", "Khi đủ số ngày đi làm trong tháng"],
                  ]),
                ])}
              </Row>
              {p.grantDay === "actual_worked" && (
                <Row title="Số ngày đi làm trong tháng để được tính phép"
                  help="Chỉ tính số ngày đi làm thực tế, không tính các ngày nghỉ theo đơn...">
                  <input type="number" min={0} max={31} step="0.01" placeholder="Ngày"
                    aria-label="Số ngày đi làm trong tháng để được tính phép"
                    value={p.grantWorkedDays ?? ""}
                    onChange={e=>patch({grantWorkedDays:e.target.value === "" ? null : Number(e.target.value)})}/>
                </Row>
              )}
              <Row
                title="Ngày chốt để xác định tháng bắt đầu tính phép"
                help={<>
                  Hợp đồng đầu tiên thuộc loại được tính phép quyết định tháng bắt đầu có phép.<br />
                  • Ký trước ngày chốt thì tính từ tháng ký hợp đồng.<br />
                  • Ký từ ngày chốt trở đi thì tính từ tháng tiếp theo.<br />
                  Các tháng từ ngày bắt đầu tính phép đến trước tháng có phép (ví dụ thời gian thử việc) được xử lý theo lựa chọn phép bù bên cạnh. <LeaveGrantExample />
                </>}
              >
                {numeric(
                  "joinCutoff",
                  "Ngày chốt để xác định tháng bắt đầu tính phép",
                  true,
                  1,
                  31,
                  true,
                )}
              </Row>
              <Row title="Phép của các tháng trước đó sẽ">
                {select(
                  "previousMonths",
                  "Phép của các tháng trước đó sẽ",
                  choices([
                    ["accumulate", "Cộng dồn vào tháng sau"],
                    [
                      "exclude_contract_month",
                      "Cộng dồn vào tháng sau (không tính tháng ký HĐ)",
                    ],
                    ["discard", "Không được tính"],
                  ]),
                )}
              </Row>
              {toggle(
                "grantOnContractStart",
                "Cộng phép ngay khi bắt đầu hợp đồng được tính phép",
                "Tháng bắt đầu hợp đồng được tính phép luôn có phép: phép của tháng đó cùng phép bù các tháng trước được cộng vào đúng ngày bắt đầu hợp đồng, trước ngày này nhân sự chưa dùng được. Ngày chốt chỉ áp dụng cho tháng bắt đầu tính phép (ví dụ tháng vào làm). Các tháng sau cộng theo “Ngày được thêm phép mới của tháng”. Không áp dụng khi có cài đặt “Số tháng thực hiện hợp đồng để được tính phép”. Xem ví dụ ở mục ngày chốt phía trên.",
              )}
              {toggle(
                "bonusEnabled",
                "Cho phép hưởng phép thưởng",
                "Cài đặt cho phép nhân viên sau mỗi x tháng trong năm làm việc liên tục thì được hưởng thêm phép năm.",
              )}
              {p.bonusEnabled ? (
                <>
                  <div className={styles.inline}>
                    Sau{" "}
                    <MachineSelect
                      label="Số tháng làm liên tục"
                      value={String(p.bonusEveryMonths)}
                      options={months.map((m) => ({
                        ...m,
                        label: `${m.label} tháng`,
                      }))}
                      onChange={(v) =>
                        patch({ bonusEveryMonths: Number(v) || 1 })
                      }
                    />{" "}
                    làm việc liên tục, thưởng thêm{" "}
                    {numeric("bonusDays", "Số phép thưởng")} phép
                  </div>
                  <Row title="Tháng bắt đầu tính phép thưởng">
                    {select(
                      "bonusStart",
                      "Tháng bắt đầu tính phép thưởng",
                      choices([
                        ["hire", "Tháng nhân sự vào làm việc"],
                        ["cycle", "Tháng bắt đầu chu kỳ phép"],
                      ]),
                    )}
                  </Row>
                  <Row title="Điều kiện liên tục">
                    {select(
                      "bonusContinuity",
                      "Điều kiện liên tục",
                      choices([
                        ["calendar", "Tính theo thời gian làm việc"],
                        ["attendance", "Tính theo tháng phát sinh phép"],
                      ]),
                    )}
                  </Row>
                </>
              ) : null}
              <Row
                title="Thời gian kết thúc lũy kế (reset phép lũy kế về 0)"
                help="Ví dụ: Cài đặt là tháng 3, thì phép lũy kế, thâm niên của năm trước đến hết tháng 3 năm nay thì sẽ được reset về 0. Có thể chọn tuỳ chỉnh ngày để chọn ngày cụ thể. Không chọn nghĩa là phép sẽ không được luỹ kế."
              >
                {select("carryExpiry", "Thời gian kết thúc lũy kế", [
                  ...Array.from({ length: 36 }, (_, i) => ({
                    value: `month:${i + 1}`,
                    label:
                      i < 12
                        ? `Tháng ${i + 1} năm sau`
                        : `Luỹ kế tới ${i + 1} tháng`,
                  })),
                  { value: "custom", label: "Tuỳ chỉnh ngày" },
                  ...Array.from({ length: 3 }, (_, i) => ({
                    value: `cycle:${i + 1}`,
                    label: `Luỹ kế sau ${i + 1} tháng của chu kỳ phép`,
                  })),
                ])}
              </Row>
              {p.carryExpiry === "custom" ? (
                <Row title="Ngày kết thúc lũy kế">
                  <FormDatePicker
                    floating
                    ariaLabel="Ngày kết thúc lũy kế"
                    placeholder="dd/mm/yyyy"
                    required
                    value={
                      p.carryExpiryDate ? `${year}-${p.carryExpiryDate}` : ""
                    }
                    onValueChange={(v) =>
                      patch({ carryExpiryDate: v ? v.slice(5) : null })
                    }
                  />
                </Row>
              ) : null}
              {toggle("carryCapEnabled", "Giới hạn số phép luỹ kế tối đa")}
              {p.carryCapEnabled ? (
                <Row
                  title="Số phép phép luỹ kế tối đa"
                  help="Cài đặt này cho phép giới hạn số lượng ngày phép tối đa được luỹ kế sang năm tiếp theo."
                >
                  {numeric("carryCap", "Số phép lũy kế tối đa")}
                </Row>
              ) : null}
              {toggle(
                "carryNegative",
                "Cho phép luỹ kế phép âm",
                "Cho phép lũy kế số phép âm sang năm sau, tuy nhiên, số phép âm sẽ trừ trực tiếp vào phép năm cho đến khi bù hết phần phép âm",
              )}
              <Row
                title="Nhân sự nghỉ việc trước ngày này trong tháng thì không được phép tháng đó"
                help="Ví dụ: Nếu ngày cài đặt là 15 và bạn nghỉ vào ngày 14 tháng hiện tại thì bạn sẽ không được phép trong tháng hiện tại này."
              >
                {numeric(
                  "terminationCutoff",
                  "Ngày chốt nhân sự nghỉ việc",
                  true,
                  1,
                  31,
                  true,
                )}
              </Row>
              <Row
                title="Nhân sự nghỉ không lương quá số ngày này trong tháng thì không được hưởng phép của tháng"
                help={<>Ví dụ, nếu giới hạn là 5 ngày thì nhân sự nghỉ không lương quá 5 ngày trong tháng sẽ không được hưởng phép tháng đó.<br />Số ngày nghỉ không lương được tính từ đơn xin nghỉ, với lý do không tính công.</>}
              >
                {numeric(
                  "maxUnpaidDays",
                  "Số ngày nghỉ không lương tối đa",
                  true,
                  0,
                  31,
                )}
              </Row>
              <Row
                title="Nhân sự làm việc lớn hơn hoặc bằng số ngày trong tháng thì sẽ được hưởng phép của tháng"
                help="Ví dụ: Nếu ngày cài đặt là 20 ngày và bạn làm việc lớn hơn hoặc bằng 20 ngày trong tháng đó thì bạn sẽ được phép tháng đó."
              >
                {numeric(
                  "minimumWorkedDays",
                  "Số ngày làm việc tối thiểu",
                  true,
                  0,
                  31,
                )}
              </Row>
            </Section>
            <Section title="Cài đặt phép thâm niên">
              {toggle(
                "seniorityEnabled",
                "Cho phép hưởng phép thâm niên",
                "Cài đặt cho phép nhân viên làm lâu năm được hưởng thêm phép thâm niên",
              )}
              {p.seniorityEnabled ? (
                <>
                  <Row title="Ngày bắt đầu tính phép thâm niên">
                    {select(
                      "senioritySource",
                      "Ngày bắt đầu tính phép thâm niên",
                      source.map((o) =>
                        o.value === "hire"
                          ? { ...o, label: "Ngày bắt đầu làm việc" }
                          : o,
                      ),
                    )}
                  </Row>
                  <Row
                    title="Nhân sự nghỉ việc rồi quay lại làm việc"
                    help="Áp dụng cho mọi loại ngày bắt đầu tính phép thâm niên ở trên. Mặc định: Tính lại từ ngày quay lại làm"
                  >
                    {select(
                      "rehireMode",
                      "Nhân sự nghỉ việc rồi quay lại làm việc",
                      choices([
                        ["restart", "Tính lại từ ngày quay lại làm"],
                        ["continue", "Tính từ lần vào làm đầu tiên"],
                        [
                          "exclude_gap",
                          "Tính từ lần vào làm đầu tiên, trừ thời gian nghỉ việc",
                        ],
                      ]),
                    )}
                  </Row>
                  {p.senioritySteps.map((s, i) => (
                    <div className={styles.inline} key={i}>
                      Sau{" "}
                      <NumberField
                        label={`Số năm thâm niên ${i + 1}`}
                        value={s.years}
                        min={1}
                        max={50}
                        integer
                        onChange={(v) =>
                          patch({
                            senioritySteps: p.senioritySteps.map((s, n) =>
                              n === i ? { ...s, years: v ?? 1 } : s,
                            ),
                          })
                        }
                      />
                      {i
                        ? "năm tiếp theo, mỗi năm hưởng thêm"
                        : "năm thâm niên, mỗi năm hưởng"}
                      <NumberField
                        label={`Số phép thâm niên ${i + 1}`}
                        value={s.days}
                        onChange={(v) =>
                          patch({
                            senioritySteps: p.senioritySteps.map((s, n) =>
                              n === i ? { ...s, days: v ?? 0 } : s,
                            ),
                          })
                        }
                      />
                      phép{" "}
                      {i ? (
                        <button
                          type="button"
                          aria-label={`Xóa mốc thâm niên ${i + 1}`}
                          onClick={() =>
                            patch({
                              senioritySteps: p.senioritySteps.filter(
                                (_, n) => n !== i,
                              ),
                            })
                          }
                        >
                          <X size={17} />
                        </button>
                      ) : null}
                    </div>
                  ))}
                  <button
                    className={styles.add}
                    type="button"
                    aria-label="Thêm mốc thâm niên"
                    disabled={p.senioritySteps.length >= 20}
                    onClick={() =>
                      patch({
                        senioritySteps: [
                          ...p.senioritySteps,
                          { years: 5, days: 1 },
                        ],
                      })
                    }
                  >
                    <Plus size={17} />
                  </button>
                </>
              ) : null}
            </Section>
            <Section title="Cài đặt khác">
              {toggle(
                "advanceEnabled",
                "Cho phép ứng phép",
                <>
                  Trong 1 năm, nhân viên chỉ được phép sử dụng số phép trong
                  năm.
                  <br />
                  Cài đặt này cho phép nhân viên có thể nghỉ nhiều hơn số phép
                  năm của mình
                </>,
              )}
              {p.advanceEnabled ? (
                <>
                  <Row
                    title="Loại hợp đồng được phép ứng"
                    help="Ứng phép là 1 tính năng cho phép doanh nghiệp có thể nghỉ nhiều hơn số phép mình đang có. Hãy chọn loại hợp đồng mà doanh nghiệp bạn cho phép ứng phép (trường hợp không chọn là tất cả)."
                  >
                    {multi("advanceContracts", "Tất cả", options.contracts)}
                  </Row>
                  <Row
                    title="Số phép tối đa được ứng *"
                    help="Hãy lựa chọn số phép tối đa nhân viên có thể ứng"
                  >
                    {select(
                      "advanceMode",
                      "Số phép tối đa được ứng",
                      choices([
                        ["year", "Số phép còn lại trong năm"],
                        ["half", "Số phép còn lại của nửa năm"],
                        ["quarter", "Số phép còn lại của quý"],
                        ["future", "Số phép ứng theo tháng tương lai"],
                        ["custom", "Tùy chỉnh"],
                      ]),
                    )}
                  </Row>
                  {p.advanceMode === "custom" || !p.advanceMode ? (
                    <Row title="Số phép ứng *">
                      {numeric("advanceDays", "Số phép ứng", !p.advanceMode)}
                    </Row>
                  ) : null}
                  <Row
                    title="Số tháng thâm niên được quyền ứng phép"
                    help="Có những nhân viên ký hợp đồng lao động 1 năm và hợp đồng đó được quyền ứng phép. Tuy nhiên công ty có thể quy định nhân viên phải làm từ tháng thứ 3 mới được tính phép, công đoạn này giúp bạn giải quyết bài toán đó"
                  >
                    {numeric(
                      "advanceMinimumMonths",
                      "Số tháng thâm niên được quyền ứng phép",
                      true,
                      0,
                      600,
                      true,
                    )}
                  </Row>
                  {toggle(
                    "blockAdvanceOnTermination",
                    "Không cho ứng phép với nhân sự đã có ngày nghỉ việc",
                    "Khi nhân sự đã có quyết định thôi việc, đơn thôi việc được duyệt hoặc lịch sử công việc nghỉ việc (kể cả ngày nghỉ ở tương lai), hệ thống sẽ khoá quyền ứng phép. Nhân sự chỉ được nghỉ tối đa bằng số phép đã tích luỹ thực tế, tránh nghỉ âm phép gây khó thu hồi quỹ phép ở kỳ lương cuối. Suất phép ứng do quản trị cấp tay trước đó vẫn được giữ nguyên.",
                  )}
                </>
              ) : null}
              {toggle(
                "maternityExcluded",
                "Cài đặt trường hợp nghỉ thai sản không được tính phép",
              )}
              {p.maternityExcluded ? (
                <>
                  <Row title="Ngày mà người lao động nghỉ thai sản sau ngày này thì sẽ được tính phép của tháng đó">
                    {numeric(
                      "maternityLeaveCutoff",
                      "Ngày bắt đầu nghỉ thai sản",
                      true,
                      1,
                      31,
                      true,
                    )}
                  </Row>
                  <Row title="Ngày mà người lao động nghỉ thai sản quay trở lại trước ngày này thì sẽ được tính phép của tháng đó">
                    {numeric(
                      "maternityReturnCutoff",
                      "Ngày quay lại sau thai sản",
                      true,
                      1,
                      31,
                      true,
                    )}
                  </Row>
                </>
              ) : null}
              {toggle(
                "longUnpaidExcluded",
                "Cài đặt trường hợp nghỉ không lương dài hạn không được tính phép",
              )}
              {p.longUnpaidExcluded ? (
                <>
                  <Row title="Ngày mà người lao động nghỉ không lương dài hạn sau ngày này thì sẽ được tính phép của tháng đó">
                    {numeric(
                      "longUnpaidLeaveCutoff",
                      "Ngày bắt đầu nghỉ không lương dài hạn",
                      true,
                      1,
                      31,
                      true,
                    )}
                  </Row>
                  <Row title="Ngày mà người lao động nghỉ không lương dài hạn quay trở lại trước ngày này thì sẽ được tính phép của tháng đó">
                    {numeric(
                      "longUnpaidReturnCutoff",
                      "Ngày quay lại sau nghỉ không lương dài hạn",
                      true,
                      1,
                      31,
                      true,
                    )}
                  </Row>
                </>
              ) : null}
              {toggle(
                "deductionEnabled",
                "Cho phép khấu trừ phép theo đơn xin nghỉ",
                <>Cài đặt cho phép hệ thống tự động trừ ngày phép khi nhân sự nghỉ đủ số ngày hoặc theo các lý do được chọn,<br />với số ngày nghỉ được tính trong cùng một chu kỳ phép tháng</>,
              )}
              {p.deductionEnabled ? (
                <div className={styles.deduction}>
                  <span>Nhân sự nghỉ đủ</span>
                  {numeric(
                    "deductionEveryDays",
                    "Số ngày nghỉ để khấu trừ",
                    false,
                    0.01,
                    366,
                  )}
                  <span>ngày với lý do</span>
                  {multi("deductionReasons", "Lý do nghỉ", options.reasons)}
                  <span>sẽ trừ</span>
                  {numeric("deductionDays", "Số phép khấu trừ")}
                  <span>phép</span>
                </div>
              ) : null}
            </Section>
          </div>
        ) : null}
      </fieldset>
      <footer className={styles.footer}>
        <button className="primary-button" disabled={busy} type="submit">
          {busy ? "ĐANG CẬP NHẬT..." : "CẬP NHẬT"}
        </button>
        <Link
          className="secondary-button"
          href="/user/attendance/leave-balances"
        >
          HỦY BỎ
        </Link>
        {error ? (
          <span role="alert" className={styles.error}>
            {error}
          </span>
        ) : notice ? (
          <span role="status">{notice}</span>
        ) : null}
      </footer>
    </form>
  );
}
