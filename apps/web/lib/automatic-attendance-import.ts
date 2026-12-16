// Strict conversion for the employee-effective date import. Dates are date-only; no time-zone shifts.
export function importAutomaticDate(value: unknown): string | null {
  if (value == null || value === "" || value === "—" || value === "--") return null;
  const raw = value instanceof Date ? value.toISOString().slice(0, 10) : String(value).trim();
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(raw);
  const iso = match ? `${match[3]}-${match[2]}-${match[1]}` : raw;
  const parsed = new Date(`${iso}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0,10) !== iso) throw new Error("Ngày phải có định dạng dd/mm/yyyy hoặc yyyy-mm-dd.");
  return iso;
}
export function parseAutomaticImport(rows: unknown[][], people: { id: string; code: string }[]) {
  const header = rows[0]?.map(value => String(value ?? "").trim()) ?? [];
  // The one-column Trial template contains codes, while the older export
  // has a separate display name. Never interpret a missing date column in
  // a multi-column file as authorization for an unbounded schedule.
  const single = header.length === 1 && ["Nhân sự", "Nhân sự (Mã NS)"].includes(header[0]);
  const code = single ? 0 : header.indexOf("Mã NV"), start = header.indexOf("Bắt đầu"), end = header.indexOf("Kết thúc");
  if (!single && (code === -1 || start === -1 || end === -1)) throw new Error("File cần cột Nhân sự (Mã NS) hoặc các cột Mã NV, Bắt đầu, Kết thúc.");
  const result = rows.slice(1).filter(row => row.some(value => value != null && value !== "")).map((row,index) => {
    if (single && row.slice(1).some(value => value != null && value !== "")) throw new Error(`Dòng ${index+2}: thừa dữ liệu ngoài cột Nhân sự.`);
    const rawCode = String(row[code] ?? "").trim();
    const person = rawCode && people.find(p => p.code === rawCode);
    if (!person) throw new Error(`Dòng ${index+2}: mã nhân sự không hợp lệ hoặc ngoài phạm vi.`);
    const startDate = importAutomaticDate(row[start]), endDate = importAutomaticDate(row[end]);
    if (startDate && endDate && startDate > endDate) throw new Error(`Dòng ${index+2}: khoảng ngày không hợp lệ.`);
    return { employeeId: person.id, startDate, endDate };
  });
  if (!result.length || result.length > 100) throw new Error("Mỗi lần nhập từ 1 đến 100 dòng.");
  return result;
}
