import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { createYellowScene } from '../engine/template'
import { getAsset, putAsset, ensureImages, sceneAssetIds, decodeToCanvas } from '../engine/assets'
import { loadCustomFonts } from '../engine/fonts'
import { prepare, encode, EXT, type OutType, rasterize } from '../engine/export'
import { renderToCanvas } from '../engine/render'
import { get, isScene, replaceScene, set, toast, type GalleryItem, type SavedItem } from './store'
import type { Scene } from '../engine/types'
import { uid } from './commands'
export const slug = (s: string) => s.normalize('NFC').toLocaleLowerCase('tr-TR').replace(/[ıİğüşöç]/g, c => ({ ı: 'i', İ: 'i', ğ: 'g', ü: 'u', ş: 's', ö: 'o', ç: 'c' })[c] ?? c).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tasarim'
export const uniqueName = (base: string, ext: string, used: Iterable<string>) => { const u = new Set(used); let n = `${base}.${ext}`; for (let i = 2; u.has(n); i++) n = `${base}-${i}.${ext}`; return n }
export function download(blob: Blob, name: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000) }
/** Daha önce verilen bir adı ikinci kez kullanmaz. */
export function claimName(base: string, ext: string) { const n = uniqueName(base, ext, get().usedNames); set(s => ({ usedNames: [...s.usedNames, n].slice(-2000) })); return n }

export async function packProject(name: string, scene: Scene, gallery: GalleryItem[] = []): Promise<Blob> {
  const ids = new Set([scene, ...gallery.flatMap(g => g.scene ?? [])].flatMap(s => [...sceneAssetIds(s), ...s.fonts.map(f => f.assetId)])); gallery.forEach(g => g.assetId && ids.add(g.assetId))
  const files: Record<string, Uint8Array> = {}, assets: { id: string; name: string; type: string; file: string }[] = []
  for (const id of ids) { if (id.startsWith('builtin:')) continue; const a = await getAsset(id); if (!a) throw new Error('Projede eksik görsel var, dosya oluşturulmadı.'); const file = `assets/${id}`; files[file] = new Uint8Array(await a.blob.arrayBuffer()); assets.push({ id, name: a.name, type: a.blob.type, file }) }
  files['project.json'] = strToU8(JSON.stringify({ app: 'safeaccounts-editor', version: 1, name, scene, gallery, favorites: get().favorites, assets }))
  return new Blob([zipSync(files, { level: 6 }) as BlobPart], { type: 'application/zip' })
}
export async function unpackProject(data: ArrayBuffer) {
  let z: Record<string, Uint8Array>
  try { z = unzipSync(new Uint8Array(data)) } catch { throw new Error('Dosya açılamadı. Bu editörden indirilen .safeproje dosyasını seç.') }
  if (!z['project.json']) throw new Error('Dosyada proje bilgisi yok.')
  const j = JSON.parse(strFromU8(z['project.json']))
  if (j.app !== 'safeaccounts-editor') throw new Error('Bu dosya SafeAccounts projesi değil.')
  if (j.version > 1) throw new Error('Proje daha yeni bir sürümle kaydedilmiş.')
  if (!isScene(j.scene)) throw new Error('Sahne verisi bozuk ya da eksik.')
  for (const a of j.assets ?? []) { if (!z[a.file]) throw new Error(`Proje dosyasında “${a.name}” eksik.`) }
  for (const a of j.assets ?? []) await putAsset(a.name, new Blob([z[a.file] as BlobPart], { type: a.type }), a.id)
  return j as { name: string; scene: Scene; gallery: GalleryItem[]; favorites?: string[] }
}
export async function thumbOf(scene: Scene, w = 240): Promise<string> { await prepare(scene); return renderToCanvas(scene, w / scene.canvas.w, { quality: .5 }).toDataURL('image/jpeg', .82) }
export async function snapshot(kind: 'projects' | 'templates', name = get().name) {
  const scene = get().scene, item: SavedItem = { id: uid('p'), name, at: Date.now(), scene, thumb: await thumbOf(scene) }; set(s => ({ [kind]: [item, ...s[kind]].slice(0, 60) } as never)); return item
}
export async function openScene(name: string, scene: Scene) { await loadCustomFonts(scene); await ensureImages(scene); replaceScene(scene); set({ name, selection: [], scope: null }) }
export async function saveProjectFile() { const { name, scene, gallery } = get(); try { download(await packProject(name, scene, gallery), claimName(slug(name), 'safeproje')); toast('Proje dosyası indirildi.', 'ok') } catch (e) { toast((e as Error).message, 'error') } }
export async function openProjectFile(f: File) {
  try { const p = await unpackProject(await f.arrayBuffer()); await snapshot('projects'); await openScene(p.name, p.scene); if (p.gallery?.length) set({ gallery: p.gallery }); if (p.favorites) set({ favorites: p.favorites }); toast(`“${p.name}” açıldı. Önceki projen Projeler listesinde.`, 'ok') } catch (e) { toast((e as Error).message, 'error') }
}
export async function newYellow() { await snapshot('projects'); await openScene('Steam 55K', createYellowScene()); toast('Sarı şablon açıldı. Önceki projen Projeler listesinde.', 'ok') }

