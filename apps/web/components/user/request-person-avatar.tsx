import Image from "next/image";
import { initials, type Person } from "@/lib/request-format";
import styles from "./requests-board.module.css";

export function RequestPersonAvatar({ person }: { person: Pick<Person, "avatarUrl" | "fullName"> | null }) {
  const src = person?.avatarUrl;
  const safe = src && ((src.startsWith("/") && !src.startsWith("//")) || src.startsWith("https://"));
  return (
    <span className={styles.avatar} aria-hidden="true">
      {safe ? <Image unoptimized src={src} alt="" width={32} height={32} /> : initials(person?.fullName)}
    </span>
  );
}
