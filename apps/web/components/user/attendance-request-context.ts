"use client";

import { createContext, useContext } from "react";

// Only the form launched from a calendar cell is scoped to the selected day.
// Normal creation, returned requests and saved drafts keep their own defaults.
export const AttendanceRequestContext = createContext<{ date: string; close: () => void } | null>(null);

export function useAttendanceRequest() {
  return useContext(AttendanceRequestContext);
}
