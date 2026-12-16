import { Add01Icon, Delete02Icon, Download01Icon } from '@hugeicons/core-free-icons'
import { compareLengths, sum, type Limits } from './core'
import { Button, Icon, download, statusIcons, type Translate } from './shared'

export const blank = () => ({ a: '', b: '', ease: '0' })
type Row = ReturnType<typeof blank>
const valid = (v: string, allowSigned = false) =>
  v.trim() !== '' && Number.isFinite(+v) && (allowSigned || +v > 0) && Math.abs(+v) <= 100000
const display = (n: number) => String(Number(n.toFixed(4)))
const signed = (n: number) => (n > 0 ? '+' : '') + display(n)

export function Manual({
  t,
  rows,
  update,
  limits,
}: {
  t: Translate
  rows: Row[]
  update: (v: Row[]) => void
  limits: Limits
}) {
  const labels = { a: t('Edge A', '边 A'), b: t('Edge B', '边 B'), ease: t('Ease', '预留差') }
  const columns = ['a', 'b', 'ease'] as const
  const parts = rows.map(({ a, b, ease }) =>
    valid(a) && valid(b) && valid(ease, true)
      ? {
          a: +a,
          b: +b,
          expected: +ease,
          ...compareLengths(+a, +b, +ease, limits),
        }
      : null,
  )
  const totalOf = (field: keyof Row) => sum(rows.map((r) => +r[field]))
  const a = totalOf('a'),
    b = totalOf('b'),
    ease = totalOf('ease')
  const total = parts.every(Boolean)
    ? { a, b, expected: ease, ...compareLengths(a, b, ease, limits) }
    : null
  const worst = parts.reduce(
    (best, part, i) => (Math.abs(part?.delta ?? 0) > Math.abs(parts[best]?.delta ?? 0) ? i : best),
    0,
  )
  const peak = parts[worst]
  const status =
    total && peak ? (Math.abs(total.delta) >= Math.abs(peak.delta) ? total : peak).status : null
  const empty = rows.length === 1 && !rows[0].a && !rows[0].b && rows[0].ease === '0'
  return (
    <div className="manual">
      <p>
        {t(
          'Measure both stitching lines from the same end in millimetres. Exclude seam allowances. Add a row for each section between matching marks.',
          '从同一端开始，沿两条缝合线量长度，不含缝份，单位为毫米。遇到剪口就分段，每段填一行。',
        )}
      </p>
      <div className="measureRow">
        <span>#</span>
        {columns.map((k) => (
          <span key={k}>{labels[k]}</span>
        ))}
        <span>{t('Delta', '偏差')}</span>
      </div>
      {rows.map((row, i) => (
        <div key={i} className="measureRow">
          <span>{i + 1}</span>
          {columns.map((k) => (
            <input
              key={k}
              aria-label={labels[k] + ' ' + (i + 1)}
              type="number"
              step="any"
              value={row[k]}
              placeholder="—"
              onChange={(e) => update(rows.map((v, j) => (i === j ? { ...v, [k]: e.target.value } : v)))}
            />
          ))}
          <b className={parts[i]?.status}>{parts[i] ? signed(parts[i]!.delta) : '—'}</b>
          <Button
            label={t('Remove section ', '删除第 ') + (i + 1) + t('', ' 段')}
            i={Delete02Icon}
            onClick={() => update(rows.length === 1 ? [blank()] : rows.filter((_, j) => i !== j))}
          />
        </div>
      ))}
      <div className="buttons">
        <button disabled={rows.length >= 64} className="link" onClick={() => update([...rows, blank()])}>
          <Icon i={Add01Icon} size={16} />
          {t('Add section', '添加一段')}
        </button>
        {empty ? (
          <button
            className="link"
            onClick={() =>
              update([
                { a: '132.4', b: '124', ease: '0' },
                { a: '127.6', b: '136', ease: '0' },
              ])
            }
          >
            {t('Try T-shirt values', '填入 T 恤示例')}
          </button>
        ) : (
          <button onClick={() => update([blank()])}>{t('Clear', '清空')}</button>
        )}
      </div>
      <p>
        {t(
          'Leave ease at 0 for matching edges. If A should be 3 mm longer, enter 3. If B should be longer, enter −3.',
          '两边要一样长时，预留差填 0。若 A 应比 B 长 3 mm，填 3，若 B 应比 A 长 3 mm，填 −3。',
        )}
      </p>
      <div className="manualResult" aria-live="polite">
        {total && status && peak ? (
          <>
            <strong className={status}>
              <Icon i={statusIcons[status]} />
              {status === 'pass'
                ? t('Within tolerance', '在容差内')
                : total.status === 'pass'
                  ? t('Check the sections despite matching totals', '总长在容差内，分段仍需复核')
                  : t('Check the full seam', '请复核缝边总长')}
            </strong>
            <p>{'A ' + display(a) + ' mm · B ' + display(b) + ' mm'}</p>
            <div>
              {t('Total deviation', '总长偏差')} <b>{signed(total.delta)} mm</b>
            </div>
            {parts.length > 1 && (
              <div>
                {t(
                  'Largest deviation in section ' + (worst + 1),
                  '最大分段偏差在第 ' + (worst + 1) + ' 段',
                )}{' '}
                <b>{signed(peak.delta)} mm</b>
              </div>
            )}
          </>
        ) : (
          t(
            'Fill in both positive lengths and the planned difference for every section.',
            '请为每段输入两个大于零的长度和预留差。',
          )
        )}
      </div>
      <div className="buttons">
        <small>
          {t('Warning ', '警告 ')}
          {limits.warning} mm · {t('Error ', '错误 ')}
          {limits.error} mm
        </small>
        <Button
          label={t('Save results', '保存结果')}
          className="outline"
          i={Download01Icon}
          disabled={!total}
          onClick={() =>
            download(
              'seam-measurements.json',
              'application/json',
              JSON.stringify({ unit: 'mm', limits, sections: parts, total }, null, 2),
            )
          }
        >
          {t('Save results', '保存结果')}
        </Button>
      </div>
    </div>
  )
}
