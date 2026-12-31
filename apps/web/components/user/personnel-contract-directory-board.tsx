"use client";
import { ContractFileMenu } from "./contract-scans";
import { AppendixTemplates } from "./appendix-templates";
import { applicableForms } from "@/lib/contract-template-options";
import { ContractExportMenu, ContractExportNotice, type ExportSelection } from "./contract-export-menu";
import { useLayout, LayoutEditor, ColumnDrawer, ConfirmContractDelete } from "./contract-preferences";

import {
  Fragment,
  useEffect,
  useMemo,
  useOptimistic,
  useRef,
  useState,
  useTransition,
  type ReactNode,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent
} from "react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { ResponsiveToolbarActionMenu } from "@/components/admin/responsive-toolbar-action-menu";
import { FormCheckbox } from "@/components/ui/form-controls";
import { ContractImportMenu } from "./contract-import-menu";
import { ListPagination } from "@/components/ui/list-pagination";
import {
  X,
  CaretRight,
  ArchiveRestore,
  Certificate,
  Export,
  GearSix,
  List,
  ListBullets,
  ListNumbers,
  Package,
  SlidersHorizontal,
  UploadSimple
} from "@/lib/icons";
import type { PersonnelContractDirectoryData, PersonnelContractRecord } from "@/lib/personnel-contract-directory-api";
import { CONTRACT_STATUS_LABEL, CONTRACT_STATUS_TONE, isEnded } from "@/lib/contracts";

import type { ContractOptions } from "@/lib/personnel-contract-directory-api";
import { getContractCells, type SalaryCells } from "@/lib/contract-actions";
import { PendingContracts } from "./contract-preferences";
import {
  layouts,
  columns as baseColumns,
  contractMoneyColumns,
  columnWidth,
  contractValue,
  normalizeContract,
  type Tab
} from "@/lib/contract-layout";
import css from "./contracts.module.css";

const pageSize = 50;
const alertLayout = {...layouts, all: [0, 1, 2, 3, 5, 7, 8, 9, 12, 13, 14, 6, 15]};
const alertWidths: Record<number,number> = { 1:206.625, 2:213.3125, 3:346.828125, 5:176.9375, 6:130.359375, 12:105.21875, 14:105.0625, 15:104.90625 };
const viewNames = { default: "Mặc định", slide: "Trượt qua", split: "Chia đôi" } as const;
type View = keyof typeof viewNames;
type ContractFilterPanel = "sort" | "group";
type ActiveContractFilterPanel = ContractFilterPanel | null;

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

// Phase 4 task 5: status read from the dates by the API (like 1Office).
function statusLabel(status: PersonnelContractRecord["status"]) {
  return CONTRACT_STATUS_LABEL[status] ?? status;
}

