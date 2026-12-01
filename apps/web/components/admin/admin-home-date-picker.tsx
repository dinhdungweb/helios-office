"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { CalendarBlank } from "@/lib/icons";

export function AdminHomeDatePicker({ day, query }: { day: string; query: string }) {
  const router = useRouter();

  return (
    <label className="admin-home-date-picker">
      <CalendarBlank size={17} aria-hidden="true" />
      <input
        aria-label="Chọn ngày chấm công"
        key={day}
        defaultValue={day}
        type="date"
        min="2000-01-01"
        max="2099-12-31"
        onChange={(event) => {
          if (!event.currentTarget.validity.valid || !event.target.value) return;
          const params = new URLSearchParams(query);
          params.set("dashboardDate", event.target.value);
          router.push(`/user?${params.toString()}` as Route, { scroll: false });
        }}
      />
    </label>
  );
}
