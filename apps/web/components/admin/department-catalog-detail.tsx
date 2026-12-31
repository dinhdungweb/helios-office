"use client";

import { useCallback, useState, useTransition, type ComponentType } from "react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { DepartmentCatalogDialog, DepartmentConfirmDialog } from "@/components/admin/department-catalog-dialog";
import { PersonnelCategoryHistoryDialog } from "@/components/admin/personnel-category-history";
import { ResponsiveToolbarActionMenu, type ResponsiveToolbarAction } from "@/components/admin/responsive-toolbar-action-menu";
import { PageToasts, type PageNotice } from "@/components/ui/page-toasts";
import { RowActionConfiguration } from "@/components/ui/row-action-configuration";
import { useActionGroups } from "@/components/ui/use-action-groups";
import { deleteDepartmentCatalogsAction, getDepartmentCatalogHistoryAction } from "@/lib/department-tools-actions";
import { Clock, Copy, MagicWand, PencilSimple, Trash } from "@/lib/icons";
import type { CatalogKind, DepartmentCatalogItem } from "@/lib/org-chart-api";
import type { CategoryHistoryQuery } from "@/lib/personnel-category-types";
import css from "@/components/admin/department-tools.module.css";

const kinds: Record<CatalogKind, { title: string; name: string; scope: string }> = {
  businessUnit: { title: "Khối nghiệp vụ", name: "Tên nghiệp vụ", scope: "admin.department-units.detail-actions" },
  departmentType: { title: "Loại phòng ban", name: "Tiêu đề", scope: "admin.department-types.detail-actions" }
};
type Action = "edit" | "delete" | "copy" | "history";
const definitions: Record<Action, { label: string; Icon: ComponentType<{ size?: number; "aria-hidden"?: "true" }> }> = {
  edit: { label: "Sửa", Icon: PencilSimple }, delete: { label: "Xóa", Icon: Trash }, copy: { label: "Nhân bản", Icon: Copy },
  history: { label: "Lịch sử hoạt động", Icon: Clock }
};
const defaults: Action[][] = [["edit", "delete", "copy", "history"]];

// HR-09: page of one "Khối nghiệp vụ" or "Loại phòng ban".
export function DepartmentCatalogDetail({ item }: { item: DepartmentCatalogItem }) {
  const { title, name, scope } = kinds[item.kind];
  const router = useRouter();
  const [open, setOpen] = useState<Action | null>(null);
  const [notice, setNotice] = useState<PageNotice | null>(null);
  const [deleting, remove] = useTransition();
  const { groups, ready, setGroups, configuring, setConfiguring, endpoint } = useActionGroups(scope, defaults);
  const loadHistory = useCallback((query: CategoryHistoryQuery) => getDepartmentCatalogHistoryAction(item.id, query), [item.id]);
  const say = (tone: PageNotice["tone"], text: string) => setNotice({ id: crypto.randomUUID(), tone, text });
  const close = () => setOpen(null);

  const actions: ResponsiveToolbarAction[] = [
    ...groups.flat().map((key) => {
      const { label, Icon } = definitions[key];
      return {
        key, icon: <Icon size={16} aria-hidden="true" />, label: key === "history" ? "Lịch sử" : label, onClick: () => setOpen(key),
        // 1Office shows it for units too, but switched off.
        disabled: key === "copy" && item.kind === "businessUnit"
      };
    }),
    { key: "customize", icon: <MagicWand size={16} aria-hidden="true" />, label: "Tùy chỉnh", disabled: !ready, onClick: () => setConfiguring(true) }
  ];

  return <main className={`admin-user-list-page department-directory-page ${css.detail}`} aria-label={`Chi tiết ${title}`}>
    <PageToasts items={notice ? [notice] : []} />
    <section className="admin-user-toolbar department-directory-toolbar has-responsive-actions" aria-label={`Thao tác ${title}`}>
      <div className="admin-user-toolbar-left" />
      <ResponsiveToolbarActionMenu ariaLabel="Mở menu thao tác" actions={actions} />
    </section>
    <section className={css.card} aria-labelledby="department-catalog-info">
      <h2 id="department-catalog-info">Thông tin chung</h2>
      <dl><dt>{name}</dt><dd>{item.name}</dd></dl>
    </section>

    {open === "edit" || open === "copy" ? <DepartmentCatalogDialog kind={item.kind} item={{ id: open === "edit" ? item.id : undefined, name: item.name, active: item.active }}
      // 1Office titles this form without "Sửa" on the page of a type.
      title={open === "edit" && item.kind === "departmentType" ? title : undefined}
      onClose={close} onSaved={() => {
        say("success", open === "edit" ? "Cập nhật thành công" : "Đã tạo mới thành công");
        close();
        router.refresh();
      }} /> : null}
    {open === "delete" ? <DepartmentConfirmDialog pending={deleting} onClose={close} onConfirm={() => remove(async () => {
      const result = await deleteDepartmentCatalogsAction([item.id]);
      if (result.ok) return router.replace(`/admin/settings/org-chart?tab=${item.kind}&deleted=1` as Route);
      close();
      say("error", result.error);
    })}>Bạn có chắc muốn xóa bản ghi này</DepartmentConfirmDialog> : null}
    {open === "history" ? <PersonnelCategoryHistoryDialog item={item} loadHistory={loadHistory} changesOnly onClose={close} /> : null}
    {configuring ? <RowActionConfiguration title={`Tùy chỉnh tác vụ chi tiết ${title}`} groups={groups} defaults={defaults} actions={definitions}
      endpoint={endpoint} onDone={setGroups} onClose={() => setConfiguring(false)} /> : null}
  </main>;
}
