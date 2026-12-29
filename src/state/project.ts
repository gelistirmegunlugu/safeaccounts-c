import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { createYellowScene } from '../engine/template'
import { getAsset, putAsset, ensureImages, sceneAssetIds, decodeToCanvas } from '../engine/assets'
import { loadCustomFonts } from '../engine/fonts'
import { prepare, encode, EXT, type OutType, rasterize } from '../engine/export'
import { renderToCanvas } from '../engine/render'
import { get, isScene, saveNow, set, toast, useStore, type Collection, type GalleryItem, type SavedItem } from './store'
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
const EXPORT_LIMIT = 200
export async function snapshot(kind: Collection, name = get().name, scene = get().scene) {
  const item: SavedItem = { id: uid(kind[0]), name, at: Date.now(), scene, thumb: await thumbOf(scene) }; set(s => ({ [kind]: [item, ...s[kind]].slice(0, kind === 'exports' ? EXPORT_LIMIT : undefined) } as never)); return item
}
const freshName = (base: string) => { const u = new Set(get().projects.map(p => p.name)); let n = base; for (let i = 2; u.has(n); i++) n = `${base} ${i}`; return n }

// ---------- Projeler: açık tasarım kendi kaydına sürekli işlenir ----------
let synced: { id: string; name: string; scene: Scene } | null = null, syncTimer = 0
export async function syncProject(force = false) {
  clearTimeout(syncTimer); syncTimer = 0
  const { projectId: id, name, scene } = get(); if (!force && synced && synced.id === id && synced.name === name && synced.scene === scene) return
  synced = { id, name, scene }; const item: SavedItem = { id, name, at: Date.now(), scene, thumb: await thumbOf(scene) }
  set(s => ({ projects: [item, ...s.projects.filter(p => p.id !== id)] }))
}
export function startProjectSync() {
  const { projectId: id, name, scene, projects } = get(), rec = projects.find(p => p.id === id)
  synced = { id, name, scene }
  // Son saniyede kapatılmışsa açık tasarım kaydından yeni olabilir.
  if (rec ? rec.name !== name || JSON.stringify(rec.scene) !== JSON.stringify(scene) : JSON.stringify(scene) !== JSON.stringify(createYellowScene())) void syncProject(true)
  useStore.subscribe((s, p) => { if (s.scene !== p.scene || s.name !== p.name) { clearTimeout(syncTimer); syncTimer = window.setTimeout(() => void syncProject(), 1000) } })
}
/** Açık projeyi kaydeder ve başka bir tasarıma geçer. id verilmezse yeni proje kaydı açılır. */
export async function openScene(name: string, scene: Scene, id?: string) {
  await loadCustomFonts(scene); await ensureImages(scene); await syncProject()
  const pid = id ?? uid('p'), n = id ? name : freshName(name)
  if (id) synced = { id: pid, name: n, scene }
  set({ projectId: pid, name: n, scene, past: [], future: [], selection: [], scope: null, maskEdit: false }); if (!id) await syncProject(true)
}
export const openSaved = (kind: Collection, i: SavedItem) => kind === 'projects' ? i.id === get().projectId ? Promise.resolve() : openScene(i.name, i.scene, i.id) : openScene(i.name.replace(/\.\w+$/, ''), i.scene)
export async function copyProject(i: SavedItem) { const p = { ...i, id: uid('p'), name: freshName(`${i.name} kopyası`), at: Date.now() }; set(s => ({ projects: [p, ...s.projects] })); toast(`“${p.name}” oluşturuldu.`, 'ok') }
export async function removeSaved(kind: Collection, i: SavedItem) {
  if (kind === 'projects' && i.id === get().projectId) { const next = get().projects.find(p => p.id !== i.id); if (next) await openSaved('projects', next); else await openScene('Steam 55K', createYellowScene()) }
  set(s => ({ [kind]: s[kind].filter(x => x.id !== i.id) } as never))
}
export function renameSaved(kind: Collection, i: SavedItem, name: string) { if (kind === 'projects' && i.id === get().projectId) set({ name }); set(s => ({ [kind]: s[kind].map(x => x.id === i.id ? { ...x, name } : x) } as never)) }

