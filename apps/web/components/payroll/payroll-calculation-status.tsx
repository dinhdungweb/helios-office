"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getPayrollCalculationRun } from "@/lib/payroll-template-actions";
import styles from "./payroll-detail.module.css";

type Run = Extract<Awaited<ReturnType<typeof getPayrollCalculationRun>>, { ok: true }>["data"];

export function PayrollCalculationStatus({ cycleId }: { cycleId: string }) {
  const [run, setRun] = useState<Run>(null);
  const [error, setError] = useState("");
  const router = useRouter();
  useEffect(() => {
    let active = true, previous = "", timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const result = await getPayrollCalculationRun(cycleId);
        if (!active) return;
        if (!result.ok) { setError(result.error); return; }
        setError(""); setRun(result.data);
        const current = result.data ? `${result.data.id}:${result.data.status}` : "";
        if (current !== previous && ["completed", "failed"].includes(result.data?.status ?? "")) router.refresh();
        previous = current;
        timer = setTimeout(() => void poll(), ["queued", "running"].includes(result.data?.status ?? "") ? 1500 : 5000);
      } catch {
        if (active) { setError("Không tải được tiến độ tính lương."); timer = setTimeout(() => void poll(), 5000); }
      }
    }
    void poll();
    return () => { active = false; clearTimeout(timer); };
  }, [cycleId, router]);
  if (error) return <p role="alert" className={styles.sheetError}>{error}</p>;
  if (!run || run.status === "completed") return null;
  const busy = ["queued", "running"].includes(run.status);
  return <div className={styles.calculationStatus}>
    <span role="status">{busy ? `Đang tính toán ${run.completed}/${run.total} (${run.progress}%)` :
      run.status === "completed" ? `Đã tính toán ${run.total}/${run.total} (100%)` : `Tính toán có lỗi · ${run.errors.length} lỗi`}</span>
    {run.errors.length > 0 && <details><summary>Chi tiết lỗi</summary><ul>
      {run.errors.map((error, index) => <li key={index}>{error.employee}: {error.message}</li>)}
    </ul></details>}
  </div>;
}
