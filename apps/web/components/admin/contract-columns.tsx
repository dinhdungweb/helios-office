"use client";

import { useLayoutEffect, useRef } from "react";
import { contractTableLayout, type ContractTableKind } from "@/lib/contract-table-layout";

export function ContractColumns({ kind }: { kind: ContractTableKind }) {
  const group = useRef<HTMLTableColElement>(null);
  const count = kind === "history" ? 6 : kind.endsWith("Detail") ? 4 : 5;
  useLayoutEffect(() => {
    const element = group.current;
    const viewport = element?.parentElement?.parentElement;
    if (!element || !viewport) return;
    const columns = Array.from(element.querySelectorAll("col"));
    let layout: ReturnType<typeof contractTableLayout> | undefined;
    const update = () => {
      const width = viewport.clientWidth;
      if (!width) return;
      layout ??= contractTableLayout(kind, width);
      layout(width).forEach((value, i) => { columns[i].style.width = value + "px"; });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [kind]);
  return <colgroup ref={group}>{Array.from({ length: count }, (_, i) => <col key={i}/>)}</colgroup>;
}