export async function saveProjectFile() { const { name, scene, gallery } = get(); try { download(await packProject(name, scene, gallery), claimName(slug(name), 'safeproje')); toast('Proje dosyası indirildi.', 'ok') } catch (e) { toast((e as Error).message, 'error') } }
/** Bütün projeler, şablonlar, indirilenler ve görseller tek dosyada. Dosya şifresizdir. */
export async function saveBackup() {
  try {
    await syncProject(); const { projects, templates, exports, gallery, favorites, recents, rules, rulesHistory } = get(), files: Record<string, Uint8Array> = {}, assets: { id: string; name: string; type: string; file: string }[] = []
    const scenes = [...projects, ...templates, ...exports].map(i => i.scene).concat(gallery.flatMap(g => g.scene ?? [])), ids = new Set(scenes.flatMap(s => [...sceneAssetIds(s), ...s.fonts.map(f => f.assetId)])); gallery.forEach(g => g.assetId && ids.add(g.assetId))
    let miss = 0
    for (const id of ids) { if (id.startsWith('builtin:')) continue; const a = await getAsset(id); if (!a) { miss++; continue } const file = `assets/${id}`; files[file] = new Uint8Array(await a.blob.arrayBuffer()); assets.push({ id, name: a.name, type: a.blob.type, file }) }
    files['yedek.json'] = strToU8(JSON.stringify({ app: 'safeaccounts-editor', kind: 'backup', version: 1, projects, templates, exports, gallery, favorites, recents, rules, rulesHistory, assets }))
    download(new Blob([zipSync(files, { level: 6 }) as BlobPart], { type: 'application/zip' }), claimName('safeaccounts-yedek-' + new Date().toISOString().slice(0, 10), 'safeyedek'))
    toast(miss ? `Yedek indirildi, ancak ${miss} görsel bulunamadığı için eklenemedi.` : `Yedek indirildi • ${projects.length} proje`, miss ? 'error' : 'ok')
  } catch (e) { toast((e as Error).message, 'error') }
}
async function restoreBackup(z: Record<string, Uint8Array>) {
  const j = JSON.parse(strFromU8(z['yedek.json'])); if (j.app !== 'safeaccounts-editor' || j.kind !== 'backup') throw new Error('Bu dosya SafeAccounts yedeği değil.'); if (j.version > 1) throw new Error('Yedek daha yeni bir sürümle alınmış.')
  for (const a of j.assets ?? []) { if (!z[a.file]) throw new Error(`Yedekte “${a.name}” eksik.`) }
  for (const a of j.assets ?? []) await putAsset(a.name, new Blob([z[a.file] as BlobPart], { type: a.type }), a.id)
  await syncProject(); const cur = get().projectId
  // Aynı kaydın yeni olanı kalır; buradaki hiçbir kayıt silinmez.
  const merge = (mine: SavedItem[], theirs: unknown) => { const m = new Map(mine.map(i => [i.id, i])); for (const i of (Array.isArray(theirs) ? theirs : []) as SavedItem[]) { if (!i?.id || !isScene(i.scene)) continue; const o = m.get(i.id); if (!o) m.set(i.id, i); else if (i.id === cur) { if (JSON.stringify(i.scene) !== JSON.stringify(o.scene)) { const id = uid('p'); m.set(id, { ...i, id, name: `${i.name} (yedek)` }) } } else if (i.at > o.at) m.set(i.id, i) } return [...m.values()].sort((a, b) => b.at - a.at) }
  const n = get().projects.length; set(s => ({ projects: merge(s.projects, j.projects), templates: merge(s.templates, j.templates), exports: merge(s.exports, j.exports).slice(0, EXPORT_LIMIT), gallery: s.gallery.length ? s.gallery : j.gallery ?? [], favorites: [...new Set([...s.favorites, ...(j.favorites ?? [])])] }))
  toast(`Yedek yüklendi • ${get().projects.length - n} yeni proje`, 'ok')
}
export async function openProjectFile(f: File) {
  try {
    const buf = await f.arrayBuffer(); let z: Record<string, Uint8Array> = {}; try { z = unzipSync(new Uint8Array(buf)) } catch { /* unpackProject açıklayıcı hata verir */ }
    if (z['yedek.json']) { await restoreBackup(z); return }
    const p = await unpackProject(buf); await openScene(p.name, p.scene); if (p.gallery?.length) set({ gallery: p.gallery }); if (p.favorites) set({ favorites: p.favorites }); toast(`“${get().name}” açıldı. Önceki projen Projeler listesinde.`, 'ok')
  } catch (e) { toast((e as Error).message, 'error') }
}
export async function newYellow() { await openScene('Steam 55K', createYellowScene()); toast('Yeni proje açıldı. Önceki projen Projeler listesinde.', 'ok') }
export async function lockNow() { await syncProject(); await saveNow(); location.reload() }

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
