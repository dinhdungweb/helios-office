import { PERSONAL_STATISTIC_KEYS, personalStatisticRows, personalStatistics } from "./attendance-personal-statistics";
import { compileTemplateFormulas, evaluateTemplateFormulas } from "./attendance-template-formulas";
import { projectPersonalTemplate } from "./attendance-template-personal.service";

const formula = (key: string, expression: string, extra = {}) =>
  ({ scope: "MONTH", kind: "formula", key, label: key, expression, result: "number", personal: false, company: true, description: "", ...extra });
const figures = (overrides: Record<string, number | null> = {}) => personalStatistics(key => key in overrides ? overrides[key] : 0);
const evaluate = (rows: ReturnType<typeof formula>[]) => evaluateTemplateFormulas(
  compileTemplateFormulas(rows), [{ date: "2026-12-01", source: null, values: { WORKDAY: 1 } }], ["2026-12-01"], { shift: null, overtime: null } as never
);

describe("AT-24 personal timesheet statistics", () => {
  it("lists every figure in the 1Office order, with fines in đồng", () => {
    const rows = personalStatisticRows([{ statistics: figures({ CAL_FINE_LATE: 12345 }) }]);
    expect(rows.map(row => row.key)).toEqual([...PERSONAL_STATISTIC_KEYS]);
    expect(rows.every(row => row.label)).toBe(true);
    expect(rows.filter(row => row.unit === "₫").map(row => row.label)).toEqual([
      "Tiền phạt đi muộn", "Tiền phạt về sớm", "Tiền phạt nghỉ không lý do", "Tiền phạt quên check in/out", "Tiền phạt chấm công"
    ]);
    expect(rows.find(row => row.key === "CAL_FINE_LATE")).toMatchObject({ value: 12345, unit: "₫" });
  });

  it("reads fines set by a template and totals them; without formulas they are zero", () => {
    const fined = personalStatistics(evaluate([formula("CAL_FINE_LATE", "12345"), formula("CAL_FINE_SOON", "222")]).figure);
    expect(fined).toMatchObject({ CAL_FINE_LATE: 12345, CAL_FINE_SOON: 222, CAL_FINE: 12567, CAL_FINE_NO_CHECKINOUT: 0 });
    expect(personalStatistics(evaluate([]).figure)).toMatchObject({ CAL_FINE_LATE: 0, CAL_FINE: 0 });
  });

  it("adds split rows but keeps one standard for the cycle, and never hides an unknown part", () => {
    const value = (first: Record<string, number | null>, second: Record<string, number | null>, key: string) =>
      personalStatisticRows([{ statistics: figures(first) }, { statistics: figures(second) }]).find(row => row.key === key)?.value;
    expect(value({ CAL_FINE: 100 }, { CAL_FINE: 50 }, "CAL_FINE")).toBe(150);
    expect(value({ NUMBER_WORKDAY: 26 }, { NUMBER_WORKDAY: 26 }, "NUMBER_WORKDAY")).toBe(26);
    expect(value({ CAL_FINE: 100 }, { CAL_FINE: null }, "CAL_FINE")).toBeNull();
  });

  const report = (statistics?: object) => ({
    template: { id: "t", name: "Own", formulaRows: [
      formula("CAL_FINE_LATE", "12345", { personal: true }), formula("CAL_FINE_SOON", "222"),
      formula("OWN", "7", { kind: "column", personal: true })
    ] },
    display: "work_shift", from: "2026-12-01", to: "2026-12-31", dates: [],
    items: [{ employee: { id: "self" }, segment: null, totalUnits: 1, aggregates: {}, formulaValues: { OWN: 7, CAL_FINE_LATE: 12345 }, formulaTotals: {}, formulaIssues: [], cells: [], statistics },
      { employee: { id: "other" }, segment: null, totalUnits: 1, aggregates: {}, formulaValues: {}, formulaTotals: {}, formulaIssues: [], cells: [], statistics: figures({ CAL_FINE: 987654 }) }]
  });

  it("shows a standard figure even when its personal setting is off, once, and only the employee's own", () => {
    const result = projectPersonalTemplate(report(figures({ CAL_FINE_LATE: 12345, CAL_FINE_SOON: 222, CAL_FINE: 12567 })) as never, "self", null);
    expect(result.statistics.filter(row => row.value).map(row => row.key)).toEqual(["CAL_FINE_LATE", "CAL_FINE_SOON", "CAL_FINE"]);
    expect(result.columns.map(column => column.key)).toEqual(["OWN"]);
    expect(JSON.stringify(result)).not.toContain("987654");
  });

  it("keeps the chosen columns of a period closed before the list existed", () => {
    const result = projectPersonalTemplate(report() as never, "self", new Date());
    expect(result.statistics).toEqual([]);
    expect(result.columns.map(column => column.key)).toEqual(["CAL_FINE_LATE", "OWN"]);
  });
});
