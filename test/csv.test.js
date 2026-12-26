import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCsv, readPages, readUrlList } from "../src/csv.js";

test("reads the English and the Japanese export", () => {
  const want = { impressions: 1234, position: 8.5 };
  const en = "Top pages,Clicks,Impressions,CTR,Position\nhttps://example.com/a,10,1234,0.81%,8.5\n";
  const ja = "\uFEFF上位のページ,クリック数,表示回数,CTR,掲載順位\r\nhttps://example.com/a,10,\"1,234\",0.81%,8.5\r\n";
  assert.deepEqual(readPages(en).pages.get("https://example.com/a"), want);
  assert.deepEqual(readPages(ja).pages.get("https://example.com/a"), want);
});

// Same shape as a real Japanese export: no BOM, LF, "1.28%" and "4%", up to two
// decimals, and more than half of the rows are jump links. The numbers are made up.
test("a Japanese export that is mostly jump links", () => {
  const link = encodeURIComponent("見出し");
  const r = readPages([
    "上位のページ,クリック数,表示回数,CTR,掲載順位",
    "https://example.com/a,12,938,1.28%,8.91",
    `https://example.com/a#${link}-1,3,75,4%,6`,
    `https://example.com/a#${link}-2,0,41,0%,7.5`,
    "https://example.com/b,0,17,0%,33.12",
    `https://example.com/b#${link},0,9,0%,30`,
  ].join("\n"));
  assert.deepEqual([...r.pages], [
    ["https://example.com/a", { impressions: 938, position: 8.91 }],
    ["https://example.com/b", { impressions: 17, position: 33.12 }],
  ]);
  assert.equal(r.fragments, 3);
  assert.equal(r.rows, 5);
});

test("jump-link rows are skipped, not added", () => {
  const r = readPages("Page,Impressions,Position\nhttps://example.com/a,10,5\nhttps://example.com/a#b,10,1\n");
  assert.equal(r.pages.size, 1);
  assert.equal(r.fragments, 1);
});

test("position 0 means not available, not first place", () => {
  const r = readPages("Page,Impressions,Position\nhttps://example.com/a,10,0\nhttps://example.com/b,0,0\n");
  assert.equal(r.pages.has("https://example.com/a"), false);
  assert.equal(r.noPosition, 1);
  assert.equal(r.pages.get("https://example.com/b").impressions, 0);
});

test("a wrong file is refused with a reason", () => {
  assert.throws(() => readPages(""), /empty/);
  assert.throws(() => readPages("Top queries,Impressions,Position\nx,1,1\n"), /ページ\.csv/);
  assert.throws(() => readPages("Page,Impressions,Position\nhttps://example.com/a,,5\n"), /Row 2: impressions/);
  assert.throws(() => readPages("Page,Impressions,Position\nu,1,5\nu,1,5\n"), /twice/);
  assert.throws(() => parseCsv('a,"b'), /quoted/);
});

test("quotes, doubled quotes and newlines inside quotes", () => {
  assert.deepEqual(parseCsv('a,"b ""c"", d\ne"\n\nf,g'), [["a", 'b "c", d\ne'], ["f", "g"]]);
});

test("URL list ignores blanks and comments", () => {
  assert.deepEqual(readUrlList("# note\r\nhttps://example.com/a\r\n\r\n https://example.com/b \n"), ["https://example.com/a", "https://example.com/b"]);
});
