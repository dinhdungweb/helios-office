import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import { UserFrame } from "@/components/user/user-frame";
import { StateBlock } from "@/components/ui/primitives";
import { PersonnelImportForm, type PersonnelImportOptions } from "@/components/user/personnel-import-form";

export default async function PersonnelImportPage({ searchParams }: { searchParams: Promise<{ job?: string }> }) {
  const [token, params] = await Promise.all([getSessionAccessToken(), searchParams]);
  let options: PersonnelImportOptions | null = null;
  try {
    const response = await fetch(`${getApiBaseUrl()}/employees/import/options`, { headers: token ? { Authorization: `Bearer ${token}` } : {}, cache: "no-store" });
    if (response.ok) options = await response.json() as PersonnelImportOptions;
  } catch { /* The page keeps the real API error state; never uses a sample catalog. */ }
  return <UserFrame activeModule="hcns-employees" showSearch title={<span className="sr-only">Hồ sơ nhân sự</span>}>
    {options ? <PersonnelImportForm options={options} initialJob={params.job} /> : <StateBlock tone="error" title="Chưa mở được Import hồ sơ nhân sự">Kiểm tra kết nối và quyền quản lý nhân sự, hồ sơ nhạy cảm.</StateBlock>}
  </UserFrame>;
}
