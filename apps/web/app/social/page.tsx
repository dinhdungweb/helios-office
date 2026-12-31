import { redirect } from "next/navigation";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { getCompanyPosts } from "@/lib/post-actions";
import { initials } from "@/lib/request-format";
import { BottomNav } from "@/components/dashboard/bottom-nav";
import { IntranetFeed } from "@/components/dashboard/intranet-feed";
import { LeftSidebar } from "@/components/dashboard/left-sidebar";
import { RightSidebar } from "@/components/dashboard/right-sidebar";
import { TopNav } from "@/components/dashboard/top-nav";
import {
  announcements,
  birthdays,
  groups,
  socialNavigation,
  systemNotices
} from "@/lib/mock-data";

export default async function SocialPage() {
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (!account) redirect("/login?redirectTo=%2Fsocial");
  const currentUser = { name: account.displayName, avatar: initials(account.displayName), title: "", department: "", status: "" };
  const posts = await getCompanyPosts();
  return (
    <div className="office-shell">
      <TopNav user={currentUser} />
      <main className="office-layout social-layout" aria-label="Bảng tin Helios Office">
        <LeftSidebar
          user={currentUser}
          navigation={socialNavigation}
          systemNotices={systemNotices}
        />

        <section className="main-column social-feed-column" aria-labelledby="feed-title">
          <IntranetFeed posts={posts} avatar={currentUser.avatar} />
        </section>

        <RightSidebar
          announcements={announcements}
          birthdays={birthdays}
          groups={groups}
        />
      </main>
      <BottomNav />
    </div>
  );
}
