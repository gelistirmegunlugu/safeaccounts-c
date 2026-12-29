import { cancel, commit, begin, get, replaceScene, set, toast, update } from './store'
import type { NodeType, Props, Scene, SceneNode, Slot, BandDock } from '../engine/types'
import { createYellowScene, LINES, lineBrush, mk } from '../engine/template'
import { parentMatrix, resolve, textOf, worldBounds } from '../engine/render'
import { apply, decompose, inv, mapRect, mul, trs, union } from '../engine/math'
import { regions, BASE_H, BASE_W } from '../engine/layout'
import { importImage } from '../engine/assets'
import { setsFor } from '../engine/xp'
import { contrast, metal, readable, SCHEMES, shadowOf, type Scheme } from '../engine/schemes'
export const uid = (p = 'n') => p + '_' + Math.random().toString(36).slice(2, 9)
const SHARED: Slot[] = ['headline', 'product', 'free']
export const parentOf = (s: Scene, id: string): string | null => Object.values(s.nodes).find(n => n.children?.includes(id))?.id ?? null
const listOf = (s: Scene, id: string) => { const p = parentOf(s, id); return p ? s.nodes[p].children! : s.root }
export const pathTo = (s: Scene, id: string): string[] => { const p = parentOf(s, id); return p ? [...pathTo(s, p), id] : [id] }
const descend = (s: Scene, id: string): string[] => [id, ...(s.nodes[id]?.children ?? []).flatMap(c => descend(s, c))]
/** Seçimde hem grup hem çocuğu varsa yalnızca grup işlenir; kilitliler atlanır. */
export function targets(all = false): string[] {
  const { scene, selection } = get(), set = new Set(selection)
  return selection.filter(i => scene.nodes[i] && (all || !pathTo(scene, i).some(a => scene.nodes[a].locked)) && !pathTo(scene, i).slice(0, -1).some(a => set.has(a)))
}
export const select = (ids: string[], scope?: string | null) => set(s => ({ selection: ids, scope: scope === undefined ? s.scope : scope }))
export function selectNode(id: string, add = false) {
  const { scene, selection } = get()
  if (add) { select(selection.includes(id) ? selection.filter(i => i !== id) : [...selection, id]); return }
  select([id], parentOf(scene, id))
}
export const patch = (ids: string[], o: Partial<SceneNode>, key = '') => update(d => { for (const i of ids) if (d.nodes[i]) Object.assign(d.nodes[i], o) }, key && key + ids.join())
export const patchP = (ids: string[], o: Partial<Props>, key = '') => update(d => { for (const i of ids) if (d.nodes[i]) Object.assign(d.nodes[i].p, o) }, key && key + ids.join())
/** Dünya dönüşümünü düğümün kendi yerel kaydına çevirir. */
function setWorld(d: Scene, base: Scene, id: string, m: ReturnType<typeof trs>) { const l = decompose(mul(inv(parentMatrix(resolve(base), id)), m)); Object.assign(d.nodes[id], { x: l.x, y: l.y, rotation: l.rotation, scale: l.scale }) }
function freeBand(d: Scene, base: Scene) {
  if (d.band.dock === 'free') return
  const y = regions(base).band.y, H = base.canvas.h - regions(base).band.h * regions(base).band.s
  d.band.dock = 'free'; Object.assign(d.nodes.band, { x: 0, y: (y - H) / regions(base).band.s, rotation: 0, scale: 1 })
}
export function moveBy(start: Scene, ids: string[], dx: number, dy: number) {
  update(d => {
    for (const id of ids) {
      if (d.nodes[id].slot === 'band') { freeBand(d, start); const k = regions(start).band.s, o = start.band.dock === 'free' ? start.nodes[id] : { x: d.nodes[id].x, y: d.nodes[id].y }; if (start.band.dock !== 'free') { const R = regions(start).band; o.x = 0; o.y = (R.y - (start.canvas.h - R.h * R.s)) / R.s }; d.nodes[id].x = o.x + dx / k; d.nodes[id].y = o.y + dy / k; continue }
      const m = parentMatrix(resolve(start), id), i = inv([m[0], m[1], m[2], m[3], 0, 0]), [a, b] = apply(i, dx, dy)
      d.nodes[id].x = start.nodes[id].x + a; d.nodes[id].y = start.nodes[id].y + b
    }
  }, 'move')
}
export const nudge = (dx: number, dy: number) => { const t = targets(); if (t.length) moveBy(get().scene, t, dx, dy) }
export const transformTo = (start: Scene, id: string, m: ReturnType<typeof trs>) => update(d => setWorld(d, start, id, m))
export const selectionBounds = () => { const s = get().scene, r = resolve(s); return union(targets(true).map(i => worldBounds(r, i))) }
/** Seçimin sol üst köşesini tuval pikseline taşır. */
export function setPos(axis: 'x' | 'y', v: number) { const b = selectionBounds(), t = targets(); if (t.length) moveBy(get().scene, t, axis === 'x' ? v - b.x : 0, axis === 'y' ? v - b.y : 0) }
function around(fn: (c: [number, number]) => ReturnType<typeof trs>, key: string) {
  const s = get().scene, r = resolve(s), t = targets().filter(i => s.nodes[i].slot !== 'band' || s.band.dock === 'free'); if (!t.length) return
  const b = union(t.map(i => worldBounds(r, i))), c: [number, number] = [b.x + b.w / 2, b.y + b.h / 2], m = fn(c)
  update(d => t.forEach(i => setWorld(d, s, i, mul(m, r.world.get(i)!))), key)
}
export const rotateBy = (deg: number) => around(([x, y]) => mul(trs(x, y, deg, 1), trs(-x, -y, 0, 1)), 'rot')
export const scaleBy = (k: number) => around(([x, y]) => mul(trs(x, y, 0, k), trs(-x, -y, 0, 1)), 'scl')
export type Align = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom'
export function align(a: Align) {
  const s = get().scene, r = resolve(s), t = targets(); if (!t.length) return
  const ref = t.length > 1 ? union(t.map(i => worldBounds(r, i))) : { x: 0, y: 0, w: s.canvas.w, h: s.canvas.h }
  begin()
  for (const i of t) { const b = worldBounds(r, i), dx = a === 'left' ? ref.x - b.x : a === 'right' ? ref.x + ref.w - b.x - b.w : a === 'hcenter' ? ref.x + ref.w / 2 - b.x - b.w / 2 : 0, dy = a === 'top' ? ref.y - b.y : a === 'bottom' ? ref.y + ref.h - b.y - b.h : a === 'vcenter' ? ref.y + ref.h / 2 - b.y - b.h / 2 : 0; moveBy(s === get().scene ? s : get().scene, [i], dx, dy) }
  commit()
}
export function distribute(axis: 'x' | 'y') {
  const s = get().scene, r = resolve(s), t = targets(); if (t.length < 3) { toast('Eşit dağıtmak için en az üç öğe seç.'); return }
  const q = t.map(i => ({ i, b: worldBounds(r, i) })), S = axis === 'x' ? 'w' : 'h'; q.sort((a, b) => a.b[axis] - b.b[axis])
  const first = q[0].b[axis], last = q[q.length - 1].b, gap = (last[axis] + last[S] - first - q.reduce((v, e) => v + e.b[S], 0)) / (q.length - 1)
  begin(); let at = first
  for (const e of q) { const d = at - e.b[axis]; moveBy(get().scene, [e.i], axis === 'x' ? d : 0, axis === 'y' ? d : 0); at += e.b[S] + gap }
  commit()
}
export function reorder(dir: 'front' | 'back' | 'up' | 'down') {
  const t = targets(); update(d => { for (const id of dir === 'back' || dir === 'up' ? [...t].reverse() : t) { const l = listOf(d, id), i = l.indexOf(id), j = dir === 'front' ? l.length - 1 : dir === 'back' ? 0 : dir === 'up' ? Math.min(l.length - 1, i + 1) : Math.max(0, i - 1); l.splice(i, 1); l.splice(j, 0, id) } })
}
/** Katman listesinde aynı üst öğe içinde sürükleyerek sıralama. */
export const dropBefore = (id: string, target: string) => update(d => { const a = listOf(d, id), b = listOf(d, target); if (a !== b && parentOf(d, id) !== parentOf(d, target)) return; const i = a.indexOf(id); a.splice(i, 1); const j = a.indexOf(target); a.splice(j + (i <= j ? 1 : 0), 0, id) })
export function remove() {
  const t = targets(); if (!t.length) { if (get().selection.length) toast('Seçili öğe kilitli. Silmek için önce kilidini aç.'); return }
  update(d => { for (const id of t) { const l = listOf(d, id); l.splice(l.indexOf(id), 1); for (const x of descend(d, id)) delete d.nodes[x] } }); select([])
}
export function duplicate() {
  const s = get().scene, r = resolve(s), t = targets(); if (!t.length) return; const made: string[] = []
  if (t.some(i => s.nodes[i].slot === 'band' || s.nodes[i].type === 'background')) { toast('Bant ve zemin tek kopya olarak kalır. İçlerindeki öğeleri çoğaltabilirsin.'); return }
  update(d => {
    for (const id of t) {
      const clone = (src: string): string => {
        const n = structuredClone(s.nodes[src]), nid = uid(); n.id = nid
        if (n.p.bind) { n.p.text = textOf(s, s.nodes[src]); delete n.p.bind }
        const f = r.frames.get(src)
        if (n.slot && !SHARED.includes(n.slot)) { if (f) { const l = decompose(mul(trs(f.x, f.y, 0, f.s), trs(n.x, n.y, n.rotation, n.scale))); Object.assign(n, { x: l.x, y: l.y, scale: l.scale }); if (f.sizeMul && n.p.size) n.p.size *= f.sizeMul } delete n.slot }
        if (n.children) n.children = n.children.map(clone); d.nodes[nid] = n; return nid
      }
      const nid = clone(id), l = listOf(d, id), k = 14 / Math.hypot(...parentMatrix(r, id).slice(0, 2)); l.splice(l.indexOf(id) + 1, 0, nid)
      d.nodes[nid].name += ' kopya'; d.nodes[nid].x += k; d.nodes[nid].y += k; d.nodes[nid].locked = false; made.push(nid)
    }
  }); select(made)
}
export function group() {
  const s = get().scene, r = resolve(s), t = targets(); if (t.length < 2) { toast('Gruplamak için en az iki öğe seç.'); return }
  const par = parentOf(s, t[0]); if (t.some(i => parentOf(s, i) !== par)) { toast('Yalnızca aynı düzeydeki öğeler gruplanabilir.'); return }
  if (t.some(i => s.nodes[i].slot && !SHARED.includes(s.nodes[i].slot!))) { toast('Bant ve XP yazıları otomatik yerleşir, gruba alınamaz. Önce çoğaltıp kopyayı gruplayabilirsin.'); return }
  const slots = new Set(t.map(i => s.nodes[i].slot)), same = slots.size === 1, slot = par ? undefined : same ? [...slots][0] : 'free' as Slot
  const gid = uid('g'), order = par ? s.nodes[par].children! : s.root, sorted = order.filter(i => t.includes(i))
  update(d => {
    const g = mk(gid, 'Grup', 'group', {}, { children: sorted, slot }), l = par ? d.nodes[par].children! : d.root, F = slot === 'free' ? regions(s).free : null
    for (const i of sorted) { const n = d.nodes[i]; if (!par && !same) { const q = decompose(mul(inv(trs(F!.x, F!.y, 0, F!.s)), r.world.get(i)!)); Object.assign(n, q) } delete n.slot }
    const at = l.indexOf(sorted[sorted.length - 1]); l.splice(at + 1, 0, gid); d.nodes[gid] = g
    for (const i of sorted) l.splice(l.indexOf(i), 1)
  }); select([gid])
}
export function ungroup() {
  const s = get().scene, t = targets().filter(i => s.nodes[i].children && s.nodes[i].slot !== 'band'); if (!t.length) { toast('Çözülecek bir grup seç.'); return }
  const out: string[] = []
  update(d => { for (const id of t) { const g = s.nodes[id], l = listOf(d, id), gm = trs(g.x, g.y, g.rotation, g.scale), at = l.indexOf(id); for (const c of g.children!) { const n = d.nodes[c]; Object.assign(n, decompose(mul(gm, trs(n.x, n.y, n.rotation, n.scale)))); if (g.slot && !(n.slot && !SHARED.includes(n.slot))) n.slot = g.slot; n.opacity *= g.opacity; out.push(c) } l.splice(at, 1, ...g.children!); delete d.nodes[id] } }); select(out)
}
export function resetSelected() {
  const base = createYellowScene(), t = targets(true)
  update(d => { for (const id of t) for (const x of descend(d, id)) { const o = base.nodes[x], n = d.nodes[x]; if (o) { const kids = n.children; Object.assign(n, structuredClone(o)); if (kids) n.children = kids } else if (x === id) Object.assign(n, { rotation: 0, scale: 1, opacity: 1 }) } })
}
export function addNode(type: NodeType, name: string, p: Props, o: Partial<SceneNode> = {}) {
  const id = uid(); update(d => { d.nodes[id] = mk(id, name, type, p, { x: BASE_W / 2, y: (BASE_H - 107) / 2, slot: 'free', ...o }); if (type === 'pattern') d.root.splice(1, 0, id); else d.root.push(id) }); select([id], null); set({ tab: 'select' }); return id
}
export const addText = () => addNode('text', 'Yeni metin', { text: 'YENİ METİN', font: 'SA Vurgu', fit: 'size', size: 72, spacing: 0, slant: 0, color: '#000000', align: 'center' })
export const SHAPES = { rect: ['Dikdörtgen', 240, 120], ellipse: ['Elips', 180, 180], triangle: ['Üçgen', 180, 160], line: ['Çizgi', 280, 8], bolt: ['Şimşek', 80, 140] } as const
export const addShape = (k: keyof typeof SHAPES) => addNode('shape', SHAPES[k][0], { shape: k, w: SHAPES[k][1], h: SHAPES[k][2], color: '#CC0303', corner: k === 'line' ? 4 : 0 })
export const addGlint = () => addNode('glint', 'Parıltı', { radius: 60, w: 120, h: 120, rays: 12, color: '#FFE9B8', intensity: 1, seed: Math.floor(Math.random() * 999) })
export const addPattern = (kind: string) => addNode('pattern', 'Desen', { kind, color: '#F28C00', cx: BASE_W / 2, cy: 320, density: 1, dot: 1, arms: 20, reach: 1.3, stretch: 1, fade: .3, angle: 0, seed: 5 }, { x: 0, y: 0, opacity: .5 })
export async function addImage(f: File) { try { const { id, w, h } = await importImage(f), k = Math.min(1, 320 / Math.max(w, h)); addNode('image', f.name.replace(/\.\w+$/, ''), { assetId: id, w: w * k, h: h * k }) } catch (e) { toast((e as Error).message, 'error') } }

