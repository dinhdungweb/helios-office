import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { test } from "node:test";
import Tesseract from "tesseract.js";
import { convertPersonnelAddress } from "./personnel-address-conversion.ts";
import { reviewIdentity, reviewedIdentityValues } from "./personnel-ocr-review.ts";
import { readPersonnelOcrText, recognizePersonnelImages } from "./personnel-ocr.ts";

const card = {
  number: "999999999999", fullName: "HỒ SƠ THỬ", birthDate: "2000-02-29", gender: "female",
  permanentAddress: "12 đường QA, Phường Trúc Bạch, Quận Ba Đình, Hà Nội", issuedDate: "2022-01-12"
};

test("HR-04 recognizes six Vietnamese fields in a synthetic image without a QR, network or external fonts", async () => {
  // Monochrome text lines headed DỮ LIỆU THỬ NGHIỆM, entirely fictitious.
  const image = readFileSync(new URL("./personnel-ocr-test.png", import.meta.url));
  const langPath = dirname(createRequire(import.meta.url).resolve("@tesseract.js-data/vie/4.0.0_best_int/vie.traineddata.gz"));
  const engine = await Tesseract.createWorker("vie", Tesseract.OEM.LSTM_ONLY, {langPath, cacheMethod: "none"});
  try {
    await engine.setParameters({tessedit_pageseg_mode: Tesseract.PSM.SPARSE_TEXT, user_defined_dpi: "300"});
    const {data} = await engine.recognize(image);
    assert.ok(data.confidence >= 40);
    assert.deepEqual(readPersonnelOcrText([data.text]), {conflict: false, card});
  } finally {
    await engine.terminate();
  }
});

test("HR-04 combines front and back, preserving Vietnamese names and ignoring expiry and unrelated fields", () => {
  const front = [
    "Số / No.: 9999 9999 9999",
    "Họ và tên / Full name:",
    "HỒ SƠ THỬ",
    "Ngày sinh / Date of birth: 29 / 02 / 2000",
    "Giới tính / Sex: Nữ Quốc tịch / Nationality: Việt Nam",
    "Quê quán: Thành phố thử",
    "Nơi thường trú / Place of residence:",
    "12 đường QA, Phường Trúc Bạch,",
    "Quận Ba Đình, Hà Nội",
    "Có giá trị đến / Date of expiry: 30/09/2030"
  ].join("\n").normalize("NFD");
  const back = "Ngày, tháng, năm / Date, month, year: 12-01-2022\nĐặc điểm nhân dạng: Bỏ qua";
  const expected = {...card, nationality: "Việt Nam", hometown: "Thành phố thử"};
  assert.deepEqual(readPersonnelOcrText([front, back]), {conflict: false, card: expected});
  assert.deepEqual(readPersonnelOcrText([back, front]), {conflict: false, card: expected});
  assert.deepEqual(readPersonnelOcrText(["Nơi cấp / Place of issue: TP. Hà Nội"]).card, {issuedPlace: "TP. Hà Nội"});
});

test("HR-04 recognizes the new identity card labels without filling missing values", () => {
  const label = "Họ, chữ đệm và tên khai sinh / Full name:\nHỒ SƠ THỬ\nNgày, tháng, năm sinh / Date of birth: 29.02.2000";
  assert.deepEqual(readPersonnelOcrText([label]).card, {fullName: card.fullName, birthDate: card.birthDate});
  assert.deepEqual(readPersonnelOcrText(["Ngày, tháng, năm cấp / Date of issue: 12/1/2022"]).card, {issuedDate: card.issuedDate});
  assert.deepEqual(readPersonnelOcrText(["Nơi cư trú: " + card.permanentAddress]).card, {permanentAddress: card.permanentAddress});
});

