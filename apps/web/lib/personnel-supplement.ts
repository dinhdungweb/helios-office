// Only offer exact, unique headers. Keep names and codes for matching, never infer by column number.
const supplement = new Set([
  "salutation",
  "permanentWardCode",
  "permanentWardName",
  "permanentProvince",
  "permanentFullAddress",
  "concurrentHistory",
  "insuranceHistory",
  "allowanceHistory",
  "leftOn",
  "returnedOn",
  "resignationSubmittedOn",
  "contractName",
]);
export function supplementMapping(headers: Record<string, string>, fields: { key: string; label: string }[]) {
  const normalize = (s: string) => s.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase("vi");
  const find = (label: string) => {
    const keys = Object.keys(headers).filter((col) => normalize(headers[col]) === normalize(label));
    return keys.length === 1 ? keys[0] : null;
  };
  const pairs = fields.flatMap(({ key, label }) => {
    if (!supplement.has(key) && !["code", "fullName", "contractCode"].includes(key)) return [];
    const column = find(label);
    return column ? [{ field: key, column }] : [];
  });
  if (!["code", "fullName"].every((k) => pairs.some((p) => p.field === k))) return [];
  const contract = ["contractCode", "contractName"].every((k) => pairs.some((p) => p.field === k));
  const final = pairs.filter((p) => contract || !["contractCode", "contractName"].includes(p.field));
  return final.length > 2 ? final : [];
}
