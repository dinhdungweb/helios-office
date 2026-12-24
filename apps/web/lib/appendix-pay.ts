const amounts = new Intl.NumberFormat("en-US");

export function appendixAmount(amount: number, unit?: string | null) {
  const label = unit === "day" ? "Ngày" : unit === "month" ? "Tháng" : unit === "year" ? "Năm" : null;
  return amounts.format(amount) + (label ? " / " + label : "");
}

export function appendixMask(period: { names: string[]; appendixId?: string; allowanceNames?: string[] }, name: string) {
  if (!period.names.includes(name)) return "--";
  return period.appendixId && period.allowanceNames?.includes(name) ? "****" : "*****";
}
