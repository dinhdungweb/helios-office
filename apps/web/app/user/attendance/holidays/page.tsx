import Link from "next/link";
import { notFound } from "next/navigation";
import { UserFrame } from "@/components/user/user-frame";
import { StateBlock } from "@/components/ui/primitives";
import { HolidayListBoard } from "@/components/attendance/holiday-list-board";
import { Plus } from "@/lib/icons";
import { ATTENDANCE_READ } from "@/lib/attendance-module";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { getHolidayList } from "@/lib/shift-api";

export default async function HolidayListPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; mode?: string; id?: string }>;
}) {
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (
    account?.adminRole !== "system_admin" &&
    !ATTENDANCE_READ.some((k) => account?.effectivePermissionKeys.includes(k))
  )
    notFound();
  const [data, { q = "", mode, id }] = await Promise.all([getHolidayList(), searchParams]);
  const row = data?.rows.find((r) => r.id === id);
  if (
    data &&
    mode &&
    !(
      (mode === "new" && data.canCreate) ||
      (mode === "copy" && row && data.canCreate) ||
      (mode === "edit" && row && data.manage) ||
      (mode === "detail" && row)
    )
  )
    notFound();
  const title = !mode
    ? "Danh sách ngày nghỉ"
    : mode === "detail"
      ? "Chi tiết ngày nghỉ"
      : mode === "edit"
        ? "Sửa ngày nghỉ"
        : "Tạo mới ngày nghỉ";
  return (
    <UserFrame
      activeModule="attendance"
      sidebarItem="leave"
      title={title}
      quickCreateAction={
        !mode && data?.canCreate ? (
          <Link
            className="icon-button user-quick-create"
            aria-label="Tạo mới ngày nghỉ"
            href="/user/attendance/holidays?mode=new"
          >
            <Plus size={16} />
          </Link>
        ) : (
          false
        )
      }
      search={
        !mode ? (
          <form role="search" className="user-top-search">
            <input name="q" type="search" aria-label="Tìm ngày nghỉ" placeholder="Tìm kiếm" defaultValue={q} />
          </form>
        ) : (
          false
        )
      }
    >
      {data ? (
        <HolidayListBoard key={[mode, id, q].join("/")} data={data} q={q} mode={mode} row={row} />
      ) : (
        <StateBlock tone="error" title="Chưa tải được ngày nghỉ">
          Vui lòng thử lại.
        </StateBlock>
      )}
    </UserFrame>
  );
}
