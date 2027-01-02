"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useState } from "react";
import { deleteRecordComment, editRecordComment } from "@/lib/record-comment-actions";
import type { RecordChannel, SavedDiscussionEdit, ThreadMessage } from "@/lib/discussion";
import { recordDiscussion } from "@/lib/post-threads";
import { DiscussionComposer } from "./discussion";
import { DiscussionThread } from "./discussion-thread";
import { useSentCommentScroll } from "./use-sent-comment-scroll";

type Props = {
  channel: RecordChannel;
  recordId: string;
  comments: ThreadMessage[];
  keywords: Record<string, string>;
  canComment: boolean;
  logClassName?: string;
  onSend: (html?: string, files?: FormData, parentId?: string) => Promise<{ ok: true; data: { id: string } } | { ok: false; error: string }>;
  onChange?: () => void;
};

export function RecordDiscussion({ channel, recordId, comments, keywords, canComment, logClassName, onSend, onChange }: Props) {
  const router = useRouter();
  const { list, reveal } = useSentCommentScroll(comments);
  async function send(html?: string, files?: FormData, parentId?: string) {
    const result = await onSend(html, files, parentId);
    if (result.ok) reveal(result.data.id);
    return result;
  }
  const [changes, setChanges] = useState(() => new Map<string, SavedDiscussionEdit | null>());
  const reconcile = useEffectEvent(() => {
    if (onChange) onChange();
    else router.refresh();
  });
  // Render the confirmed edit or deletion before fetching the updated activity log.
  useEffect(() => {
    if (changes.size) reconcile();
  }, [changes]);

  return <>
    <div ref={list} className={logClassName} aria-live="polite">
      <DiscussionThread discussion={recordDiscussion(comments, changes)} keywords={keywords}
        actions={canComment ? {
          reply: (id, html, files) => send(html, files, id),
          async edit(id, version, removed, html, files) {
            const result = await editRecordComment(channel, recordId, id, version, removed, html, files);
            if (result.ok) {
              const saved = result.recordEdit;
              if (saved) setChanges(current => new Map(current).set(id, saved));
              else if (onChange) onChange();
              else router.refresh();
            }
            return result;
          },
          async remove(id, version) {
            const result = await deleteRecordComment(channel, recordId, id, version);
            if (result.ok) setChanges(current => new Map(current).set(id, null));
            return result;
          }
        } : undefined} />
    </div>
    {canComment && <DiscussionComposer keywords={keywords} refreshOnSuccess={false}
      onSend={(html, files) => send(html, files)} />}
  </>;
}
