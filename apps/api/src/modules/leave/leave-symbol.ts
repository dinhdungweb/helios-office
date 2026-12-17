// AT-66. The stable `code` identifies a leave type in requests and balances. Its `symbol` is what the
// company writes on the timesheet, and names the LEAVE_TYPE_<symbol> column in attendance formulas.
export type LeaveSign = { code: string; symbol?: string | null };

export const leaveSymbol = (type: LeaveSign) => type.symbol || type.code.toUpperCase();

const keyOf = (value: string) =>
  "LEAVE_TYPE_" +
  value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toUpperCase()
    .replaceAll("Đ", "D")
    .replace(/[^A-Z0-9_]/g, "_");

export const leaveTypeKey = (type: LeaveSign) => keyOf(leaveSymbol(type));

/** The name used before types had symbols. Saved formulas may still refer to it. */
export const previousLeaveTypeKey = (type: LeaveSign) => keyOf(type.code);

/** Both names of a type must be free, or a formula could read another type's days. */
export const sharesLeaveTypeKey = (a: LeaveSign, b: LeaveSign) => {
  const names = [leaveTypeKey(a), previousLeaveTypeKey(a)];
  return names.includes(leaveTypeKey(b)) || names.includes(previousLeaveTypeKey(b));
};
