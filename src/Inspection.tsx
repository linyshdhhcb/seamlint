import {
  ArrowDown01Icon,
  ArrowRight01Icon,
  Download01Icon,
  SlidersHorizontalIcon,
  CheckmarkCircle02Icon,
} from '@hugeicons/core-free-icons'
import { severity, strongest, type Finding, type Pattern, type Reading, type Limits } from './core'
import {
  keyOf,
  local,
  mm,
  title,
  Icon,
  Button,
  statusIcons,
  pair,
  download,
  type Translate,
} from './shared'

type Props = {
  p: Pattern
  name: string
  t: Translate
  active?: Reading
  issues: Finding[]
  pick: (r: Reading) => void
  results: Reading[]
  limits: Limits
  settings: () => void
  passed: boolean
  tab: (pass: boolean) => void
}
function Details({ p, r, t, total }: { p: Pattern; r: Finding; t: Translate; total?: Reading }) {
  const precise = (v: number) => (Math.abs(v) < 0.005 ? '0.00' : v.toFixed(2)) + ' mm'
  const format = r.combined ? precise : mm
  const labels = pair(p, r).map((id, i) =>
    r.rule === 'grade'
      ? p.sizes[r.size - i]
      : id.includes(' + ')
        ? id
        : local(p.pieces.find((x) => x.id === id)!.name, t),
  )
  const hasIntervals = r.rule === 'balance' && p.seams[r.seam].marks
  const info =
    r.rule === 'grade'
      ? t('Expected size increment', '预期放码增量')
      : hasIntervals
        ? t('Notch interval', '对位区间') + ' ' + (r.interval + 1)
        : t('Expected difference', '预期长度差')
  return (
    <div className="details">
      {labels.map((name, i) => (
        <div className="reading" key={i}>
          <span>{name}</span>
          <span className="mono">{format(i === 0 ? r.a : r.b)}</span>
        </div>
      ))}
      <div className="reading">
        <span>{info}</span>
        <span className="mono">
          {hasIntervals ? t('Ease ', '吃势 ') : ''}
          {mm(r.expected)}
        </span>
      </div>
      <div className={'reading delta ' + severity(r)}>
        <b>{hasIntervals ? t('Interval deviation', '分段偏差') : t('Deviation', '偏差')}</b>
        <strong className="mono">
          {r.delta > 0 ? '+' : ''}
          {format(r.delta)}
        </strong>
      </div>
      {r.offsets?.map(({ delta }, i) => (
        <div className="reading offset" key={i}>
          <span>
            {r.offsets!.length === 1
              ? t('Notch offset', '对位点偏移')
              : t('Offset at notch ' + (i + 1), '对位点 ' + (i + 1) + ' 偏移')}
          </span>
          <span className="mono">{precise(delta)}</span>
        </div>
      ))}
      {total && (
        <div className={'reading total' + (r.combined ? ' delta ' + severity(total) : '')}>
          <span>{t('Full seam deviation', '缝边总长偏差')}</span>
          <strong className="mono">{format(total.delta)}</strong>
        </div>
      )}
    </div>
  )
}

