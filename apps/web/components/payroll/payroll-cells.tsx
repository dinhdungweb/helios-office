import styles from "./payroll-list.module.css";

export function PayrollCreator({ name }: { name?: string | null }) {
  return name ? <span className={styles.creatorBadge} title={name}>
    <span aria-hidden="true">{name.trim().slice(0, 1).toLocaleUpperCase("vi")}</span>
    <span className="sr-only">{name}</span>
  </span> : "--";
}

export function PayrollActiveStatus({ active }: { active: boolean }) {
  return <span className={styles.status} data-active={active || undefined}>{active ? "Hoạt động" : "Không hoạt động"}</span>;
}
