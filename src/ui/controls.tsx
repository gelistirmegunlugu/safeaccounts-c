import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { normalizeHex } from '../engine/math'
import { begin, commit, set, useColor, useStore } from '../state/store'
export const Icon = ({ d, s = 16 }: { d: string; s?: number }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
export const I = {
  undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3', redo: 'm15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3', eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6', eyeOff: 'M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.500 0 10 7 10 7a17 17 0 0 1-3.200 4M6.500 6.600A16 16 0 0 0 2 12s3.500 7 10 7a9.500 9.500 0 0 0 4.500-1.100',
  lock: 'M6 11h12v9H6zM8.500 11V7.500a3.500 3.500 0 0 1 7 0V11', unlock: 'M6 11h12v9H6zM8.500 11V7.500a3.500 3.500 0 0 1 6.800-1.200', chev: 'm9 6 6 6-6 6', plus: 'M12 5v14M5 12h14', trash: 'M4 7h16M9 7V4h6v3M6.500 7l1 13h9l1-13', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', group: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 8h8v8H8z', ungroup: 'M4 4h9v9H4zM11 16v4h9v-9h-4', front: 'M12 19V5M6 11l6-6 6 6', back: 'M12 5v14M6 13l6 6 6-6', reset: 'M4 12a8 8 0 1 0 2.500-5.800M4 4v4.500h4.500', star: 'm12 4 2.500 5.200 5.700.8-4.100 4 1 5.700L12 17l-5.100 2.700 1-5.700-4.100-4 5.700-.8z', close: 'M6 6l12 12M18 6 6 18', link: 'M10 14a4 4 0 0 0 5.700 0l3-3A4 4 0 0 0 13 5.300l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3A4 4 0 0 0 11 18.700l1-1', layers: 'm12 4 9 5-9 5-9-5zM3 14l9 5 9-5', sliders: 'M5 5v14M12 5v14M19 5v14M3 9h4M10 15h4M17 8h4', down: 'M12 4v11M7 11l5 5 5-5M5 20h14', up: 'M12 6v14',
}
export const Btn = ({ icon, label, onClick, active, disabled, text, cls = '' }: { icon?: string; label: string; onClick: () => void; active?: boolean; disabled?: boolean; text?: string; cls?: string }) =>
  <button type="button" className={`btn ${text ? '' : 'sq'} ${active ? 'on' : ''} ${cls}`} title={label} aria-label={label} aria-pressed={active} disabled={disabled} onClick={onClick}>{icon && <Icon d={icon} />}{text}</button>
export const Row = ({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) => <div className="row"><span className="lbl" title={hint}>{label}</span><div className="val">{children}</div></div>
export function Section({ title, children, open = true, extra }: { title: string; children: ReactNode; open?: boolean; extra?: ReactNode }) {
  const [o, setO] = useState(open); return <section className="sec"><header><button type="button" onClick={() => setO(!o)} aria-expanded={o}><span className={'chev' + (o ? ' o' : '')}><Icon d={I.chev} s={12} /></span>{title}</button>{extra}</header>{o && <div className="body">{children}</div>}</section>
}
const show = (v: number, d: number) => String(+v.toFixed(d)).replace('.', ',')
export function Num({ value, onChange, step = 1, min = -1e5, max = 1e5, digits = 1, unit, label }: { value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; digits?: number; unit?: string; label: string }) {
  const [t, setT] = useState<string | null>(null), done = useRef(false)
  const apply = (s: string) => { const v = Number(s.replace(',', '.')); if (s.trim() && Number.isFinite(v)) onChange(Math.min(max, Math.max(min, v))) }
  return <span className="num"><input aria-label={label} inputMode="decimal" value={t ?? show(value, digits)} onFocus={e => { setT(show(value, digits)); done.current = false; e.target.select() }} onChange={e => setT(e.target.value)}
    onBlur={() => { if (t !== null && !done.current && t !== show(value, digits)) apply(t); setT(null) }}
    onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLElement).blur(); else if (e.key === 'Escape') { done.current = true; (e.target as HTMLElement).blur() } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const v = +(value + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1)).toFixed(4), c = Math.min(max, Math.max(min, v)); onChange(c); setT(show(c, digits)) } }} />{unit && <i>{unit}</i>}</span>
}
export function Slide({ value, onChange, min, max, step = .01, digits = 2, label, unit }: { value: number; onChange: (v: number) => void; min: number; max: number; step?: number; digits?: number; label: string; unit?: string }) {
  return <div className="slide"><input type="range" aria-label={label} min={min} max={max} step={step} value={value} onPointerDown={begin} onPointerUp={commit} onChange={e => onChange(Number(e.target.value))} /><Num label={label + ' değeri'} value={value} onChange={onChange} step={step} min={min} max={max} digits={digits} unit={unit} /></div>
}
export function Seg<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: [T, string][]; label: string }) {
  return <div className="seg" role="radiogroup" aria-label={label}>{items.map(([v, t]) => <button type="button" role="radio" aria-checked={v === value} key={v} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>{t}</button>)}</div>
}
export function Toggle({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode }) { const id = useId(); return <label className="toggle" htmlFor={id}><input id={id} type="checkbox" checked={on} onChange={e => onChange(e.target.checked)} /><span />{children}</label> }
export function Color({ value, onChange, label, clear }: { value: string | null; onChange: (v: string | null) => void; label: string; clear?: string }) {
  const [open, setOpen] = useState(false), [t, setT] = useState<string | null>(null), ref = useRef<HTMLDivElement>(null)
  const recents = useStore(s => s.recents), favorites = useStore(s => s.favorites), hex = value ?? '#141416'
  useEffect(() => { if (!open) return; const f = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }; addEventListener('pointerdown', f); return () => removeEventListener('pointerdown', f) }, [open])
  const pick = (c: string) => { onChange(c); useColor(c) }, fav = favorites.includes(hex.toUpperCase())
  const chips = (l: string[]) => <div className="chips">{l.map(c => <button type="button" key={c} title={c} aria-label={`${label}: ${c}`} style={{ background: c }} onClick={() => pick(c)} />)}</div>
  return <div className="color" ref={ref}><button type="button" className="sw" style={{ background: hex }} aria-label={`${label} renk seçici`} onClick={() => setOpen(!open)} />
    <input aria-label={`${label} HEX`} spellCheck={false} value={t ?? (value ?? clear ?? '')} onFocus={e => { setT(value ?? ''); e.target.select() }} onChange={e => { setT(e.target.value); if (e.target.value.replace('#', '').length === 6) { const h = normalizeHex(e.target.value); if (h) onChange(h) } }} onBlur={() => { const h = t !== null && normalizeHex(t); if (h && h !== value) pick(h); setT(null) }} onKeyDown={e => e.key === 'Enter' && (e.target as HTMLElement).blur()} />
    {open && <div className="pop"><input type="color" aria-label={`${label} seçici`} value={hex} onChange={e => onChange(e.target.value.toUpperCase())} onBlur={() => value && useColor(value)} />
      <div className="cap">Favoriler<button type="button" className="link" onClick={() => set({ favorites: fav ? favorites.filter(c => c !== hex.toUpperCase()) : [...favorites, hex.toUpperCase()] })}>{fav ? 'Çıkar' : 'Bu rengi ekle'}</button></div>{chips(favorites)}
      {recents.length > 0 && <><div className="cap">Son renkler</div>{chips(recents)}</>}
      {clear && <button type="button" className="link" onClick={() => { onChange(null); setOpen(false) }}>Kaynak renge dön</button>}</div>}</div>
}
export function Modal({ title, onClose, children, wide, foot }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; foot?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null); useEffect(() => { const d = ref.current!; d.showModal(); return () => d.close() }, [])
  return <dialog ref={ref} className={wide ? 'modal wide' : 'modal'} aria-label={title} onCancel={e => { e.preventDefault(); onClose() }}><header><h2>{title}</h2><Btn icon={I.close} label="Kapat" onClick={onClose} /></header><div className="mbody">{children}</div>{foot && <footer>{foot}</footer>}</dialog>
}
