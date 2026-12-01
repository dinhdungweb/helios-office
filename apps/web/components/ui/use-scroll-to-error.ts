"use client";

import { useEffect, useRef } from "react";

// Brings a form's error message into view: it sits at the end of long forms, under the action bar.
export function useScrollToError<T extends HTMLElement = HTMLParagraphElement>(error: string | null | undefined) {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    if (error) ref.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [error]);
  return ref;
}
