"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { RequestRules, RuledRequestType } from "@/lib/request-format";

// LV-38: the company settings the request forms follow. Without them the server still checks on send.
const RequestFormRulesContext = createContext<RequestRules | null>(null);

export function RequestFormRulesProvider({ rules, children }: { rules: RequestRules | null; children: ReactNode }) {
  return <RequestFormRulesContext.Provider value={rules}>{children}</RequestFormRulesContext.Provider>;
}

export function useRequestFormRules(type: RuledRequestType) {
  const rules = useContext(RequestFormRulesContext);
  return { descriptionRequired: rules?.types[type].descriptionRequired ?? false, extensionPunchMode: rules?.extensionPunchMode ?? "default_no", hourlyLeave: rules?.leave?.hourly ?? false };
}
