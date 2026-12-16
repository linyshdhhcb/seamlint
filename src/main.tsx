import { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowDown01Icon,
  Upload01Icon,
  PlayIcon,
  GithubIcon,
  Sun01Icon,
  Moon01Icon,
  EyeIcon,
  EyeOffIcon,
  FlaskConicalIcon,
  HelpCircleIcon,
  CheckmarkCircle02Icon,
  File01Icon,
  Layers01Icon,
  ScanIcon,
  Cancel01Icon,
} from '@hugeicons/core-free-icons'
import { spans, inspect, defaults, measure, type Reading, type Pattern } from './core'
import { example, randomFault } from './demo'
import { palette, serialize, maxBytes, parseSvg } from './svg'
import { local, Icon, Button, download, repo, type Translate, keyOf } from './shared'
import { Dialog, Settings, Guide, Lab, FileActions, type Modal } from './Dialogs'
import { Board } from './Board'
import { Inspection } from './Inspection'
import './style.css'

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
const getIssues = (readings: Reading[]) =>
  readings.filter((r) => r.status !== 'pass').sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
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
function App() {
  const [zh, setZh] = useState(() => (preference('lang') ?? navigator.language).startsWith('zh'))
  const [dark, setDark] = useState(() => preference('theme') === 'dark')
  const t: Translate = (en, cn) => (zh ? cn : en)
  const [p, setP] = useState(sample)
  const [name, setName] = useState('Boxy Tee.svg')
  const [limits, setLimits] = useState(defaults)
  const [results, setResults] = useState(() => inspect(sample))
  const issues = useMemo(() => getIssues(results), [results])
  const [active, setActive] = useState<Reading | undefined>(issues[0])
  const [hidden, setHidden] = useState<string[]>([])
  const [layers, setLayers] = useState(all(sample))
  const [selected, select] = useState('')
  const [wide, setWide] = useState(false)
  const [drawer, setDrawer] = useState<'pieces' | 'results'>()
  const [passed, tab] = useState(false)
  const [dialog, show] = useState<Modal>()
  const [failure, fail] = useState(false)
  const [toast, notify] = useState('')
  const [revision, reset] = useState(0)
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const close = () => show(undefined)
  useEffect(() => {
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
    setActive(getIssues(next)[0])
    tab(false)
    setHidden([])
    setLayers(all(pattern))
    select('')
    reset((v) => v + 1)
    if (manual) {
      notify(
        t(
          `${next.length} checks complete · ${getIssues(next).length} issues`,
          `已完成 ${next.length} 项检查 · ${getIssues(next).length} 个问题`,
        ),
      )
      if (matchMedia('(max-width: 960px)').matches) setDrawer('results')
    }
  }
  function load(pattern: Pattern, file: string) {
    setP(pattern)
    setName(file)
    run(pattern)
    close()
    setDrawer(undefined)
    setWide(false)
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
      requestAnimationFrame(() =>
        list.current?.querySelector('.open')?.scrollIntoView({ block: 'nearest' }),
      )
    } else {
      setDrawer(undefined)
      requestAnimationFrame(() =>
        list.current?.querySelector('.open')?.scrollIntoView({ block: 'nearest' }),
      )
      reset((v) => v + 1)
    }
  }
  async function upload(file?: File) {
    if (!file || busy) return
    setBusy(true)
    try {
      if (file.size > maxBytes) throw Error()
      const pattern = parseSvg(await file.text())
      load(pattern, file.name)
      notify(t('Pattern imported', '已导入纸样'))
    } catch {
      fail(true)
      show('import')
    } finally {
      setBusy(false)
    }
  }
  function save() {
    download(
      p.source ? name.replace(/(?:-seamlint)?(?:\.svg)?$/i, '-seamlint.svg') : name,
      'image/svg+xml',
      serialize(p),
    )
    close()
  }
  const modalTitles = {
    lab: t('Test lab', '测试实验室'),
    help: t('Quick guide', '快速指南'),
    settings: t('Check settings', '检查设置'),
    import: t('Import SVG', '导入 SVG'),
    file: t('Pattern files', '纸样文件'),
  }
  const lang = t('Switch to Chinese', 'Switch to English')
  const toggle = (id: string) =>
    setHidden(hidden.includes(id) ? hidden.filter((v) => v !== id) : [...hidden, id])
  const importDialog = () => {
    fail(false)
    show('import')
  }
  return (
    <div
      className={'app' + (wide ? ' wide' : '')}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        upload(e.dataTransfer.files[0])
      }}
    >
      <header>
        <h1>
          <img src="./logo.svg" alt="" />
          SeamLint
        </h1>
        <i />
        <button className="file" onClick={() => show('file')}>
          <Icon i={File01Icon} />
          <span>{name}</span>
          <Icon i={ArrowDown01Icon} size={15} />
        </button>
        <div className="spacer" />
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
      </header>
      <input
        ref={input}
        type="file"
        accept=".svg,image/svg+xml"
        hidden
        onChange={(e) => {
          upload(e.target.files?.[0])
          e.target.value = ''
        }}
      />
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
                    onClick={() => setLayers(layers.length === 1 && layers.includes(i) ? all(p) : [i])}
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
          key={revision}
          {...{ p, t, active, issues, hidden, layers, selected, select, wide }}
          expand={() => setWide(!wide)}
          pick={(r) => pick(r, true)}
        />
        <aside className={'right ' + (drawer === 'results' ? 'shown' : '')} ref={list}>
          <Inspection
            {...{ p, t, active, issues, results, limits, name, passed, tab }}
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
          {t('Results', '结果')} ({issues.length})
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
        v1.1.0
      </footer>
      {toast && (
        <div role="status">
          <Icon i={CheckmarkCircle02Icon} />
          {toast}
        </div>
      )}
      {dialog && (
        <Dialog {...{ t, close }} title={modalTitles[dialog]}>
          {dialog === 'file' && (
            <FileActions
              t={t}
              save={save}
              openDesign={(file, svg) => load(parseSvg(svg), file)}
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
          {dialog === 'help' && <Guide t={t} />}
          {dialog === 'import' && (
            <>
              <p>
                {t(
                  'Choose a SeamLint SVG or a supported FreeSewing 4.10.2 export (up to 2 MB). For Aaron, Hugo, Penelope, Sven and Teagan, only selected seams in the default layout are checked. Zero ease is assumed. Files stay on this device.',
                  '支持 SeamLint 标注 SVG 和 FreeSewing 4.10.2 的 Aaron、Hugo、Penelope、Sven、Teagan 默认版型。仅核对选定缝边，默认吃势为零。文件上限 2 MB，始终留在本机。',
                )}
              </p>
              {failure && (
                <p role="alert" className="error">
                  {t(
                    'Cannot read this file. Check the format or try the sample below.',
                    '文件无法读取，请检查格式或使用下方示例。',
                  )}
                </p>
              )}
              <button className="primary" disabled={busy} onClick={() => input.current?.click()}>
                {t('Choose SVG', '选择 SVG')}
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
