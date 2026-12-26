#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { DEFAULTS, judgeSite } from "./judge.js";
import { readPages, readUrlList } from "./csv.js";

const HELP = `untouched-pages: did the rewrite do anything?

  untouched-pages --before before.csv --after after.csv --touched touched.txt

  --before   Pages.csv (ページ.csv from the Japanese screen) for the period before the rewrite
  --after    the same table for a period of the same length after the rewrite
  --touched  text file, one rewritten URL per line
  --exclude  text file, URLs that changed for another reason (optional)
  --json     print JSON instead of a table

  --min-impressions ${DEFAULTS.minImpressions}   --control-min-impressions ${DEFAULTS.controlMinImpressions}   --min-controls ${DEFAULTS.minControls}
  --improved-share ${DEFAULTS.improvedShare}   --worsened-share ${DEFAULTS.worsenedShare}   --min-shift ${DEFAULTS.minShift}
`;

const REASONS = {
  missing_before: "not in the before file",
  missing_after: "not in the after file",
  too_few_impressions: "too few impressions",
  too_few_controls: "too few untouched pages to compare with",
  flat_controls: "untouched pages all moved by the same amount",
};
const LABELS = { improved: "improved", worsened: "worsened", unchanged: "no clear change", cannot_tell: "cannot tell" };
const EXPORT_LIMIT = 1000;

const signed = (n) => (n === null ? "-" : `${n > 0 ? "+" : ""}${n.toFixed(1)}`);

function table(result) {
  const lines = result.pages.map((p) => [
    LABELS[p.outcome],
    signed(p.delta),
    p.share === null ? "-" : `${Math.round(p.share * 100)}%`,
    p.impressions === null ? "-" : String(p.impressions),
    p.url + (p.reason ? `  (${REASONS[p.reason]})` : ""),
  ]);
  const rows = [["result", "position", "rank", "impr.", "page"], ...lines];
  const width = [0, 1, 2, 3].map((c) => Math.max(...rows.map((r) => r[c].length)));
  return rows.map((r) => r.map((f, c) => (c === 4 ? f : c === 0 ? f.padEnd(width[c]) : f.padStart(width[c]))).join("  ")).join("\n");
}

function summary({ controls }) {
  const out = [`Compared with ${controls.count} untouched pages (median position change ${signed(controls.median)}).`];
  if (controls.noise) {
    out.push(`The same rule calls ${controls.noise.improved} of those ${controls.count} untouched pages "improved" and ${controls.noise.worsened} "worsened". That is the noise.`);
  }
  out.push('rank: 0% = moved up more than every untouched page, 100% = moved down more. Negative position = moved up.');
  out.push('"improved" does not prove that the rewrite was the cause.');
  return out.join("\n");
}

function main(argv) {
  const text = { type: "string" };
  const { values: v } = parseArgs({
    args: argv,
    options: {
      before: text, after: text, touched: text, exclude: text,
      json: { type: "boolean" }, help: { type: "boolean", short: "h" },
      "min-impressions": text, "control-min-impressions": text, "min-controls": text,
      "improved-share": text, "worsened-share": text, "min-shift": text,
    },
  });
  if (v.help) return console.log(HELP);
  for (const name of ["before", "after", "touched"]) {
    if (!v[name]) throw new Error(`--${name} is required. See --help.`);
  }

  const load = (name) => {
    try {
      const file = readPages(readFileSync(v[name], "utf8"));
      if (file.rows >= EXPORT_LIMIT) {
        console.error(`note: ${v[name]} has ${file.rows} rows. Search Console exports stop at ${EXPORT_LIMIT}, so smaller pages may be missing.`);
      }
      if (file.fragments) {
        console.error(
          `note: skipped ${file.fragments} of ${file.rows} rows in ${v[name]}. Their address has a "#": they are links to a part of a page, and the page has its own row. More than half can be like this.`,
        );
      }
      if (file.noPosition) console.error(`note: skipped ${file.noPosition} rows without a position in ${v[name]}.`);
      return file.pages;
    } catch (e) {
      throw new Error(`${v[name]}: ${e.message}`);
    }
  };
  const before = load("before");
  const after = load("after");
  const touched = readUrlList(readFileSync(v.touched, "utf8"));
  if (touched.length === 0) throw new Error(`${v.touched}: no URLs.`);
  const excluded = v.exclude ? readUrlList(readFileSync(v.exclude, "utf8")) : [];

  // A misspelt URL would quietly stay among the untouched pages, so say it out loud.
  for (const url of [...touched, ...excluded]) {
    if (!before.has(url) && !after.has(url)) console.error(`note: ${url} is in neither file. Check the spelling, including the trailing slash.`);
  }

  const overrides = {};
  for (const key of Object.keys(DEFAULTS)) {
    const flag = key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
    if (v[flag] !== undefined) overrides[key] = Number(v[flag]);
  }
  const result = judgeSite({ before, after, touched, excluded }, overrides);
  console.log(v.json ? JSON.stringify(result, null, 2) : `${table(result)}\n\n${summary(result)}`);
}

try {
  main(process.argv.slice(2));
} catch (e) {
  console.error(`error: ${e.message}`);
  process.exitCode = 1;
}
