"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { ModalDialog } from "@/components/ui/primitives";
import { updateRequestFollowersAction } from "@/lib/request-actions";
import type { RequestDetail } from "@/lib/request-format";
import { RequestPersonAvatar } from "./request-person-avatar";
import { RequestPeopleSelect } from "./request-people-select";
import css from "./request-discussion.module.css";

export function RequestFollowersList({ followers }: Pick<RequestDetail, "followers">) {
  return (
    <ul className={css.people}>
      {followers.map(person => (
        <li key={person.id}>
          <RequestPersonAvatar person={person} />
          <span>{person.fullName}</span>
        </li>
      ))}
    </ul>
  );
}

export function RequestFollowersDialog({ request, onClose }: { request: RequestDetail; onClose: () => void }) {
  const router = useRouter();
  const modal = useRef<HTMLDialogElement>(null);
  const fixed = request.followers.filter(p => p.source !== "requester_choice");
  const [original] = useState(() => request.followers.filter(p => p.source === "requester_choice").map(p => p.id));
  const [selected, setSelected] = useState(original);
  const unchanged = selected.length === original.length && original.every(id => selected.includes(id));
  const [version] = useState(request.version);
  const [saving, startSave] = useTransition();
  const [error, setError] = useState("");
  useEffect(() => {
    const el = modal.current;
    el?.showModal();
    return () => el?.close();
  }, []);

  function save() {
    if (saving || unchanged) return;
    setError("");
    startSave(async () => {
      const result = await updateRequestFollowersAction(request.id, selected, version).catch(() => null);
      if (!result?.ok) {
        setError(result?.error || "Không thể lưu người theo dõi. Vui lòng thử lại.");
        return;
      }
      onClose();
      router.refresh();
    });
  }

  return (
    <ModalDialog ref={modal} title="Người theo dõi" className={css.dialog} onCloseRequest={() => { if (!saving) onClose(); }}
      onCancel={event => { event.preventDefault(); if (!saving) onClose(); }}>
      <div className={css.dialogBody}>
        <RequestPeopleSelect label="Người theo dõi" variant="dialog" multiple value={selected} onChange={setSelected}
          existing={request.followers} exclude={[request.requester.id, ...fixed.map(p => p.id)]} disabled={saving} />
        {fixed.length > 0 && <div className={css.assigned}>
          <span>Người theo dõi theo quy trình</span>
          <RequestFollowersList followers={fixed} />
        </div>}
        {error && <div role="alert" className={css.error}>{error}</div>}
      </div>
      <footer className={css.footer}>
        <button type="button" className="primary-button" disabled={saving || unchanged} onClick={save}>{saving ? "Đang lưu…" : "Cập nhật"}</button>
        <button type="button" className="secondary-button" disabled={saving} onClick={onClose}>Hủy bỏ</button>
      </footer>
    </ModalDialog>
  );
}
