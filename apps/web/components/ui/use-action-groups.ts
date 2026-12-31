"use client";

import { useEffect, useState } from "react";
import { normalizeActionGroups } from "@/lib/payroll-detail-layout";

/** The sections of actions an account chose with "Tùy chỉnh", or the defaults until they are loaded. */
export function useActionGroups<Action extends string>(scope: string, defaults: Action[][]) {
  const endpoint = `/api/user-preferences/${scope}`;
  // Kept with its endpoint, so a tab never shows the sections of the tab before it.
  const [stored, setStored] = useState<{ endpoint: string; value: unknown } | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void fetch(endpoint).then((response) => response.ok ? response.json() : null).catch(() => null)
      .then((result: { value?: unknown } | null) => { if (live) setStored({ endpoint, value: result?.value }); });
    return () => { live = false; };
  }, [endpoint]);

  const ready = stored?.endpoint === endpoint;
  return {
    endpoint, ready,
    groups: normalizeActionGroups<Action>(ready ? stored.value : null, defaults),
    setGroups: (value: Action[][]) => setStored({ endpoint, value }),
    configuring: open === endpoint,
    setConfiguring: (value: boolean) => setOpen(value ? endpoint : null)
  };
}
