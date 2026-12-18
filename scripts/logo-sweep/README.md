# Logo sweep

How brand logos and logomarks are found on Wikimedia Commons, reviewed by hand, and added to the site.

## The review page

Candidates are reviewed on a private claude.ai artifact:

**https://claude.ai/artifact/CEFiQvvatNQgVue29rh9f4** (Watch Pocket Logo Review, owned by Sam)

It lists, per brand, candidate files from Commons with their license, source, a confidence score and the
reason for it. Each candidate can be marked as the brand's **Logo** (the full mark as the brand shows it),
its **Logomark** (the symbol alone), or a logo to **Crop a logomark from**, or it can be **Rejected**. A brand
can also be marked **None of these**, or **I don't know**, which asks Claude to research it further.

The page has two sections: brands with no logo (the logo sweep), and brands that already have a logo and want
a logomark (the logomark sweep, which offers each brand's current logo as a candidate to crop from).

### Where the choices are kept

Choices save as they are made, in the artifact's database, collection `decisions`, one document per brand,
keyed by brand id (the YAML file name). A document holds any of:

| Field | Meaning |
|---|---|
| `logo` | Commons file title (`File:…`) to use as the brand's full logo |
| `logomark` | File title to use as its logomark, or `Current logo (<file>)` for the logo it already has |
| `cropMarkFrom` | File title of a logo to crop the logomark out of |
| `rejected` | List of file titles rejected for this brand |
| `skipped` | `true`: none of the candidates is right |
| `unsure` | `true`: Claude should research this brand |
| `askAgain` | `true`: asked again after Claude's first research notes |
| `choice` | Early format, before logomarks: a file title used as the logo, or `null` for skipped |

Claude reads them with the `ArtifactData` tool (`action: "list"`, `collection: "decisions"`, the URL above).

### Researching a brand

For a brand marked `unsure` (or `askAgain`), Claude looks it up on Wikidata (its logo and "small logo or icon"
properties and its Commons category) and searches Commons, checks each file's license, description and
categories (which is how files for a namesake, such as a bus company or a dairy, are caught), and looks at
them. It then writes a `research` note on the brand in `candidates.json` saying which file to use and why, and
puts its candidates first, marked "Claude research", each with a confidence and reason. A brand with a note
goes back to "To review" on the page; asking again sets `askAgain`.

### The page's data

The page's working files are not kept in the repo: `candidates.json` and the `thumbs/` folder live on the
artifact. To change them, read them back with the Artifact tool (`action: "read"`, the URL above, `path:
"candidates.json"`), edit, and republish with `review.html` as the page and the files under `files`. Brand ids in
`candidates.json` match the YAML file names; each brand has `kind` (`logo` or `mark`), its Wikidata match, and
its candidates.

## Rules for logo files

- Only public domain, CC0, CC BY or CC BY-SA. CC BY and CC BY-SA need `author` and `licenseUrl` in the credit.
- Trimming empty margins, resizing, fixing an SVG's viewBox, and cropping a symbol out of its own lockup are
  fine. Recoloring or redrawing a mark is not.
- Each file's origin goes in `logoCredit` or `logomarkCredit` (`source` is the Commons file page).

## Logos from brands' own sites

Where Commons has none, a logo may come from the brand's own website, credited `license: © <Brand>` with `source`
the page it was on.

- `find-site-logos.mjs`: the header logo of each brand with a website and no logo. `apply-site-logos.mjs` adds the
  approved picks (`--from` takes another search's results).
- `find-dark-logos.mjs`: for logos drawn in white, the brand's own dark version on the same site;
  `apply-dark-logos.mjs` swaps it in and keeps the white one as `logoOnDark`. With `--any`, every logo on the given
  sites, whatever its color.
- `cut-logomarks.mjs`: cuts the symbol out of a logo, found automatically or from a box set by hand.

**Sites that refuse a script** (a 403, a bot check, a page that never loads): run `find-site-logos.mjs --headed
<ids>`, which opens them one at a time in a visible window of the installed Chrome, with Sam there to click through
any check. Claude in Chrome, in Sam's own browser, also works. Don't use proxies or CAPTCHA solvers, and don't keep
retrying a site that refuses.

## The scripts

They run outside the repo build and only read the brand files.

- `find-logos.mjs <brands dir> <out.json>`: for brands with no logo, finds the brand's Wikidata item (from a
  cited Wikidata or Wikipedia link, else a name search limited to watch, jewelry and fashion descriptions),
  takes its logo property (P154), and searches Commons for files named for the brand plus generic words only.
  Keeps freely licensed images.
- `find-marks.mjs <brands dir> <out.json>`: the same for brands that have a logo, also taking Wikidata's
  "small logo or icon" (P8972) and searching for symbol, emblem and logomark files.
- `embed-thumbs.mjs <in.json> <out.json>`: fetches each candidate's 320px Commons thumbnail. Commons refuses
  thumbnail widths outside its standard set, so use the width the API returns.
- `score.py <repo> <review data> <marks.json> <review dir>`: scores each candidate's confidence (Wikidata-backed
  and named for the brand is high; found only by a common-word file name, or looking like a photograph, is
  low) and merges both sweeps into the review page's `candidates.json`.
- `review.html`: the review page itself. It is published with `candidates.json` and a `thumbs/` folder of
  thumbnails beside it, and declares the `db` capability for the choices.

Publishing limits met along the way: at most 255 files per publish and 511 per version, so small thumbnails
are inlined into `candidates.json` as data URIs; SVG files with a DOCTYPE declaration are refused, so the
review copies have it removed (the site's own files keep theirs).
