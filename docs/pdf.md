# Measuring PDF patterns

[Open SeamLint](https://linyshdhhcb.github.io/seamlint/) · [中文快速上手](../README.zh-CN.md)

Choose **Import pattern** and select a PDF up to 25 MB. Use a full-size, untiled vector export when available. The browser loads PDF.js and a worker from the same site. The file stays on the device. The standalone HTML includes both scripts.

For home-print tiles, verify scale first and choose **Auto-join pages**. Review the page grid and size layer before choosing lines. See [assembly requirements and real pattern comparisons](pdf-tiles.md).

1. Choose the page and, where available, one size layer. Magnify the page to separate nearby lines. Blue strokes are candidates, including some guides and test squares.
2. Verify a known length first. Select a side of the test square as A. If its reported length differs from the stated length, expand **PDF scale** and enter the intended millimetres. Calibration rescales every page uniformly. Reset the selection before choosing seams.
3. Select the two stitching lines in the diagram or by number. Selecting a third line replaces B. Both selections survive page changes. If orange dashed lines appear, you can accept the proposed pair after checking both endpoints, size and allowance against the instructions.
4. Choose **Check lengths**. The two lengths are displayed to 0.01 mm. Actual accuracy depends on the source and tracing method. Adjust planned ease if needed and save a text report or editable measurement JSON. These files contain measurements only. Returning to line selection keeps the last sheet for the same ordered pair and calibration. Checking another pair starts a new sheet. Save before resetting the selection, closing the dialog or loading a new file.

## What is detected

The importer reads stroked PDF paths from the operator list. It applies the PDF viewport (including rotation and user units), the graphics state and form transforms before measuring. Bézier lengths use recursive subdivision between chord and control-polygon bounds. Consecutive segments stay together until a direction change of at least 36 degrees. Only runs of at least 12 mm are listed. The page and rectangular clip bounds exclude protruding runs. Complex masks, overlapping strokes, outlined fills and paths broken across printing tiles may give incomplete or misleading candidates.

An optional geometric hint looks for two near-straight inset lines at least 180 mm long with opposing allowance directions. In a joined view they must belong to different closed outlines. Each must have a longer parallel neighbour 4–25 mm away on its own layer. The two allowances must agree within 1 mm and the pair must be unique. The method can still confuse construction lines with seams. It does not infer sewing instructions. It deliberately allows unequal lengths and asks for confirmation before comparison. The selected lines may end at notches. A short suggestion can cover only part of a seam. SeamLint cannot determine the size of an unlayered drawing. [Raster tracing](pdf-scans.md) estimates candidate edges separately for scanned and image-based pages.

## Checking a seam across sizes

Start with corresponding end sections. When both paths have the same number of recognized narrow V openings, choose the stopping notch for a slit or all sections for a continuous seam. A solid dot marks the start. Distances use the midpoint across each V opening. Check the orientation and notch order visually. Separate strokes, double marks, curves with breaks and unrecognized notches can leave gaps.

A straight-sided dart with two unambiguous legs can be closed for measurement on an original vector page. Confirm the construction order before using this option. It sums the two outside sections and excludes the fabric folded away. Open dart legs can be lost in tile reconstruction.

**Compare sizes** uses same-page size layers with consistent drawing order and nearby, similarly oriented edges. For a unique proposed inset pair it looks for that pair independently on each layer. Hidden or missing layers cannot be assessed. An unmatched row is skipped. The comparison assumes zero ease, even if you edited a separate measurement sheet. The largest signed deviation may be at an internal mark. Select the size and check its lines before interpreting the result. The exported JSON is a review report. Keep the original PDF.

See [actual workflows and independent checks](field-check.md). Only selected geometry is checked. A contour with an included allowance can differ from the stitching line.

## Public PDF evaluation

The original files are linked below for local testing. They remain with their publishers and are not included in this repository. SHA-256 prefixes identify the tested copies.

| Local filename | Publisher file                                                                                                                                             | Pages | SHA-256 prefix | Observation                                                                                      |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ----: | -------------- | ------------------------------------------------------------------------------------------------ |
| lallie.pdf     | [Tiana’s Closet Lallie](https://tianascloset.com/wp-content/uploads/2023/05/Lallie-square-neck-dress-XXS-5XL-A0-paper.pdf)                                 |     2 | 03807a0f92b4   | Page 1, one proposed inset pair per selected size (XXS to 5XL). M measures 649.37 and 649.39 mm. |
| jolene.pdf     | [Tiana’s Closet Jolene](https://tianascloset.com/wp-content/uploads/2023/07/Jolene-knit-midi-dress-size-XXS-5XL-A0-paper.pdf)                              |     2 | 202c53fa9cd4   | 100.00 mm and 101.60 mm sides of the scale reference. Some outlines cross pages.                 |
| bucket.pdf     | [Superior Threads bucket hat](https://cag-st-images.s3.us-west-2.amazonaws.com/EducationalCenter/FreePatterns/Bucket_Hat_Pattern_Child_and_Baby_Sizes.pdf) |     2 | 8790389249d8   | 25.40 mm reference. Two closed crown-top curves on page 1.                                       |
| baby.pdf       | [Coral + Co baby hat](https://www.coralandco.com/wp-content/uploads/2020/09/Free-Baby-Hat-and-Top-Knot-Sewing-Pattern.pdf)                                 |     5 | ec703fd33fc3   | 25.40 mm reference. Several graded outlines are clipped.                                         |
| cape.pdf       | [Simply Sewing issue 9, part 1](https://simplysewingmag.com/wp-content/uploads/2026/04/Simply-Sewing-Patterns-issue-9-part-1-6fb1ed9.pdf)                  |    16 | 733a16252b8b   | Includes a reduced layout diagram, guides and cropped templates. Use a full-scale page.          |
| vest.pdf       | [Hearty Sol vest](https://heartysol.net/wp-content/uploads/2021/04/Vest-Pattern.pdf)                                                                       |    13 | 64c1814a9e05   | Image-based pages. No usable strokes. Manual entry remains available.                            |

Independent check on these originals used PyMuPDF page drawings. For each Lallie size on page 1, match the endpoints of both proposed lines within 0.03 mm to the layer's straight segments, then compare Euclidean lengths after converting points to mm. The maximum difference for these 20 lengths was below 0.001 mm before display rounding. The two bucket hat curves independently measured 501.879 and 461.295 mm using 8,192 equal parameter steps per cubic. This checks geometry only. The sample does not establish a general pair-recognition accuracy rate.

To run the optional browser tests, save the six PDFs under the names above in the ignored `work/` directory. Run `npm run build` and set `REAL_PDFS=1` before `npm run test:e2e -- tests/pdf-real.spec.ts`. The default suite uses a small original PDF generated by the tests. No publisher download is needed for CI.
