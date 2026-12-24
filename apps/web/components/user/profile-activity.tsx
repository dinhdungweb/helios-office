"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { ModalDialog } from "@/components/ui/primitives";

export function ProfileActivity({ children, employeeId }: { children: ReactNode; employeeId: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  function close() {
    const back = new URLSearchParams(location.search).get("returnTab");
    const params = new URLSearchParams({ customMenu: "employee-profile", employeeId });
    if (back && ["work", "benefit", "allowance", "resume", "furlough"].includes(back)) params.set("tab", back);
    location.replace("/user?" + params);
  }
  return (
    <ModalDialog
      title="Lịch sử hoạt động"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onCloseRequest={close}
    >
      {children}
    </ModalDialog>
  );
}
