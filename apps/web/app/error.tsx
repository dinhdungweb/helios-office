"use client";

import { unstable_isUnrecognizedActionError } from "next/navigation";
import { useEffect } from "react";
import { reserveDeploymentReload } from "@/lib/deployment-recovery";

// CORE-31: a tab may still reference a server action or chunk from a previous build.
// Let Next's normal boundary handle unrelated errors. Never replay a mutation.
export default function AppError({ error }: { error: Error & { digest?: string } }) {
  const outdated = error.name === "ChunkLoadError" || unstable_isUnrecognizedActionError(error);
  useEffect(() => {
    if (!outdated) return;
    try {
      if (reserveDeploymentReload(window.sessionStorage, Date.now())) window.location.reload();
    } catch {
      // Storage is blocked. Keep the manual fallback instead of risking a reload loop.
    }
  }, [outdated]);

  if (!outdated) throw error;
  return (
    <main role="alert">
      <p>Ứng dụng có phiên bản mới. Vui lòng kiểm tra lại thao tác vừa thực hiện.</p>
      <button type="button" onClick={() => window.location.reload()}>Tải lại trang</button>
    </main>
  );
}
