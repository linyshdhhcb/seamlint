# SeamLint

**Find sewing errors that a tape measure can miss.** Two side seams can both measure 260 mm, yet their notches can be 8.4 mm apart when sewn. SeamLint checks stitch lines between landmarks and across sizes, directly in your browser.

[Open SeamLint](https://linyshdhhcb.github.io/seamlint/) · [Guided example](https://linyshdhhcb.github.io/seamlint/#learn) · [Workspace](https://linyshdhhcb.github.io/seamlint/#workspace) · [简体中文](README.zh-CN.md) · [SVG format](docs/format.md) · [CI](https://github.com/linyshdhhcb/seamlint/actions/workflows/check.yml)

![Side-by-side T-shirt panels showing a notch offset of 8.4 mm](docs/start.png)

## Try it in a minute

1. Start with **Try the guided example**. See why two edges of equal length can have misaligned marks. Move the front notch to 124 mm and check both intervals. The exercise only changes a practice copy.
2. Open **Boxy tee** on the home page. The first result explains the 8.4 mm mismatch. Choose **Isolate pieces and sizes** to hide unrelated layers. Use the SeamLint logo to return home. You can resume the current workspace in the same tab until you replace the file or reload.
3. Open the file menu and load the clean reference. In **Test lab**, inject a random fault or run a reproducible benchmark. In **Check settings**, change the warning and error thresholds and rerun.
4. Import the [two-panel example](examples/two-panels.svg). Change `108` to `100` in a copy, then import again. All five checks should pass. Download the current SVG from the file menu or export a text summary or JSON report from the results panel. For a recheck, open the original pattern or saved SVG. Workspace reports omit the geometry.

### Check your own pattern

**Vector PDF** — Choose **Import pattern** and select a PDF up to 25 MB. Verify the test square. For a tiled pattern, choose **Auto-join pages** (2–100 pages). Review excluded pages and the size layer, then pick two blue stitching lines or confirm a suggested pair in orange. Choose **Check lengths**. You can also select across individual pages. The joined view recovers closed contours shared by overlapping or adjacent vector tiles. For matching V notches, choose a stopping mark or walk all linked sections. Confirm any dart closure against the instructions. Compare compatible size layers and review the highlighted geometry. [Four publisher examples](docs/field-check.md) show how sewing order changes the measurements. See [PDF basics](docs/pdf.md) and [tiled examples and measurements](docs/pdf-tiles.md).

**Scanned or image-based PDF** — Open the pattern page to trace closed outlines on the original image. For tiled artwork, try **Auto-join pages**. Check the alignment, use **PDF scale** to calibrate against a known length, and confirm both endpoints before comparing. [Scan tests and limits](docs/pdf-scans.md) explain when to remeasure.

1. For paper or unclear scans, choose **Enter lengths by hand**. Print at actual size and verify the test square. Choose cm or mm. Measure along the stitching lines from matching ends. Start a new row at each notch, measuring only the next section. Leave ease at zero for equal edges.
2. Try two sections in cm. Enter A 12.6 and B 12, then A 17.4 and B 18. Both edges total 30 cm, yet the notches are 6 mm apart. Remeasure and check the design before adjusting. The [skirt fixture](tests/fixtures/skirt.svg) uses the same measurements.
3. Save a TXT summary to read or a manual JSON sheet to edit later. Import that sheet on the start page to recalculate with current limits. Reloading clears unsaved entries.

Already have a pattern? Drop a supported SVG or JSON file onto the page. Check results appear automatically. Bookmark the [workspace](https://linyshdhhcb.github.io/seamlint/#workspace) to skip the start page.

![Pattern inspection with measurements and next steps](docs/workspace.png)

Use **V** to select, **H** to pan and **0** to fit. Drag the background or zoom with the wheel. The zoom percentage is relative to fit. English and simplified Chinese, light and dark modes, and narrow-screen drawers are included.

## What it checks

| Rule          | Measurement                                                                    |
| ------------- | ------------------------------------------------------------------------------ |
| Seam length   | Signed difference of two oriented stitch lines minus planned ease              |
| Notch balance | Checks each interval and the distance from the start to each notch, after ease |
| Grading step  | Change in the second edge from the previous size minus its declared increment  |

The default warning threshold is 2 mm and the error threshold is 5 mm. Both are inclusive. Choose tolerances appropriate to your fabric and construction.

For example, compare four 50 mm sections with 51.5, 51.5, 48.5 and 48.5 mm. Both edges total 200 mm. Each section differs by only 1.5 mm, but the second notch is 3 mm out. Enter one row per section or supply matching notches in an annotated SVG to catch this.

**Input scope.** In addition to measuring PDF lines, SeamLint reads [annotated SVG](docs/format.md), selected FreeSewing exports and [supported JSON templates](docs/garments.md) with explicit stitch pairs. It has no AI inference or DXF importer. A defect can cancel inside an unmarked interval. The tool cannot certify fit, infer fabric behavior or replace a test sew. The examples are inspection fixtures, unsuitable as production patterns.

**Privacy.** The site is static. Files and measurements stay in memory on your device. Language and theme preferences use browser storage. There is no account, API key, analytics or upload service.

## Open-source pattern checks

Open **Import pattern** for Garment Pattern Generator, GarmentCode or FoldCraft JSON. Four examples in the file menu run offline. The [JSON audit](docs/garments.md) covers 29 garment files with 376 declared pairs, plus four geometry controls. In 824 targeted edits, all classifications matched independent geometric references. The 37 baseline flags still need construction context, particularly around waistbands. These files include research templates and simulation examples.

Open the file menu for Aaron, Teagan, Sven, Penelope and Hugo. SeamLint also reads corresponding **FreeSewing 4.10.2** SVG exports with the tested default geometry. It traces selected seams, including a sleeve cap paired to multiple pieces. Set intended ease per interval in Check settings.

The [audit of 50 drafts](docs/freesewing.md) recorded 190 checks. Twenty Hugo raglan pairs exceeded the default threshold with zero planned ease. [Independent integration and solver experiments](docs/hugo.md#findings) confirmed the differences. SeamLint groups 40 flags into 20 findings and shows the offset at each notch. Confirm intended ease before altering a pattern. All 50 controlled side edits and 30 notch shifts were detected. See the [measurement CSV](docs/freesewing.csv) for individual results.

## Reproduce the benchmark

Run **Test lab → Run benchmark** or `npm test`. With seed 42 the generator produces 30 clean and 90 single-fault Boxy Tee patterns. Each yields 39 checks. A detection must match the rule, seam and size. Both warning and error count as detected.

| True positives | False positives | False negatives | True negatives |
| -------------: | --------------: | --------------: | -------------: |
|             90 |               0 |               0 |          4,590 |

The injected changes are 3–12 mm in magnitude. They shift a notch, move a shoulder endpoint or change the final grading step. These numbers cover a controlled synthetic fixture at default tolerances. They do not estimate accuracy on commercial patterns. Contributions with independently drafted, redistributable cases are welcome.

## Develop

Use Node.js 24 and npm. From a fresh clone run

```sh
npm ci
npm run dev
```

| Command            | Purpose                                                                              |
| ------------------ | ------------------------------------------------------------------------------------ |
| `npm run check`    | Check formatting, run Vitest, type-check, build the app and emit the standalone core |
| `npm run build`    | Build the site in `dist/` and a single offline file at `work/SeamLint.html`          |
| `npm run test:e2e` | Exercise the production build in Chromium after `npm run build`                      |
| `npm run format`   | Apply Prettier                                                                       |
| `npm run preview`  | Serve the static build locally                                                       |

Install the browser once with `npx playwright install chromium`. On Windows the tests default to installed Chrome. Set `BUNDLED_CHROMIUM=1` to use Playwright's browsers there. For a cross-browser run, install Firefox and WebKit with `npx playwright install firefox webkit` and run `npm run test:e2e -- --browser all --workers=2`. GitHub Actions tests Chromium, Firefox and WebKit on pull requests and before deploying main to Pages.

### Use the engine without React

`npm run build:core` emits ESM and declarations to `lib/`. The only runtime dependency of the core is `svg-path-properties`. Use the [Pattern type](src/core/index.ts) for trusted inputs. The browser adapter validates untrusted SVG separately.

```js
import { inspect, findings } from './lib/index.js'

const readings = inspect(pattern, { warning: 2, error: 5 })
const issues = findings(readings)
```

## Contribute

Open an issue or a pull request with a minimal fixture, the expected measurements in millimetres and a regression test. Only share patterns you have permission to redistribute. Keep the geometry engine independent of UI and network APIs.

[MIT](LICENSE) · [Third-party notices](public/THIRD_PARTY_NOTICES.txt)
