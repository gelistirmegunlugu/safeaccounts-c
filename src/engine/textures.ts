import { ctx2d, makeCanvas, SlotCache, type Cv } from './canvas'
import { imageOf } from './assets'
import { clamp, hexToRgb, lerp, noise, rng, smooth, type RGB } from './math'
import type { Props } from './types'
export const FOIL_W = 1130, FOIL_H = 1392
const cache = new SlotCache<unknown>(80)
export const cached = <T>(slot: string, key: string, make: () => T) => cache.get(slot, key, make) as T
export const clearTextures = () => cache.clear()

interface Pix { w: number; h: number; d: Uint8ClampedArray; lum: Float32Array; soft: Float32Array }
function boxBlur(src: Float32Array, w: number, h: number, r: number, passes = 2) {
  let a = src, b = new Float32Array(src.length)
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) { let s = 0; const o = y * w; for (let x = -r; x <= r; x++) s += a[o + clamp(x, 0, w - 1)]; for (let x = 0; x < w; x++) { b[o + x] = s / (2 * r + 1); s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)] } }
    const c = p === 0 ? new Float32Array(src.length) : a === src ? new Float32Array(src.length) : a
    for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += b[clamp(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { c[y * w + x] = s / (2 * r + 1); s += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x] } }
    a = c
  }
  return a
}
/** Kaynağı okur. Zayıf alfa kalıntıları temizlenir, kaynak dosya değişmez. */
function pixels(id: string, W: number, H: number): Pix | null {
  const im = imageOf(id); if (!im) return null
  return cached('pix' + id, W + 'x' + H, () => {
    const c = makeCanvas(W, H), x = ctx2d(c, true), k = Math.min(W / im.width, H / im.height)
    x.drawImage(im, (W - im.width * k) / 2, (H - im.height * k) / 2, im.width * k, im.height * k)
    const d = x.getImageData(0, 0, W, H).data, lum = new Float32Array(W * H)
    for (let i = 0, j = 0; i < lum.length; i++, j += 4) {
      const a = d[j + 3]; d[j + 3] = a < 40 ? 0 : a > 244 ? 255 : Math.round((a - 40) / 204 * 255)
      lum[i] = .2126 * d[j] + .7152 * d[j + 1] + .0722 * d[j + 2]
    }
    return { w: W, h: H, d, lum, soft: boxBlur(lum, W, H, 4) }
  })
}
export function bodyMask(path: string, feather: number): Float32Array {
  return cached('mask', path + feather, () => {
    const c = makeCanvas(FOIL_W, FOIL_H), x = ctx2d(c, true); x.fill(new Path2D(path))
    const d = x.getImageData(0, 0, FOIL_W, FOIL_H).data, m = new Float32Array(FOIL_W * FOIL_H)
    for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] / 255
    return feather > 0 ? boxBlur(m, FOIL_W, FOIL_H, Math.max(1, Math.round(feather / 2))) : m
  })
}
const toCanvas = (d: Uint8ClampedArray, w: number, h: number) => { const c = makeCanvas(w, h), x = ctx2d(c); const im = x.createImageData(w, h); im.data.set(d); x.putImageData(im, 0, 0); return c }
/** 256 girişli yumuşak renk eğrisi. */
function ramp(stops: [number, RGB][]) {
  const out = new Float32Array(256 * 3)
  for (let l = 0; l < 256; l++) {
    let i = 0; while (i < stops.length - 2 && l > stops[i + 1][0]) i++
    const [a, A] = stops[i], [b, B] = stops[i + 1], t = clamp((l - a) / (b - a)), u = t * t * (3 - 2 * t) * .5 + t * .5
    for (let k = 0; k < 3; k++) out[l * 3 + k] = lerp(A[k], B[k], u)
  }
  return out
}
const mix = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
const dim = (a: RGB, t: number): RGB => [a[0] * t, a[1] * t, a[2] * t]
const WHITE: RGB = [255, 255, 255]
export function foilPart(slot: string, p: Props): Cv | null {
  const id = p.assetId!, px = pixels(id, FOIL_W, FOIL_H); if (!px) return null
  return cached('foil' + slot, JSON.stringify([id, p.part, p.maskPath, p.feather, p.tint, p.brightness, p.contrast]), () => {
    const m = bodyMask(p.maskPath!, p.feather ?? 3), d = new Uint8ClampedArray(px.d), n = px.lum.length
    let lut: Float32Array | null = null
    if (p.tint) {
      const c = hexToRgb(p.tint)
      // Gövde: ışıklılık yüzdeliklerine göre koyu gölge → taban → açık yansıma → nötr beyaz
      lut = p.part === 'body' ? ramp([[0, dim(c, .16)], [7, dim(c, .42)], [17, dim(c, .96)], [30, c], [70, mix(c, WHITE, .3)], [140, mix(c, WHITE, .66)], [225, [252, 252, 252]], [255, WHITE]])
        : ramp([[0, dim(c, .06)], [70, dim(c, .5)], [150, c], [205, mix(c, WHITE, .5)], [255, WHITE]])
    }
    const br = p.brightness ?? 1, ct = p.contrast ?? 1, plain = !lut && br === 1 && ct === 1, half = FOIL_W * (FOIL_H >> 1)
    for (let i = 0, j = 0; i < n; i++, j += 4) {
      const w = p.part === 'body' ? m[i] : (p.part === 'top') === (i < half) ? 1 - m[i] : 0
      if (w <= 0 || d[j + 3] === 0) { d[j + 3] = 0; continue }
      if (!plain) {
        if (lut) {
          // Koyu, düz bölgede sıkıştırma gürültüsü büyümesin diye yumuşatılmış ışıklılık kullanılır.
          const l = px.lum[i], v = p.part === 'body' ? lerp(px.soft[i], l, smooth(22, 60, l)) : l, q = clamp(v, 0, 255), a = Math.floor(q), f = q - a, b = Math.min(255, a + 1)
          for (let k = 0; k < 3; k++) d[j + k] = lerp(lut[a * 3 + k], lut[b * 3 + k], f)
        }
        if (br !== 1 || ct !== 1) for (let k = 0; k < 3; k++) d[j + k] = ((d[j + k] * br) / 255 - .5) * ct * 255 + 127.5
      }
      // Dikişte iki yarı saydam parça üst üste gelince arka plan sızmasın: alt parçalar maskenin altına uzanır.
      if (p.part === 'body') d[j + 3] = d[j + 3] * w
      else d[j + 3] = w < 1 ? d[j + 3] * clamp(w * 40) : d[j + 3]
    }
    return toCanvas(d, FOIL_W, FOIL_H)
  })
}
/** Kırışıklıkların ışık ve gölgesi. Şeritlerin ve rakamların üzerinden geçer. */
export function bodyShade(p: Props, lightOnly = false): Cv | null {
  const px = pixels(p.assetId!, FOIL_W, FOIL_H); if (!px) return null
  return cached('shade' + lightOnly, JSON.stringify([p.assetId, p.maskPath, p.feather]), () => {
    const m = bodyMask(p.maskPath!, p.feather ?? 3), d = new Uint8ClampedArray(px.d.length)
    for (let i = 0, j = 0; i < px.lum.length; i++, j += 4) {
      if (m[i] <= 0 || px.d[j + 3] === 0) continue
      const l = px.lum[i], hi = Math.pow(clamp((l - 26) / 200), .85) * .95, lo = lightOnly ? 0 : clamp((15 - px.soft[i]) / 15) * .22
      const v = hi > lo ? 255 : 0; d[j] = d[j + 1] = d[j + 2] = v; d[j + 3] = Math.max(hi, lo) * 255 * m[i] * px.d[j + 3] / 255
    }
    return toCanvas(d, FOIL_W, FOIL_H)
  })
}
export function bodyAlpha(p: Props): Cv | null {
  const px = pixels(p.assetId!, FOIL_W, FOIL_H); if (!px) return null
  return cached('bodyAlpha', JSON.stringify([p.assetId, p.maskPath, p.feather]), () => {
    const m = bodyMask(p.maskPath!, p.feather ?? 3), d = new Uint8ClampedArray(px.d.length)
    for (let i = 0, j = 3; i < m.length; i++, j += 4) d[j] = m[i] * px.d[j]
    return toCanvas(d, FOIL_W, FOIL_H)
  })
}
export const CARD_W = 1060, CARD_H = 1484
export function cardTexture(slot: string, p: Props): Cv | null {
  const px = pixels(p.assetId!, CARD_W, CARD_H); if (!px) return null
  return cached('card' + slot, JSON.stringify([p.assetId, p.tint, p.frameTint, p.brightness, p.contrast, p.interior]), () => {
    const d = new Uint8ClampedArray(px.d), [ix, iy, iw, ih, ir] = p.interior ?? [102, 104, 855, 1284, 55], br = p.brightness ?? 1, ct = p.contrast ?? 1
    const inner = (c: RGB) => ramp([[0, dim(c, .1)], [14, dim(c, .28)], [36, dim(c, .68)], [75, c], [130, mix(c, WHITE, .16)], [195, mix(c, WHITE, .55)], [255, [255, 253, 245]]])
    const frame = (c: RGB) => ramp([[0, dim(c, .14)], [60, dim(c, .5)], [120, c], [190, mix(c, WHITE, .42)], [255, WHITE]])
    const A = p.tint ? inner(hexToRgb(p.tint)) : null, B = p.frameTint ? frame(hexToRgb(p.frameTint)) : null
    for (let y = 0, i = 0; y < CARD_H; y++) for (let x = 0; x < CARD_W; x++, i++) {
      const j = i * 4; if (!d[j + 3]) continue
      const qx = Math.abs(x - ix - iw / 2) - iw / 2 + ir, qy = Math.abs(y - iy - ih / 2) - ih / 2 + ir
      const sd = Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - ir, t = clamp(.5 - sd / 3), l = Math.min(255, Math.round(px.lum[i])) * 3
      for (let k = 0; k < 3; k++) {
        const src = d[j + k]; let v = lerp(B ? B[l + k] : src, A ? A[l + k] : src, t)
        if (br !== 1) v = 255 * Math.pow(v / 255, 1 / br)
        if (ct !== 1) v = (v / 255 - .5) * ct * 255 + 127.5
        d[j + k] = v
      }
    }
    return toCanvas(d, CARD_W, CARD_H)
  })
}
/** Kuru fırça: alan, yerel koordinatın sabit tohumlu fonksiyonudur. Çözünürlük değişse de iz kaymaz. */
export const BRUSH_PAD = 26
export function brushTexture(slot: string, p: Props): { c: Cv; k: number } {
  const w = p.w!, h = p.h!, k = clamp(1700 / w, 1, 3)
  return cached('brush' + slot, JSON.stringify([w, h, p.color, p.seed, p.roughness, p.lean]), () => {
    const P = BRUSH_PAD, W = Math.ceil((w + 2 * P) * k), H = Math.ceil((h + 2 * P) * k), d = new Uint8ClampedArray(W * H * 4), [r, g, b] = hexToRgb(p.color!)
    const s = p.seed ?? 1, R = Math.max(.05, p.roughness ?? 1), lean = p.lean ?? 0, u1 = h / 203
    // Her satır için sol ve sağ uç: iri, orta ve ince kıl kümeleri
    for (let Y = 0; Y < H; Y++) {
      const v = Y / k - P - h / 2, V = v / (h / 2), q = v / u1
      const jag = (o: number, z: number) => ((noise(z / 24, 3, s + o) - .5) * 24 + (noise(z / 8, 9, s + o + 1) - .5) * 26 + (noise(z / 3.2, 5, s + o + 2) - .5) * 16) * R * u1
      const bulge = (1 - V * V) * 16 * u1
      const L0 = -w / 2 + 24 * u1 - bulge + Math.max(0, -V - .55) * 60 * u1, E0 = w / 2 - 20 * u1 + lean * (V + .4) - Math.max(0, V - .6) * 46 * u1
      for (let X = 0; X < W; X++) {
        const u = X / k - P - w / 2; let dl = u - L0, dr = E0 - u
        // Uçlardaki kıllar fırçanın çekildiği yöne eğimlidir.
        if (dl < 90 * u1) dl -= jag(20, q + dl / u1 * .3)
        if (dr < 90 * u1) dr += jag(40, q - dr / u1 * .3)
        if (dl < -30 * u1 || dr < -30 * u1) continue
        const T = -h / 2 + (7 + (noise(u / 120, 1, s + 60) - .5) * 13 + (noise(u / 30, 2, s + 61) - .5) * 6 * R) * u1, B = h / 2 - (7 + (noise(u / 140, 1, s + 70) - .5) * 14 + (noise(u / 34, 2, s + 71) - .5) * 6 * R) * u1
        const e = Math.min(dl / (11 * u1), dr / (10 * u1), (v - T) / (5.5 * u1), (B - v) / (5.5 * u1))
        let a = 1
        if (e < 1.6) {
          // Fırça yönünde uzun, enine çok ince kıl izleri
          const tilt = q + u / u1 * (Math.min(dl, dr) < 45 * u1 ? .3 : .07), st = noise(u / (26 * u1), tilt / 1.9, s + 80) * .62 + noise(u / (11 * u1), tilt / 1.15, s + 81) * .38
          a = smooth(.44, .60, e * .42 + (st - .5) * 1.25 * R + .32)
          if (e < -.9) a *= smooth(-1.7, -.9, e)
        }
        if (a <= 0) continue
        const tone = 1 + (noise(u / 70, q / 5, s + 90) - .5) * .05, j = (Y * W + X) * 4
        d[j] = r * tone; d[j + 1] = g * tone; d[j + 2] = b * tone; d[j + 3] = a * 255
      }
    }
    return { c: toCanvas(d, W, H), k }
  })
}
export interface Dot { x: number; y: number; r: number }
/** Işın demetleri halinde dizilen radyal tram noktaları (merkeze göre). */
export function halftoneDots(slot: string, p: Props): Dot[] {
  return cached('dots' + slot, JSON.stringify([p.density, p.dot, p.arms, p.reach, p.fade, p.angle, p.seed, p.stretch]), () => {
    const out: Dot[] = [], arms = Math.max(3, Math.round(p.arms ?? 24)), rand = rng(p.seed ?? 7), step = 10.2 / (p.density ?? 1), reach = (p.reach ?? 1) * 330, fade = p.fade ?? .35
    for (let i = 0; i < arms; i++) {
      const a0 = (i + .5) / arms * Math.PI * 2 + (p.angle ?? 0) * Math.PI / 180 + (rand() - .5) * .05, half = Math.PI / arms * .56, len = reach * (.88 + rand() * .24) / Math.hypot(Math.cos(a0) / (Math.cos(a0) < 0 ? p.stretch ?? 1 : Math.sqrt(p.stretch ?? 1) * 1.12), Math.sin(a0))
      for (let r = 120, row = 0; r < len * 1.25; r += step, row++) {
        const n = Math.max(2, Math.round(r * half * 2 / step))
        for (let q = 0; q < n; q++) {
          const t = (q + (row % 2 ? .75 : .25)) / n * 2 - 1, a = a0 + t * half
          const edge = 1 - Math.pow(Math.abs(t), 3) * .55, grow = lerp(.45, 1, smooth(120, 270, r)), end = 1 - smooth(len * (1.25 - fade), len * 1.25, r) * .75
          const size = 2.2 * edge * grow * end * (p.dot ?? 1); if (size > .28) out.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, r: size })
        }
      }
    }
    return out
  })
}
