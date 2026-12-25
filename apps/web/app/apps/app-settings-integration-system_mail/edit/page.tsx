import { MailPage, type MailParams } from "@/components/admin/mailing/mail-page";

export default async function Page({ searchParams }: { searchParams: Promise<MailParams> }) {
  return <MailPage area="system_mail" mode="edit" params={await searchParams} />;
}
