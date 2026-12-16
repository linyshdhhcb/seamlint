import {
  measure,
  inspect,
  type Pattern,
  type Rule,
  type Seam,
  type Point,
  type Limits,
} from './core/index.js'

export type Fault = { rule: Rule; size: number; mm: number }
export const initial: Fault[] = [
  { rule: 'balance', size: 2, mm: 8.4 },
  { rule: 'length', size: 3, mm: 3.6 },
  { rule: 'grade', size: 4, mm: 2.8 },
]
const point = (x: number, y: number): Point => ({ x, y })
const sizes = ['XS', 'S', 'M', 'L', 'XL']
const edge = (piece: string, start: number, count = 1, reverse = false) => ({
  piece,
  start,
  count,
  reverse,
})
const round = (n: number) => Math.round(n * 10000) / 10000

// The sleeve cap is solved against the armhole, independently of the checker.
function capWidth(depth: number, target: number) {
  let lo = 10,
    hi = 300
  for (let i = 0; i < 24; i++) {
    const w = (lo + hi) / 2
    const length = measure(`M0 0 C${w * 0.59} 0 ${w * 0.55} ${depth * 0.83} ${w} ${depth}`)[0].length
    if (length < target) lo = w
    else hi = w
  }
  return round(hi)
}

export function example(faults: Fault[] = initial): Pattern {
  const pieces = [
    {
      id: 'A',
      name: 'Front bodice',
      note: 'Cut 1 on fold',
      fold: true,
      label: point(186, 283),
      grain: [point(94, 162), point(94, 393)] as [Point, Point],
    },
    {
      id: 'B',
      name: 'Back bodice',
      note: 'Cut 1 on fold',
      fold: true,
      label: point(594, 283),
      grain: [point(686, 162), point(686, 393)] as [Point, Point],
    },
    {
      id: 'C',
      name: 'Sleeve',
      note: 'Cut 2 mirrored',
      label: point(218, 650),
      grain: [point(119, 616), point(119, 699)] as [Point, Point],
    },
    {
      id: 'D',
      name: 'Neckband',
      note: 'Cut 1 on fold',
      label: point(606, 647),
      grain: [point(536, 693), point(676, 693)] as [Point, Point],
    },
  ]
  const paths: Pattern['paths'] = { A: [], B: [], C: [], D: [] }
  const side: Seam = {
    name: 'Side seam',
    a: edge('A', 3),
    b: edge('B', 3),
    ease: [0, 0],
    marks: [],
    grade: [6, 6, 6, 6],
  }
  const shoulder: Seam = { name: 'Shoulder', a: edge('A', 1), b: edge('B', 1), ease: [0] }
  const front: Seam = {
    name: 'Front armhole',
    a: edge('A', 2),
    b: edge('C', 0, 1, true),
    ease: [-2, -2],
    marks: [],
  }
  const back: Seam = { name: 'Back armhole', a: edge('B', 2), b: edge('C', 1), ease: [-4] }
  const band: Seam = { name: 'Neckband', a: edge('D', 0), b: edge('D', 2, 1, true), ease: [0] }
  for (let i = 0; i < sizes.length; i++) {
    const n = i - 2
    const offset = (rule: Rule) => faults.find((f) => f.size === i && f.rule === rule)?.mm ?? 0
    const y = 30 - 6 * n,
      under = 210,
      hem = 470 + 6 * n + offset('grade')
    const w = 282 + 12 * n,
      neck = 99 + 3 * n
    const notch = 124 + 3 * n
    side.marks!.push({ a: [notch + offset('balance')], b: [notch] })
    for (const id of ['A', 'B']) {
      const isFront = id === 'A'
      const x = (v: number) => (isFront ? 36 + v : 744 - v)
      const tip = neck + 137 + 5 * n + (isFront ? offset('length') : 0)
      // The last few millimetres of shoulder are only on A for a length fault.
      const depth = isFront ? 92 + 2 * n : 34 + 2 * n
      const d = `M${x(0)} ${y + depth} C${x(55)} ${y + depth} ${x(neck - 10)} ${y + depth * 0.6} ${x(neck)} ${y} L${x(tip)} ${y + 39} C${x(neck + 121 + 5 * n)} ${y + 108} ${x(w - 70)} ${under - 16} ${x(w)} ${under} L${x(w)} ${hem} Q${round(x(w * 0.4))} ${hem + 10} ${x(0)} ${hem + 8} Z`
      paths[id].push(d)
    }
    const a = measure(paths.A[i]),
      b = measure(paths.B[i])
    const depth = 96 + n * 3
    const left = capWidth(depth, a[2].length + 4),
      right = capWidth(depth, b[2].length + 4)
    const base = 620,
      top = base - depth,
      end = 733 + 6 * n,
      c = 218
    paths.C.push(
      `M${round(c - left)} ${base} C${round(c - left * 0.55)} ${round(top + depth * 0.83)} ${round(c - left * 0.59)} ${top} ${c} ${top} C${round(c + right * 0.59)} ${top} ${round(c + right * 0.55)} ${round(top + depth * 0.83)} ${round(c + right)} ${base} L${round(c + right - 22)} ${end} Q${c} ${end + 10} ${round(c - left + 22)} ${end} Z`,
    )
    front.marks!.push({ a: [120], b: [122] })
    const half = round((a[0].length + b[0].length) * 0.46)
    paths.D.push(
      `M${round(606 - half)} ${583 - n * 4} L${round(606 + half)} ${583 - n * 4} L${round(606 + half)} ${719 + n * 4} L${round(606 - half)} ${719 + n * 4} Z`,
    )
  }
  return { width: 780, height: 780, sizes, pieces, paths, seams: [side, shoulder, front, back, band] }
}

export function randomFault(random = Math.random): Fault {
  const rule = (['length', 'balance', 'grade'] as const)[Math.floor(random() * 3)]
  return {
    rule,
    size: rule === 'grade' ? 4 : Math.floor(random() * 5),
    mm: ((random() < 0.5 ? -1 : 1) * (30 + Math.floor(random() * 91))) / 10,
  }
}

export function evaluate(limits: Limits, seed = 42) {
  let state = seed >>> 0
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 32
  }
  let tp = 0,
    tn = 0,
    fp = 0,
    fn = 0
  for (let i = 0; i < 120; i++) {
    const fault = i % 4 === 0 ? undefined : randomFault(random)
    for (const r of inspect(example(fault ? [fault] : []), limits)) {
      const positive =
        fault &&
        r.rule === fault.rule &&
        r.size === fault.size &&
        r.seam === (fault.rule === 'length' ? 1 : 0)
      if (r.status === 'pass') {
        if (positive) fn++
        else tn++
      } else if (positive) tp++
      else fp++
    }
  }
  return { tp, tn, fp, fn, seed }
}
