"use client";

import {
  Fragment,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent
} from "react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { ResponsiveToolbarActionMenu } from "@/components/admin/responsive-toolbar-action-menu";
import { FormCheckbox, FormSelect } from "@/components/ui/form-controls";
import { ListPagination } from "@/components/ui/list-pagination";
import { Button, FormField } from "@/components/ui/primitives";
import { Export, SlidersHorizontal } from "@/lib/icons";
import { datedCsvFilename, exportCsv } from "@/lib/csv-export";
import type { PersonnelContractDirectoryData, PersonnelContractRecord } from "@/lib/personnel-contract-directory-api";

const pageSize = 50;
type ContractTab = "all" | "ended" | "types";

function formatDate(value?: string | null) {
  if (!value) {
    return "--";
  }

  const date = new Date(value);

  if (!Number.isFinite(date.valueOf())) {
    return "--";
  }

  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  }).format(date);
}

function statusLabel(status: string) {
  if (status === "ended" || status === "terminated" || status === "liquidated") {
    return "Hết hiệu lực";
  }

  if (status === "draft") {
    return "Bản nháp";
  }

  if (status === "renewal_due") {
    return "Sắp hết hạn";
  }

  return "Đang hiệu lực";
}

function statusTone(status: string) {
  if (status === "ended" || status === "terminated" || status === "liquidated" || status === "draft") {
    return "is-ended";
  }

  if (status === "renewal_due") {
    return "is-warning";
  }

  return "is-active";
}

