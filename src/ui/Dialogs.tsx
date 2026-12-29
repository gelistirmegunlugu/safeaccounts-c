import { PasswordDialog } from './Gate'
import { useEffect, useMemo, useRef, useState } from 'react'
import { produce } from 'immer'
import { DEFAULT_RULES, get, set, toast, update, useStore, type GalleryItem } from '../state/store'
import { canEncode, encode, EXT, exportScene, hasAlpha, prepare, rasterize, verify, type OutType } from '../engine/export'
import { addCurrent, addFile, bundle, claimName, download, itemBlob, openScene, slug, snapshot, thumbOf } from '../state/project'
import { formatXp, groupTr, parseXp, setsFor } from '../engine/xp'
import { FONTS, FONT_SAMPLE, loadCustomFonts } from '../engine/fonts'
import { putAsset } from '../engine/assets'
import { Btn, Color, I, Modal, Row, Seg, Slide } from './controls'
import { CheckList, useChecks } from './Listing'
import { diffRules, validateRules } from '../rules/checks'
import { uid } from '../state/commands'
import type { Scene, XpFormat } from '../engine/types'
const close = () => set({ dialog: null })
export const kb = (n: number) => n > 1048576 ? (n / 1048576).toFixed(2).replace('.', ',') + ' MB' : Math.round(n / 1024) + ' KB'
export const defaultName = (s: Scene) => `steam-${s.data.amountCustom ? 'ozel' : s.data.xp + 'xp'}-${s.canvas.w}x${s.canvas.h}`
const err = (e: unknown) => toast((e as Error).message, 'error')

