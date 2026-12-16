import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Cancel01Icon,
  Download01Icon,
  Upload01Icon,
  ShuffleIcon,
  Analytics01Icon,
} from '@hugeicons/core-free-icons'
import { defaults, type Limits, type Pattern } from './core'
import { evaluate } from './demo'
import { Button, repo, local, type Translate } from './shared'

export type Modal = 'pdf' | 'manual' | 'lab' | 'help' | 'import' | 'settings' | 'file'
export function Dialog({
  title,
  close,
  t,
  children,
}: {
  title: string
  close: () => void
  t: Translate
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={close}
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <section>
        <div className="heading">
          <h2>{title}</h2>
          <Button i={Cancel01Icon} label={t('Close', '关闭')} onClick={close} />
        </div>
        {children}
      </section>
    </dialog>
  )
}

const externalExamples = import.meta.glob<string>('../examples/freesewing/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
})
const garmentExamples = import.meta.glob<string>('../examples/garments/*.json', {
  query: '?raw',
  import: 'default',
  eager: true,
})
export function FileActions({
  openDesign,
  t,
  save,
  upload,
  example,
}: {
  t: Translate
  save: () => void
  upload: () => void
  example: (clean: boolean) => void
  openDesign: (file: string, source: string) => void
}) {
  return (
    <div className="actions">
      <button onClick={() => example(false)}>
        {t('Boxy Tee · 3 example issues', '宽松 T 恤 · 3 个示例问题')}
      </button>
      <button onClick={() => example(true)}>
        {t('Boxy Tee · clean reference', '宽松 T 恤 · 无错误参考版')}
      </button>
      <fieldset className="designs">
        <legend>FreeSewing 4.10.2</legend>
        <p>
          {t(
            'Selected seams only. Check the fit and intended ease separately.',
            '仅检查选定缝边。请另行复核合体性和预设吃势。',
          )}
        </p>
        <div>
          {Object.entries(externalExamples).map(([path, svg]) => {
            const file = path.split('/').at(-1)!
            return (
              <button key={file} onClick={() => openDesign(file, svg)}>
                {file.replace(/\d+\.svg$/, '')}
              </button>
            )
          })}
        </div>
        <a href={repo + '/blob/main/docs/freesewing.md'} target="_blank" rel="noreferrer">
          {t('Coverage and results', '检查范围与实测结果')} ↗
        </a>
      </fieldset>
      <fieldset className="designs">
        <legend>{t('JSON patterns', 'JSON 纸样')}</legend>
        <div>
          {Object.entries(garmentExamples).map(([path, json]) => {
            const file = path.split('/').at(-1)!
            return (
              <button key={file} onClick={() => openDesign(file, json)}>
                {file === 'dress.json'
                  ? t('FoldCraft dress', 'FoldCraft 连衣裙')
                  : file === 'tee.json'
                    ? t('GPG tee', 'GPG T 恤')
                    : file === 'dress_pencil_specification.json'
                      ? t('GarmentCode pencil dress', 'GarmentCode 铅笔连衣裙')
                      : t('GarmentCode hoodie', 'GarmentCode 连帽衫')}
              </button>
            )
          })}
        </div>
        <a href={repo + '/blob/main/docs/garments.md'} target="_blank" rel="noreferrer">
          {t('Formats and results', '格式与实测结果')} ↗
        </a>
      </fieldset>
      <Button i={Upload01Icon} label={t('Import pattern', '导入纸样')} onClick={upload}>
        {t('Import pattern', '导入纸样')}
      </Button>
      <Button i={Download01Icon} label={t('Save current SVG', '保存当前 SVG')} onClick={save}>
        {t('Save current SVG', '保存当前 SVG')}
      </Button>
    </div>
  )
}
export function Settings({
  pattern,
  limits,
  t,
  save,
}: {
  limits: Limits
  t: Translate
  pattern: Pattern
  save: (l: Limits, p: Pattern) => void
}) {
  const fields = (l: Limits) => ({ warning: String(l.warning), error: String(l.error) })
  const [values, setValues] = useState(() => fields(limits))
  const [seamIndex, chooseSeam] = useState(0)
  const [ease, setEase] = useState(() => pattern.seams.map((s) => s.ease.map(String)))
  const [confirmed, confirmEase] = useState(() => pattern.seams.map((s) => !!s.easeConfirmed))
  const current = pattern.seams[seamIndex]
  const invalidEase = ease.some((row) =>
    row.some((value) => !value || !Number.isFinite(+value) || Math.abs(+value) > 100000),
  )
  const warning = Number(values.warning),
    error = Number(values.error)
  const valid =
    warning >= 0.1 &&
    warning < error &&
    error <= 999 &&
    [warning, error].every((n) => Number.isInteger(n * 10))
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (valid && !invalidEase)
          save(
            { warning, error },
            {
              ...pattern,
              seams: pattern.seams.map((s, i) => ({
                ...s,
                ease: ease[i].map(Number),
                ...(s.allowEase ? { easeConfirmed: confirmed[i] } : {}),
              })),
            },
          )
      }}
    >
      <p>
        {t(
          'An absolute deviation at or above a threshold triggers that severity. All visible and hidden sizes are checked.',
          '偏差绝对值达到阈值时触发对应等级。检查覆盖全部尺码，包括已隐藏的尺码。',
        )}
      </p>
      {(['warning', 'error'] as const).map((k, i) => (
        <label key={k}>
          {i ? t('Error (mm)', '错误 (mm)') : t('Warning (mm)', '警告 (mm)')}
          <input
            type="number"
            min={0.1}
            max={999}
            step={0.1}
            required
            value={values[k]}
            onChange={(e) => setValues({ ...values, [k]: e.target.value })}
          />
        </label>
      ))}
      <details className="easeEditor">
        <summary>{t('Planned ease by interval', '分段设置预期吃势')}</summary>
        <p>
          {t(
            'Enter the intended first edge minus second edge in mm, for every size. Use only known design values.',
            '填写第一条边减第二条边的设计差值（mm），应用到所有尺码。请根据制版说明填写。',
          )}
        </p>
        <select
          aria-label={t('Seam', '缝边')}
          value={seamIndex}
          onChange={(e) => chooseSeam(+e.target.value)}
        >
          {pattern.seams.map((s, i) => (
            <option key={i} value={i}>
              {local(s.name, t)}
            </option>
          ))}
        </select>
        <p>
          {[current.a, current.b]
            .map((edge) => [edge, ...(edge.join ?? [])].map((v) => v.piece).join(' + '))
            .map((x) => '(' + x + ')')
            .join(' − ')}
        </p>
        {ease[seamIndex].map((value, i) => (
          <label key={i}>
            {t('Interval ', '区间 ')}
            {i + 1}
            <input
              type="number"
              step="any"
              required
              value={value}
              onChange={(e) =>
                setEase(
                  ease.map((row, j) =>
                    j === seamIndex ? row.map((v, k) => (k === i ? e.target.value : v)) : row,
                  ),
                )
              }
            />
          </label>
        ))}
        {current.allowEase && (
          <label>
            {t('Planned ease confirmed', '已核对预期吃势')}
            <input
              type="checkbox"
              checked={confirmed[seamIndex]}
              onChange={(e) =>
                confirmEase(confirmed.map((v, i) => (i === seamIndex ? e.target.checked : v)))
              }
            />
          </label>
        )}
      </details>
      {invalidEase && (
        <p className="error">{t('Check all ease values.', '请检查所有缝边的吃势数值。')}</p>
      )}
      {!valid && (
        <p className="error">
          {t(
            'Use 0.1–999 mm in steps of 0.1. Warning must be below error.',
            '请输入 0.1 至 999 毫米，最多一位小数。警告阈值须低于错误阈值。',
          )}
        </p>
      )}
      <div className="buttons">
        <button type="button" onClick={() => setValues(fields(defaults))}>
          {t('Reset thresholds', '重置阈值')}
        </button>
        <button className="primary" disabled={!valid || invalidEase}>
          {t('Apply & run', '应用并检查')}
        </button>
      </div>
    </form>
  )
}
export function Lab({ t, limits, inject }: { t: Translate; limits: Limits; inject: () => void }) {
  const [score, setScore] = useState<ReturnType<typeof evaluate>>()
  const [busy, setBusy] = useState(false)
  const current = useRef<Worker | null>(null)
  useEffect(() => () => current.current?.terminate(), [])
  function run() {
    setBusy(true)
    let worker: Worker
    try {
      worker = new Worker(new URL('./benchmark.worker.ts', import.meta.url), { type: 'module' })
      current.current = worker
    } catch {
      setScore(evaluate(limits))
      setBusy(false)
      return
    }
    worker.onmessage = (e) => {
      setScore(e.data)
      setBusy(false)
      worker.terminate()
    }
    worker.onerror = () => {
      setScore(evaluate(limits))
      setBusy(false)
      worker.terminate()
    }
    worker.postMessage(limits)
  }
  function pct(n: number, total: number) {
    return total ? ((100 * n) / total).toFixed(1) + '%' : '—'
  }
  return (
    <>
      <p>
        {t(
          'Inject one random shoulder, notch or grading fault into a clean Boxy Tee. This replaces the current canvas.',
          '在无错误的 T 恤示例中随机植入一处肩缝、对位或放码偏差，替换当前画布。',
        )}
      </p>
      <Button i={ShuffleIcon} label={t('Inject fault', '植入异常')} className="outline" onClick={inject}>
        {t('Inject fault', '植入异常')}
      </Button>
      <h3>{t('Synthetic benchmark', '合成数据评估')}</h3>
      <p>
        {t(
          '120 Boxy Tee patterns, 90 injected faults, seed 42. A hit must match the seam, rule and size. These results only describe this fixture.',
          '120 份 T 恤纸样，90 处植入异常，种子 42。缝边、规则和尺码同时匹配才算命中。评估仅适用于此合成样本。',
        )}
      </p>
      {score && (
        <div className="scores">
          {[
            [
              t('Accuracy', '准确率'),
              pct(score.tp + score.tn, score.tp + score.tn + score.fp + score.fn),
            ],
            [t('Precision', '精确率'), pct(score.tp, score.tp + score.fp)],
            [t('Recall', '召回率'), pct(score.tp, score.tp + score.fn)],
            [t('False positive rate', '误报率'), pct(score.fp, score.fp + score.tn)],
          ].map(([k, v]) => (
            <div key={k}>
              {k}
              <b className="mono">{v}</b>
            </div>
          ))}
          <small>
            TP {score.tp} · TN {score.tn} · FP {score.fp} · FN {score.fn}
          </small>
        </div>
      )}
      <Button
        label={t('Run benchmark', '运行评估')}
        disabled={busy}
        className="primary"
        i={Analytics01Icon}
        onClick={run}
      >
        {busy ? t('Checking…', '评估中…') : t('Run benchmark', '运行评估')}
      </Button>
    </>
  )
}
export function Guide({ t, practice }: { t: Translate; practice: () => void }) {
  return (
    <>
      <p>
        {t(
          'SeamLint compares the edges you plan to sew together. Try lining up two pieces of a T-shirt before opening your own pattern.',
          'SeamLint 帮你检查纸样上要缝在一起的两条边。没有纸样也可以先拿 T 恤练习，试着对齐前片和后片。',
        )}
      </p>
      <p>
        {t(
          'Open a sample or import a supported file. Checks run automatically. Pick a numbered marker to see the two edges and the difference in millimetres.',
          '选择示例或导入支持的文件后，系统会自动检查。点图上的编号，看要拼接的两条边相差多少毫米。',
        )}
      </p>
      <p>
        {t(
          'Click a size to isolate it or use the eye to toggle a layer. Drag the background to pan. Scroll to zoom.',
          '点击尺码单独显示，用眼睛图标切换图层。拖动画布平移，滚轮缩放。',
        )}
      </p>
      <div className="guide">
        <p>
          <strong>{t('Notch', '剪口')}</strong>
          {t(
            'A small mark showing where two fabric pieces should meet.',
            '布片边缘用于对齐的小记号。两条边总长相同，剪口也可能错位。',
          )}
        </p>
        <p>
          <strong>{t('Ease', '吃势')}</strong>
          {t(
            'Extra length you intentionally sew into a shorter edge. Set the target in Check settings before changing the pattern.',
            '有时一条边会特意多留一些长度，缝制时把它均匀分配到另一条边上。在检查设置里填入预期差值，再判断是否要改纸样。',
          )}
        </p>
        <p>
          <strong>{t('Grading', '放码')}</strong>
          {t(
            'How the pattern changes from one size to the next.',
            '从一个尺码到相邻尺码时，纸样各部位尺寸的变化。',
          )}
        </p>
      </div>
      <button className="primary" onClick={practice}>
        {t('Try the guided example', '跟着示例试一遍')}
      </button>
      <p className="mono">
        V {t('Select', '选择')}　H {t('Pan', '平移')}　0 {t('Fit', '适应画布')}
      </p>
      <a href={repo + '/blob/main/docs/format.md'} target="_blank" rel="noreferrer">
        {t('SVG format and examples', 'SVG 格式及示例')} ↗
      </a>
    </>
  )
}
