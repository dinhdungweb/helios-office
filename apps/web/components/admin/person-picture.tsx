"use client";

import type { Route } from "next";
import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { RequestPersonAvatar } from "@/components/user/request-person-avatar";
import { Badge } from "@/components/ui/badge";
import { IdentificationBadge, User } from "@/lib/icons";
import { cardPosition, cardTone, type PersonCard } from "@/lib/person-card";
import { getPersonCardAction } from "@/lib/person-card-actions";
import css from "./person-picture.module.css";

/** Who created, changed or closed a row: a picture that opens the person's card, or "--" for the system. */
export function PersonPicture({ accountId, name, avatarUrl }: { accountId?: string | null; name?: string | null; avatarUrl?: string | null }) {
  if (!name) return <>--</>;
  const picture = <><RequestPersonAvatar person={{ fullName: name, avatarUrl: avatarUrl ?? null }} /><span className="sr-only">{name}</span></>;
  return accountId ? <CardTrigger accountId={accountId}>{picture}</CardTrigger> : <span title={name}>{picture}</span>;
}

const OPEN_DELAY = 250;
const CLOSE_DELAY = 200;

function CardTrigger({ accountId, children }: { accountId: string; children: React.ReactNode }) {
  const [card, setCard] = useState<PersonCard | null>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Every open or close starts a new turn, so a late answer cannot open a card that was left.
  const turn = useRef(0);
  const id = useId();

  const close = () => {
    clearTimeout(timer.current);
    turn.current += 1;
    setCard(null);
    setPlace(null);
  };
  const open = (delay: number) => {
    clearTimeout(timer.current);
    if (card) return;
    const mine = ++turn.current;
    timer.current = setTimeout(async () => {
      const found = await getPersonCardAction(accountId);
      if (found && turn.current === mine) setCard(found);
    }, delay);
  };
  const leave = () => {
    clearTimeout(timer.current);
    if (!card) turn.current += 1;
    timer.current = setTimeout(close, CLOSE_DELAY);
  };
  const stay = () => clearTimeout(timer.current);

  useEffect(() => () => { clearTimeout(timer.current); turn.current += 1; }, []);

  useLayoutEffect(() => {
    if (!card || !trigger.current || !panel.current) return;
    const { width, height } = panel.current.getBoundingClientRect();
    setPlace(cardPosition(trigger.current.getBoundingClientRect(), { width, height }, { width: document.documentElement.clientWidth, height: window.innerHeight }));
  }, [card]);

  useEffect(() => {
    if (!card) return;
    const outside = (event: Event) => {
      if (event.target instanceof Node && !trigger.current?.contains(event.target) && !panel.current?.contains(event.target)) close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (panel.current?.contains(document.activeElement)) trigger.current?.focus();
      close();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("scroll", outside, true);
    document.addEventListener("keydown", escape);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("scroll", outside, true);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("resize", close);
    };
  }, [card]);

  // Touch has no hover: a tap opens the card. The mouse events a tap also sends are ignored through pointerType.
  return <>
    <button type="button" ref={trigger} className={css.trigger} aria-haspopup="dialog" aria-expanded={Boolean(card)} aria-controls={card ? id : undefined}
      onPointerEnter={(event) => { if (event.pointerType === "mouse") open(OPEN_DELAY); }}
      onPointerLeave={(event) => { if (event.pointerType === "mouse") leave(); }}
      onClick={() => open(0)}>
      {children}
    </button>
    {card && createPortal(
      // React sends events of a portal to the table row, which has its own context menu.
      <div ref={panel} id={id} role="dialog" aria-label={card.name} className={css.card} style={place ?? { left: 0, top: 0, visibility: "hidden" }}
        onPointerEnter={stay} onPointerLeave={(event) => { if (event.pointerType === "mouse") leave(); }}
        onContextMenu={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
        <span className={css.photo}><RequestPersonAvatar person={{ fullName: card.name, avatarUrl: card.avatarUrl }} /></span>
        <strong className={css.name}>{card.name}</strong>
        {card.status && <Badge tone={cardTone(card.status.value)}>{card.status.label}</Badge>}
        {(card.title || card.code) && <span className={css.line}>{[card.title, card.code].filter(Boolean).join(" • ")}</span>}
        {card.department && <span className={css.line}>{card.department}</span>}
        {card.email && <span className={css.line}>{card.email}</span>}
        {(card.profileId || card.own) && <span className={css.buttons}>
          {card.profileId && <Link href={`/apps/personnel-profile-profile/edit?ID=${encodeURIComponent(card.profileId)}&app_ctx=list` as Route}><IdentificationBadge size={14} aria-hidden="true" />HỒ SƠ</Link>}
          {card.own && <Link href={"/user/profile" as Route}><User size={14} aria-hidden="true" />CÁ NHÂN</Link>}
        </span>}
      </div>, document.body)}
  </>;
}
