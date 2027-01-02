"use client";

import * as Tabs from "@radix-ui/react-tabs";
import Link from "next/link";
import { useEffect, useState } from "react";
import { RecordDiscussion } from "@/components/discussion/record-discussion";
import type { ThreadMessage } from "@/lib/discussion";
import { commentRequestAction, readRequestRelationsAction } from "@/lib/request-actions";
import type { RequestDetail, RequestRelatedItem, TimelineEntry } from "@/lib/request-format";
import { CollapseButton } from "./collapse-button";
import { useRequestNavigation } from "./request-navigation";
import css from "./request-discussion.module.css";

type CommentEntry = Extract<TimelineEntry, { kind: "comment" }>;
function RelatedRequests({ ids }: { ids: string[] }) {
  const [items, setItems] = useState<RequestRelatedItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const { detailUrl } = useRequestNavigation();
  useEffect(() => {
    if (!ids.length) return;
    let active = true;
    readRequestRelationsAction(ids).then(result => {
      if (active) setItems(result);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [ids]);
  if (failed) return <p role="alert" className={css.error}>Không tải được đơn liên quan.</p>;
  if (ids.length && items === null) return <div role="status" className={css.empty}>Đang tải…</div>;
  if (!items?.length) return <div className={css.empty}>Không có dữ liệu</div>;
  return <ul className={css.related}>{items.map(item => (
    <li key={item.id}><Link href={detailUrl(item.id)}>{item.code} · {item.title}</Link></li>
  ))}</ul>;
}

export function RequestDiscussion({ request, timeline }: { request: RequestDetail; timeline: TimelineEntry[] }) {
  const [sent, setSent] = useState<ThreadMessage[]>([]);
  const comments = timeline.filter((entry): entry is CommentEntry => entry.kind === "comment")
    .map(({ author, ...entry }) => ({
      ...entry, author: author && { ...author, department: author.department?.name }
    }));
  // A route refresh joins the send transition and keeps the editor inert.
  // Use the committed rows until a later timeline supplies the same IDs.
  const seen = new Set(comments.map(comment => comment.id));
  const recent = sent.filter(comment => !seen.has(comment.id));
  if (recent.length !== sent.length) setSent(recent);

  async function send(html?: string, files?: FormData, parentId?: string) {
    const result = await commentRequestAction(request.id, "", html, files, parentId, "created-row");
    const comment = result.ok && result.data.comment;
    if (comment) setSent(rows => [...rows, comment]);
    return result;
  }

  const ids = request.payload.formExtras?.relatedRequestIds ?? [];
  if (request.status === "draft" && !ids.length && !comments.length) return null;
  return (
    <Tabs.Root asChild defaultValue="comments">
      <section className={"request-detail-panel " + css.discussion} aria-label="Thảo luận và liên quan">
        <header className="request-detail-panel-header">
          <Tabs.List className={css.tabs} aria-label="Thảo luận và liên quan">
            <Tabs.Trigger value="comments">Thảo luận</Tabs.Trigger>
            <Tabs.Trigger value="related">Liên quan</Tabs.Trigger>
          </Tabs.List>
          <CollapseButton label="Thảo luận" />
        </header>
        <Tabs.Content value="comments" forceMount className={css.content}>
          <RecordDiscussion key={request.id} channel="requests" recordId={request.id}
            comments={request.permissions.canComment ? [...comments, ...recent] : comments}
            canComment={request.permissions.canComment}
            onSend={send}
            keywords={{ "Mã đơn": request.code, "Người làm đơn": request.requester.fullName }} />
        </Tabs.Content>
        <Tabs.Content value="related" className={css.content}>
          <RelatedRequests ids={ids} />
        </Tabs.Content>
      </section>
    </Tabs.Root>
  );
}
