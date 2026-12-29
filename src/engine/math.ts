import type { Mat, Rect } from './types'
export const ID: Mat = [1, 0, 0, 1, 0, 0]
export const mul = (m: Mat, n: Mat): Mat => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]
export const inv = (m: Mat): Mat => {
  const d = m[0] * m[3] - m[1] * m[2] || 1e-9
  return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d]
}
/** Yerel nokta → ölçek → saat yönünde dönüş → öteleme */
export const trs = (x: number, y: number, deg: number, s: number): Mat => {
  const t = deg * Math.PI / 180, c = Math.cos(t) * s, k = Math.sin(t) * s
  return [c, k, -k, c, x, y]
}
export const apply = (m: Mat, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]
export const decompose = (m: Mat) => ({ x: m[4], y: m[5], scale: Math.hypot(m[0], m[1]), rotation: Math.atan2(m[1], m[0]) * 180 / Math.PI })
export const matScale = (m: Mat) => Math.hypot(m[0], m[1])
export function mapRect(m: Mat, r: Rect): Rect {
  const p = [apply(m, r.x, r.y), apply(m, r.x + r.w, r.y), apply(m, r.x, r.y + r.h), apply(m, r.x + r.w, r.y + r.h)]
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]), x = Math.min(...xs), y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}
export function union(rs: Rect[]): Rect {
  if (!rs.length) return { x: 0, y: 0, w: 0, h: 0 }
  const x = Math.min(...rs.map(r => r.x)), y = Math.min(...rs.map(r => r.y))
  return { x, y, w: Math.max(...rs.map(r => r.x + r.w)) - x, h: Math.max(...rs.map(r => r.y + r.h)) - y }
}
export const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export function rng(seed: number) {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const hash = (x: number, y: number, s: number) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
/** Sabit tohumlu değer gürültüsü, 0–1 */
export function noise(x: number, y: number, s: number) {
  const X = Math.floor(x), Y = Math.floor(y); let u = x - X, v = y - Y
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v)
  return lerp(lerp(hash(X, Y, s), hash(X + 1, Y, s), u), lerp(hash(X, Y + 1, s), hash(X + 1, Y + 1, s), u), v)
}
export type RGB = [number, number, number]
export const hexToRgb = (h: string): RGB => {
  let s = h.replace('#', ''); if (s.length === 3) s = [...s].map(c => c + c).join('')
  const n = parseInt(s.slice(0, 6), 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]
}
export const rgba = (h: string, a: number) => { const [r, g, b] = hexToRgb(h); return `rgba(${r},${g},${b},${a})` }
export const luminance = ([r, g, b]: RGB) => .2126 * r + .7152 * g + .0722 * b
export const normalizeHex = (v: string): string | null => {
  let s = v.trim().replace(/^#/, ''); if (/^[0-9a-f]{3}$/i.test(s)) s = [...s].map(c => c + c).join('')
  return /^[0-9a-f]{6}$/i.test(s) ? '#' + s.toUpperCase() : null
}
export const mixHex = (a: string, b: string, t: number) => { const h = (s: string, i: number) => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16); return '#' + [0, 1, 2].map(i => Math.round(lerp(h(a, i), h(b, i), t)).toString(16).padStart(2, '0')).join('') }
