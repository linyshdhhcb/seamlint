import { useEffect, useMemo, useRef, useState } from 'react'
import {
  MousePointer01Icon,
  HandIcon,
  MinusSignIcon,
  PlusSignIcon,
  FullScreenIcon,
  GridIcon,
  ArrowExpand01Icon,
  MinimizeScreenIcon,
} from '@hugeicons/core-free-icons'
import {
  measure,
  along,
  route,
  severity,
  type Finding,
  type Pattern,
  type Reading,
  type Point,
  type Edge,
} from './core'
import { Button, local, keyOf, type Translate } from './shared'
import { palette } from './svg'

type BoardProps = {
  fit: number
  p: Pattern
  t: Translate
  active?: Reading
  issues: Finding[]
  pick: (r: Reading) => void
  hidden: string[]
  layers: number[]
  selected: string
  select: (id: string) => void
  wide: boolean
  expand: () => void
}

function ruler(horizontal: boolean, offset: number, scale: number, size: number) {
  const magnitude = 10 ** Math.floor(Math.log10(8 / scale))
  const step = ([1, 2, 5, 10].find((v) => v * magnitude * scale >= 8) ?? 10) * magnitude
  const start = Math.floor(-offset / (step * scale))
  return (
    <div className={horizontal ? 'ruler top' : 'ruler side'}>
      {Array.from({ length: Math.ceil(size / (step * scale)) + 2 }, (_, i) => {
        const value = (start + i) * step
        return (
          <span key={i} style={{ [horizontal ? 'left' : 'top']: offset + scale * value }}>
            {(start + i) % 5 === 0 ? <b>{Number(value.toPrecision(6))}</b> : null}
          </span>
        )
      })}
    </div>
  )
}
export function Board({
  fit,
  p,
  t,
  active,
  issues,
  pick,
  hidden,
  layers,
  selected,
  select,
  wide,
  expand,
}: BoardProps) {
  const box = useRef<HTMLDivElement>(null)
  const [area, setArea] = useState({ w: 850, h: 810 })
  const [grid, setGrid] = useState(true)
  const [pan, setPan] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const drag = useRef<Point | null>(null)
  const compact = area.h < 350 && area.w > 420
  const scale =
    Math.max(
      0.0001,
      Math.min((area.w - (compact ? 140 : 40)) / p.width, (area.h - (compact ? 42 : 128)) / p.height),
    ) * zoom
  const x = (area.w - p.width * scale) / 2 + offset.x,
    y = (area.h - p.height * scale) / 2 + offset.y
  const geometry = useMemo(
    () => Object.fromEntries(p.pieces.map(({ id }) => [id, p.paths[id].map(measure)])),
    [p],
  )
  const mid = Math.floor(p.sizes.length / 2)
  const focus = layers.includes(mid) ? mid : layers[0]
  function reset() {
    setZoom(1)
    setOffset({ x: 0, y: 0 })
  }
  useEffect(reset, [fit])
  function magnify(factor: number, dx = 0, dy = 0) {
    const z = Math.max(0.35, Math.min(8, zoom * factor))
    setZoom(z)
    setOffset({ x: dx + ((offset.x - dx) * z) / zoom, y: dy + ((offset.y - dy) * z) / zoom })
  }
  useEffect(() => {
    const element = box.current!
    const observer = new ResizeObserver(() =>
      setArea({ w: element.clientWidth, h: element.clientHeight }),
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey) return
      if (e.key === '0') reset()
      if (e.key === 'Escape' && wide) expand()
      if (e.key === 'h') setPan(true)
      if (e.key === 'v') setPan(false)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [wide, expand])
  const pos = (edge: Edge, i: number, distance: number) => along(geometry[edge.piece][i], edge, distance)
  const visible = (edge: Edge, i: number) => layers.includes(i) && !hidden.includes(edge.piece)
  const overlay = [...issues]
  const badges: Point[] = []
  if (active?.status === 'pass') overlay.push(active)
  const spacing = 20 * scale * 2 ** Math.ceil(Math.log2(12 / (20 * scale)))
  return (
    <main className={'board' + (compact ? ' compact' : '')} aria-label={t('Pattern canvas', '纸样画布')}>
      {ruler(true, x, scale, area.w)}
      {ruler(false, y, scale, area.h)}
      <span className="origin">mm</span>
      <div
        className={'paper' + (pan ? ' pan' : '')}
        ref={box}
        style={{
          backgroundSize: spacing + 'px ' + spacing + 'px',
          backgroundPosition: x - spacing / 2 + 'px ' + (y - spacing / 2) + 'px',
          backgroundImage: grid ? undefined : 'none',
        }}
        onWheel={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          magnify(
            Math.exp(-e.deltaY * 0.0015),
            e.clientX - rect.left - area.w / 2,
            e.clientY - rect.top - area.h / 2,
          )
        }}
        onPointerDown={(e) => {
          if (!pan && e.button !== 1 && e.target !== e.currentTarget && e.pointerType !== 'touch') return
          drag.current = { x: e.clientX - offset.x, y: e.clientY - offset.y }
          if (e.pointerType !== 'touch') e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (drag.current) setOffset({ x: e.clientX - drag.current.x, y: e.clientY - drag.current.y })
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onClick={(e) => {
          if (e.target === e.currentTarget) select('')
        }}
      >
        <svg
          className="draft"
          width={p.width * scale}
          height={p.height * scale}
          style={{ left: x, top: y }}
          viewBox={`0 0 ${p.width} ${p.height}`}
        >
          <defs>
            <marker
              id="grain"
              orient="auto-start-reverse"
              markerWidth="10"
              markerHeight="10"
              refX="8"
              refY="5"
            >
              <path d="M0 1 L8 5 L0 9" fill="none" stroke="var(--lineArt)" strokeWidth="1.25" />
            </marker>
          </defs>
          {p.pieces
            .filter((piece) => !hidden.includes(piece.id))
            .map((piece) => {
              const { id, grain, label } = piece
              const start = geometry[id][focus][0].start
              const outline = p.paths[id][focus]
              return (
                <g
                  key={id}
                  className={'piece ' + (selected === id ? 'selected' : '')}
                  onClick={() => {
                    if (!pan) select(selected === id ? '' : id)
                  }}
                >
                  <path d={outline} className="silhouette" />
                  {p.paths[id].map(
                    (d, i) =>
                      layers.includes(i) && (
                        <path
                          key={i}
                          d={d}
                          fill="none"
                          stroke={palette[i]}
                          vectorEffect="non-scaling-stroke"
                          strokeWidth={i === focus ? 2 : 1.25}
                          opacity={i === focus ? 1 : 0.87}
                        />
                      ),
                  )}
                  {grain && (
                    <line
                      x1={grain[0].x}
                      x2={grain[1].x}
                      y1={grain[0].y}
                      y2={grain[1].y}
                      markerEnd="url(#grain)"
                      markerStart="url(#grain)"
                      stroke="var(--lineArt)"
                      strokeWidth="1.45"
                    />
                  )}
                  {piece.fold && (
                    <g
                      transform={`translate(${start.x + (start.x < label.x ? 17 : -17)} ${label.y}) rotate(-90)`}
                    >
                      <path d="M-100 0H-55 M55 0H100" stroke="var(--lineArt)" strokeDasharray="5 4" />
                      <text className="fold" y={4}>
                        {t('FOLD', '对折线')}
                      </text>
                    </g>
                  )}
                  <g transform={`translate(${label.x} ${label.y})`}>
                    <text className="letter" y="-17">
                      {id}
                    </text>
                    <text className="pieceName" y="10">
                      {local(piece.name, t)}
                    </text>
                    <text className="cut" y="33">
                      {local(piece.note, t)}
                    </text>
                  </g>
                </g>
              )
            })}
          {p.seams.map(
            (s, k) =>
              s.marks &&
              (['a', 'b'] as const).map((which) => {
                const edge = s[which]
                const { sections } = route(edge, (id) => geometry[id][focus])
                return s.marks![focus][which].map((d, j) => {
                  const section = sections.find((x) => d <= x.to)
                  if (!section || !visible(section.span, focus)) return null
                  const local = d - section.from
                  const q = pos(section.span, focus, local),
                    v = pos(section.span, focus, Math.max(0, local - 0.1))
                  return (
                    <path
                      key={k + which + j}
                      transform={`translate(${q.x} ${q.y}) rotate(${(Math.atan2(q.y - v.y, q.x - v.x) * 180) / Math.PI})`}
                      d="M0 -9V9"
                      fill="none"
                      stroke="var(--ink)"
                      strokeWidth={2}
                    />
                  )
                })
              }),
          )}
          {overlay.map((r, k) => {
            const { a, b, marks } = p.seams[r.seam],
              i = r.size
            if (!layers.includes(i)) return null
            const on = !!active && keyOf(r) === keyOf(active)
            const status = severity(r)
            const color = 'var(--' + status + ')'
            const refs: [Edge, number, number[] | undefined][] =
              r.rule === 'grade'
                ? [
                    [b, i, undefined],
                    [b, i - 1, undefined],
                  ]
                : [
                    [a, i, marks?.[i].a],
                    [b, i, marks?.[i].b],
                  ]
            const traces = refs.flatMap(([e, j, m]) => {
              const { sections, total } = route(e, (id) => geometry[id][j])
              const start = r.interval > 0 && !r.cumulative ? m![r.interval - 1] : 0
              const end = r.interval >= 0 ? (m![r.interval] ?? total) : total
              return sections.flatMap(({ span, from, to }) => {
                const lo = Math.max(start, from),
                  hi = Math.min(end, to)
                if (!visible(span, j) || hi <= lo) return []
                const pts = Array.from({ length: 41 }, (_, n) =>
                  pos(span, j, lo - from + ((hi - lo) * n) / 40),
                )
                return [
                  {
                    pts,
                    atNotch: r.cumulative && hi === end,
                    mark: pts[
                      r.cumulative
                        ? 40
                        : r.combined
                          ? 20
                          : r.rule === 'balance'
                            ? r.interval === 0
                              ? 40
                              : 0
                            : r.rule === 'grade'
                              ? 31
                              : m
                                ? 12
                                : 20
                    ],
                  },
                ]
              })
            })
            if (!traces.length) return null
            const q = (traces.find((trace) => trace.atNotch) ?? traces[0]).mark
            const preferredX =
                r.rule === 'length'
                  ? 0
                  : (q.x < p.width / 2 ? 1 : -1) * Math.min(34, p.width * scale * 0.045),
              preferredY = r.rule === 'length' ? -28 : 0
            // Keep nearby issue numbers individually clickable at fit scale.
            let dx = preferredX,
              dy = preferredY
            const px = q.x * scale,
              py = q.y * scale
            if (overlay.length <= 100) {
              for (let n = 0; n < 25; n++) {
                const angle = (n * Math.PI) / 4
                const radius = Math.ceil(n / 8) * 28
                const u = preferredX + radius * Math.cos(angle),
                  v = preferredY + radius * Math.sin(angle)
                if (
                  px + x + u < 13 ||
                  px + x + u > area.w - 13 ||
                  py + y + v < 13 ||
                  py + y + v > area.h - 13
                )
                  continue
                if (badges.some((b) => Math.hypot(b.x - px - u, b.y - py - v) < 26)) continue
                dx = u
                dy = v
                break
              }
              badges.push({ x: px + dx, y: py + dy })
            }
            dx /= scale
            dy /= scale
            return (
              <g
                key={keyOf(r)}
                className="trace"
                onClick={() => pick(r)}
                style={{
                  color: status === 'warning' ? '#d77a06' : status === 'error' ? '#e23e51' : color,
                }}
              >
                {traces.map(({ pts, mark }, j) => (
                  <g key={j}>
                    <polyline
                      points={pts.map((q) => q.x + ',' + q.y).join(' ')}
                      stroke="currentColor"
                      opacity={on ? 1 : 0.8}
                      fill="none"
                      vectorEffect="non-scaling-stroke"
                      strokeWidth={on ? 3.5 : 2.5}
                      strokeLinecap="round"
                    />
                    <circle
                      cx={mark.x}
                      cy={mark.y}
                      r={4.5 / scale}
                      fill="currentColor"
                      stroke="var(--surface)"
                      strokeWidth={1.5 / scale}
                    />
                  </g>
                ))}
                <line
                  x1={q.x}
                  y1={q.y}
                  x2={q.x + dx}
                  y2={q.y + dy}
                  stroke="currentColor"
                  strokeWidth={1.5 / scale}
                />
                <g transform={`translate(${q.x + dx} ${q.y + dy}) scale(${1 / scale})`}>
                  {on && <circle r="17" fill="currentColor" opacity=".18" />}
                  <circle r="11.5" fill="currentColor" stroke="var(--surface)" strokeWidth="2" />
                  <text y="4" fill="white" fontSize="12" fontWeight="700">
                    {status === 'pass' ? '✓' : k + 1}
                  </text>
                </g>
              </g>
            )
          })}
        </svg>
      </div>
      <div className="tools floating">
        <Button
          label={t('Select (V)', '选择 (V)')}
          i={MousePointer01Icon}
          aria-pressed={!pan}
          onClick={() => setPan(false)}
        />
        <Button
          label={t('Pan (H)', '平移 (H)')}
          i={HandIcon}
          aria-pressed={pan}
          onClick={() => setPan(true)}
        />
        <i />
        <Button
          label={t('Dot grid', '点阵网格')}
          i={GridIcon}
          aria-pressed={grid}
          onClick={() => setGrid(!grid)}
        />
      </div>
      <div className="wideBtn floating">
        <Button
          i={wide ? MinimizeScreenIcon : ArrowExpand01Icon}
          label={t(wide ? 'Exit full canvas' : 'Full canvas', wide ? '退出全屏画布' : '全屏画布')}
          onClick={expand}
        />
      </div>
      <div className="zoom floating">
        <Button i={MinusSignIcon} label={t('Zoom out', '缩小')} onClick={() => magnify(0.8)} />
        <button className="mono" onClick={reset} title={t('Reset zoom', '重置缩放')}>
          {Math.round(zoom * 100)}%
        </button>
        <Button i={PlusSignIcon} label={t('Zoom in', '放大')} onClick={() => magnify(1.25)} />
        <i />
        <Button label={t('Fit pattern (0)', '适应画布 (0)')} i={FullScreenIcon} onClick={reset} />
      </div>
    </main>
  )
}
