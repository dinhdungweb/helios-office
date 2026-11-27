export async function uploadRequestAttachment(id: string, file: File): Promise<string | null> {
  const body = new FormData();
  body.set("file", file);
  try {
    const response = await fetch(`/api/requests/${encodeURIComponent(id)}/attachments`, { method: "POST", body });
    if (response.ok) return null;
    const data = (await response.json()) as { message?: string | string[] };
    return Array.isArray(data.message) ? data.message.join(". ") : data.message || "Không tải lên được file.";
  } catch {
    return "Không tải lên được file. Hãy thử lại.";
  }
}
