import { BadRequestException, Injectable, OnModuleInit } from "@nestjs/common";
import type { Request } from "@prisma/client";
import { RequestTypeRegistry, type ConditionFieldDef, type RequestSummary, type RequestTypeHandler } from "../approvals/engine/request-types";
import { parsePayload } from "../attendance-requests/request-day";
import { ProposalPayloadDto, type ProposalKind } from "./proposals.dto";

export const PROPOSAL_KIND_LABEL: Record<ProposalKind, string> = { purchase: "Đề xuất mua sắm", advance: "Đề nghị tạm ứng", payment: "Đề nghị thanh toán", other: "Đề xuất khác" };

export type ProposalItem = { name: string; quantity: number; unitPrice: number; unit: string | null; note: string | null; amount: number };
export type ProposalPayload = {
  kind: ProposalKind;
  kindLabel: string;
  title: string;
  items: ProposalItem[];
  totalAmount: number;
  neededBy: string | null;
  payee: string | null;
  paymentDetails: string | null;
  description: string | null;
};

export function proposalPayloadOf(request: Pick<Request, "payload">): ProposalPayload {
  const payload = (request.payload ?? {}) as Partial<ProposalPayload>;
  const kind = payload.kind ?? "other";
  return {
    kind,
    kindLabel: PROPOSAL_KIND_LABEL[kind],
    title: payload.title ?? "",
    items: payload.items ?? [],
    totalAmount: payload.totalAmount ?? 0,
    neededBy: payload.neededBy ?? null,
    payee: payload.payee ?? null,
    paymentDetails: payload.paymentDetails ?? null,
    description: payload.description ?? null
  };
}

// Whole VND: amounts are computed in integers so 0.1 + 0.2 never shows up on a payment.
const amountOf = (quantity: number, unitPrice: number) => Math.round(quantity * 100 * unitPrice) / 100;

// LV-23: general proposals — purchase, cash advance, payment, other — with line items and a total.
// The kind (subType) and the total (condition field "amount") let a workflow route by value, e.g.
// above 10 million to the director. Approval has no side effect yet (finance comes with Phase 5).
@Injectable()
export class ProposalRequestHandler implements RequestTypeHandler<ProposalPayload>, OnModuleInit {
  readonly type = "proposal" as const;

  constructor(private readonly registry: RequestTypeRegistry) {}

  onModuleInit() {
    this.registry.register(this);
  }

  async prepare(raw: unknown): Promise<{ payload: ProposalPayload; summary: RequestSummary }> {
    const dto = await parsePayload(ProposalPayloadDto, raw, "Thông tin đề xuất chưa hợp lệ: cần loại, tiêu đề và ít nhất một hạng mục (tên, số lượng, đơn giá).");
    if (dto.kind === "payment" && !dto.payee?.trim()) throw new BadRequestException("Đề nghị thanh toán cần ghi người / đơn vị nhận tiền.");

    const items: ProposalItem[] = dto.items.map((item) => ({
      name: item.name.trim(),
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      unit: item.unit?.trim() || null,
      note: item.note?.trim() || null,
      amount: amountOf(item.quantity, item.unitPrice)
    }));
    const totalAmount = Math.round(items.reduce((sum, item) => sum + item.amount, 0));
    const payload: ProposalPayload = {
      kind: dto.kind,
      kindLabel: PROPOSAL_KIND_LABEL[dto.kind],
      title: dto.title.trim(),
      items,
      totalAmount,
      neededBy: dto.neededBy ?? null,
      payee: dto.payee?.trim() || null,
      paymentDetails: dto.paymentDetails?.trim() || null,
      description: dto.description?.trim() || null
    };
    const neededBy = dto.neededBy ? new Date(`${dto.neededBy}T00:00:00.000Z`) : null;
    return {
      payload,
      // Request.quantity is Decimal(8,2), too small for VND: the total stays in the payload.
      summary: { title: `${payload.kindLabel}: ${payload.title}`, subType: dto.kind, fromDate: neededBy, toDate: neededBy, quantity: null, unit: null }
    };
  }

  conditionFields(): ConditionFieldDef[] {
    return [
      { key: "amount", label: "Tổng tiền đề xuất (VND)", kind: "number" },
      { key: "proposal_kind", label: "Loại đề xuất (purchase / advance / payment / other)", kind: "text" },
      { key: "item_count", label: "Số hạng mục", kind: "number" }
    ];
  }

  conditionRecord(request: Request) {
    const payload = proposalPayloadOf(request);
    return { amount: payload.totalAmount, proposal_kind: payload.kind, item_count: payload.items.length };
  }
}
