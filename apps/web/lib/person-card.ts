export type PersonCard = {
  name: string; own: boolean; avatarUrl: string | null; status: { value: string; label: string } | null;
  title: string | null; code: string | null; department: string | null; email: string | null; profileId: string | null;
};

const GAP = 6;
const EDGE = 8;

/** Under the picture, or above it when the card does not fit below; always inside the window. */
export function cardPosition(anchor: { left: number; top: number; bottom: number; width: number }, card: { width: number; height: number }, view: { width: number; height: number }) {
  const centred = anchor.left + anchor.width / 2 - card.width / 2;
  const below = anchor.bottom + GAP;
  const top = below + card.height + EDGE <= view.height ? below : anchor.top - GAP - card.height;
  return { left: Math.max(EDGE, Math.min(view.width - card.width - EDGE, centred)), top: Math.max(EDGE, top) };
}

export function cardTone(status: string) {
  return status === "WORKING" ? "success" as const : status === "STOP_WORKING" ? "danger" as const : status === "WAITTING" ? "info" as const : "warning" as const;
}
