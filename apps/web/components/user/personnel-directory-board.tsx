"use client";

import {EmployeeLabelFilter} from "./employee-label-filter";
import {EmployeeLabelAssignment,EmployeeLabelChip} from "./employee-labels";
import labelCss from "./employee-labels.module.css";
import { AccountActivationModal } from "@/components/admin/account-provision-dialog";
import type { getAccountProvisionOptions, AccountProvisionEmployee } from "@/lib/account-access-api";
import { PayrollRowMenu, usePayrollRowMenu } from "@/components/payroll/payroll-row-menu";
import { DotsThree, CheckCircle } from "@/lib/icons";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { EmployeeEditorDialog } from "@/components/admin/employee-editor-dialog";
import { ResponsiveToolbarActionMenu } from "@/components/admin/responsive-toolbar-action-menu";
import { FormCheckbox, FormSelect } from "@/components/ui/form-controls";
import { Button } from "@/components/ui/primitives";
import { ImportDialog } from "@/components/ui/import-dialog";
import { ListPagination } from "@/components/ui/list-pagination";
import { ExportStatus, useServerExport } from "@/components/ui/use-server-export";
import {
  CaretRight,
  CaretDown,
  Certificate,
  ChatCircleText,
  EnvelopeSimple,
  FileDownload,
  Export,
  FileText,
  GearSix,
  ListBullets,
  PencilSimple,
  SlidersHorizontal,
  Tag,
  Trash,
  UploadSimple,
  UserStatus
} from "@/lib/icons";
import { datedCsvFilename, exportCsv } from "@/lib/csv-export";
import { listEmployeeManagersAction } from "@/lib/employee-directory-actions";
import type { EmployeeDirectoryRecord, EmployeeImportType, EmployeeManagerOption, PersonnelListData } from "@/lib/employee-directory-api";
import { personnelListFilters, personnelListHref, personnelListParams, type PersonnelListQuery } from "@/lib/personnel-list-query";

import type { PersonnelFilter } from "@/lib/dashboard-filters";
import { employeeGenderLabel, employeeJobTitleLabel, employeePositionLabel, employeeRankLabel } from "@/lib/employee-profile-display";

const tabs: Array<{ key: PersonnelFilter; label: string }> = [
  { key: "all", label: "Tất cả" },
  { key: "active", label: "Đang làm việc" },
  { key: "new", label: "Mới tháng này" },
  { key: "resigned", label: "Nghỉ việc" }
];

function formatDate(value?: string | null) {
  if (!value || Number.isNaN(Date.parse(value))) {
    return "--";
  }

  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  }).format(new Date(value));
}

function positionLabel(employee: EmployeeDirectoryRecord) {
  return employeePositionLabel(employee);
}

function titleLabel(employee: EmployeeDirectoryRecord) {
  return employeeJobTitleLabel(employee);
}

function accountCreatedDate(employee: EmployeeDirectoryRecord) {
  return employee.accountCreatedAt ?? null;
}

function employeeProfileHref(employee: EmployeeDirectoryRecord) {
  return `/user?customMenu=employee-profile&employeeId=${encodeURIComponent(employee.id)}`;
}

