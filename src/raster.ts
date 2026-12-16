import { pathData, seamRuns, type Line, type Point } from './pdfLines'
import type { Outline } from './pdfTiles'

export type Gray = { data: Uint8Array; w: number; h: number }

export function grayscale(canvas: HTMLCanvasElement): Gray {
  const { width: w, height: h } = canvas
  const pixels = canvas.getContext('2d')!.getImageData(0, 0, w, h).data
  const data = new Uint8Array(w * h)
  for (let i = 0, j = 0; i < data.length; i++, j += 4)
    data[i] = Math.min(pixels[j], pixels[j + 1], pixels[j + 2])
  return { data, w, h }
}

// Square closing seals tiny breaks in a faint pen stroke. Do not invent a
// connection across a missing sheet or a long dashed line.
function close(bits: Uint8Array, w: number, h: number, r: number) {
  const tmp = new Uint8Array(bits.length)
  function pass(
    src: Uint8Array,
    dst: Uint8Array,
    n: number,
    rows: number,
    step: number,
    stride: number,
    min: number,
  ) {
    for (let y = 0; y < rows; y++) {
      const start = y * stride
      let sum = 0
      for (let x = -r; x < n; x++) {
        if (x + r < n) sum += src[start + (x + r) * step]
        if (x > r) sum -= src[start + (x - r - 1) * step]
        if (x >= 0) dst[start + x * step] = sum >= min ? 1 : 0
      }
    }
  }
  for (const min of [1, 2 * r + 1]) {
    pass(bits, tmp, w, h, 1, w, min)
    pass(tmp, bits, h, w, w, 1, min)
  }
}

const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
// Douglas-Peucker on two arcs to avoid a degenerate chord on a closed loop.
function simplify(path: Point[], epsilon: number) {
  let split = 0
  for (let i = 1; i < path.length; i++)
    if (dist(path[0], path[i]) > dist(path[0], path[split])) split = i
  const out: Point[] = []
  path.push(path[0])
  function reduce(i: number, j: number, depth: number) {
    const a = path[i],
      b = path[j],
      dx = b[0] - a[0],
      dy = b[1] - a[1]
    let largest = epsilon * dist(a, b),
      at = 0
    for (let k = i + 1; k < j; k++) {
      const d = Math.abs((path[k][0] - a[0]) * dy - (path[k][1] - a[1]) * dx)
      if (d > largest) {
        largest = d
        at = k
      }
    }
    if (!at || depth > 18) {
      out.push(a)
      return
    }
    reduce(i, at, depth + 1)
    reduce(at, j, depth + 1)
  }
  reduce(0, split, 0)
  reduce(split, path.length - 1, 0)
  return out
}

// Follow the pixel edges clockwise with the selected 4-connected region
// on the right. A separate island of text inside a piece has no effect.
function boundary(bits: Uint8Array, w: number, start: number) {
  let x = start % w,
    y = Math.floor(start / w),
    dir = 0
  const dx = [1, 0, -1, 0],
    dy = [0, 1, 0, -1]
  const inside = [0, -1, -w - 1, -w]
  const points: Point[] = []
  do {
    if (points.length > 80000) return []
    points.push([x, y])
    x += dx[dir]
    y += dy[dir]
    const pos = y * w + x
    if (bits[pos + inside[dir]] !== 2) dir = (dir + 1) % 4
    else if (bits[pos + inside[(dir + 3) % 4]] === 2) dir = (dir + 3) % 4
  } while (y * w + x !== start || dir !== 0)
  return points
}

// Estimate the median ink width along the outer normal. Offset the inner
// polygon by half that width so the two ends of a straight edge include
// the half strokes at its corners. Ignore wide marks and intersections.
function center(path: Point[], gray: Gray, threshold: number, ppm: number) {
  const { data, w } = gray
  const samples: number[] = []
  const normals = path.map((a, i): Point => {
    const b = path[(i + 1) % path.length],
      length = dist(a, b)
    const nx = (b[1] - a[1]) / length,
      ny = (a[0] - b[0]) / length
    for (let s = 1; s <= 5; s++) {
      const x = a[0] + ((b[0] - a[0]) * s) / 6,
        y = a[1] + ((b[1] - a[1]) * s) / 6
      let ink = 0
      for (let d = -Math.ceil(ppm * 0.5); d <= ppm * 3; d++) {
        if (data[Math.floor(y + d * ny) * w + Math.floor(x + d * nx)] < threshold) ink++
        else if (ink) break
      }
      if (ink && ink < ppm * 2.5) samples.push(ink)
    }
    return [nx, ny]
  })
  if (samples.length < path.length * 2) return []
  const radius = samples.sort((a, b) => a - b)[Math.floor(samples.length / 2)] / 2
  return path.map(([x, y], i): Point => {
    const [a, b] = normals[i],
      [c, d] = normals[(i + path.length - 1) % path.length]
    const k = radius / Math.max(0.5, 1 + a * c + b * d)
    return [x + k * (a + c), y + k * (b + d)]
  })
}

