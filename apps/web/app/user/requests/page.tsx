import {canManageAbsenceReasons} from "@/lib/absence-access";
import {getEmploymentReasonsAction} from "@/lib/employment-reason-actions";
import Link from "next/link";
import { redirect } from "next/navigation";
import { RequestListSearch } from "@/components/user/request-list-search";
import { RequestDetailBoard } from "@/components/user/request-detail-board";
import { RequestsBoard, type RequestWorkspaceTab } from "@/components/user/requests-board";
import { ErrorState } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import { REQUEST_WORKFLOW_LIST } from "@/lib/approval-workflow-scope";
import { getRequestAccess, getRequestDetail, getRequestList, getRequestTimeline } from "@/lib/request-api";
import type { RequestBox } from "@/lib/request-format";
import { cleanRequestFilters, requestTypes, requestUrl, requestView, type RequestParams } from "@/lib/request-workspace";

type UserRequestsPageProps = { searchParams?: Promise<RequestParams> };

export default async function UserRequestsPage({ searchParams }: UserRequestsPageProps) {
  const [raw, access, reasonAccess] = await Promise.all([searchParams, getRequestAccess(), getEmploymentReasonsAction()]);
  const inputs = raw ?? {};
  const personal = inputs.context === "personal";
  const filters = cleanRequestFilters(inputs);
  const allowed: RequestBox[] = ["mine", "to_approve", "processed", "following"];
  if (access.canViewAll) allowed.push("all", "department");
  const defaultBox = access.canViewAll ? (access.hasProfile ? "to_approve" : "all") : "mine";
  const box = personal ? "mine" : allowed.find((value) => value === inputs.box) ?? defaultBox;
  const mode = requestView(inputs.view);
  const type = requestTypes.find(({ type }) => type === filters.type);
  const id = mode !== "full" && typeof inputs.request === "string" && /^[A-Za-z0-9_-]{1,110}$/.test(inputs.request) ? inputs.request : undefined;
  const tab = inputs.tab === "workflow" ? "workflow" : "detail";
  const params: RequestParams = {
    context: personal ? "personal" : undefined,
    box, year: String(filters.year), page: filters.page > 1 ? String(filters.page) : undefined,
    status: filters.status, group: filters.statusGroup, type: filters.type, q: filters.q,
    created: filters.created, department: filters.department, position: filters.position, labels: filters.labels, match: filters.labelMatch,
    sort: filters.sort.value, view: mode, cols: typeof inputs.cols === "string" ? inputs.cols.slice(0, 350) : undefined, request: id, tab: id ? tab : undefined
  };
  const [list, detail, timeline] = await Promise.all([
    getRequestList({ ...filters, box, sort: filters.sort.sort, order: filters.sort.order, limit: 50, workspace: "1", includeProgress: true }),
    id ? getRequestDetail(id) : null,
    id ? getRequestTimeline(id) : null
  ]);
  if (list.ok && list.data.page > list.data.pageCount) {
    redirect(requestUrl(params, { page: String(list.data.pageCount), request: undefined, tab: undefined }));
  }
  const mainTabs: RequestWorkspaceTab[] = [
    { key: "to_approve", box: "to_approve", label: "Đơn từ bạn duyệt - Chờ duyệt" },
    ...(access.canViewAll ? [
      { key: "waiting", box: "all", status: "pending", label: "Chờ duyệt" },
      { key: "approved", box: "all", status: "approved", label: "Đã duyệt" },
      { key: "not_approved", box: "all", group: "not_approved", label: "Không duyệt" }
    ] satisfies RequestWorkspaceTab[] : []),
    { key: "mine", box: "mine", label: "Đơn từ của bạn" },
    ...(allowed.includes("department") ? [{ key: "department", box: "department", label: "Đơn từ phòng ban bạn" }] satisfies RequestWorkspaceTab[] : []),
    ...(access.canViewAll ? [{ key: "all", box: "all", label: "Tất cả" }] satisfies RequestWorkspaceTab[] : [])
  ];
  if (!access.canViewAll) mainTabs.sort((left, right) => Number(right.box === "mine") - Number(left.box === "mine"));
  const scopedTabs = box === "following" || box === "processed" ? [
    ...mainTabs, { key: box, box, label: box === "following" ? "Tôi theo dõi" : "Tôi đã xử lý" }
  ] : mainTabs;
  const active = box === "all" ? filters.statusGroup ?? (filters.status === "pending" ? "waiting" : filters.status === "approved" ? "approved" : "all") : box;
  const tabs: RequestWorkspaceTab[] = personal || type ? [{ key: active, box, status: filters.status, group: filters.statusGroup, label: "Tất cả" }] : scopedTabs;
  const closeUrl = requestUrl(params, { request: undefined, tab: undefined });
  const settingsHref = access.canManageLeave ? "/user/requests/settings/leave-types"
    : await canManageAbsenceReasons()?"/user/requests/settings/absence-reasons": reasonAccess.ok&&reasonAccess.data.canManage ? "/user/requests/settings/employment-reasons" : access.canManageWorkflows ? REQUEST_WORKFLOW_LIST : undefined;
  const title = type ? <><Link href={requestUrl(params, { type: undefined, box: defaultBox, status: undefined, group: undefined,
    page: undefined, request: undefined, tab: undefined })}>Danh sách đơn từ</Link> / {type.label} năm {filters.year}</>
    : `Danh sách đơn từ năm ${filters.year}`;

  return <UserFrame activeModule="requests" title={title} requestBackHref={personal ? closeUrl : undefined}
    search={<RequestListSearch key={JSON.stringify([box, filters.q, filters.created, filters.department, filters.position, filters.status, filters.statusGroup])} params={params} />}>
    <RequestsBoard key={requestUrl(params, { cols: undefined, view: undefined, request: undefined, tab: undefined })}
      params={params} active={active} tabs={tabs} list={list.ok ? list.data : null} listError={list.ok ? undefined : list.error}
      canViewAll={!personal && access.canViewAll} hasProfile={access.hasProfile} mode={mode} canDelegate={!personal && (access.hasProfile || access.canManageWorkflows)}
      canSeeCalendar={!personal && (access.hasProfile || access.canViewAll)} settingsHref={personal ? undefined : settingsHref}>
      {id && <>{detail?.ok ? <RequestDetailBoard key={`${id}:${tab}`} request={detail.data} timeline={timeline?.ok ? timeline.data : []}
        embedded initialTab={tab} closeUrl={closeUrl} />
        : <ErrorState title={detail?.error ?? "Không tìm thấy đơn"} action={<Link href={closeUrl} scroll={false}>Đóng chi tiết</Link>} />}</>}
    </RequestsBoard>
  </UserFrame>;
}
