import { create } from 'zustand'
import { produce, setAutoFreeze } from 'immer'
import type { Scene } from '../engine/types'
import { createYellowScene } from '../engine/template'
import defaultRules from '../../itemsatis.rules.json'
import { dbDel, dbGet, dbKeys, dbPut } from './db'
setAutoFreeze(false)
export type Rules = typeof defaultRules
export interface GalleryItem { id: string; name: string; kind: 'scene' | 'image'; scene?: Scene; assetId?: string; w: number; h: number; thumb: string }
export interface SavedItem { id: string; name: string; at: number; scene: Scene; thumb: string }
export type Dialog = null | 'export' | 'batch' | 'listing' | 'rules' | 'preview' | 'return' | 'fonts' | 'password'
export interface Toast { id: number; text: string; kind: 'info' | 'error' | 'ok' }
interface State {
  ready: boolean; gate: 'checking' | 'setup' | 'locked' | 'open'; projectId: string; exports: SavedItem[]; desk: 'dark' | 'gray' | 'light'; name: string; scene: Scene; past: Scene[]; future: Scene[]
  selection: string[]; scope: string | null; zoom: number | 'fit'; dialog: Dialog; maskEdit: boolean
  saved: 'saving' | 'saved' | 'error'; toasts: Toast[]; left: boolean; right: boolean; tab: 'select' | 'canvas' | 'listing'
  recents: string[]; favorites: string[]; templates: SavedItem[]; projects: SavedItem[]; gallery: GalleryItem[]
  rules: Rules; rulesHistory: Rules[]; usedNames: string[]
}
/** Her cihazda farklı: yedek taşınınca iki proje aynı kimliğe düşmez. */
const newId = () => 'p_' + crypto.randomUUID().slice(0, 13)
export const useStore = create<State>(() => ({
  ready: false, gate: 'checking', projectId: newId(), exports: [], desk: 'gray', name: 'Steam 55K', scene: createYellowScene(), past: [], future: [], selection: [], scope: null, zoom: 'fit', dialog: null, maskEdit: false,
  saved: 'saved', toasts: [], left: false, right: false, tab: 'select', recents: [], favorites: ['#FFE203', '#CC0303', '#000000', '#FFFFFF', '#1746D1', '#6D28D9'], templates: [], projects: [], gallery: [],
  rules: defaultRules, rulesHistory: [], usedNames: [],
}))
export const get = useStore.getState, set = useStore.setState
export const DEFAULT_RULES = defaultRules

// ---------- Geçmiş ----------
let tx: Scene | null = null, lastKey = '', lastAt = 0
const push = (before: Scene) => set(s => ({ past: [...s.past.slice(-149), before], future: [] }))
/** key: aynı alandaki ardışık değişiklikler tek geri alma adımında toplanır. */
export function update(fn: (d: Scene) => void, key = '') {
  const before = get().scene, next = produce(before, fn); if (next === before) return
  if (!tx) { const now = Date.now(); if (!key || key !== lastKey || now - lastAt > 700) push(before); lastKey = key; lastAt = now }
  set({ scene: next })
}
export const begin = () => { tx ??= get().scene }
export const commit = () => { if (tx && tx !== get().scene) push(tx); tx = null; lastKey = '' }
export const cancel = () => { if (tx) set({ scene: tx }); tx = null }
const clean = (s: Scene, sel: string[]) => sel.filter(i => s.nodes[i])
const jump = (scene: Scene) => set(s => ({ scene, selection: clean(scene, s.selection), scope: s.scope && scene.nodes[s.scope] ? s.scope : null }))
export const undo = () => { if (tx) return; const { past, future, scene } = get(); if (!past.length) return; set({ past: past.slice(0, -1), future: [scene, ...future] }); lastKey = ''; jump(past[past.length - 1]) }
export const redo = () => { if (tx) return; const { past, future, scene } = get(); if (!future.length) return; set({ past: [...past, scene], future: future.slice(1) }); lastKey = ''; jump(future[0]) }
export const replaceScene = (scene: Scene) => { push(get().scene); jump(scene) }

