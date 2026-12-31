import { Prisma } from "@prisma/client";
import { PayrollDecimal } from "./payroll-expression";

type Department = { id: string; name: string; parentId: string | null };
type Row = {
  employee: {
    department: { id: string; name: string; businessUnit: string | null; businessUnitItem?: { name: string } | null };
    position: { id: string; name: string } | null;
    jobTitle: { id: string; name: string } | null;
  };
  currency: string;
  grossAmount: Prisma.Decimal | null;
  netAmount: Prisma.Decimal;
  calculation: { totals: Record<string, string> } | null;
  imported: Record<string, string>;
};

type Group = {
  label: string;
  currency: string;
  count: number;
  gross: Prisma.Decimal | null;
  net: Prisma.Decimal;
  values: Map<string, Prisma.Decimal>;
  samples: Map<string, number>;
};
type SummaryRule = "sum" | "min" | "max" | "average";

function addToGroup(groups: Map<string, Group>, id: string, label: string, row: Row, values: [string, Prisma.Decimal][], rules: Record<string, SummaryRule>) {
  const key = JSON.stringify([id, row.currency]);
  const group = groups.get(key) ?? {
    label, currency: row.currency, count: 0, gross: new PayrollDecimal(0), net: new PayrollDecimal(0),
    values: new Map<string, Prisma.Decimal>(), samples: new Map<string, number>()
  };
  group.count += 1;
  group.gross = group.gross !== null && row.grossAmount !== null ? group.gross.plus(row.grossAmount) : null;
  group.net = group.net.plus(row.netAmount);
  for (const [column, value] of values) {
    const current = group.values.get(column), rule = rules[column] ?? "sum";
    group.values.set(column, current === undefined ? value : rule === "min" ? PayrollDecimal.min(current, value)
      : rule === "max" ? PayrollDecimal.max(current, value) : current.plus(value));
    group.samples.set(column, (group.samples.get(column) ?? 0) + 1);
  }
  groups.set(key, group);
}

function serialize(key: string, group: Group, rules: Record<string, SummaryRule>) {
  return {
    id: key, label: group.label, currency: group.currency, count: group.count,
    gross: group.gross?.toFixed() ?? null, net: group.net.toFixed(),
    values: Object.fromEntries([...group.values].map(([column, value]) => [column,
      (rules[column] === "average" ? value.dividedBy(group.samples.get(column)!) : value).toFixed()]))
  };
}

export function summarizePayrollRows(rows: Row[], keys: { calculation: string[]; excel: string[]; aggregates?: Record<string, SummaryRule> }, departments: Department[]) {
  const rules = keys.aggregates ?? {};
  const directory = new Map(departments.map((department) => [department.id, department]));
  const direct = new Map<string, Group>();
  const departmentTree = new Map<string, Group>();
  const other = {
    position: new Map<string, Group>(),
    jobTitle: new Map<string, Group>(),
    businessUnit: new Map<string, Group>(),
    currency: new Map<string, Group>()
  };
  for (const row of rows) {
    const sources = [
      { prefix: "calc", keys: keys.calculation, values: row.calculation?.totals },
      { prefix: "excel", keys: keys.excel, values: row.imported }
    ];
    const values: [string, Prisma.Decimal][] = [];
    for (const source of sources) for (const key of source.keys) {
      const value = source.values?.[key];
      if (typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value)) {
        values.push([`${source.prefix}_${key}`, new PayrollDecimal(value)]);
      }
    }
    const { department, position, jobTitle } = row.employee;
    addToGroup(direct, department.id, department.name, row, values, rules);
    const visited = new Set<string>();
    let node: Department | undefined = directory.get(department.id) ?? { ...department, parentId: null };
    while (node && !visited.has(node.id)) {
      addToGroup(departmentTree, node.id, node.name, row, values, rules);
      visited.add(node.id);
      node = node.parentId ? directory.get(node.parentId) : undefined;
    }
    addToGroup(other.position, position?.id ?? "", position?.name ?? "Chưa có vị trí", row, values, rules);
    addToGroup(other.jobTitle, jobTitle?.id ?? "", jobTitle?.name ?? "Chưa có chức vụ", row, values, rules);
    addToGroup(other.businessUnit, department.businessUnit ?? "", department.businessUnitItem?.name ?? department.businessUnit ?? "Chưa có khối nghiệp vụ", row, values, rules);
    addToGroup(other.currency, row.currency, row.currency, row, values, rules);
  }
  const sorted = (groups: Map<string, Group>) => [...groups].sort(([, a], [, b]) =>
    a.label.localeCompare(b.label, "vi") || a.currency.localeCompare(b.currency));
  const format = (groups: Map<string, Group>) => sorted(groups).map(([key, group]) => serialize(key, group, rules));
  const byParent = new Map<string | null, [string, Group][]>();
  for (const entry of sorted(departmentTree)) {
    const [id, currency] = JSON.parse(entry[0]) as [string, string];
    const parentId = directory.get(id)?.parentId;
    const candidate = parentId ? JSON.stringify([parentId, currency]) : null;
    const parent = candidate && departmentTree.has(candidate) && candidate !== entry[0] ? candidate : null;
    const siblings = byParent.get(parent) ?? [];
    siblings.push(entry);
    byParent.set(parent, siblings);
  }
  const seen = new Set<string>();
  const tree: (ReturnType<typeof serialize> & { depth: number; hasChildren: boolean })[] = [];
  function visit([key, group]: [string, Group], depth: number) {
    if (seen.has(key)) return;
    seen.add(key);
    const children = byParent.get(key) ?? [];
    tree.push({ ...serialize(key, group, rules), depth, hasChildren: children.length > 0 });
    for (const child of children) visit(child, depth + 1);
  }
  for (const entry of byParent.get(null) ?? []) visit(entry, 0);
  for (const entry of sorted(departmentTree)) visit(entry, 0);
  return {
    departments: format(direct).map(({ label, currency, count, gross, net }) => ({ department: label, currency, count, gross, net })),
    summaries: { department: tree, position: format(other.position), jobTitle: format(other.jobTitle),
      businessUnit: format(other.businessUnit), currency: format(other.currency) }
  };
}
