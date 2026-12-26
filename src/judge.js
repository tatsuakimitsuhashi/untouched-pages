// The judgement. No I/O, no dependencies.
//
// Why not just compare before and after? Pages drift on their own. If a whole
// site is rising, every rewrite looks like a success. So each rewritten page is
// placed inside the distribution of pages on the same site, over the same two
// periods, that nobody touched.
//
// Position: smaller is better, so a negative delta means the page moved up.

export const DEFAULTS = Object.freeze({
  /** Impressions a rewritten page needs in the "after" period to be judged. */
  minImpressions: 100,
  /** Impressions an untouched page needs in the "after" period to be compared with. */
  controlMinImpressions: 30,
  /** Fewer untouched pages than this is not a distribution. */
  minControls: 10,
  /** "Improved" means within this share of the best-moving untouched pages. */
  improvedShare: 0.15,
  /** "Worsened" means within this share of the worst-moving untouched pages. */
  worsenedShare: 0.15,
  /** ...and the page itself must have moved at least this many positions. */
  minShift: 1,
});

/** Throws on settings that would silently produce nonsense. */
export function checkSettings(settings) {
  const bad = [];
  for (const key of Object.keys(DEFAULTS)) {
    const v = settings[key];
    if (typeof v !== "number" || !Number.isFinite(v) || v <= 0) bad.push(`${key} must be a positive number (got ${v})`);
  }
  for (const key of ["improvedShare", "worsenedShare"]) {
    if (settings[key] >= 0.5) bad.push(`${key} must be below 0.5 (got ${settings[key]})`);
  }
  if (settings.minControls < 2) bad.push("minControls must be at least 2");
  if (bad.length) throw new Error(`Bad settings: ${bad.join("; ")}`);
  return settings;
}

/**
 * Where `delta` sits among the controls, from 0 (best) to 1 (worst).
 * Ties count as half, so a page equal to every control lands at 0.5, not at 0.
 */
export function positionAmong(controls, delta) {
  if (controls.length === 0) return null;
  let below = 0;
  let same = 0;
  for (const c of controls) {
    if (c < delta) below++;
    else if (c === delta) same++;
  }
  return (below + same / 2) / controls.length;
}

/** Change in position, or null unless the page was seen in both periods. */
export function deltaOf(before, after) {
  if (!before || !after || before.impressions === 0 || after.impressions === 0) return null;
  return after.position - before.position;
}

function classify(share, delta, s) {
  if (share <= s.improvedShare && delta <= -s.minShift) return "improved";
  if (share >= 1 - s.worsenedShare && delta >= s.minShift) return "worsened";
  return "unchanged";
}

/**
 * Judge one page.
 * outcome: improved | worsened | unchanged | cannot_tell
 * reason (only for cannot_tell):
 *   missing_before | missing_after | too_few_impressions | too_few_controls | flat_controls
 */
export function judgePage({ before, after, controls }, settings = DEFAULTS) {
  const s = settings;
  const delta = deltaOf(before, after);
  const base = { delta, impressions: after?.impressions ?? null, controls: controls.length, share: null };
  const cannot = (reason) => ({ ...base, outcome: "cannot_tell", reason });

  // Missing is not zero: say which period has no row.
  if (!after || after.impressions === 0) return cannot("missing_after");
  if (!before || before.impressions === 0) return cannot("missing_before");
  if (after.impressions < s.minImpressions) return cannot("too_few_impressions");
  if (controls.length < s.minControls) return cannot("too_few_controls");
  if (new Set(controls).size < 2) return cannot("flat_controls");

  const share = positionAmong(controls, delta);
  return { ...base, share, outcome: classify(share, delta, s), reason: null };
}

/**
 * Judge every touched page of one site.
 * before / after: Map<url, { impressions, position }>
 * touched:  URLs to judge
 * excluded: URLs that changed for another reason; neither judged nor compared with
 */
export function judgeSite({ before, after, touched, excluded = [] }, overrides = {}) {
  const s = checkSettings({ ...DEFAULTS, ...overrides });
  const notControl = new Set([...touched, ...excluded]);

  const controls = [];
  for (const [url, row] of after) {
    if (notControl.has(url) || row.impressions < s.controlMinImpressions) continue;
    const delta = deltaOf(before.get(url), row);
    if (delta !== null) controls.push(delta);
  }
  controls.sort((a, b) => a - b);

  const pages = [...new Set(touched)].map((url) => ({
    url,
    ...judgePage({ before: before.get(url), after: after.get(url), controls }, s),
  }));

  // How often the same rule fires on pages nobody touched. This is the noise floor.
  const usable = controls.length >= s.minControls && new Set(controls).size >= 2;
  const noise = usable
    ? controls.reduce(
        (n, d) => {
          const o = classify(positionAmong(controls, d), d, s);
          if (o !== "unchanged") n[o]++;
          return n;
        },
        { improved: 0, worsened: 0 },
      )
    : null;

  return { pages, controls: { count: controls.length, median: median(controls), noise }, settings: s };
}

function median(sorted) {
  if (sorted.length === 0) return null;
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
