import type { ScopeLevel } from "../../common/data-scope/data-scope.types";

// AT-48: 1Office "Quyền được tạo mới Quản lý ngày nghỉ" options, as stored on AttendancePolicy.
export const HOLIDAY_CREATE_SCOPES = ["all", "company", "branch", "department"] as const;
export type HolidayCreateScope = (typeof HOLIDAY_CREATE_SCOPES)[number];

// Which Trial option a manager's attendance data scope counts as. Helios has one company, so
// "Quản lý tất cả" and "Quản lý công ty" both mean the company-wide scope.
function optionsFor(level: ScopeLevel): HolidayCreateScope[] {
  switch (level) {
    case "company":
      return ["all", "company"];
    case "branch":
      return ["branch"];
    case "department":
    case "department_tree":
      return ["department"];
    case "self":
      return [];
  }
}

// Empty list = everyone with the create permission may create (Trial: "Bỏ trống thì ai có quyền Tạo mới đều tạo được").
export function canCreateHoliday(allowed: string[], level: ScopeLevel) {
  return allowed.length === 0 || optionsFor(level).some((option) => allowed.includes(option));
}