// ---------- İçerik ----------
export const setXp = (v: number) => update(d => { d.data.xp = v; d.data.amountCustom = null }, 'xp')
export function setSets(raw: string): string | null {
  const s = get().scene
  if (s.data.setCustom !== null) { update(d => { d.data.setCustom = raw }, 'sets'); return null }
  if (!/^\d+$/.test(raw.trim())) return 'Set sayısı pozitif bir tam sayı olmalı.'
  const n = Number(raw) * s.data.xpPerSet
  if (n < 1) return 'En az 1 set yaz.'
  if (n > 99999) return `${raw} set, 99.999 XP sınırını aşıyor. En fazla ${Math.floor(99999 / s.data.xpPerSet)} set yaz veya bağlantıyı kapat.`
  update(d => { d.data.xp = n; d.data.amountCustom = null }, 'xp'); return null
}
export const linkSets = (on: boolean) => update(d => { d.data.setCustom = on ? null : String(setsFor(d.data.xp, d.data.xpPerSet) ?? '') })
export const setDock = (dock: BandDock) => update(d => { if (dock === 'free') { const s = get().scene; if (s.band.dock === 'hidden') d.band.dock = 'free'; else freeBand(d, s) } else d.band.dock = dock })
export interface Preset { name: string; body: string | null; swatch: string; amount: string; unit: string }
export const PACKS: Preset[] = [
  { name: 'Siyah', body: null, swatch: '#141416', amount: '#FFE600', unit: '#FFFFFF' }, { name: 'Kırmızı', body: '#C8102E', swatch: '#C8102E', amount: '#FFE600', unit: '#FFFFFF' },
  { name: 'Kobalt', body: '#1746D1', swatch: '#1746D1', amount: '#FFE600', unit: '#FFFFFF' }, { name: 'Açık gümüş', body: '#D5D9DE', swatch: '#D5D9DE', amount: '#C40012', unit: '#101012' }, { name: 'Mor', body: '#6D28D9', swatch: '#6D28D9', amount: '#FFE600', unit: '#FFFFFF' },
]
export const applyPack = (k: Preset) => update(d => { const b = Object.values(d.nodes).find(n => n.p.part === 'body'); if (b) b.p.tint = k.body; if (d.nodes.amount) d.nodes.amount.p.color = k.amount; if (d.nodes.unit) d.nodes.unit.p.color = k.unit })

