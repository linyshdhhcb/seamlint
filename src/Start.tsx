import { useEffect, useRef, useMemo, useState } from 'react'
import {
  ArrowRight02Icon,
  ArrowLeft02Icon,
  Upload01Icon,
  PlayCircleIcon,
  LockKeyIcon,
  CheckmarkCircle02Icon,
  RefreshIcon,
  RulerIcon,
} from '@hugeicons/core-free-icons'
import { inspect, type Pattern } from './core'
import { example } from './demo'
import { parsePattern } from './svg'
import { Icon, type Translate } from './shared'
import hoodie from '../examples/freesewing/Hugo38.svg?raw'
import pencil from '../examples/garments/dress_pencil_specification.json?raw'

const tee = example()
const library = [
  {
    p: tee,
    file: 'Boxy Tee.svg',
    label: ['Boxy tee', '宽松 T 恤'],
    note: ['Compare five sizes', '查看 5 个尺码的差异'],
  },
  {
    p: parsePattern(hoodie),
    file: 'Hugo38.svg',
    label: ['Hugo hoodie', 'Hugo 连帽衫'],
    note: ['Check sleeve seams', '检查袖片和衣身的接缝'],
  },
  {
    p: parsePattern(pencil),
    file: 'dress_pencil_specification.json',
    label: ['Pencil dress', '铅笔连衣裙'],
    note: ['Inspect waist joins', '查看腰部的拼接位置'],
  },
]

// Keep only the two M bodice pieces and their side seam. The exercise uses
// the same measurements and inspect() call as the full workspace.
function practice(front: number): Pattern {
  const i = 2,
    side = tee.seams[0]
  return {
    width: 780,
    height: 508,
    sizes: ['M'],
    pieces: tee.pieces.slice(0, 2),
    paths: { A: [tee.paths.A[i]], B: [tee.paths.B[i]] },
    seams: [
      { name: side.name, a: side.a, b: side.b, ease: side.ease, marks: [{ a: [front], b: [124] }] },
    ],
  }
}

function Comparison({
  t,
  front,
  whole,
  change,
}: {
  t: Translate
  front: number
  whole: boolean
  change?: (v: number) => void
}) {
  const [total, interval] = useMemo(() => inspect(practice(front)), [front])
  const gap = Math.abs(interval.delta)
  const tone = whole ? 'var(--accent)' : gap ? 'var(--error)' : 'var(--pass)'
  const message = whole
    ? t('Both side seams measure 260 mm.', '两条侧缝都是 260 mm。')
    : gap
      ? t('The notches are ' + gap + ' mm apart.', '两个剪口错开了 ' + gap + ' mm。')
      : t('Both notches line up.', '两个剪口对齐了。')
  return (
    <figure className="comparison">
      <div className="compareTop">
        <span>
          <Icon i={RulerIcon} size={18} />
          {t('Tee side seam · M', 'T 恤侧缝 · M 码')}
        </span>
        {change && (
          <div className="beforeAfter">
            <button aria-pressed={!!gap} onClick={() => change(132.4)}>
              {t('Before', '对齐前')}
            </button>
            <button aria-pressed={!gap} onClick={() => change(124)}>
              {t('After', '对齐后')}
            </button>
          </div>
        )}
      </div>
      <svg className="paperDemo" viewBox="0 0 780 512" role="img" aria-label={message}>
        {['A', 'B'].map((id, i) => {
          const x = i ? 462 : 318,
            dir = i ? 1 : -1,
            y = 210 + (i ? 124 : front),
            cx = i ? 615 : 165
          const outline = tee.paths[id][2]
          const value = whole ? (i ? total.b : total.a) : i ? 124 : front
          return (
            <g key={id} className={'cut' + id}>
              <path
                d={outline}
                fill="currentColor"
                fillOpacity=".095"
                stroke="currentColor"
                strokeWidth="2.8"
              />
              <path
                d={outline}
                transform={`translate(${cx * 0.078} 16) scale(.922 .935)`}
                fill="none"
                stroke="currentColor"
                strokeOpacity=".66"
                strokeDasharray="6 5"
                strokeWidth="1.6"
              />
              <path
                d={`M${cx + dir * 73} 191v211m-8-201l8-10 8 10m-16 191 8 10 8-10`}
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              />
              <text x={cx} y="239" fontSize="38" fontWeight="680">
                {id}
              </text>
              <text x={cx} y="274" fontSize="22">
                {i ? t('Back', '后片') : t('Front', '前片')}
              </text>
              <path d={`M${x} 210V470`} stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
              <path
                d={`M${x} 210V${whole ? 470 : y}`}
                stroke={tone}
                strokeWidth="6"
                strokeLinecap="round"
              />
              <circle cx={x} cy="210" r="6" fill={tone} stroke="var(--surface)" strokeWidth="2" />
              <g transform={`translate(${x} ${whole ? 470 : y})`}>
                <path d={`M0 0h${-dir * 72}`} stroke={tone} strokeWidth="2" strokeDasharray="5 4" />
                <path d={`M0 -9L${dir * 15} 0 0 9Z`} fill={tone} />
                <text x={dir * 94} y="7" fontSize="21" fontWeight="600" style={{ fill: 'var(--ink)' }}>
                  {value} mm
                </text>
              </g>
            </g>
          )
        })}
        {!whole && (
          <g transform="translate(390 272)">
            <path d="M0 24V58" stroke={tone} strokeWidth="2" />
            <rect
              x="-64"
              y="-23"
              width="128"
              height="47"
              rx="12"
              fill="var(--surface)"
              stroke={tone}
              strokeWidth="2"
            />
            <text fontSize="25" fontWeight="680" y="9" style={{ fill: tone }}>
              {gap} mm
            </text>
          </g>
        )}
      </svg>
      <figcaption aria-live="polite">
        {whole ? t('Underarm to hem', '从腋下到下摆') : t('Underarm to notch', '从腋下到剪口')}
        <span>{message}</span>
      </figcaption>
    </figure>
  )
}

