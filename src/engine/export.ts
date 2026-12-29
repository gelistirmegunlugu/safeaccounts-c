import { ensureImages } from './assets'
import { ctx2d, makeCanvas, type Cv } from './canvas'
import { loadBuiltInFonts, loadCustomFonts } from './fonts'
import { renderScene } from './render'
import type { Scene } from './types'
export type OutType = 'image/jpeg' | 'image/png' | 'image/webp'
export const EXT: Record<OutType, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
/** Font ve görseller hazır olmadan son ölçüm yapılmaz. */
export async function prepare(scene: Scene) {
  await loadBuiltInFonts(); await loadCustomFonts(scene); await document.fonts.ready
  const miss = await ensureImages(scene); if (miss.length) throw new Error(`${miss.length} görsel dosyası bu tarayıcıda bulunamadı. Taşınabilir proje dosyasını yeniden aç.`)
}
const MAX_PX = 60e6
export const superFactor = (w: number, h: number) => w * h * 9 <= 24e6 ? 3 : w * h * 4 <= MAX_PX ? 2 : 1
/** n×n alan ortalaması: tek seferde, doğrusal ağırlıkla, saydamlığı koruyarak indirir. */
function reduce(src: Cv, w: number, h: number, n: number): Cv {
  const out = makeCanvas(w, h), o = ctx2d(out)
  if (n === 1) { o.drawImage(src, 0, 0); return out }
  const s = ctx2d(src, true), rows = 128, N = n * n
  for (let y0 = 0; y0 < h; y0 += rows) {
    const H = Math.min(rows, h - y0), d = s.getImageData(0, y0 * n, w * n, H * n).data, im = o.createImageData(w, H), e = im.data, W = w * n
    for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 0
      for (let j = 0; j < n; j++) { let q = ((y * n + j) * W + x * n) * 4; for (let i = 0; i < n; i++, q += 4) { const A = d[q + 3]; r += d[q] * A; g += d[q + 1] * A; b += d[q + 2] * A; a += A } }
      const q = (y * w + x) * 4; if (a) { e[q] = r / a; e[q + 1] = g / a; e[q + 2] = b / a; e[q + 3] = a / N }
    }
    o.putImageData(im, 0, y0)
  }
  return out
}
/** Ekran yoğunluğu, tarayıcı yakınlaştırması ve tuval kamerasından bağımsız, gerçek piksel boyutunda çizim. */
export function rasterize(scene: Scene, matte?: string | null, skipTypes?: Set<string>): Cv {
  const { w, h } = scene.canvas, n = superFactor(w, h), big = makeCanvas(w * n, h * n)
  renderScene(ctx2d(big, true), scene, { scale: n, quality: 1, skipTypes })
  const out = reduce(big, w, h, n); big.width = big.height = 1
  if (matte) { const c = makeCanvas(w, h), x = ctx2d(c); x.fillStyle = matte; x.fillRect(0, 0, w, h); x.drawImage(out, 0, 0); return c }
  return out
}
export function hasAlpha(c: Cv) { const d = ctx2d(c, true).getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 255) return true; return false }
export async function encode(c: Cv, type: OutType, quality: number): Promise<Blob> {
  const b = await new Promise<Blob | null>(ok => c.toBlob(ok, type, quality))
  if (!b || b.type !== type) throw new Error(`Bu tarayıcı ${EXT[type].toUpperCase()} üretemiyor. JPG veya PNG seç.`)
  return b
}
export const canEncode = (t: OutType) => { const c = makeCanvas(1, 1); return c.toDataURL(t).startsWith('data:' + t) }
/** Dosya yeniden açılıp gerçek boyutu doğrulanır. */
export async function verify(blob: Blob, w: number, h: number) {
  const u = URL.createObjectURL(blob), im = new Image()
  try { im.src = u; await im.decode(); if (im.naturalWidth !== w || im.naturalHeight !== h) throw new Error(`Çıktı ${im.naturalWidth} × ${im.naturalHeight} çıktı, beklenen ${w} × ${h}.`) } finally { URL.revokeObjectURL(u) }
}
export async function exportScene(scene: Scene, o: { type: OutType; quality: number; matte?: string | null }) {
  await prepare(scene)
  const canvas = rasterize(scene, o.type === 'image/jpeg' ? o.matte ?? '#FFFFFF' : null)
  const blob = await encode(canvas, o.type, o.quality); await verify(blob, scene.canvas.w, scene.canvas.h); return { blob, canvas }
}
