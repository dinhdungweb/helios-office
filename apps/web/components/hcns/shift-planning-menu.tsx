"use client";

import type { ReactNode } from "react";
import { useAttendanceToolsMenu } from "@/components/attendance/attendance-tools-menu";
import ui from "@/components/attendance/timesheet.module.css";

export function PlanningMenu({ label, icon, children, className }: {
  label: string;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const { ref, onAction } = useAttendanceToolsMenu();
  return <details ref={ref} className={className ? `${ui.viewMenu} ${className}` : ui.viewMenu} onClick={onAction}>
    <summary>{icon}{label}</summary>
    <div>{children}</div>
  </details>;
}
