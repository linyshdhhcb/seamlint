// Bundle the production assets for opening directly from disk, without a server.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'

const files = readdirSync('dist/assets')
function asset(pattern) {
  const matches = files.filter((file) => pattern.test(file))
  if (matches.length !== 1) throw Error('Expected one asset matching ' + pattern)
  return matches[0]
}
const read = (file) => readFileSync('dist/assets/' + file)
const data = (bytes, type) => 'data:' + type + ';base64,' + bytes.toString('base64')
const moduleUrl = (file) => JSON.stringify(data(read(file), 'text/javascript'))
const logo = data(readFileSync('dist/logo.svg'), 'image/svg+xml')
const entry = asset(/^index-.*\.js$/)
const styles = asset(/^index-.*\.css$/)
const lab = asset(/^benchmark\.worker-.*\.js$/)
const pdf = asset(/^pdf-.*\.js$/)
const worker = asset(/^pdf\.worker\.min-.*\.mjs$/)

// PDF.js wraps workerSrc in a module import on file: pages. A second blob URL
// inside that worker is inaccessible in WebKit. A data URL keeps the import local.
const js = read(entry)
  .toString()
  .replaceAll('./logo.svg', logo)
  .replace('new URL(`' + worker + '`,import.meta.url).href', () => moduleUrl(worker))
  .replace('import(`./' + pdf + '`)', () => 'import(' + moduleUrl(pdf) + ')')
  .replace(
    '`' + lab + '`',
    () =>
      'URL.createObjectURL(new Blob([Uint8Array.from(atob("' +
      read(lab).toString('base64') +
      '"),c=>c.charCodeAt(0))],{type:"text/javascript"}))',
  )
const css = read(styles)
  .toString()
  .replace(/url\(\.\/([\w-]+\.woff2)\)/g, (_, file) => 'url(' + data(read(file), 'font/woff2') + ')')
const notices = [readFileSync('LICENSE', 'utf8'), readFileSync('dist/THIRD_PARTY_NOTICES.txt', 'utf8')]
  .join('\n')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
const html = readFileSync('dist/index.html', 'utf8')
  .replace('./logo.svg', logo)
  .replace(
    /<script type="module"[^>]*><\/script>/,
    () => '<script type="module">' + js.replace(/<\/script/gi, '<\\/script') + '</script>',
  )
  .replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + css + '</style>')
  .replace('</body>', () => '<template>' + notices + '</template></body>')
for (const file of files) {
  if (html.includes(file)) throw Error('Offline build still references ' + file)
}
mkdirSync('work', { recursive: true })
writeFileSync('work/SeamLint.html', html)
