import { Add01Icon, Delete02Icon, Download01Icon } from '@hugeicons/core-free-icons'
import { useRef } from 'react'
import type { Limits } from './core'
import {
  blank,
  canConvert,
  columns,
  convert,
  display,
  maxRows,
  measure,
  signed,
  toMm,
  type Row,
  type Sheet,
} from './measurements'
import { Button, Icon, download, statusIcons, type Translate } from './shared'

function MeasuringGuide({ t }: { t: Translate }) {
  return (
    <>
      <p>
        {t(
          'Pick two edges that sew together, A and B. Measure where the needle goes, starting at matching ends. Enter the full lengths if there are no marks.',
          '选两条要缝在一起的边，分别叫 A 和 B。从对应的一端开始，沿下针的线量。没有对位记号就各填一个总长。',
        )}
      </p>
      <details>
        <summary>
          {t('Where do I measure? How do I split a seam?', '量哪条线？有剪口怎么分段？')}
        </summary>
        <p>
          {t(
            'For a PDF, print at actual size and verify the test square with a ruler. Check the pattern instructions for the stitching line. If the pattern includes extra fabric outside that line, don’t measure along the cut edge.',
            'PDF 请按原尺寸打印，先用尺子核对校准方框。看说明找到缝合线。如果外侧留了缝份，就沿内侧的缝合线量，别量裁剪边。',
          )}
        </p>
        <div className="sectionGuide">
          <div>
            <span>{t('Underarm', '腋下')}</span>
            <span>{t('Notch', '剪口')}</span>
            <span>{t('Hem', '下摆')}</span>
          </div>
          <div>
            <b>{t('Section 1', '第 1 段')}</b>
            <b>{t('Section 2', '第 2 段')}</b>
          </div>
        </div>
        <p>
          {t(
            'For a shirt, measure both front and back from the underarm to the matching mark (notch). Add a section and start again at that mark, measuring only the rest to the hem.',
            '以衣服侧缝为例，前后片都从腋下量到对应的小记号（剪口）。点「添加一段」，从剪口重新起量到下摆，这一行只填后半段。',
          )}
        </p>
      </details>
    </>
  )
}