type Props = {
  t: Translate
  resume?: () => void
  learn: boolean
  begin: () => void
  home: () => void
  upload: () => void
  guide: () => void
  manual: () => void
  open: (p: Pattern, name: string) => void
}
export function Start({ t, learn, begin, home, upload, guide, manual, open, resume }: Props) {
  const [front, setFront] = useState(132.4)
  const [step, setStep] = useState(1)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (learn) {
      heading.current?.closest('main')?.scrollTo(0, 0)
      heading.current?.focus({ preventScroll: true })
    }
  }, [learn, step])
  const aligned = front === 124
  const title = learn
    ? step === 1
      ? t('Start with the side seams', '先看两条侧缝')
      : step === 2
        ? t('Line up the notches', '让两个剪口对齐')
        : t('The two pieces match', '这两片能对齐了')
    : t('Will your seams line up?', '纸样上的缝边，能对齐吗？')
  const subtitle =
    step === 1
      ? t(
          'These are the front and back of a T-shirt. Sew the highlighted edges together from the underarm to the hem. Both are 260 mm long. What happens halfway down?',
          '左边是 T 恤前片，右边是后片。要把两条高亮的边从腋下缝到下摆。它们都长 260 mm，中间也能对上吗？',
        )
      : step === 2
        ? t(
            'A notch is a small mark that helps you line up fabric. The back notch is 124 mm from the underarm. Move the front notch to match it.',
            '剪口是缝衣服时用来对齐两片布的小记号。后片剪口离腋下 124 mm，拖动滑块，让前片剪口和它对齐。',
          )
        : t(
            'Both notches are 124 mm from the underarm. The remaining 136 mm also match. On your own pattern, check that any extra length is intentional before moving a notch.',
            '两个剪口都离腋下 124 mm，剩下的 136 mm 也一样长。检查自己的纸样时，先确认有没有特意多留的长度，再决定是否移动剪口。',
          )
  return (
    <main className={'start' + (learn ? ' lesson' : '')}>
      <section className="intro">
        <div className="introCopy">
          {learn && (
            <div className="steps">
              <button onClick={step === 1 ? home : () => setStep(step - 1)}>
                <Icon i={ArrowLeft02Icon} />
                {step === 1 ? t('Home', '首页') : t('Back', '上一步')}
              </button>
              <span>
                {t('Step ', '第 ')}
                {step} / 3{t('', ' 步')}
              </span>
            </div>
          )}
          <h1 tabIndex={-1} key={title} ref={heading}>
            {learn ? (
              title
            ) : (
              <>
                {t('Will your seams ', '纸样上的缝边，')}
                <br />
                {t('line up?', '能对齐吗？')}
              </>
            )}
          </h1>
          <p>
            {learn
              ? subtitle
              : t(
                  'Check your sewing pattern before cutting fabric. See if the edges you’ll sew together match in length and whether their alignment marks line up.',
                  '纸样是裁布用的模板。用 SeamLint 看看要缝在一起的两条边是否一样长，对齐用的小记号（剪口）有没有错位。',
                )}
          </p>
          {learn && step === 2 && (
            <div className="slideMark">
              <label htmlFor="frontMark">
                {t('Front notch', '前片剪口位置')}
                <b>{front.toFixed(1)} mm</b>
              </label>
              <input
                type="range"
                id="frontMark"
                min="114"
                max="134"
                value={front}
                step="0.1"
                onChange={(e) => setFront(+e.target.value)}
              />
              <div>
                <span>114</span>
                <span>124</span>
                <span>134</span>
              </div>
            </div>
          )}
          <div className="startActions">
            {!learn ? (
              <>
                <button className="primary" onClick={begin}>
                  <Icon i={PlayCircleIcon} size={21} />
                  {t('Try the guided example', '跟着示例试一遍')}
                </button>
                <button className="outline" onClick={upload}>
                  <Icon i={Upload01Icon} />
                  {t('Import pattern', '导入我的纸样')}
                </button>
              </>
            ) : (
              <>
                <button
                  className="primary"
                  onClick={() => {
                    if (step === 2 && !aligned) setFront(124)
                    else if (step === 3) {
                      if (resume) resume()
                      else open(practice(124), 'Tee-side-seam.svg')
                    } else {
                      if (step === 1) setFront(132.4)
                      setStep(step + 1)
                    }
                  }}
                >
                  {step === 1
                    ? t('Compare notches', '比较剪口位置')
                    : step === 2
                      ? aligned
                        ? t('Check the result', '验证结果')
                        : t('Align at 124 mm', '对齐到 124 mm')
                      : resume
                        ? t('Resume workspace', '返回工作台')
                        : t('Open checked example', '在工作台查看结果')}
                  <Icon i={step === 2 && !aligned ? CheckmarkCircle02Icon : ArrowRight02Icon} />
                </button>
                {step === 3 ? (
                  <button className="outline" onClick={upload}>
                    {t('Import pattern', '导入我的纸样')}
                  </button>
                ) : (
                  step === 2 && (
                    <button className="link" onClick={() => setFront(132.4)}>
                      <Icon i={RefreshIcon} size={16} />
                      {t('Reset', '重置')}
                    </button>
                  )
                )}
              </>
            )}
          </div>
          {!learn || step === 3 ? (
            <>
              <div className="privacy">
                <Icon i={LockKeyIcon} size={16} />
                {t('Files stay on this device.', '文件只在本机处理。')}{' '}
                <button className="link" onClick={guide}>
                  {t('Supported PDF, SVG & JSON', '支持哪些 PDF、SVG 和 JSON？')}
                </button>
              </div>
              <button className="byHand" onClick={manual}>
                <Icon i={RulerIcon} size={17} />
                {t('Paper or scan? Enter lengths by hand', '纸质纸样或扫描件？手动输入缝长')}
                <Icon i={ArrowRight02Icon} size={16} />
              </button>
            </>
          ) : (
            <small>{t('Only the practice copy changes.', '练习只修改示例，不会改动你的文件。')}</small>
          )}
        </div>
        <Comparison
          {...{ t, front }}
          whole={learn && step === 1}
          change={learn ? undefined : setFront}
        />
      </section>
      {!learn && (
        <section className="library">
          <h2>{t('Explore sample patterns', '直接打开示例纸样')}</h2>
          <div>
            {library.map(({ p, file, label, note }) => (
              <button key={file} onClick={() => open(p, file)}>
                <svg aria-hidden="true" viewBox={`-16 -16 ${p.width + 32} ${p.height + 32}`}>
                  {p.pieces.map((piece) => (
                    <path
                      key={piece.id}
                      d={p.paths[piece.id][p.sizes.length === 1 ? 0 : 2]}
                      fill="currentColor"
                      fillOpacity=".12"
                      stroke="currentColor"
                      strokeWidth="1.2"
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}
                </svg>
                <span>
                  <b>{t(label[0], label[1])}</b>
                  <small>{t(note[0], note[1])}</small>
                </span>
                <Icon i={ArrowRight02Icon} />
              </button>
            ))}
          </div>
        </section>
      )}
    </main>
  )
}
