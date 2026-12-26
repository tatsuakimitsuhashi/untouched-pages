// Reads the "Pages" table exported from Search Console (Performance > Export).

/** Minimal RFC 4180 parser: quotes, doubled quotes, commas and newlines in quotes. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch !== '"') field += ch;
      else if (src[i + 1] === '"') { field += '"'; i++; }
      else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((f) => f !== "")) rows.push(row);
      row = [];
    } else field += ch;
  }
  if (quoted) throw new Error("The CSV ends inside a quoted field. Is the file cut off?");
  row.push(field);
  if (row.some((f) => f !== "")) rows.push(row);
  return rows;
}

const HEADERS = {
  page: ["top pages", "page", "pages", "url", "上位のページ", "ページ"],
  impressions: ["impressions", "表示回数"],
  position: ["position", "average position", "掲載順位", "平均掲載順位"],
};

function toNumber(raw, what, line) {
  const text = (raw ?? "").trim().replace(/,/g, "");
  const n = Number(text);
  if (text === "" || !Number.isFinite(n) || n < 0) throw new Error(`Row ${line}: ${what} is not a number ("${raw ?? ""}")`);
  return n;
}

/**
 * Returns { pages: Map<url, {impressions, position}>, rows, fragments, noPosition }.
 * Rows whose URL has a "#" are jump links to a part of a page that has its own
 * row, so adding them would count the same impressions twice. They are skipped.
 * Search Console exports "not available" as 0. A real position is never below 1,
 * so a row with impressions and position 0 has no position. It is skipped too;
 * reading it as "moved to the top" would be wrong.
 * https://support.google.com/webmasters/answer/12919797
 */
export function readPages(text) {
  const [header, ...body] = parseCsv(text);
  if (!header) throw new Error("The CSV is empty.");
  const names = header.map((h) => h.trim().toLowerCase());
  const col = {};
  for (const [key, accepted] of Object.entries(HEADERS)) {
    col[key] = names.findIndex((n) => accepted.includes(n));
    if (col[key] === -1) {
      throw new Error(`No "${key}" column. Found: ${header.join(", ")}. Export each period on its own (not a comparison) and use the pages table: Pages.csv, or ページ.csv from the Japanese screen.`);
    }
  }
  const pages = new Map();
  let fragments = 0;
  let noPosition = 0;
  body.forEach((r, i) => {
    const url = (r[col.page] ?? "").trim();
    if (url.includes("#")) { fragments++; return; }
    if (!url) throw new Error(`Row ${i + 2}: no page address`);
    if (pages.has(url)) throw new Error(`Row ${i + 2}: ${url} appears twice`);
    const impressions = toNumber(r[col.impressions], "impressions", i + 2);
    const position = toNumber(r[col.position], "position", i + 2);
    if (impressions > 0 && position < 1) { noPosition++; return; }
    pages.set(url, { impressions, position });
  });
  return { pages, rows: body.length, fragments, noPosition };
}

/** One URL per line. Blank lines and lines starting with "#" are ignored. */
export function readUrlList(text) {
  return text.replace(/^\uFEFF/, "").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
}
