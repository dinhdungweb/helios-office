import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { ContractDenied } from "@/components/user/contract-denied";
import { warningList, warningOptions } from "@/lib/contract-warning-actions";
import { MagnifyingGlass } from "@/lib/icons";
import { contractPageAllowed } from "@/lib/contract-page-rules";
import { warningAccess, warningsPath } from "@/lib/contract-warnings";
import { WorkflowAdminShell } from "./workflow-admin-shell";
import { WorkflowCreateMenu } from "./workflow-template-list";
import { WorkflowErrorPanel } from "./workflow-pages";
import { WarningList } from "./warning-list";
import { WarningEditor } from "./warning-editor";

export async function WarningPage({ mode, params }: { mode: "list" | "edit" | "add"; params: { ID?: string; q?: string } }) {
  const user = await getCurrentSessionUserOrSignOut();
  const { admin, manage, view, create } = warningAccess(user?.account);
  if ((mode === "edit" && !manage) || (mode === "add" && !create) || (!view && (mode === "list" || params.ID)))
    return <ContractDenied />;
  const list = mode === "list";
  const [rules, options] = await Promise.all([
    view ? warningList() : { ok: true as const, data: [] },
    list ? null : warningOptions()
  ]);
  const title = { list: "Danh sách", edit: "Sửa", add: "Tạo mới" }[mode] + " cảnh báo thông minh";
  const q = params.q?.trim() ?? "";
  const current = rules.ok ? rules.data.find((r) => r.id === params.ID) : undefined;
  return (
    <WorkflowAdminShell
      title={title}
      warning
      admin={admin}
      quickCreateAction={create ? <WorkflowCreateMenu warningOnly={!admin} /> : false}
      search={
        list ? (
          <form className="user-top-search" action={warningsPath}>
            <MagnifyingGlass size={17} />
            <input aria-label="Tìm kiếm" name="q" type="search" placeholder="Tìm kiếm" defaultValue={q} />
          </form>
        ) : (
          false
        )
      }
    >
      {!rules.ok ? (
        <WorkflowErrorPanel title={title} error={rules.error} />
      ) : list ? (
        <WarningList
          key={q}
          manage={manage}
          create={create}
          results={contractPageAllowed(user?.account)}
          items={rules.data.filter((r) => (r.title + " Hợp đồng lao động " + r.editor).toLowerCase().includes(q.toLowerCase()))}
        />
      ) : !options?.ok || ((mode === "edit" || params.ID) && !current) ? (
        <WorkflowErrorPanel title={title} error={options && !options.ok ? options.error : "Không tìm thấy cảnh báo."} />
      ) : (
        <WarningEditor canList={view} key={mode + params.ID} current={current} edit={mode === "edit"} choices={options.data} />
      )}
    </WorkflowAdminShell>
  );
}
