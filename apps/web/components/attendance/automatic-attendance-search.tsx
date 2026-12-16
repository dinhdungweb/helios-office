"use client";

import type { TabFilterConfig } from "./attendance-tab-form";
import type { AutomaticQuery } from "@/lib/automatic-attendance-types";
import { AttendanceDeviceSearch } from "./attendance-machine-search";

export function AutomaticAttendanceSearch({ config }: { query: AutomaticQuery; config: TabFilterConfig; hide?: string }) {
  return <AttendanceDeviceSearch automatic={config} options={{ creators: [], employees: [] }} />;
}
