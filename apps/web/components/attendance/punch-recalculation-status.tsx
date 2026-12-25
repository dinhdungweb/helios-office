"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";

// Mounted only while this page contains a pending punch calculation.
// Allow one refresh at a time and pause polling in background tabs.
export function PunchRecalculationStatus() {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  useEffect(() => {
    if (refreshing) return;
    const refresh = () => {
      if (!document.hidden) startTransition(() => router.refresh());
    };
    const timer = window.setInterval(refresh, 5000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [refreshing, router]);
  return <span role="status"> · Đang tính lại sau khi cập nhật chốt vân tay</span>;
}
