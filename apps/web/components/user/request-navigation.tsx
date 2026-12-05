"use client";

import { createContext, useContext, type ReactNode } from "react";
import { requestBackUrl, requestCreateUrl, requestDetailUrl, requestsPath } from "@/lib/request-workspace";

const RequestNavigationContext = createContext<string>(requestsPath);

export function RequestNavigationProvider({ backUrl, children }: { backUrl: string; children: ReactNode }) {
  return <RequestNavigationContext.Provider value={requestBackUrl(backUrl)}>{children}</RequestNavigationContext.Provider>;
}

export function useRequestNavigation() {
  const backUrl = useContext(RequestNavigationContext);
  return {
    backUrl,
    detailUrl: (id: string) => requestDetailUrl(id, "detail", backUrl),
    createUrl: (type: string, id?: string) => requestCreateUrl(type, id, backUrl)
  };
}
