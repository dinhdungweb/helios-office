import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { libraryRows, starters, topics } from "./mail-library.ts";
import { messageKeys, mergeMail } from "./mail-merge.ts";

const none = { object: "", topic: "", term: "" };
test("ST-11 separates personal, starter and shared cards even for duplicate names", () => {
  const mine = { ...starters[1], mine: true },
    shared = { ...mine, mine: false };
  const all = [mine, shared];
  assert.deepEqual(libraryRows(all, 0, none), [mine]);
  assert.deepEqual(libraryRows(all, 2, none), [shared]);
  assert.deepEqual(
    libraryRows(all, 1, { ...none, object: "Hồ sơ nhân sự", topic: "Sinh nhật", term: "  SINH NHẬT " }),
    [starters[1]],
  );
  assert.equal(libraryRows(all, 0, { ...none, object: "Hồ sơ nhân sự" }).length, 0);
  assert.equal(libraryRows(all, 2, { ...none, topic: "Thông báo" }).length, 0);
});
test("ST-11 anonymized starters contain only supported fields, internal links and unique content", () => {
  const vocabulary = JSON.parse(readFileSync(new URL("./mail-vocabulary.json", import.meta.url), "utf8"));
  assert.equal(starters.length, 15);
  assert.equal(new Set(starters.map((x) => x.name)).size, 15);
  assert.equal(new Set(starters.map((x) => x.html)).size, 15);
  for (const item of starters) {
    const { subject = "", name, topic, object, html } = item;
    assert.ok(topics.includes(topic) && vocabulary[object], name);
    assert.doesNotMatch(name + subject + html, /\btest\b|1office|@|\d{8,}|\$\{|<img|<script/i);
    for (const match of html.matchAll(/href="([^"]+)"/g))
      assert.equal(match[1], "https://office.sunrockgroup.vn/user/payroll");
    for (const key of messageKeys(subject, html))
      assert.ok(
        vocabulary[object].some(([k]) => k === key),
        name + " " + key,
      );
  }
  const rendered = mergeMail("", starters.at(-1).html, { name: "QA <A>", code: "001" });
  assert.match(rendered.html, /001 – QA &lt;A&gt;/);
});
test("ST-11 preserves the two notice layouts and their editable fields", () => {
  const notices = starters.filter((item) => item.html.includes("data-mail-notice"));
  assert.equal(notices.length, 2);
  const [slip, month] = notices.map((item) => item.html);
  assert.match(slip, /Xem Payslip/);
  assert.match(slip, /Nếu phát hiện sai sót/);
  assert.match(slip, /padding:16px 34px/);
  assert.match(month, /padding:16px 40px/);
  assert.match(month, /\{code\} – \{name\}/);
  for (const html of [slip, month]) {
    assert.match(html, /line-height:56px/);
    assert.match(html, /line-height:30px/);
    assert.match(html, /Thời gian kiểm tra/);
    assert.match(html, /Lưu ý/);
    assert.match(html, /line-height:22px/);
  }
  assert.equal(starters.filter((item) => item.html.includes("line-height:1.38")).length, 1);
  assert.equal(starters.filter((item) => item.html.includes("line-height:24px")).length, 1);
});
