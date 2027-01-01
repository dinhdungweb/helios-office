"use client";

import { useEffect, useRef, useState } from "react";
import { DiscussionComposer } from "@/components/discussion/discussion";
import { PostComments } from "./post-comments";
import { ChatCircleText, DotsThree, ShareFat, ThumbsUp, SpeakerHigh } from "@/lib/icons";
import { commentOnPost, getPostComments, type CompanyPost, type PostComment } from "@/lib/post-actions";
import { formatDateTime, initials } from "@/lib/request-format";
import css from "./intranet-feed.module.css";

function PostThread({ post, open, revision }: { post: CompanyPost; open: boolean; revision: number }) {
  const [comments, setComments] = useState<PostComment[]>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const container = useRef<HTMLDivElement>(null);
  const reload = () => setRetry(value => value + 1);
  useEffect(() => {
    if (!open || !container.current) return;
    let active = true;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      getPostComments(post.id).then(rows => {
        if (!active) return;
        setFailed(!rows);
        if (rows) setComments(rows);
      }).catch(() => { if (active) setFailed(true); });
    }, { rootMargin: "400px" });
    observer.observe(container.current);
    return () => { active = false; observer.disconnect(); };
  }, [post.id, post.comments, open, retry, revision]);
  return <div ref={container} hidden={!open}>
    {failed ? <p role="alert">Không tải được thảo luận.{" "}
      <button type="button" onClick={() => { setFailed(false); reload(); }}>Thử lại</button>
    </p> : !comments && <p role="status">Đang tải thảo luận…</p>}
    {comments && <PostComments post={post} comments={comments} reload={reload} />}
  </div>;
}

function PostCard({ post, avatar }: { post: CompanyPost; avatar: string }) {
  const composer = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(post.comments > 0);
  const [revision, setRevision] = useState(0);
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
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{post.comments} bình luận</button>
      </div>
      <footer className="post-actions">
        <button type="button"><ThumbsUp size={17} weight="duotone" aria-hidden="true" />Thích</button>
        <button type="button" onClick={() => {
          if (post.comments) setOpen(true);
          composer.current?.querySelector<HTMLElement>('[role="textbox"]')?.focus();
        }}><ChatCircleText size={17} weight="duotone" aria-hidden="true" />Bình luận</button>
        <button type="button"><ShareFat size={17} weight="duotone" aria-hidden="true" />Chia sẻ</button>
      </footer>
      <div ref={composer} className={css.reply} role="group" aria-label={`Bình luận bài ${post.title}`}>
        <span className="avatar" aria-hidden="true">{avatar}</span>
        <DiscussionComposer keywords={{ "Tiêu đề": post.title, "Người đăng": post.authorName }}
          onSend={async (html, files) => {
            const result = await commentOnPost(post.id, html, files);
            if (result.ok) {
              setOpen(true);
              setRevision(value => value + 1);
            }
            return result;
          }} />
      </div>
      <PostThread post={post} open={open} revision={revision} />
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
