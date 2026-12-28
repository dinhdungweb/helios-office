// Only recover once per tab in a short window, including when a proxy is still rolling out.
const retryKey = "hoff:deployment-reload";

export function reserveDeploymentReload(storage: Storage, now: number) {
  const previous = storage.getItem(retryKey);
  if (previous !== null && now - Number(previous) < 30_000 && now >= Number(previous)) return false;
  storage.setItem(retryKey, String(now));
  return true;
}
