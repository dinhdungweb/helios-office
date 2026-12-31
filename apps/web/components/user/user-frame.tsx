import { MachineBookmarks } from "../attendance/machine-bookmarks";
import {
  BookmarkSimple,
  ChatCircle,
  GearSix,
  House,
  MagnifyingGlass,
  SlidersHorizontal
} from "@/lib/icons";
import type { ReactNode } from "react";
import { PhoneSearch } from "@/components/ui/phone-search";
import { AppLauncher } from "@/components/dashboard/app-launcher";
import { getLauncherDestinations, type LauncherDestinations } from "@/lib/app-launcher";
import { ProfileMenu } from "@/components/user/profile-menu";
import { getQuickCreateMenuKeys, type QuickCreateContext } from "@/lib/quick-create";
import { UserQuickCreateMenu } from "@/components/user/user-quick-create-menu";
import { UserPersonalNavigation } from "@/components/user/user-personal-navigation";
import { ModuleSidebar } from "@/components/user/module-sidebar";
import { RequestNavigationProvider } from "@/components/user/request-navigation";
import { isPersonalRequestUrl, personalRequestsPath, requestsPath } from "@/lib/request-workspace";
import { getModuleSidebar, type SidebarGroup } from "@/lib/module-sidebar";
import { getCurrentSessionUserOrSignOut, type CurrentSessionUser } from "@/lib/auth-user";
import { IdleLogoutWatcher } from "@/components/user/idle-logout-watcher";
import { NotificationBell } from "@/components/user/notification-bell";
import { currentUser } from "@/lib/mock-data";
import type { UserProfile } from "@/lib/mock-data";
import { getOrgChartData, type OrgChartData } from "@/lib/org-chart-api";

export type UserModuleKey =
  | "home"
  | "attendance"
  | "payroll"
  | "requests"
  | "directory"
  | "profile"
  | "loans"
  | "settings"
  | "admin"
  | "hcns"
  | "hcns-employees"
  | "hcns-contracts"
  | "hcns-decisions";

type UserFrameProps = {
  activeModule: UserModuleKey;
  children: ReactNode;
  moduleNavigation?: ReactNode;
  /** The module menu has nothing to switch to, so phones keep the personal bottom menu. */
  personalMobileNavigation?: boolean;
  moduleQuickCreateKeys?: string[];
  quickCreateAction?: ReactNode;
  sidebarItem?: "timesheet" | "schedule" | "devices" | "leave" | "reports" | "alerts";
  search?: ReactNode;
  showSearch?: boolean;
  title?: ReactNode;
  requestBackHref?: string;
};

type UserFrameViewer = {
  id: string;
  isAdmin: boolean;
  permissionKeys: string[];
  profile: UserProfile;
};

function initialsFromName(name: string) {
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return initials || currentUser.avatar;
}

function resolveViewer(user: CurrentSessionUser | null): UserFrameViewer {
  const account = user?.account;
  const name = account?.displayName ?? user?.name ?? currentUser.name;
  const isAdmin = account?.adminRole === "system_admin";

  return {
    id: account?.id ?? user?.sub ?? "guest",
    isAdmin,
    permissionKeys: account?.effectivePermissionKeys ?? [],
    profile: {
      ...currentUser,
      name,
      avatar: initialsFromName(name),
      title: isAdmin ? "Admin hệ thống" : currentUser.title,
      department: account?.email ?? user?.email ?? currentUser.department
    }
  };
}

import {warningAccess, warningsPath} from "@/lib/contract-warnings";

function UserTopbar({
  warningHref,
  activeModule,
  canOpenAdminSettings,
  launcherDestinations,
  quickCreateAction,
  quickCreateFallbackMenuKeys,
  quickCreateContext,
  orgChartData,
  search,
  showSearch,
  title,
  user
}: {
  activeModule: UserModuleKey;
  warningHref?: string;
  canOpenAdminSettings: boolean;
  launcherDestinations: LauncherDestinations;
  quickCreateAction?: ReactNode;
  quickCreateFallbackMenuKeys: string[];
  quickCreateContext: QuickCreateContext;
  orgChartData?: OrgChartData;
  search?: ReactNode;
  showSearch?: boolean;
  title?: ReactNode;
  user: UserProfile;
}) {
  return (
    <header className="user-topbar">
      <div className="user-title-cluster">
        <div className="user-mobile-launcher">
          <AppLauncher destinations={launcherDestinations} />
        </div>
        {quickCreateAction ?? ((activeModule === "admin" || quickCreateFallbackMenuKeys.length > 0) && <UserQuickCreateMenu
          fallbackMenuKeys={quickCreateFallbackMenuKeys}
          key={`${quickCreateContext}:${quickCreateFallbackMenuKeys.join("|")}`}
          allowRequestOnBehalf={quickCreateContext === "requests"}
          mode={activeModule === "admin" ? "admin" : "default"}
          orgChartData={orgChartData}
        />)}
        <h1>{title ?? user.name}</h1>
      </div>

      {search ? <PhoneSearch>{search}</PhoneSearch> : search ?? (showSearch ? (
        <form className="user-top-search" role="search" aria-label="Tìm kiếm đơn từ">
          <MagnifyingGlass size={17} weight="duotone" aria-hidden="true" />
          <label className="sr-only" htmlFor="user-top-search">
            Tìm kiếm
          </label>
          <input id="user-top-search" name="q" type="search" placeholder="Tìm kiếm" />
          <button className="icon-button" type="button" aria-label="Bộ lọc tìm kiếm">
            <SlidersHorizontal size={17} weight="duotone" aria-hidden="true" />
          </button>
        </form>
      ) : null)}

      <nav className="user-top-actions" aria-label="Truy cập nhanh">
        {activeModule==="attendance"?<MachineBookmarks/>:<button className="icon-button user-top-optional" type="button" aria-label="Bài đã lưu">
          <BookmarkSimple size={18} weight="duotone" aria-hidden="true" />
        </button>}
        <a
          className={activeModule === "home" ? "icon-button desktop-only-action is-active" : "icon-button desktop-only-action"}
          href="/user"
          aria-label="Trang chủ"
        >
          <House size={18} weight="duotone" aria-hidden="true" />
        </a>
        <button className="icon-button has-badge user-top-optional" type="button" aria-label="Tin nhắn, 1 chưa đọc">
          <ChatCircle size={18} weight="duotone" aria-hidden="true" />
          <span aria-hidden="true">1</span>
        </button>
        <NotificationBell />
        {canOpenAdminSettings ? (
          <a className="icon-button" href="/admin/settings" aria-label="Cài đặt hệ thống">
            <GearSix size={18} weight="duotone" aria-hidden="true" />
          </a>
        ) : warningHref ? (
          <a className="icon-button" href={warningHref} aria-label="Cảnh báo thông minh">
            <GearSix size={18} weight="duotone" aria-hidden="true" />
          </a>
        ) : null}
        <ProfileMenu canOpenAdminSettings={canOpenAdminSettings} user={user} />
      </nav>
    </header>
  );
}

