"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { attendanceReportChanged } from "@/lib/attendance-report-version";

type Props = {
  id: string;
  month: string;
  page: number;
  q: string;
  version?: string;
  pending: boolean;
};

export function PunchRecalculationStatus({ id, month, page, q, version, pending }: Props) {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  useEffect(() => {
    if (refreshing || (!pending && !version)) return;
    const controller = new AbortController();
    const { signal } = controller;
    let checking = false;
    const check = async () => {
      if (document.hidden || checking || signal.aborted || !navigator.onLine) return;
      checking = true;
      try {
        // Manual punches may finish without changing the figures. Device punches
        // only need a full report refresh after the calculated page changes.
        if (!pending) {
          if (!version || !await attendanceReportChanged(id, month, page, q, version, signal)) return;
        }
        if (!signal.aborted && !document.hidden) startTransition(() => router.refresh());
      } catch {
        // Retry interrupted server requests on the next tick.
      } finally {
        checking = false;
      }
    };
    const timer = window.setInterval(check, 5000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
    };
  }, [id, month, page, q, version, pending, refreshing, router]);
  return pending ? <span role="status"> · Đang tính lại sau khi cập nhật chốt vân tay</span> : null;
}