test("HR-04 does not guess or expose malformed and unrelated data", async () => {
  const ignored = [
    "Số: 99999999999O", "Số CMND cũ: 999999999", "Tên: DÒNG KHÁC", "Ngày sinh: 29/02/2001",
    "Ngày cấp: 31/04/2001", "Giới tính: không đọc được", "999999999999",
    "Nơi thường trú: <b>Không hợp lệ</b>", "Họ và tên: pii:masked",
    "Họ và tên:", "Nơi sinh: Thành phố thử", "Nơi thường trú:", "Ngày hết hạn: 01/01/2030"
  ];
  assert.deepEqual(readPersonnelOcrText([ignored.join("\n")]), {conflict: false, card: null});
  const noImage = new File(["invalid"], "test.txt", {type: "text/plain"});
  assert.equal((await recognizePersonnelImages([noImage], new AbortController().signal)).card, null);
});

test("HR-04 blocks contradictory identity pages and inconsistent dates", () => {
  for (const pair of [
    ["Số: 999999999999", "Số: 888888888888"], ["Ngày sinh: 01/01/2000", "Ngày cấp: 25/12/1998"],
    ["Họ và tên: HỒ SƠ THỬ", "Họ và tên: HỒ SƠ KHÁC"], ["Giới tính: Nữ", "Giới tính: Nam"]
  ]) assert.deepEqual(readPersonnelOcrText(pair), {conflict: true, card: null});
});

test("HR-04 review splits a uniquely mapped old address, edits the draft and excludes discarded fields", async () => {
  const conversion = await convertPersonnelAddress(card.permanentAddress);
  const {rows, choices} = reviewIdentity(card, conversion);
  assert.deepEqual(choices, []);
  assert.deepEqual(rows.map(row => row.field),
    ["fullName", "number", "birthDate", "gender", "permanentAddress", "issuedDate", "permanentWard"]);
  const draft = rows.filter(row => row.field !== "birthDate");
  draft[0].value = "Tên đã sửa";
  assert.deepEqual(reviewedIdentityValues(draft).values, {
    fullName: "Tên đã sửa", number: card.number, gender: card.gender, permanentAddress: "12 đường QA",
    permanentWard: "Phường Ba Đình, Thành phố Hà Nội, Việt Nam", issuedDate: card.issuedDate
  });
  assert.deepEqual(reviewedIdentityValues([]).values, {});
});

test("HR-04 asks which ward to use for a split and retains an unresolved address for manual review", () => {
  const conversion = {
    status: "ambiguous", original: "Đường thử, xã cũ", street: "Đường thử",
    options: [{ward: "A"}, {ward: "B"}]
  };
  const {rows, choices} = reviewIdentity({permanentAddress: conversion.original}, conversion);
  assert.deepEqual(choices, ["A", "B"]);
  assert.equal(rows[1].value, "");
  assert.ok(reviewedIdentityValues(rows).error);
  rows[1].value = "B";
  assert.deepEqual(reviewedIdentityValues(rows).values, {permanentAddress: "Đường thử", permanentWard: "B"});
  const unresolved = reviewIdentity({permanentAddress: conversion.original}, {...conversion, status: "unresolved", options: []});
  assert.deepEqual(unresolved.rows, [{field: "permanentAddress", value: conversion.original}]);
  assert.ok(unresolved.note);
});

test("HR-04 rejects invalid edits and supports all ten review fields", () => {
  const invalid = [{field: "number", value: "12345"}];
  assert.ok(reviewedIdentityValues(invalid).error);
  assert.ok(reviewedIdentityValues([{field: "birthDate", value: "2001-04-01"}, {field: "issuedDate", value: "2000-01-01"}]).error);
  const all = {...card, nationality: "Việt Nam", hometown: "Hà Nội", issuedPlace: "Hà Nội", permanentWard: "Phường Ba Đình"};
  assert.equal(reviewIdentity(all).rows.length, 10);
  assert.deepEqual(reviewedIdentityValues(reviewIdentity(all).rows).values, all);
});
