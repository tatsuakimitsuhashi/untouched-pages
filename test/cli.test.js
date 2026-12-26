import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const run = (...args) => spawnSync(process.execPath, ["src/cli.js", ...args], { cwd: root, encoding: "utf8" });
const files = ["--before", "examples/before.csv", "--after", "examples/after.csv", "--touched", "examples/touched.txt", "--exclude", "examples/exclude.txt"];

test("the example runs to the end and shows every kind of answer", () => {
  const r = run(...files, "--json");
  assert.equal(r.status, 0, r.stderr);
  const { pages, controls } = JSON.parse(r.stdout);
  assert.deepEqual(pages.map((p) => p.reason ?? p.outcome), ["improved", "unchanged", "worsened", "too_few_impressions", "missing_before"]);
  assert.equal(controls.count, 14);
});

test("the table says that this is not proof", () => {
  assert.match(run(...files).stdout, /does not prove/);
});

test("settings can be changed, and mistakes stop it", () => {
  assert.match(run(...files, "--min-controls", "20").stdout, /too few untouched pages/);
  assert.equal(run(...files, "--min-shift", "abc").status, 1);
  assert.equal(run("--before", "examples/before.csv").status, 1);
  assert.equal(run("--before", "examples/nope.csv", ...files.slice(2)).status, 1);
});

test("a full export (1,000 rows) gets a warning", () => {
  const dir = mkdtempSync(join(tmpdir(), "untouched-pages-"));
  try {
    const file = join(dir, "Pages.csv");
    const rows = Array.from({ length: 1000 }, (_, i) => `https://example.com/${i},1,50,2%,${10 + (i % 7)}`);
    writeFileSync(file, `Top pages,Clicks,Impressions,CTR,Position\n${rows.join("\n")}\n`);
    const list = join(dir, "touched.txt");
    writeFileSync(list, "https://example.com/1\n");
    const r = run("--before", file, "--after", file, "--touched", list);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stderr, /stop at 1000/);
  } finally {
    rmSync(dir, { recursive: true });
  }
});
