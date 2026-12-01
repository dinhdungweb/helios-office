"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { EmployeeEditorDialog } from "@/components/admin/employee-editor-dialog";
import { ResponsiveToolbarActionMenu } from "@/components/admin/responsive-toolbar-action-menu";
import { FormCheckbox, FormSelect } from "@/components/ui/form-controls";
import { ListPagination } from "@/components/ui/list-pagination";
import { Button, FormField, FormInput } from "@/components/ui/primitives";
import { ExportStatus, useServerExport } from "@/components/ui/use-server-export";
import {
  CaretDown,
  Export,
  GearSix,
  PencilSimple,
  SlidersHorizontal,
  X
} from "@/lib/icons";
import { datedCsvFilename, exportCsv } from "@/lib/csv-export";
import type { EmployeeDirectoryData, EmployeeDirectoryRecord } from "@/lib/employee-directory-api";

import { matchesPersonnelFilter, type PersonnelFilter } from "@/lib/dashboard-filters";

const pageSize = 50;

// Same split as matchesFilter, as params of the API's "employees" export.
const EXPORT_STATUS_PARAMS: Record<Exclude<PersonnelFilter, "new">, Record<string, string>> = {
  all: {},
  active: { status: "active,onboarding,offboarding" },
  resigned: { status: "resigned" }
};

const tabs: Array<{ key: PersonnelFilter; label: string }> = [
  { key: "active", label: "Đang làm việc" },
  { key: "all", label: "Tất cả" },
  { key: "new", label: "Mới trong tháng" },
  { key: "resigned", label: "Nghỉ việc" }
];

function formatDate(value?: string | null) {
  if (!value) {
    return "--";
  }

  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  }).format(new Date(value));
}

function tabCount(employees: EmployeeDirectoryRecord[], filter: PersonnelFilter) {
  return employees.filter((employee) => matchesPersonnelFilter(employee, filter)).length;
}

function positionLabel(employee: EmployeeDirectoryRecord) {
  return employee.positionName ?? employee.title ?? "--";
}

function titleLabel(employee: EmployeeDirectoryRecord) {
  return employee.jobTitleName ?? employee.title ?? "--";
}

function accountCreatedDate(employee: EmployeeDirectoryRecord) {
  return employee.accountCreatedAt ?? employee.createdAt ?? null;
}

function employeeProfileHref(employee: EmployeeDirectoryRecord) {
  return `/user?customMenu=employee-profile&employeeId=${encodeURIComponent(employee.id)}`;
}

