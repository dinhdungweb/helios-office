// Regenerate manually with Node 22+ when refreshing personnel-addresses-vn.json.
// Only public reference data is fetched, never any addresses from HR records.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const source = [
  "HuyChuong/vietnam-administrative-units/17bc7dd44aa71b1aff671664c6ccb2bd21ed5e32/data/xa-cu-moi.json",
  "Dorabot-io/sap-nhap-2025/9a89430af417136569bd89010806bb3ebf024041/data/tat-ca.json",
  ...["v2.4.1", "v5.2.0"].map(tag =>
    `thanglequoc/vietnamese-provinces-database/${tag}/json/vn_only_simplified_json_generated_data_vn_units_minified.json`)
].map(path => "https://raw.githubusercontent.com/" + path);

const [primary, supplementary, before, after] = await Promise.all(source.map(async url => {
  const response = await fetch(url);
  assert(response.ok, url);
  return response.json();
}));

const catalog = JSON.parse(readFileSync(new URL("./personnel-addresses-vn.json", import.meta.url)));
const old = before.flatMap(p => p.District.flatMap(d =>
  (d.Ward ?? []).map(w => ({code: w.Code, names: [p.FullName, d.FullName, w.FullName]}))));
const current = after.flatMap(p => p.Wards.map(w => ({code: w.Code, names: [p.FullName, w.FullName]})));
// Compact offsets are stable only for this exact catalogue. The corresponding
// test pins both arrays so a new catalogue requires regenerating the crosswalk.
assert.deepEqual(old.map(w => w.names), catalog.legacy.flatMap(([p,d,...ws]) => ws.map(w => [p,d,w])));
assert.deepEqual(current.map(w => w.names), catalog.current.flatMap(([p,...ws]) => ws.map(w => [p,w])));
const order = createHash("sha256").update(JSON.stringify([catalog.legacy, catalog.current])).digest("hex");

const places = new Map(current.map((w,i) => [w.code, i]));
const targets = new Map(old.map(w => [w.code, new Set()]));
for (const row of primary.dong) {
  if (!row.ma_xa_cu) continue;
  assert(places.has(row.ma_xa_moi) && targets.has(row.ma_xa_cu));
  targets.get(row.ma_xa_cu).add(places.get(row.ma_xa_moi));
}

// Match supplementary rows by the full old hierarchy, including accents.
// Keep all destinations if a place name was reused across the earlier mergers.
function key([province, ...names]) {
  return [province.replace(/^(Tỉnh|Thành phố|TP\.) /, ""), ...names].join(", ").normalize("NFC")
    .replaceAll("oà","òa").replaceAll("oá","óa").replaceAll("uỷ","ủy");
}
const oldNames = new Map(old.map(w => [key(w.names), w.code]));
const newNames = new Map(current.map((w,i) => [key(w.names), i]));
assert.equal(oldNames.size, old.length);
assert.equal(newNames.size, current.length);
const earlier = new Map();
const missing = new Set();
for (const row of supplementary.dong) {
  const label = key([row.tinh_cu, row.huyen_cu, row.xa_cu]);
  const code = oldNames.get(label);
  const target = newNames.get(key([row.tinh_moi, row.xa_moi]));
  if (target === undefined) {
    missing.add(label);
    continue;
  }
  // Kiên Hải is given as one district in the primary crosswalk. The
  // supplementary source specifies which of its old communes were included.
  if (code) targets.get(code).add(target);
  else if (row.qua_don_vi && row.huyen_cu && row.tinh_cu && row.xa_cu) {
    if (!earlier.has(label)) earlier.set(label, new Set());
    earlier.get(label).add(target);
  }
}
for (const label of missing) earlier.delete(label);
const destinations = [...targets.values()].map(set => [...set].sort((a,b) => a-b));
assert(destinations.every(group => group.length > 0));
// A handful of old island districts had no communes. Keep their exact
// district and province together when mapping them to new special zones.
const islands = primary.dong.filter(row => !row.ma_xa_cu && row.ten_xa_cu.startsWith("Huyện ") && row.pham_vi === "toàn bộ")
  .map(row => {
    const districts = catalog.legacy.filter(([,district]) => district === row.ten_xa_cu);
    assert.equal(districts.length, 1);
    return [districts[0][0], districts[0][1], places.get(row.ma_xa_moi)];
  });
assert.equal(new Set([...destinations.flat(), ...islands.map(row => row[2])]).size, current.length);
const data = {
  attribution: [
    "Địa Chỉ Việt (diachiviet.com), dữ liệu mở đơn vị hành chính, CC BY 4.0 — https://diachiviet.com/du-lieu-mo/",
    supplementary.giay_phep.ghi_nguon + " — CC BY 4.0",
    "https://creativecommons.org/licenses/by/4.0/",
    "Helios ghép theo mã và tên đầy đủ, giữ các lựa chọn khi một đơn vị cũ bị chia tách, rút gọn thành chỉ số danh mục."
  ],
  source, licenseOfNames: catalog.license, order, destinations, islands,
  earlier: Object.fromEntries([...earlier].map(([key, set]) => [key, [...set]]))
};
writeFileSync(new URL("./personnel-address-conversion-vn.json", import.meta.url), JSON.stringify(data) + "\n");