function statusTone(status: PersonnelContractRecord["status"]) {
  return CONTRACT_STATUS_TONE[status] ?? "is-active";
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

// The server always uses the measured layouts. Resolve browser preferences
// after hydration and subscribe to changes from other contract tabs.
function watchColumns(refresh: () => void) {
  window.addEventListener("storage", refresh);
  window.addEventListener("contracts:columns", refresh);
  return () => {
    window.removeEventListener("storage", refresh);
    window.removeEventListener("contracts:columns", refresh);
  };
}

function readColumns(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function PersonnelContractDirectoryBoard({
  marks={}, warning=false,
  templateOptions = [],
  templateError,
  options,
  accountKey,
  initialTab,
  view: serverView,
  previewId,
  preview,
  canExport,
  data,
  filter,
  importType,
  query = ""
}: {
  marks?:Record<string,import("@/lib/contract-warnings").WarningStyle>; warning?:boolean;
  templateOptions?: Parameters<typeof applicableForms>[0];
  templateError?: string;
  options: ContractOptions;
  accountKey: string;
  initialTab: Tab;
  view: View;
  previewId?: string;
  preview?: ReactNode;
  query?: string;
  canExport: boolean;
  data: PersonnelContractDirectoryData;
  filter?: "active" | "expiring";
  importType: { canPay?: boolean; type: string; columns: Array<{ key: string; header: string }> } | null;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [order, setOrder] = useState({ index: 15, direction: -1 });
  const [group, setGroup] = useState<number | null>(null);
  const money = useMemo(() => contractMoneyColumns(options), [options]);
  const columns = useMemo(
    () => [...baseColumns, ...money.map((m, i) => [m.name, columnWidth("all", baseColumns.length + i)] as const)],
    [money]
  );
  const defaults=warning ? alertLayout : layouts;
  const widthFor=(i:number)=>warning && alertWidths[i] ? alertWidths[i] : columnWidth(tab,i);
  const columnKey = (warning ? "contracts.warning.columns." : "contracts.columns.v2.") + accountKey;
  const { groups: rowGroups } = useLayout(accountKey, "row");
  const [choosing, setChoosing] = useState(false);
  const [customizing, setCustomizing] = useState(false);
  const [deleting, setDeleting] = useState<PersonnelContractRecord | null>(null);
  const savedText = useSyncExternalStore(
    watchColumns,
    () => readColumns(columnKey),
    () => null
  );
  const [sessionColumns, setShown] = useState<Record<Tab, number[]> | null>(null);
  const shown = useMemo<Record<Tab, number[]>>(() => {
    if (sessionColumns) return sessionColumns;
    try {
      const saved = JSON.parse(savedText ?? "null");
      if (saved && money.length) {
        for (const k of Object.keys(layouts)) {
          saved[k] = saved[k]
            .map((id: number | string) => {
              if (typeof id === "number") return id;
              const index = money.findIndex((c) => c.key === id);
              return index < 0 ? -1 : index + baseColumns.length;
            })
            .filter((id: number) => id >= 0);
        }
      }
      if (
        saved &&
        Object.keys(layouts).every(
          (k) =>
            Array.isArray(saved[k]) &&
            saved[k].length &&
            saved[k].every((i: number) => Number.isInteger(i) && columns[i]) &&
            new Set(saved[k]).size === saved[k].length
        )
      )
        return saved;
    } catch {
      /* Ignore a corrupted preference. */
    }
    return defaults;
  }, [defaults, sessionColumns, savedText, columns, money]);
  const [menu, setMenu] = useState<{ row: PersonnelContractRecord; x: number; y: number } | null>(null);
  const [tabsOpen, setTabsOpen] = useState(false);
  const [property, setProperty] = useState<{ index: number; value: string } | null>(null);
  const [viewMenu, setViewMenu] = useState(false);
  const [opening, startOpen] = useTransition();
  // A tab or row can be clicked before the new server-rendered panel arrives.
  const [view, selectView] = useOptimistic(serverView);
  const viewTrigger = useRef<HTMLButtonElement>(null);
  const updateView = (mode: View, id?: string, nextTab = tab) => {
    const url = new URL(window.location.href);
    const params = url.searchParams;
    if (mode === "default") params.delete("view");
    else params.set("view", mode);
    if (mode === "default" || !id) params.delete("preview");
    else params.set("preview", id);
    if (nextTab === "all") params.delete("tab");
    else params.set("tab", nextTab);
    startOpen(() => {
      selectView(mode);
      router.replace((url.pathname + url.search) as Route, { scroll: false });
    });
  };
  const dismiss = () => {
    updateView(view === "slide" ? "slide" : "default");
    viewTrigger.current?.focus();
  };
  const active = shown[tab];
  const wantsSalary = [...active, order.index, group ?? 0, property?.index ?? 0].some((i) => i >= baseColumns.length);
  const [amounts, updateAmounts] = useState<{ source: typeof data.contracts; cells: SalaryCells; error?: string }>();
  useEffect(() => {
    if (!wantsSalary) return;
    let cancelled = false;
    const load = async () => {
      const cells: SalaryCells = {};
      for (let i = 0; i < data.contracts.length; i += 250) {
        const result = await getContractCells(data.contracts.slice(i, i + 250).map((c) => c.id));
        if (cancelled) return;
        if (!result.ok) {
          updateAmounts({ source: data.contracts, cells: {}, error: result.error });
          return;
        }
        Object.assign(cells, result.data);
      }
      if (!cancelled) updateAmounts({ source: data.contracts, cells });
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [data.contracts, wantsSalary]);
  const displayRows = useMemo(() => {
    if (!wantsSalary && !options.pending.length) return data.contracts;
    const pending = new Map(options.pending.filter((p) => p.sourceId).map((p) => [p.sourceId, p]));
    return data.contracts.map((c) => ({
      ...c,
      request: pending.get(c.id),
      money: wantsSalary && amounts?.source === data.contracts ? money.map((m) => amounts.cells[c.id]?.[m.key]) : undefined
    }));
  }, [data.contracts, money, amounts, wantsSalary, options.pending]);
  const searched = useMemo(
    () =>
      displayRows.filter(
        (row) =>
          !query ||
          normalizeContract([row.employeeCode, row.employeeName, row.code, row.departmentName, row.contractName].join(" ")).includes(
            normalizeContract(query)
          )
      ),
    [displayRows, query]
  );
  const endedCount = searched.filter((row) => isEnded(row.status)).length;
  const contracts = useMemo(() => {
    const collator = new Intl.Collator("vi", { numeric: true });
    const compare = (a: PersonnelContractRecord, b: PersonnelContractRecord, i: number) => {
      if (i >= baseColumns.length) return (a.money?.[i - baseColumns.length] ?? -1) - (b.money?.[i - baseColumns.length] ?? -1);
      const left = contractValue(a, i),
        right = contractValue(b, i);
      return left === right ? 0 : left === "--" ? -1 : right === "--" ? 1 : collator.compare(left, right);
    };
    return searched
      .filter(
        (row) => (tab !== "ended" || isEnded(row.status)) && (!property || contractValue(row, property.index) === property.value)
      )
      .sort((a, b) => (group != null && compare(a, b, group)) || order.direction * compare(a, b, order.index));
  }, [group, order, property, searched, tab]);
  const sort = (index: number) => {
    setOrder((current) => ({ index, direction: current.index === index ? -current.direction : -1 }));
    setCurrentPage(1);
    setIsFilterOpen(false);
  };
  const switchTab = (next: Tab) => {
    setTab(next);
    setTabsOpen(false);
    filterProperty(null, next);
    setGroup(null);
    setOrder({ index: 15, direction: -1 });
  };
  const toggleColumn = (ids: number[]) => {
    const next = { ...shown, [tab]: ids };
    if (!next[tab].length) return;
    try {
      localStorage.setItem(
        columnKey,
        JSON.stringify(
          Object.fromEntries(Object.entries(next).map(([k, list]) => [k, list.map((id) => money[id - baseColumns.length]?.key ?? id)]))
        )
      );
      window.dispatchEvent(new Event("contracts:columns"));
    } catch {
      setShown(next);
    }
  };
  useEffect(() => {
    if (!menu && !tabsOpen && !viewMenu) return;
    const close = () => {
      setViewMenu(false);
      setMenu(null);
      setTabsOpen(false);
    };
    const outside = (event: Event) => {
      if (!(event.target as Element)?.closest?.("[data-contract-menu]")) close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("resize", close);
    };
  }, [menu, tabsOpen, viewMenu]);
  const [selectedContractIds, setSelectedContractIds] = useState<Set<string>>(() => new Set());
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [importAnchor, setImportAnchor] = useState<DOMRect | null>(null);
  const [exportSelection, setExportSelection] = useState<ExportSelection | null>(null);
  const [customJob, setCustomJob] = useState("");
  const [activeFilterPanel, setActiveFilterPanel] = useState<ActiveContractFilterPanel>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const filterRef = useRef<HTMLDivElement | null>(null);
  const filterProperty = (next: typeof property, targetTab = tab) => {
    setSelectedContractIds(new Set());
    setCurrentPage(1);
    const first = searched.find(
      (row) => (targetTab !== "ended" || isEnded(row.status)) && (!next || contractValue(row, next.index) === next.value)
    );
    if (previewId || targetTab !== tab || view === "split") updateView(view, view === "split" ? first?.id : undefined, targetTab);
    setProperty(next);
  };
  const contractCount = contracts.length;
  const pageCount = Math.max(1, Math.ceil(Math.max(contractCount, 1) / pageSize));
  const safePage = Math.min(currentPage, pageCount);
  const pageStartIndex = (safePage - 1) * pageSize;
  const visibleContracts = useMemo(() => contracts.slice(pageStartIndex, pageStartIndex + pageSize), [contracts, pageStartIndex]);
  const visibleContractIds = visibleContracts.map((contract) => contract.id);
  const selectedVisibleCount = visibleContractIds.filter((id) => selectedContractIds.has(id)).length;
  const areAllVisibleContractsSelected = visibleContractIds.length > 0 && selectedVisibleCount === visibleContractIds.length;
  const isSomeVisibleContractSelected = selectedVisibleCount > 0 && !areAllVisibleContractsSelected;
  const selectedCount = selectedContractIds.size;
  const hasSelectedRows = selectedCount > 0;
  const selectedContracts = useMemo(
    () => contracts.filter((contract) => selectedContractIds.has(contract.id)),
    [contracts, selectedContractIds]
  );
  const displayStart = visibleContracts.length > 0 ? pageStartIndex + 1 : 0;
  const displayEnd = pageStartIndex + visibleContracts.length;

  const exportContracts = (selection: PersonnelContractRecord[]) => {
    if (!canExport || exportSelection) return;
    const trigger = document.activeElement?.getBoundingClientRect();
    setExportSelection({ left: trigger?.left ?? window.innerWidth - 249, top: (trigger?.bottom ?? 100) - 0.5, params: {
      ...(filter ? { filter } : {}),
      ...(tab === "ended" ? { status: "ended" } : {}),
      // Both lists follow the current sort and grouping, before pagination.
      ids: selection.map(({ id }) => id).join(",")
    } });
  };

  useEffect(() => {
    setCurrentPage((page) => Math.min(Math.max(page, 1), pageCount));
  }, [pageCount]);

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

  const openContractDetail = (contractId: string) => {
    if (view !== "default") updateView(view, contractId);
    else router.push(contractDetailHref(contractId) as Route);
  };

  const openContractDetailFromRow = (event: MouseEvent<HTMLTableRowElement>, contractId: string) => {
    if ((event.target as HTMLElement).closest("a, button, input, label")) {
      return;
    }

    openContractDetail(contractId);
  };

  const openContractDetailFromKeyboard = (event: ReactKeyboardEvent<HTMLTableRowElement>, contractId: string) => {
    if (event.currentTarget !== event.target || event.key !== "Enter") {
      return;
    }

    openContractDetail(contractId);
  };

  const previewing = view !== "default" && previewId && contracts.some((row) => row.id === previewId);
  const onLink = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    if (view === "default" || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    openContractDetail(id);
  };
  const formMenu = (rows: PersonnelContractRecord[], nested: boolean) => {
    const [row, ...rest] = rows;
    if (!row) return null;
    const typeId = row.extra.contractType.id;
    const sameType = rest.every(r => r.extra.contractType.id === typeId);
    return (
    <AppendixTemplates key={rows.map(r => r.id).join(",")} item={row} additionalIds={rest.map(r=>r.id)} isContract nested={nested} alignStart={!nested}
      templates={applicableForms(templateOptions, sameType ? typeId : null)} templateError={templateError} />
    );
  };
  const rowActions: Record<string, ReactNode> = menu
    ? {
        quick: (
          <button
            type="button"
            onClick={() => {
              updateView("slide", menu.row.id);
              setMenu(null);
            }}
          >
            Xem nhanh
          </button>
        ),
        detail: <a href={contractDetailHref(menu.row.id)}>Chi tiết</a>,
        template: formMenu([menu.row], true),
        ...(menu.row.canManage
          ? {
              sign: (
                <button type="button" disabled title="Chưa kết nối nhà cung cấp ký số">
                  Tạo hồ sơ ký số
                </button>
              ),
              terminate: <a href={contractDetailHref(menu.row.id) + "&action=terminate"}>Thanh lý hợp đồng</a>,
              create: <a href={"/apps/personnel-contract-contract/add?renewFrom=" + menu.row.id + "&from=list"}>Tạo mới hợp đồng</a>,
              appendix: <a href={contractDetailHref(menu.row.id) + "&action=appendix"}>Thêm phụ lục hợp đồng</a>,
              file: <ContractFileMenu id={menu.row.id} onDone={() => setMenu(null)} />,
              edit: <a href={"/apps/personnel-contract-contract/add?edit=" + menu.row.id + "&from=list"}>Sửa</a>,
              remove: (
                <button
                  type="button"
                  disabled={!menu.row.updatedAt}
                  onClick={() => {
                    setDeleting(menu.row);
                    setMenu(null);
                  }}
                >
                  Xóa
                </button>
              ),
              copy: <a href={"/apps/personnel-contract-contract/add?copy=" + menu.row.id + "&from=list"}>Nhân bản</a>
            }
          : {})
      }
    : {};
  return (
    <main
      className={css.directory + " admin-user-list-page personnel-contract-directory-page"}
      aria-label="Loại hợp đồng"
      data-view={previewing ? view : "default"}
      onKeyDown={(event) => {
        if (
          event.key === "Escape" &&
          previewing &&
          !viewMenu &&
          !isFilterOpen &&
          !menu &&
          !tabsOpen &&
          !event.defaultPrevented &&
          !document.querySelector("dialog[open],[popover]:popover-open")
        )
          dismiss();
      }}
    >
      <div>
        {data.source === "unavailable" ? (
          <section className="account-api-banner admin-user-api-banner" role="status">
            <strong>Chưa kết nối được dữ liệu hợp đồng</strong>
            <span>{data.error ?? "Hãy bật API server rồi tải lại trang."}</span>
          </section>
        ) : null}
        {exportSelection && <ContractExportMenu selection={exportSelection} close={() => setExportSelection(null)}
          onCreated={setCustomJob} />}
        {customJob && <ContractExportNotice key={customJob} id={customJob} close={() => setCustomJob("")} />}
      </div>

      {hasSelectedRows ? (
        <section
          className="department-directory-bulk-actions personnel-contract-bulk-actions"
          aria-label="Thao tác với hợp đồng đã chọn"
        >
          {selectedContracts.every((row) => row.canManage) && (
            selectedContracts.length === 1 ? (
              <a href={contractDetailHref(selectedContracts[0].id) + "&action=terminate"}>
                <ArchiveRestore size={16} aria-hidden="true" /> Thanh lý
              </a>
            ) : (
              <button type="button" disabled title="Chọn một hợp đồng để thanh lý">
                <ArchiveRestore size={16} aria-hidden="true" /> Thanh lý
              </button>
            )
          )}
          {formMenu(selectedContracts, false)}
          <button type="button" onClick={() => setSelectedContractIds(new Set())}>
            Bỏ chọn
          </button>
          {canExport ? (
            <button type="button" onClick={() => exportContracts(selectedContracts)}>
              <Export size={16} weight="duotone" aria-hidden="true" />
              <span>Export</span>
            </button>
          ) : null}
          <button type="button" disabled title="Chưa kết nối nhà cung cấp ký số">
            <Certificate size={16} /> Tạo hồ sơ ký số
          </button>
        </section>
      ) : warning ? <div/> : (
        <nav className="admin-group-list-strip personnel-contract-list-strip" aria-label="Trạng thái hợp đồng">
          <button
            data-contract-menu
            className="personnel-contract-strip-icon-button"
            type="button"
            aria-label="Mở menu trạng thái hợp đồng"
            aria-expanded={tabsOpen}
            onClick={() => setTabsOpen(!tabsOpen)}
          >
            <List size={18} strokeWidth={1.8} aria-hidden="true" />
          </button>
          {tabsOpen && (
            <div data-contract-menu className={css.menu}>
              <button onClick={() => switchTab("all")}>Tất cả</button>
              <button onClick={() => switchTab("ended")}>Hết hiệu lực</button>
              <button onClick={() => switchTab("type")}>Loại Hợp đồng</button>
            </div>
          )}
          {(["all", "ended", "type"] as const).map((key) => (
            <button key={key} className={tab === key ? "is-active" : ""} type="button" onClick={() => switchTab(key)}>
              {{ all: "Tất cả", ended: "Hết hiệu lực", type: "Loại Hợp đồng" }[key]} ({key === "ended" ? endedCount : searched.length})
            </button>
          ))}
        </nav>
      )}

      <section
        className="admin-user-toolbar department-directory-toolbar personnel-contract-toolbar has-responsive-actions"
        aria-label="Công cụ danh sách hợp đồng"
      >
        <div className="admin-user-toolbar-left">
          {!!options.pending.length && <PendingContracts requests={options.pending} />}
          {wantsSalary && amounts?.source === data.contracts && amounts.error && <span role="alert">{amounts.error}</span>}
          {wantsSalary && amounts?.source !== data.contracts && <span role="status">Đang tải lương…</span>}
          <div className="admin-user-filter-wrap" ref={filterRef}>
            <button
              className={isFilterOpen ? "admin-user-filter-trigger is-active" : "admin-user-filter-trigger"}
              type="button"
              aria-label="Bộ lọc danh sách hợp đồng"
              aria-expanded={isFilterOpen}
              onClick={() => {
                setIsFilterOpen((current) => !current);
                setActiveFilterPanel(null);
              }}
            >
              <SlidersHorizontal size={18} strokeWidth={1.8} aria-hidden="true" />
            </button>
            {isFilterOpen ? (
              <div
                className={
                  activeFilterPanel
                    ? "admin-user-filter-popover has-submenu personnel-contract-filter-popover"
                    : "admin-user-filter-popover personnel-contract-filter-popover"
                }
                role="menu"
                aria-label="Bộ lọc danh sách hợp đồng"
                onMouseLeave={() => setActiveFilterPanel(null)}
              >
                <div className="admin-user-filter-menu">
                  <button
                    className={activeFilterPanel === "sort" ? "is-active" : undefined}
                    type="button"
                    role="menuitem"
                    aria-expanded={activeFilterPanel === "sort"}
                    onMouseEnter={() => setActiveFilterPanel("sort")}
                    onFocus={() => setActiveFilterPanel("sort")}
                    onClick={() => setActiveFilterPanel("sort")}
                  >
                    <ListNumbers size={17} weight="duotone" aria-hidden="true" />
                    <span>Sắp xếp danh sách</span>
                    <CaretRight size={15} weight="duotone" aria-hidden="true" />
                  </button>
                  <button
                    className={activeFilterPanel === "group" ? "is-active" : undefined}
                    type="button"
                    role="menuitem"
                    aria-expanded={activeFilterPanel === "group"}
                    onMouseEnter={() => setActiveFilterPanel("group")}
                    onFocus={() => setActiveFilterPanel("group")}
                    onClick={() => setActiveFilterPanel("group")}
                  >
                    <Package size={17} weight="duotone" aria-hidden="true" />
                    <span>Gộp nhóm theo</span>
                    <CaretRight size={15} weight="duotone" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onMouseEnter={() => setActiveFilterPanel(null)}
                    onFocus={() => setActiveFilterPanel(null)}
                    onClick={() => {
                      setIsFilterOpen(false);
                      setChoosing(true);
                    }}
                  >
                    <ListBullets size={17} weight="duotone" aria-hidden="true" />
                    <span>Chọn cột hiển thị</span>
                  </button>
                  <hr />
                  <button
                    type="button"
                    role="menuitem"
                    onMouseEnter={() => setActiveFilterPanel(null)}
                    onFocus={() => setActiveFilterPanel(null)}
                    onClick={() => {
                      setOrder({ index: 15, direction: -1 });
                      setCurrentPage(1);
                      setIsFilterOpen(false);
                    }}
                  >
                    <X size={17} weight="duotone" aria-hidden="true" />
                    <span>Bỏ sắp xếp</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onMouseEnter={() => setActiveFilterPanel(null)}
                    onFocus={() => setActiveFilterPanel(null)}
                    onClick={() => {
                      toggleColumn(defaults[tab]);
                      setIsFilterOpen(false);
                    }}
                  >
                    <X size={17} weight="duotone" aria-hidden="true" />
                    <span>Bỏ chọn cột hiển thị</span>
                  </button>
                </div>

                {activeFilterPanel ? (
                  <div
                    className="admin-user-submenu personnel-contract-filter-submenu"
                    role="group"
                    aria-label="Tùy chọn bộ lọc hợp đồng"
                  >
                    {activeFilterPanel === "group" && (
                      <button
                        type="button"
                        onClick={() => {
                          setGroup(null);
                          setIsFilterOpen(false);
                        }}
                      >
                        Bỏ gộp nhóm
                      </button>
                    )}
                    {columns.map(([label], i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          if (activeFilterPanel === "sort") sort(i);
                          else {
                            setGroup(i);
                            setIsFilterOpen(false);
                            setCurrentPage(1);
                          }
                        }}
                      >
                        {label}{" "}
                        {activeFilterPanel === "sort" && i === order.index
                          ? order.direction === 1
                            ? "↑"
                            : "↓"
                          : activeFilterPanel === "group" && i === group
                            ? "✓"
                            : ""}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
          <div className={css.viewPicker} data-contract-menu>
            <button
              ref={viewTrigger}
              className={css.split}
              type="button"
              aria-expanded={viewMenu}
              aria-label="Chọn vị trí phân chia màn hình kiểu xem"
              title="Chọn vị trí phân chia màn hình kiểu xem"
              data-custom={view !== "default"}
              onClick={() => setViewMenu(!viewMenu)}
            >
              <span />
            </button>
            {viewMenu && (
              <div className={css.menu} role="group" aria-label="Chọn kiểu xem">
                <span>Chọn kiểu xem</span>
                {(Object.keys(viewNames) as View[]).map((mode) => (
                  <button
                    type="button"
                    key={mode}
                    aria-pressed={view === mode}
                    onClick={() => {
                      setViewMenu(false);
                      updateView(mode, mode === "split" ? (previewId ?? visibleContracts[0]?.id) : undefined);
                      viewTrigger.current?.focus();
                    }}
                  >
                    {viewNames[mode]}
                  </button>
                ))}
              </div>
            )}
          </div>
          {property && (
            <button type="button" className={css.chip} title="Bỏ lọc" onClick={() => filterProperty(null)}>
              <span>{columns[property.index][0]} · {property.value}</span> ×
            </button>
          )}
          {hasSelectedRows ? (
            <span>
              Đã chọn <strong>{selectedCount}</strong> bản ghi
            </span>
          ) : warning && !contractCount ? null : (
            <span>
              Hiển thị {displayStart} - {displayEnd} / {contractCount} bản ghi
            </span>
          )}
          {(!warning || pageCount>1) && <ListPagination
            ariaLabel="Chọn trang hợp đồng"
            currentPage={safePage}
            pageCount={pageCount}
            onPageChange={(page) => {
              setCurrentPage(page);
              if (view !== "default") updateView(view, view === "split" ? contracts[(page - 1) * pageSize]?.id : undefined);
            }}
          />}
        </div>

        {hasSelectedRows ? null : (
          <ResponsiveToolbarActionMenu
            ariaLabel="Mở menu thao tác hợp đồng"
            actions={[
              ...(canExport
                ? [
                    {
                      key: "export",
                      icon: <Export size={16} weight="duotone" aria-hidden="true" />,
                      label: "Export",
                      onClick: () => { if(!warning || contracts.length) exportContracts(contracts); }
                    }
                  ]
                : []),
              ...(importType
                ? [
                    {
                      key: "import",
                      icon: <UploadSimple size={16} weight="duotone" aria-hidden="true" />,
                      label: "Import",
                      onClick: () => setImportAnchor(document.activeElement?.getBoundingClientRect() ?? new DOMRect(window.innerWidth - 310, 108))
                    }
                  ]
                : []),
              {
                key: "settings",
                href: "/admin/settings/contract-general",
                icon: <GearSix size={16} weight="duotone" aria-hidden="true" />,
                label: "Cài đặt"
              }
            ]}
          />
        )}
      </section>

      <div className={css.panes}>
        <div
          className="admin-user-table-shell personnel-contract-table-shell"
          tabIndex={0}
          aria-label="Bảng danh sách hợp đồng có thể cuộn ngang"
        >
          {warning && !visibleContracts.length ? <div className={css.noWarning}>Không tìm thấy kết quả nào</div> : <table
            data-tab={tab}
            className="admin-user-table personnel-contract-table"
            style={{ width: 50 + active.reduce((n, i) => n + widthFor(i), 0) }}
          >
            <colgroup>
              <col style={{ width: 50 }} />
              {active.map((i) => (
                <col key={i} style={{ width: widthFor(i) }} />
              ))}
            </colgroup>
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
                {active.map((i) => (
                  <th
                    key={i}
                    scope="col"
                    aria-sort={i === order.index ? (order.direction === 1 ? "ascending" : "descending") : undefined}
                  >
                    <button onClick={() => sort(i)}>
                      {columns[i][0]}
                      {i === order.index && (order.direction === 1 ? " ↑" : " ↓")}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleContracts.map((contract, n) => (
                <Fragment key={contract.id}>
                  {group != null && (!n || contractValue(contract, group) !== contractValue(visibleContracts[n - 1], group)) && (
                    <tr className={css.group}>
                      <th colSpan={active.length + 1}>
                        {columns[group][0]} · {contractValue(contract, group)}
                      </th>
                    </tr>
                  )}
                  <tr
                    onContextMenu={(event) => {
                      event.preventDefault();
                      setMenu({ row: contract, x: event.clientX, y: event.clientY });
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey)) {
                        event.preventDefault();
                        const r = event.currentTarget.getBoundingClientRect();
                        setMenu({ row: contract, x: r.left + 40, y: r.top });
                      } else openContractDetailFromKeyboard(event, contract.id);
                    }}
                    className={"personnel-contract-clickable-row "+(marks[contract.id]?css.marked:"")}
                    style={marks[contract.id]?{color:marks[contract.id].color,backgroundColor:marks[contract.id].backgroundColor}:undefined}
                    title={marks[contract.id]?.title}
                    aria-current={contract.id === previewId ? "true" : undefined}
                    key={contract.id}
                    tabIndex={0}
                    onClick={(event) => openContractDetailFromRow(event, contract.id)}
                  >
                    <td>
                      <FormCheckbox
                        checked={selectedContractIds.has(contract.id)}
                        className="admin-user-table-checkbox"
                        label={<span className="sr-only">Chọn hợp đồng {contract.code}</span>}
                        onChange={() => toggleContract(contract.id)}
                      />
                    </td>
                    {active.map((i) => {
                      const value = contractValue(contract, i);
                      const text = [9, 12, 13, 14, 15, 28].includes(i) ? formatDate(value) : value;
                      return (
                        <td
                          key={i}
                          style={i >= baseColumns.length ? { textAlign: "right", fontVariantNumeric: "tabular-nums" } : undefined}
                          title={marks[contract.id]?.title ?? (
                            i === 11 && !contract.request && contract.savedDirectly
                              ? "Hợp đồng được lưu trực tiếp, không qua quy trình duyệt"
                              : text)
                          }
                        >
                          {i === 10 && contract.request ? (
                            <a href={"/user/requests/detail?id=" + encodeURIComponent(contract.request.id)}>{text}</a>
                          ) : i === 0 && value !== "--" ? (
                            <span className="personnel-contract-avatar">{creatorInitials(contract)}</span>
                          ) : i === 1 ? (
                            <a
                              className="personnel-contract-code-link"
                              onClick={(e) => onLink(e, contract.id)}
                              href={contractDetailHref(contract.id)}
                            >
                              {text}
                            </a>
                          ) : i === 2 ? (
                            <a
                              className="personnel-contract-employee-chip"
                              onClick={(e) => onLink(e, contract.id)}
                              href={contractDetailHref(contract.id)}
                            >
                              {text}
                            </a>
                          ) : text === "--" ? (
                            text
                          ) : (
                            <button
                              type="button"
                              className={
                                i === 6
                                  ? "personnel-contract-status " + statusTone(contract.status)
                                  : i === 11
                                    ? css.reviewed
                                    : undefined
                              }
                              onClick={() => filterProperty({ index: i, value })}
                            >
                              {i === 6 ? statusLabel(contract.status) : text}
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                </Fragment>
              ))}
              {visibleContracts.length === 0 ? (
                <tr>
                  <td colSpan={active.length + 1}>
                    <span className="account-empty-state">{warning?"Không tìm thấy kết quả nào":"Không có hợp đồng."}</span>
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>}
        </div>
      </div>
      {previewing && (
        <aside className={css.preview} aria-label="Xem nhanh hợp đồng" aria-busy={opening} key={previewId}>
          <button className={css.closePreview} aria-label="Đóng xem nhanh" type="button" onClick={dismiss}>
            <X size={18} />
          </button>
          {opening ? <p role="status">Đang tải...</p> : preview}
        </aside>
      )}
      {menu && (
        <div
          data-contract-menu
          className={css.menu}
          role="menu"
          aria-label="Tác vụ hợp đồng"
          style={{
            position: "fixed",
            left: Math.max(4, Math.min(menu.x, window.innerWidth - 244)),
            top: Math.max(4, Math.min(menu.y, window.innerHeight - (menu.row.canManage ? 535 : 150)))
          }}
        >
          {(menu.row.canManage ? rowGroups : [["quick", "detail","template"]])
            .filter((g) => g.length)
            .map((g, i) => (
              <Fragment key={i}>
                {i > 0 && <hr />}
                {g.map((id) => (
                  <Fragment key={id}>{rowActions[id]}</Fragment>
                ))}
              </Fragment>
            ))}
          {menu.row.canManage && (
            <>
              <hr />
              <button
                type="button"
                onClick={() => {
                  setCustomizing(true);
                  setMenu(null);
                }}
              >
                Tùy chỉnh
              </button>
            </>
          )}
        </div>
      )}
      {importAnchor && importType && <ContractImportMenu anchor={importAnchor} canPay={!!importType.canPay} close={() => setImportAnchor(null)} />}
      {choosing && (
        <ColumnDrawer
          columns={columns}
          active={active}
          save={toggleColumn}
          reset={() => toggleColumn(defaults[tab])}
          close={() => setChoosing(false)}
        />
      )}
      {customizing && <LayoutEditor area="row" account={accountKey} close={() => setCustomizing(false)} />}
      {deleting && (
        <ConfirmContractDelete
          row={deleting}
          close={() => setDeleting(null)}
          done={() => {
            setSelectedContractIds(new Set());
            setCurrentPage(1);
            if (previewId === deleting.id) updateView("default");
          }}
        />
      )}
    </main>
  );
}
