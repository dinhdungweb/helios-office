import type { ContractTemplate } from "./contract-templates-api";

type Source = Pick<
  ContractTemplate,
  "id" | "name" | "target" | "status" | "signing" | "contractType" | "requiresSalary"
>;

// The server has already checked the audience. Always match the selected contract, including in split view.
export function applicableForms<T extends Source>(items: T[], typeId?: string | null) {
  return items.filter(
    (t) =>
      t.status === "active" && t.target !== "appendix" && (!t.contractType || t.contractType.id === typeId),
  );
}

export function templateSearchKey(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replaceAll("đ", "d").trim();
}

export function templatePosition(
  rect: Pick<DOMRect, "left" | "right" | "top" | "bottom">,
  align: "left" | "right" | "side",
  width: number,
  height: number,
  vw: number,
  vh: number,
) {
  const side = align === "side";
  const x = side
    ? rect.right + width <= vw - 4
      ? rect.right
      : rect.left - width
    : align === "left"
      ? rect.left
      : rect.right - width;
  return {
    left: Math.max(4, Math.min(x, vw - width - 4)),
    top: Math.max(4, Math.min(side ? rect.top : rect.bottom, vh - height - 4)),
  };
}
