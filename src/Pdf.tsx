import { useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { MinusSignIcon, PlusSignIcon, ArrowRight02Icon, RefreshIcon } from '@hugeicons/core-free-icons'
import { Button, Icon, type Translate } from './shared'
import { extractLines, suggestSides, type Line } from './pdfLines'
import { maxTilePages, scanTiles } from './pdfScan'
import { grayscale, trace } from './raster'
import type { Assembly } from './pdfTiles'
import { Manual } from './Manual'
import { type Limits } from './core'
import { type Sheet, display } from './measurements'
import './pdf.css'

type Document = { pdf: typeof import('pdfjs-dist'); doc: PDFDocumentProxy }
type Page = {
  index: number
  width: number
  height: number
  lines: Line[]
  image?: boolean
  clipped: number
  layers: Map<string, string>
}
type Pick = { scan: boolean; line: Line; page: number; layer: string }
const mm = (length: number) => length.toFixed(2) + ' mm'
const commonLayer = (name: string) => /\ball sizes\b|全部尺码|所有尺码/i.test(name)

export function Pdf({
  file,
  t,
  limits,
  manual,
}: {
  file: File
  t: Translate
  limits: Limits
  manual: () => void
}) {
  const [document, setDocument] = useState<Document>()
  const [page, setPage] = useState<Page>()
  const [index, go] = useState(1)
  const [assembly, setAssembly] = useState<Assembly>()
  const [progress, report] = useState(0)
  const [noMatch, reject] = useState(false)
  const [grid, showGrid] = useState(true)
  const [detected, detect] = useState<ReturnType<typeof trace>>()
  const [useScan, toggleScan] = useState(true)
  const [confirmed, confirmScale] = useState(false)
  const [overlay, showOverlay] = useState(true)
  const scanner = useRef<AbortController | null>(null)
  const merged = index === 0 ? assembly : undefined
  useEffect(() => () => scanner.current?.abort(), [])
  const [layer, filter] = useState('')
  const [failed, fail] = useState(false)
  const [zoom, scale] = useState(1)
  const [picked, choose] = useState<Pick[]>([])
  const [hover, highlight] = useState<number>()
  const [sheet, edit] = useState<Sheet>()
  const draft = useRef<{ key: string; sheet: Sheet } | null>(null)
  const [factor, calibrate] = useState(1)
  const pairKey = JSON.stringify([
    factor,
    ...picked.map((p) => [p.page, p.scan, p.line.layer, p.line.id]),
  ])
  const [reference, setReference] = useState('')
  const [ready, painted] = useState(false)
  const preview = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let cancelled = false
    let loading: ReturnType<Document['pdf']['getDocument']> | undefined
    async function open() {
      const pdf = await import('pdfjs-dist')
      pdf.GlobalWorkerOptions.workerSrc = workerSrc
      const data = await file.arrayBuffer()
      if (cancelled) return
      loading = pdf.getDocument({
        data,
        useWorkerFetch: false,
        enableXfa: false,
        maxImageSize: 24000000,
        verbosity: 0,
      })
      const doc = await loading.promise
      if (doc.numPages > 1500) throw Error('Too many pages')
      if (!cancelled) setDocument({ pdf, doc })
    }
    open().catch(() => {
      if (!cancelled) fail(true)
    })
    return () => {
      cancelled = true
      void loading?.destroy()
    }
  }, [file])

  useEffect(() => {
    if (!document || !index) return
    let cancelled = false
    const { pdf, doc } = document
    async function read() {
      const pg = await doc.getPage(index)
      const viewport = pg.getViewport({ scale: 25.4 / 72 })
      const { width, height } = viewport
      if (!(width > 0 && height > 0 && Math.max(width, height) < 30000)) throw Error('Page bounds')
      const config = await doc.getOptionalContentConfig()
      const ops = await pg.getOperatorList({ annotationMode: pdf.AnnotationMode.DISABLE })
      const data = extractLines(pdf, ops, viewport)
      const image = ops.fnArray.some((op, i) => {
        const args = ops.argsArray[i]
        if (op === pdf.OPS.paintImageXObject) return args[1] * args[2] >= 100000
        if (op === pdf.OPS.paintImageMaskXObject || op === pdf.OPS.paintInlineImageXObject)
          return args[0].width * args[0].height >= 100000
        return false
      })
      if (cancelled) return
      const layers = new Map<string, string>()
      for (const l of data.lines)
        if (l.layer) layers.set(l.layer, config?.getGroup(l.layer)?.name || l.layer)
      filter((previous) => (layers.has(previous) ? previous : ''))
      setPage({ ...data, index, width, height, layers, image })
    }
    read().catch(() => {
      if (!cancelled) fail(true)
    })
    return () => {
      cancelled = true
    }
  }, [document, index])

  useEffect(() => {
    if (!page || !document || sheet) return
    if (!index) {
      preview.current?.replaceChildren(...(merged?.raster ? [merged.raster] : []))
      painted(true)
      return
    }
    const { doc, pdf } = document
    let cancelled = false
    let stop: (() => void) | undefined
    async function render() {
      const pg = await doc.getPage(index)
      const config = await doc.getOptionalContentConfig()
      if (cancelled || !preview.current) return
      if (config)
        for (const [id, name] of page!.layers)
          config.setVisibility(id, !layer || id === layer || commonLayer(name), false)
      const natural = pg.getViewport({ scale: 1 })
      const viewport = pg.getViewport({ scale: 2400 / Math.max(natural.width, natural.height) })
      const canvas = window.document.createElement('canvas')
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      const job = pg.render({
        canvas,
        viewport,
        optionalContentConfigPromise: Promise.resolve(config),
        annotationMode: pdf.AnnotationMode.DISABLE,
      })
      stop = () => job.cancel()
      await job.promise
      if (cancelled) return
      preview.current?.replaceChildren(canvas)
      if (page!.image && !page!.layers.size) {
        const result = trace(grayscale(canvas), page!.width, page!.height)
        detect(result)
      }
      painted(true)
    }
    render().catch(() => {
      if (!cancelled) fail(true)
    })
    return () => {
      cancelled = true
      stop?.()
    }
  }, [document, page, index, layer, sheet, merged])

  const fallback = (
    <button className="link" onClick={manual}>
      {t('Enter lengths instead', '手动输入缝长')}
    </button>
  )
  if (failed)
    return (
      <>
        <p className="error" role="alert">
          {t(
            'Unable to read this PDF. Try an unlocked copy or export a single page.',
            '无法读取此 PDF。请换用未加密的文件，或单独导出一页。',
          )}
        </p>
        {fallback}
      </>
    )
  if (sheet)
    return (
      <>
        <button
          className="link"
          onClick={() => {
            draft.current = { key: pairKey, sheet }
            painted(false)
            edit(undefined)
          }}
        >
          {t('Reselect PDF lines', '返回 PDF 重新选线')}
        </button>
        <Manual fromPdf {...{ sheet, t, limits }} update={edit} />
      </>
    )
  if (!document || !page)
    return <p aria-live="polite">{t('Reading PDF on this device…', '正在本机读取 PDF…')}</p>
  const count = document.doc.numPages
  const stitched = t('Joined view', '拼接图')
  const changePage = (n: number) => {
    if (n === index) return
    setPage(undefined)
    detect(undefined)
    toggleScan(true)
    showOverlay(true)
    confirmScale(false)
    painted(false)
    go(n)
    scale(1)
    highlight(undefined)
    if (!n || !index) choose([])
    reject(false)
  }
  async function join() {
    if (!document) return
    const controller = new AbortController()
    scanner.current = controller
    reject(false)
    try {
      const result = assembly ?? (await scanTiles(document.pdf, document.doc, controller.signal, report))
      if (controller.signal.aborted) return
      if (!result) {
        reject(true)
        return
      }
      const config = await document.doc.getOptionalContentConfig()
      if (controller.signal.aborted) return
      const layers = new Map<string, string>()
      for (const l of result.lines)
        if (l.layer) layers.set(l.layer, config?.getGroup(l.layer)?.name || l.layer)
      setAssembly(result)
      changePage(0)
      filter((previous) =>
        layers.has(previous) ? previous : ([...layers].find(([, n]) => n === 'M')?.[0] ?? ''),
      )
      setPage({ ...result, index: 0, clipped: 0, layers })
    } catch {
      if (!controller.signal.aborted) reject(true)
    } finally {
      if (!controller.signal.aborted) report(0)
    }
  }
  const scan =
    detected && useScan && (detected.lines.length > 0 || !page.lines.length) ? detected : undefined
  const raster = !!(scan || merged?.raster)
  const estimate = picked.some((p) => p.scan)
  const outlines =
    scan?.outlines ??
    merged?.outlines.filter(
      (o) => !layer || !o.layer || o.layer === layer || commonLayer(page.layers.get(o.layer) ?? ''),
    )
  const omitted = merged
    ? Array.from({ length: count }, (_, i) => i + 1).filter(
        (n) => !merged.cells.some((c) => c.index === n),
      )
    : []
  const candidates = scan?.lines ?? page.lines
  const lines = candidates.filter(
    (l) => !layer || !l.layer || l.layer === layer || commonLayer(page.layers.get(l.layer) ?? ''),
  )
  const suggestion = !picked.length && ready ? suggestSides(lines) : undefined
  const visible = (p: Pick, l: Line) => p.page === index && p.scan === raster && p.line.id === l.id
  const value = (p: Pick) => Number((p.line.length * factor).toFixed(2))
  const capture = (line: Line) => ({
    scan: raster,
    line,
    page: index,
    layer: page.layers.get(line.layer) ?? '',
  })
  const select = (l: Line) => {
    if (!ready) return
    showOverlay(true)
    if (picked.some((p) => visible(p, l))) return
    confirmScale(false)
    choose([...picked.slice(0, 1), capture(l)])
    highlight(undefined)
  }
  const lineLabel = (l: Line) =>
    '#' + (l.id + 1) + ' · ' + mm(l.length * factor) + (l.layer ? ' · ' + page.layers.get(l.layer) : '')
  const different =
    picked.length === 2 && picked[0].layer && picked[1].layer && picked[0].layer !== picked[1].layer
  const ratio = Number(reference) / picked[0]?.line.length
  return (
    <div className="pdf">
      <div className="pdfBar">
        <strong title={file.name}>{file.name}</strong>
        {count > 1 &&
          !merged &&
          count <= maxTilePages &&
          (progress ? (
            <button
              className="outline"
              onClick={() => {
                scanner.current?.abort()
                report(0)
              }}
            >
              {t('Cancel', '取消')} · {progress}/{count}
            </button>
          ) : (
            <button className="primary joinTiles" disabled={!ready} onClick={join}>
              {assembly ? stitched : t('Auto-join pages', '自动拼页')}
            </button>
          ))}
        <label>
          {t('Page', '页码')}{' '}
          <select
            value={index}
            disabled={!!progress}
            onChange={(e) => {
              changePage(+e.target.value)
            }}
          >
            {merged && <option value={0}>{stitched}</option>}
            {Array.from({ length: document.doc.numPages }, (_, i) => (
              <option key={i} value={i + 1}>
                {i + 1} / {document.doc.numPages}
              </option>
            ))}
          </select>
        </label>
        {page.layers.size > 1 && (
          <label>
            {t('Layer', '图层')}{' '}
            <select
              value={layer}
              disabled={!!progress}
              onChange={(e) => {
                if (e.target.value === layer) return
                painted(false)
                filter(e.target.value)
                highlight(undefined)
              }}
            >
              <option value="">{t('All layers', '全部图层')}</option>
              {[...page.layers].map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        )}
        <div>
          <Button
            label={t('Zoom out', '缩小')}
            i={MinusSignIcon}
            disabled={zoom <= 1}
            onClick={() => scale(zoom / 2)}
          />
          {zoom}×
          <Button
            label={t('Zoom in', '放大')}
            i={PlusSignIcon}
            disabled={zoom >= 8}
            onClick={() => scale(zoom * 2)}
          />
        </div>
      </div>
      <div className="pdfGrid">
        <div className="pdfViewport" aria-busy={!ready}>
          <div
            className="pdfPage"
            style={{
              aspectRatio: page.width / page.height,
              width: 'min(' + zoom * 100 + '%, ' + (zoom * 100 * page.width) / page.height + 'cqh)',
            }}
          >
            <div ref={preview} />
            {ready && (
              <svg
                className={raster && !overlay ? 'originalOnly' : ''}
                viewBox={'0 0 ' + page.width + ' ' + page.height}
                aria-hidden="true"
              >
                {merged && grid && (
                  <g className="tileMap">
                    {merged.cells.map((c) => (
                      <g key={c.index} transform={'translate(' + c.x + ' ' + c.y + ')'}>
                        <rect width={c.width ?? merged.pitch[0]} height={c.height ?? merged.pitch[1]} />
                        <text x="6" y="21" fontSize={Math.min(...merged.pitch) * 0.085}>
                          {c.index}
                        </text>
                      </g>
                    ))}
                  </g>
                )}
                {outlines?.map((o, i) => (
                  <path
                    className="pdfOutline"
                    d={o.d}
                    key={i}
                    data-layer={page.layers.get(o.layer)}
                    data-mm={o.perimeter}
                  />
                ))}
                {[true, false].map((halo) =>
                  lines.map((l) => (
                    <path
                      className={halo ? 'pdfHalo' : 'pdfTarget'}
                      key={l.id}
                      d={l.d}
                      data-line={halo ? undefined : l.id + 1}
                      onMouseEnter={() => highlight(l.id)}
                      onMouseLeave={() => highlight(undefined)}
                      onClick={() => select(l)}
                    >
                      <title>{lineLabel(l)}</title>
                    </path>
                  )),
                )}
                {suggestion?.map((l) => (
                  <path className="pdfMark proposed" key={l.id} d={l.d} />
                ))}
                {lines.map((l) => {
                  const slot = picked.findIndex((p) => visible(p, l))
                  if (slot < 0 && l.id !== hover) return null
                  return (
                    <path
                      key={l.id}
                      className={'pdfMark ' + (slot === 0 ? 'edgeA' : slot === 1 ? 'edgeB' : '')}
                      d={l.d}
                    />
                  )
                })}
              </svg>
            )}
          </div>
        </div>
        <div className="pdfPanel">
          {merged && (
            <div className="tileInfo" aria-live="polite">
              <strong>
                {t(
                  merged.cells.length + ' of ' + count + ' pages joined',
                  '已拼接 ' + merged.cells.length + ' / ' + count + ' 页',
                )}
              </strong>
              {omitted.length > 0 && (
                <div>
                  {t('Excluded pages · ', '未拼入的页码 ')}
                  {omitted.slice(0, 8).join(', ')}
                  {omitted.length > 8 ? ' …' : ''}
                </div>
              )}
              <p>
                {t(
                  outlines!.length + ' closed outlines in view. Verify size and alignment.',
                  '当前显示 ' + outlines!.length + ' 条闭合轮廓，请核对尺码和接缝。',
                )}
              </p>
              {merged.incomplete > 0 && (
                <p>{t('Incomplete outlines omitted.', '已排除覆盖不全的轮廓。')}</p>
              )}
              <label>
                <input type="checkbox" checked={grid} onChange={(e) => showGrid(e.target.checked)} />
                {t('Show page numbers and joins', '显示页码与拼接线')}
              </label>
            </div>
          )}
          {detected && detected.lines.length > 0 && page.lines.length > 0 && (
            <button
              className="link"
              onClick={() => {
                toggleScan(!useScan)
                choose([])
                highlight(undefined)
                showOverlay(true)
                confirmScale(false)
              }}
            >
              {useScan
                ? t('Use vector lines', '改用矢量线')
                : t('Trace scanned outlines', '识别扫描轮廓')}
            </button>
          )}
          {raster && lines.length > 0 && (
            <div className="tileInfo scanInfo">
              <strong>
                {merged
                  ? t('Image join · estimates', '图片拼接 · 估算')
                  : t(
                      outlines!.length + ' scanned outlines · estimates',
                      '扫描识别到 ' + outlines!.length + ' 条轮廓 · 估算',
                    )}
              </strong>
              <p>
                {t(
                  'Check the blue lines against the image. They may follow cut edges, folds or labels.',
                  '对照原图核对蓝线，排除裁剪边、折线和文字框。',
                )}
              </p>
              <label>
                <input
                  type="checkbox"
                  checked={overlay}
                  onChange={(e) => showOverlay(e.target.checked)}
                />
                {t('Show detected lines', '显示识别线')}
              </label>
            </div>
          )}
          {noMatch && (
            <p className="tileInfo" role="alert">
              {t(
                'Could not verify alignment and a closed outline across pages. Try a full sheet or check individual pages.',
                '无法确认拼页位置和跨页闭合轮廓。可切换到整幅 PDF，或逐页检查。',
              )}
            </p>
          )}
          <h3>
            {!lines.length
              ? t('No measurable lines', '本页没有可量的线')
              : picked.length === 2
                ? t('Review the two lines', '核对选中的两条线')
                : picked.length
                  ? t('Now select edge B', '再选要缝合的边 B')
                  : t('Select edge A', '先选第一条边 A')}
          </h3>
          {lines.length ? (
            <>
              <p>
                {t(
                  'Choose a size layer if available. Click a blue line or pick its number. Check both ends and use stitching lines, not cutting lines.',
                  '有尺码图层时先选尺码。点击图中的蓝线或从下方选编号。请核对两端，选下针的缝合线，避开裁剪边。',
                )}
              </p>
              <select
                className="pdfLines"
                aria-label={t('Detected lines', '识别出的线')}
                disabled={!ready}
                value=""
                onChange={(e) => {
                  const l = lines.find((l) => l.id === +e.target.value)
                  if (l) select(l)
                }}
              >
                <option disabled value="">
                  {hover === undefined
                    ? t(lines.length + ' candidate lines', lines.length + ' 条候选线')
                    : lineLabel(candidates[hover])}
                </option>
                {lines.map((l) => (
                  <option key={l.id} value={l.id}>
                    {lineLabel(l)}
                  </option>
                ))}
              </select>
            </>
          ) : (
            <p>
              {t(
                'No usable lines found. Try another page, a clean high-contrast scan or an untiled PDF.',
                '没找到可量的完整线条。请换页，或试用背景干净、线条清晰的扫描件或整幅 PDF。',
              )}
            </p>
          )}
          {suggestion && (
            <button className="link proposal" onClick={() => choose(suggestion.map(capture))}>
              {t('Use the two suggested lines in orange', '使用橙色虚线标出的候选边')}
            </button>
          )}
          <div aria-live="polite">
            {['A', 'B'].map((letter, i) => (
              <div key={i} className="pdfPick">
                <b className={i ? 'edgeB' : 'edgeA'}>{letter}</b>
                {picked[i] ? (
                  <>
                    <small>
                      {picked[i].page ? t('p.', '第 ') + picked[i].page + t('', ' 页') : stitched} · #
                      {picked[i].line.id + 1} {picked[i].layer}
                    </small>
                    <strong>{mm(value(picked[i]))}</strong>
                  </>
                ) : (
                  t('Not selected', '待选择')
                )}
              </div>
            ))}
            {different && (
              <p className="warning">
                {t(
                  'These lines belong to different layers. Check the sizes.',
                  '两条线来自不同图层，请核对尺码。',
                )}
              </p>
            )}
            {picked.length === 2 && (
              <p>
                {t('Difference before ease · ', '未计预留差，相差 ')}
                <b>{mm(Math.abs(value(picked[0]) - value(picked[1])))}</b>
              </p>
            )}
          </div>
          {estimate && picked.length === 2 && (
            <div className="tileInfo scanConfirm">
              <label>
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => confirmScale(e.target.checked)}
                />
                {t('I checked the scale and endpoints', '已核对比例和端点')}
              </label>
              <small>
                {t('Use PDF scale below to calibrate.', '需要校准时请展开下方「纸样比例」。')}
              </small>
            </div>
          )}
          <div className="pdfActions">
            <Button
              label={t('Reset selection', '重选')}
              i={RefreshIcon}
              disabled={!picked.length}
              onClick={() => {
                draft.current = null
                confirmScale(false)
                choose([])
              }}
            />
            <button
              className="primary"
              disabled={picked.length !== 2 || !!progress || (estimate && !confirmed)}
              onClick={() => {
                if (draft.current?.key === pairKey) {
                  edit(draft.current.sheet)
                  return
                }
                edit({
                  unit: 'mm',
                  ...(estimate ? { scan: true } : {}),
                  name: (
                    (file.name.length > 25 ? file.name.slice(0, 24) + '…' : file.name) +
                    ' · ' +
                    picked
                      .map(
                        (p) =>
                          (p.page ? 'p' + p.page : stitched) + ' #' + (p.line.id + 1) + ' ' + p.layer,
                      )
                      .join(' / ')
                  ).slice(0, 60),
                  rows: [{ a: value(picked[0]).toFixed(2), b: value(picked[1]).toFixed(2), ease: '0' }],
                })
              }}
            >
              {t('Check lengths', '检查缝长')}
              <Icon i={ArrowRight02Icon} />
            </button>
          </div>
          {draft.current?.key === pairKey && (
            <p>
              {t(
                'Check lengths reopens your edits. Reset selection to start over.',
                '检查缝长会恢复刚才的修改。点重选可重新开始。',
              )}
            </p>
          )}
          <details>
            <summary>
              {t('PDF scale', '纸样比例')} · {display(factor * 100)}%
            </summary>
            <p>
              {t(
                'For a scaled drawing, reset and select one side of the test square as A. Enter its printed target in mm. Applies to all pages.',
                '若原图缩放过，重选校准方框的一边作为 A，输入标注的实际毫米数。校准会应用到全部页面。',
              )}
            </p>
            <input
              type="number"
              aria-label={t('Known length in mm', '已知长度（毫米）')}
              placeholder="mm"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
            <button
              disabled={picked.length !== 1 || !(ratio >= 0.1 && ratio <= 10)}
              onClick={() => {
                confirmScale(false)
                calibrate(ratio)
                choose([])
                setReference('')
              }}
            >
              {t('Calibrate', '校准')}
            </button>
            {factor !== 1 && (
              <button
                onClick={() => {
                  calibrate(1)
                  confirmScale(false)
                }}
              >
                100%
              </button>
            )}
          </details>
          <small>
            {t(
              'Check scale first. Blue lines can include guides.',
              '请先核对比例。辅助线也可能被标蓝。',
            )}
            {count > maxTilePages &&
              t(' Auto-join supports up to 100 pages.', '自动拼页最多支持 100 页。')}
            {merged &&
              !raster &&
              t(
                ' Only verified closed outlines are shown. See individual pages for instructions and markings.',
                '拼接图仅显示通过覆盖检查的闭合轮廓，文字和其他标记请看单页。',
              )}
            {page.clipped > 0 &&
              t(' Some paths exceed the visible area and were skipped.', '已略过超出可见范围的线段。')}
          </small>
          {fallback}
        </div>
      </div>
    </div>
  )
}
