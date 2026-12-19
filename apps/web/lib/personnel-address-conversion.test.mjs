import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import catalog from "./personnel-addresses-vn.json" with { type: "json" };
import mapping from "./personnel-address-conversion-vn.json" with { type: "json" };
import { convertPersonnelAddress as convert } from "./personnel-address-conversion.ts";

const baDinh = "Phường Ba Đình, Thành phố Hà Nội, Việt Nam";
const trucBach = "Phường Trúc Bạch, Quận Ba Đình, Thành phố Hà Nội, Việt Nam (dữ liệu cũ)";

test("HR-04 preserves the original and separates number, alley and street for QR and OCR", async () => {
  const street = "Số 12/4, ngõ 5, đường QA";
  const original = street + ", " + trucBach;
  assert.deepEqual(await convert(original), {
    original, status: "matched", street, options: [{ ward: baDinh, address: street + ", " + baDinh }]
  });
  for (const label of ["TRÚC BẠCH, BA ĐÌNH, HÀ NỘI", "P. Truc Bach, Q. Ba Dinh, TP.HN", "Trúc Bạch; Ba Đình; HN"]) {
    assert.equal((await convert(label)).options[0].ward, baDinh);
  }
  assert.equal((await convert("P. Ben Nghe, Q1, TP.HCM")).options[0].ward, "Phường Sài Gòn, Thành phố Hồ Chí Minh, Việt Nam");
});

test("HR-04 split wards never default to one of multiple possible addresses", async () => {
  const split = await convert("Số 1, Phường Cống Vị, Quận Ba Đình, Hà Nội");
  assert.equal(split.status, "ambiguous");
  assert.deepEqual(split.options.map(option => option.address), [
    "Số 1, Phường Ngọc Hà, Thành phố Hà Nội, Việt Nam",
    "Số 1, Phường Giảng Võ, Thành phố Hà Nội, Việt Nam"
  ]);
  assert.equal((await convert("Xa Minh Quan, Huyen Tran Yen, Tinh Yen Bai")).status, "ambiguous");
  assert.equal((await convert("Xã Minh Quân, Huyện Trấn Yên, Tỉnh Yên Bái")).options[0].ward, "Phường Âu Lâu, Tỉnh Lào Cai, Việt Nam");
  assert.equal((await convert("Xã Minh Quán, Huyện Trấn Yên, Tỉnh Yên Bái")).options[0].ward, "Xã Trấn Yên, Tỉnh Lào Cai, Việt Nam");
});

test("HR-04 no speculative conversion of streets, incomplete or conflicting labels", async () => {
  for (const original of ["", "12 đường QA", "Trúc Bạch", "Phường Trúc Bạch, Quận 1, Hà Nội",
    "Phường Trúc Bạch, Quận Ba Đình, Hải Phòng", "Quận Ba Đình, Thành phố Hà Nội, Việt Nam (dữ liệu cũ)",
    "Xã Trúc Bạch, Quận Ba Đình, Hà Nội", "A".repeat(513)]) {
    assert.deepEqual(await convert(original), { status: "unresolved", original, street: "", options: [] });
  }
  const current = await convert("Số 12, " + baDinh);
  assert.equal(current.status, "current");
  assert.equal(current.street, "Số 12");
  assert.equal(current.options[0].address, current.original);
});

test("HR-04 legacy provinces, aliases and old island districts follow the catalog", async () => {
  assert.equal((await convert("Tỉnh Hà Giang, Việt Nam (dữ liệu cũ)")).options[0].ward, "Tỉnh Tuyên Quang, Việt Nam");
  assert.equal((await convert("Xã Châu Sơn, Huyện Ba Vì, Hà Nội")).options[0].ward, "Xã Cổ Đô, Thành phố Hà Nội, Việt Nam");
  assert.equal((await convert("Xã Hòn Tre, Huyện Kiên Hải, Kiên Giang")).options[0].ward, "Đặc khu Kiên Hải, Tỉnh An Giang, Việt Nam");
  assert.equal((await convert("Huyện Côn Đảo, Tỉnh Bà Rịa - Vũng Tàu, Việt Nam (dữ liệu cũ)")).options[0].ward,
    "Đặc khu Côn Đảo, Thành phố Hồ Chí Minh, Việt Nam");
});

test("HR-04 pins both catalogs, checks all destinations and round-trips every legacy and current label", async () => {
  const order = createHash("sha256").update(JSON.stringify([catalog.legacy, catalog.current])).digest("hex");
  assert.equal(mapping.order, order, "Regenerate personnel-address-conversion-vn.json after updating divisions.");
  const current = catalog.current.flatMap(([p, ...wards]) => wards.map(w => [w, p, "Việt Nam"].join(", ")));
  let offset = 0;
  for (const [p, d, ...wards] of catalog.legacy) {
    for (const w of wards) {
      const original = [w, d, p, "Việt Nam"].join(", ") + " (dữ liệu cũ)";
      const result = await convert(original);
      const expected = mapping.destinations[offset++].map(i => current[i]);
      assert.ok(expected.length && expected.every(Boolean), original);
      assert.deepEqual(result.options.map(o => o.ward), expected, original);
      assert.equal(result.status, expected.length > 1 ? "ambiguous" : "matched", original);
    }
  }
  assert.equal(offset, 10035);
  assert.equal(offset, mapping.destinations.length);
  for (const [alias, targets] of Object.entries(mapping.earlier)) {
    const result = await convert(alias.split(", ").reverse().join(", "));
    assert.deepEqual(result.options.map(o => o.ward), targets.map(i => current[i]), alias);
  }
  for (const original of current) {
    const result = await convert(original);
    assert.equal(result.status, "current", original);
    assert.equal(result.options[0].ward, original);
  }
});

test("HR-04 OCR recovers missed separators only between explicit administrative levels", async () => {
  for (const original of [
    "12 đường QA Phường Trúc Bạch Quận Ba Đình Thành phố Hà Nội",
    "12 đường QA, Phường Trúc Bạch Quận Ba Đình, Hà Nội",
    "12 đường QA, Phường Trúc Bạch, Quận Ba Đình TP. Hà Nội"
  ]) {
    const result = await convert(original);
    assert.equal(result.status, "matched");
    assert.equal(result.original, original);
    assert.equal(result.street, "12 đường QA");
    assert.equal(result.options[0].ward, baDinh);
  }
  assert.equal((await convert("Đường Trúc Bạch Ba Đình Hà Nội")).status, "unresolved");
});
