import type { Request } from "@prisma/client";
import type { FlowDefinition } from "./flow";

export function shiftExchangeOf(request: Pick<Request, "type" | "payload">) {
  if (request.type !== "shift_change") return undefined;
  const payload = request.payload as { date?: string; exchange?: { employeeId: string; date: string; employeeName?: string } };
  return payload?.exchange;
}

export function shiftConsentEmployee(request: Pick<Request, "type" | "payload" | "requesterId">) {
  const employeeId = shiftExchangeOf(request)?.employeeId;
  return employeeId && employeeId !== request.requesterId ? employeeId : undefined;
}

export const shiftConsentNode = (id: string) => `shift-consent-${id}`;

export function withShiftConsent(flow: FlowDefinition, request: Pick<Request, "id" | "type" | "payload" | "requesterId">): FlowDefinition {
  const employeeId = shiftConsentEmployee(request);
  if (!employeeId) return flow;
  const id = shiftConsentNode(request.id);
  const name = "Đồng nghiệp xác nhận đổi ca";
  return {
    ...flow,
    nodes: [...flow.nodes, { id, type: "approval", label: name, approvalConfig: { name, approverId: employeeId, allowForward: false, allowReturn: false } }],
    edges: [{ source: "start", target: id }, ...flow.edges.map((edge) => edge.source === "start" ? { ...edge, source: id } : edge)]
  };
}