export async function UserFrame({ activeModule, children, moduleNavigation, personalMobileNavigation, moduleQuickCreateKeys, quickCreateAction, sidebarItem, search, showSearch, title, requestBackHref }: UserFrameProps) {
  const isAdminFrame = activeModule === "admin";
  const isHcnsFrame = activeModule === "hcns" || activeModule.startsWith("hcns-");
  const sidebarVariant = isAdminFrame ? "admin" : isHcnsFrame ? "hcns" : "user";
  const sessionUser = await getCurrentSessionUserOrSignOut();
  const launcherDestinations = getLauncherDestinations(sessionUser?.account);
  const quickCreateOrgChartData = isAdminFrame ? await getOrgChartData() : undefined;
  const viewer = resolveViewer(sessionUser);
  const alerts = warningAccess(sessionUser?.account);
  let sidebarGroup: SidebarGroup | undefined;
  if (isHcnsFrame) sidebarGroup = "personnel";
  if (activeModule === "requests" && !(requestBackHref && isPersonalRequestUrl(requestBackHref))) sidebarGroup = "requests";
  if (activeModule === "attendance" && sidebarItem) sidebarGroup = "attendance";
  const activeSidebarItem = sidebarItem ?? ({ "hcns-employees": "people", "hcns-contracts": "contracts", "hcns-decisions": "decisions",
    hcns: "dashboard", requests: "requests" } as Partial<Record<UserModuleKey, string>>)[activeModule];
  const quickCreateContext: QuickCreateContext = isAdminFrame ? "admin" : activeModule === "requests" ? "requests" : sidebarGroup ??
    (activeModule === "payroll" && moduleNavigation ? "payroll" : "personal");
  const quickCreateFallbackMenuKeys = getQuickCreateMenuKeys(quickCreateContext, sessionUser?.account, moduleQuickCreateKeys);

  const moduleSidebar = !moduleNavigation && sidebarGroup && activeSidebarItem
    ? getModuleSidebar(sidebarGroup, sessionUser?.account ?? null, launcherDestinations) : undefined;
  const personalMobile = !viewer.isAdmin && (moduleSidebar ? moduleSidebar.items.filter((item) => item.href).length <= 1 : Boolean(personalMobileNavigation));

  return (
    <RequestNavigationProvider backUrl={requestBackHref ?? (sidebarGroup || isAdminFrame ? requestsPath : personalRequestsPath)}>
    <div className="user-shell" data-module={activeModule}>
      {moduleNavigation ?? (moduleSidebar && activeSidebarItem ? (
        <ModuleSidebar active={activeSidebarItem} config={moduleSidebar} mobile={!personalMobile}
          launcher={launcherDestinations} />
      ) : (
        <UserPersonalNavigation
          activeModule={isAdminFrame ? undefined : activeModule}
          accountId={viewer.id}
          isAdmin={viewer.isAdmin}
          launcherDestinations={launcherDestinations}
          permissionKeys={viewer.permissionKeys}
          variant={sidebarVariant}
        />
      ))}
      {personalMobile && <UserPersonalNavigation
        activeModule={personalMobileNavigation ? undefined : activeModule}
        accountId={viewer.id}
        isAdmin={false}
        launcherDestinations={launcherDestinations}
        mobileOnly
        permissionKeys={viewer.permissionKeys}
      />}

      <div className="user-workspace">
        <UserTopbar
          activeModule={activeModule}
          canOpenAdminSettings={viewer.isAdmin}
          warningHref={alerts.view ? warningsPath : alerts.create ? warningsPath + "/add" : undefined}
          launcherDestinations={launcherDestinations}
          quickCreateAction={quickCreateAction}
          quickCreateFallbackMenuKeys={quickCreateFallbackMenuKeys}
          quickCreateContext={quickCreateContext}
          orgChartData={quickCreateOrgChartData}
          search={search}
          showSearch={showSearch}
          title={title}
          user={viewer.profile}
        />
        {children}
      </div>
      {sessionUser?.sessionPolicy?.autoLogoutEnabled ? (
        <IdleLogoutWatcher idleMinutes={sessionUser.sessionPolicy.idleMinutes} warningSeconds={sessionUser.sessionPolicy.warningSeconds} />
      ) : null}
    </div>
    </RequestNavigationProvider>
  );
}
