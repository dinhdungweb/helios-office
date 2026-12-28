import { BadRequestException, Injectable, type OnModuleInit } from "@nestjs/common";
import { ImportExportRegistry } from "../../common/import-export/import-export.registry";
import type { CellValue, ExportHandler, TransferContext } from "../../common/import-export/import-export.types";
import { attendanceListColumns } from "../../common/import-export/spreadsheet";
import { localDate } from "../attendance/engine/zoned-time";
import { parseReportFilter } from "../leave/leave-report-filter";
import type { PlanListQuery } from "./shift-planning.controller";
import { PLAN_EXPORT_TYPE, PLAN_FILTER_FIELDS, ShiftPlanningService } from "./shift-planning.service";
import { ATTENDANCE_SETUP_PERMISSION } from "./shifts.controller";

type Plan = Awaited<ReturnType<ShiftPlanningService["planList"]>>["items"][number];
type Params = { query: PlanListQuery; fields: string[]; ids?: string[] };

const KINDS = { groups: "Phân ca cho phòng ban, vị trí", individual: "Phân ca cho cá nhân", mobile: "Phân ca lưu động cho cá nhân" };
const CATEGORIES = { regular: "Hành chính", rotating: "Ca kíp" };
const MODES = { weekly: "Lặp theo tuần", fixed: "Theo ngày cố định", cycle: "Lặp theo chu kỳ ngày", range: "Theo khoảng ngày" };
const STATUSES = { draft: "Nháp", pending: "Chờ duyệt", returned: "Bị trả lại", approved: "Đã thay thế", rejected: "Không duyệt", cancelled: "Đã huỷ" };
const SORTS = ["title", "kind", "category", "from", "to", "active", "createdAt", "mode"];

const vietnamese = (date: string) => date.split("-").reverse().join("/");
const calendar = (date: Date) => vietnamese(date.toISOString().slice(0, 10));
const localDay = (date: Date) => vietnamese(localDate(date.getTime(), "Asia/Ho_Chi_Minh"));
const join = (values: string[]) => [...new Set(values)].join(", ") || "--";

function status({ active, withdrawnAt, approvalRequest }: Plan) {
  if (active) return "Đã duyệt";
  if (withdrawnAt) return STATUSES.pending;
  if (!approvalRequest) return "Ngừng áp dụng";
  return approvalRequest.needsAttention && approvalRequest.status !== "approved" ? "Cần xử lý quy trình" : STATUSES[approvalRequest.status];
}
function steps({ approvalRequest }: Plan) {
  const current = approvalRequest?.steps.filter(({ round }) => round === approvalRequest.round) ?? [];
  const active = current.filter((step) => step.status === "active");
  return (active.length ? active : current.slice(-1)).map(({ name }) => name).join(", ") || "--";
}
const reviewers = ({ approvalRequest }: Plan) => approvalRequest?.steps.filter(({ round }) => round === approvalRequest.round).flatMap(({ assignees }) => assignees) ?? [];

// The same columns, in the same order, as the list "Phân ca làm việc" (web: lib/shift-plan-columns.ts).
const COLUMNS: { key: string; header: string; width: number; value: (plan: Plan) => CellValue }[] = [
  { key: "title", header: "Tiêu đề", width: 40, value: (plan) => plan.title },
  { key: "kind", header: "Kiểu phân ca", width: 30, value: (plan) => KINDS[plan.kind] },
  { key: "category", header: "Loại ca", width: 14, value: (plan) => CATEGORIES[plan.category] },
  { key: "from", header: "Từ ngày", width: 14, value: (plan) => calendar(plan.from) },
  { key: "to", header: "Đến ngày", width: 14, value: (plan) => plan.to ? calendar(plan.to) : "--" },
  { key: "active", header: "Trạng thái", width: 16, value: status },
  { key: "step", header: "Bước duyệt", width: 24, value: steps },
  { key: "createdAt", header: "Ngày tạo", width: 14, value: (plan) => localDay(plan.createdAt) },
  { key: "departments", header: "Phòng ban", width: 40, value: (plan) => join(plan.departments) },
  { key: "id", header: "ID phân ca", width: 38, value: (plan) => plan.id },
  { key: "positions", header: "Vị trí", width: 24, value: (plan) => join(plan.positions) },
  { key: "jobTitles", header: "Chức vụ", width: 24, value: (plan) => join(plan.jobTitles) },
  { key: "people", header: "Nhân sự", width: 30, value: (plan) => join(plan.people) },
  { key: "mode", header: "Phân công", width: 22, value: (plan) => MODES[plan.mode] },
  { key: "reviewers", header: "Danh sách người duyệt", width: 26, value: (plan) => join(reviewers(plan).map(({ employee }) => employee.fullName)) },
  { key: "approvedBy", header: "Người đã duyệt", width: 24, value: (plan) => join(reviewers(plan).filter((reviewer) => reviewer.status === "approved").map(({ employee }) => employee.fullName)) },
  { key: "approvedAt", header: "Ngày duyệt", width: 14, value: (plan) => plan.approvalRequest?.decidedAt ? localDay(plan.approvalRequest.decidedAt) : "--" },
  { key: "creator", header: "Người tạo", width: 22, value: (plan) => plan.creator ?? "--" },
  { key: "autoAttendance", header: "Tự động chấm công", width: 20, value: (plan) => plan.autoAttendance === null ? "--" : plan.autoAttendance ? "Có" : "Không" },
  { key: "fileCount", header: "Số tệp đính kèm", width: 18, value: (plan) => plan.fileCount }
];

