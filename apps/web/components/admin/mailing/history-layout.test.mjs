import assert from "node:assert/strict";
import test from "node:test";
import { historyColumns, historyTracks } from "./history-layout.ts";

function tracks(filter, width) {
  const { defaults, sizes } = historyColumns(filter);
  const total = defaults.reduce((sum, id) => sum + sizes[id], 0);
  return historyTracks(defaults, sizes, total, width);
}

test("Mail history keeps the three distinct Trial minimums on small screens", () => {
  for (const width of [390, 768, 1024, 1280, 1366, 1440, 1600]) {
    for (const [filter, expected] of [
      ["", 2103.25],
      ["sent", 1654.21875],
      ["failed", 1710.546875],
    ]) {
      const columns = tracks(filter, width);
      assert.equal(
        columns.reduce((sum, c) => sum + c.minWidth, 50),
        expected,
      );
      assert.equal(columns.at(-1).width, undefined);
    }
  }
});

test("Trial caps initial tracks before assigning percentage widths on desktop", () => {
  const sent = tracks("sent", 1920);
  assert.deepEqual(
    sent.map((c) => c.minWidth),
    [97.28125, 303.59375, 400, 400, 115.921875, 153.234375, 66.53125, 154.78125],
  );
  assert.deepEqual(
    sent.map((c) => c.width),
    ["6%", "17%", "23%", "23%", "7%", "9%", "4%", undefined],
  );
  assert.deepEqual(
    tracks("failed", 1920).map((c) => c.minWidth),
    [93.984375, 274.453125, 400, 319.59375, 103.640625, 111.984375, 210.828125, 87.671875, 147.5625],
  );
  assert.deepEqual(
    tracks("", 2560).map((c) => c.minWidth),
    [103.375, 322.578125, 400, 400, 123.171875, 231.875, 122.453125, 311.53125, 96.4375, 164.484375],
  );
});

test("Reordered and single fields keep the last column flexible", () => {
  const { sizes } = historyColumns("failed");
  assert.deepEqual(
    historyTracks([9, 11], sizes, sizes[9] + sizes[11], 360).map((c) => c.minWidth),
    [137.765625, 96.796875],
  );
  assert.deepEqual(historyTracks([1], sizes, sizes[1], 1920), [{ minWidth: 400, width: undefined }]);
});
