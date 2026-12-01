import { RequestModuleTabs } from "@/components/user/request-module-tabs";
import { RequestsBoard } from "@/components/user/requests-board";
import { UserFrame } from "@/components/user/user-frame";
import { getRequestAccess, getRequestList } from "@/lib/request-api";
import { REQUEST_LIST_TABS, type RequestBox } from "@/lib/request-format";

type UserRequestsPageProps = {
  searchParams?: Promise<{ box?: string; status?: string; type?: string; q?: string; page?: string; year?: string }>;
};

const PERSONAL_BOXES: RequestBox[] = ["mine", "to_approve", "processed", "following"];

export default async function UserRequestsPage({ searchParams }: UserRequestsPageProps) {
  const params = searchParams ? await searchParams : undefined;
  const access = await getRequestAccess();
  const boxes = [...PERSONAL_BOXES];
  if (access.canViewAll) boxes.push("all");
  if (access.canViewAll && access.hasProfile) boxes.push("department");
  const box = boxes.includes(params?.box as RequestBox) ? (params!.box as RequestBox) : "to_approve";
  const companyYear = Number(new Intl.DateTimeFormat("en", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric" }).format());
  const year = params?.year === undefined && params?.box === undefined ? companyYear : Number(params?.year);
  const filters = {
    status: params?.status || undefined,
    type: params?.type || undefined,
    q: params?.q?.trim() || undefined,
    createdYear: Number.isInteger(year) && year >= 2000 && year <= 2100 ? year : undefined
  };
  const page = Number(params?.page) || 1;
  const listRequest = getRequestList({ box, ...filters, page });
  const tabRequests = REQUEST_LIST_TABS.filter((view) => boxes.includes(view.box)).map(async (view) => {
    const result = view.box === box && view.status === filters.status
      ? await listRequest
      : await getRequestList({ ...filters, box: view.box, status: view.status, limit: 1 });
    return { ...view, total: result.ok ? result.data.total : null };
  });
  const [list, tabs] = await Promise.all([listRequest, Promise.all(tabRequests)]);

  return (
    <UserFrame
      activeModule="requests"
      showSearch
      showRequestQuickCreate={access.hasProfile}
      requestSearch={{
        query: filters.q,
        params: {
          box,
          ...(filters.status ? { status: filters.status } : {}),
          ...(filters.type ? { type: filters.type } : {}),
          ...(filters.createdYear !== undefined ? { year: String(filters.createdYear) } : {})
        }
      }}
      title={filters.createdYear ? `Danh sách đơn từ năm ${filters.createdYear}` : "Danh sách đơn từ"}
    >
      <RequestsBoard
        key={JSON.stringify([box, filters, page])}
        box={box}
        boxes={boxes}
        companyYear={companyYear}
        error={list.ok ? undefined : list.error}
        filters={filters}
        list={list.ok ? list.data : null}
        moduleTabs={<RequestModuleTabs active="list" compact />}
        tabs={tabs}
      />
    </UserFrame>
  );
}
