"use client";

import { DiscussionThread } from "@/components/discussion/discussion-thread";
import { commentOnPost, deletePostComment, editPostComment, type CompanyPost } from "@/lib/post-actions";
import type { PostDiscussion, PostDiscussionChange } from "@/lib/post-threads";

type CommentsChanged = (change: PostDiscussionChange, sentId?: string) => void;

export function PostComments({ post, discussion, onChange }: {
  post: CompanyPost; discussion: PostDiscussion; onChange: CommentsChanged;
}) {
  return <DiscussionThread discussion={discussion} keywords={{ "Tiêu đề": post.title, "Người đăng": post.authorName }}
    actions={{
      async reply(id, html, files) {
        const result = await commentOnPost(post.id, html, files, id);
        if (result.ok) onChange(result.comments, result.data.id);
        return result;
      },
      async edit(id, version, removed, html, files) {
        const result = await editPostComment(post.id, id, version, removed, html, files, "edited-row");
        if (result.ok) onChange("edit" in result ? result.edit : result.comments);
        return result;
      },
      async remove(id, version) {
        const result = await deletePostComment(post.id, id, version);
        if (result.ok) onChange(result.comments);
        return result;
      }
    }} />;
}
