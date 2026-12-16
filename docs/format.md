# SeamLint SVG v1

[Two-panel example](../examples/two-panels.svg) · [Boxy Tee](../examples/boxy-tee.svg) · [TypeScript types](../src/core/index.ts)

Start with the two panels. In size M both vertical stitch lines are 280 mm. Their notches sit at 108 and 100 mm, so the intervals differ by +8 and −8 mm. Import the file and look for one error and four passing checks. Change 108 to 100 and run again for five passes.

For supported JSON imports, see [the JSON audit](garments.md). For direct FreeSewing imports, see the [supported designs and limits](freesewing.md). These have a dedicated importer. The rest of this page describes the editable SeamLint format.

## Geometry

Use the **stitch line**, excluding seam allowances. One user unit is one millimetre. Use the exact root attributes `width="420mm" height="320mm" viewBox="0 0 420 320"` for a 420 × 320 mm page. Replace the numbers consistently for your page. Export flat geometry without transforms or CSS. An import is limited to 2,000,000 bytes.

1. Put a single `<metadata id="seamlint">` element first. Its text is JSON, with XML escaping where needed.
2. Add one direct child `<path data-piece="A" data-index="0" d="…"/>` for every piece and size. The index starts at zero in the order listed in `sizes`. Use a unique piece/index pair. Stroke colors are for external viewers. SeamLint recolors layers by size.
3. Use absolute `M`, then explicit `L`, `Q` or `C` commands and a final `Z`. Keep one closed contour per path, decimal coordinates, at most 256 segments and 12,000 characters per path. Split adjacent coordinates with spaces. Flatten groups, transforms and arcs beforehand. Keep segment order consistent across sizes.
4. Download a copy from the file menu after importing. Only the annotated paths and metadata are preserved. Editing an SVG in a drawing program may strip metadata or reorder path segments. Recheck the associations after editing.

## Metadata

| Field             | Meaning                                                                                                                                                                                                                                                               |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `width`, `height` | Page dimensions from 1 to 100,000 mm                                                                                                                                                                                                                                  |
| `sizes`           | 1–8 unique labels in grading order                                                                                                                                                                                                                                    |
| `pieces`          | 1–32 objects with an ASCII `id` (letter followed by up to 7 letters, digits, underscores or hyphens), `name`, `note` and label position `label: {x, y}`. Optional `grain` takes two points. `fold: true` displays a vertical fold guide at the starting x coordinate. |
| `seams`           | 1–128 named comparisons. Each includes `name`, `a`, `b` and `ease`. Add `marks` or `grade` to enable extra rules.                                                                                                                                                     |

An edge like `{"piece":"B","start":3,"count":1,"reverse":true}` selects the fourth drawn segment of B and traverses it backwards. M does not count. Z closes the contour and can be selected. Count contiguous segments in path order before reversing the entire selected edge. Orient both edges from the same sewing landmark.

- **range** on a span optionally selects a normalized arclength interval before reversal, e.g. `[0.2, 0.7]` takes the middle 50% starting one fifth of the way along the specified segments. Require 0 ≤ start < end ≤ 1.
- **allowEase** on a seam records explicit permission for unequal lengths. Until **easeConfirmed** is true, non-grading failures show as review warnings. The raw status and signed measurements remain in `results`. The interface and exported `findings` use `severity(finding)` to apply the review rule.
- **marks** contains one object per size. Each object has paired arrays `a` and `b` of cumulative distances along the respective oriented edges. Start and end are implicit. Use strictly increasing positive distances inside each edge, with the same count on both sides.
- **ease** lists intended A minus B for each interval, shared across sizes. Use `[0]` for equal edges without notches. If B must be 2 mm longer in each of two sections, use `[-2, -2]`. The sum is the intended total difference.
- **grade** lists expected changes in the length of B from each size to the next. For S, M, L with expected increases of 5 and 7 mm, use `[5, 7]`. Omit this field if no grading schedule is known.

## Assembled edges (SeamLint 1.1)

An edge can have an optional `join` array of up to seven additional spans. Each uses the same piece, start, count and optional reverse fields. Nesting is unsupported. Distances and notches accumulate in sewing order, ignoring gaps on the canvas. For example, the following edge walks the two curves of the Teagan front armhole, then both back curves in reverse.

```json
{
  "piece": "A",
  "start": 2,
  "count": 2,
  "join": [{ "piece": "B", "start": 2, "count": 2, "reverse": true }]
}
```

The optional top-level `source` string identifies inspection extracts. Keep the original artwork. An export only includes measured geometry.

## Reporting

The engine computes arc lengths with svg-path-properties. It reports full length, notch balance, and optionally the B-side grading step. Every check uses `delta = a - b - expected`. A grading result uses current and previous B lengths in the two measurement fields. The JSON index `interval` is zero-based, or −1 for a whole edge. The UI counts from 1. Classification uses absolute residuals rounded to six decimal places to suppress numerical noise. Display values round to tenths of a millimetre, with hundredths for grouped details and notch offsets. Defaults are 2 mm for warnings and 5 mm for errors, inclusive.

The JSON report includes the comparison definitions, the seam index for each result and `flaggedSeamSizes`, which counts each affected seam and size once even if both rules flag it.

The `results` array keeps every check. Each balance reading includes `segments` with all signed interval residuals and `offsets` with the cumulative residual at each internal notch after planned ease. Each entry contains `delta` and `status`. One balance check covers both. The largest absolute interval residual wins (first on ties) unless a larger absolute offset reaches the warning threshold. In that case the reading sets `cumulative: true`, `interval` identifies the zero-based internal notch and `a`, `b` and `expected` run from the start to that notch.

`rawFlagCount` counts failed checks. The `findings` array lists the seam index, size, severity and contributing rules for each displayed issue. A failed total and a failed final interval share one finding only when they have the same sign, every earlier segment passes and all internal offsets pass. Severity follows the larger absolute residual. Grade checks stay separate. The core exports `findings(inspect(pattern))` for a single pattern, with the interval as the primary reading, the optional full reading in `combined` and `strongest(finding)` for the larger raw deviation.

A pass validates the supplied relationships only. Errors within a single unmarked interval can still cancel. Add registration marks where local matching matters. The sample neckband check compares its long edges. It does not predict stretch or neck fit.