// ---------- Renk kombinasyonları ve yazı zeminleri ----------
const BAND_TEXT = ['setNumber', 'setLabel', 'separator', 'delivery']
const ground = (s: Scene) => { const p = Object.values(s.nodes).find(n => n.type === 'background')?.p; return p?.fill === 'linear' || p?.fill === 'radial' ? p.stops?.[0]?.color ?? '#FFFFFF' : p?.color ?? '#FFFFFF' }
export const lineOn = (s: Scene, text: string) => { const l = LINES.find(x => x.text === text)!; return !!s.nodes[l.brush]?.visible }
/** Zemin değişince yazı okunur kalır; geri alınınca eski rengine döner. */
function recolor(d: Scene, ids: readonly string[], on: string, wish: string[], keep = false) {
  for (const id of ids) { const p = d.nodes[id]?.p; if (!p) continue; const was = p.color!, back = p.altColor, next = keep && contrast(was, on) >= 3 ? was : back && contrast(back, on) >= 3 ? back : readable(on, [was, ...wish], 4.5); if (next !== was) { p.altColor = was; p.color = next } }
}
export function setLineBg(text: string, on: boolean) {
  const l = LINES.find(x => x.text === text)!
  update(d => {
    const t = d.nodes[l.text]; if (!t) return
    const bg = ground(d), ids = [l.text, ...l.also]
    if (on) {
      if (!d.nodes[l.brush]) {
        const main = d.nodes.brush?.p.color ?? '#CC0303', ink = d.nodes['accent-left-1']?.p.color ?? '#000000'
        const n = lineBrush(l.brush, l.brush === 'brush-level' ? ink : main), o = createYellowScene().nodes[l.text]
        n.x += t.x - o.x; n.y += t.y - o.y; n.slot = t.slot; d.nodes[n.id] = n
        const list = listOf(d, l.text), at = LINES.flatMap(q => [q.text, ...q.also]).map(i => list.indexOf(i)).filter(i => i >= 0); list.splice(l.brush === 'brush' ? list.indexOf(l.text) : Math.min(...at), 0, n.id)
      }
      const b = d.nodes[l.brush]; b.visible = true; recolor(d, ids, b.p.color!, contrast(bg, b.p.color!) > 8 ? [bg, '#FFFFFF', '#000000'] : ['#FFFFFF', '#000000'])
    } else { if (d.nodes[l.brush]) d.nodes[l.brush].visible = false; recolor(d, ids, bg, [d.nodes['accent-left-1']?.p.color ?? '#000000']) }
  })
}
export const setLineBgColor = (text: string, color: string) => update(d => { const l = LINES.find(x => x.text === text)!, b = d.nodes[l.brush]; if (!b) return; b.p.color = color; recolor(d, [l.text, ...l.also], color, ['#FFFFFF', '#000000'], true) }, 'lbg' + text)
export const setBandBg = (on: boolean) => update(d => { const b = d.nodes.bandBg; if (!b) return; b.visible = on; const c = on ? b.p.color! : ground(d); recolor(d, BAND_TEXT, c, ['#000000']); recolor(d, ['bolt'], c, [d.nodes.brush?.p.color ?? '#CC0303']) })
/** Başlık dışındaki yazıların zemini yazıyla birlikte taşınır. */
export const setTextBg = (ids: string[], on: boolean) => update(d => { for (const id of ids) { const p = d.nodes[id]?.p; if (!p) continue; p.bgOn = on; p.bgColor ??= d.nodes.brush?.p.color ?? '#CC0303'; if (on) recolor(d, [id], p.bgColor, ['#FFFFFF']); else if (p.altColor) { const c = p.color; p.color = p.altColor; p.altColor = c } } })
export const applyScheme = (k: Scheme) => update(d => {
  const base = createYellowScene().nodes
  // Tanınan bütün katmanlar önce şablon rengine döner, sonra kombinasyon uygulanır. Yazılar, konumlar ve açık zeminler değişmez.
  for (const [id, o] of Object.entries(base)) { const n = d.nodes[id]; if (!n) continue; for (const f of ['color', 'tint', 'frameTint', 'stops', 'fill'] as const) if (o.p[f] !== undefined) Object.assign(n.p, { [f]: structuredClone(o.p[f]) }); delete n.p.altColor }
  const col = (id: string, color: string, alt?: string) => { const p = d.nodes[id]?.p; if (p) { p.color = color; if (alt && alt !== color) p.altColor = alt } }
  col('background', k.bg); col('pattern', k.dots); col('shadow', shadowOf(k))
  for (const l of LINES) { const lvl = l.text === 'levelText', brush = lvl ? k.ink : k.brush, over = lvl ? readable(brush, [k.bg], 4) : k.onBrush, on = lineOn(d, l.text); col(l.brush, brush); for (const i of [l.text, ...l.also]) col(i, on ? over : k.ink, on ? k.ink : over) }
  for (const n of Object.values(d.nodes)) if (n.type === 'drop') n.p.color = k.ink
  const body = Object.values(d.nodes).find(n => n.p.part === 'body'); if (body) body.p.tint = k.pack
  if (k.stripes) for (const n of Object.values(d.nodes)) if (n.type === 'stripe') n.p.stops = metal(k.stripes)
  col('amount', k.amount); col('unit', k.unit); col('bandBg', k.band)
  const bandOn = d.nodes.bandBg?.visible ?? true
  for (const i of BAND_TEXT) col(i, bandOn ? k.onBand : k.ink, bandOn ? k.ink : k.onBand); col('bolt', bandOn ? k.bolt : k.brush, bandOn ? k.brush : k.bolt)
  // Kullanıcının eklediği yazılar yalnız okunmaz hâle geliyorsa değişir.
  for (const n of Object.values(d.nodes)) if (n.type === 'text' && n.slot === 'free' && !base[n.id]) { if (n.p.bgOn) { n.p.bgColor = k.brush; n.p.color = k.onBrush; n.p.altColor = k.ink } else n.p.color = readable(k.bg, [n.p.color, k.ink], 2.5) }
})
export const activeScheme = (s: Scene) => { const c = (i: string) => s.nodes[i]?.p.color, body = Object.values(s.nodes).find(n => n.p.part === 'body'); return SCHEMES.find(k => k.bg === c('background') && k.dots === c('pattern') && k.band === c('bandBg') && k.amount === c('amount') && (body?.p.tint ?? null) === k.pack && (!s.nodes.brush || c('brush') === k.brush)) ?? null }

// ---------- Tuval ----------
export function resize(w: number, h: number) {
  if (!(w >= 64 && h >= 64 && w <= 6000 && h <= 6000)) { toast('Ölçü 64 ile 6000 piksel arasında olmalı.', 'error'); return false }
  update(d => { d.canvas = { w: Math.round(w), h: Math.round(h) } }); return true
}
export function setProfile(p: Scene['profile']) {
  const { scene, rules } = get(); if (scene.profile === p) return
  const { width, height } = rules.image.recommended
  if (p === 'itemsatis' && (scene.canvas.w !== width || scene.canvas.h !== height)) { set({ dialog: 'return' }); return }
  update(d => { d.profile = p; d.lockAspect = p === 'itemsatis' })
}
export const resetToYellow = () => { const s = createYellowScene(); s.profile = get().scene.profile; replaceScene(s); select([], null) }
export const childrenBounds = (id: string) => { const r = resolve(get().scene); return mapRect(r.world.get(id)!, r.bounds.get(id)!) }
export { cancel, commit, begin }
