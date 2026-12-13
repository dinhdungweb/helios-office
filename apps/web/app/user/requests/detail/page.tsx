import Link from "next/link";
import { RequestDetailBoard } from "@/components/user/request-detail-board";
import { UserFrame } from "@/components/user/user-frame";
import { requestBackUrl } from "@/lib/request-workspace";
import { getRequestDetail, getRequestTimeline } from "@/lib/request-api";

type UserRequestDetailPageProps = {
  searchParams?: Promise<{ id?: string; tab?: string; back?: string }>;
};

export default async function UserRequestDetailPage({ searchParams }: UserRequestDetailPageProps) {
  const params = searchParams ? await searchParams : undefined;
  const id = typeof params?.id === "string" ? params.id : undefined;
  const back = requestBackUrl(params?.back);
  const tab = params?.tab === "workflow" ? "workflow" : "detail";
  const [detail, timeline] = id ? await Promise.all([getRequestDetail(id), getRequestTimeline(id)]) : [null, null];

  if (!detail?.ok) {
    return (
      <UserFrame activeModule="requests" requestBackHref={back} showSearch title="Chi tiết đơn">
        <main className="request-detail-page request-detail-missing">
          <p>{detail ? detail.error : "Chưa chọn đơn."}</p>
          <Link className="secondary-button" href={back}>
            Về danh sách đơn
          </Link>
        </main>
      </UserFrame>
    );
  }

  return (
    <UserFrame activeModule="requests" requestBackHref={back} showSearch title={detail.data.type === "overtime" ? "Đơn làm thêm" : `${detail.data.title} ${detail.data.code}`}>
      <RequestDetailBoard key={`${detail.data.id}:${tab}`} request={detail.data} timeline={timeline?.ok ? timeline.data : []} initialTab={tab} closeUrl={back} />
    </UserFrame>
  );
}
