"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ModalDialog } from "@/components/ui/primitives";
import { getAppendixReasonsAction, terminateAppendixAction } from "@/lib/contract-actions";
import { TERMINATION_REASON_LABEL, type ContractAppendix, type TerminationReason } from "@/lib/contracts";
import { DateInput, Select } from "./personnel-contract-create-board";
import css from "./contracts.module.css";
import ui from "./appendix.module.css";

export function AppendixTerminationDialog({
  item,
  parentId,
  close
}: {
  item: ContractAppendix;
  parentId: string;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [date, setDate] = useState(item.termination?.date ?? item.effectiveTo ?? "");
  const [reason, setReason] = useState(item.termination?.reason ?? "");
  const [id, setId] = useState(item.termination?.resignationId ?? "");
  const [list, setList] = useState<{ value: string; label: string }[]>([]);
  const [error, fail] = useState("");
  const [busy, run] = useTransition();
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    if (reason !== "resignation") return;
    let live = true;
    getAppendixReasonsAction(item.id)
      .then((r) => {
        if (!live) return;
        if (!r.ok) return fail(r.error);
        setList(r.data.map((row) => ({ value: row.id, label: row.name })));
      })
      .catch(() => {
        if (live) fail("Không tải được lý do thôi việc.");
      });
    return () => {
      live = false;
    };
  }, [reason, item.id]);
  function save() {
    if (busy) return;
    if (!date || date < item.effectiveFrom || (item.effectiveTo && date > item.effectiveTo))
      return fail("Chọn ngày thanh lý trong thời hạn phụ lục.");
    if (!reason) return fail("Chọn lý do thanh lý.");
    fail("");
    run(async () => {
      const result = await terminateAppendixAction(parentId, item.id, {
        terminatedAt: date,
        reason: reason as TerminationReason,
        resignationId: reason === "resignation" && id ? id : undefined
      });
      if (!result.ok) return fail(result.error);
      close();
      router.refresh();
    });
  }
  return (
    <ModalDialog
      title="Thanh lý hợp đồng"
      className={ui.dialog + " " + ui.edit}
      ref={dialog}
      onCloseRequest={() => {
        if (!busy) close();
      }}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy && !dialog.current?.querySelector(".form-menu-floating")) close();
      }}
    >
      <form
        noValidate
        className={ui.form}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className={ui.body + " " + css.createPage + " " + ui.termination}>
          <div className={ui.grid}>
            <DateInput label="Ngày thanh lý" value={date} required onChange={setDate} />
            <Select
              label="Lý do thanh lý"
              required
              value={reason}
              options={Object.entries(TERMINATION_REASON_LABEL).map(([value, label]) => ({ value, label }))}
              onChange={(v) => {
                setReason(v);
                setId("");
                fail("");
              }}
            />
            {reason === "resignation" && <Select label="Lý do thôi việc" value={id} onChange={setId} options={list} />}
          </div>
          {error && (
            <div role="alert" className={ui.error}>
              {error}
            </div>
          )}
        </div>
        <footer className={ui.footer}>
          <button type="button" className="secondary-button" disabled={busy} onClick={close}>
            Hủy bỏ
          </button>
          <button type="submit" className="primary-button" disabled={busy}>
            Cập nhật
          </button>
        </footer>
      </form>
    </ModalDialog>
  );
}
