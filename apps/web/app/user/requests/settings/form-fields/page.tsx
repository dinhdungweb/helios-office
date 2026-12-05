import { redirect } from "next/navigation";
import { RequestFormFieldsBoard } from "@/components/user/request-form-fields-board";
import { UserFrame } from "@/components/user/user-frame";
import { requestFormFieldsAction } from "@/lib/request-actions";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { REQUEST_TYPE_OPTIONS, REQUEST_FORM_SLUG } from "@/lib/request-format";

export default async function RequestFormFieldsPage({ searchParams }: { searchParams?: Promise<{ type?: string }> }) {
  const user = await getCurrentSessionUserOrSignOut();
  if (user?.account?.adminRole !== "system_admin") redirect("/user/requests");
  const types = REQUEST_TYPE_OPTIONS.filter(({ type }) => Object.hasOwn(REQUEST_FORM_SLUG, type) && type !== "personnel_decision");
  const requested = (await searchParams)?.type;
  const type = types.find((item) => item.type === requested)?.type ?? "leave";
  const result = await requestFormFieldsAction(type);
  return (
    <UserFrame activeModule="requests" showSearch title="Trường tùy biến đơn từ">
      <RequestFormFieldsBoard key={type} type={type} types={types} fields={result.ok ? result.data.fields : []} loadError={result.ok ? undefined : result.error} />
    </UserFrame>
  );
}