export function Inspection({
  p,
  name,
  t,
  active,
  issues,
  pick,
  results,
  limits,
  settings,
  passed,
  tab,
}: Props) {
  const clean = results.filter((r) => r.status === 'pass')
  const rawFlagCount = results.length - clean.length
  const rows: Finding[] = passed ? clean : issues
  function report() {
    const data = {
      version: 1,
      unit: 'mm',
      file: name,
      source: p.source,
      rawFlagCount,
      findings: issues.map((r) => ({
        seamIndex: r.seam,
        size: p.sizes[r.size],
        status: severity(r),
        rules: r.combined ? [r.combined.rule, r.rule] : [r.rule],
      })),
      flaggedSeamSizes: new Set(issues.map((r) => r.seam + '/' + r.size)).size,
      pieces: p.pieces.map(({ id, name }) => ({ id, name })),
      comparisons: p.seams,
      limits,
      results: results.map((r) => ({
        ...r,
        size: p.sizes[r.size],
        seamIndex: r.seam,
        seam: p.seams[r.seam].name,
        pieces: pair(p, r),
      })),
    }
    download(
      name.replace(/\.(svg|json)$/i, '') + '-report.json',
      'application/json',
      JSON.stringify(data, null, 2),
    )
  }
  return (
    <>
      <div className="heading">
        <h2>{t('Lint results', '检查结果')}</h2>
        <Button label={t('Check settings', '检查设置')} i={SlidersHorizontalIcon} onClick={settings} />
      </div>
      {p.source && (
        <p className="sourceNote">
          {p.source} ·{' '}
          {p.source.endsWith(' JSON')
            ? t('Declared stitches', '文件内声明的拼缝')
            : t('Selected seams only', '仅检查选定缝边')}
          <br />
          {results.some((r) => r.needsEaseReview)
            ? t(
                'Ease permitted. Confirm the target in settings.',
                '纸样允许吃势，请在设置中确认目标值。',
              )
            : t('Confirm planned ease in settings.', '请在设置中核对预期吃势。')}
        </p>
      )}
      <div className="stats">
        {(['error', 'warning', 'pass'] as const).map((s, i) => {
          const count = s === 'pass' ? clean.length : issues.filter((r) => severity(r) === s).length
          return (
            <div key={s} className={s}>
              <span>
                <Icon i={statusIcons[s]} size={19} />
                {count}
              </span>
              <small>
                {
                  [
                    t(count === 1 ? 'Error' : 'Errors', '错误'),
                    t(count === 1 ? 'Warning' : 'Warnings', '警告'),
                    t('Passed', '通过'),
                  ][i]
                }
              </small>
            </div>
          )
        })}
      </div>
      {rawFlagCount > issues.length && (
        <p className="sourceNote">
          {t(
            `${rawFlagCount} flags grouped into ${issues.length} issues`,
            `${rawFlagCount} 项超限，合并为 ${issues.length} 个问题`,
          )}
        </p>
      )}
      <div className="tabs">
        <button aria-pressed={!passed} onClick={() => tab(false)}>
          {t('Issues', '问题')}
          <small>{issues.length}</small>
        </button>
        <button aria-pressed={passed} onClick={() => tab(true)}>
          {t('Passed', '通过')}
          <small>{clean.length}</small>
        </button>
      </div>
      <div className="checks">
        {rows.length === 0 && (
          <div className="empty">
            <Icon i={CheckmarkCircle02Icon} size={32} />
            {passed ? t('No checks passed', '暂无通过项') : t('All checks passed', '所有检查均通过')}
          </div>
        )}
        {rows.map((r, i) => {
          const open = !!active && keyOf(r) === keyOf(active)
          return (
            <article key={keyOf(r)} className={open ? 'open' : ''}>
              <button className="finding" aria-expanded={open} onClick={() => pick(r)}>
                <span className={'number ' + severity(r)}>
                  {passed ? <Icon i={statusIcons.pass} /> : i + 1}
                </span>
                <span>
                  <strong>
                    {r.needsEaseReview && !passed
                      ? t('Review planned ease', '复核预期吃势')
                      : title(r, t)}
                  </strong>
                  <small>
                    {local(p.seams[r.seam].name, t)} <span>·</span> {t('Size ', '尺码 ')}
                    {local(p.sizes[r.size], t)}
                  </small>
                </span>
                <Icon i={open ? ArrowDown01Icon : ArrowRight01Icon} size={16} />
              </button>
              {open ? (
                <Details
                  p={p}
                  r={r}
                  t={t}
                  total={
                    r.rule === 'balance'
                      ? results.find(
                          (x) => x.rule === 'length' && x.size === r.size && x.seam === r.seam,
                        )
                      : undefined
                  }
                />
              ) : (
                !passed && (
                  <span className={'compactDelta mono ' + severity(r)}>
                    {mm(Math.abs(strongest(r).delta))}
                  </span>
                )
              )}
            </article>
          )
        })}
      </div>
      <div className="export">
        <Button
          label={t('Export report', '导出报告')}
          className="outline"
          i={Download01Icon}
          onClick={report}
        >
          {t('Export report', '导出报告')}
        </Button>
      </div>
    </>
  )
}
