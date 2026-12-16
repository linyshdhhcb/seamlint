import { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowDown01Icon,
  ArrowRight02Icon,
  BookOpen01Icon,
  Upload01Icon,
  PlayIcon,
  GithubIcon,
  Sun01Icon,
  Moon01Icon,
  EyeIcon,
  EyeOffIcon,
  FlaskConicalIcon,
  HelpCircleIcon,
  File01Icon,
  Layers01Icon,
  ScanIcon,
  Cancel01Icon,
} from '@hugeicons/core-free-icons'
import { spans, inspect, findings, defaults, measure, type Reading, type Pattern } from './core'
import { example, randomFault } from './demo'
import { palette, serialize, maxBytes, parsePattern } from './svg'
import { local, Icon, Button, download, repo, type Translate, keyOf } from './shared'
import { Dialog, Settings, Guide, Lab, FileActions, type Modal } from './Dialogs'
import { Board } from './Board'
import { Inspection } from './Inspection'
import { Manual } from './Manual'
import { Pdf } from './Pdf'
import { emptySheet, readSaved } from './measurements'
import { Start } from './Start'
import './style.css'
import './start.css'

function preference(key: string, value?: string) {
  try {
    const name = 'seamlint.' + key
    if (value !== undefined) localStorage.setItem(name, value)
    return localStorage.getItem(name)
  } catch {
    return null
  }
}