export function toast(text: string, kind: Toast['kind'] = 'info') {
  const id = Date.now() + Math.random(); set(s => ({ toasts: [...s.toasts.slice(-3), { id, text, kind }] })); setTimeout(() => set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })), kind === 'error' ? 7000 : 3800)
}
export const useColor = (hex: string) => set(s => ({ recents: [hex, ...s.recents.filter(c => c !== hex)].slice(0, 12) }))

// ---------- Yerel kayıt ----------
const KEYS = ['recents', 'favorites', 'gallery', 'rules', 'rulesHistory', 'usedNames', 'desk'] as const
/** Her kayıt kendi anahtarında durur: birini yazmak ötekileri yeniden yazmaz, sayı sınırı yoktur. */
export const COLLECTIONS = { projects: 'proj:', templates: 'tpl:', exports: 'out:' } as const
export type Collection = keyof typeof COLLECTIONS
const COLS = Object.entries(COLLECTIONS) as [Collection, string][]
export function isScene(v: unknown): v is Scene {
  const s = v as Scene
  return !!s && s.version === 1 && s.canvas?.w > 0 && s.canvas?.h > 0 && Array.isArray(s.root) && !!s.nodes && !!s.data && !!s.band && Array.isArray(s.fonts)
    && s.root.every(i => s.nodes[i]) && Object.values(s.nodes).every(n => n.p && n.type && (n.children ?? []).every(c => s.nodes[c]))
}
export async function loadState() {
  try {
    const cur = await dbGet<{ id?: string; name: string; scene: Scene }>('kv', 'current')
    if (cur && isScene(cur.scene)) set({ name: cur.name, scene: cur.scene, projectId: cur.id ?? get().projectId })
    for (const k of KEYS) { const v = await dbGet('kv', k); if (v !== undefined) set({ [k]: v } as never) }
    const keys = await dbKeys('kv')
    for (const [c, pre] of COLS) {
      const old = await dbGet<SavedItem[]>('kv', c)
      if (Array.isArray(old)) { for (const i of old) await dbPut('kv', pre + i.id, i); await dbDel('kv', c) }
      const ids = new Set([...keys.filter(k => k.startsWith(pre)), ...(Array.isArray(old) ? old.map(i => pre + i.id) : [])]), items = (await Promise.all([...ids].map(k => dbGet<SavedItem>('kv', k)))).filter((i): i is SavedItem => !!i && isScene(i.scene))
      set({ [c]: items.sort((a, b) => b.at - a.at) } as never)
    }
  } catch { toast('Yerel kayıt okunamadı. Değişikliklerin için projeyi dosya olarak indir.', 'error') }
}
let timer = 0
const save = async () => {
  clearTimeout(timer); timer = 0; const { name, scene, projectId } = get()
  try { await dbPut('kv', 'current', { id: projectId, name, scene }); if (!timer) set({ saved: 'saved' }) } catch { set({ saved: 'error' }) }
}
export const saveNow = save
export function startAutosave() {
  useStore.subscribe((s, p) => {
    const bad = () => set({ saved: 'error' })
    if (s.scene !== p.scene || s.name !== p.name || s.projectId !== p.projectId) { if (s.saved !== 'saving') set({ saved: 'saving' }); clearTimeout(timer); timer = window.setTimeout(save, 350) }
    for (const k of KEYS) if (s[k] !== p[k]) dbPut('kv', k, s[k]).catch(bad)
    for (const [c, pre] of COLS) if (s[c] !== p[c]) { const was = new Map(p[c].map(i => [i.id, i])); for (const i of s[c]) { if (was.get(i.id) !== i) dbPut('kv', pre + i.id, i).catch(bad); was.delete(i.id) } for (const id of was.keys()) dbDel('kv', pre + id).catch(bad) }
  })
  const flush = () => { if (timer) void save() }
  addEventListener('pagehide', flush); document.addEventListener('visibilitychange', () => document.hidden && flush())
  // Şifreleyip yazma bitmeden kapatılırsa tarayıcı uyarır.
  addEventListener('beforeunload', e => { if (get().saved === 'saving') { flush(); e.preventDefault() } })
}
