# SeamLint

**Find sewing errors that a tape measure can miss.** Two side seams can both measure 260 mm, yet their notches can be 8.4 mm apart when sewn. SeamLint checks stitch lines between landmarks and across sizes, directly in your browser.

[Open SeamLint](https://linyshdhhcb.github.io/seamlint/) · [简体中文](README.zh-CN.md) · [SVG format](docs/format.md) · [CI](https://github.com/linyshdhhcb/seamlint/actions/workflows/check.yml)

![SeamLint showing five nested sizes of a tee, an 8.4 mm notch error and zero full-length deviation](docs/workspace.png)

## Try it in a minute

1. Open the demo and click marker **1**. The M front and back measure 132.4 and 124.0 mm to the first notch. The remaining intervals cancel that 8.4 mm difference.
2. Click a size to isolate its contours. Select an issue to reveal the relevant layers. Hiding layers changes the view only.
3. Open the file menu and load the clean reference. In **Test lab**, inject a random fault or run a reproducible benchmark. In **Check settings**, change the warning and error thresholds and rerun.
4. Import the [two-panel example](examples/two-panels.svg). Change `108` to `100` in a copy, then import again. All five checks should pass. Download the current SVG from the file menu or export a JSON report from the results panel.

Use **V** to select, **H** to pan and **0** to fit. Drag the background or zoom with the wheel. The zoom percentage is relative to fit. English and simplified Chinese, light and dark modes, and narrow-screen drawers are included.

## What it checks

| Rule            | Measurement                                                                    |
| --------------- | ------------------------------------------------------------------------------ |
| Seam length     | Signed difference of two oriented stitch lines minus planned ease              |
| Interval length | Largest absolute interval mismatch after per-interval ease, retaining the sign |
| Grading step    | Change in the second edge from the previous size minus its declared increment  |

The default warning threshold is 2 mm and the error threshold is 5 mm. Both are inclusive. Choose tolerances appropriate to your fabric and construction.

**Input scope.** SeamLint reads [annotated SVG](docs/format.md), selected FreeSewing exports and [supported JSON templates](docs/garments.md) with explicit stitch pairs. It has no AI inference, PDF or DXF importer. A defect can cancel inside an unmarked interval. The tool cannot certify fit, infer fabric behavior or replace a test sew. The examples are inspection fixtures, unsuitable as production patterns.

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
| `npm run test:e2e` | Exercise the production build in Chromium after `npm run build`                      |
| `npm run format`   | Apply Prettier                                                                       |
| `npm run preview`  | Serve the static build locally                                                       |

Install the browser once with `npx playwright install chromium`. On Windows the tests default to installed Chrome. Set `BUNDLED_CHROMIUM=1` to use Playwright's Chromium there too. GitHub Actions checks pull requests and deploys successful main builds to Pages.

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