const all = (p: Pattern) => p.sizes.map((_, i) => i)
const sample = example()
function Mini({ d }: { d: string }) {
  const vb = useMemo(() => {
    const points = measure(d).flatMap((p) => [p.start, p.end])
    const x = points.map((p) => p.x),
      y = points.map((p) => p.y)
    const left = Math.min(...x),
      top = Math.min(...y)
    return [left - 12, top - 12, Math.max(...x) - left + 24, Math.max(...y) - top + 24].join(' ')
  }, [d])
  return (
    <svg width="31" height="34" viewBox={vb} aria-hidden="true">
      <path
        d={d}
        stroke="currentColor"
        fill="var(--soft)"
        strokeWidth="1.3"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}
const view = () =>
  location.hash === '#workspace' ? 'workspace' : location.hash === '#learn' ? 'learn' : 'home'
function App() {
  const [screen, screenTo] = useState(view)
  const work = screen === 'workspace'
  const navigate = (dest: ReturnType<typeof view>) => {
    location.hash = dest
    screenTo(view())
    close()
    setDrawer(undefined)
    setWide(false)
    notify('')
  }
  useEffect(() => {
    function change() {
      screenTo(view())
      show(undefined)
      setDrawer(undefined)
      setWide(false)
      if (view() !== 'workspace') notify('')
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  const [sheet, update] = useState(emptySheet)
  const [pdfFile, setPdfFile] = useState<File>()
  const [pdfRevision, replacePdf] = useState(0)
  const [opened, setOpened] = useState(false)
  const [zh, setZh] = useState(() => (preference('lang') ?? navigator.language).startsWith('zh'))
  const [dark, setDark] = useState(() => preference('theme') === 'dark')
  const t: Translate = (en, cn) => (zh ? cn : en)
  const [p, setP] = useState(sample)
  const [name, setName] = useState('Boxy Tee.svg')
  const [limits, setLimits] = useState(defaults)
  const [results, setResults] = useState(() => inspect(sample))
  const issues = useMemo(() => findings(results), [results])
  const [active, setActive] = useState<Reading | undefined>(issues[0])
  const [hidden, setHidden] = useState<string[]>([])
  const [layers, setLayers] = useState(all(sample))
  const [selected, select] = useState('')
  const [wide, setWide] = useState(false)
  const [drawer, setDrawer] = useState<'pieces' | 'results'>()
  const [passed, tab] = useState(false)
  const [dialog, show] = useState<Modal>()
  useEffect(() => {
    if (dialog !== 'pdf') setPdfFile(undefined)
  }, [dialog])
  const [failure, fail] = useState<'' | 'size' | 'format' | 'extension' | 'report' | 'pdf'>('')
  const [toast, notify] = useState('')
  const [revision, reset] = useState(0)
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const close = () => show(undefined)
  useEffect(() => {
    if (!drawer || dialog) return
    function dismiss(e: KeyboardEvent) {
      if (e.key === 'Escape') setDrawer(undefined)
    }
    window.addEventListener('keydown', dismiss)
    return () => window.removeEventListener('keydown', dismiss)
  }, [drawer, dialog])
  useEffect(() => {
    document.title = zh ? 'SeamLint · 服装纸样检查器' : 'SeamLint · Sewing pattern inspector'
    document.documentElement.lang = zh ? 'zh-CN' : 'en'
    preference('lang', zh ? 'zh' : 'en')
  }, [zh])
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    preference('theme', dark ? 'dark' : 'light')
  }, [dark])
  useEffect(() => {
    const id = setTimeout(() => notify(''), 3000)
    return () => clearTimeout(id)
  }, [toast])
  function run(pattern = p, thresholds = limits, manual = false) {
    const next = inspect(pattern, thresholds)
    setResults(next)
    const nextIssues = findings(next)
    setActive(nextIssues[0])
    tab(false)
    setHidden([])
    setLayers(all(pattern))
    select('')
    reset((v) => v + 1)
    if (manual) {
      setWide(false)
      notify(
        t(
          `${next.length} checks complete · ${nextIssues.length} issues`,
          `已完成 ${next.length} 项检查 · ${nextIssues.length} 个问题`,
        ),
      )
      if (matchMedia('(max-width: 960px)').matches) setDrawer('results')
    }
    return nextIssues.length
  }
  function load(pattern: Pattern, file: string) {
    if (!work) navigate('workspace')
    setOpened(true)
    setP(pattern)
    setName(file)
    const count = run(pattern)
    close()
    setDrawer(undefined)
    setWide(false)
    return count
  }
  function pick(r: Reading, marker = false) {
    if (active && keyOf(r) === keyOf(active) && !marker) {
      setActive(undefined)
      return
    }
    setActive(r)
    tab(r.status === 'pass')
    const { a, b } = p.seams[r.seam]
    const showPieces = [...spans(a), ...spans(b)].map((s) => s.piece)
    setHidden(hidden.filter((id) => !showPieces.includes(id)))
    setLayers([...new Set([...layers, r.size, ...(r.rule === 'grade' ? [r.size - 1] : [])])])
    if (marker) {
      setDrawer('results')
      setWide(false)
    } else reset((v) => v + 1)
    requestAnimationFrame(() =>
      list.current?.querySelector('.open')?.scrollIntoView({ block: 'nearest' }),
    )
  }
  const relevant = active
    ? [
        ...(active.rule === 'grade' ? [] : spans(p.seams[active.seam].a)),
        ...spans(p.seams[active.seam].b),
      ].map((edge) => edge.piece)
    : []
  const otherPieces = p.pieces.map((x) => x.id).filter((id) => !relevant.includes(id))
  const sizes = active ? (active.rule === 'grade' ? [active.size - 1, active.size] : [active.size]) : []
  const isolated =
    hidden.length === otherPieces.length &&
    otherPieces.every((id) => hidden.includes(id)) &&
    layers.length === sizes.length &&
    sizes.every((i) => layers.includes(i))
  function focus() {
    setHidden(isolated ? [] : otherPieces)
    setLayers(isolated ? all(p) : sizes)
    setDrawer(undefined)
    setWide(false)
    reset((v) => v + 1)
  }
  async function upload(file?: File) {
    if (!file || busy) return
    setBusy(true)
    try {
      if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') {
        if (file.size > 25 * 1024 * 1024) {
          fail('pdf')
          show('import')
        } else {
          replacePdf((v) => v + 1)
          setPdfFile(file)
          show('pdf')
        }
        return
      }
      if (file.size > maxBytes) throw Error()
      const text = await file.text()
      const saved = readSaved(text)
      if (saved === 'report') {
        fail('report')
        show('import')
        return
      }
      if (saved) {
        update(saved)
        show('manual')
        return
      }
      const pattern = parsePattern(text)
      const count = load(pattern, file.name)
      notify(
        t(
          count ? count + ' to review · Open Results' : 'Checks complete · All passed',
          count ? '有 ' + count + ' 项待复核，请查看结果' : '检查完成，已查项目均通过',
        ),
      )
    } catch {
      fail(!/\.(svg|json)$/i.test(file.name) ? 'extension' : file.size > maxBytes ? 'size' : 'format')
      show('import')
    } finally {
      setBusy(false)
    }
  }
  function save() {
    download(
      p.source ? name.replace(/(?:-seamlint)?(?:\.(?:svg|json))?$/i, '-seamlint.svg') : name,
      'image/svg+xml',
      serialize(p),
    )
    close()
  }
  const modalTitles = {
    pdf: t('Measure PDF lines', '识别 PDF 缝边'),
    manual: t('Compare seam lengths', '手动比较缝长'),
    lab: t('Test lab', '测试实验室'),
    help: t('Quick guide', '快速指南'),
    settings: t('Check settings', '检查设置'),
    import: t('Import pattern', '导入纸样'),
    file: t('Pattern files', '纸样文件'),
  }
  const lang = t('Switch to Chinese', 'Switch to English')
  const toggle = (id: string) =>
    setHidden(hidden.includes(id) ? hidden.filter((v) => v !== id) : [...hidden, id])
  const importDialog = () => {
    fail('')
    show('import')
  }
  return (
    <div
      className={'app' + (wide ? ' wide' : '')}
      onDragOver={(e) => {
        e.preventDefault()
        if (e.dataTransfer.types.includes('Files')) setDragging(true)
      }}
      onDragLeave={(e) => {
        if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget))
          setDragging(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        upload(e.dataTransfer.files[0])
      }}
    >
      <header className={work ? '' : 'startBar'}>
        <button
          className="wordmark"
          aria-label={t('SeamLint home', 'SeamLint 首页')}
          onClick={() => navigate('home')}
        >
          <img src="./logo.svg" alt="" />
          SeamLint
        </button>
        {!work ? (
          <span className="productName">{t('Sewing pattern checker', '服装纸样检查器')}</span>
        ) : (
          <>
            <i />
            <button
              className="file"
              aria-label={t('Pattern files', '纸样文件') + ' · ' + name}
              title={name}
              onClick={() => show('file')}
            >
              <Icon i={File01Icon} />
              <span>{name}</span>
              <Icon i={ArrowDown01Icon} size={15} />
            </button>
          </>
        )}
        <div className="spacer" />
        {!work && (
          <button className="learnGuide" onClick={() => show('help')}>
            <Icon i={BookOpen01Icon} />
            {t('Quick guide', '使用指南')}
          </button>
        )}
        <a
          className="icon github"
          aria-label="GitHub"
          title="GitHub"
          href={repo}
          rel="noreferrer"
          target="_blank"
        >
          <Icon i={GithubIcon} size={20} />
        </a>
        <button className="lang" title={lang} aria-label={lang} onClick={() => setZh(!zh)}>
          {t('中', 'EN')}
        </button>
        <Button
          i={dark ? Sun01Icon : Moon01Icon}
          label={t('Toggle theme', '切换主题')}
          onClick={() => setDark(!dark)}
        />
        <i className="sep" />
        {!work ? (
          <button className="outline toWork" onClick={() => navigate('workspace')}>
            {opened ? t('Resume workspace', '返回工作台') : t('Open workspace', '进入工作台')}
            <Icon i={ArrowRight02Icon} size={17} />
          </button>
        ) : (
          <>
            <Button
              className="outline import"
              i={Upload01Icon}
              label={modalTitles.import}
              onClick={importDialog}
            >
              <span>{modalTitles.import}</span>
            </Button>
            <Button
              className="primary"
              i={PlayIcon}
              label={t('Run checks', '运行检查')}
              onClick={() => run(p, limits, true)}
            >
              <span>{t('Run checks', '运行检查')}</span>
            </Button>
          </>
        )}
      </header>
      <input
        ref={input}
        type="file"
        accept=".svg,.json,.pdf,image/svg+xml,application/json,application/pdf"
        hidden
        onChange={(e) => {
          upload(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      {!work ? (
        <Start
          key={screen}
          t={t}
          resume={opened ? () => navigate('workspace') : undefined}
          learn={screen === 'learn'}
          begin={() => navigate('learn')}
          home={() => navigate('home')}
          open={load}
          upload={() => input.current?.click()}
          guide={importDialog}
          manual={() => show('manual')}
        />
      ) : (
        <>
          <div className="workspace">
            {drawer && (
              <button
                className="backdrop"
                aria-label={t('Dismiss', '关闭抽屉')}
                onClick={() => setDrawer(undefined)}
              />
            )}
            <aside className={'left ' + (drawer === 'pieces' ? 'shown' : '')}>
              <div className="stack">
                <section>
                  <div className="heading">
                    <h2>
                      {t('Pattern pieces', '裁片')} <small>{p.pieces.length}</small>
                    </h2>
                    <Button
                      label={t('Toggle all pieces', '切换全部裁片')}
                      i={hidden.length ? EyeOffIcon : EyeIcon}
                      onClick={() => setHidden(hidden.length ? [] : p.pieces.map((v) => v.id))}
                    />
                  </div>
                  {p.pieces.map((piece) => (
                    <div
                      key={piece.id}
                      className={
                        'layer shape ' +
                        (selected === piece.id ? 'chosen ' : '') +
                        (hidden.includes(piece.id) ? 'off' : '')
                      }
                    >
                      <button
                        onClick={() => {
                          select(selected === piece.id ? '' : piece.id)
                          setHidden(hidden.filter((v) => v !== piece.id))
                          setDrawer(undefined)
                        }}
                      >
                        <Mini d={p.paths[piece.id][Math.floor(p.sizes.length / 2)]} />
                        <span>
                          {local(piece.name, t)}
                          <small>{piece.id}</small>
                        </span>
                      </button>
                      <Button
                        label={t('Visibility ', '显示 ') + local(piece.name, t)}
                        i={hidden.includes(piece.id) ? EyeOffIcon : EyeIcon}
                        onClick={() => toggle(piece.id)}
                      />
                    </div>
                  ))}
                </section>
                <section>
                  <div className="heading">
                    <h2>{t('Size layers', '尺码图层')}</h2>
                    <button className="link" onClick={() => setLayers(all(p))}>
                      {t('Show all', '显示全部')}
                    </button>
                  </div>
                  {p.sizes.map((s, i) => (
                    <div key={s} className={'layer size ' + (layers.includes(i) ? '' : 'off')}>
                      <button
                        title={t('Isolate ', '单独显示 ') + s}
                        onClick={() =>
                          setLayers(layers.length === 1 && layers.includes(i) ? all(p) : [i])
                        }
                      >
                        <i style={{ background: palette[i] }} />
                        {local(s, t)}
                      </button>
                      <Button
                        label={t('Visibility ', '显示 ') + s}
                        i={layers.includes(i) ? EyeIcon : EyeOffIcon}
                        disabled={layers.includes(i) && layers.length === 1}
                        onClick={() =>
                          setLayers(layers.includes(i) ? layers.filter((j) => j !== i) : [...layers, i])
                        }
                      />
                    </div>
                  ))}
                </section>
              </div>
              <div className="bottom">
                {(['lab', 'help'] as const).map((k, i) => (
                  <Button
                    key={k}
                    label={modalTitles[k]}
                    i={i ? HelpCircleIcon : FlaskConicalIcon}
                    onClick={() => show(k)}
                  >
                    {modalTitles[k]}
                  </Button>
                ))}
              </div>
            </aside>
            <Board
              fit={revision}
              {...{ p, t, active, issues, hidden, layers, selected, select, wide }}
              expand={() => setWide(!wide)}
              pick={(r) => pick(r, true)}
            />
            <aside className={'right ' + (drawer === 'results' ? 'shown' : '')} ref={list}>
              <Inspection
                {...{ p, t, active, issues, results, limits, name, passed, focus, isolated }}
                tab={(next) => {
                  if (next !== passed) setActive(undefined)
                  tab(next)
                }}
                pick={(r) => pick(r)}
                settings={() => show('settings')}
              />
            </aside>
          </div>
          <nav>
            <Button
              i={Layers01Icon}
              label={t('Layers', '图层')}
              onClick={() => setDrawer(drawer === 'pieces' ? undefined : 'pieces')}
            >
              {t('Layers', '图层')}
            </Button>
            {drawer && (
              <Button i={Cancel01Icon} label={t('Close', '关闭')} onClick={() => setDrawer(undefined)} />
            )}
            <Button
              i={ScanIcon}
              label={t('Results', '结果')}
              onClick={() => setDrawer(drawer === 'results' ? undefined : 'results')}
            >
              {t('Results', '结果')} ·{' '}
              {issues.length
                ? t(issues.length + ' to review', issues.length + ' 项待复核')
                : t(results.length + ' passed', results.length + ' 项通过')}
            </Button>
          </nav>
          <footer>
            <span>
              <i />
              {t('Local only', '仅本地运行')}
            </span>
            <i />
            {p.pieces.length} {t('pieces', '片')} · {p.sizes.length} {t('sizes', '个尺码')}
            <div className="spacer" />
            {results.length} {t('checks', '项检查')}
            <i />
            mm
            <i />
            v1.9.0
          </footer>
        </>
      )}
      {dragging && !dialog && (
        <div className="dropPattern">
          <Icon i={Upload01Icon} size={36} />
          {t('Drop a PDF, SVG or JSON pattern', '松开鼠标，读取 PDF、SVG 或 JSON 纸样')}
        </div>
      )}
      {toast && !drawer && (
        <div role="status">
          <Icon i={ScanIcon} />
          {toast}
        </div>
      )}
      {dialog && (
        <Dialog
          key={dialog === 'pdf' ? 'pdf-' + pdfRevision : dialog}
          {...{ t, close }}
          title={modalTitles[dialog]}
        >
          {dialog === 'file' && (
            <FileActions
              t={t}
              save={save}
              openDesign={(file, source) => load(parsePattern(source), file)}
              upload={importDialog}
              example={(clean) =>
                load(example(clean ? [] : undefined), clean ? 'Boxy Tee Clean.svg' : 'Boxy Tee.svg')
              }
            />
          )}
          {dialog === 'settings' && (
            <Settings
              {...{ limits, t }}
              pattern={p}
              save={(l, updated) => {
                setOpened(true)
                setP(updated)
                setLimits(l)
                run(updated, l, true)
                close()
              }}
            />
          )}
          {dialog === 'lab' && (
            <Lab
              {...{ t, limits }}
              inject={() => {
                const f = randomFault()
                load(example([f]), 'Boxy Tee Test.svg')
                notify(t('Fault injected', '已植入异常') + ' · ' + sample.sizes[f.size])
              }}
            />
          )}
          {dialog === 'help' && <Guide t={t} practice={() => navigate('learn')} />}
          {dialog === 'pdf' && pdfFile && (
            <Pdf file={pdfFile} t={t} limits={limits} manual={() => show('manual')} />
          )}
          {dialog === 'manual' && <Manual {...{ t, sheet, update, limits }} />}
          {dialog === 'import' && (
            <>
              {failure && (
                <p role="alert" className="error">
                  {failure === 'pdf'
                    ? t(
                        'PDF files can be up to 25 MB. Export fewer pages.',
                        'PDF 上限为 25 MB，请只导出需要的页面。',
                      )
                    : failure === 'report'
                      ? t(
                          'This JSON is a workspace report. Import the original pattern or the SVG saved from the file menu to check it again.',
                          '这是工作台导出的检查报告。要重新检查，请导入原纸样，或在工作台文件菜单里保存的 SVG。',
                        )
                      : failure === 'size'
                        ? t(
                            'This file exceeds 2 MB. Export a single size and try again.',
                            '文件超过 2 MB，请单独导出一个尺码再试。',
                          )
                        : failure === 'extension'
                          ? t(
                              'DXF and photos cannot be read directly. Measure the two stitching lines and enter the lengths below.',
                              '暂时无法直接读取 DXF 或照片。可以先量出两条缝合线的长度，再手动检查。',
                            )
                          : t(
                              'Could not read the measurements or identify which edges sew together. Enter lengths by hand or try a supported file.',
                              '没有读到有效的测量记录，或无法识别哪些边要缝在一起。可以手动输入长度，或换一个支持的文件。',
                            )}
                </p>
              )}
              <button className={failure ? 'primary' : 'link'} onClick={() => show('manual')}>
                {t('Enter lengths instead', '手动输入缝长')}
              </button>
              <div className="guide">
                <p>
                  {t(
                    'Choose a file or drop it onto the page. Local processing only. SVG and JSON up to 2 MB, PDF up to 25 MB.',
                    '选择或拖入文件，仅在本机处理。SVG 和 JSON 上限 2 MB，PDF 上限 25 MB。',
                  )}
                </p>
                <p>
                  <strong>PDF</strong>
                  {t(
                    'Measure vector lines or trace scanned pieces. Try Auto-join for tiled PDFs.',
                    '可选矢量线或识别扫描轮廓。分页纸样可尝试自动拼页。',
                  )}
                </p>
                <p>
                  <strong>SVG</strong>
                  {t(
                    'Use a SeamLint file with paired edges, or a default FreeSewing 4.10.2 export for Aaron, Teagan, Sven, Hugo or Penelope.',
                    '支持标明哪些边要缝合的 SeamLint 文件，以及 FreeSewing 4.10.2 的 Aaron、Teagan、Sven、Hugo 和 Penelope 默认版型。',
                  )}
                </p>
                <p>
                  <strong>JSON</strong>
                  {t(
                    'Open a saved measurement sheet or a pattern with stitch pairs from GarmentCode, Garment Pattern Generator or FoldCraft v1/v2.',
                    '可重新打开保存的测量记录，也支持 GarmentCode、Garment Pattern Generator 或 FoldCraft v1/v2 中带拼缝信息的纸样。',
                  )}
                </p>
              </div>
              <button
                className={failure ? 'outline' : 'primary'}
                disabled={busy}
                onClick={() => input.current?.click()}
              >
                {t('Choose PDF, SVG or JSON', '选择 PDF、SVG 或 JSON')}
              </button>

              <div className="buttons">
                <button
                  className="link"
                  onClick={() => download('Boxy Tee.svg', 'image/svg+xml', serialize(sample))}
                >
                  {t('Download example', '下载示例')}
                </button>
                <a href={repo + '/blob/main/docs/format.md'} target="_blank" rel="noreferrer">
                  {t('Format guide', '格式指南')} ↗
                </a>
              </div>
            </>
          )}
        </Dialog>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
