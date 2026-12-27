import { UserFrame } from "@/components/user/user-frame";
import { mailResendSettings } from "@/components/admin/mailing/mail-actions";
import { ResendForm } from "@/components/admin/mailing/mail-resend";

export default async function Page() {
  const config = await mailResendSettings().catch((e: Error) => e);
  return (
    <UserFrame activeModule="settings" title="Cài đặt" quickCreateAction={false}>
      {config instanceof Error ? <p role="alert">{config.message}</p> : <ResendForm initial={config} />}
    </UserFrame>
  );
}