export function Manual({
  fromPdf,
  t,
  sheet,
  update,
  limits,
}: {
  fromPdf?: boolean
  t: Translate
  sheet: Sheet
  update: (v: Sheet) => void
  limits: Limits
}) {
  const { rows, unit, name, scan } = sheet
  const scope = sheet.scope
  const coverage =
    sheet.folded !== undefined
      ? sheet.folded
        ? t(
            'Measured with the suspected dart closed. Verify the two legs against the instructions.',
            '按疑似省道收省后测量。请对照说明核对两条省腿。',
          )
        : t(
            'Raw line selection only. A possible dart was not closed.',
            '仅量了原始线段。疑似省道未收省。',
          )
      : !scope
        ? ''
        : !scope.extent
          ? t(
              'Only the clicked segments were measured. The seam continues past a possible notch.',
              '仅量了点中的线段。疑似剪口之外的部分未检查。',
            )
          : (scope.extent === scope.available
              ? t(
                  'PDF selection covers ' + scope.extent + ' sections.',
                  'PDF 选区覆盖 ' + scope.extent + ' 段。',
                )
              : t(
                  'PDF selection stops at notch ' + scope.extent + '.',
                  'PDF 选区止于第 ' + scope.extent + ' 个剪口。',
                )) +
            t(
              ' V openings use their midpoint. Verify the actual stitching line and allowance before cutting.',
              ' V 形开口按中点估算。裁剪前请核对净缝线和缝份。',
            )
  const uncertainty = t(
    'Scan estimate only. Recheck small differences on paper before adjusting a pattern.',
    '扫描估算值。微小差异可能来自线宽或扫描变形，修改纸样前请用原件复量。',
  )
  const last = useRef<HTMLInputElement>(null)
  const result = useRef<HTMLDivElement>(null)
  const edit = (rows: Row[]) => update({ ...sheet, rows })
  const labels = { a: t('Edge A', '边 A'), b: t('Edge B', '边 B'), ease: t('Ease', '预留差') }
  const { parts, total, worst, peak, status, offsets, notch } = measure(rows, unit, limits)
  const drift = offsets[notch]
  const notchName = (i: number) => t('Start to notch ' + (i + 1), '起点至第 ' + (i + 1) + ' 个剪口')
  const convertible = canConvert(rows, unit)
  const empty = rows.length === 1 && !rows[0].a && !rows[0].b && rows[0].ease === '0'
  const headline =
    status === 'pass'
      ? t('Within tolerance', '已量的长度都在允许范围内')
      : total?.status === 'pass'
        ? t('Check the sections despite matching totals', '总长符合要求，分段仍需复核')
        : t('Check the full seam', '请复核缝边总长')
  const partName = (i: number) => t('Section ' + (i + 1), '第 ' + (i + 1) + ' 段')
  const describe = (part: NonNullable<typeof total>) => {
    const gap = display(Math.abs(part.delta)) + ' mm'
    const longer = part.delta > 0
    return part.expected === 0
      ? t(
          (longer ? 'A' : 'B') + ' is ' + gap + ' longer than ' + (longer ? 'B' : 'A') + '.',
          (longer ? 'A 比 B' : 'B 比 A') + ' 长 ' + gap + '。',
        )
      : t(
          'After planned ease, A is ' + gap + (longer ? ' longer' : ' shorter') + ' than intended.',
          '扣除预留差后，A 仍偏' + (longer ? '长 ' : '短 ') + gap + '。',
        )
  }
  const advice =
    sheet.folded === false
      ? t(
          'Check whether the dart must be sewn first before interpreting this difference.',
          '请先核对缝制顺序。若要先缝省道，返回选线并勾选收省后再比较。',
        )
      : scope && !scope.extent
        ? t(
            'Check the sewing instructions. Return to select the intended endpoint before judging the whole seam.',
            '请核对缝制说明，返回选线选择实际缝合终点。当前结果不能说明整条缝是否对齐。',
          )
        : scope && scope.extent < scope.available
          ? t(
              'Confirm the seam stops here and the remaining section is left open. Check whether the PDF includes seam allowances.',
              '请确认这就是开衩起点，后面的部分应留开。若图上只有含缝份的裁剪边，请沿净缝线复量。',
            )
          : status === 'pass'
            ? rows.length === 1
              ? t(
                  'This compares total lengths only. If there are matching marks, enter separate sections to check their alignment.',
                  '这一行只能比较总长。有剪口时，分段填写才能检查位置。',
                )
              : t(
                  'You can move on to the next seam. Fit still needs a test sew.',
                  '可以继续检查下一条缝。是否合身还要试穿。',
                )
            : total?.status === 'pass'
              ? t(
                  'Measure again to the matching marks. Check their position before changing the outline.',
                  '请从同一端重新量到剪口，先核对记号位置，再决定是否改轮廓。',
                )
              : t(
                  'Measure again from matching ends and check for intentional gathers or extra length.',
                  '请从对应的端点复量，再看说明是否要求抽褶或多留长度。',
                )
  const notes =
    total && peak
      ? [
          ...(total.status === 'pass' ? [] : [t('Overall, ', '总长方面，') + describe(total)]),
          ...(drift && drift.status !== 'pass' && Math.abs(drift.delta) > Math.abs(peak.delta)
            ? [notchName(notch) + t(' — ', '，') + describe(drift)]
            : []),
          ...(parts.length > 1 && peak.status !== 'pass'
            ? parts
                .flatMap((part, i) =>
                  part && Math.abs(part.delta) === Math.abs(peak.delta)
                    ? [partName(i) + t(' — ', '，') + describe(part)]
                    : [],
                )
                .slice(0, 2)
            : []),
          advice,
        ]
      : []
  const limitsText =
    t('Warning at ', '偏差达到 ') +
    limits.warning +
    t(' mm · Error at ', ' mm 提醒，达到 ') +
    limits.error +
    t(' mm', ' mm 报错')
  const totals = total ? 'A ' + display(total.a) + ' mm · B ' + display(total.b) + ' mm' : ''
  const saveText = () => {
    if (!total) return
    const line = (label: string, p: typeof total) =>
      [
        label,
        'A ' + display(p.a),
        'B ' + display(p.b),
        labels.ease + ' ' + signed(p.expected),
        t('Delta ', '偏差 ') + signed(p.delta),
        p.status === 'pass' ? t('Passed', '通过') : t('Review', '复核'),
      ].join('  |  ')
    download(
      'seam-measurements.txt',
      'text/plain;charset=utf-8',
      [
        'SeamLint · ' + (name.trim() || t('Seam measurements', '缝长测量单')),
        ...(scan ? [uncertainty] : []),
        ...(coverage ? [coverage] : []),
        headline,
        ...notes,
        '',
        t('All values in mm. Delta = A − B − planned ease.', '以下均为毫米。偏差 = A − B − 预留差。'),
        ...parts.map((p, i) => line(partName(i), p!)),
        ...offsets.map((p, i) => line(notchName(i), p)),
        line(t('Total', '总长'), total),
        limitsText,
      ].join('\r\n'),
    )
  }

  return (
    <div className="manual">
      {scan && <p className="tileInfo">{uncertainty}</p>}
      {coverage && <p className="tileInfo">{coverage}</p>}
      {fromPdf ? (
        <p>
          {t(
            'Measured from PDF lines in mm. Verify the scale, endpoints and planned ease. Save an editable sheet before closing.',
            '已从所选 PDF 线条自动量取毫米数。请核对比例、端点和预留差，关闭前可保存可编辑记录。',
          )}
        </p>
      ) : (
        <MeasuringGuide t={t} />
      )}
      <div className="measureSetup">
        <input
          aria-label={t('Seam name', '缝边名称')}
          maxLength={60}
          placeholder={t('Name (optional), e.g. M side seam', '名称选填，如 M 码侧缝')}
          value={name}
          onChange={(e) => update({ ...sheet, name: e.target.value })}
        />
        <div role="group" aria-label={t('Input unit', '输入单位')}>
          {(['mm', 'cm'] as const).map((u) => (
            <button
              key={u}
              aria-pressed={unit === u}
              disabled={!convertible}
              onClick={() => update({ ...sheet, unit: u, rows: convert(rows, unit, u) })}
            >
              {u === 'mm' ? t('mm', '毫米 mm') : t('cm', '厘米 cm')}
            </button>
          ))}
        </div>
      </div>
      <div className="measureRow">
        <span>#</span>
        {columns.map((k) => (
          <span key={k}>
            {labels[k]} ({unit})
          </span>
        ))}
        <span>{t('Delta', '偏差')} (mm)</span>
      </div>
      {rows.map((row, i) => (
        <div key={i} className="measureRow">
          <span>{i + 1}</span>
          {columns.map((k) => (
            <input
              key={k}
              ref={k === 'a' && i === rows.length - 1 ? last : undefined}
              aria-label={labels[k] + ' ' + (i + 1)}
              aria-invalid={row[k] !== '' && toMm(row[k], unit, k === 'ease') === null}
              type="number"
              step="any"
              inputMode={k === 'ease' ? undefined : 'decimal'}
              value={row[k]}
              placeholder="—"
              onChange={(e) => edit(rows.map((v, j) => (i === j ? { ...v, [k]: e.target.value } : v)))}
            />
          ))}
          <b className={parts[i]?.status}>{parts[i] ? signed(parts[i]!.delta) : '—'}</b>
          <Button
            label={t('Remove section ', '删除第 ') + (i + 1) + t('', ' 段')}
            i={Delete02Icon}
            onClick={() => edit(rows.length === 1 ? [blank()] : rows.filter((_, j) => i !== j))}
          />
        </div>
      ))}
      <div className="buttons">
        <button
          disabled={rows.length >= maxRows}
          className="link"
          onClick={() => {
            edit([...rows, blank()])
            requestAnimationFrame(() => last.current?.focus())
          }}
        >
          <Icon i={Add01Icon} size={16} />
          {t('Add section', '添加一段')}
        </button>
        {total && (
          <button
            className="link jumpResult"
            onClick={() => {
              result.current?.focus()
              result.current?.scrollIntoView({ block: 'start' })
            }}
          >
            {t('See result', '查看结果')}
          </button>
        )}
        {empty ? (
          <button
            className="link"
            onClick={() =>
              edit(
                convert(
                  [
                    { a: '132.4', b: '124', ease: '0' },
                    { a: '127.6', b: '136', ease: '0' },
                  ],
                  'mm',
                  unit,
                ),
              )
            }
          >
            {t('Try T-shirt values', '填入 T 恤示例')}
          </button>
        ) : (
          <button onClick={() => update({ ...sheet, rows: [blank()], name: '' })}>
            {t('Clear', '清空')}
          </button>
        )}
      </div>
      <p>
        {t(
          'Keep ease at 0 for equal edges. Enter extra length as positive for A or negative for B.',
          '两边要一样长，预留差就留 0。若设计要求 A 更长，填多出的长度，B 更长则填负数。',
        )}
      </p>
      <div className="manualResult" tabIndex={-1} ref={result} aria-live="polite">
        {total && status && peak ? (
          <>
            <strong className={status}>
              <Icon i={statusIcons[status]} />
              {headline}
            </strong>
            <p>
              {unit === 'cm' && (
                <>
                  A {display(total.a / 10)} cm · B {display(total.b / 10)} cm
                  <br />
                </>
              )}
              {totals}
            </p>
            <div>
              {t('Total deviation', '总长偏差')} <b>{signed(total.delta)} mm</b>
            </div>
            {parts.length > 1 && peak.delta !== 0 && (
              <div>
                {t(
                  'Largest deviation in section ' + (worst + 1),
                  '最大分段偏差在第 ' + (worst + 1) + ' 段',
                )}{' '}
                <b>{signed(peak.delta)} mm</b>
              </div>
            )}
            {offsets.length > 1 && drift && (
              <div>
                {notchName(notch)} <b className={drift.status}>{signed(drift.delta)} mm</b>
              </div>
            )}
            <p>{notes.join(t(' ', ''))}</p>
          </>
        ) : !convertible ? (
          <span className="error">
            {t(
              'Use positive lengths and keep all measurements within 100 m.',
              '边长必须大于 0，各项数值不能超过 100 米。',
            )}
          </span>
        ) : (
          t('Complete both lengths and ease in section ', '填好第 ') +
          (parts.findIndex((p) => !p) + 1) +
          t(' to see the result.', ' 段的两条边长和预留差，即可看到结果。')
        )}
      </div>
      <small>{limitsText}</small>
      <div className="buttons saves">
        <Button
          label={t('Save readable summary', '保存文字测量单')}
          i={Download01Icon}
          className="primary"
          disabled={!total}
          onClick={saveText}
        >
          {t('Summary (.txt)', '测量单 (.txt)')}
        </Button>
        <Button
          label={t('Save results', '保存结果')}
          className="outline"
          i={Download01Icon}
          disabled={!total}
          onClick={() =>
            download(
              'seam-measurements.json',
              'application/json',
              JSON.stringify(
                {
                  kind: 'seamlint-measurements',
                  scan,
                  folded: sheet.folded,
                  scope,
                  name,
                  inputUnit: unit,
                  unit: 'mm',
                  limits,
                  sections: parts,
                  offsets,
                  status,
                  total,
                },
                null,
                2,
              ),
            )
          }
        >
          {t('Editable (.json)', '可编辑 (.json)')}
        </Button>
      </div>
      <small>
        {t(
          'Reloading clears your entries. Import the JSON on the start page to recalculate with current limits.',
          '刷新会清空输入。下次在首页导入 JSON，可按当前标准重新检查。',
        )}
      </small>
    </div>
  )
}
