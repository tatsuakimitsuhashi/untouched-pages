import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULTS, checkSettings, deltaOf, judgePage, judgeSite, positionAmong } from "../src/judge.js";

const CONTROLS = [-8.1, -6.4, -5.2, -4.0, -3.2, -3.0, -2.7, -2.4, -1.6, -0.5, 0.3, 0.8, 2.1, 4.5];
const page = (delta, over = {}) => judgePage({
  before: { impressions: 500, position: 20 },
  after: { impressions: 500, position: 20 + delta },
  controls: CONTROLS, ...over,
});

test("a page that only rode the site-wide rise is not called improved", () => {
  assert.equal(page(-3).outcome, "unchanged");
});

test("moving up more than almost every untouched page is improved", () => {
  const r = page(-9);
  assert.equal(r.outcome, "improved");
  assert.equal(r.share, 0);
});

test("moving down more than almost every untouched page is worsened", () => {
  assert.equal(page(5).outcome, "worsened");
});

test("best of a sinking site is not improved: the page itself must move up", () => {
  const sinking = CONTROLS.map((d) => d + 12);
  assert.equal(page(-0.5, { controls: sinking }).outcome, "unchanged");
  assert.equal(page(3, { controls: sinking }).outcome, "unchanged");
});

test("worst of a rising site is not worsened: the page itself must move down", () => {
  const rising = CONTROLS.map((d) => d - 12);
  assert.equal(page(-0.5, { controls: rising }).outcome, "unchanged");
});

test("missing is not zero, and each reason is told apart", () => {
  assert.equal(page(-9, { before: undefined }).reason, "missing_before");
  assert.equal(page(-9, { after: undefined }).reason, "missing_after");
  assert.equal(page(-9, { after: { impressions: 99, position: 1 } }).reason, "too_few_impressions");
  assert.equal(page(-9, { controls: CONTROLS.slice(0, 9) }).reason, "too_few_controls");
  assert.equal(page(-9, { controls: Array(14).fill(-2) }).reason, "flat_controls");
});

test("exactly at the line is enough", () => {
  assert.notEqual(page(-9, { after: { impressions: 100, position: 11 } }).outcome, "cannot_tell");
  assert.notEqual(page(-9, { controls: CONTROLS.slice(0, 10) }).outcome, "cannot_tell");
});

test("ties sit in the middle, not at the best end", () => {
  assert.equal(positionAmong([1, 1, 1, 1], 1), 0.5);
  assert.equal(positionAmong([], 1), null);
});

test("a page needs both periods to have a change", () => {
  assert.equal(deltaOf({ impressions: 0, position: 0 }, { impressions: 5, position: 3 }), null);
});

test("touched and excluded pages are never compared with", () => {
  const before = new Map();
  const after = new Map();
  CONTROLS.forEach((d, i) => {
    before.set(`c${i}`, { impressions: 200, position: 20 });
    after.set(`c${i}`, { impressions: 200, position: 20 + d });
  });
  for (const u of ["t", "x"]) {
    before.set(u, { impressions: 200, position: 20 });
    after.set(u, { impressions: 200, position: 5 });
  }
  before.set("small", { impressions: 200, position: 20 });
  after.set("small", { impressions: 29, position: 5 });
  const r = judgeSite({ before, after, touched: ["t", "t"], excluded: ["x"] });
  assert.equal(r.controls.count, 14);
  assert.equal(r.pages.length, 1);
  assert.ok(Math.abs(r.controls.median - -2.55) < 1e-9);
  assert.deepEqual(r.controls.noise, { improved: 2, worsened: 2 });
});

test("settings that would produce nonsense are refused", () => {
  assert.throws(() => checkSettings({ ...DEFAULTS, minShift: NaN }), /minShift/);
  assert.throws(() => checkSettings({ ...DEFAULTS, improvedShare: 0.5 }), /improvedShare/);
  assert.throws(() => checkSettings({ ...DEFAULTS, minControls: 1 }), /minControls/);
});
