# Auto-joining tiled PDF patterns

[Open SeamLint](https://linyshdhhcb.github.io/seamlint/) · [PDF basics](pdf.md) · [中文上手](../README.zh-CN.md)

1. Select **Import pattern**, open a PDF, and check the scale on the original page. Auto-join supports 2–100 pages, up to 25 MB.
2. Choose **Auto-join pages**. The numbers on the grid refer to the original PDF pages. An overview or instructions may be excluded. Check the list of omitted pages. A successful join can cover just part of the file.
3. Select the desired size layer. The joined view keeps your layer when possible, otherwise it shows M if available, or all layers. Zoom in and check where each line crosses a dashed page boundary.
4. Confirm a suggested pair or select two blue stitching lines. **Check lengths** opens the comparison sheet. Save it before closing. The page menu returns to a source page for the original labels and printing marks. Switching between joined and individual views resets the selected lines.

The joined view is an inspection drawing. Keep the original PDF for printing. Closed outlines may include inner stitching lines, outer cutting lines and guides. The count is not the number of pieces. Alternative sizes can be stored as open strokes and may only appear on the individual pages.

## How it works

- The browser scans stroked vector subpaths in physical millimetres. The importer targets print tiles that retain a shared underlying outline and clip it differently on each sheet. The start point, ordered control points and layer must agree under translation within 0.08 mm. Page borders and very small paths are filtered.
- Repeated paths give horizontal and vertical translations. A step must span 65–100% of a page dimension, allowing numerical rounding. Consistent labels like `Page 1A` can locate separated groups. Without these labels, the translation graph must locate the connected tiles unambiguously. Contradictory steps or duplicate positions fail the layout.
- Repeated outlines are counted once in assembled coordinates. Each segment must be covered by the union of the matching page clip rectangles. Curves crossing a join are subdivided to check coverage. A gap can disqualify the whole contour. Source Bézier lengths are measured once before the seam check.
- For [image-based PDFs and scans](pdf-scans.md), a separate step tries repeated image placements or distinctive overlapping pixels if vector assembly fails. Flattened fragments with no shared vector paths, open lines, irregular masks, arbitrary rotations between sheets and mismatched scales may not produce a usable join. Use an untiled export or the original page view in that case. The tool does not infer a full sewing plan.

## Paired evaluation

For each of five Tiana’s Closet patterns the first page is a reduced overview. Counts include both cutting and stitching paths over ten sizes. Source files are linked for testing and are not redistributed.

| Tiled PDF                                                                                                                       | Full-size reference                                                                                        | Joined / total pages | Matched outlines | Maximum absolute perimeter difference |
| ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | -------------------: | ---------------: | ------------------------------------: |
| [Lallie A4/Letter](https://tianascloset.com/wp-content/uploads/2023/05/Lallie-square-neck-dress-XXS-5XL-A4-Letter-paper.pdf)    | [A0](https://tianascloset.com/wp-content/uploads/2023/05/Lallie-square-neck-dress-XXS-5XL-A0-paper.pdf)    |              26 / 27 |              120 |                            0.00264 mm |
| [Jolene A4/Letter](https://tianascloset.com/wp-content/uploads/2023/07/Jolene-knit-midi-dress-size-XXS-5XL-A4-Letter-paper.pdf) | [A0](https://tianascloset.com/wp-content/uploads/2023/07/Jolene-knit-midi-dress-size-XXS-5XL-A0-paper.pdf) |              24 / 25 |               80 |                            0.00245 mm |
| [Laura A4/Letter](https://tianascloset.com/wp-content/uploads/2023/06/Laura-flutter-sleeve-top-XXS-5XL-A4-Letter-paper.pdf)     | [A0](https://tianascloset.com/wp-content/uploads/2023/06/Laura-flutter-sleeve-top-XXS-5XL-A0-paper.pdf)    |              20 / 21 |              120 |                            0.00171 mm |
| [Sandy A4/Letter](https://tianascloset.com/wp-content/uploads/2023/08/SANDY-V-NECK-BOXY-TOP-SIZE-XXS-5XL-A4-LETTER-PAPER.pdf)   | [A0](https://tianascloset.com/wp-content/uploads/2023/08/SANDY-V-NECK-BOXY-TOP-SIZE-XXS-5XL-A0-PAPER.pdf)  |              12 / 13 |               60 |                            0.00256 mm |
| [Sasha A4/Letter](https://tianascloset.com/wp-content/uploads/2023/08/Sasha-hi-low-hem-top-XXS-5XL-A4-Letter-paper-1.pdf)       | [A0](https://tianascloset.com/wp-content/uploads/2023/08/Sasha-hi-low-hem-top-XXS-5XL-A0-paper.pdf)        |              12 / 13 |               60 |                            0.00131 mm |

The 440 recovered outlines were checked against the corresponding layers of the full-size files using PyMuPDF. The independent calculation used 1,024 steps per cubic. Sorted pairwise distances between control points were compared to account for different placements and rotations. Maximum control-distance discrepancy was below 0.001 mm. Jolene repeats 20 outlines on its two A0 sheets. Perimeter differences in the table are rounded up. These results concern geometry for these specific files, not universal detection accuracy or fit.

The Lallie check also exercises the paired-edge suggestion on every size. For M the recovered side lengths round to 649.37 mm and 649.39 mm.

## Other layouts

- [Unfettered Patterns UP1060](https://unfetteredpatterns.blog/wp-content/uploads/2025/06/UP1060-A4-LETTER_compressed.pdf) joined 16/16 pages from geometric matches. The M layer has seven closed outlines. Other sizes drawn with open strokes are not fully recoverable.
- [Coral + Co baby hat](https://www.coralandco.com/wp-content/uploads/2020/09/Free-Baby-Hat-and-Top-Knot-Sewing-Pattern.pdf) recovered three closed outlines across pages 2 and 3 of five. The remaining pages are not part of that join.
- [Simply Sewing issue 9 part 1](https://simplysewingmag.com/wp-content/uploads/2026/04/Simply-Sewing-Patterns-issue-9-part-1-6fb1ed9.pdf) now joins pages 2–16 via its shared image. [Hearty Sol vest](https://heartysol.net/wp-content/uploads/2021/04/Vest-Pattern.pdf) did not produce a verified assembly. Single-page inspection or manual entry remains available.

## Reproduction

Save each linked file under `work/` using these names. The first ten filenames are paired in table order.

```text
lallie4.pdf  lallie.pdf
jolene4.pdf  jolene.pdf
laura4.pdf   laura0.pdf
sandy4.pdf   sandy0.pdf
sasha4.pdf   sasha0.pdf
up4.pdf      baby.pdf     cape.pdf     vest.pdf
```

After installing dependencies, run `npm run build`. Set `REAL_TILES=1` and run `npm run test:e2e -- tests/pdf-tiles-real.spec.ts`. The browser test writes the recovered outlines into ignored `work/*.joined.json` files. With NumPy and PyMuPDF installed, run `python tests/verify-tiles.py` to compare those outputs to the five full-size files. The default test suite uses original synthetic geometry and requires no downloads from publishers.
