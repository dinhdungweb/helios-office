"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PayrollRowMenu, usePayrollRowMenu } from "@/components/payroll/payroll-row-menu";
import { FormCheckbox } from "@/components/ui/form-controls";
import { IconButton, StateBlock } from "@/components/ui/primitives";
import { deleteApprovalWorkflowsAction, duplicateApprovalWorkflowAction, setApprovalWorkflowActiveAction } from "@/lib/approval-workflow-actions";
import type { ApprovalWorkflowData, ApprovalWorkflowRecord } from "@/lib/approval-workflow-api";
import { REQUEST_WORKFLOW_OBJECT, REQUEST_WORKFLOW_TYPES } from "@/lib/approval-workflow-scope";
import { Copy, DotsThree, FileText, PencilSimple, Plus, Trash, UserCircle } from "@/lib/icons";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";

const objectLabels: Record<string, string> = {
  [REQUEST_WORKFLOW_OBJECT]: "Đơn từ",
  leave: "Đơn xin nghỉ",
  absence: "Đơn vắng mặt",
  overtime: "Đơn làm thêm",
  checkin_out: "Đơn giải trình chấm công",
  shift_change: "Đơn đổi ca",
  resignation: "Đơn xin thôi việc",
  business_trip: "Đơn công tác",
  decision: "Quyết định",
  personnel_profile: "Hồ sơ nhân sự",
  profile_change: "Đề nghị cập nhật hồ sơ",
  labor_contract: "Hợp đồng lao động",
  leave_request: "Đơn nghỉ phép",
  proposal: "Đề xuất",
  payroll_cycle: "Bảng lương",
  shift_assignment_plan: "Phân ca làm việc"
};

// Leave types seeded by migration 20261126010000_approval_engine; other codes show as stored.
const subObjectLabels: Record<string, string> = {
  annual: "Nghỉ phép năm",
  sick: "Nghỉ ốm (BHXH)",
  unpaid: "Nghỉ không lương",
  marriage: "Nghỉ kết hôn",
  child_marriage: "Nghỉ con kết hôn",
  bereavement: "Nghỉ tang",
  maternity: "Nghỉ thai sản (BHXH)"
};

function normalize(value: string) {
  return value.trim().toLocaleLowerCase("vi");
}

function formatDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "--";
  return new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "medium" }).format(date);
}

function initials(person: ApprovalWorkflowRecord["createdBy"]) {
  return person?.fullName.split(" ").filter(Boolean).slice(-2).map((part) => part[0]).join("").toUpperCase() || "A";
}

function scopeLabel(item: ApprovalWorkflowRecord) {
  if (item.objectType === REQUEST_WORKFLOW_OBJECT) {
    if (!item.requestTypes?.length) return "Tất cả loại đơn";
    return item.requestTypes.map((type) => REQUEST_WORKFLOW_TYPES.find((option) => option.type === type)?.label ?? type).join(", ");
  }
  return item.subObject === "all" ? "Tất cả" : subObjectLabels[item.subObject] ?? item.subObject;
}