// ---------- İlan galerisi ----------
export const canAdd = (count: number, max: number) => count < max
export async function addToGallery(item: () => Promise<GalleryItem>) {
  const max = get().rules.image.maxImagesPerListing
  if (!canAdd(get().gallery.length, max)) { toast(`Tek ilan için en fazla ${max} görsel. Tasarımların projende kalır; farklı ilanlar için Toplu üretim’i kullan.`, 'error'); return false }
  const g = await item(); if (!canAdd(get().gallery.length, max)) return false; set(s => ({ gallery: [...s.gallery, g] })); return true
}
export const addCurrent = () => addToGallery(async () => { const { scene, name } = get(); return { id: uid('i'), name, kind: 'scene', scene, w: scene.canvas.w, h: scene.canvas.h, thumb: await thumbOf(scene) } })
export async function addFile(f: File) {
  try {
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) throw new Error('Galeriye PNG, JPG veya WebP ekleyebilirsin.')
    return await addToGallery(async () => { const c = await decodeToCanvas(f), assetId = await putAsset(f.name, f), t = document.createElement('canvas'); t.width = 240; t.height = Math.round(240 * c.height / c.width); t.getContext('2d')!.drawImage(c, 0, 0, t.width, t.height); return { id: uid('i'), name: f.name.replace(/\.\w+$/, ''), kind: 'image', assetId, w: c.width, h: c.height, thumb: t.toDataURL('image/jpeg', .8) } })
  } catch (e) { toast((e as Error).message, 'error'); return false }
}
export async function itemBlob(g: GalleryItem, type: OutType, quality: number): Promise<Blob> {
  if (g.kind === 'scene') { await prepare(g.scene!); return encode(rasterize(g.scene!, type === 'image/jpeg' ? '#FFFFFF' : null), type, quality) }
  const a = await getAsset(g.assetId!); if (!a) throw new Error(`“${g.name}” bulunamadı.`)
  if (a.blob.type === type) return a.blob
  const c = await decodeToCanvas(a.blob, 12000), o = document.createElement('canvas'); o.width = c.width; o.height = c.height; const x = o.getContext('2d')!; if (type === 'image/jpeg') { x.fillStyle = '#FFF'; x.fillRect(0, 0, o.width, o.height) } x.drawImage(c, 0, 0); return encode(o, type, quality)
}
export async function bundle(items: { name: string; blob: () => Promise<Blob> }[], type: OutType, onStep: (i: number) => void): Promise<Blob> {
  const files: Record<string, Uint8Array> = {}
  for (let i = 0; i < items.length; i++) { onStep(i); files[uniqueName(items[i].name, EXT[type], Object.keys(files))] = new Uint8Array(await (await items[i].blob()).arrayBuffer()); await new Promise(r => setTimeout(r)) }
  return new Blob([zipSync(files, { level: 0 }) as BlobPart], { type: 'application/zip' })
}
