"use client";

import { useRouter } from "next/navigation";
import { TwoFactorPanel } from "@/components/auth/two-factor-panel";
import { Button } from "@/components/ui/primitives";
import type { TwoFactorStatus } from "@/lib/two-factor-actions";

export function PayrollTemplateAccess({ status }: { status: TwoFactorStatus }) {
  const router = useRouter();
  return (
    <section aria-label="Xác thực bảo mật 2 lớp">
      <p>Xác thực bảo mật 2 lớp để truy cập mẫu bảng lương.</p>
      <TwoFactorPanel mode="login" status={status} onDone={() => router.refresh()} />
      <Button onClick={() => router.refresh()}>Kiểm tra lại phiên xác thực</Button>
    </section>
  );
}
