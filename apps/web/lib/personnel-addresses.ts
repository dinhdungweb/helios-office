type VietnamDivisions = {
  current: string[][]; // [province, ...wards]
  legacy: string[][]; // [province, district, ...wards]
};

export type PersonnelAddress = {
  label: string;
  legacy: boolean;
  code?: string;
  province?: string;
  search: string;
  locality: string;
};

export function addressSelection(option: PersonnelAddress) {
  return option.legacy ? option.label + " (dữ liệu cũ)" : option.label;
}

function fold(text: string) {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

// Search on the device. The API stores the selected label, so older free-text
// profiles can be opened and saved without converting their addresses.
export function indexVietnameseAddresses(data: VietnamDivisions) {
  const places = new Map<string, PersonnelAddress>();
  function add(locality: string, parent: string, legacy: boolean, province: string) {
    const label = locality + ", " + parent;
    if (places.has(label)) return;
    places.set(label, {
      label,
      legacy,
      province,
      search: fold(label),
      locality: fold(locality).replace(/^(?:thanh pho|tinh|quan|huyen|thi xa|thi tran|phuong|xa|dac khu) /, "")
    });
  }
  for (const [province, ...wards] of data.current) {
    const region = fold(province).replace(/^(?:thanh pho|tinh) /, "");
    add(province, "Việt Nam", false, region);
    for (const ward of wards) add(ward, province + ", Việt Nam", false, region);
  }
  for (const [province, district, ...wards] of data.legacy) {
    const region = fold(province).replace(/^(?:thanh pho|tinh) /, "");
    add(province, "Việt Nam", true, region);
    add(district, province + ", Việt Nam", true, region);
    for (const ward of wards) add(ward, district + ", " + province + ", Việt Nam", true, region);
  }
  const collator = new Intl.Collator("vi", {numeric: true});
  return [...places.values()].sort((a,b) => Number(a.legacy) - Number(b.legacy)
    || collator.compare(a.locality, b.locality)
    || collator.compare(a.province ?? "", b.province ?? ""));
}

// The separate issue-place menu follows the province codes on older identity
// documents, then adds new province names. It does not include ward suffixes.
export function issuingPlaceOptions(data: VietnamDivisions) {
  const names = new Map<string, string>();
  names.set("viet nam", "Việt Nam");
  for (const [province] of [...data.legacy, ...data.current]) {
    const key = fold(province);
    if (!names.has(key)) names.set(key, province);
  }
  return [...names].map(([search, label]) => ({label, search, legacy: false, locality: search}));
}

// ISO 3166-1 alpha-2. Resolve names with the browser's Vietnamese locale,
// excluding the reserved and historical codes also accepted by DisplayNames.
const countryCodes = `
AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ
CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR
GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT
JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ
NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW
SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ
UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW
`.trim().split(/\s+/);

export function nationalityOptions() {
  const vi = new Intl.DisplayNames("vi", {type: "region"});
  const en = new Intl.DisplayNames("en", {type: "region"});
  return countryCodes.map(code => {
    const label = vi.of(code) ?? code;
    return {label, code, legacy: false, locality: fold(label), search: fold([label, code, en.of(code)].join(" "))};
  }).sort((a,b) => a.label.localeCompare(b.label,"vi"));
}

export function findPersonnelAddresses(options: PersonnelAddress[], text: string, mode?: "issuedPlace") {
  const term = fold(text.replace(/\s*\(dữ liệu cũ\)\s*$/i, ""));
  const query = options[0]?.code ? term : term.replace(/\b(?:tp ?hcm|hcm)\b/g, "ho chi minh")
    .replace(/\btp\b/g, "thanh pho").replace(/\bhn\b/g, "ha noi")
    .replace(/\bq *(\d+)\b/g, "quan $1").replace(/\bp *(\d+)\b/g, "phuong $1");
  if (!query) return [];
  if (mode === "issuedPlace") return options.filter(option => option.search.includes(query));
  const terms = query.split(" ");
  const countryCode = query.toUpperCase();
  const exact: PersonnelAddress[] = [];
  const local: PersonnelAddress[] = [];
  const region: PersonnelAddress[] = [];
  const other: PersonnelAddress[] = [];
  for (const option of options) {
    if (option.code === countryCode || option.locality === query || option.search === query) exact.push(option);
    else if (option.locality.startsWith(query) || option.search.startsWith(query)) local.push(option);
    else if (option.search.includes(query)) region.push(option);
    else if (terms.length > 1 && terms.every(term => option.search.includes(term))) other.push(option);
  }
  return [...exact, ...local, ...region, ...other];
}
