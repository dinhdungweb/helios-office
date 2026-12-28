import assert from "node:assert/strict";
import test from "node:test";
import { historyColumns, historyResultSizes, historyTracks } from "./history-layout.ts";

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

test("Filtered history takes the natural sizes of the visible results before desktop scaling", () => {
  const { defaults, sizes } = historyColumns("");
  const values = [
    87.78125, 189.1875, 202.578125, 840, 104.59375, 196.90625, 103.984375, 264.546875, 81.890625, 133.609375,
  ];
  const fitted = historyResultSizes(defaults, values, sizes);
  const total = defaults.reduce((sum, id) => sum + fitted[id], 0);
  const tracks = historyTracks(defaults, fitted, total, 1366);
  assert.deepEqual(
    tracks.map((c) => c.minWidth),
    values.map((w) => Math.min(400, w)),
  );
  assert.equal(sizes[1], 273.921875);
  assert.equal(sizes[2], 400);
  assert.equal(historyTracks(defaults, fitted, total, 1920, 0)[1].minWidth, 191.203125);
  assert.equal(historyTracks(defaults, fitted, total, 1920, 6)[1].minWidth, 190.5625);
});

test("Filtered mail history respects reordered columns and falls back for missing widths", () => {
  for (const filter of ["", "sent", "failed"]) {
    const { sizes } = historyColumns(filter);
    const fitted = historyResultSizes([9, 2, 1, 4], [133.609375, 157.046875, 0], sizes);
    assert.equal(fitted[9], 133.609375);
    assert.equal(fitted[2], 157.046875);
    for (const id of [1, 4, 5, 7]) assert.equal(fitted[id], sizes[id]);
  }
});
