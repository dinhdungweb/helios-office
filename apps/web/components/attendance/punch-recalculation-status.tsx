"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { getAttendanceReportVersion } from "@/lib/attendance-template-actions";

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
    let disposed = false;
    let checking = false;
    const check = async () => {
      if (document.hidden || checking || disposed || !navigator.onLine) return;
      checking = true;
      try {
        // Manual punches may finish without changing the figures. Device punches
        // only need a full report refresh after the calculated page changes.
        if (!pending) {
          const result = await getAttendanceReportVersion(id, month, page, q);
          if (!result.ok || result.data.version === version) return;
        }
        if (!disposed && !document.hidden) startTransition(() => router.refresh());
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
      disposed = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
    };
  }, [id, month, page, q, version, pending, refreshing, router]);
  return pending ? <span role="status"> · Đang tính lại sau khi cập nhật chốt vân tay</span> : null;
}