function ExportDialog() {
  const scene = useStore(s => s.scene), free = scene.profile === 'free', [type, setType] = useState<OutType>('image/jpeg'), [q, setQ] = useState(.92), [name, setName] = useState(defaultName(scene)), [matte, setMatte] = useState('#FFFFFF')
  const [res, setRes] = useState<{ blob: Blob; url: string; w: number; h: number } | null>(null), [alpha, setAlpha] = useState(false), [bad, setBad] = useState(''), webp = useMemo(() => canEncode('image/webp'), [])
  const raster = useRef<HTMLCanvasElement | null>(null), [ready, setReady] = useState(false)
  // Ağır çizim bir kez yapılır; kalite ve biçim değişince yalnızca kodlama yenilenir.
  useEffect(() => { let on = true; setReady(false); prepare(scene).then(() => new Promise(r => setTimeout(r, 20))).then(() => { if (!on) return; raster.current = rasterize(scene); setAlpha(hasAlpha(raster.current)); setReady(true) }).catch(e => on && setBad(e.message)); return () => { on = false } }, [scene])
  useEffect(() => {
    if (!ready) return; let on = true, url = ''
    const t = setTimeout(async () => { try { let c = raster.current!; if (type === 'image/jpeg' && alpha) { const m = document.createElement('canvas'); m.width = c.width; m.height = c.height; const x = m.getContext('2d')!; x.fillStyle = matte; x.fillRect(0, 0, m.width, m.height); x.drawImage(c, 0, 0); c = m } const blob = await encode(c, type, q); await verify(blob, scene.canvas.w, scene.canvas.h); if (!on) return; url = URL.createObjectURL(blob); setRes({ blob, url, w: c.width, h: c.height }); setBad('') } catch (e) { if (on) setBad((e as Error).message) } }, 120)
    return () => { on = false; clearTimeout(t); if (url) setTimeout(() => URL.revokeObjectURL(url), 4000) }
  }, [ready, type, q, matte, alpha, scene])
  const go = () => { if (!res) return; const n = claimName(slug(name), EXT[type]); download(res.blob, n); void snapshot('exports', n); toast(`${n} indirildi • ${res.w} × ${res.h} px • ${kb(res.blob.size)}`, 'ok'); close() }
  return <Modal title="Dışa aktar" onClose={close} foot={<><span className="mut grow">{res ? `${res.w} × ${res.h} px • ${kb(res.blob.size)}` : 'Hazırlanıyor…'}</span><button type="button" className="btn text pri" data-testid="download" disabled={!res || !!bad} onClick={go}>İndir</button></>}>
    <div className="exp"><div className="prev">{res ? <img src={res.url} alt="Nihai çıktı önizlemesi" data-testid="export-preview" /> : <div className="ph" style={{ aspectRatio: `${scene.canvas.w}/${scene.canvas.h}` }} />}</div>
      <div><Row label="Biçim"><Seg label="Dosya biçimi" value={type} onChange={setType} items={[['image/jpeg', 'JPG'], ['image/png', 'PNG'], ...(free && webp ? [['image/webp', 'WebP'] as [OutType, string]] : [])]} /></Row>
        {type !== 'image/png' && <Row label="Kalite"><Slide label="Kalite" value={Math.round(q * 100)} min={40} max={100} step={1} digits={0} unit="%" onChange={v => setQ(v / 100)} /></Row>}
        {type === 'image/jpeg' && alpha && <><p className="note">Tasarımda saydam alan var. JPG saydamlık taşımaz; arkasına gelecek rengi seç.</p><Row label="Arka renk"><Color label="JPG arka rengi" value={matte} onChange={v => setMatte(v!)} /></Row></>}
        <label className="fld">Dosya adı<span className="with"><input aria-label="Dosya adı" value={name} onChange={e => setName(e.target.value)} /><i>.{EXT[type]}</i></span></label>
        <p className="mut">Ölçü gerçek pikseldir. Ekran yoğunluğu ve yakınlaştırma sonucu değiştirmez.</p>{bad && <p className="err" role="alert">{bad}</p>}</div></div>
  </Modal>
}
function BatchDialog() {
  const scene = useStore(s => s.scene), [raw, setRaw] = useState('1000, 5000, 10000, 25000, 55000'), [fmt, setFmt] = useState<XpFormat>(scene.data.format), [type, setType] = useState<OutType>('image/jpeg'), [thumbs, setT] = useState<Record<string, string>>({}), [busy, setBusy] = useState(-1)
  const parsed = useMemo(() => raw.split(/[,;\n]+/).map(t => t.trim()).filter(Boolean).map(t => ({ t, r: parseXp(t) })), [raw]), ok = parsed.flatMap(p => p.r.ok ? [p.r.value] : []), bad = parsed.flatMap(p => p.r.ok ? [] : [`${p.t}: ${p.r.error}`])
  const variant = (xp: number) => produce(scene, d => { d.data.xp = xp; d.data.format = fmt; d.data.amountCustom = null; d.data.setCustom = null })
  useEffect(() => { let on = true; const t = setTimeout(async () => { for (const v of ok.slice(0, 60)) { const u = await thumbOf(variant(v), 220); if (!on) return; setT(o => ({ ...o, [v + fmt]: u })); await new Promise(r => setTimeout(r)) } }, 250); return () => { on = false; clearTimeout(t) } }, [raw, fmt, scene])
  const go = async () => { try { setBusy(0); const z = await bundle(ok.map(v => ({ name: `steam-${v}xp-${scene.canvas.w}x${scene.canvas.h}`, blob: async () => { const r = await exportScene(variant(v), { type, quality: .92 }); return r.blob } })), type, setBusy); const n = claimName(`steam-toplu-${ok.length}`, 'zip'); download(z, n); toast(`${n} indirildi • ${ok.length} tasarım`, 'ok'); close(); for (const v of [...ok].reverse()) await snapshot('exports', `steam-${v}xp-${scene.canvas.w}x${scene.canvas.h}.${EXT[type]}`, variant(v)) } catch (e) { err(e) } finally { setBusy(-1) } }
  return <Modal wide title="Toplu tasarım üretimi" onClose={close} foot={<><span className="mut grow">{busy >= 0 ? `${busy + 1} / ${ok.length} çiziliyor…` : `${ok.length} bağımsız tasarım • ${scene.canvas.w} × ${scene.canvas.h} px`}</span><button type="button" className="btn text pri" disabled={!ok.length || busy >= 0} onClick={go}>ZIP indir</button></>}>
    <label className="fld">XP değerleri (virgülle ayır)<textarea data-testid="batch" rows={2} value={raw} onChange={e => setRaw(e.target.value)} /></label>
    <div className="inline"><Seg label="Toplu gösterim" value={fmt} onChange={setFmt} items={[['plain', '55000'], ['dotted', '55.000'], ['short', '55K']]} /><Seg label="Toplu biçim" value={type} onChange={setType} items={[['image/jpeg', 'JPG'], ['image/png', 'PNG']]} /></div>
    {bad.map((b, i) => <p className="err" key={i} role="alert">{b}</p>)}
    <p className="mut">Bunlar farklı ilanlar için ayrı kapaklardır. Tek ilanın {get().rules.image.maxImagesPerListing} görsel sınırı burada uygulanmaz.</p>
    <div className="grid">{ok.map((v, i) => <figure key={i + '-' + v}>{thumbs[v + fmt] ? <img src={thumbs[v + fmt]} alt={`${groupTr(v)} XP`} /> : <div className="ph" style={{ aspectRatio: `${scene.canvas.w}/${scene.canvas.h}` }} />}<figcaption>{formatXp(v, fmt)} XP<small>{setsFor(v, scene.data.xpPerSet) ? `${setsFor(v, scene.data.xpPerSet)} set` : 'set gizli'}</small></figcaption></figure>)}</div>
  </Modal>
}
function ListingDialog() {
  const gallery = useStore(s => s.gallery), rules = useStore(s => s.rules), max = rules.image.maxImagesPerListing, [type, setType] = useState<OutType>('image/jpeg'), checks = useChecks(type), file = useRef<HTMLInputElement>(null), [busy, setBusy] = useState(false), blocked = checks.some(c => c.status === 'error')
  const move = (i: number, j: number) => set(s => { const g = [...s.gallery], [x] = g.splice(i, 1); g.splice(Math.max(0, Math.min(g.length, j)), 0, x); return { gallery: g } }), full = gallery.length >= max
  const go = async () => { try { setBusy(true); const z = await bundle(gallery.map((g, i) => ({ name: `${String(i + 1).padStart(2, '0')}-${i ? slug(g.name) : 'kapak'}`, blob: () => itemBlob(g, type, .92) })), type, () => {}); const n = claimName('ilan-paketi', 'zip'); download(z, n); toast(`${n} indirildi • ${gallery.length} görsel`, 'ok') } catch (e) { err(e) } finally { setBusy(false) } }
  const add = async (l: FileList | null) => { for (const f of [...(l ?? [])]) if (!await addFile(f)) break }
  return <Modal wide title="İlan paketi" onClose={close} foot={<><span className="mut grow">{gallery.length} / {max} görsel{blocked ? ' • Önce kırmızı maddeleri düzelt' : ''}</span><button type="button" className="btn text pri" data-testid="bundle" disabled={!gallery.length || blocked || busy} onClick={go}>{busy ? 'Hazırlanıyor…' : 'Paketi indir'}</button></>}>
    <div className="inline"><button type="button" className="btn text" data-testid="add-current" onClick={() => void addCurrent()} disabled={full}>Bu tasarımı ekle</button><button type="button" className="btn text" onClick={() => file.current?.click()} disabled={full}>Dosya ekle…</button><input ref={file} data-testid="gallery-file" type="file" hidden multiple accept="image/png,image/jpeg,image/webp" onChange={e => { void add(e.target.files); e.target.value = '' }} /><Seg label="Paket biçimi" value={type} onChange={setType} items={[['image/jpeg', 'JPG'], ['image/png', 'PNG']]} /></div>
    {full && <p className="note">Tek ilan için {max} görsel sınırına ulaştın. Diğer tasarımların projende kalır.</p>}
    <div className="grid gal">{gallery.map((g: GalleryItem, i) => <figure key={g.id} draggable onDragStart={e => e.dataTransfer.setData('text/gi', String(i))} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); const f = Number(e.dataTransfer.getData('text/gi')); if (Number.isInteger(f)) move(f, i) }}>{i === 0 && <span className="badge">Kapak</span>}<img src={g.thumb} alt={g.name} /><figcaption>{g.name}<small>{g.w} × {g.h}{g.w !== rules.image.recommended.width || g.h !== rules.image.recommended.height ? ' • öneriden farklı' : ''}</small></figcaption><div className="inline"><button type="button" className="link" disabled={!i} onClick={() => move(i, 0)}>Kapak yap</button><button type="button" className="link" aria-label={`${g.name} öne al`} disabled={!i} onClick={() => move(i, i - 1)}>◀</button><button type="button" className="link" aria-label={`${g.name} sona al`} disabled={i === gallery.length - 1} onClick={() => move(i, i + 1)}>▶</button><Btn icon={I.trash} label={`${g.name} görselini çıkar`} onClick={() => set(s => ({ gallery: s.gallery.filter(x => x.id !== g.id) }))} /></div></figure>)}{!gallery.length && <p className="mut">İlk eklediğin görsel kapak olur. Sürükleyerek sıralayabilirsin.</p>}</div>
    <h3>Denetim sonucu</h3><CheckList items={checks} onGo={close} /><p className="mut">Yalnızca hangi denetimlerin geçtiğini gösterir. Sitenin kabul edeceği anlamına gelmez.</p>
  </Modal>
}
function RulesDialog() {
  const rules = useStore(s => s.rules), hist = useStore(s => s.rulesHistory), [next, setNext] = useState<{ v: typeof rules; diff: ReturnType<typeof diffRules> } | null>(null), [bad, setBad] = useState<string[]>([]), file = useRef<HTMLInputElement>(null), im = rules.image
  const load = async (f?: File) => { if (!f) return; setNext(null); try { const v = JSON.parse(await f.text()), e = validateRules(v, DEFAULT_RULES); setBad(e); if (!e.length) setNext({ v, diff: diffRules(rules, v) }) } catch { setBad(['Dosya geçerli JSON değil.']) } }
  const NAMES: Record<string, string> = { form: 'İlan ekleme formu', formGuide: 'İlan oluşturma rehberi', formGuideImage: 'Rehberdeki yükleme ekranı', terms: 'İlan verme kuralları', membership: 'Üyelik sözleşmesi', steam: 'Steam kategori kuralları', restricted: 'Satışına izin verilmeyenler', seo: 'Satıcı SEO rehberi' }
  return <Modal title="Kurallar ve kaynaklar" onClose={close}>
    <dl className="facts"><dt>Profil</dt><dd>{rules.scope.site} • {rules.scope.selection.join(' → ')}</dd><dt>Son kontrol</dt><dd>{rules.checkedOn.split('-').reverse().join('.')} ({rules.timeZone})</dd><dt>Şema sürümü</dt><dd>{rules.schemaVersion}</dd><dt>Önerilen ölçü</dt><dd>{im.recommended.width} × {im.recommended.height} px (zorunlu değil)</dd><dt>Dosya türü</dt><dd>{im.formatsShown.map(f => f.split('/')[1].toUpperCase()).join(', ')}</dd><dt>Görsel adedi</dt><dd>En fazla {im.maxImagesPerListing}</dd><dt>Dosya ağırlığı, en küçük piksel</dt><dd>{im.maxBytes ? kb(im.maxBytes) : 'Formda belirtilmiyor'}</dd></dl>
    <h3>Kaynaklar</h3><ul className="src">{Object.entries(rules.sources).map(([k, u]) => <li key={k}><a href={u} target="_blank" rel="noreferrer">{NAMES[k] ?? k}</a></li>)}</ul><p className="mut">Yerel tasarım tercihleri (alt bant, rehber payı, 100 XP = 1 set) site kuralı değildir.</p>
    <h3>Yerel güncelleme</h3><div className="inline"><button type="button" className="btn text" onClick={() => file.current?.click()}>Kural dosyası seç…</button><button type="button" className="btn text" onClick={() => download(new Blob([JSON.stringify(rules, null, 2)], { type: 'application/json' }), 'itemsatis.rules.json')}>Geçerli dosyayı indir</button>{hist.length > 0 && <button type="button" className="btn text" onClick={() => { set({ rules: hist[0], rulesHistory: hist.slice(1) }); toast('Önceki kurallara dönüldü.', 'ok') }}>Önceki sürüme dön</button>}<input ref={file} data-testid="rules-file" type="file" hidden accept=".json" onChange={e => { void load(e.target.files?.[0]); e.target.value = '' }} /></div>
    {bad.map(b => <p className="err" key={b} role="alert">{b}</p>)}
    {next && (next.diff.length ? <><table className="diff"><thead><tr><th>Alan</th><th>Şimdiki</th><th>Yeni</th></tr></thead><tbody>{next.diff.map(d => <tr key={d.path}><td>{d.path}</td><td>{d.from}</td><td>{d.to}</td></tr>)}</tbody></table>{next.v.checkedOn === rules.checkedOn && <p className="note">Değerler değişmiş ama kontrol tarihi aynı. Tarihi yalnızca formu yeniden kontrol ettiysen değiştir.</p>}<button type="button" className="btn text pri" onClick={() => { set({ rules: next.v, rulesHistory: [rules, ...hist].slice(0, 10) }); setNext(null); toast('Kurallar güncellendi.', 'ok') }}>Farkları uygula</button></> : <p className="note">Dosya geçerli, fark yok.</p>)}
  </Modal>
}
function PreviewDialog() {
  const scene = useStore(s => s.scene), [url, setUrl] = useState('')
  useEffect(() => { let on = true; exportScene(scene, { type: 'image/png', quality: 1 }).then(r => on && setUrl(r.canvas.toDataURL())).catch(err); return () => { on = false } }, [scene])
  const title = scene.listing.title || 'İlan başlığın burada görünür'
  return <Modal wide title="Küçük görünüm" onClose={close}><p className="mut">Listede ve ilan sayfasında yaklaşık görünüm. Site tasarımının birebir kopyası değildir.</p><div className="pv"><div><h3>Liste • 250 px</h3><div className="card">{url && <img src={url} width={250} alt="Liste görünümü" data-testid="thumb250" />}<b>{title}</b></div></div><div><h3>Mobil liste • 160 px</h3><div className="card" style={{ width: 176 }}>{url && <img src={url} width={160} alt="Mobil görünüm" />}<b>{title}</b></div></div><div><h3>Detay • 555 px</h3><div className="card">{url && <img src={url} width={555} alt="Detay görünümü" />}</div></div></div></Modal>
}
function ReturnDialog() {
  const s = useStore(q => q.scene), R = useStore(q => q.rules.image.recommended)
  const keep = () => { update(d => { d.profile = 'itemsatis' }); close() }
  const copy = async () => { const n = get().name; try { await openScene(`${n} (${R.width}×${R.height})`, produce(get().scene, d => { d.profile = 'itemsatis'; d.canvas = { w: R.width, h: R.height }; d.lockAspect = true })); set({ dialog: null }); toast('Kopya uyarlandı. Özgün tasarım Projeler listesinde.', 'ok') } catch (e) { err(e) } }
  return <Modal title="İtemSatış profiline dön" onClose={close}><p>Tuvalin {s.canvas.w} × {s.canvas.h} px. İlan formunun önerisi {R.width} × {R.height} px. Bu yalnızca bir öneridir, iki seçenekte de katmanların korunur.</p><div className="choices"><button type="button" onClick={keep}><b>Mevcut boyutu koru</b><span>Tasarım {s.canvas.w} × {s.canvas.h} px kalır.</span></button><button type="button" onClick={copy}><b>Bir kopyayı uyarla</b><span>Özgün saklanır, kopya {R.width} × {R.height} px olur.</span></button></div></Modal>
}
function FontsDialog() {
  const s = useStore(q => q.scene), [text, setText] = useState(`${FONT_SAMPLE}  SEVİYENİ  YÜKSELT!  7/24 OTOMATİK TESLİMAT  55.000 XP`), [ok, setOk] = useState(false), file = useRef<HTMLInputElement>(null), sel = useStore(q => q.selection.filter(i => q.scene.nodes[i]?.type === 'text').join()), ids = sel ? sel.split(',') : []
  const use = (family: string) => { update(d => { for (const i of ids) { d.nodes[i].p.font = family; delete d.nodes[i].p.weight } }); close() }
  const load = async (f?: File) => { if (!f) return; try { const buf = await f.arrayBuffer(), family = `${f.name.replace(/\.\w+$/, '')} ${uid('').slice(1, 4)}`; await new FontFace(family, buf).load().catch(() => { throw new Error('Font dosyası okunamadı. TTF, OTF, WOFF veya WOFF2 seç.') }); const assetId = await putAsset(f.name, new Blob([buf], { type: 'font/' + (f.name.split('.').pop() ?? 'ttf') })); const next = produce(get().scene, d => { d.fonts.push({ family, assetId }) }); await loadCustomFonts(next); update(d => { d.fonts.push({ family, assetId }) }); toast(`${f.name} yüklendi.`, 'ok') } catch (e) { err(e) } }
  const row = (family: string, label: string, note: string) => <li key={family}><div className="fs" style={{ fontFamily: `"${family}"` }}>{text}</div><div className="inline"><b>{label}</b><small>{note}</small>{ids.length > 0 && <button type="button" className="link" onClick={() => use(family)}>Seçili yazıda kullan</button>}</div></li>
  return <Modal wide title="Yazı tipleri" onClose={close}><label className="fld">Örnek metin<input value={text} onChange={e => setText(e.target.value)} /></label><ul className="fonts">{FONTS.map(f => row(f.family, f.label, f.license))}{s.fonts.map(f => row(f.family, f.family, 'Senin yüklediğin font'))}</ul>
    <h3>Font yükle</h3><label className="toggle"><input type="checkbox" checked={ok} onChange={e => setOk(e.target.checked)} /><span />Bu fontu kullanma ve proje dosyasında taşıma iznim var</label><div className="inline"><button type="button" className="btn text" disabled={!ok} onClick={() => file.current?.click()}>Dosya seç…</button><input ref={file} hidden type="file" data-testid="font-file" accept=".ttf,.otf,.woff,.woff2" onChange={e => { void load(e.target.files?.[0]); e.target.value = '' }} /></div></Modal>
}
export function Dialogs() {
  switch (useStore(s => s.dialog)) { case 'export': return <ExportDialog />; case 'batch': return <BatchDialog />; case 'listing': return <ListingDialog />; case 'rules': return <RulesDialog />; case 'preview': return <PreviewDialog />; case 'return': return <ReturnDialog />; case 'fonts': return <FontsDialog />; case 'password': return <PasswordDialog onClose={close} />; default: return null }
}
