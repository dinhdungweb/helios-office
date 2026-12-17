"use client";

import { useState, type ReactNode } from "react";
import { CaretDown, CaretRight } from "@/lib/icons";
import styles from "./attendance-settings-group.module.css";

export function AttendanceSettingsGroup({ id, label, icon, initiallyOpen, children }: {
  id: string;
  label: string;
  icon: ReactNode;
  initiallyOpen: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const Indicator = open ? CaretDown : CaretRight;
  return (
    <section aria-labelledby={id}>
      <h2 id={id}>
        <button className={styles.toggle} type="button" aria-expanded={open}
          aria-controls={id + "-links"} onClick={() => setOpen(!open)}>
          {icon}<span>{label}</span><Indicator size={16} weight="duotone" aria-hidden="true" />
        </button>
      </h2>
      <div id={id + "-links"} hidden={!open} className={styles.links}>{children}</div>
    </section>
  );
}
