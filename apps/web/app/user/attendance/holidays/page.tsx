import { DaysOffQuick, DaysOffSearch } from "@/components/attendance/days-off-search";
import { describeRequestAccess } from "@/lib/request-api";
import { notFound } from "next/navigation";
import { UserFrame } from "@/components/user/user-frame";
import { StateBlock } from "@/components/ui/primitives";
import { HolidayListBoard } from "@/components/attendance/holiday-list-board";

import { ATTENDANCE_READ } from "@/lib/attendance-module";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { getHolidayList } from "@/lib/shift-api";

export default async function HolidayListPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; filter?: string; mode?: string; id?: string }>;
}) {
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (
    account?.adminRole !== "system_admin" &&
    !ATTENDANCE_READ.some((k) => account?.effectivePermissionKeys.includes(k))
  )
    notFound();
  const [data, { q = "", filter = "", mode, id }] = await Promise.all([getHolidayList(), searchParams]);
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
          <DaysOffQuick holiday compensation={describeRequestAccess(account).canManageLeave} />
        ) : (
          false
        )
      }
      search={
        !mode && data ? (
          <DaysOffSearch
            storage={account?.id ?? ""}
            q={q}
            fields={[
              { key: "name", title: "Lý do nghỉ" },
              {
                key: "type",
                title: "Loại ngày nghỉ",
                options: ["Nghỉ lễ", "Nghỉ sự kiện, nghỉ bù", "Nghỉ bất thường", "Ngày làm bù"],
              },
              { key: "creator", title: "Người tạo", options: data.rows.map((r) => r.creator ?? "") },
            ]}
          />
        ) : (
          false
        )
      }
    >
      {data ? (
        <HolidayListBoard
          key={[mode, id, q, filter].join("/")}
          data={data}
          q={q}
          filter={filter}
          mode={mode}
          row={row}
        />
      ) : (
        <StateBlock tone="error" title="Chưa tải được ngày nghỉ">
          Vui lòng thử lại.
        </StateBlock>
      )}
    </UserFrame>
  );
}
