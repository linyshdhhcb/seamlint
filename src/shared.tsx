import { HugeiconsIcon } from '@hugeicons/react'
import { AlertCircleIcon, Alert02Icon, CheckmarkCircle02Icon } from '@hugeicons/core-free-icons'
import type { ComponentProps, ReactNode } from 'react'
import { spans, type Finding, type Reading, type Pattern } from './core'

export type Translate = (en: string, zh: string) => string
const cn: Record<string, string> = {
  'Front bodice': '前片',
  'Back bodice': '后片',
  Sleeve: '袖片',
  Neckband: '领条',
  'Cut 1 on fold': '对折裁 1 片',
  'Cut 2 mirrored': '对称裁 2 片',
  'Side seam': '侧缝',
  Shoulder: '肩缝',
  'Front armhole': '前袖窿',
  'Back armhole': '后袖窿',
  'Sleeve seam': '袖底缝',
  'Sleeve cap': '袖山与袖窿',
  'Front raglan': '前插肩缝',
  'Back raglan': '后插肩缝',
  'Skirt front': '前裙片',
  'Skirt back': '后裙片',
  Custom: '定制',
}
export const local = (s: string, t: Translate) => t(s, Object.hasOwn(cn, s) ? cn[s] : s)
export const statusIcons = { error: AlertCircleIcon, warning: Alert02Icon, pass: CheckmarkCircle02Icon }
type Glyph = ComponentProps<typeof HugeiconsIcon>['icon']
export function Icon({ i, size = 18 }: { i: Glyph; size?: number }) {
  return <HugeiconsIcon icon={i} size={size} strokeWidth={1.8} aria-hidden="true" />
}
export function Button({
  i,
  label,
  children,
  ...props
}: { i: Glyph; label: string; children?: ReactNode } & ComponentProps<'button'>) {
  return (
    <button type="button" aria-label={label} title={label} {...props}>
      <Icon i={i} />
      {children}
    </button>
  )
}
export const keyOf = (r: Reading) => [r.seam, r.size, r.rule].join('-')
export function title(r: Finding, t: Translate) {
  if (r.cumulative) return t('Notch alignment', '剪口位置')
  if (r.combined) return t('Length after notch', '对位点后缝长')
  return r.rule === 'grade'
    ? t('Grading step', '放码增量')
    : r.rule === 'balance'
      ? t('Interval length', '分段缝长')
      : t('Seam length', '缝长匹配')
}
export function mm(n: number) {
  return (Math.abs(n) < 0.05 ? '0.0' : n.toFixed(1)) + ' mm'
}
export function pair(p: Pattern, r: Reading) {
  const { a, b } = p.seams[r.seam]
  return (r.rule === 'grade' ? [b, b] : [a, b]).map((edge) =>
    spans(edge)
      .map((s) => s.piece)
      .join(' + '),
  )
}
export const repo = 'https://github.com/linyshdhhcb/seamlint'
export function download(file: string, type: string, value: string) {
  const link = document.createElement('a')
  link.download = file
  link.href = URL.createObjectURL(new Blob([value], { type }))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 3000)
}