export function PersonnelDirectoryBoard({ data, initialFilter = "all" }: { data: EmployeeDirectoryData; initialFilter?: PersonnelFilter }) {
  const [activeFilter, setActiveFilter] = useState<PersonnelFilter>(initialFilter);
  const [departmentId, setDepartmentId] = useState("");
  const [search, setSearch] = useState("");
  const [groupByDepartment, setGroupByDepartment] = useState(true);
  const [collapsedDepartments, setCollapsedDepartments] = useState<Set<string>>(() => new Set());
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<Set<string>>(() => new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const [editingEmployee, setEditingEmployee] = useState<EmployeeDirectoryRecord | null>(null);
  const filterRef = useRef<HTMLDivElement>(null);
  const filterTriggerRef = useRef<HTMLButtonElement>(null);
  const serverExport = useServerExport();
  const keyword = search.trim().toLocaleLowerCase("vi");
  const hasAdditionalFilters = Boolean(departmentId || keyword);
  const scopedEmployees = useMemo(() => data.employees.filter((employee) => {
    const matchesDepartment = !departmentId || employee.departmentId === departmentId;
    const fields = [employee.code, employee.fullName, employee.attendanceCode];
    const matchesKeyword = !keyword || fields.some((value) => value?.toLocaleLowerCase("vi").includes(keyword));
    return matchesDepartment && matchesKeyword;
  }), [data.employees, departmentId, keyword]);
  const filteredEmployees = scopedEmployees.filter((employee) => matchesPersonnelFilter(employee, activeFilter));
  const departmentCounts = new Map<string, number>();
  if (groupByDepartment) {
    filteredEmployees.sort((left, right) => left.department.localeCompare(right.department, "vi") || left.departmentId.localeCompare(right.departmentId));
    for (const employee of filteredEmployees) {
      departmentCounts.set(employee.departmentId, (departmentCounts.get(employee.departmentId) ?? 0) + 1);
    }
  }
  const pageCount = Math.max(1, Math.ceil(Math.max(filteredEmployees.length, 1) / pageSize));
  const safePage = Math.min(currentPage, pageCount);
  const pageStartIndex = (safePage - 1) * pageSize;
  const visibleEmployees = filteredEmployees.slice(pageStartIndex, pageStartIndex + pageSize);
  const visibleEmployeeIds = visibleEmployees
    .filter((employee) => !groupByDepartment || !collapsedDepartments.has(employee.departmentId))
    .map((employee) => employee.id);
  const selectedVisibleCount = visibleEmployeeIds.filter((id) => selectedEmployeeIds.has(id)).length;
  const areAllVisibleEmployeesSelected = visibleEmployeeIds.length > 0 && selectedVisibleCount === visibleEmployeeIds.length;
  const isSomeVisibleEmployeeSelected = selectedVisibleCount > 0 && !areAllVisibleEmployeesSelected;
  const selectedCount = selectedEmployeeIds.size;
  const hasSelectedRows = selectedCount > 0;
  const selectedEmployees = filteredEmployees.filter((employee) => selectedEmployeeIds.has(employee.id));
  const displayStart = visibleEmployees.length > 0 ? pageStartIndex + 1 : 0;
  const displayEnd = pageStartIndex + visibleEmployees.length;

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

  const resetListSelection = () => {
    setCurrentPage(1);
    setSelectedEmployeeIds(new Set());
  };

  useEffect(() => {
    setCurrentPage((page) => Math.min(Math.max(page, 1), pageCount));
  }, [pageCount]);

  useEffect(() => {
    if (!isFilterOpen) return;

    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!filterRef.current?.contains(event.target as Node)) setIsFilterOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setIsFilterOpen(false);
      filterTriggerRef.current?.focus();
    };

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isFilterOpen]);

  const toggleAllVisibleEmployees = () => {
    setSelectedEmployeeIds((current) => {
      const next = new Set(current);

      if (areAllVisibleEmployeesSelected) {
        visibleEmployeeIds.forEach((id) => next.delete(id));
      } else {
        visibleEmployeeIds.forEach((id) => next.add(id));
      }

      return next;
    });
  };

  const toggleEmployee = (employeeId: string) => {
    setSelectedEmployeeIds((current) => {
      const next = new Set(current);

      if (next.has(employeeId)) {
        next.delete(employeeId);
      } else {
        next.add(employeeId);
      }

      return next;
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

      <nav className="department-directory-tabs personnel-directory-tabs" aria-label="Trạng thái nhân sự">
        {tabs.map((tab) => (
          <button
            className={activeFilter === tab.key ? "is-active" : undefined}
            key={tab.key}
            type="button"
            aria-pressed={activeFilter === tab.key}
            onClick={() => {
              setActiveFilter(tab.key);
              resetListSelection();
            }}
          >
            {tab.label} ({tabCount(scopedEmployees, tab.key)})
          </button>
        ))}
      </nav>

      <ExportStatus state={serverExport.state} onDismiss={serverExport.dismiss} />

      <section className="admin-user-toolbar department-directory-toolbar personnel-directory-toolbar has-responsive-actions" aria-label="Công cụ danh sách nhân sự">
        <div className="admin-user-toolbar-left">
          <div className="admin-user-filter-wrap" ref={filterRef}>
            <button
              aria-controls={isFilterOpen ? "personnel-directory-filters" : undefined}
              aria-expanded={isFilterOpen}
              aria-label="Bộ lọc danh sách nhân sự"
              className={isFilterOpen || hasAdditionalFilters ? "admin-user-filter-trigger is-active" : "admin-user-filter-trigger"}
              onClick={() => setIsFilterOpen((open) => !open)}
              ref={filterTriggerRef}
              type="button"
            >
              <SlidersHorizontal size={18} strokeWidth={1.8} aria-hidden="true" />
            </button>
            {isFilterOpen ? (
              <div className="admin-user-filter-popover" id="personnel-directory-filters">
                <div className="personnel-directory-filter-menu">
                  <FormField label="Tìm nhân sự">
                    <FormInput
                      placeholder="Tên, mã nhân sự, mã chấm công"
                      value={search}
                      onChange={(event) => {
                        setSearch(event.target.value);
                        resetListSelection();
                      }}
                    />
                  </FormField>
                  <FormField label="Phòng ban">
                    <FormSelect
                      ariaLabel="Phòng ban"
                      defaultValue={departmentId}
                      key={departmentId}
                      menuLabel="Chọn phòng ban"
                      placeholder="Tất cả phòng ban"
                      onValueChange={(value) => {
                        setDepartmentId(value);
                        resetListSelection();
                      }}
                      options={[
                        { value: "", label: "Tất cả phòng ban" },
                        ...data.departments.map(({ id, name }) => ({ value: id, label: name }))
                      ]}
                    />
                  </FormField>
                  <FormCheckbox
                    checked={groupByDepartment}
                    label="Gộp nhóm theo phòng ban"
                    onChange={(event) => {
                      setGroupByDepartment(event.target.checked);
                      resetListSelection();
                    }}
                  />
                  <Button
                    variant="text"
                    disabled={!hasAdditionalFilters && groupByDepartment}
                    onClick={() => {
                      setSearch("");
                      setDepartmentId("");
                      setGroupByDepartment(true);
                      setCollapsedDepartments(new Set());
                      resetListSelection();
                    }}
                  >
                    Xóa bộ lọc
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
          {hasSelectedRows ? (
            <span>
              Đã chọn <strong>{selectedCount}</strong> bản ghi
            </span>
          ) : (
            <span>
              Hiển thị {displayStart} - {displayEnd} / {filteredEmployees.length} bản ghi
            </span>
          )}
          <ListPagination
            ariaLabel="Chọn trang nhân sự"
            currentPage={safePage}
            pageCount={pageCount}
            onPageChange={setCurrentPage}
          />
        </div>

        <ResponsiveToolbarActionMenu
          ariaLabel="Mở menu thao tác nhân sự"
          actions={hasSelectedRows ? [
            {
              key: "clear-selection",
              icon: <X size={16} aria-hidden="true" />,
              label: "Bỏ chọn",
              onClick: () => setSelectedEmployeeIds(new Set())
            },
            {
              key: "export-selected",
              icon: <Export size={16} weight="duotone" aria-hidden="true" />,
              label: "Xuất danh sách đã chọn",
              onClick: () => exportEmployees(selectedEmployees)
            }
          ] : [
            {
              key: "export",
              icon: <Export size={16} weight="duotone" aria-hidden="true" />,
              label: serverExport.running ? "Đang xuất..." : "Export",
              onClick: () => {
                if (activeFilter === "new" || hasAdditionalFilters) exportEmployees(filteredEmployees);
                else if (!serverExport.running) void serverExport.run("employees", EXPORT_STATUS_PARAMS[activeFilter]);
              }
            },
            {
              key: "settings",
              href: "/admin/settings/job-positions",
              icon: <GearSix size={16} weight="duotone" aria-hidden="true" />,
              label: "Cài đặt"
            }
          ]}
        />
      </section>

      <div className="admin-user-table-shell personnel-directory-table-shell" tabIndex={0} aria-label="Bảng danh sách nhân sự có thể cuộn ngang">
        <table className="admin-user-table personnel-directory-table">
          <thead>
            <tr>
              <th scope="col">
                <FormCheckbox
                  checked={areAllVisibleEmployeesSelected}
                  className="admin-user-table-checkbox"
                  disabled={visibleEmployeeIds.length === 0}
                  label={<span className="sr-only">Chọn tất cả nhân sự</span>}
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
              <th scope="col">Ngày vào</th>
              <th scope="col">Ngày tạo TK HOffice</th>
              <th scope="col"><span className="sr-only">Tác vụ</span></th>
            </tr>
          </thead>
          <tbody>
            {visibleEmployees.map((employee, index) => (
              <Fragment key={employee.id}>
                {groupByDepartment && employee.departmentId !== visibleEmployees[index - 1]?.departmentId ? (
                  <tr className="personnel-directory-group-row">
                    <td aria-hidden="true" />
                    <th colSpan={9}>
                      <button
                        type="button"
                        aria-expanded={!collapsedDepartments.has(employee.departmentId)}
                        onClick={() => {
                          const next = new Set(collapsedDepartments);
                          if (!next.delete(employee.departmentId)) next.add(employee.departmentId);
                          setCollapsedDepartments(next);
                        }}
                      >
                        {employee.department} ({departmentCounts.get(employee.departmentId)})
                        <CaretDown size={14} aria-hidden="true" />
                      </button>
                    </th>
                  </tr>
                ) : null}
                <tr hidden={groupByDepartment && collapsedDepartments.has(employee.departmentId)}>
                  <td>
                    <FormCheckbox
                      checked={selectedEmployeeIds.has(employee.id)}
                      className="admin-user-table-checkbox"
                      label={<span className="sr-only">Chọn {employee.fullName}</span>}
                      onChange={() => toggleEmployee(employee.id)}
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
                  </td>
                  <td>{employee.department}</td>
                  <td>{positionLabel(employee)}</td>
                  <td>{titleLabel(employee)}</td>
                  <td>{formatDate(employee.startDate)}</td>
                  <td>{formatDate(accountCreatedDate(employee))}</td>
                  <td>
                    <button
                      className="icon-button"
                      type="button"
                      aria-label={`Sửa hồ sơ ${employee.fullName}`}
                      title="Sửa hồ sơ"
                      onClick={() => setEditingEmployee(employee)}
                    >
                      <PencilSimple size={16} weight="duotone" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              </Fragment>
            ))}
            {visibleEmployees.length === 0 ? (
              <tr>
                <td colSpan={10}>
                  <span className="account-empty-state">Không có nhân sự phù hợp với bộ lọc.</span>
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {editingEmployee ? (
        <EmployeeEditorDialog
          key={editingEmployee.id}
          data={data}
          employee={editingEmployee}
          onClose={() => setEditingEmployee(null)}
        />
      ) : null}
    </main>
  );
}