export function ApprovalWorkflowSettingsBoard({ data, query = "", payroll = false, requestScope = false }: {
  data: ApprovalWorkflowData;
  query?: string;
  payroll?: boolean;
  requestScope?: boolean;
}) {
  const router = useRouter();
  const rowMenu = usePayrollRowMenu<ApprovalWorkflowRecord>();
  const menuItem = rowMenu.menu?.row;
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [isDeleting, startDelete] = useTransition();
  const workflows = useMemo(() => {
    const term = normalize(query);
    return term ? data.workflows.filter((item) => normalize(
      [item.code, item.name, item.objectType, objectLabels[item.objectType], scopeLabel(item)].join(" ")
    ).includes(term)) : data.workflows;
  }, [data.workflows, query]);
  const allSelected = workflows.length > 0 && workflows.every((item) => selectedIds.includes(item.id));
  const createObject = payroll ? "payroll_cycle" : requestScope ? REQUEST_WORKFLOW_OBJECT : "";
  const scopeQuery = requestScope ? "?scope=requests" : "";

  // AP-07 / AP-08: the server checks the diagram before activating and explains what is missing.
  const runRowAction = (work: () => Promise<{ ok: boolean; error?: string; errors?: string[] }>) => {
    rowMenu.close();
    rowMenu.anchor.current?.focus({ preventScroll: true });
    setMessage("");
    startDelete(async () => {
      const result = await work();
      if (!result.ok) {
        setMessage([result.error ?? "Không thực hiện được.", ...(result.errors ?? [])].join(" "));
        return;
      }
      router.refresh();
    });
  };

  const deleteSelected = () => {
    if (!window.confirm(`Xóa ${selectedIds.length} quy trình đã chọn?`)) return;
    setMessage("");
    startDelete(async () => {
      const result = await deleteApprovalWorkflowsAction(selectedIds);
      if (!result.ok) {
        setMessage(result.error ?? "Không xóa được quy trình.");
        return;
      }
      setSelectedIds([]);
      router.refresh();
    });
  };

  return (
    <section className="approval-workflow-card" aria-labelledby="approval-workflow-title">
      <header className="approval-workflow-list-header">
        {selectedIds.length > 0 ? (
          <button className="personnel-catalog-selection-action" disabled={isDeleting} type="button" onClick={deleteSelected}>
            <Trash size={16} aria-hidden="true" />
            {isDeleting ? "Đang xóa" : "Xóa"}
          </button>
        ) : (
          <h2 id="approval-workflow-title"><Plus size={18} aria-hidden="true" /> Quy trình duyệt</h2>
        )}
        <ToolbarMenu>
        <Link className="approval-workflow-create-link" href={`/admin/settings/approval-workflows/new${createObject ? `?object=${createObject}` : ""}`}>
          <Plus size={16} aria-hidden="true" /> Tạo mới
        </Link>
        </ToolbarMenu>
      </header>

      {message ? <p className="personnel-catalog-message is-error" role="alert">{message}</p> : null}
      {data.source === "unavailable" ? (
        <StateBlock tone="error" title="Chưa kết nối được API quy trình duyệt">{data.error}</StateBlock>
      ) : workflows.length === 0 ? (
        <div className="approval-workflow-empty">
          <FileText size={34} weight="duotone" aria-hidden="true" />
          <span>Không tìm thấy kết quả nào</span>
        </div>
      ) : (
        <div className="approval-workflow-table-shell" tabIndex={0} aria-label="Bảng quy trình duyệt có thể cuộn ngang">
          <p className="approval-workflow-record-count">Hiển thị 1 - {workflows.length} / {workflows.length} bản ghi</p>
          <table className="approval-workflow-table">
            <thead>
              <tr>
                <th><FormCheckbox label={<span className="sr-only">Chọn tất cả quy trình</span>} checked={allSelected} onChange={() => setSelectedIds(allSelected ? [] : workflows.map((item) => item.id))} /></th>
                <th>Mã quy trình</th><th>Tên quy trình</th><th>Đối tượng</th><th>Đối tượng con</th><th>Trạng thái</th>
                <th>Phiên bản</th><th>Loại duyệt</th><th>Người theo dõi</th><th>Hiển thị sơ đồ duyệt</th>
                <th>Ngày tạo</th><th>Ngày cập nhật</th><th>Tạo bởi</th><th>Người cập nhật</th>
              </tr>
            </thead>
            <tbody>
              {workflows.map((item) => (
                <tr key={item.id} onContextMenu={(event) => rowMenu.open(event, item, true)}>
                  <td><FormCheckbox label={<span className="sr-only">Chọn {item.name}</span>} checked={selectedIds.includes(item.id)} onChange={() => setSelectedIds((current) => current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id])} /></td>
                  <td>{item.code ?? "--"}</td>
                  <td>
                    <div className="approval-workflow-name-cell">
                      <a className="approval-workflow-name-link" href={`/admin/settings/approval-workflows/${item.id}${scopeQuery}`}><strong>{item.name}</strong></a>
                      <IconButton
                        className="approval-workflow-menu-trigger"
                        label={`Thao tác cho ${item.name}`}
                        aria-expanded={menuItem?.id === item.id}
                        onClick={(event) => rowMenu.open(event, item, false)}
                      >
                        <DotsThree size={18} aria-hidden="true" />
                      </IconButton>
                    </div>
                  </td>
                  <td>{objectLabels[item.objectType] ?? item.objectType}</td>
                  <td className="approval-workflow-scope-cell">{scopeLabel(item)}</td>
                  <td><span className={`approval-workflow-status is-${item.status}`}>{item.status === "active" ? "Hoạt động" : item.status === "draft" ? "Bản nháp" : "Tạm dừng"}</span></td>
                  <td><strong className="approval-workflow-version">{item.versionMode ? "Dùng thật" : "Thử nghiệm"}</strong></td>
                  <td>{item.approvalType === "approver_option" ? "Tùy chọn người duyệt" : "Quy trình duyệt"}</td>
                  <td>{item.follower ? <span className="approval-workflow-person" title={item.follower.fullName}>{initials(item.follower)}</span> : <UserCircle className="approval-workflow-follower-empty" size={26} aria-label="Chưa chọn" />}</td>
                  <td>{item.showFlowInObject ? "Có" : "Không"}</td>
                  <td>{formatDateTime(item.createdAt)}</td><td>{formatDateTime(item.updatedAt)}</td>
                  <td><span className="approval-workflow-person" title={item.createdBy?.fullName ?? "Admin"}>{initials(item.createdBy)}</span></td>
                  <td><span className="approval-workflow-person" title={item.updatedBy?.fullName ?? "Admin"}>{initials(item.updatedBy)}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {menuItem && (
        <PayrollRowMenu controller={rowMenu} label={`Thao tác cho ${menuItem.name}`}>
          <button disabled={isDeleting} type="button" onClick={() => runRowAction(() => setApprovalWorkflowActiveAction(menuItem.id, menuItem.status !== "active"))}>
            {menuItem.status === "active" ? "Tạm dừng" : "Kích hoạt"}
          </button>
          <Link href={`/admin/settings/approval-workflows/${menuItem.id}${scopeQuery}`} onClick={rowMenu.close}>
            <PencilSimple size={16} aria-hidden="true" /> Cập nhật
          </Link>
          <button disabled={isDeleting} type="button" onClick={() => runRowAction(() => duplicateApprovalWorkflowAction(menuItem.id))}>
            <Copy size={16} aria-hidden="true" /> Nhân bản
          </button>
        </PayrollRowMenu>
      )}
    </section>
  );
}
