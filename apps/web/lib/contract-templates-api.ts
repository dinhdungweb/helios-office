import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

export type ContractTemplate = {
  id: string;
  name: string;
  status: "active" | "archived";
  contractType: { id: string; name: string } | null;
  fileId: string;
  fileName: string;
  target: "contract" | "appendix" | "both";
  signing: boolean;
  description: string;
  descriptionHtml?: string;
  audience: string[];
  createdAt: string;
  updatedBy: string;
  createdBy: string;
  fields: string[];
  requiresSalary: boolean;
  updatedAt: string;
};

export type ContractTemplatesData = {
  items: ContractTemplate[];
  fields: Record<string, string>;
  canManage: boolean;
  options: { key: string; name: string; category: string }[];
  canSetAudience: boolean;
  error?: string;
};

export async function getContractTemplates(includeArchived = false): Promise<ContractTemplatesData> {
  const empty = { items: [], options: [], canSetAudience: false, fields: {}, canManage: false };
  const token = await getSessionAccessToken();
  if (!token) return { ...empty, error: "Hãy đăng nhập để xem biểu mẫu." };
  try {
    const response = await fetch(
      `${getApiBaseUrl()}/contract-templates${includeArchived ? "?includeArchived=true" : ""}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      },
    );
    if (!response.ok)
      return {
        ...empty,
        error: response.status === 403 ? "Bạn không có quyền xem mẫu hợp đồng." : "Không tải được mẫu hợp đồng.",
      };
    return (await response.json()) as ContractTemplatesData;
  } catch {
    return { ...empty, error: "Không kết nối được máy chủ." };
  }
}
