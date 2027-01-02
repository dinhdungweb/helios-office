"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ThreadMessage } from "@/lib/discussion";

const mobile = "(max-width: 820px)";

// The write can finish before the list refreshes. Only follow the returned id
// within this record, never the first/last row of a refreshed thread.
export function useSentCommentScroll(comments: ThreadMessage[] | undefined) {
  const list = useRef<HTMLDivElement>(null);
  const [sentId, setSentId] = useState<string>();
  const reveal = useCallback((id: string) => {
    if (window.matchMedia(mobile).matches) setSentId(id);
  }, []);

  useEffect(() => {
    if (!sentId || !list.current) return;
    const row = list.current.querySelector<HTMLElement>(`[data-comment-id="${CSS.escape(sentId)}"]`);
    if (!row) return;
    // Let React close the reply field and commit the new layout before scrolling.
    const frame = requestAnimationFrame(() => {
      setSentId(undefined);
      if (document.hidden || !window.matchMedia(mobile).matches || !row.getClientRects().length) return;
      const height = window.visualViewport?.height ?? window.innerHeight;
      row.scrollIntoView({
        block: row.getBoundingClientRect().height > height / 2 ? "start" : "center",
        inline: "nearest", behavior: "instant"
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [comments, sentId]);

  return { list, reveal };
}
