// "Sắp xếp bố cục" of a payroll detail page. A layout is a row of small slots, then columns that each hold small slots and one large slot.
export const payrollDetailLayouts = [
  { id: "3", label: "3 cột", top: 0, columns: [{ width: 1, small: 0 }, { width: 1, small: 0 }, { width: 1, small: 0 }] },
  { id: "2", label: "2 cột", top: 0, columns: [{ width: 1, small: 0 }, { width: 1, small: 0 }] },
  { id: "2-left", label: "2 cột (trái)", top: 0, columns: [{ width: 1, small: 0 }, { width: 2, small: 0 }] },
  { id: "2-right", label: "2 cột (phải)", top: 0, columns: [{ width: 2, small: 0 }, { width: 1, small: 0 }] },
  { id: "1", label: "1 cột", top: 0, columns: [{ width: 1, small: 0 }] },
  { id: "l1", label: "Layout 1", top: 0, columns: [{ width: 2, small: 3 }, { width: 1, small: 0 }] },
  { id: "l2", label: "Layout 2", top: 0, columns: [{ width: 1, small: 0 }, { width: 2, small: 3 }] },
  { id: "l3", label: "Layout 3", top: 4, columns: [{ width: 2, small: 0 }, { width: 1, small: 0 }] },
  { id: "l4", label: "Layout 4", top: 4, columns: [{ width: 1, small: 0 }, { width: 2, small: 0 }] },
  { id: "l5", label: "Layout 5", top: 0, columns: [{ width: 1, small: 4 }, { width: 1, small: 0 }] },
  { id: "l6", label: "Layout 6", top: 4, columns: [{ width: 1, small: 0 }, { width: 1, small: 0 }] }
] as const;

export type PayrollLayoutId = typeof payrollDetailLayouts[number]["id"];
export type PayrollDetailTab = { name: string; layout: PayrollLayoutId; zones: string[][]; mobile: string[] };

export const maxDetailTabs = 10;

export function detailLayout(id: PayrollLayoutId) {
  const layout = payrollDetailLayouts.find((item) => item.id === id)!;
  let next = layout.top;
  const range = (count: number) => Array.from({ length: count }, () => next++);
  const columns = layout.columns.map(({ width, small }) => ({ width, small: range(small), main: next++ }));
  return { top: Array.from({ length: layout.top }, (_, index) => index), columns, count: next };
}

export function emptyDetailTab(name: string): PayrollDetailTab {
  return { name, layout: "1", zones: [[]], mobile: [] };
}

// Widgets keep their column when the layout changes; what no longer fits goes to the last large slot.
export function changeDetailLayout(tab: PayrollDetailTab, id: PayrollLayoutId): PayrollDetailTab {
  const from = detailLayout(tab.layout), to = detailLayout(id);
  const mains = from.columns.map(({ main }) => main);
  const small = tab.zones.flatMap((widgets, zone) => mains.includes(zone) ? [] : [widgets]);
  const targets = [...to.top, ...to.columns.flatMap((column) => column.small)];
  const zones: string[][] = Array.from({ length: to.count }, () => []);
  mains.forEach((main, index) => zones[to.columns[Math.min(index, to.columns.length - 1)].main].push(...tab.zones[main]));
  small.forEach((widgets, index) => zones[targets[index] ?? to.columns[0].main].push(...widgets));
  return { ...tab, layout: id, zones };
}

export function moveDetailWidget(tab: PayrollDetailTab, from: { zone: number; index: number }, to: { zone: number; index?: number }): PayrollDetailTab {
  const zones = tab.zones.map((widgets) => [...widgets]);
  const [widget] = zones[from.zone]?.splice(from.index, 1) ?? [];
  if (!widget || !zones[to.zone]) return tab;
  zones[to.zone].splice(to.index ?? zones[to.zone].length, 0, widget);
  return { ...tab, zones };
}

// The widgets of a tab in the order small screens show them.
export function mobileWidgets({ zones, mobile }: PayrollDetailTab) {
  const used = [...new Set(zones.flat())];
  return [...mobile.filter((widget) => used.includes(widget)), ...used.filter((widget) => !mobile.includes(widget))];
}

export function normalizeDetailTabs(value: unknown, widgets: readonly string[], defaults: PayrollDetailTab[]): PayrollDetailTab[] {
  if (!Array.isArray(value)) return defaults;
  const tabs = value.slice(0, maxDetailTabs).flatMap((raw): PayrollDetailTab[] => {
    if (!raw || typeof raw !== "object") return [];
    const { name, layout, zones, mobile } = raw as Record<string, unknown>;
    const known = payrollDetailLayouts.find(({ id }) => id === layout);
    if (typeof name !== "string" || !name.trim() || !known || !Array.isArray(zones)) return [];
    const pick = (list: unknown) => Array.isArray(list) ? list.filter((widget): widget is string => widgets.includes(widget)).slice(0, 10) : [];
    return [{ name: name.trim().slice(0, 60), layout: known.id, zones: Array.from({ length: detailLayout(known.id).count }, (_, index) => pick(zones[index])),
      mobile: [...new Set(pick(mobile))] }];
  });
  return tabs.length ? tabs : defaults;
}

export function normalizeActionGroups<Action extends string>(value: unknown, defaults: readonly (readonly Action[])[]): Action[][] {
  if (!Array.isArray(value)) return defaults.map((group) => [...group]);
  const known = defaults.flat();
  const used = new Set<string>();
  return value.slice(0, 8).map((group) => Array.isArray(group) ? group.filter((action): action is Action => {
    if (!known.includes(action) || used.has(action)) return false;
    used.add(action);
    return true;
  }) : []);
}

export const payrollRowActionDefaults = {
  templates: [["create"], ["status"], ["edit", "delete", "copy", "detail"]],
  products: [["status"], ["edit", "delete", "copy", "detail"]]
} as const;

export const payrollDetailActionDefaults = {
  templates: [["create", "import"], ["status"], ["edit", "delete", "copy", "history"], ["layout"]],
  products: [["status"], ["edit", "delete", "copy", "history"], ["layout"]]
} as const;

export const payrollDetailTabDefaults: Record<"templates" | "products", PayrollDetailTab[]> = {
  templates: [{ name: "Chi tiết", layout: "2-right", zones: [["info", "columns"], ["history"]], mobile: [] }],
  products: [{ name: "Chi tiết", layout: "2-right", zones: [["info", "rates"], ["history"]], mobile: [] }]
};

export type PayrollRecordKind = keyof typeof payrollDetailTabDefaults;
export type PayrollRowAction = "create" | "status" | "edit" | "delete" | "copy" | "detail";
export type PayrollDetailActionKey = "create" | "import" | "status" | "edit" | "delete" | "copy" | "history" | "layout";
