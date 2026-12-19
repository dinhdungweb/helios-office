import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { profileEditorChanges, readProfileChanges } from "./employee-directory-edit.ts";
import { addressSelection, findPersonnelAddresses, indexVietnameseAddresses, issuingPlaceOptions, nationalityOptions } from "./personnel-addresses.ts";

const divisions = JSON.parse(readFileSync(new URL("./personnel-addresses-vn.json", import.meta.url), "utf8"));
const addresses = indexVietnameseAddresses(divisions);
const search = text => findPersonnelAddresses(addresses, text);

test("HR-04 covers both administrative hierarchies and removes duplicate province names", () => {
  assert.equal(divisions.current.length, 34);
  assert.equal(divisions.current.reduce((sum, row) => sum + row.length - 1, 0), 3321);
  assert.equal(new Set(divisions.legacy.map(row => row[0])).size, 63);
  assert.equal(divisions.legacy.length, 696);
  assert.equal(divisions.legacy.reduce((sum, row) => sum + row.length - 2, 0), 10035);
  assert.equal(new Set(addresses.map(entry => entry.label)).size, addresses.length);
  assert.ok(addresses.every(entry => entry.label.length <= 512 && !entry.label.includes("�")));
  assert.equal(search("Hà Nội").filter(entry => entry.label === "Thành phố Hà Nội, Việt Nam").length, 1);
  assert.equal(search("Hoàng Sa")[0].label, "Đặc khu Hoàng Sa, Thành phố Đà Nẵng, Việt Nam");
  assert.ok(search("Hoàng Sa").some(entry => entry.legacy && entry.label.startsWith("Huyện Hoàng Sa,")));
});

test("HR-04 searches with or without accents and ranks current locality before historic names", () => {
  const [first] = search("Ba Đình");
  assert.equal(first.label, "Phường Ba Đình, Thành phố Hà Nội, Việt Nam");
  assert.equal(first.legacy, false);
  assert.equal(search("  BA   dinh  ")[0], first);
  assert.equal(search("ba đinh, HN")[0], first);
  const former = search("Ba Đình").find(entry => entry.legacy);
  assert.equal(former.label, "Quận Ba Đình, Thành phố Hà Nội, Việt Nam");
  assert.equal(search("truc bach")[0].label, "Phường Trúc Bạch, " + former.label);
  assert.equal(search("Ben nghe Q1 TP.HCM")[0].label, "Phường Bến Nghé, Quận 1, Thành phố Hồ Chí Minh, Việt Nam");
  assert.deepEqual(search("    "), []);
  assert.deepEqual(search("zyx-invalid"), []);
});

test("HR-04 nationality searches localized country names and ISO alpha-2 codes", () => {
  const countries = nationalityOptions();
  assert.equal(new Set(countries.map(country => country.code)).size, 249);
  for (const [query, label] of [["VN", "Việt Nam"], ["Viet Nam", "Việt Nam"], ["Vietnam", "Việt Nam"],
    ["han quoc", "Hàn Quốc"], ["JP", "Nhật Bản"], ["HN", "Honduras"]]) {
    assert.equal(findPersonnelAddresses(countries, query)[0].label, label);
  }
});

test("HR-04 mixed selections preserve older free text and clear only the requested address", () => {
  const initial = new FormData();
  initial.set("birthPlace", "Hà Nội (hồ sơ cũ)");
  initial.set("hometown", "Địa chỉ lưu trước đây");
  initial.set("permanentWard", "Khu vực cũ");
  initial.set("currentWard", "");
  initial.set("nationality", "VN");
  const current = new FormData();
  for (const [key, value] of initial) current.set(key, value);
  current.set("permanentWard", "");
  current.set("currentWard", addressSelection(search("Ba Đình")[0]));
  current.set("hometown", addressSelection(search("Quận Ba Đình")[0]));
  assert.equal(search(current.get("hometown"))[0].legacy, true);
  assert.deepEqual(readProfileChanges(profileEditorChanges(initial, current)), {
    permanentWard: null,
    currentWard: "Phường Ba Đình, Thành phố Hà Nội, Việt Nam",
    hometown: "Quận Ba Đình, Thành phố Hà Nội, Việt Nam (dữ liệu cũ)"
  });
});

test("HR-04 issue places retain code order, older names and current municipalities", () => {
  const options = issuingPlaceOptions(divisions);
  const lookup = query => findPersonnelAddresses(options, query, "issuedPlace").map(addressSelection);
  assert.deepEqual(lookup("a").slice(0, 3), ["Việt Nam", "Thành phố Hà Nội", "Tỉnh Hà Giang"]);
  assert.deepEqual(lookup("Ha giang"), ["Tỉnh Hà Giang"]);
  assert.deepEqual(lookup("đồng nai"), ["Tỉnh Đồng Nai", "Thành phố Đồng Nai"]);
  assert.deepEqual(lookup("Thanh Hoa"), ["Tỉnh Thanh Hóa"]);
  assert.deepEqual(lookup("Ba Đình"), []);
  assert.deepEqual(lookup(""), []);
});

test("HR-04 identical locality names use province order before showing legacy results", () => {
  assert.deepEqual(search("Ba Đình").slice(0, 4).map(addressSelection), [
    "Phường Ba Đình, Thành phố Hà Nội, Việt Nam",
    "Xã Ba Dinh, Tỉnh Quảng Ngãi, Việt Nam",
    "Xã Ba Đình, Tỉnh Thanh Hoá, Việt Nam",
    "Quận Ba Đình, Thành phố Hà Nội, Việt Nam (dữ liệu cũ)"
  ]);
});