function list(raw: unknown, max: number) {
  let items = raw;
  try { if (typeof raw === "string") items = JSON.parse(raw); } catch { items = null; }
  if (!Array.isArray(items) || !items.length || items.length > max || new Set(items).size !== items.length
    || items.some((item) => typeof item !== "string" || !item || item.length > 100)) throw new BadRequestException("Lựa chọn không hợp lệ.");
  return items as string[];
}

// AT-58: "Export" of Phân ca làm việc runs in the background, which is what fills its export history.
@Injectable()
export class ShiftPlanExportHandler implements ExportHandler<Params>, OnModuleInit {
  readonly type = PLAN_EXPORT_TYPE;
  readonly title = "Phân ca làm việc";
  readonly permissionKeys = [ATTENDANCE_SETUP_PERMISSION];
  readonly columns = COLUMNS.map(({ key, header, width }) => ({ key, header, width }));

  constructor(private readonly planning: ShiftPlanningService, private readonly registry: ImportExportRegistry) {}
  onModuleInit() { this.registry.registerExport(this); }

  parseParams(value: unknown): Params {
    const raw = (value ?? {}) as Record<string, unknown>;
    const fields = raw.fields === undefined ? COLUMNS.map(({ key }) => key) : list(raw.fields, COLUMNS.length);
    if (fields.some((key) => !COLUMNS.some((column) => column.key === key))) throw new BadRequestException("Trường xuất không hợp lệ.");
    const choice = (key: string, allowed: string[]) => {
      const chosen = raw[key];
      if (chosen === undefined || chosen === "") return undefined;
      if (typeof chosen !== "string" || !allowed.includes(chosen)) throw new BadRequestException("Bộ lọc không hợp lệ.");
      return chosen;
    };
    const text = (key: string, max: number) => {
      const entered = raw[key];
      if (entered === undefined || entered === "") return undefined;
      if (typeof entered !== "string" || entered.length > max) throw new BadRequestException("Bộ lọc không hợp lệ.");
      return entered;
    };
    const filter = text("filter", 24000);
    parseReportFilter(filter, PLAN_FILTER_FIELDS);
    const query = {
      q: text("q", 160), filter, kind: choice("kind", Object.keys(KINDS)), status: choice("status", ["pending"]),
      sort: choice("sort", SORTS), direction: choice("direction", ["asc", "desc"]), export: "all"
    } as PlanListQuery;
    return { query, fields, ...(raw.ids === undefined ? {} : { ids: list(raw.ids, 200) }) };
  }

  async rows({ query, fields, ids }: Params, { scope }: TransferContext) {
    const { items } = await this.planning.planList(scope, query);
    const chosen = ids ? items.filter(({ id }) => ids.includes(id)) : items;
    return chosen.map((plan) => Object.fromEntries(fields.map((key) => [key, COLUMNS.find((column) => column.key === key)!.value(plan)])));
  }

  async sheets(params: Params, context: TransferContext) {
    const rows = await this.rows(params, context);
    const columns = attendanceListColumns(params.fields.map((key) => this.columns.find((column) => column.key === key)!), rows);
    return [{ title: "Phân ca làm việc", layout: "attendance-list" as const, columns, rows }];
  }

  fileName() { return "phan-ca-lam-viec.xlsx"; }
}
