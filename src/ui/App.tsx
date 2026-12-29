import { useEffect, useRef, useState } from 'react'
import { get, redo, set, toast, undo, update, useStore } from '../state/store'
import * as C from '../state/commands'
import { lockNow, newYellow, openProjectFile, saveBackup, saveProjectFile } from '../state/project'
import { BASE } from '../engine/layout'
import { Btn, I, Icon, Seg } from './controls'
import { Stage } from './Stage'
import { Layers } from './Layers'
import { Inspector } from './Inspector'
import { Dialogs } from './Dialogs'
function usePop() { const [open, setOpen] = useState(false), ref = useRef<HTMLDivElement>(null); useEffect(() => { if (!open) return; const f = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }; addEventListener('pointerdown', f); return () => removeEventListener('pointerdown', f) }, [open]); return { open, setOpen, ref } }
function Size() {
  const { w, h } = useStore(s => s.scene.canvas), lock = useStore(s => s.scene.lockAspect), { open, setOpen, ref } = usePop(), [W, setW] = useState(String(w)), [H, setH] = useState(String(h))
  useEffect(() => { setW(String(w)); setH(String(h)) }, [w, h, open])
  const go = (a: number, b: number) => { if (C.resize(a, b)) setOpen(false) }, name = (a: number, b: number) => a === 1110 ? 'İtemSatış önerisi' : a === 1000 && b === 640 ? 'Referans düzeni' : a === 555 ? 'SEO rehberi' : 'Eski ilan'
  const presets: [number, number, string][] = [...BASE.sizes.map(([a, b]) => [a, b, name(a, b)] as [number, number, string]), [1000, 1000, 'Kare'], [1080, 1350, 'Dikey'], [1080, 1920, 'Dikey, tam ekran']]
  return <div className="menuw" ref={ref}><button type="button" className="btn text" data-testid="size" aria-expanded={open} onClick={() => setOpen(!open)}>{w} × {h} px</button>{open && <div className="menu size"><form onSubmit={e => { e.preventDefault(); go(Number(W), Number(H)) }}><input aria-label="Tuval genişliği" inputMode="numeric" value={W} onChange={e => { setW(e.target.value); const n = Number(e.target.value); if (lock && n > 0) setH(String(Math.round(n * h / w))) }} /><span>×</span><input aria-label="Tuval yüksekliği" inputMode="numeric" value={H} onChange={e => { setH(e.target.value); const n = Number(e.target.value); if (lock && n > 0) setW(String(Math.round(n * w / h))) }} /><Btn icon={lock ? I.lock : I.unlock} label={lock ? 'Oran kilidi açık. Kaldır' : 'Oranı kilitle'} active={lock} onClick={() => update(d => { d.lockAspect = !d.lockAspect })} /><button className="btn text pri">Uygula</button></form><hr />{presets.map(([a, b, t]) => <button type="button" key={a + 'x' + b} className={a === w && b === h ? 'on' : ''} onClick={() => go(a, b)}><span>{a} × {b}</span><small>{t}</small></button>)}</div>}</div>
}
function Project() {
  const { open, setOpen, ref } = usePop(), file = useRef<HTMLInputElement>(null), go = (f: () => void) => () => { setOpen(false); f() }
  return <div className="menuw" ref={ref}><button type="button" className="btn text" aria-expanded={open} data-testid="project-menu" onClick={() => setOpen(!open)}>Proje</button>{open && <div className="menu"><button type="button" onClick={go(() => void newYellow())}>Yeni proje</button><button type="button" onClick={go(() => { C.resetToYellow(); toast('Tasarım sarı şablona döndü. Geri almak için Cmd+Z.') })}>Tasarımı şablona döndür</button><hr /><button type="button" onClick={go(() => void saveProjectFile())}>Proje dosyasını indir</button><button type="button" onClick={go(() => file.current?.click())}>Proje veya yedek aç…</button><button type="button" onClick={go(() => void saveBackup())}>Tümünü yedekle</button><hr /><button type="button" onClick={go(() => set({ dialog: 'batch' }))}>Toplu tasarım üretimi…</button><button type="button" onClick={go(() => set({ dialog: 'listing' }))}>İlan paketi…</button><button type="button" onClick={go(() => set({ dialog: 'rules' }))}>Kurallar ve kaynaklar</button><hr /><button type="button" onClick={go(() => set({ dialog: 'password' }))}>Şifreyi değiştir…</button><button type="button" onClick={go(() => void lockNow())}>Kilitle</button></div>}<input ref={file} hidden type="file" data-testid="open-project" accept=".safeproje,.zip" onChange={e => { const f = e.target.files?.[0]; if (f) void openProjectFile(f); e.target.value = '' }} /></div>
}
function useKeys() {
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement; if (get().dialog || t.closest('input:not([type=range]):not([type=checkbox]),textarea,select,[contenteditable]')) return
      const m = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(), on = (fn: () => void) => { e.preventDefault(); fn() }
      if (m && k === 'z') on(e.shiftKey ? redo : undo); else if (m && k === 'y') on(redo); else if (m && k === 'd') on(C.duplicate); else if (m && k === 'g') on(e.shiftKey ? C.ungroup : C.group)
      else if (m && k === '0') on(() => set({ zoom: 'fit' })); else if (m && k === '1') on(() => set({ zoom: 1 })); else if (m && k === ']') on(() => C.reorder(e.shiftKey ? 'front' : 'up')); else if (m && k === '[') on(() => C.reorder(e.shiftKey ? 'back' : 'down'))
      else if (m) return
      else if (k === 'escape') { const s = get(); if (s.maskEdit) set({ maskEdit: false }); else if (s.scope) C.select([s.scope], C.parentOf(s.scene, s.scope)); else C.select([], null) }
      else if ((k === 'delete' || k === 'backspace') && get().selection.length) on(C.remove)
      else if (k.startsWith('arrow') && get().selection.length && !t.closest('[type=range],[role=radiogroup]')) on(() => { const d = e.shiftKey ? 10 : 1; C.nudge(k === 'arrowleft' ? -d : k === 'arrowright' ? d : 0, k === 'arrowup' ? -d : k === 'arrowdown' ? d : 0) })
    }
    addEventListener('keydown', f); return () => removeEventListener('keydown', f)
  }, [])
}
export function App() {
  useKeys()
  const s = useStore(), { profile } = s.scene
  return <div className={`app ${s.left ? 'lo' : ''} ${s.right ? 'ro' : ''}`}>
    <header className="top"><Btn cls="nar" icon={I.layers} label="Katmanlar çekmecesi" active={s.left} onClick={() => set({ left: !s.left, right: false })} /><span className="logo" aria-hidden><Icon d="M14 3 5 14h6l-1 7 9-11h-6z" /></span><input className="pname" aria-label="Proje adı" value={s.name} onChange={e => set({ name: e.target.value })} /><span className={'save ' + s.saved} role="status">{s.saved === 'saved' ? 'Kaydedildi' : s.saved === 'saving' ? 'Kaydediliyor…' : 'Kaydedilemedi'}</span>
      <Project /><Btn icon={I.undo} label="Geri al (Cmd+Z)" onClick={undo} disabled={!s.past.length} /><Btn icon={I.redo} label="İleri al (Shift+Cmd+Z)" onClick={redo} disabled={!s.future.length} /><span className="grow" />
      <Seg label="Profil" value={profile} onChange={C.setProfile} items={[['itemsatis', 'İtemSatış • Steam'], ['free', 'Serbest']]} /><Size /><button type="button" className="btn text" onClick={() => set({ dialog: 'preview' })}>Önizle</button><button type="button" className="btn text pri" data-testid="export" onClick={() => set({ dialog: 'export' })}>Dışa aktar</button><Btn cls="nar" icon={I.sliders} label="Ayarlar çekmecesi" active={s.right} onClick={() => set({ right: !s.right, left: false })} /></header>
    <Layers /><main data-desk={s.desk}>{s.ready ? <Stage /> : <div className="load">Yazı tipleri ve dokular hazırlanıyor…</div>}
      <div className="zoom"><Btn icon="M5 12h14" label="Uzaklaştır" onClick={() => zoom(1 / 1.2)} /><button type="button" className="btn text" onClick={() => set({ zoom: 1 })} aria-pressed={s.zoom === 1}>%100</button><Btn icon={I.plus} label="Yakınlaştır" onClick={() => zoom(1.2)} /><button type="button" className="btn text" onClick={() => set({ zoom: 'fit' })} aria-pressed={s.zoom === 'fit'}>Sığdır</button><span className="desks" role="radiogroup" aria-label="Çalışma alanı rengi">{([['dark', 'Koyu'], ['gray', 'Gri'], ['light', 'Açık']] as const).map(([v, t]) => <button type="button" role="radio" key={v} data-c={v} title={`Çalışma alanı: ${t}`} aria-label={`Çalışma alanı: ${t}`} aria-checked={s.desk === v} onClick={() => set({ desk: v })} />)}</span></div></main>
    <Inspector />{(s.left || s.right) && <button type="button" className="scrim" aria-label="Çekmeceyi kapat" onClick={() => set({ left: false, right: false })} />}
    <Dialogs /><div className="toasts" aria-live="polite">{s.toasts.map(t => <div key={t.id} className={t.kind}>{t.text}</div>)}</div></div>
}
const zoom = (f: number) => { const k = Number(document.querySelector<HTMLElement>('[data-testid=stage]')?.dataset.k ?? 1); set({ zoom: Math.min(6, Math.max(.08, k * f)) }) }
