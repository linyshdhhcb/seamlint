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
  focus: () => void
  isolated: boolean
  settings: () => void
  passed: boolean
  tab: (pass: boolean) => void
}
function Explanation({
  r,
  total,
  t,
  labels,
}: {
  r: Finding
  total?: Reading
  t: Translate
  labels: string[]
}) {
  const diff = mm(Math.abs(r.delta))
  const [first, second] =
    labels[0] === labels[1] ? [t('First edge', '第一条边'), t('Second edge', '第二条边')] : labels
  const gap = r.delta > 0 ? t('longer', '长') : t('shorter', '短')
  if (r.rule === 'grade')
    return (
      <p>
        {t(
          `The change from ${second} to ${first} is ${diff} ${r.delta > 0 ? 'above' : 'below'} plan. Check the size chart.`,
          `从 ${second} 码到 ${first} 码，这条边的长度变化比预期${r.delta > 0 ? '多' : '少'}了 ${diff}。请核对尺码表。`,
        )}
      </p>
    )
  if (r.needsEaseReview)
    return (
      <p>
        {t(
          'This seam allows extra length. Confirm the intended difference in Check settings before editing.',
          '这条缝允许预留长度。请先在检查设置里确认预期吃势，再决定是否改纸样。',
        )}
      </p>
    )
  if (r.cumulative)
    return (
      <p>
        {t(
          `The difference builds up to ${diff} at notch ${r.interval + 1} after ease. Measure from the same starting end on both pieces.`,
          `扣除预留差后，到第 ${r.interval + 1} 个剪口时已累计错开 ${diff}。请在两片上从对应的起点复量到此处。`,
        )}
      </p>
    )
  const offset = r.offsets?.[0]
  if (r.offsets?.length === 1 && offset && offset.status !== 'pass' && total?.status === 'pass') {
    const shift = mm(Math.abs(offset.delta))
    if (r.expected === 0 && total.expected === 0)
      return (
        <p>
          {t(
            `The total lengths match within tolerance, but the notches are ${shift} apart. Measure to each notch from the same end.`,
            `两条边的总长在容差内，但剪口错开了 ${shift}。请从同一端量到剪口，核对标记位置。`,
          )}
        </p>
      )
    return (
      <p>
        {t(
          `Total length is within tolerance, but the notches are off by ${shift} after ease. Measure both from the same end.`,
          `总长在容差内，但扣除预设吃势后，剪口仍错开 ${shift}。请从同一端量到剪口，核对标记位置。`,
        )}
      </p>
    )
  }
  const area = r.combined
    ? t('After the last notch, ', '最后一个剪口之后，')
    : r.rule === 'balance'
      ? t(`In segment ${r.interval + 1}, `, `第 ${r.interval + 1} 段，`)
      : ''
  return (
    <p>
      {area}
      {r.expected === 0
        ? t(`${first} is ${diff} ${gap} than ${second}. `, `${first}比${second}${gap} ${diff}。`)
        : t(
            `${first} is ${diff} ${gap} than planned relative to ${second}. `,
            `考虑预设吃势后，${first}相对${second}仍偏${gap} ${diff}。`,
          )}
      {t('Check for planned ease or gathers before adjusting.', '先确认是否需要预留长度或抽褶。')}
    </p>
  )
}
function Details({
  p,
  r,
  t,
  total,
  focus,
  isolated,
}: {
  p: Pattern
  r: Finding
  t: Translate
  total?: Reading
  focus: () => void
  isolated: boolean
}) {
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
        ? (r.cumulative ? t('Start to notch', '起点至剪口') : t('Notch interval', '对位区间')) +
          ' ' +
          (r.interval + 1)
        : t('Expected difference', '预期长度差')
  return (
    <>
      <div className="explain">
        {r.status !== 'pass' && <Explanation {...{ r, total, t, labels }} />}
        {(p.pieces.length > new Set(pair(p, r)).size ||
          p.sizes.length > (r.rule === 'grade' ? 2 : 1)) && (
          <button className="link" onClick={focus}>
            {isolated
              ? t('Show all pieces and sizes', '恢复全部裁片和尺码')
              : t('Isolate pieces and sizes', '只看相关裁片和尺码')}
          </button>
        )}
      </div>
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
          <b>
            {r.cumulative
              ? t('Notch offset', '累计偏移')
              : hasIntervals
                ? t('Interval deviation', '分段偏差')
                : t('Deviation', '偏差')}
          </b>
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
    </>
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
  focus,
  isolated,
  passed,
  tab,
}: Props) {
  const clean = results.filter((r) => r.status === 'pass')
  const rawFlagCount = results.length - clean.length
  const rows: Finding[] = passed ? clean : issues
  function summary() {
    const describe = (r: Finding) => {
      const { a, b, expected, delta } = r
      const size = (i: number) => local(p.sizes[i], t)
      const sizes = r.rule === 'grade' ? size(r.size - 1) + ' → ' + size(r.size) : size(r.size)
      const section = r.cumulative
        ? t(' · Start to notch ', ' · 起点至剪口 ') + (r.interval + 1)
        : r.rule === 'balance'
          ? t(' · Section ', ' · 第 ') + (r.interval + 1) + t('', ' 段')
          : ''
      const length = (n: number) => Number(n.toFixed(3)) + ' mm'
      const diff = length(Math.abs(delta))
      const comparison =
        r.rule === 'grade'
          ? t('Change ', '变化 ') + length(a - b)
          : 'A ' + length(a) + ' · B ' + length(b)
      const verdict = severity(r) === 'pass' ? t('Passed', '通过') : t('Review', '复核')
      return [
        [verdict, local(p.seams[r.seam].name, t), sizes, title(r, t) + section].join(' · '),
        r.rule === 'grade'
          ? ''
          : pair(p, r)
              .map(
                (id, i) =>
                  (i ? 'B · ' : 'A · ') +
                  local(p.pieces.find((piece) => piece.id === id)?.name ?? id, t),
              )
              .join('   '),
        comparison +
          ' · ' +
          t('Planned difference ', '预期差 ') +
          length(expected) +
          ' · ' +
          t('Deviation ', '偏差 ') +
          length(delta),
        r.needsEaseReview
          ? t(
              'Confirm the intended extra length in the instructions.',
              '请根据缝制说明确认有意多留的长度。',
            )
          : r.status === 'pass'
            ? ''
            : r.rule === 'grade'
              ? t('Check the size chart.', '请核对尺码表。')
              : t(
                  'Measure this pair again. The difference is ' +
                    diff +
                    ' ' +
                    (delta > 0 ? 'above' : 'below') +
                    ' plan.',
                  '请复量这两条边。A 相对 B 比计划' + (delta > 0 ? '长 ' : '短 ') + diff + '。',
                ),
        r.combined ? t('Overall deviation ', '总长偏差 ') + length(r.combined.delta) : '',
      ]
        .filter(Boolean)
        .join('\r\n')
    }
    const lines = [
      'SeamLint · ' + name,
      t(
        results.length + ' checks · ' + issues.length + ' to review · ' + clean.length + ' passed',
        results.length + ' 项检查 · ' + issues.length + ' 个问题待复核 · ' + clean.length + ' 项通过',
      ),
      t('Warning at ', '提醒 ') +
        limits.warning +
        ' mm · ' +
        t('Error at ', '报错 ') +
        limits.error +
        ' mm',
      t(
        'Only the listed seams were checked. Confirm intentional extra length before editing. Fit still requires a test sew.',
        '仅检查下列缝边。改纸样前请先确认设计是否要求额外长度。是否合身仍需试穿。',
      ),
      ...[...issues, ...clean].map(describe),
    ]
    download(
      name.replace(/\.(svg|json)$/i, '') + '-report.txt',
      'text/plain;charset=utf-8',
      lines.join('\r\n\r\n'),
    )
  }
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
      <div className="resultFile" title={name}>
        {t('File · ', '纸样 · ')}
        {name}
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
                '有些边可以多留长度，请在设置里确认多留多少。',
              )
            : t(
                'If one edge needs extra length, enter the difference in settings.',
                '若一边故意多留了长度，请在设置里填入差值。',
              )}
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
            {!passed && (
              <>
                <p>
                  {t(
                    'The checked seams are within your limits. You can still inspect each measurement.',
                    '已检查的缝边都在当前容差内。你可以逐项查看测量结果。',
                  )}
                </p>
                <button className="outline" onClick={() => tab(true)}>
                  {t('View measurements', '查看测量结果')}
                </button>
              </>
            )}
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
                  {...{ focus, isolated }}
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
        <button className="outline" onClick={summary}>
          <Icon i={Download01Icon} />
          {t('Summary (.txt)', '文字报告 (.txt)')}
        </button>
        <Button
          label={t('Export report', '导出报告')}
          className="outline"
          i={Download01Icon}
          onClick={report}
        >
          {t('Export report', '导出报告')} (.json)
        </Button>
      </div>
    </>
  )
}
