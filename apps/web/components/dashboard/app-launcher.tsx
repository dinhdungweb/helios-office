"use client";

import Link from "next/link";
import type { Route } from "next";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { LauncherDestinations } from "@/lib/app-launcher";
import {
  BookOpenText,
  Briefcase,
  CalendarBlank,
  CheckCircle,
  ClipboardText,
  CurrencyDollar,
  FileText,
  GlobeHemisphereWest,
  GraduationCap,
  MagnifyingGlass,
  MoneyWavy,
  Package,
  SealCheck,
  SquaresFour,
  Target,
  Umbrella,
  Users,
  UsersThree,
  X
} from "@/lib/icons";
import type { Icon } from "@/lib/icons";

type LauncherItem = {
  label: string;
  icon: Icon;
  tone: "blue" | "green" | "orange" | "purple" | "red";
  href?: Route;
  destination?: keyof LauncherDestinations;
};

type LauncherSection = {
  title: string;
  items: LauncherItem[];
};

const launcherSections: LauncherSection[] = [
  {
    title: "WORKPLACE",
    items: [
      { label: "Mạng nội bộ", icon: GlobeHemisphereWest, tone: "blue", href: "/social" },
      { label: "Công việc", icon: ClipboardText, tone: "green" },
      { label: "Dự án", icon: Briefcase, tone: "orange" },
      { label: "Quy trình", icon: SquaresFour, tone: "purple", href: "/apps/work-process-process" as Route },
      { label: "Tài liệu", icon: BookOpenText, tone: "red" },
      { label: "Ký số", icon: SealCheck, tone: "blue" },
      { label: "Lịch biểu", icon: CalendarBlank, tone: "red" },
      { label: "Văn bản", icon: FileText, tone: "orange" },
      { label: "Tài sản", icon: Package, tone: "green" }
    ]
  },
  {
    title: "HRM",
    items: [
      { label: "Đơn từ", icon: ClipboardText, tone: "blue", destination: "requests" },
      { label: "Tuyển dụng", icon: UsersThree, tone: "red" },
      { label: "Nhân sự", icon: Users, tone: "green", destination: "personnel" },
      { label: "Đánh giá", icon: FileText, tone: "orange" },
      { label: "IVAN", icon: Umbrella, tone: "purple" },
      { label: "Đào tạo", icon: GraduationCap, tone: "red" },
      { label: "Chấm công", icon: CheckCircle, tone: "blue", destination: "attendance" },
      { label: "Bảng lương", icon: CurrencyDollar, tone: "red", destination: "payroll" },
      { label: "Ứng lương", icon: MoneyWavy, tone: "green" },
      { label: "KPI", icon: Target, tone: "green" },
      { label: "OKR", icon: Target, tone: "orange" },
      { label: "Danh bạ nhân viên", icon: UsersThree, tone: "green", href: "/apps/personnel-profile-profile?view=directory" }
    ]
  }
];

function normalizeSearch(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d").trim();
}

export function AppLauncher({ destinations = {} }: { destinations?: LauncherDestinations }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [query, setQuery] = useState("");
  const panelId = useId();
  const closeTimerRef = useRef<number | null>(null);
  const firstItemRef = useRef<HTMLAnchorElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const queryKey = normalizeSearch(query);
  const visibleSections = launcherSections.map((section) => ({
    ...section,
    items: section.items.filter((item) =>
      (!item.destination || destinations[item.destination]) && normalizeSearch(item.label).includes(queryKey)
    )
  })).filter((section) => section.items.length > 0);

  function openLauncher() {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setIsOpen(true);
  }

  function closeLauncher() {
    if (closeTimerRef.current !== null) return;
    setIsVisible(false);
    closeTimerRef.current = window.setTimeout(() => {
      setIsOpen(false);
      setIsSearching(false);
      setQuery("");
      closeTimerRef.current = null;
    }, 240);
  }

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      setIsVisible(true);
    });

    return () => {
      window.cancelAnimationFrame(frame);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isSearching) searchRef.current?.focus();
  }, [isSearching]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    firstItemRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeLauncher();
      }
    };

    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen]);

  return (
    <>
      <button
        aria-controls={panelId}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label="Mở bảng chức năng"
        className="icon-button"
        type="button"
        onClick={openLauncher}
      >
        <SquaresFour size={19} weight="duotone" aria-hidden="true" />
      </button>

      {isOpen ? createPortal(
        <div className="launcher-layer" data-state={isVisible ? "open" : "closed"} role="presentation">
          <button
            className="launcher-backdrop"
            type="button"
            aria-label="Đóng bảng chức năng"
            onClick={closeLauncher}
          />
          <aside
            aria-label="Bảng chức năng"
            aria-modal="true"
            className="launcher-panel"
            id={panelId}
            role="dialog"
          >
            <header className="launcher-header">
              {isSearching ? (
                <div className="launcher-search" role="search" aria-label="Tìm phân hệ">
                  <MagnifyingGlass size={19} weight="duotone" aria-hidden="true" />
                  <input aria-label="Tìm chức năng" autoComplete="off" placeholder="Tìm kiếm" type="search"
                    value={query} onChange={(event) => setQuery(event.target.value)} ref={searchRef} />
                </div>
              ) : <div className="launcher-brand" aria-label="Helios Office">
                <span>H</span>
                <strong>Helios Office</strong>
              </div>}
              <div className="launcher-header-actions">
                {!isSearching && <button className="icon-button" type="button" aria-label="Tìm chức năng" onClick={() => setIsSearching(true)}>
                  <MagnifyingGlass size={19} weight="duotone" aria-hidden="true" />
                </button>}
                <button className="icon-button" type="button" aria-label="Đóng bảng chức năng" onClick={closeLauncher}>
                  <X size={18} weight="duotone" aria-hidden="true" />
                </button>
              </div>
            </header>

            <div className="launcher-content">
              {visibleSections.length === 0 && <p role="status">Không có kết quả nào</p>}
              {visibleSections.map((section, sectionIndex) => (
                <section className="launcher-section" key={section.title}>
                  <h2>{section.title}</h2>
                  <div className="launcher-grid">
                    {section.items.map((item, itemIndex) => {
                      const isFirstItem = sectionIndex === 0 && itemIndex === 0;
                      const href = item.destination ? destinations[item.destination] : item.href;
                      const itemContent = (
                        <>
                          <span className={`launcher-icon launcher-icon--${item.tone}`}>
                            <item.icon size={25} weight="duotone" aria-hidden="true" />
                          </span>
                          <span>{item.label}</span>
                        </>
                      );

                      return href ? (
                        <Link
                          className="launcher-item"
                          href={href}
                          key={item.label}
                          onClick={closeLauncher}
                          ref={isFirstItem ? firstItemRef : undefined}
                        >
                          {itemContent}
                        </Link>
                      ) : (
                        <button aria-label={`${item.label} (chưa triển khai)`} className="launcher-item"
                          disabled key={item.label} title="Chưa triển khai" type="button">
                          {itemContent}
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          </aside>
        </div>,
        document.body
      ) : null}
    </>
  );
}
