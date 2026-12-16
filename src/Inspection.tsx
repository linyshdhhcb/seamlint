import {
  ArrowDown01Icon,
  ArrowRight01Icon,
  Download01Icon,
  SlidersHorizontalIcon,
  CheckmarkCircle02Icon,
} from '@hugeicons/core-free-icons'
import type { Pattern, Reading, Limits } from './core'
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
  issues: Reading[]
  pick: (r: Reading) => void
  results: Reading[]
  limits: Limits
  settings: () => void
  passed: boolean
  tab: (pass: boolean) => void
}
function Details({ p, r, t, total }: { p: Pattern; r: Reading; t: Translate; total?: Reading }) {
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
          <span className="mono">{mm(i === 0 ? r.a : r.b)}</span>
        </div>
      ))}
      <div className="reading">
        <span>{info}</span>
        <span className="mono">
          {hasIntervals ? t('Ease ', '吃势 ') : ''}
          {mm(r.expected)}
        </span>
      </div>
      <div className={'reading delta ' + r.status}>
        <b>{t('Deviation', '偏差')}</b>
        <strong className="mono">
          {r.delta > 0 ? '+' : ''}
          {mm(r.delta)}
        </strong>
      </div>
      {total && (
        <div className="reading total">
          <span>{t('Full seam deviation', '缝边总长偏差')}</span>
          <span className="mono">{mm(total.delta)}</span>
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
  const rows = passed ? clean : issues
  function report() {
    const data = {
      version: 1,
      unit: 'mm',
      file: name,
      source: p.source,
      flaggedSeamSizes: new Set(issues.map((r) => r.seam + '/' + r.size)).size,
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
      name.replace(/\.svg$/i, '') + '-report.json',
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
          {p.source} · {t('Selected seams only', '仅检查选定缝边')}
          <br />
          {t('Confirm planned ease in settings.', '请在设置中核对预期吃势。')}
        </p>
      )}
      <div className="stats">
        {(['error', 'warning', 'pass'] as const).map((s, i) => {
          const count = results.filter((r) => r.status === s).length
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
                <span className={'number ' + r.status}>
                  {passed ? <Icon i={statusIcons.pass} /> : i + 1}
                </span>
                <span>
                  <strong>{title(r, t)}</strong>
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
                  <span className={'compactDelta mono ' + r.status}>{mm(Math.abs(r.delta))}</span>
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
