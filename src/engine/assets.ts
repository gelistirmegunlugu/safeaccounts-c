import { dbDel, dbGet, dbKeys, dbPut } from '../state/db'
import { makeCanvas, ctx2d, type Cv } from './canvas'
import type { Scene } from './types'
import foilUrl from '../../assets/foil.png'
import cardUrl from '../../assets/card.png'
export interface Asset { id: string; name: string; blob: Blob }
export const BUILTIN: Record<string, string> = { 'builtin:foil': foilUrl, 'builtin:card': cardUrl }
const mem = new Map<string, Asset>(), images = new Map<string, Cv>()

export async function getAsset(id: string): Promise<Asset | null> {
  const m = mem.get(id); if (m) return m
  if (BUILTIN[id]) { const a = { id, name: id.slice(8) + '.png', blob: await (await fetch(BUILTIN[id])).blob() }; mem.set(id, a); return a }
  const a = await dbGet<{ id: string; name: string; type: string; data: ArrayBuffer }>('assets', id)
  if (!a) return null
  const r = { id, name: a.name, blob: new Blob([a.data], { type: a.type }) }; mem.set(id, r); return r
}
export async function putAsset(name: string, blob: Blob, id = 'a_' + crypto.randomUUID()): Promise<string> {
  mem.set(id, { id, name, blob })
  // WebKit Blob'ları IndexedDB'de kaybedebildiği için ham bayt saklanır.
  await dbPut('assets', id, { id, name, type: blob.type, data: await blob.arrayBuffer() }); return id
}
export const imageOf = (id?: string): Cv | undefined => id ? images.get(id) : undefined
export async function decodeToCanvas(blob: Blob, maxSide = 4096): Promise<Cv> {
  const url = URL.createObjectURL(blob)
  try {
    const im = new Image(); im.src = url
    await new Promise((ok, no) => { im.onload = ok; im.onerror = () => no(new Error('Görsel okunamadı. PNG, JPG, WebP veya SVG dosyası seç.')) })
    let w = im.naturalWidth || 1024, h = im.naturalHeight || 1024
    if (blob.type === 'image/svg+xml') { const k = 1600 / Math.max(w, h); w *= k; h *= k }
    const k = Math.min(1, maxSide / Math.max(w, h)), c = makeCanvas(w * k, h * k)
    ctx2d(c).drawImage(im, 0, 0, c.width, c.height); return c
  } finally { URL.revokeObjectURL(url) }
}
export const sceneAssetIds = (s: Scene) => [...new Set(Object.values(s.nodes).map(n => n.p.assetId).filter((x): x is string => !!x))]
/** Sahnedeki bütün görseller çözülmeden son çizim yapılmaz. Eksik kimlikleri döndürür. */
export async function ensureImages(s: Scene): Promise<string[]> {
  const miss: string[] = []
  await Promise.all(sceneAssetIds(s).map(async id => {
    if (images.has(id)) return
    const a = await getAsset(id); if (!a) { miss.push(id); return }
    images.set(id, await decodeToCanvas(a.blob))
  })); return miss
}
export async function pruneAssets(keep: Set<string>) { for (const k of await dbKeys('assets')) if (!keep.has(k)) { await dbDel('assets', k); mem.delete(k); images.delete(k) } }

const SAFE = new Set('svg g path rect circle ellipse line polyline polygon defs lineargradient radialgradient stop clippath mask use symbol title desc text tspan'.split(' '))
/** Betik, dış kaynak ve gömülü HTML içermeyen SVG üretir. */
export function sanitizeSvg(src: string): string {
  const doc = new DOMParser().parseFromString(src, 'image/svg+xml'), root = doc.documentElement
  if (doc.querySelector('parsererror') || root.nodeName.toLowerCase() !== 'svg') throw new Error('Geçerli bir SVG dosyası değil.')
  const walk = (e: Element) => {
    for (const c of [...e.children]) SAFE.has(c.localName.toLowerCase()) ? walk(c) : c.remove()
    for (const a of [...e.attributes]) {
      const n = a.name.toLowerCase(), v = a.value.replace(/\s/g, '').toLowerCase()
      if (n.startsWith('on') || (n.endsWith('href') && !v.startsWith('#')) || /url\((?!['"]?#)/.test(v) || /javascript:|@import|expression\(/.test(v)) e.removeAttribute(a.name)
    }
  }
  walk(root)
  const vb = (root.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number)
  if (vb.length === 4 && vb[2] > 0) { root.setAttribute('width', String(vb[2])); root.setAttribute('height', String(vb[3])) }
  if (!root.getAttribute('xmlns')) root.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  return new XMLSerializer().serializeToString(root)
}
export async function importImage(file: File): Promise<{ id: string; w: number; h: number }> {
  let blob: Blob = file
  if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) blob = new Blob([sanitizeSvg(await file.text())], { type: 'image/svg+xml' })
  else if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) throw new Error('Desteklenen türler: PNG, JPG, WebP ve SVG.')
  const c = await decodeToCanvas(blob), id = await putAsset(file.name, blob); images.set(id, c); return { id, w: c.width, h: c.height }
}
