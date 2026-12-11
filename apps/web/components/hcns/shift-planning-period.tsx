"use client";

import { useState } from "react";
import { FormMonthPicker } from "@/components/ui/form-month-picker";
import styles from "./shift-planning.module.css";

export function PlanningPeriod({ month, onChange }: { month: string; onChange: (value: string) => void }) {
  const [value, setValue] = useState(`${month.slice(5)}/${month.slice(0, 4)}`);

  return <div className={styles.monthToolbar}>
    <FormMonthPicker compact label="Thời gian" currentYear={Number(month.slice(0, 4))} value={value} onChange={(next) => {
      setValue(next);
      if (/^(0[1-9]|1[0-2])\/(20\d{2}|2100)$/.test(next)) onChange(`${next.slice(3)}-${next.slice(0, 2)}`);
    }} />
  </div>;
}
