# FreeSewing field test · SeamLint 1.2

[Open the app](https://linyshdhhcb.github.io/seamlint/) · [190 measurements in CSV](freesewing.csv) · [Example SVGs](../examples/freesewing) · [中文摘要](../README.zh-CN.md#开源纸样实测)

Open the file menu and select **Hugo** to inspect the raglan seams. Open **Teagan → Passed → Interval length** to see how one sleeve cap matches both bodice pieces. The example files are inspection excerpts. Use the [upstream editor](https://freesewing.eu/editor/) to draft garments for cutting.

## What was measured

We ran the published [FreeSewing](https://codeberg.org/freesewing/freesewing) 4.10.2 designs on the ten adult model presets indicated below with default design options and a 10 mm seam allowance. The importer reads the stitch lines, excluding that allowance. These are parameterized drafts from real open-source designs. They are not independently fitted garments, manually labeled defects or ten grades of a production nest. No grading result is inferred from the model numbers.

Each link goes to the relevant sewing instructions. Counts cover ten drafts per row. The largest residual includes interval checks.

| Design                                                                | Compared edges                                                   | Checks | Flagged | Max absolute residual |
| --------------------------------------------------------------------- | ---------------------------------------------------------------- | -----: | ------: | --------------------: |
| [Aaron](https://freesewing.eu/docs/designs/aaron/instructions/)       | Sides and shoulders                                              |     20 |       0 |               0.00 mm |
| [Teagan](https://freesewing.eu/docs/designs/teagan/instructions/)     | Sides, shoulders, sleeve seam, assembled armhole and its notches |     50 |       0 |               1.74 mm |
| [Sven](https://freesewing.eu/docs/designs/sven/instructions/)         | Same set, with three curves per armhole half                     |     50 |       0 |               1.86 mm |
| [Hugo](https://freesewing.eu/docs/designs/hugo/instructions/)         | Sides, sleeve seam, front and back raglan lengths and notches    |     60 |      40 |               6.16 mm |
| [Penelope](https://freesewing.eu/docs/designs/penelope/instructions/) | Side from hem fold to waist, excluding vent and hem turn-up      |     10 |       0 |               1.40 mm |

**[Detailed Hugo investigation](hugo.md#findings).** The interface groups the 40 flags into 14 warnings and 6 errors. The CSV preserves individual readings. At 2 mm warning and 5 mm error thresholds, 150 checks passed, 28 warned and 12 reached the error threshold. All 40 flags came from 20 seam pairs. Each pair triggered both length and interval rules. On the sleeve the front raglan was 2.10–4.06 mm longer and the back was 4.58–6.16 mm longer. The worst interval was always the second, from the notch towards the underarm. For Hugo38 the back lengths were 342.89 and 348.27 mm. The matching marks are the single front notch and double back notch. The shoulder marker belongs to a different segment.

**Interpretation.** FreeSewing SVG does not declare how much ease the designer intended per interval. The test uses zero planned difference for all pairs. In particular Sven's instructions discuss sleeve ease. Confirm construction intent before changing any pattern. Use **Check settings → Planned ease by interval** for a documented difference, with the first side minus the second in mm. This test cannot estimate false positives, accuracy on all patterns, or whether the garment fits.

## Independent checks and fault controls

- Chromium's native SVG length API recomputed 150 whole-edge differences on the original coordinates. The maximum disagreement with the checker was below 0.001 mm on our run. Both calculations use the same chosen seam associations. This comparison checks the geometry, not the designer's intent. The CSV leaves the browser column empty for local intervals.
- On 50 separate copies we moved the front side seam's hem endpoint down by 9 mm. All 50 became side seam errors. Other checks retained their previous deviations.
- On 20 additional Teagan and Sven copies we moved the first front notch 8 mm along the curve using the browser's own path API. All 20 triggered the interval rule while the total lengths remained identical. - On 10 Hugo copies we shifted the front notch by 8 mm. All 10 produced a separate interval finding alongside the original front length finding. The back stayed grouped. The 80 controls test sensitivity at these specific magnitudes only.

## Import boundaries

The adapter accepts single drafts with the tested FreeSewing 4.10.2 IDs, millimetre scale, piece groups and command sequences. It permits layout translations, repositions the pieces and mirrors the back for comparison. Notches are projected onto the oriented seam, with a maximum off-path distance of 0.25 mm. Ambiguous or missing markers and unsupported profiles fail import. The adapter does not infer custom options from the artwork. Other versions, altered geometry, themed exports, combined sizes or web editor exports can have different markup.

Only the listed seams are checked. Bindings, waistbands, pockets, hoods and other construction details are out of scope. Saving the inspection SVG exports the selected geometry and rules with a new file suffix. Keep the original for printing and cutting.

## Reproduce

Run `npm ci`, `npm run build` and `npm run test:e2e` with [Playwright installed](../README.md#develop). The test opens each of the 50 saved extracts in the browser, compares the results with the committed CSV and applies the fault controls. The optional `SAVE_AUDIT=1` environment variable refreshes the CSV for manual review.

To rebuild the inputs from upstream, install the pinned drafting tools in a separate directory. These optional developer tools include legacy lodash dependencies. They are excluded from SeamLint dependencies and CI. Use the fixed bundled model inputs only.

```sh
node -e "require('node:fs').mkdirSync('work/real',{recursive:true})"
npm install --prefix work/real --ignore-scripts --save-exact @freesewing/aaron@4.10.2 @freesewing/teagan@4.10.2 @freesewing/sven@4.10.2 @freesewing/hugo@4.10.2 @freesewing/penelope@4.10.2 @freesewing/config@4.10.2 @freesewing/plugin-transform@4.10.2 @freesewing/models@4.10.2
node scripts/capture.mjs
```

Set `FULL_DRAFTS=1` in your environment and rerun `npm run test:e2e`. The suite verifies that the full exports produce the same mapped data as the compact fixtures, then tests the full exports. The script uses `cisMaleAdult32` through `cisMaleAdult50` for the tops and `cisFemaleAdult28` through `cisFemaleAdult46` for Penelope, in steps of two. These are preset identifiers.

## Attribution

Aaron, Teagan, Sven and Hugo by Joost De Cock. Penelope by Wouter Van Wageningen. The [MIT notice](../examples/freesewing/LICENSE) applies to the FreeSewing excerpts in the examples, test fixtures and app. The capture script removes unrelated pieces, branding, definitions, text and most cutting lines. It retains original compared contours and registration coordinates.
