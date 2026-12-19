// All lookups are local. Do not send a street address or an ID card to a geocoder.
export type PersonnelAddressConversion = {
  status: "matched" | "ambiguous" | "unresolved" | "current";
  original: string;
  street: string;
  options: { ward: string; address: string }[];
};

type Division = { kind: string; name: string; folded: string };
type Entry = { parts: Division[]; labels: string[] };
type Index = Map<string, Entry[]>;
const prefixes: Record<string, string> = {
  p: "phường", x: "xã", tt: "thị trấn", q: "quận", h: "huyện", tx: "thị xã", tp: "thành phố", t: "tỉnh"
};

function fold(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d");
}

function division(text: string): Division {
  const label = text.toLowerCase().normalize("NFC").replace(/[.\-–—]+/g, " ")
    .replace(/^(tp|q|p)(?=\d|hcm\b|hn\b)/, "$1 ").replace(/\s+/g, " ").trim();
  const prefix = /^(thành phố|thị trấn|thị xã|đặc khu|phường|xã|huyện|quận|tỉnh|thanh pho|thi tran|thi xa|dac khu|phuong|xa|huyen|quan|tinh|tp|q|p|x|h|t|tt|tx) /.exec(label)?.[1] ?? "";
  const kind = fold(prefixes[prefix] ?? prefix);
  const bare = label.slice(prefix ? prefix.length + 1 : 0).replace(/^0+(?=\d+$)/, "");
  const name = bare === "hn" ? "hà nội" : bare === "hcm" ? "hồ chí minh" : bare;
  return { kind, name, folded: fold(name) };
}

function key(parts: Division[]) {
  return parts.map(p => p.folded).join("|");
}

async function buildLookup() {
  const [{ default: catalog }, { default: mapping }] = await Promise.all([
    import("./personnel-addresses-vn.json", { with: { type: "json" } }),
    import("./personnel-address-conversion-vn.json", { with: { type: "json" } })
  ]);
  const legacy: Index = new Map();
  const current: Index = new Map();
  const add = (index: Index, names: string[], labels: string[]) => {
    const parts = names.map(division);
    const k = key(parts);
    const entry = { parts, labels };
    const entries = index.get(k);
    if (entries) entries.push(entry);
    else index.set(k, [entry]);
  };
  const wards = catalog.current.flatMap(([province, ...names]) => names.map(name => {
    const label = [name, province, "Việt Nam"].join(", ");
    add(current, [name, province], [label]);
    return { label, province };
  }));
  const provinces = new Map<string, Set<string>>();
  let offset = 0;
  for (const [province, district, ...names] of catalog.legacy) {
    const next = provinces.get(province) ?? new Set<string>();
    provinces.set(province, next);
    for (const name of names) {
      const targets = mapping.destinations[offset++].map(i => wards[i]);
      add(legacy, [name, district, province], targets.map(w => w.label));
      for (const target of targets) next.add(target.province);
    }
  }
  for (const [province, targets] of provinces) {
    if (!targets.has(province)) add(legacy, [province], [...targets].map(label => label + ", Việt Nam"));
  }
  for (const [province, district, i] of mapping.islands as [string, string, number][]) {
    add(legacy, [district, province], [wards[i].label]);
  }
  for (const [alias, targets] of Object.entries(mapping.earlier)) {
    add(legacy, alias.split(", ").reverse(), targets.map(i => wards[i].label));
  }
  return { legacy, current };
}

let lookup: Promise<Awaited<ReturnType<typeof buildLookup>> | null> | undefined;

function find(index: Index, parts: Division[]) {
  const matches = index.get(key(parts))?.filter(entry => parts.every(({ kind }, i) =>
    !kind || !entry.parts[i].kind || kind === entry.parts[i].kind)) ?? [];
  // Some localities differ only by accents. When accents are missing we must
  // show every valid destination, never pick the first matching district.
  const exact = matches.filter(entry => parts.every(({ name }, i) => name === entry.parts[i].name));
  return [...new Set((exact.length ? exact : matches).flatMap(entry => entry.labels))];
}

function readLegacySuffix(text: string) {
  const ward = /(?:phường|phuong|xã|xa|thị trấn|thi tran|p|x|tt)[.\s][^,;|]{1,80}?/;
  const district = /(?:quận|quan|huyện|huyen|thị xã|thi xa|thành phố|thanh pho|q|h|tx|tp)[.\s][^,;|]{1,80}?/;
  const province = /(?:tỉnh|tinh|thành phố|thanh pho|tp|t)[.\s][^,;|]{1,80}/;
  const suffix = new RegExp(String.raw`(?:^|[,;|\s])(${ward.source})[,;|\s]+(${district.source})(?:[,;|]\s*([^,;|]{1,80})|\s+(${province.source}))$`, "iu");
  const match = suffix.exec(text);
  if (match) return { start: match.index, parts: [match[1], match[2], match[3] || match[4]].map(division) };
}

export async function convertPersonnelAddress(original: string): Promise<PersonnelAddressConversion> {
  const unresolved = { original, status: "unresolved" as const, street: "", options: [] };
  if (!original.trim() || original.length > 512) return unresolved;
  const marked = /\s*\(dữ liệu cũ\)\s*$/i;
  const text = original.replace(marked, "").replace(/[,;\s]+(?:việt nam|viet nam|vn)\s*$/i, "");
  // Retain the original prefix exactly, including house numbers, alleys and
  // commas within a street. Do not infer a ward from a district name alone.
  const parts = [...text.matchAll(/[^,;|\n]+/g)].filter(part => part[0].trim());
  if (!parts.length) return unresolved;
  const tail = parts.slice(-3).map(part => division(part[0].trim()));
  const data = await (lookup ??= buildLookup().catch(() => { lookup = undefined; return null; }));
  if (!data) return unresolved;
  let size = tail.length;
  let labels = find(data.legacy, tail);
  let current = false;
  if (!labels.length && tail.length >= 2) {
    size = 2;
    labels = find(data.legacy, tail.slice(-2));
    if (!labels.length && !marked.test(original) && (tail.length === 2 ||
        (tail[1].kind && !tail[0].kind))) {
      labels = find(data.current, tail.slice(-2));
      current = true;
    }
  }
  let start = parts[parts.length - size].index;
  if (!labels.length) {
    // OCR can drop commas. Only recover boundaries from explicit ward and
    // district prefixes. A bare province must still follow a separator.
    const scan = readLegacySuffix(text);
    if (!scan) return unresolved;
    labels = find(data.legacy, scan.parts);
    if (!labels.length) return unresolved;
    current = false;
    start = scan.start;
  }
  const street = text.slice(0, start).replace(/[,;|\s]+$/, "").trim();
  const options = labels.map(ward => ({ ward, address: street ? street + ", " + ward : ward }));
  return { original, street, options, status: labels.length > 1 ? "ambiguous" : current ? "current" : "matched" };
}