function creatorInitials(contract: PersonnelContractRecord) {
  const name = contract.creatorName.trim();

  if (!name) {
    return "A";
  }

  return name
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function contractDetailHref(contractId: string) {
  return `/apps/personnel-contract-contract/view?ID=${encodeURIComponent(contractId)}`;
}

export function PersonnelContractDirectoryBoard({ data }: { data: PersonnelContractDirectoryData }) {
  const router = useRouter();
  const [tab, setTab] = useState<ContractTab>("all");
  const [contractType, setContractType] = useState("");
  const [selectedContractIds, setSelectedContractIds] = useState<Set<string>>(() => new Set());
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const filterRef = useRef<HTMLDivElement | null>(null);
  const types = [...new Set(data.contracts.map((contract) => contract.contractName))].sort((a, b) => a.localeCompare(b, "vi"));
  const scopedContracts = data.contracts.filter((contract) => !contractType || contract.contractName === contractType);
  const expiredContracts = scopedContracts.filter((contract) => contract.status === "ended");
  const contracts = tab === "ended" ? expiredContracts : scopedContracts;
  if (tab === "types") contracts.sort((a, b) => a.contractName.localeCompare(b.contractName, "vi"));
  const tabs = [
    { key: "all", label: "Tất cả", count: scopedContracts.length },
    { key: "ended", label: "Hết hiệu lực", count: expiredContracts.length },
    { key: "types", label: "Loại hợp đồng", count: scopedContracts.length }
  ] as const;
  const contractCount = contracts.length;
  const pageCount = Math.max(1, Math.ceil(Math.max(contractCount, 1) / pageSize));
  const safePage = Math.min(currentPage, pageCount);
  const pageStartIndex = (safePage - 1) * pageSize;
  const visibleContracts = contracts.slice(pageStartIndex, pageStartIndex + pageSize);
  const visibleContractIds = visibleContracts.map((contract) => contract.id);
  const selectedVisibleCount = visibleContractIds.filter((id) => selectedContractIds.has(id)).length;
  const areAllVisibleContractsSelected = visibleContractIds.length > 0 && selectedVisibleCount === visibleContractIds.length;
  const isSomeVisibleContractSelected = selectedVisibleCount > 0 && !areAllVisibleContractsSelected;
  const selectedCount = selectedContractIds.size;
  const hasSelectedRows = selectedCount > 0;
  const selectedContracts = contracts.filter((contract) => selectedContractIds.has(contract.id));
  const displayStart = visibleContracts.length > 0 ? pageStartIndex + 1 : 0;
  const displayEnd = pageStartIndex + visibleContracts.length;

  const exportContracts = (rows: PersonnelContractRecord[]) => {
    exportCsv({
      filename: datedCsvFilename("danh-sach-hop-dong"),
      rows,
      columns: [
        { header: "Người tạo", value: (contract) => contract.creatorName },
        { header: "Mã HĐ", value: (contract) => contract.code },
        { header: "Mã NS", value: (contract) => contract.employeeCode },
        { header: "Tên nhân sự", value: (contract) => contract.employeeName },
        { header: "Phòng ban", value: (contract) => contract.departmentName },
        { header: "Tên hợp đồng", value: (contract) => contract.contractName },
        { header: "Đã tạo ký số", value: (contract) => contract.digitalStatus },
        { header: "Trạng thái hồ sơ ký", value: (contract) => contract.signingProfileStatus },
        { header: "Ngày hoàn tất ký số", value: (contract) => formatDate(contract.signedCompletedAt) },
        { header: "Ngày ký", value: (contract) => formatDate(contract.signedDate) },
        { header: "Hiệu lực từ ngày", value: (contract) => formatDate(contract.startDate) },
        { header: "Đến ngày", value: (contract) => formatDate(contract.endDate) },
        { header: "Tình trạng", value: (contract) => statusLabel(contract.status) },
        { header: "Ngày tạo", value: (contract) => formatDate(contract.createdAt) }
      ]
    });
  };

  useEffect(() => {
    setCurrentPage((page) => Math.min(Math.max(page, 1), pageCount));
  }, [pageCount]);

  useEffect(() => {
    setSelectedContractIds(new Set());
    setCurrentPage(1);
  }, [data.contracts]);

  useEffect(() => {
    if (!isFilterOpen) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (!filterRef.current?.contains(event.target as Node)) {
        setIsFilterOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsFilterOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isFilterOpen]);

  const toggleAllVisibleContracts = () => {
    setSelectedContractIds((current) => {
      const next = new Set(current);

      if (areAllVisibleContractsSelected) {
        visibleContractIds.forEach((id) => next.delete(id));
      } else {
        visibleContractIds.forEach((id) => next.add(id));
      }

      return next;
    });
  };

  const toggleContract = (contractId: string) => {
    setSelectedContractIds((current) => {
      const next = new Set(current);

      if (next.has(contractId)) {
        next.delete(contractId);
      } else {
        next.add(contractId);
      }

      return next;
    });
  };

  const resetSelection = () => {
    setSelectedContractIds(new Set());
    setCurrentPage(1);
  };

  const openContractDetail = (contractId: string) => {
    router.push(contractDetailHref(contractId) as Route);
  };

  const openContractDetailFromRow = (event: MouseEvent<HTMLTableRowElement>, contractId: string) => {
    if ((event.target as HTMLElement).closest("a, button, input, label")) {
      return;
    }

    openContractDetail(contractId);
  };

  const openContractDetailFromKeyboard = (event: ReactKeyboardEvent<HTMLTableRowElement>, contractId: string) => {
    if (event.key !== "Enter") {
      return;
    }

    openContractDetail(contractId);
  };

  return (
    <main className="admin-user-list-page personnel-contract-directory-page" aria-label="Loại hợp đồng">
      {data.source === "unavailable" ? (
        <section className="account-api-banner admin-user-api-banner" role="status">
          <strong>Chưa kết nối được dữ liệu hợp đồng</strong>
          <span>{data.error ?? "Hãy bật API server rồi tải lại trang."}</span>
        </section>
      ) : null}

      <nav className="admin-group-list-strip personnel-contract-list-strip" aria-label="Trạng thái hợp đồng">
        {tabs.map(({ key, label, count }) => (
          <button
            className={tab === key ? "is-active" : undefined}
            aria-pressed={tab === key}
            key={key}
            onClick={() => {
              setTab(key);
              resetSelection();
            }}
            type="button"
          >
            {label} ({count})
          </button>
        ))}
      </nav>

      <section className="admin-user-toolbar department-directory-toolbar personnel-contract-toolbar has-responsive-actions" aria-label="Công cụ danh sách hợp đồng">
        <div className="admin-user-toolbar-left">
          <div className="admin-user-filter-wrap" ref={filterRef}>
            <button
              className={isFilterOpen ? "admin-user-filter-trigger is-active" : "admin-user-filter-trigger"}
              type="button"
              aria-label="Bộ lọc danh sách hợp đồng"
              aria-expanded={isFilterOpen}
              onClick={() => setIsFilterOpen((current) => !current)}
            >
              <SlidersHorizontal size={18} strokeWidth={1.8} aria-hidden="true" />
            </button>
            {isFilterOpen ? (
              <div className="admin-user-filter-popover">
                <div className="personnel-directory-filter-menu">
                  <FormField label="Loại hợp đồng">
                    <FormSelect
                      ariaLabel="Loại hợp đồng"
                      defaultValue={contractType}
                      menuLabel="Chọn loại hợp đồng"
                      placeholder="Tất cả loại hợp đồng"
                      onValueChange={(value) => {
                        setContractType(value);
                        resetSelection();
                      }}
                      options={[
                        { value: "", label: "Tất cả loại hợp đồng" },
                        ...types.map((type) => ({ value: type, label: type }))
                      ]}
                    />
                  </FormField>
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
              Hiển thị {displayStart} - {displayEnd} / {contractCount} bản ghi
            </span>
          )}
          <ListPagination
            ariaLabel="Chọn trang hợp đồng"
            currentPage={safePage}
            pageCount={pageCount}
            onPageChange={setCurrentPage}
          />
        </div>

        <Button variant="text" onClick={() => exportContracts(hasSelectedRows ? selectedContracts : contracts)}>
          <Export size={16} aria-hidden="true" />
          {hasSelectedRows ? "Xuất danh sách đã chọn" : "Export"}
        </Button>
      </section>

      <div className="admin-user-table-shell personnel-contract-table-shell" tabIndex={0} aria-label="Bảng danh sách hợp đồng có thể cuộn ngang">
        <table className="admin-user-table personnel-contract-table">
          <thead>
            <tr>
              <th scope="col">
                <FormCheckbox
                  checked={areAllVisibleContractsSelected}
                  className="admin-user-table-checkbox"
                  disabled={visibleContractIds.length === 0}
                  label={<span className="sr-only">Chọn tất cả hợp đồng</span>}
                  aria-checked={isSomeVisibleContractSelected ? "mixed" : areAllVisibleContractsSelected}
                  onChange={toggleAllVisibleContracts}
                />
              </th>
              <th scope="col">Người tạo</th>
              <th scope="col">Mã HĐ</th>
              <th scope="col">Tên nhân sự</th>
              <th scope="col">Tên hợp đồng</th>
              <th scope="col">Ngày ký</th>
              <th scope="col">Hiệu lực từ ngày</th>
              <th scope="col">Đến ngày</th>
              <th scope="col">Tình trạng</th>
              <th scope="col">Ngày tạo</th>
            </tr>
          </thead>
          <tbody>
            {visibleContracts.map((contract, index) => (
              <Fragment key={contract.id}>
                {tab === "types" && contract.contractName !== visibleContracts[index - 1]?.contractName ? (
                  <tr className="personnel-directory-group-row">
                    <td aria-hidden="true" />
                    <th colSpan={9}>{contract.contractName}</th>
                  </tr>
                ) : null}
                <tr
                  className="personnel-contract-clickable-row"
                  tabIndex={0}
                  onClick={(event) => openContractDetailFromRow(event, contract.id)}
                  onKeyDown={(event) => openContractDetailFromKeyboard(event, contract.id)}
                >
                  <td>
                    <FormCheckbox
                      checked={selectedContractIds.has(contract.id)}
                      className="admin-user-table-checkbox"
                      label={<span className="sr-only">Chọn hợp đồng {contract.code}</span>}
                      onChange={() => toggleContract(contract.id)}
                    />
                  </td>
                  <td>
                    <span className="personnel-contract-avatar" title={contract.creatorName}>
                      {creatorInitials(contract)}
                    </span>
                  </td>
                  <th scope="row">
                    <a className="personnel-contract-code-link" href={contractDetailHref(contract.id)}>
                      {contract.code}
                    </a>
                  </th>
                  <td>
                    <a className="personnel-contract-employee-chip" href={contractDetailHref(contract.id)}>
                      {contract.employeeName}
                    </a>
                  </td>
                  <td>{contract.contractName}</td>
                  <td>{formatDate(contract.signedDate)}</td>
                  <td>{formatDate(contract.startDate)}</td>
                  <td>{formatDate(contract.endDate)}</td>
                  <td>
                    <span className={`personnel-contract-status ${statusTone(contract.status)}`}>{statusLabel(contract.status)}</span>
                  </td>
                  <td>{formatDate(contract.createdAt)}</td>
                </tr>
              </Fragment>
            ))}
            {visibleContracts.length === 0 ? (
              <tr>
                <td colSpan={10}>
                  <span className="account-empty-state">Không có hợp đồng.</span>
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </main>
  );
}
