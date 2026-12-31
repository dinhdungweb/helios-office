import type { ApprovalAssignee, ApprovalStep, Request } from "@prisma/client";
import type { RequestType } from "./request-types";

export const calendarRequestTypes: string[] = [
  "checkin_out", "leave", "absence", "overtime", "business_trip", "shift_change", "shift_extension", "work_regime"
] satisfies RequestType[];
const calendarTypes = new Set<string>(calendarRequestTypes);

export function isCalendarRequest(type: string) {
  return calendarTypes.has(type);
}

type ReviewStep = Pick<ApprovalStep, "round" | "status"> & {
  assignees: Pick<ApprovalAssignee, "status">[];
};

// A second step with untouched assignees does not mean that the request is untouched.
// Skipped nodes and previous rounds (including a return for correction) do not count.
export function awaitingFirstReview(request: Pick<Request, "status" | "round">, steps: ReviewStep[]) {
  if (request.status !== "pending") return false;
  const current = steps.filter(step => step.round === request.round && step.status !== "skipped");
  return current.length > 0 && current.every(step =>
    step.status === "active" && step.assignees.every(person => person.status === "pending")
  );
}
