import {warningMenu} from "@/lib/contract-warning-actions";
import type {Route} from "next";
import type { LauncherDestinations } from "@/lib/app-launcher";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import { readModuleSidebarPreference, type ModuleSidebarConfig } from "@/lib/module-sidebar";
import { ModuleSidebarMenu } from "./module-sidebar-menu";

async function loadPreference(scope: string): Promise<unknown> {
  const token = await getSessionAccessToken();
  if (!token) return null;
  try {
    const response = await fetch(`${getApiBaseUrl()}/user-preferences/${encodeURIComponent(scope)}`, {
      headers: { Authorization: `Bearer ${token}` }, cache: "no-store"
    });
    if (response.ok) return ((await response.json()) as { value: unknown }).value;
  } catch {
    // The menu is still usable with the default order if preferences are unavailable.
  }
  return null;
}

export async function ModuleSidebar({ active, className, config, launcher, mobile }: {
  active: string;
  className?: string;
  config: ModuleSidebarConfig;
  launcher: LauncherDestinations;
  mobile?: boolean;
}) {
  const showWarnings=config.scope==="hcns.sidebar" && config.items.some(i=>i.key==="contracts");
  const [preference,menu]=await Promise.all([loadPreference(config.scope),showWarnings?warningMenu():null]);
  const saved=readModuleSidebarPreference(preference,config.legacyKeys);
  if(menu?.ok){
    const children=menu.data.map(r=>({label:r.title,href:("/personnel/warnings?wid="+encodeURIComponent(r.id)) as Route}));
    config={...config,items:config.items.flatMap(item=>item.key!=="alerts"?[item]:children.length?[{...item,children}]:[])};
  }
  return <ModuleSidebarMenu key={config.scope} active={active} className={className} config={config} launcher={launcher} mobile={mobile} saved={saved} />;
}
