type Mapping = { field: string; column: string };
type SavedMapping = { fields?: number[]; columns?: string[] };

// Numeric IDs follow shiftFields on the API. The short Trial import puts units in E,
// while the full catalogue export puts the start of the break there.
const defaultIds = [0, 1, 2, 3, 9, 10, 4, 5, 8];

export function initialShiftMapping(labels: string[], previous?: SavedMapping): Mapping[] {
  const { fields, columns } = previous ?? {};
  if (fields?.length && columns?.length === fields.length &&
      fields.every(id => labels[id]) && columns.every(Boolean) &&
      new Set(fields).size === fields.length && new Set(columns).size === columns.length) {
    return fields.map((id, i) => ({ field: labels[id], column: columns[i] }));
  }
  return defaultIds.map((id, i) => ({ field: labels[id], column: String.fromCharCode(65 + i) }));
}

export function shiftHeaderConflict(labels: string[], mapping: Mapping[], read: (column: string) => string) {
  const normalize = (value: string) => value.trim().replace(/\s*\*$/, "").normalize("NFC").toLocaleLowerCase("vi");
  const known = new Set(labels.map(normalize));
  return mapping.find(({ field, column }) => {
    const header = normalize(read(column));
    return known.has(header) && header !== normalize(field);
  });
}
