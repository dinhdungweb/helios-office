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

export async function ModuleSidebar({ active, className, config, launcher }: {
  active: string;
  className?: string;
  config: ModuleSidebarConfig;
  launcher: LauncherDestinations;
}) {
  const saved = readModuleSidebarPreference(await loadPreference(config.scope), config.legacyKeys);
  return <ModuleSidebarMenu key={config.scope} active={active} className={className} config={config} launcher={launcher} saved={saved} />;
}
