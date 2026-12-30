import { MyProfile } from "@/components/user/my-profile";
import type { ProfileTabKey } from "@/components/user/profile-board";

type UserProfilePageProps = {
  searchParams?: Promise<{
    tab?: string;
  }>;
};

function resolveProfileTab(tab?: string): ProfileTabKey {
  if (tab === "resume" || tab === "work" || tab === "benefit" || tab === "allowance" || tab === "furlough" || tab === "compensatory") {
    return tab;
  }

  if (tab === "salary") {
    return "allowance";
  }

  if (tab === "leave") {
    return "furlough";
  }

  return "overview";
}

export default async function UserProfilePage({ searchParams }: UserProfilePageProps) {
  const params = searchParams ? await searchParams : undefined;

  return <MyProfile activeTab={resolveProfileTab(params?.tab)} />;
}
