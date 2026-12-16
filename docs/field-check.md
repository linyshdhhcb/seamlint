# 用实际缝制顺序检查侧缝

[打开 SeamLint](https://linyshdhhcb.github.io/seamlint/) · [English PDF guide](pdf.md)

裁布前，先查说明中“哪两条边、从哪里缝到哪里、是否先缝省道”。SeamLint 可以量你指定的边，在结构相近的尺码图层中找同一位置，并把值得复量的尺码列出来。缝合顺序仍需人来判断。

## 一次可以自己复现的检查

以 [Sandy 上衣的原始说明](https://tianascloset.com/index.php/2023/09/23/sandy-v-neck-boxy-top-free-pdf-sewing-pattern/)为例。第 2 步要求先缝前胸省，第 3 步才缝侧缝。胸省会把一小块布折进去，量展开的线段容易量错。

1. 在下表下载 Sandy A0，直接导入原 PDF，选 M。先对照校准框确认比例。
2. 点左侧后片靠右的内侧缝线，再点右侧前片靠左、胸省以下的内侧缝线。也可以从列表选编号 144、161。双线纸样请核对内侧下针线。
3. 当前只量了两个线段，分别是 398.96 和 378.81 mm。先别改纸样。核对图上的三角形确实是胸省，勾选「按收省后的长度测量」。绿色高亮应包括省口上下两段，省口内部留空。
4. 这时前片变成 399.01 mm，两边只差 0.05 mm。展开「跨尺码复核」，其他九个尺码也都在默认容差内。可以继续复核其他拼缝。若发现异常，点对应尺码回看原图，确认两端和设计预留差，再决定是否改版。

## 四份原件的结果

全部使用第 1 页的原始比例。编号用于复现所列版本，换版本后请以图形位置和说明为准。下表的差值基于四舍五入到 0.01 mm 的读数。

| 原始纸样和复现文件名                                                                                                                  | M 码选线与缝合范围                                                                                                                                                   | 观察和操作                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Sandy A0](https://tianascloset.com/wp-content/uploads/2023/08/SANDY-V-NECK-BOXY-TOP-SIZE-XXS-5XL-A0-PAPER.pdf) · `p20sandy.pdf`      | #144、#161，先收省                                                                                                                                                   | 原选区差 20.15 mm。收省后十个尺码最大绝对差 0.27 mm。                                                                                                                |
| [Belinda A0](https://tianascloset.com/wp-content/uploads/2023/05/Belinda-front-keyhole-dress-XXS-5XL-A0-paper.pdf) · `p20belinda.pdf` | #206、#245，橙色建议从下摆起。按[连续侧缝做法](https://tianascloset.com/index.php/2023/06/05/belinda-front-keyhole-knit-dress-free-pdf-sewing-pattern/)选择全部 3 段 | 原选区只有 382.63 和 382.56 mm。跨过两个剪口后是 791.86 和 791.58 mm。第二个剪口累计差 0.30 mm。若采用可选开衩做法，请另选起点和终点。                               |
| [Mariam A0](https://tianascloset.com/wp-content/uploads/2023/11/MARIAM-MOCK-NECK-TOP-SIZE-XXS-5XL-A0-PAPER.pdf) · `p20mariam.pdf`     | #95、#101，按[说明第 5 步](https://tianascloset.com/index.php/2023/11/24/mariam-mock-neck-hi-low-top-free-pdf-sewing-pattern/)从袖窿量至第 1 个剪口                  | M 差 1.23 mm，XXS 的两边为 206.47 和 208.53 mm，差 2.06 mm。原图标有 1 cm 缝份，选区为可见轮廓。请沿实际下针线复量。只有这一项达到 2 mm 提醒线，不能认定为制版错误。 |
| [Lallie A0](https://tianascloset.com/wp-content/uploads/2023/05/Lallie-square-neck-dress-XXS-5XL-A0-paper.pdf) · `lallie.pdf`         | #118、#130，使用橙色建议的两条内侧长线                                                                                                                               | M 为 649.37 和 649.39 mm。十个尺码的这两条线都在容差内。                                                                                                             |

## 换七个版型，不预先指定线号

在完成上面四款后，用同品牌的七款 A0 文件测试首次找线。逐页选择 M 码，记录点击任何线之前是否出现橙色建议。14 页均有可点选的线。只有 Coco 出现了建议。下列结果只反映首次自动找线覆盖情况，不能估算所有纸样的检出率。

| 版型原件                                                                                                                   | 页数 | 自动建议                 |
| -------------------------------------------------------------------------------------------------------------------------- | ---: | ------------------------ |
| [Natasha](https://tianascloset.com/wp-content/uploads/2023/08/Natasha-bubble-sleeve-dress-XXS-5XL-A0-paper.pdf)            |    2 | 无                       |
| [Harper](https://tianascloset.com/wp-content/uploads/2023/05/Harper-maxi-dress-A0-paper.pdf)                               |    2 | 无                       |
| [Kayla](https://tianascloset.com/wp-content/uploads/2023/07/Kayla-hi-low-tunic-dress-size-XXS-5XL-A0-paper.pdf)            |    2 | 无                       |
| [Candice](https://tianascloset.com/wp-content/uploads/2023/05/Candice-two-way-babydoll-dress-A0-paper.pdf)                 |    2 | 无                       |
| [Coco](https://tianascloset.com/wp-content/uploads/2023/05/Coco-button-front-sundress-A0-paper-size-1.pdf) · `p20coco.pdf` |    1 | #153、#167，上身前后侧缝 |
| [Amiri](https://tianascloset.com/wp-content/uploads/2023/11/AMIRI-MAXI-DRESS-XXS-5XL-A0-PAPER.pdf)                         |    3 | 无                       |
| [Darlene](https://tianascloset.com/wp-content/uploads/2023/06/Darlene-vintage-style-dress-XXS-5XL-A0.pdf)                  |    2 | 无                       |

**Coco 的复核线索。** 依据[原说明](https://tianascloset.com/index.php/2023/05/09/coco-button-front-sundress-free-pdf-sewing-pattern/)，选内侧缝合线。第 4 步的抽褶在裙片上端，不能直接解释上身侧缝长度差。先后量到 202.00 和 198.80 mm。初版批量匹配只覆盖 6 码，其余图层的线条数量有差异。改为在每个图层独立寻找唯一的同向对应内侧线后覆盖 10 码，十组都相差 3.20 mm。另用原图的 20 条直线复算，最大差 0.0034 mm。请对照打版意图、侧缝下针起止点及腰线对齐要求。尚未获得作者确认。改进后的 Coco 结果属于回归测试。

## 能证明什么

这次由开发者按缝制说明和纸样位置选线，使用同一个品牌的四个版型，检查每款的一对侧缝，每对覆盖十个尺码。另用 PyMuPDF 读取出版方原始线条，独立复算 120 个长度值，最大读数差 0.0096 mm。两套算法使用同一组缝合假设，结果说明几何计算一致。它不能证明实际下针误差、通用识别率或用户节省的时间。

没有招募独立用户，没有完成实物试缝，也没有取得 [Papercut Axis 勘误](https://papercutpatterns.com/pages/help)对应的完整错误版和修正版。无法据此声称可检出该品牌的历史缺陷。四个案例参与了开发，不能当作未见过的新样本。自动化另有一个自制的等长错剪口对照，单独用于验证漏报。

## 复算

原文件不随仓库分发。将第一张表的四份文件和第二张表的 Coco 按所列名称放在 `work/`。SHA-256 前缀依次为 `15f776f62e36`、`6018b47a3595`、`ad47dcaa0a90`、`03807a0f92b4`、`34b84658e3a0`。安装项目依赖、Playwright 浏览器和 Python 包 PyMuPDF 后，在 PowerShell 执行

```powershell
npm run build
$env:REAL_WALK='1'
npm run test:e2e -- tests/pdf-walk.spec.ts
python tests/verify-walk.py
```

浏览器测试从实际界面导出尺码对比报告。Python 脚本按原件的图层及路径位置复算，检查每组分段值。