function PersonnelFilterMenu({ data, query }: { data: PersonnelListData; query: PersonnelListQuery }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const filtered = personnelListFilters.some(({ key }) => Boolean(query[key]));

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || rootRef.current?.querySelector('[aria-haspopup="listbox"][aria-expanded="true"]')) return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  return (
    <div className="admin-user-filter-wrap" ref={rootRef}>
      <button
        className={`admin-user-filter-trigger${filtered || open ? " is-active" : ""}`}
        type="button"
        ref={buttonRef}
        aria-label="Bộ lọc danh sách nhân sự"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((current) => !current)}
      >
        <SlidersHorizontal size={18} strokeWidth={1.8} aria-hidden="true" />
      </button>
      {open ? (
        <form action="/apps/personnel-profile-profile" id={panelId} className="personnel-list-filter-panel" aria-label="Bộ lọc hồ sơ">
          <input name="filter" type="hidden" value={query.filter} />
          <input name="q" type="hidden" value={query.q} />
          {query.labelIds&&<><input type="hidden" name="labelIds" value={query.labelIds}/><input type="hidden" name="labelMode" value={query.labelMode??"any"}/></>}
          {personnelListFilters.map(({ key, label, options }) => {
            const choices = data[options].map(({ id, name }) => ({ value: id, label: name }));
            if (query[key] && !choices.some(({ value }) => value === query[key])) {
              choices.push({ value: query[key], label: "Đã chọn" });
            }
            return (
              <div className="form-field" key={key}>
                <span>{label}</span>
                <FormSelect
                  ariaLabel={label}
                  defaultValue={query[key]}
                  menuLabel={`Danh sách ${label.toLocaleLowerCase("vi")}`}
                  name={key}
                  options={[{ value: "", label: "Tất cả" }, ...choices]}
                  placeholder="Tất cả"
                />
              </div>
            );
          })}
          <div className="personnel-list-filter-actions">
            {filtered ? (
              <Link className="secondary-button" href={personnelListHref({ ...query, departmentId: "", positionId: "", jobTitleId: "", page: 1 })}>
                Bỏ lọc
              </Link>
            ) : null}
            <Button type="submit" variant="primary">Áp dụng</Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

export function PersonnelDirectoryBoard({ canEdit, data, importType, query, provisionOptions }: {
  provisionOptions?: Awaited<ReturnType<typeof getAccountProvisionOptions>> | null;
  canEdit: boolean;
  data: PersonnelListData;
  importType: EmployeeImportType | null;
  query: PersonnelListQuery;
}) {
  const rowMenu = usePayrollRowMenu<EmployeeDirectoryRecord>();
  const [labelEmployee,setLabelEmployee]=useState<EmployeeDirectoryRecord|null>(null);
  const [provisionNotice, setProvisionNotice] = useState("");
  const [activating, setActivating] = useState<AccountProvisionEmployee | null>(null);
  const router = useRouter();
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [selectedEmployees, setSelectedEmployees] = useState<Map<string, EmployeeDirectoryRecord>>(() => new Map());
  const [isBulkMenuOpen, setIsBulkMenuOpen] = useState(false);
  const [editor, setEditor] = useState<{ employee: EmployeeDirectoryRecord; managers: EmployeeManagerOption[] } | null>(null);
  const [editorError, setEditorError] = useState("");
  const [loadingEditor, startEditor] = useTransition();
  const bulkMenuRef = useRef<HTMLDivElement | null>(null);
  const serverExport = useServerExport();
  const { page, limit, pageCount, total, counts } = data.pagination;
  const pageStartIndex = (page - 1) * limit;
  const visibleEmployees = data.employees;
  const selectedVisibleCount = visibleEmployees.filter(({ id }) => selectedEmployees.has(id)).length;
  const areAllVisibleEmployeesSelected = visibleEmployees.length > 0 && selectedVisibleCount === visibleEmployees.length;
  const isSomeVisibleEmployeeSelected = selectedVisibleCount > 0 && !areAllVisibleEmployeesSelected;
  const selectedCount = selectedEmployees.size;
  const hasSelectedRows = selectedCount > 0;
  const displayStart = visibleEmployees.length > 0 ? pageStartIndex + 1 : 0;
  const displayEnd = visibleEmployees.length ? pageStartIndex + visibleEmployees.length : 0;

  const exportEmployees = (employees: EmployeeDirectoryRecord[]) => {
    exportCsv({
      filename: datedCsvFilename("danh-sach-nhan-su"),
      rows: employees,
      columns: [
        { header: "Mã NS", value: (employee) => employee.code },
        { header: "Mã chấm công", value: (employee) => employee.attendanceCode },
        { header: "Họ và tên", value: (employee) => employee.fullName },
        { header: "Phòng ban", value: (employee) => employee.department },
        { header: "Vị trí", value: positionLabel },
        { header: "Chức vụ", value: titleLabel },
        { header: "Ngày vào", value: (employee) => formatDate(employee.startDate) },
        { header: "Trạng thái", value: (employee) => employee.status },
        { header: "Email", value: (employee) => employee.accountEmail },
        { header: "Ngày tạo tài khoản", value: (employee) => formatDate(accountCreatedDate(employee)) }
      ]
    });
  };

  useEffect(() => {
    if (!isBulkMenuOpen) {
      return;
    }

    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!bulkMenuRef.current?.contains(event.target as Node)) {
        setIsBulkMenuOpen(false);
      }
    };

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsBulkMenuOpen(false);
      }
    };

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isBulkMenuOpen]);

  const toggleAllVisibleEmployees = () => {
    setSelectedEmployees((current) => {
      const next = new Map(current);

      if (areAllVisibleEmployeesSelected) {
        visibleEmployees.forEach(({ id }) => next.delete(id));
      } else {
        visibleEmployees.forEach((employee) => next.set(employee.id, employee));
      }

      return next;
    });
  };

  const toggleEmployee = (employee: EmployeeDirectoryRecord) => {
    setSelectedEmployees((current) => {
      const next = new Map(current);

      if (next.has(employee.id)) {
        next.delete(employee.id);
      } else {
        next.set(employee.id, employee);
      }

      return next;
    });
  };

  const openEditor = (employee: EmployeeDirectoryRecord) => {
    setEditorError("");
    startEditor(async () => {
      const managers = await listEmployeeManagersAction();
      if (!managers) {
        setEditorError("Không tải được danh sách quản lý. Vui lòng thử lại.");
        return;
      }
      setEditor({ employee, managers });
    });
  };

  return (
    <main className="admin-user-list-page personnel-directory-page" aria-label="Danh sách nhân sự">
      {data.source === "unavailable" ? (
        <section className="account-api-banner admin-user-api-banner" role="status">
          <strong>Chưa kết nối được dữ liệu nhân sự</strong>
          <span>{data.error ?? "Hãy bật API server rồi tải lại trang."}</span>
        </section>
      ) : null}

      {hasSelectedRows ? (
        <section className="personnel-directory-selection-bar" aria-label="Thao tác với nhân sự đã chọn">
          <div className="personnel-directory-selection-actions">
            <button type="button">
              <Certificate size={16} weight="duotone" aria-hidden="true" />
              <span>Tạo hồ sơ ký số</span>
            </button>
            <button type="button">
              <UserStatus size={16} weight="duotone" aria-hidden="true" />
              <span>Trạng thái</span>
            </button>
            <button type="button">
              <FileDownload size={16} weight="duotone" aria-hidden="true" />
              <span>Tải hồ sơ</span>
            </button>
            <button type="button">
              <FileText size={16} weight="duotone" aria-hidden="true" />
              <span>Biểu mẫu</span>
              <CaretDown size={13} weight="duotone" aria-hidden="true" />
            </button>
            <button type="button">
              <EnvelopeSimple size={16} weight="duotone" aria-hidden="true" />
              <span>Email</span>
            </button>
            <div className="personnel-directory-bulk-menu-wrap" ref={bulkMenuRef}>
              <button
                className="personnel-directory-bulk-more"
                type="button"
                aria-label="Mở thêm thao tác nhân sự"
                aria-expanded={isBulkMenuOpen}
                aria-haspopup="menu"
                onClick={() => setIsBulkMenuOpen((current) => !current)}
              >
                <CaretDown size={16} weight="duotone" aria-hidden="true" />
              </button>

              {isBulkMenuOpen ? (
                <div className="personnel-directory-bulk-menu" role="menu">
                  <button className="personnel-directory-mobile-menu-item" type="button" role="menuitem">
                    <Certificate size={17} weight="duotone" aria-hidden="true" />
                    <span>Tạo hồ sơ ký số</span>
                  </button>
                  <button className="personnel-directory-mobile-menu-item" type="button" role="menuitem">
                    <UserStatus size={17} weight="duotone" aria-hidden="true" />
                    <span>Trạng thái</span>
                  </button>
                  <button className="personnel-directory-mobile-menu-item" type="button" role="menuitem">
                    <FileDownload size={17} weight="duotone" aria-hidden="true" />
                    <span>Tải hồ sơ</span>
                  </button>
                  <button className="personnel-directory-mobile-menu-item" type="button" role="menuitem">
                    <FileText size={17} weight="duotone" aria-hidden="true" />
                    <span>Biểu mẫu</span>
                    <CaretRight size={15} weight="duotone" aria-hidden="true" />
                  </button>
                  <button className="personnel-directory-mobile-menu-item" type="button" role="menuitem">
                    <EnvelopeSimple size={17} weight="duotone" aria-hidden="true" />
                    <span>Email</span>
                  </button>
                  <button type="button" role="menuitem">
                    <ChatCircleText size={17} weight="duotone" aria-hidden="true" />
                    <span>Sms/Zalo</span>
                    <CaretRight size={15} weight="duotone" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      exportEmployees(Array.from(selectedEmployees.values()));
                      setIsBulkMenuOpen(false);
                    }}
                  >
                    <Export size={17} weight="duotone" aria-hidden="true" />
                    <span>Export</span>
                  </button>
                  <button type="button" role="menuitem">
                    <Tag size={17} weight="duotone" aria-hidden="true" />
                    <span>Gắn/Di chuyển nhãn</span>
                  </button>
                  <button type="button" role="menuitem">
                    <Trash size={17} weight="duotone" aria-hidden="true" />
                    <span>Xóa</span>
                  </button>
                </div>
              ) : null}
            </div>
          </div>

          <button className="personnel-directory-view-mode" type="button">
            <ListBullets size={17} weight="duotone" aria-hidden="true" />
            <span>Danh sách</span>
            <CaretDown size={13} weight="duotone" aria-hidden="true" />
          </button>
        </section>
      ) : (
        <nav className="department-directory-tabs personnel-directory-tabs" aria-label="Trạng thái nhân sự">
          {tabs.map((tab) => (
            <button
              className={query.filter === tab.key ? "is-active" : undefined}
              key={tab.key}
              type="button"
              aria-pressed={query.filter === tab.key}
              onClick={() => router.push(personnelListHref({ ...query, filter: tab.key, page: 1 }))}
            >
              {tab.label} ({counts[tab.key]})
            </button>
          ))}
        </nav>
      )}

      <ExportStatus state={serverExport.state} onDismiss={serverExport.dismiss} />

      <section className="admin-user-toolbar department-directory-toolbar personnel-directory-toolbar has-responsive-actions" aria-label="Công cụ danh sách nhân sự">
        <div className="admin-user-toolbar-left">
          <PersonnelFilterMenu data={data} query={query} />
          {hasSelectedRows ? (
            <span>
              Đã chọn <strong>{selectedCount}</strong> bản ghi
            </span>
          ) : (
            <span>
              Hiển thị {displayStart} - {displayEnd} / {total} bản ghi
            </span>
          )}
          <ListPagination
            ariaLabel="Chọn trang nhân sự"
            currentPage={page}
            pageCount={pageCount}
            onPageChange={(nextPage) => router.push(personnelListHref({ ...query, page: nextPage }))}
          />
        </div>

        {hasSelectedRows ? null : (
          <div className={labelCss.toolbarActions}><EmployeeLabelFilter query={query}/>
          <ResponsiveToolbarActionMenu
            ariaLabel="Mở menu thao tác nhân sự"
            actions={[
              {
                key: "export",
                icon: <Export size={16} weight="duotone" aria-hidden="true" />,
                label: serverExport.running ? "Đang xuất..." : "Export",
                onClick: () => {
                  if (serverExport.running) return;
                  void serverExport.run("employees", Object.fromEntries(personnelListParams({ ...query, page: 1 })));
                }
              },
              {
                key: "update-address",
                icon: <PencilSimple size={16} weight="duotone" aria-hidden="true" />,
                label: "Cập nhật địa chỉ mới"
              },
              {
                key: "email",
                icon: <EnvelopeSimple size={16} weight="duotone" aria-hidden="true" />,
                label: "Email"
              },
              {
                key: "sms",
                icon: <ChatCircleText size={16} weight="duotone" aria-hidden="true" />,
                label: "Sms/Zalo"
              },
              ...(importType ? [{
                key: "import",
                icon: <UploadSimple size={16} weight="duotone" aria-hidden="true" />,
                label: "Import",
                ...(importType.type === "employee_mapped" ? { href: "/apps/personnel-profile-profile/import" } : { onClick: () => setIsImportOpen(true) })
              }] : []),
              {
                key: "settings",
                href: "/admin/settings/job-positions",
                icon: <GearSix size={16} weight="duotone" aria-hidden="true" />,
                label: "Cài đặt"
              }
            ]}
          /></div>
        )}
      </section>

      {provisionNotice ? <p role="status" className="account-api-banner admin-user-api-banner">{provisionNotice}</p> : null}
      {editorError ? <p className="account-api-banner admin-user-api-banner" role="alert">{editorError}</p> : null}
      <div className="admin-user-table-shell personnel-directory-table-shell" tabIndex={0} aria-label="Bảng danh sách nhân sự có thể cuộn ngang">
        <table className="admin-user-table personnel-directory-table">
          <thead>
            <tr>
              <th scope="col">
                <FormCheckbox
                  checked={areAllVisibleEmployeesSelected}
                  className="admin-user-table-checkbox"
                  disabled={visibleEmployees.length === 0}
                  label={<span className="sr-only">Chọn tất cả nhân sự trên trang này</span>}
                  aria-checked={isSomeVisibleEmployeeSelected ? "mixed" : areAllVisibleEmployeesSelected}
                  onChange={toggleAllVisibleEmployees}
                />
              </th>
              <th scope="col">Mã NS</th>
              <th scope="col">Mã chấm công</th>
              <th scope="col">Họ và tên</th>
              <th scope="col">Phòng ban</th>
              <th scope="col">Vị trí</th>
              <th scope="col">Chức vụ</th>
              <th scope="col">Cấp bậc</th>
              <th scope="col">Ngày vào</th>
              <th scope="col">Chữ ký số</th>
              <th scope="col">Ngày sinh</th>
              <th scope="col">Giới tính</th>
              <th scope="col">Ngày tạo TK HOffice</th>
              {canEdit || provisionOptions ? <th className="personnel-directory-action-cell" scope="col"><span className="sr-only">Tác vụ</span></th> : null}
            </tr>
          </thead>
          <tbody>
            {visibleEmployees.map((employee) => (
              <tr key={employee.id} onContextMenu={(event) => { if (canEdit || provisionOptions) rowMenu.open(event, employee, true); }}>
                <td>
                  <FormCheckbox
                    checked={selectedEmployees.has(employee.id)}
                    className="admin-user-table-checkbox"
                    label={<span className="sr-only">Chọn {employee.fullName}</span>}
                    onChange={() => toggleEmployee(employee)}
                  />
                </td>
                <th scope="row">
                  <span className="personnel-directory-code">{employee.code}</span>
                </th>
                <td>{employee.attendanceCode ?? "--"}</td>
                <td>
                  <a className="personnel-directory-name-link" href={employeeProfileHref(employee)}>
                    {employee.fullName}
                  </a>
                  {employee.labels?.length?<div className={labelCss.chips}>{employee.labels.map(label=><EmployeeLabelChip key={label.id} label={label}/>)}</div>:null}
                </td>
                <td>{employee.department}</td>
                <td>{positionLabel(employee)}</td>
                <td>{titleLabel(employee)}</td>
                <td>{employeeRankLabel(employee, data.jobLevels, data.jobTitles)}</td>
                <td>{formatDate(employee.startDate)}</td>
                <td>Chưa tạo</td>
                <td>{typeof employee.profileData?.birthDate === "string" ? formatDate(employee.profileData.birthDate) : "--"}</td>
                <td>{employeeGenderLabel(employee.profileData?.gender)}</td>
                <td>{formatDate(accountCreatedDate(employee))}</td>
                {canEdit || provisionOptions ? <td className="personnel-directory-action-cell">
                  <button className="icon-button" type="button" aria-label={`Thao tác với ${employee.fullName}`} onClick={(event) => rowMenu.open(event, employee, false)}><DotsThree size={18} aria-hidden="true" /></button>
                  {canEdit ? <>
                  <button
                    className="icon-button"
                    type="button"
                    aria-label={`Sửa hồ sơ ${employee.fullName}`}
                    title="Sửa hồ sơ"
                    disabled={loadingEditor}
                    onClick={() => openEditor(employee)}
                  >
                    <PencilSimple size={16} weight="duotone" aria-hidden="true" />
                  </button>
                  </> : null}
                </td> : null}
              </tr>
            ))}
            {visibleEmployees.length === 0 ? (
              <tr>
                <td colSpan={canEdit ? 14 : 13}>
                  <span className="account-empty-state">Không tìm thấy hồ sơ phù hợp.</span>
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {labelEmployee&&<EmployeeLabelAssignment employee={labelEmployee} onClose={()=>setLabelEmployee(null)} onSaved={()=>{setLabelEmployee(null);router.refresh();}}/>}
      <PayrollRowMenu controller={rowMenu} label="Thao tác hồ sơ nhân sự">
        {rowMenu.menu && canEdit ? <button type="button" onClick={()=>{setLabelEmployee(rowMenu.menu!.row);rowMenu.close();}}><Tag size={16} aria-hidden="true"/>Nhãn</button>:null}
        {rowMenu.menu && canEdit ? <button type="button" onClick={() => { const employee = rowMenu.menu!.row; rowMenu.close(); openEditor(employee); }}><PencilSimple size={16} aria-hidden="true" />Sửa</button> : null}
        {rowMenu.menu && provisionOptions && !rowMenu.menu.row.accountId ? <button type="button" onClick={() => {
          const employee = provisionOptions.employees.find(({ id }) => id === rowMenu.menu!.row.id);
          rowMenu.close();
          if (employee) setActivating(employee);
          else setEditorError("Hồ sơ đã có tài khoản hoặc không còn đủ điều kiện. Hãy tải lại danh sách.");
        }}><CheckCircle size={16} aria-hidden="true" />Tạo tài khoản</button> : null}
      </PayrollRowMenu>
      {activating && provisionOptions ? <AccountActivationModal employees={[activating]} groups={provisionOptions.groups} permissions={provisionOptions.permissions}
        onClose={() => setActivating(null)} onSuccess={(message) => setProvisionNotice(message ?? "Đã kích hoạt tài khoản.")} /> : null}

      {isImportOpen && importType ? (
        <ImportDialog
          columns={importType.columns}
          title="Import hồ sơ nhân sự"
          type={importType.type}
          onClose={() => setIsImportOpen(false)}
          onImported={() => {
            router.refresh();
          }}
        />
      ) : null}
      {editor ? (
        <EmployeeEditorDialog
          key={editor.employee.id}
          data={data}
          employee={editor.employee}
          managers={editor.managers}
          onClose={() => setEditor(null)}
        />
      ) : null}
    </main>
  );
}
