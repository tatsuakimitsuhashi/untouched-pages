# untouched-pages

[日本語](README.ja.md)

Did your rewrite do anything, or did the whole site just move?

This tool takes two Search Console exports and compares each page you rewrote with the pages you did **not** touch.

> "improved" means the page moved up more than the pages you did not touch. It is not proof that the rewrite was the cause.
> When there are too few pages to compare with, the answer is "cannot tell".

No dependencies, no account, no network. Your files stay on your machine. Needs Node.js 20 or later.

## Why

Average position drifts by itself. If a site is rising, almost every rewrite looks like a win when you compare only before and after. The pages you left alone went through the same weeks and the same search updates, so they show what would probably have happened anyway.

## Try it

Download this repository (Code > Download ZIP) or clone it, open a terminal in its folder, and run:

```sh
npm run example
```

```
result           position  rank  impr.  page
improved             -9.2    0%    610  https://example.com/rewritten-winner/
no clear change      -2.8   43%    450  https://example.com/rewritten-just-drift/
worsened             +5.5  100%    260  https://example.com/rewritten-loser/
cannot tell          -7.0     -     35  https://example.com/rewritten-tiny/  (too few impressions)
cannot tell             -     -    140  https://example.com/rewritten-new/  (not in the before file)

Compared with 14 untouched pages (median position change -2.5).
The same rule calls 2 of those 14 untouched pages "improved" and 2 "worsened". That is the noise.
rank: 0% = moved up more than every untouched page, 100% = moved down more. Negative position = moved up.
```

`rewritten-just-drift` moved up 2.8 positions. That looks like a win until you see that the untouched pages moved up 2.5 in the middle. (The example data is made up.)

## Use it with your site

1. Pick two periods of the same length: one that ends before the rewrite, and one that starts after it. 28 days each is a good start. Search Console data arrives a few days late, so wait until the second period is complete.
2. In Search Console, open Performance, set the first period, and export as CSV. Do the same for the second period. Do not use the "Compare" view.
3. Take `Pages.csv` from each download. If your Search Console is in Japanese, the file is called `ページ.csv`; it is read too. Other languages are not supported yet. We have tested with real Japanese exports, but not yet with a real English one: the English column names come from the documentation of other tools. If your file is refused, please open an issue and paste the first line (the column names only).
4. List the pages you rewrote in a text file, one URL per line, exactly as they appear in the export.

```sh
node src/cli.js --before before/Pages.csv --after after/Pages.csv --touched touched.txt
```

If other pages changed in the same weeks (a new template, a redirect, another rewrite), list them with `--exclude`. They are then neither judged nor compared with. Add `--json` for output that other programs can read.

## How a page is judged

| Answer | When |
|:--|:--|
| improved | among the best-moving 15% when placed with the untouched pages, **and** up by at least 1 position |
| worsened | among the worst-moving 15%, **and** down by at least 1 position |
| no clear change | anything else |
| cannot tell | fewer than 100 impressions after the rewrite, fewer than 10 untouched pages, a period with no data, or untouched pages that all moved by the same amount |

An untouched page is used only if it has at least 30 impressions in the second period and appears in both. Every number can be changed; see `--help`. The defaults are working values, not the result of a study, so decide on them before you look at the answers.

## What we saw on our own sites

This tool comes from a script we use on our own sites. We judged 25 past rewrites again with it, on four sites.

- 24 of 25 got the same answer as before. The other page had been edited a second time inside the period, which this tool cannot see.
- 20 of the 25 could be judged. 5 of those 20 (25%) came out as "improved".
- The same rule called about 7% of the untouched pages "improved" and about 15% "worsened".
- Our own list of edits was missing some small ones. On one site we filled the gaps and ran it again: its two results did not change. We have not checked the other sites for gaps.

This is a small sample. Many rewrites were compared with the same untouched pages, so the percentages are not independent. Treat them as a feel for the noise, not as evidence that rewriting works.

## What it cannot do

- **It cannot prove a cause.** You chose which pages to rewrite. Pages are often rewritten just after a bad spell, and pages in a bad spell tend to recover on their own.
- **Some answers are luck.** The output says how many untouched pages the same rule would call "improved". If you judge many pages, expect some false ones.
- **It looks at average position only.** A page that starts to appear for new, harder searches can get a worse average while getting more visitors.
- **It does not know when a page changed again.** If a rewritten page got another edit inside the second period, the answer mixes both edits. Leave such pages out of the list, or pick a shorter period.
- **Exports stop at 1,000 rows.** On a large site the small pages are missing. The tool warns you. Rows with a `#` in the address (links to a part of a page) count towards the 1,000. The tool skips them, because the page itself has its own row. In one real export they were more than half of the rows.
- **You use up your comparison.** Each page you rewrite is one page fewer to compare with. Leave some alone.

## Tests

```sh
npm test
```

## License

MIT

Made by [Tatsuaki Mitsuhashi (三橋竜彰)](https://tatsuakimitsuhashi.com/).
