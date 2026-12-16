# Beyond FreeSewing · JSON pattern audit

[中文摘要](#中文摘要) · [Raw references](garments.csv) · [Pinned inputs and hashes](../scripts/garments.json) · [Examples](../examples/garments) · [Open SeamLint](https://linyshdhhcb.github.io/seamlint/)

## 中文摘要

本轮使用 3 个 MIT 开源项目发布的 29 份服装文件和 4 份专项测试文件。前两个项目来自同一研究团队，包含同版不同姿势和无袖等变体。FoldCraft 的两份服装为工程样例。它们均为数字版型，没有经过本项目的实物试缝。所有 33 份原始 JSON 均通过浏览器导入及 SVG 检查副本重读。

- 29 份服装文件共 376 组拼缝。按零预设吃势，339 组通过，5 组警告，32 组达到错误阈值。37 组超限集中在 7 份文件中，16 组涉及腰头。请先核对抽褶、弹性或设计吃势，再决定是否修改纸样。
- 在前两组数据上用独立 Python 算法复算 364 组缝长，再做 728 次端点改动。另在 FoldCraft 12 组明确不允许吃势的等长缝上做 96 次临界值测试。824 次改动中，457 次应超限、367 次应通过，检测结果与参考值全部一致。每次只计被指定的目标缝。
- 这项结果衡量几何计算及阈值判定的一致性。普通 PDF、DXF、无拼缝标注的图形和真实成衣缺陷率均未验证。无设计者确认的超限不能当作已知制版错误。

点击文件名，选择 **GarmentCode 铅笔连衣裙** 查看 11 组超限。缝边名中的方括号表示源文件里从 0 开始的边序号。选择 **FoldCraft 连衣裙** 可查看 4 组等长缝。导出的 SVG 是检查副本，请保留原始文件。

## Corpus and baseline

All files come from the projects' own repositories. We used the geometry as stored, without sampling random parameters or fitting it to a new body. All 33 full inputs were opened in Chromium and compared with the reduced regression fixtures. A saved inspection SVG was reloaded for each. The table counts only the 29 garment files, one full-length comparison per declared pair, at 2 mm warning and 5 mm error thresholds.

| MIT source at tested revision                                                                                                                                      | Files | Pairs | Pass | Warning | Error |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----: | ----: | ---: | ------: | ----: |
| [Garment Pattern Generator](https://github.com/maria-korosteleva/Garment-Pattern-Generator/tree/6b44100aeee3105709e434364b1a90bd1dea006e/data_generation/Patterns) |    23 |   254 |  230 |       4 |    20 |
| [GarmentCode](https://github.com/maria-korosteleva/GarmentCode/tree/d449629979028123a5c4dc9e732a2ec19b7fce31/assets/Patterns)                                      |     4 |   110 |   97 |       1 |    12 |
| [FoldCraft T-shirt and dress](https://github.com/NicTanghe/FoldCraft/tree/fcd319ad0814045b8454405ccd9299c1bb8b9462/examples/templates)                             |     2 |    12 |   12 |       0 |     0 |
| Total                                                                                                                                                              |    29 |   376 |  339 |       5 |    32 |

The first two collections share authorship and a related schema. Counts include variations such as two poses of the same trousers. FoldCraft contributes engineering examples. None of these counts establish performance on independently fitted production garments.

Of 37 flags across seven files, 16 involve waistbands in four templates. For example, the skirt edge in `skirt_waistband` measures 666.67 mm against a 300 mm band. A gathered skirt can intentionally have unequal edges. The remaining flags are eight segment differences on the four-panel skirt, eleven on the pencil dress and two on the jumpsuit. The checker keeps zero as the initial expected difference. No garment-specific exemptions or inferred ease values were added.

## What the accuracy numbers measure

The [reference script](../scripts/garments.py) works in the source coordinate frame. It measures straight lines by distance, Bézier segments by Simpson integration of speed in the local complex plane and circular arcs by radius times angle. It uses neither the application's SVG conversion nor its length library. Both implementations use the published stitch pairs. The [CSV](garments.csv) records source panel and edge IDs, both lengths, A minus B and the recomputed differences after edits. IDs are zero-based.

For each of 364 pairs we moved A's end vertex outward along its chord by 1 mm and 8 mm in separate copies. We recomputed **both** lengths, including shared vertices. Among 316 initially matched pairs within 0.5 mm, ten of the 8 mm moves still stayed below 2 mm. These were same-panel seams where moving the shared tip changed both lengths. On the 364 original comparisons the maximum disagreement in either length or the difference was below 0.00003 mm. On edited differences it was below 0.00005 mm in our run.

FoldCraft supplies twelve equal, straight, no-ease pairs. We moved the first edge endpoint by ±1.99, ±2, ±4.99 and ±5 mm on each pair. The test leaves a margin around the drawing, checks the sign and tests the inclusive boundaries. Each edit scores only its targeted stitch. Changes to neighboring stitches are outside the score.

| Controlled observations | Expected flags | Expected passes | False flags | Missed flags |
| ----------------------- | -------------: | --------------: | ----------: | -----------: |
| 728 endpoint changes    |            385 |             343 |           0 |            0 |
| 96 boundary changes     |             72 |              24 |           0 |            0 |
| Total                   |            457 |             367 |           0 |            0 |

All 824 three-way classifications agreed with the reference. These observations reuse related templates and include already unequal seams. They test geometry under an assumed target. No independent tailoring labels are available for the 37 baseline flags.

Four additional FoldCraft controls cover two rectangles, permitted local ease, curved panels and a partial chain. A 600 mm seam with notch fractions 0.4 and 0.6 has equal totals and opposing interval differences of 120 mm. The file permits easing. SeamLint shows a review warning until the target is confirmed. Entering the corresponding signed interval targets of −120 and +120 mm clears the warning. The trimmed two-curve chain measures 704.629 mm per side.

## Import limits

- [GPG specification](https://github.com/maria-korosteleva/Garment-Pattern-Generator/blob/6b44100aeee3105709e434364b1a90bd1dea006e/docs/template_spec_with_comments.json) and [GarmentCode curve conventions](https://github.com/maria-korosteleva/GarmentCode/blob/d449629979028123a5c4dc9e732a2ec19b7fce31/pygarment/pattern/core.py) require explicit units, coordinates, closed panel loops and two edge references per stitch in our importer. It handles straight, quadratic, cubic and circular edges. Circular arcs use cubic pieces of at most 30 degrees each. The source edge ID still selects the whole arc. The reference corpus uses relative controls. Parametric edits, 3D placement and grading are outside the import.
- [FoldCraft v1/v2](https://github.com/NicTanghe/FoldCraft/blob/fcd319ad0814045b8454405ccd9299c1bb8b9462/docs/template-format.md) supports rectangles and single-outline polygons, cubic controls, arclength ranges, ordered chains up to eight spans per side, reversal and paired notch fractions. The importer measures authored curves before mesh sampling. Holes and overlapping reuse of an edge range are rejected. Material simulation and draping are outside the check.
- Use the **Import pattern** button. Limit 2 MB, one draft, 32 panels, 128 edges per panel, 128 stitches and 63 internal marks per seam. Results use millimetres and the [SeamLint format](format.md) for inspection copies. Keep the original design for editing and manufacturing.

## Reproduction

Run `npm ci`, `npm run check` and `npm run test:e2e` with Chromium installed. CI uses the saved geometry without contacting pattern repositories. To verify the full sources, run `python scripts/garments.py` with Python 3.10+ from the repository root. It checks SHA-256 digests, refreshes the CSV, samples and fixtures, and caches originals under `work/`. Set `FULL_GARMENTS=1` and rerun `npm run test:e2e`. Use `npx vitest run tests/garments.test.ts --reporter=verbose` for numeric maxima.

The GPG and GarmentCode extracts omit parameter metadata and panel placement. FoldCraft examples retain the template data. [MIT notices](../examples/garments/LICENSE) credit Maria Korosteleva and erythrofr and ClothCraft contributors.