export function trace(gray: Gray, width: number, height: number) {
  const { w, h, data } = gray,
    ppm = w / width
  const lines: Line[] = [],
    outlines: Outline[] = []
  const polygons: Point[][] = []
  const result = { lines, outlines, polygons }
  if (ppm < 1.8 || Math.abs(h / height - ppm) > 0.02 * ppm || w * h > 18000000) return result
  const histogram = new Uint32Array(256)
  for (const p of data) histogram[p]++
  let paper = 255,
    sum = 0
  while (paper > 0 && (sum += histogram[paper]) < data.length * 0.2) paper--
  if (paper < 195) return result
  const bits = new Uint8Array(w * h)
  let dark = 0,
    shaded = 0
  for (const v of data) {
    if (v < paper - 65) dark++
    if (v < paper - 23) shaded++
  }
  // Scans of actual cut fabric have a large, lightly shaded interior.
  const filled = shaded > data.length * 0.14 && shaded < 0.84 * data.length && dark < shaded * 0.36
  if (dark > data.length * 0.19 || shaded > data.length * 0.86) return result
  // Reject dense text and photos. Use a darker threshold than the fabric
  // mask so that the weave itself does not count as printed text.
  let busy = 0
  for (let y = 0; y < h; y++) {
    let changes = 0
    for (let i = y * w + 1; i < (y + 1) * w; i++)
      if (data[i] < paper - 90 !== data[i - 1] < paper - 90) changes++
    if (changes > Math.max(50, width * 0.3)) busy++
  }
  if (busy > 0.25 * h) return result
  const threshold = paper - (filled ? 23 : 55)
  for (let i = 0; i < bits.length; i++) bits[i] = data[i] < threshold ? 1 : 0
  close(bits, w, h, Math.max(1, Math.round(ppm * (filled ? 0.55 : 0.19))))
  const queue = new Int32Array(w * h)
  const target = filled ? 1 : 0
  const offsets = [1, -1, w, -w]
  for (let start = 0; start < bits.length; start++) {
    if (bits[start] !== target) continue
    bits[start] = 2
    queue[0] = start
    let count = 1,
      left = w,
      right = 0,
      top = Math.floor(start / w),
      bottom = top
    for (let j = 0; j < count; j++) {
      const p = queue[j],
        x = p % w
      left = Math.min(left, x)
      right = Math.max(right, x)
      bottom = Math.max(bottom, Math.floor(p / w))
      for (const d of offsets) {
        if ((x === 0 && d === -1) || (x === w - 1 && d === 1) || bits[p + d] !== target) continue
        bits[p + d] = 2
        queue[count++] = p + d
      }
    }
    const dx = right - left + 1,
      dy = bottom - top + 1
    if (filled && count < 0.025 * data.length) continue
    if (
      count < 280 * ppm * ppm ||
      count < dx * dy * 0.12 ||
      Math.min(dx, dy) < 12 * ppm ||
      Math.max(dx, dy) < 20 * ppm
    )
      continue
    if (Math.min(left, top, w - right - 1, h - bottom - 1) < ppm * 0.9) continue
    if (dx > w * 0.78 && dy > h * 0.78 && count > dx * dy * 0.88) continue
    const raw = boundary(bits, w, start)
    if (!raw.length || raw.length > 10 * (dx + dy)) continue
    let path = simplify(raw, Math.max(1.25, ppm * (filled ? 0.85 : 0.52)))
    if (path.length > 350 || path.length < 3) continue
    // A notch or guide touching the boundary can make the trace go down
    // one side of the stroke and straight back up the other. Collapse only
    // narrow out-and-back excursions with almost coincident endpoints.
    for (let i = 0; i < path.length - 2; i++) {
      for (let j = Math.min(i + 24, path.length - 1); j >= i + 2; j--) {
        const gap = dist(path[i], path[j])
        if (gap > ppm * 3.5 || j - i > path.length * 0.5) continue
        const detour = path.slice(i + 1, j)
        const reach = Math.max(...detour.map((p) => dist(path[i], p)))
        if (reach > 35 * ppm || reach < 2 * ppm) continue
        // A wider connection is only safe on an otherwise straight run.
        if (gap > ppm * 1.25) {
          const prev = path[(i + path.length - 1) % path.length],
            next = path[(j + 1) % path.length]
          const a = dist(prev, path[i]),
            b = dist(path[j], next)
          if (Math.min(a, b) < 6 * ppm || dist(prev, next) < 0.994 * (a + b + gap)) continue
        }
        path.splice(i + 1, j - i - 1)
        break
      }
    }
    if (path.length < 3) continue
    path = simplify(path, Math.max(1.1, ppm * 0.38))
    if (path.length < 3) continue
    if (!filled) path = center(path, gray, threshold, ppm)
    if (!path.length) continue
    path = path.map(([x, y]) => [(x * width) / w, (y * height) / h])
    const parts = path.map((a, i) => {
      const b = path[(i + 1) % path.length]
      return { points: [a, b], length: dist(a, b) }
    })
    const perimeter = parts.reduce((n, s) => n + s.length, 0)
    if (perimeter > (4 * (dx + dy)) / ppm) continue
    // Thin enclosed strips between adjacent sizes or seam allowances are
    // especially likely to yield duplicate candidates.
    if ((4 * Math.PI * count) / (ppm * ppm * perimeter * perimeter) < 0.27) continue
    const outline = outlines.length
    polygons.push(path)
    outlines.push({ layer: '', pages: [], d: pathData(parts), perimeter })
    seamRuns(parts, (run) => {
      const length = run.reduce((n, s) => n + s.length, 0)
      if (length >= 12)
        lines.push({
          id: lines.length,
          layer: '',
          d: pathData(run),
          length,
          start: run[0].points[0],
          end: run.at(-1)!.points[1],
          outline,
        })
    })
    if (outlines.length >= 80 || lines.length > 800) break
  }
  return result
}
