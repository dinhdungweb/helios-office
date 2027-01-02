import type { Route } from "next";
import { ModuleSidebar } from "@/components/user/module-sidebar";
import { getLauncherDestinations } from "@/lib/app-launcher";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import type { SidebarItem } from "@/lib/module-sidebar";
import { links, paths, type Area } from "./mail-types";

// As on 1Office, the four email lists belong to "Email"; "Biểu mẫu" is the list of document templates.
export async function MailRail({ admin, active = "email" }: { admin: boolean; active?: "email" | "oauth" | "templates" }) {
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  const email: SidebarItem = { key: "email", label: "Email", icon: "mail", href: paths.mail as Route };
  const items: SidebarItem[] = admin
    ? [
        { ...email, children: (Object.keys(links) as Area[]).map((area) => ({ label: links[area], href: paths[area] as Route })) },
        { key: "sms", label: "Sms/Zalo", icon: "sms" },
        { key: "templates", label: "Biểu mẫu", icon: "contracts", href: "/apps/personnel-contract-contract/templates" },
        { key: "oauth", label: "OAuth", icon: "link", href: (paths.mail + "/add?filter=microsoft") as Route },
      ]
    : [email];
  return (
    <ModuleSidebar
      active={active}
      config={{ name: "Cài đặt", scope: "settings.sidebar", items }}
      launcher={getLauncherDestinations(account)}
    />
  );
}
