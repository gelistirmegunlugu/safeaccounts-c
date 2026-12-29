import { useEffect, useRef, useState } from 'react'
import { get, toast, useStore, type Collection, type SavedItem } from '../state/store'
import { addGlint, addImage, addPattern, addShape, addText, dropBefore, patch, pathTo, selectNode, SHAPES } from '../state/commands'
import { copyProject, openSaved, removeSaved, renameSaved, saveBackup, openProjectFile, snapshot } from '../state/project'
import { renderScene, resolve, worldBounds } from '../engine/render'
import { ctx2d } from '../engine/canvas'
import { Btn, I, Icon } from './controls'
import type { Scene } from '../engine/types'
const deps = (s: Scene, id: string): unknown[] => [s.nodes[id], ...(s.nodes[id]?.children ?? []).flatMap(c => deps(s, c))]
function Thumb({ id }: { id: string }) {
  const ref = useRef<HTMLCanvasElement>(null), scene = useStore(s => s.scene), ready = useStore(s => s.ready), n = scene.nodes[id], last = useRef<unknown[]>([])
  useEffect(() => {
    const d = [ready, scene.data, ...deps(scene, id)]; if (d.length === last.current.length && d.every((v, i) => v === last.current[i])) return
    const t = setTimeout(() => {
      last.current = d; const c = ref.current; if (!c || !ready) return; const x = ctx2d(c), s = get().scene; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, 72, 52); if (!s.nodes[id]) return
      const b = worldBounds(resolve(s), id), k = Math.min(64 / Math.max(b.w, 1), 44 / Math.max(b.h, 1)), clip = n.type === 'background' || n.type === 'pattern'
      renderScene(x, s, { only: id, scale: k, ox: 36 - (b.x + b.w / 2) * k, oy: 26 - (b.y + b.h / 2) * k, quality: .3 }); void clip
    }, 260); return () => clearTimeout(t)
  })
  return <canvas ref={ref} width={72} height={52} className="thumb" />
}
function Item({ id, depth }: { id: string; depth: number }) {
  const n = useStore(s => s.scene.nodes[id]), sel = useStore(s => s.selection.includes(id)), inside = useStore(s => s.selection.some(i => i !== id && pathTo(s.scene, i).includes(id))), auto = useStore(s => resolve(s.scene).hidden.has(id))
  const [open, setOpen] = useState(false), [edit, setEdit] = useState(false), ref = useRef<HTMLDivElement>(null)
  useEffect(() => { if (inside) setOpen(true) }, [inside])
  useEffect(() => { if (sel) ref.current?.scrollIntoView({ block: 'nearest' }) }, [sel])
  if (!n) return null
  return <li role="treeitem" aria-selected={sel} aria-expanded={n.children ? open : undefined}>
    <div ref={ref} className={`layer ${sel ? 'sel' : ''} ${auto ? 'off' : ''}`} style={{ paddingLeft: 6 + depth * 14 }} data-layer={id} draggable={!edit} onDragStart={e => e.dataTransfer.setData('text/layer', id)} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); const f = e.dataTransfer.getData('text/layer'); if (f && f !== id) dropBefore(f, id) }}
      onClick={e => selectNode(id, e.shiftKey || e.metaKey)} onDoubleClick={() => setEdit(true)}>
      {n.children ? <button type="button" className={'chev' + (open ? ' o' : '')} aria-label={open ? 'Grubu kapat' : 'Grubu aç'} onClick={e => { e.stopPropagation(); setOpen(!open) }}><Icon d={I.chev} s={12} /></button> : <span className="chev" />}
      <Thumb id={id} />
      {edit ? <input autoFocus defaultValue={n.name} aria-label="Katman adı" onClick={e => e.stopPropagation()} onBlur={e => { const v = e.target.value.trim(); if (v) patch([id], { name: v }); setEdit(false) }} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLElement).blur(); if (e.key === 'Escape') setEdit(false) }} /> : <span className="nm">{n.name}</span>}
      <button type="button" className={'ic' + (n.locked ? ' keep' : '')} aria-label={`${n.name}: ${n.locked ? 'kilidi aç' : 'kilitle'}`} title={n.locked ? 'Kilidi aç' : 'Kilitle'} onClick={e => { e.stopPropagation(); patch([id], { locked: !n.locked }) }}><Icon d={n.locked ? I.lock : I.unlock} s={14} /></button>
      <button type="button" className={'ic' + (n.visible ? '' : ' keep')} aria-label={`${n.name}: ${n.visible ? 'gizle' : 'göster'}`} title={n.visible ? 'Gizle' : 'Göster'} onClick={e => { e.stopPropagation(); patch([id], { visible: !n.visible }) }}><Icon d={n.visible ? I.eye : I.eyeOff} s={14} /></button>
    </div>
    {n.children && open && <ul role="group">{[...n.children].reverse().map(c => <Item key={c} id={c} depth={depth + 1} />)}</ul>}
  </li>
}
const when = (at: number) => { const m = Math.round((Date.now() - at) / 60000); return m < 1 ? 'Az önce' : m < 60 ? `${m} dk önce` : new Date(at).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' }) }
function Card({ kind, i }: { kind: Collection; i: SavedItem }) {
  const cur = useStore(s => kind === 'projects' && s.projectId === i.id), [edit, setEdit] = useState(false), what = kind === 'projects' ? 'proje' : 'kayıt'
  const end = (v: string) => { setEdit(false); if (v.trim() && v.trim() !== i.name) renameSaved(kind, i, v.trim()) }
  return <div className={cur ? 'cur' : ''} data-saved={i.id}><button type="button" title={`${i.name}: aç`} onClick={() => void openSaved(kind, i).catch(e => toast((e as Error).message, 'error'))}><img src={i.thumb} alt="" />{!edit && <b>{i.name}</b>}<small>{cur ? 'Açık • ' : ''}{when(i.at)}</small></button>
    {edit && <input autoFocus aria-label="Kayıt adı" defaultValue={i.name} onBlur={e => end(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLElement).blur(); if (e.key === 'Escape') setEdit(false) }} />}
    <div className="acts"><Btn icon="M4 20h4L19 9l-4-4L4 16z" label={`${i.name}: adını değiştir`} onClick={() => setEdit(true)} />{kind === 'projects' && <Btn icon={I.copy} label={`${i.name}: kopyala`} onClick={() => void copyProject(i)} />}<Btn icon={I.trash} label={`${i.name}: sil`} onClick={() => { if (confirm(`“${i.name}” silinsin mi? Bu ${what} geri getirilemez.`)) void removeSaved(kind, i) }} /></div></div>
}
function Saved() {
  const lists = { projects: useStore(s => s.projects), templates: useStore(s => s.templates), exports: useStore(s => s.exports) }, [q, setQ] = useState(''), file = useRef<HTMLInputElement>(null), f = q.trim().toLocaleLowerCase('tr-TR')
  const list = (kind: Collection, empty: string) => { const l = lists[kind].filter(i => !f || i.name.toLocaleLowerCase('tr-TR').includes(f)); return l.length ? <div className="saved" data-list={kind}>{l.map(i => <Card key={i.id} kind={kind} i={i} />)}</div> : <p className="mut">{f ? 'Eşleşen kayıt yok.' : empty}</p> }
  return <><div className="pad find"><input type="search" aria-label="Kayıtlarda ara" placeholder="Kayıtlarda ara" value={q} onChange={e => setQ(e.target.value)} /></div>
    <div className="cap pad">Son çalışmalar</div>{list('projects', 'İlk değişikliğinde proje burada otomatik kaydedilir.')}
    <div className="cap pad">Şablonlar<button type="button" className="link" onClick={() => void snapshot('templates')}>Tasarımı şablon yap</button></div>{list('templates', 'Beğendiğin tasarımı şablon olarak kaydet.')}
    <div className="cap pad">Son indirilenler</div>{list('exports', 'İndirdiğin her görselin düzenlenebilir hâli burada durur.')}
    <div className="cap pad">Yedek</div><p className="mut">Kayıtlar yalnız bu tarayıcıda durur. Başka cihaza taşımak için yedek al. Yedek dosyası şifresizdir.</p><div className="inline pad"><button type="button" className="btn text" onClick={() => void saveBackup()}>Tümünü yedekle</button><button type="button" className="btn text" onClick={() => file.current?.click()}>Yedek yükle…</button></div><input ref={file} hidden type="file" data-testid="open-backup" accept=".safeyedek,.safeproje,.zip" onChange={e => { const x = e.target.files?.[0]; if (x) void openProjectFile(x); e.target.value = '' }} /></>
}
export function Layers() {
  const root = useStore(s => s.scene.root), [tab, setTab] = useState<'layers' | 'saved'>('layers'), [add, setAdd] = useState(false), file = useRef<HTMLInputElement>(null)
  const go = (f: () => void) => () => { f(); setAdd(false) }
  return <aside className="left" aria-label="Katmanlar">
    <div className="tabs"><button type="button" className={tab === 'layers' ? 'on' : ''} onClick={() => setTab('layers')}>Katmanlar</button><button type="button" className={tab === 'saved' ? 'on' : ''} onClick={() => setTab('saved')}>Projeler</button><span className="grow" />
      <div className="menuw"><Btn icon={I.plus} label="Öğe ekle" active={add} onClick={() => setAdd(!add)} />{add && <div className="menu" role="menu"><button type="button" onClick={go(addText)}>Metin</button><button type="button" onClick={go(() => file.current?.click())}>Görsel veya SVG…</button><hr />{(Object.keys(SHAPES) as (keyof typeof SHAPES)[]).map(k => <button type="button" key={k} onClick={go(() => addShape(k))}>{SHAPES[k][0]}</button>)}<hr /><button type="button" onClick={go(addGlint)}>Parıltı</button><button type="button" onClick={go(() => addPattern('rays'))}>Arka plan deseni</button></div>}</div></div>
    <input ref={file} type="file" hidden accept=".png,.jpg,.jpeg,.webp,.svg,image/*" data-testid="add-image" onChange={e => { const f = e.target.files?.[0]; if (f) void addImage(f); e.target.value = '' }} />
    <div className="scroll">{tab === 'layers' ? <ul role="tree" className="tree">{[...root].reverse().map(i => <Item key={i} id={i} depth={0} />)}</ul>
      : <Saved />}</div>
  </aside>
}
