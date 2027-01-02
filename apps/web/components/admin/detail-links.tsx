"use client";

import type { Route } from "next";
import Link from "next/link";
import type { PageNotice } from "@/components/ui/page-toasts";
import { ArrowSquareOut, Copy, LinkSimple } from "@/lib/icons";

/** The submenu of "Chi tiết" in a right-click menu. */
export function DetailLinks({ href, close, say }: { href: Route; close: () => void; say: (tone: PageNotice["tone"], text: string) => void }) {
  return <>
    <Link className="org-directory-edit" href={href} onClick={close}><ArrowSquareOut size={16} aria-hidden="true" />Xem chi tiết</Link>
    <button className="org-directory-edit" type="button" onClick={() => {
      close();
      void navigator.clipboard.writeText(new URL(href, window.location.origin).href)
        .then(() => say("success", "Sao chép đường dẫn thành công."), () => say("error", "Trình duyệt không cho sao chép đường dẫn."));
    }}><LinkSimple size={16} aria-hidden="true" />Sao chép đường dẫn</button>
    <a className="org-directory-edit" href={href} target="_blank" rel="noreferrer" onClick={close}><Copy size={16} aria-hidden="true" />Mở tab mới</a>
  </>;
}
