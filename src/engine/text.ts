import { cssFont, fontVersion } from './fonts'
import { ctx2d, makeCanvas, type Cv } from './canvas'
import type { Props } from './types'
/** Ölçüler em cinsindendir (punto = 1). */
export interface Ink { x0: number; y0: number; x1: number; y1: number; cap: number }
export interface TextGeom { lines: string[]; font: string; weight?: number; spacing: number; slant: number; lineHeight: number; align: string; size: number; ox: number; oy: number; ink: { x: number; y: number; w: number; h: number } }
const EM = 200
let probe: Cv | null = null
const cache = new Map<string, Ink>()
let cacheV = -1

function advances(x: CanvasRenderingContext2D, line: string, size: number, spacing: number) {
  const chars = [...line], pos: number[] = []
  let pre = ''
  for (let i = 0; i < chars.length; i++) {
    // Ön ek genişliği farkı çift aralığını (kerning) korur.
    const w = x.measureText(pre + chars[i]).width - x.measureText(chars[i]).width
    pos.push(w + i * spacing * size); pre += chars[i]
  }
  return { chars, pos, width: x.measureText(line).width + Math.max(0, chars.length - 1) * spacing * size }
}
function paint(x: CanvasRenderingContext2D, g: Pick<TextGeom, 'lines' | 'spacing' | 'slant' | 'lineHeight' | 'align'>, size: number, op: 'fill' | 'stroke') {
  const rows = g.lines.map(l => advances(x, l, size, g.spacing)), max = Math.max(...rows.map(r => r.width))
  const k = Math.tan(g.slant * Math.PI / 180)
  x.textBaseline = 'alphabetic'; x.textAlign = 'left'
  rows.forEach((r, i) => {
    const sx = g.align === 'center' ? (max - r.width) / 2 : g.align === 'right' ? max - r.width : 0
    x.save(); x.transform(1, 0, -k, 1, sx, i * g.lineHeight * size)
    r.chars.forEach((c, j) => op === 'fill' ? x.fillText(c, r.pos[j], 0) : x.strokeText(c, r.pos[j], 0))
    x.restore()
  })
}
/** Gerçek mürekkep sınırları: metin çizilir ve pikseller taranır. */
export function measureInk(lines: string[], font: string, weight: number | undefined, spacing: number, slant: number, lineHeight: number, align: string): Ink {
  if (cacheV !== fontVersion()) { cache.clear(); cacheV = fontVersion() }
  const key = JSON.stringify([lines, font, weight, spacing, slant, lineHeight, align]), hit = cache.get(key); if (hit) return hit
  probe ??= makeCanvas(8, 8)
  let x = ctx2d(probe, true); const css = cssFont(font, weight, EM); x.font = css
  const w = Math.max(...lines.map(l => advances(x, l, EM, spacing).width)), pad = EM * 1.2
  const cap = (() => { const m = x.measureText('H'); return m.actualBoundingBoxAscent / EM })()
  probe.width = Math.min(8000, Math.ceil(w + pad * 2)); probe.height = Math.ceil(pad * 2 + EM * lineHeight * (lines.length - 1) + EM * .6)
  x = ctx2d(probe, true); x.font = css; x.fillStyle = '#000'; x.translate(pad, pad + EM * .3); paint(x, { lines, spacing, slant, lineHeight, align }, EM, 'fill')
  const W = probe.width, H = probe.height, d = x.getImageData(0, 0, W, H).data
  let a = W, b = H, c = -1, e = -1
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) if (d[(Y * W + X) * 4 + 3] > 90) { if (X < a) a = X; if (X > c) c = X; if (Y < b) b = Y; if (Y > e) e = Y }
  const r: Ink = c < 0 ? { x0: 0, y0: -cap, x1: .2, y1: 0, cap } : { x0: (a - pad) / EM, y0: (b - pad - EM * .3) / EM, x1: (c + 1 - pad) / EM, y1: (e + 1 - pad - EM * .3) / EM, cap }
  if (cache.size > 800) cache.clear()
  cache.set(key, r); return r
}
/** Kutuya sığan en büyük punto: gerçek sınırlarla ikili arama. */
export function fitSize(ink: Ink, w: number, h: number, extra: (s: number) => number) {
  let lo = 0, hi = 4000
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2, e = extra(m) * 2; ((ink.x1 - ink.x0) * m + e <= w && (ink.y1 - ink.y0) * m + e <= h) ? lo = m : hi = m }
  return lo
}
const outline = (p: Props, size: number) => Math.max((p.embolden ?? 0) * size, 0) / 2 + (p.strokeWidth ?? 0)
export function layoutText(p: Props, text: string, box?: { w: number; h: number }, sizeMul = 1): TextGeom {
  const lines = (text || ' ').normalize('NFC').split('\n'), align = p.align ?? 'center', lineHeight = p.lineHeight ?? 1
  const w = box?.w ?? p.w ?? 100, h = box?.h ?? p.h ?? 100
  let font = p.font ?? 'SA Vurgu', spacing = p.spacing ?? 0, slant = p.slant ?? 0, size = (p.size ?? 60) * sizeMul
  let ink: Ink
  if (font === 'auto' && p.candidates) {
    // Genişten dara: kutu yüksekliğini dolduran ilk aday, yoksa en yüksek sonucu veren.
    let best = -1
    for (const c of p.candidates) {
      const sp = p.spacing ?? c.spacing, sl = p.slant ?? c.slant, k = measureInk(lines, c.font, undefined, sp, sl, lineHeight, align)
      const s = fitSize(k, w, h, z => outline(p, z)), fill = s * (k.y1 - k.y0) / h
      if (fill > best + .02) { best = fill; font = c.font; spacing = sp; slant = sl }
      if (fill > .93) break
    }
  }
  if (font === 'auto') font = 'SA Vurgu'
  ink = measureInk(lines, font, p.weight, spacing, slant, lineHeight, align)
  let ox: number, oy: number
  if ((p.fit ?? 'box') === 'box') {
    size = fitSize(ink, w, h, z => outline(p, z))
    const e = outline(p, size), iw = (ink.x1 - ink.x0) * size
    ox = (align === 'left' ? -w / 2 + e : align === 'right' ? w / 2 - e - iw : -iw / 2) - ink.x0 * size
    oy = -(ink.y0 + ink.y1) / 2 * size
  } else {
    ox = -(align === 'left' ? ink.x0 : align === 'right' ? ink.x1 : (ink.x0 + ink.x1) / 2) * size
    oy = (ink.cap / 2 - (lines.length - 1) * lineHeight / 2) * size
  }
  const e = outline(p, size)
  return { lines, font, weight: p.weight, spacing, slant, lineHeight, align, size, ox, oy, ink: { x: ox + ink.x0 * size - e, y: oy + ink.y0 * size - e, w: (ink.x1 - ink.x0) * size + 2 * e, h: (ink.y1 - ink.y0) * size + 2 * e } }
}
export function drawText(x: CanvasRenderingContext2D, g: TextGeom, p: Props, shadow: (on: boolean) => void) {
  x.save(); x.translate(g.ox, g.oy); x.font = cssFont(g.font, g.weight, g.size); x.lineJoin = 'round'
  const em = (p.embolden ?? 0) * g.size, st = p.strokeWidth ?? 0
  shadow(true)
  if (st > 0) { x.strokeStyle = p.strokeColor ?? '#000'; x.lineWidth = st * 2 + em; paint(x, g, g.size, 'stroke'); shadow(false) }
  x.fillStyle = p.color ?? '#000'
  if (em > 0) { x.strokeStyle = p.color ?? '#000'; x.lineWidth = em; paint(x, g, g.size, 'stroke') }
  paint(x, g, g.size, 'fill'); shadow(false); x.restore()
}
