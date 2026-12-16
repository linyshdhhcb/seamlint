# Hugo 插肩缝复核 · FreeSewing 4.10.2

[逐缝数据](hugo.csv) · [原始检查](freesewing.csv) · [复现实验](../scripts/hugo.mjs) · [English](#findings)

**40 次超限对应 20 组确实存在的长度差。** 10 组默认量体参数各有前、后两条插肩缝。每一条都同时触发总长和末段检查。按零预设吃势、2 mm 警告和 5 mm 错误阈值合并后，14 组警告，6 组达到错误阈值，后者均为 32 至 42 的后插肩缝。编号指内置量体预设。

- 从领口起量，前片单剪口、后片双剪口均与袖片吻合，原始制版坐标的最大对位偏移为 0.127 mm。偏差主要在剪口至腋下。以 Hugo38 后侧为例，原始坐标中袖片长出 5.388 mm，其中剪口前约 0.002 mm，剪口后约 5.387 mm。各值独立四舍五入。
- 原始 SVG 中袖片比衣身前侧长 2.10–4.06 mm，后侧长 4.58–6.16 mm。独立积分复核了未舍入的控制点，20 组总长差与 SVG 的差异均小于 0.02 mm。把缝份改为 0、10、20 mm，结果相同。
- 上游的前侧等长目标与迭代时测量的路径存在差异。迭代路径多计了两段领口曲线，同时提前结束于另一个点。只提高迭代精度仍有偏差。改成测量实际前插肩缝后，前侧残差降至 0.001 mm 以下，后侧仍偏长。反过来只拟合后侧，前侧又会偏短。详见下表。
- [缝制说明](https://freesewing.eu/docs/designs/hugo/instructions/)要求按剪口拼接，未给出这些区间的目标吃势。前侧有证据指向制版求解偏差，后侧还可能涉及造型和工艺选择。没有实物试缝和设计者确认，无法断定影响成衣。实验未改动用户纸样或上游软件。

SeamLint 1.2 对符合条件的同一缝边、同一尺码的两项超限只显示一条，保留全部测量值。另在 10 份 Hugo 副本上各移动前剪口 8 mm，10 次均能单独显示新增的对位问题。详见[报告规则](format.md#reporting)。

## Findings

At zero planned ease, the 40 failed checks describe **20 sleeve excesses**. In each case the first interval is within tolerance and the second interval from the notch to the underarm accounts for nearly all of the mismatch. Grouping leaves 14 warnings and 6 errors. All six errors are back raglans in presets 32 through 42. These are review thresholds. No physical fit trial or designer-approved interval specification was available.

### Controlled drafts

Ranges below are **sleeve minus body**, in mm, measured directly on drafting points. The [SVG audit](freesewing.md) uses rounded exports and the app reports the opposite sign. Negative numbers here mean a shorter sleeve edge.

| Drafting condition                  |       Front 前侧 |        Back 后侧 |
| ----------------------------------- | ---------------: | ---------------: |
| Published solver 原版               | +2.108 to +4.066 | +4.584 to +6.159 |
| Tighter convergence only 仅提高精度 | +1.711 to +3.815 | +4.156 to +5.883 |
| Fit actual front seam 拟合前侧      |    within ±0.001 | +2.026 to +2.418 |
| Fit actual back seam 拟合后侧       | −2.378 to −2.002 |    within ±0.001 |

1. The [Hugo instructions](https://freesewing.eu/docs/designs/hugo/instructions/) pair single front and double back notches. The extra shoulder mark is on the neckline. The instructions give no numeric allowance for these intervals.
2. In [front.mjs](https://cdn.jsdelivr.net/npm/@freesewing/hugo@4.10.2/src/front.mjs) the stored `raglen` measures the front tip through the hollow to the armhole. [back.mjs](https://cdn.jsdelivr.net/npm/@freesewing/hugo@4.10.2/src/back.mjs) provides the back geometry. The sleeve loop has one front target and moves both tips together.
3. In [sleeve.mjs](https://cdn.jsdelivr.net/npm/@freesewing/hugo@4.10.2/src/sleeve.mjs) lines 97–125 the proxy starts at the back tip, traverses two neckline cubics, then runs to `capQ4Base`. The sewn front edge in lines 127–138 and the notch path in lines 166–179 start at the front tip and end at `bicepsLeft` via `capQ4Cp2`. The two path changes partially offset each other. The original solver stops after two iterations on all ten models. The stored last residual is measured **before** moving the tips.
4. The tight run changes the stopping condition from 5 mm or 10 iterations to 0.0001 mm or 60 iterations. Both alternative fits keep this tighter condition. The front fit uses the original body target with the actual front path. The back fit uses the measured back body target and the actual back path. Both retain the original shared movement. Matching just one side leaves a residual on the other. These are diagnostics only. Other properties of the experimental drafts, including hood fit, have not been validated.

### Reproduce

Use Node 24 from the repository root. The optional drafting dependencies belong in an isolated directory. Use only the bundled models. The script checks the sleeve module hash and instruments it in memory.

```sh
node -e "require('node:fs').mkdirSync('work/real',{recursive:true})"
npm install --prefix work/real --ignore-scripts --save-exact @freesewing/hugo@4.10.2 @freesewing/models@4.10.2 @freesewing/config@4.10.2 @freesewing/plugin-transform@4.10.2
node scripts/hugo.mjs
```

The script measures the named points for ten `cisMaleAdult` presets, 32 to 50 in steps of two. It integrates cubic speed using 4,096 Simpson subintervals and locates each sleeve notch by minimizing distance on its curve. It verifies the stock draft at 0, 10 and 20 mm seam allowance and compares against [the saved SVG readings](freesewing.csv). Use `--write` to refresh [hugo.csv](hugo.csv) after review. The regular browser suite tests the stored SVGs without loading drafting software.

In the CSV, `to_mark_mm` and `after_mark_mm` partition `excess_mm`. The two SVG columns come from the original four-decimal readings. The stock iteration count and target-minus-proxy residual describe the same front fitting loop on both rows of each preset. The last three columns show the experimental excesses.

Hugo by Joost De Cock. [FreeSewing license](../examples/freesewing/LICENSE).
