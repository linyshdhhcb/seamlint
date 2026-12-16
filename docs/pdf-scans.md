# Checking scanned and image-based patterns

[Open SeamLint](https://linyshdhhcb.github.io/seamlint/) · [中文说明](../README.zh-CN.md) · [Vector PDF tests](pdf-tiles.md)

### First check

1. Import a PDF up to 25 MB. Choose a full-size pattern page. On image pages, SeamLint tries to trace closed shapes locally. A mixed page can offer a switch back to vector lines. Use the page selector to skip instructions or reduced layout diagrams.
2. For a tiled PDF choose **Auto-join pages**. Check the original page numbers, excluded pages and the lines crossing each boundary. Turn off **Show detected lines** to inspect the underlying image. Keep the original PDF for printing.
3. Confirm a known dimension. Select a test-square side as A, expand **PDF scale**, enter its stated length in millimetres and choose **Calibrate**. This applies one factor to the entire file. Check both axes and more than one page. If the scales disagree, stop and remeasure on paper.
4. Select two blue stitching lines, confirm the scale and endpoints, then choose **Check lengths**. Set the planned ease on the comparison sheet. Check the instructions for seam allowance and fold lines. The program cannot determine which edges must be sewn together from pixels alone.
5. Treat results as estimates. The scan warning stays with text reports and editable JSON sheets, even after renaming or reopening the sheet. A small warning can come from the scan, line width or the chosen endpoints. When the seam is missing, broken, or traced along the cut edge, use **Enter lengths instead**. A single pair checks total length. Compare notch intervals separately.

### What the browser does

- The single-page preview uses up to 2,400 pixels on the longer side. Large image objects over 24 megapixels may be skipped. Layered vector pages retain their layer controls. The tracer estimates paper brightness, filters dense pages, closes small breaks, and looks for enclosed light regions or filled fabric silhouettes. It follows connected boundaries, simplifies pixel steps, removes narrow excursions into marks, and estimates the stroke centre for line drawings. Corners split candidates into runs of at least 12 mm.
- If vector assembly fails, repeated clipped images can be aligned by comparing decoded image fingerprints, physical scales and rectangular clip positions. The composite uses visible page renders. This mode can join up to 100 pages, subject to image bounds and memory.
- For separate images, use consecutive pages of the same size, ordered left to right then top to bottom, or a vertical strip. The matcher handles up to 16 image sheets. Leave distinctive artwork crossing the shared area, with at least 8 mm and at most 32% overlap and no more than 2 mm sideways drift. It compares ink at 3 pixels/mm and checks grayscale agreement for uncertain or half-pixel offsets. A grid requires consistent horizontal and vertical displacements. The first usable run may cover only part of the file.
- A joined image must yield a closed outline spanning pages. It uses up to 14 megapixels at 2–6 pixels/mm. Repetitive marks, missing sheets, margins without overlap, page rotation, perspective, stretch and unrelated scans can prevent a join. Narrow strips, dashed lines, annotations touching a piece and multiple sizes can be missed or misread. Counts include calibration squares, labels and other closed shapes. Check the overlay before using any candidate.

### Publisher files tested in Chrome

These are third-party sources, linked here for local testing. Save each under the indicated name in the ignored `work/` directory. SHA-256 prefixes identify the versions used.

| File                     | Source                                                                                                                                                                 | Observation                                                                                                                                                                                                     |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| bunny.pdf · 288f7f76fea6 | [Floppy Bunny](https://themasquerade.net/2016/12/24/floppy-bunny/) · [PDF](https://themasquerade.net/wp-content/uploads/2016/12/FloppyBunny-pattern-pieces.pdf)        | The author scanned fabric pieces. Page 3 gives one leg. The first ten pages give 17 outlines. Page 11 gives none. The lengthening line splits page 12 into two regions.                                         |
| toys.pdf · 0e2ab4d02a91  | [Easy-to-Sew Toys, 1944](https://whileshenaps.com/easy-to-sew-toys-1944/) · [PDF](https://whileshenaps.com/wp-content/uploads/2014/09/Easy-to-Sew-Toys.compressed.pdf) | A scanned booklet. Six outlines on the horse page (4). No candidates on the eight cover, instruction and photo pages tested (1–3, 5, 7–9, 16).                                                                  |
| sc21.pdf · 184403e36806  | [Chelly Wood doll dress](https://chellywood.com/wp-content/uploads/2025/01/Sindy-Ice-Skater-Dress-A4-Paper-Long-Sleeved-1970s-Dress-with-Mini-Skirt.pdf)               | Mixed image and vector PDF. Five candidate outlines on page 2. The front and back bodice side lines (#3 and #8) measured 40.39 and 40.19 mm before calibration. The selected difference was 0.20 mm.            |
| cape.pdf · 733a16252b8b  | [Simply Sewing issue 9, part 1](https://simplysewingmag.com/wp-content/uploads/2026/04/Simply-Sewing-Patterns-issue-9-part-1-6fb1ed9.pdf)                              | Publisher tiles sharing a raster mask. Pages 2–16 joined in five columns. Visual review found six pieces, one key and one test square. The printed 100 mm reference measured 99.48–99.66 mm before calibration. |
| vest.pdf · 64c1814a9e05  | [Hearty Sol vest](https://heartysol.net/wp-content/uploads/2021/04/Vest-Pattern.pdf)                                                                                   | Separate images with size marks and inconsistent positioning. No verified join. Use the original instructions and measure manually.                                                                             |

### Comparing browsers

The same page can render slightly differently across browsers. On page 2 of sc21.pdf, Chrome 159 measured 40.39 and 40.19 mm. Chromium 160 measured 40.39 and 40.28 mm. Both found five outlines. The 0.09 mm shift is smaller than one preview pixel (about 0.124 mm on this A4 page). The regression test bounds both readings and their difference to within one pixel of the reference and checks the arithmetic separately. This measures repeatability on this example. It cannot establish physical accuracy.

### Controlled retiling

For each of three originals we generated two new PDFs from one page at 6 pixels/mm. One has a pair of independently encoded crops with 1 mm vertical displacement. The other has four crops in a 2×2 grid. Both have approximately 30 mm overlap. These test registration against known positions. They do not reproduce the stretch or changing lighting of a second pass through a scanner.

| Original page      | Original / two tiles / four tiles, outlines | Largest absolute perimeter change, two tiles | Four tiles |
| ------------------ | ------------------------------------------- | -------------------------------------------: | ---------: |
| Horse, page 4      | 6 / 6 / 6                                   |                                      2.41 mm |    2.50 mm |
| Rabbit leg, page 3 | 1 / 1 / 1                                   |                                      2.95 mm |    2.95 mm |
| Doll dress, page 2 | 5 / 5 / 5                                   |                                      0.92 mm |    0.92 mm |

Maximum observed coordinate error in these layouts was about 0.17 mm. The perimeter comparison checks repeatability against the original page traced in the same browser. It does not measure physical accuracy or validate the identity of every seam. Automatic registration can succeed even when an individual edge splits differently. The uncalibrated 100 mm square above is a separate scale check.

### Reproduction

Use Python with PyMuPDF, NumPy and OpenCV for the optional crop generator. The application itself needs none of them. After installing project dependencies, in PowerShell run

```powershell
python tests/split-scans.py
npm run check
$env:REAL_SCANS='1'
$env:REAL_TILES='1'
$env:REAL_PDFS='1'
npm run test:e2e -- tests/pdf-scans-real.spec.ts tests/pdf-tiles-real.spec.ts tests/pdf-real.spec.ts
```

The last two suites also use the originals listed in [PDF measurements](pdf.md) and [vector tiles](pdf-tiles.md). To run just the new three-source check, set only `REAL_SCANS` and select `tests/pdf-scans-real.spec.ts`. The default tests use original generated grayscale streams and geometry. They cover known lengths, curved perimeters, open and clipped paths, ambiguous translations, mobile calibration and a two-page trapezoid.
