export const CONTRACT_XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

// Only the server receives the signed URL from the authorized export job.
// Never pass browser cookies or the API bearer token to object storage.
export async function readContractWorkbook(url: string) {
  const response = await fetch(url, {
    cache: "no-store", credentials: "omit", redirect: "error", signal: AbortSignal.timeout(30_000)
  });
  if (response.status !== 200 || response.headers.get("content-type")?.split(";")[0] !== CONTRACT_XLSX_MIME) {
    throw new Error("Invalid contract export response");
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  // Reject HTML error pages, empty files and interrupted ZIP transfers.
  if (bytes.length < 22 || new DataView(bytes.buffer).getUint32(0) !== 0x504b0304 ||
      new DataView(bytes.buffer).getUint32(bytes.length - 22) !== 0x504b0506) {
    throw new Error("Invalid contract workbook");
  }
  return bytes;
}
