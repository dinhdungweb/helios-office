"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DiscussionComposer } from "@/components/discussion/discussion";
import { useSentCommentScroll } from "@/components/discussion/use-sent-comment-scroll";
import { PostComments } from "./post-comments";
import { ChatCircleText, DotsThree, ShareFat, ThumbsUp, SpeakerHigh } from "@/lib/icons";
import { commentOnPost, getPostComments, type CompanyPost } from "@/lib/post-actions";
import { applyDiscussionChange, type PostDiscussion, type PostDiscussionChange } from "@/lib/post-threads";
import { formatDateTime, initials } from "@/lib/request-format";
import css from "./intranet-feed.module.css";

function PostCard({ post, avatar }: { post: CompanyPost; avatar: string }) {
  const composer = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(post.comments > 0);
  const [discussion, setDiscussion] = useState<PostDiscussion>();
  const count = discussion?.count ?? post.comments;
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const { list: container, reveal } = useSentCommentScroll(discussion?.comments);
  const generation = useRef(0);
  const reload = () => setRetry(value => value + 1);
  const applyComments = useCallback((change: PostDiscussionChange, sentId?: string) => {
    // Ignore any lazy read started before this write, even if it finishes later.
    generation.current++;
    setFailed(!change);
    if (change) setDiscussion(current => applyDiscussionChange(current, change));
    if (sentId) reveal(sentId);
  }, [reveal]);
  function expand() {
    if (!open) {
      setOpen(true);
      reload();
    }
  }
  useEffect(() => {
    if (!container.current) return;
    const request = generation.current;
    let active = true;
    const current = () => active && request === generation.current;
    // A collapsed thread is hidden and won't intersect. A successful first send
    // already supplied its rows, so opening after that send needs no second read.
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      if (!current()) return;
      getPostComments(post.id).catch(() => null).then(rows => {
        if (current()) applyComments(rows);
      });
    }, { rootMargin: "400px" });
    observer.observe(container.current);
    return () => { active = false; observer.disconnect(); };
  }, [post.id, post.comments, retry, applyComments, container]);

  return (
    <article className="post-card" aria-labelledby={`${post.id}-title`}>
      <header className="post-header">
        <span className="avatar avatar--square">{initials(post.authorName)}</span>
        <div>
          <strong>{post.authorName}</strong>
          <p>{formatDateTime(post.publishedAt)} · Công ty</p>
        </div>
        <div className="post-tools" aria-label="Tác vụ bài viết">
          <button className="icon-button" type="button" aria-label="Nghe thông báo">
            <SpeakerHigh size={16} weight="duotone" aria-hidden="true" />
          </button>
          <button className="icon-button" type="button" aria-label="Mở tùy chọn bài viết">
            <DotsThree size={17} weight="duotone" aria-hidden="true" />
          </button>
        </div>
      </header>
      <h3 id={`${post.id}-title`}>{post.title}</h3>
      <p className={css.body}>{post.body}</p>
      <div className="post-stats">
        <span><ThumbsUp size={16} weight="duotone" aria-hidden="true" /> {post.reactions}</span>
        <button type="button" aria-expanded={open} onClick={() => open ? setOpen(false) : expand()}>{count} bình luận</button>
      </div>
      <footer className="post-actions">
        <button type="button"><ThumbsUp size={17} weight="duotone" aria-hidden="true" />Thích</button>
        <button type="button" onClick={() => {
          if (count) expand();
          composer.current?.querySelector<HTMLElement>('[role="textbox"]')?.focus();
        }}><ChatCircleText size={17} weight="duotone" aria-hidden="true" />Bình luận</button>
        <button type="button"><ShareFat size={17} weight="duotone" aria-hidden="true" />Chia sẻ</button>
      </footer>
      <div ref={composer} className={css.reply} role="group" aria-label={`Bình luận bài ${post.title}`}>
        <span className="avatar" aria-hidden="true">{avatar}</span>
        <DiscussionComposer keywords={{ "Tiêu đề": post.title, "Người đăng": post.authorName }} refreshOnSuccess={false}
          onSend={async (html, files) => {
            const result = await commentOnPost(post.id, html, files);
            if (result.ok) {
              setOpen(true);
              applyComments(result.comments, result.data.id);
            }
            return result;
          }} />
      </div>
      <div ref={container} hidden={!open}>
        {failed ? <p role="alert">Không tải được thảo luận.{" "}
          <button type="button" onClick={() => { setFailed(false); reload(); }}>Thử lại</button>
        </p> : !discussion && <p role="status">Đang tải thảo luận…</p>}
        {discussion && <PostComments post={post} discussion={discussion} onChange={applyComments} />}
      </div>
    </article>
  );
}

export function IntranetFeed({ posts, avatar }: { posts: CompanyPost[] | null; avatar: string }) {
  return (
    <section className="feed-section" aria-labelledby="feed-title">
      <h1 className="sr-only" id="feed-title">Bảng tin công ty</h1>
      <div className="post-list">
        {posts === null ? <p className="post-card" role="alert">Không tải được bảng tin. Vui lòng tải lại trang.</p>
          : posts.length === 0 ? <p className="post-card">Chưa có bài viết nào được đăng cho toàn công ty.</p>
          : posts.map(post => <PostCard key={post.id} post={post} avatar={avatar} />)}
      </div>
    </section>
  );
}
