import { useMemo } from 'react'
import { get, set, update, useStore } from '../state/store'
import { runChecks, type Result } from '../rules/checks'
import { resolve, textOf } from '../engine/render'
import { selectNode } from '../state/commands'
import { parseXp } from '../engine/xp'
import { Row, Section } from './controls'
export function useChecks(format = 'image/jpeg'): Result[] {
  const scene = useStore(s => s.scene), gallery = useStore(s => s.gallery), rules = useStore(s => s.rules)
  return useMemo(() => { const r = resolve(scene), texts = Object.values(scene.nodes).filter(n => n.type === 'text' && !r.hidden.has(n.id)).map(n => ({ id: n.id, text: textOf(scene, n) })); return runChecks(scene, texts, gallery, rules, format) }, [scene, gallery, rules, format])
}
const LABEL: Record<Result['status'], string> = { pass: 'Geçti', advice: 'Öneri', review: 'İncele', error: 'Düzelt', manual: 'Elle kontrol et' }
export function CheckList({ items, onGo }: { items: Result[]; onGo?: () => void }) {
  const order = ['error', 'review', 'advice', 'manual', 'pass']
  return <ul className="checks">{[...items].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status)).map((c, i) => <li key={i} className={c.status} data-check={c.id}><span className="tag">{LABEL[c.status]}</span><div><b>{c.message}</b>{c.detail && <p>{c.detail}</p>}<div className="inline">{c.nodeId && <button type="button" className="link" onClick={() => { set({ tab: 'select' }); selectNode(c.nodeId!); onGo?.() }}>Katmana git</button>}{c.source && c.status !== 'pass' && <a href={c.source} target="_blank" rel="noreferrer">Kaynak</a>}</div></div></li>)}</ul>
}
export function Listing() {
  const s = useStore(q => q.scene), L = s.listing, rules = useStore(q => q.rules), checks = useChecks(), lo = rules.listingOnly, gallery = useStore(q => q.gallery)
  if (s.profile === 'free') return <div className="empty"><b>Serbest moddasın</b><p>Site kuralları denetlenmiyor. İlan paketi oluşturursan kurallar yeniden çalışır.</p><button type="button" className="btn text" onClick={() => set({ dialog: 'listing' })}>İlan paketi oluştur…</button></div>
  const num = (v: string, f: (n: number | null) => void) => { if (!v.trim()) f(null); else { const r = parseXp(v); if (r.ok) f(r.value) } }
  return <><Section title="Satılan ürün"><Row label="Teslimat"><select aria-label="Teslimat biçimi" value={L.deliveryType} onChange={e => update(d => { d.listing.deliveryType = e.target.value as never })}><option value="otomatik">Otomatik</option><option value="stoklu">Stoklu ürün</option><option value="manuel">Manuel teslimat</option></select></Row><Row label="Ürün türü"><select aria-label="Ürün türü" value={L.service} onChange={e => update(d => { d.listing.service = e.target.value as never })}><option value="seviye">Seviye / XP hizmeti</option><option value="kart">Kart teslimatı</option><option value="kod">Kod teslimatı</option></select></Row>
    <Row label="Satılan XP"><input aria-label="Satılan XP" key={'x' + L.soldXp} defaultValue={L.soldXp ?? ''} placeholder="İsteğe bağlı" onBlur={e => num(e.target.value, v => update(d => { d.listing.soldXp = v }))} /></Row><Row label="Satılan set"><input aria-label="Satılan set" key={'s' + L.soldSets} defaultValue={L.soldSets ?? ''} placeholder="İsteğe bağlı" onBlur={e => num(e.target.value, v => update(d => { d.listing.soldSets = v }))} /></Row></Section>
    <Section title="İlan metni" open={false}><label className="fld">Başlık <small className={L.title.length > lo.titleCounter ? 'bad' : ''}>{L.title.length} / {lo.titleCounter}</small><input aria-label="İlan başlığı" value={L.title} onChange={e => update(d => { d.listing.title = e.target.value }, 'lt')} /></label><label className="fld">Açıklama <small className={L.description.length > lo.descriptionCounter ? 'bad' : ''}>{L.description.length} / {lo.descriptionCounter}</small><textarea aria-label="İlan açıklaması" rows={4} value={L.description} onChange={e => update(d => { d.listing.description = e.target.value }, 'ld')} /></label><p className="mut">Sayaçlar formdaki alanlara aittir, kapaktaki yazıya uygulanmaz.</p></Section>
    <Section title="Denetim"><CheckList items={checks} /><p className="mut">Son kontrol {rules.checkedOn.split('-').reverse().join('.')}. Bu sonuç site onayı anlamına gelmez.</p><div className="inline"><button type="button" className="link" onClick={() => set({ dialog: 'rules' })}>Kurallar ve kaynaklar</button></div></Section>
    <div className="pad"><button type="button" className="btn text wide" onClick={() => set({ dialog: 'listing' })}>İlan paketi ({gallery.length} / {get().rules.image.maxImagesPerListing} görsel)…</button></div></>
}
