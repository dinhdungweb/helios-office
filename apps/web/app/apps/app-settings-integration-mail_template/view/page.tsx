import { MailPage, type MailParams } from "@/components/admin/mailing/mail-page";

export default async function Page({ searchParams }: { searchParams: Promise<MailParams> }) {
  return <MailPage area="mail_template" mode="view" params={await searchParams} />;
}
