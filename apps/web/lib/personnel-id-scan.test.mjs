import assert from "node:assert/strict";
import { test } from "node:test";
import QRCode from "qrcode";
import { parsePersonnelCard, readPersonnelCardImage, readPersonnelCardPixels, resolvePersonnelCards } from "./personnel-id-scan.ts";

const fixture = {
  number: "999999999999", fullName: "Nguyễn Hồ Sơ Thử", gender: "female", birthDate: "2000-02-29",
  permanentAddress: "Đường thử, Phường Ba Đình, Hà Nội", issuedDate: "2022-01-12"
};
const payload = [fixture.number, "", fixture.fullName, "29022000", "Nữ", fixture.permanentAddress, "12012022"];

// Build an in-memory QR from fictitious values; no identity photo is stored.
function pixels(text) {
  const qr = QRCode.create(text).modules;
  const scale = 5;
  const width = (qr.size + 8) * scale;
  const data = new Uint8ClampedArray(width * width * 4).fill(255);
  for (let y = 0; y < qr.size * scale; y++) {
    for (let x = 0; x < qr.size * scale; x++) {
      if (!qr.get(Math.floor(y / scale), Math.floor(x / scale))) continue;
      const start = ((y + 4 * scale) * width + x + 4 * scale) * 4;
      data.fill(0, start, start + 3);
    }
  }
  return {data, width, height: width};
}

test("HR-04 real QR decoding preserves Vietnamese text and drops unused fields", async () => {
  assert.deepEqual(await readPersonnelCardPixels(pixels(payload.join("|"))), fixture);
  const withOldNumber = [...payload];
  withOldNumber[1] = "999999999";
  withOldNumber.push("Thông tin ngoài hồ sơ");
  assert.deepEqual(await readPersonnelCardPixels(pixels(withOldNumber.join("|"))), fixture);
  assert.deepEqual(parsePersonnelCard(payload.filter(Boolean).join("|").normalize("NFD")), fixture);
});

test("HR-04 rejects unrelated QR, malformed identifiers and impossible dates", async () => {
  assert.equal(await readPersonnelCardPixels(pixels("https://example.invalid/")), null);
  assert.equal(await readPersonnelCardImage(new File(["x"], "x.txt", {type: "text/plain"})), null);
  for (const [index, invalid] of [[0, "xyz"], [0,"999999999"], [1,"invalid"], [2,"<img>"],
    [3,"29022001"], [3,"32012000"], [4,"unknown"], [5,"x".repeat(513)], [6,"12011998"]]) {
    const parts = [...payload];
    parts[index] = invalid;
    assert.equal(parsePersonnelCard(parts.join("|")), null);
  }
});

test("HR-04 QR can appear on either side, conflicting results require a replacement", () => {
  assert.deepEqual(resolvePersonnelCards(null, null), {conflict:false, card:null});
  assert.deepEqual(resolvePersonnelCards(fixture, null), {conflict:false, card:fixture});
  assert.deepEqual(resolvePersonnelCards(null, fixture), {conflict:false, card:fixture});
  assert.deepEqual(resolvePersonnelCards(fixture, {...fixture}), {conflict:false, card:fixture});
  for (const difference of [{number:"888888888888"}, {fullName:"Hồ Sơ Khác"}]) {
    assert.deepEqual(resolvePersonnelCards(fixture, {...fixture, ...difference}), {conflict:true, card:null});
  }
});
