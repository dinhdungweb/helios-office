import { Injectable } from "@nestjs/common";
import type { Prisma, Request } from "@prisma/client";
import type { AuthenticatedUser } from "../../auth/auth.types";

// What each request type adds to the engine (docs/design/approval-engine.md §6). A type's module
// registers its handler on init; the engine and the requests API look handlers up by type.

export const REQUEST_TYPES = ["leave", "absence", "overtime", "checkin_out", "shift_change", "shift_extension", "shift_registration", "work_regime", "resignation", "business_trip", "proposal", "personnel_decision", "profile_change", "payroll_cycle", "shift_assignment_plan", "labor_contract"] as const;
export type RequestType = (typeof REQUEST_TYPES)[number];

export const REQUEST_WORKFLOW_OBJECT = "requests";
export const REQUEST_WORKFLOW_TYPES = REQUEST_TYPES.filter((type) =>
  type !== "personnel_decision" && type !== "profile_change" && type !== "payroll_cycle" && type !== "shift_assignment_plan" && type !== "labor_contract"
);

export function isRequestWorkflowType(value: string) {
  return REQUEST_WORKFLOW_TYPES.some((type) => type === value);
}

// Prefix of the request code, e.g. NP-2026-000123.
export const REQUEST_CODE_PREFIX: Record<RequestType, string> = {
  leave: "NP",
  absence: "VM",
  overtime: "LT",
  checkin_out: "GT",
  shift_change: "DC",
  shift_extension: "TC",
  shift_registration: "DKC",
  work_regime: "CD",
  resignation: "TV",
  business_trip: "CT",
  proposal: "DX",
  personnel_decision: "QD",
  profile_change: "HS",
  payroll_cycle: "BL",
  labor_contract: "HD",
  shift_assignment_plan: "PCA"
};

export const REQUEST_TYPE_LABEL: Record<RequestType, string> = {
  leave: "Đơn xin nghỉ",
  absence: "Đơn vắng mặt",
  overtime: "Đơn làm thêm",
  checkin_out: "Đơn giải trình chấm công",
  shift_change: "Đơn đổi ca",
  shift_extension: "Đơn tăng ca",
  shift_registration: "Đơn đăng ký ca",
  work_regime: "Đơn làm theo chế độ",
  resignation: "Đơn xin thôi việc",
  business_trip: "Đơn công tác",
  proposal: "Đề xuất",
  personnel_decision: "Quyết định nhân sự",
  profile_change: "Đề nghị cập nhật hồ sơ",
  payroll_cycle: "Bảng lương",
  labor_contract: "Hợp đồng lao động",
  shift_assignment_plan: "Phân ca làm việc"
};

export function isRequestType(value: unknown): value is RequestType {
  return typeof value === "string" && (REQUEST_TYPES as readonly string[]).includes(value);
}

export type ConditionFieldDef = { key: string; label: string; kind: "number" | "text" | "date" | "boolean" };

// Summary columns stored on Request for lists, calendars and conditions.
export type RequestSummary = {
  title: string;
  subType?: string | null;
  fromDate?: Date | null;
  toDate?: Date | null;
  quantity?: number | null;
  unit?: "day" | "hour" | null;
};

export type HandlerContext = {
  tx: Prisma.TransactionClient;
  requesterId: string;
  actorId?: string;
  actorSession?: AuthenticatedUser;
  // Work to run once the transaction has committed (e.g. recalculating attendance, which reads
  // through its own connection). Failures are logged, never undo the request.
  defer?: (label: string, run: () => Promise<unknown>) => void;
};

export interface RequestTypeHandler<P = Record<string, unknown>> {
  type: RequestType;
  // Created and edited only through the type's own API (which checks permissions the generic
  // requests API does not know), e.g. personnel decisions (HR-19).
  internalOnly?: boolean;
  // The requester decides their own step whatever the workflow's selfApproval says (AT-58, like Trial).
  allowSelfApproval?: boolean;
  // Rejecting asks for an opinion but does not require one (AT-58, like Trial).
  rejectWithoutReason?: boolean;
  // Validates and normalises the payload (throws BadRequestException with a reason the user can act on).
  prepare(payload: unknown, context: HandlerContext & { requestId?: string }): Promise<{ payload: P; summary: RequestSummary }>;
  conditionFields(): ConditionFieldDef[];
  conditionRecord(request: Request): Record<string, unknown>;
  present?(request: Request, user: AuthenticatedUser): Promise<{ payload: Record<string, unknown>; canDecide?: boolean; canCancel?: boolean }>;
  authorizeDecision?(request: Request, context: HandlerContext): Promise<void>;
  // Submitted (also resubmitted): e.g. reserve leave days.
  onSubmitted?(request: Request, context: HandlerContext): Promise<void>;
  // Rejected, returned, recalled or cancelled before approval: release what onSubmitted took.
  onWithdrawn?(request: Request, context: HandlerContext): Promise<void>;
  // Final cancellation of a pending, returned or recalled draft, after the
  // versioned transition. Unlike withdrawal this cannot be resubmitted.
  onCancelledBeforeApproval?(request: Request, context: HandlerContext): Promise<void>;
  // Optional approver edits, accepted only when this decision completes approval.
  // The handler validates the entire input; its payload is saved atomically with approval.
  prepareApproval?(request: Request, input: unknown, context: HandlerContext): Promise<P>;
  // Runs in the same transaction as the final approval.
  onApproved?(request: Request, context: HandlerContext): Promise<void>;
  // HR cancels an approved request.
  onCancelledAfterApproval?(request: Request, context: HandlerContext): Promise<void>;
  // Work dates the request touches, checked against locked attendance periods.
  affectedDates?(request: Request): string[];
}

@Injectable()
export class RequestTypeRegistry {
  private readonly handlers = new Map<string, RequestTypeHandler>();

  register<P>(handler: RequestTypeHandler<P>) {
    this.handlers.set(handler.type, handler as unknown as RequestTypeHandler);
  }

  get(type: string): RequestTypeHandler | undefined {
    return this.handlers.get(type);
  }

  require(type: string): RequestTypeHandler {
    const handler = this.handlers.get(type);
    if (!handler) throw new Error(`No handler registered for request type ${type}`);
    return handler;
  }

  types() {
    return [...this.handlers.keys()];
  }
}
