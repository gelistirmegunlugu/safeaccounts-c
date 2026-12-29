import { useEffect, useRef, useState } from 'react'
import { get, set, toast, update, useStore } from '../state/store'
import * as C from '../state/commands'
import { formatXp, parseXp, setsFor, setText } from '../engine/xp'
import { resolve, textOf } from '../engine/render'
import { decompose } from '../engine/math'
import { FONTS, weightsOf } from '../engine/fonts'
import { bandHeight } from '../engine/layout'
import { importImage } from '../engine/assets'
import { Btn, Color, I, Num, Row, Section, Seg, Slide, Toggle } from './controls'
import type { BandDock, Props, SceneNode, Stop, XpFormat } from '../engine/types'
import { LINES } from '../engine/template'
import { metal, SCHEMES } from '../engine/schemes'
import { Listing } from './Listing'

function Quick() {
  const s = useStore(q => q.scene), d = s.data, [xp, setX] = useState<string | null>(null), [err, setErr] = useState(''), [st, setSt] = useState<string | null>(null), [serr, setSerr] = useState('')
  const shown = d.amountCustom ?? formatXp(d.xp, d.format), body = Object.values(s.nodes).find(n => n.p.part === 'body'), linked = d.setCustom === null, sets = setText(s), active = C.activeScheme(s)
  const onXp = (t: string) => { setX(t); const r = parseXp(t); if (r.ok) { setErr(''); C.setXp(r.value) } else setErr(r.error) }
  const onSets = (t: string) => { setSt(t); setSerr(C.setSets(t) ?? '') }
  return <section className="quick" aria-label="Hızlı düzenleme"><h2>Hızlı düzenleme</h2>
    <div className="two"><label>XP<input data-testid="xp" className={err ? 'bad' : ''} aria-invalid={!!err} aria-describedby="xpe" value={xp ?? shown} onFocus={e => { setX(shown); e.target.select() }} onChange={e => onXp(e.target.value)} onBlur={() => { setX(null); setErr('') }} onKeyDown={e => e.key === 'Enter' && !err && (e.target as HTMLElement).blur()} /></label>
      <label>Set sayısı<span className="with"><input data-testid="sets" className={serr ? 'bad' : ''} value={st ?? sets ?? ''} placeholder={linked ? 'Tam set yok' : 'Gizli'} onFocus={e => { setSt(sets ?? ''); e.target.select() }} onChange={e => onSets(e.target.value)} onBlur={() => { setSt(null); setSerr('') }} onKeyDown={e => e.key === 'Enter' && (e.target as HTMLElement).blur()} /><Btn icon={I.link} label={linked ? 'XP ile bağlı. Bağlantıyı kapat' : 'Serbest. XP ile yeniden bağla'} active={linked} onClick={() => C.linkSets(!linked)} /></span></label></div>
    {(err || serr) && <p className="err" id="xpe" role="alert">{err || serr}</p>}
    {!err && !serr && linked && setsFor(d.xp, d.xpPerSet) === null && <p className="note">Tam set çıkmıyor ({d.xpPerSet} XP = 1 set). Set bölümü gizlendi, teslimat ortalandı.</p>}
    <Seg label="XP gösterimi" value={d.format} onChange={(v: XpFormat) => update(q => { q.data.format = v; q.data.amountCustom = null })} items={[['plain', formatXp(d.xp, 'plain')], ['dotted', formatXp(d.xp, 'dotted')], ['short', formatXp(d.xp, 'short')]]} />
    <div className="cap sch">Renk kombinasyonu<b>{active?.name ?? 'Özel'}</b></div>
    <div className="schemes" role="group" aria-label="Renk kombinasyonları">{SCHEMES.map(k => <button type="button" key={k.id} data-scheme={k.id} title={k.name} aria-label={`Renk kombinasyonu: ${k.name}`} aria-pressed={active?.id === k.id} className={active?.id === k.id ? 'on' : ''} onClick={() => C.applyScheme(k)}><i style={{ background: k.bg }} /><i style={{ background: k.brush }} /><i style={{ background: k.pack ?? '#141416' }} /><i style={{ background: k.band }} /></button>)}</div>
    <div className="cap sch">Yazı arka planları</div>
    <div className="bgs" role="group" aria-label="Yazı arka planları">{LINES.filter(l => s.nodes[l.text]).map(l => <button type="button" key={l.text} aria-pressed={C.lineOn(s, l.text)} aria-label={`${l.label} arka planı`} className={C.lineOn(s, l.text) ? 'on' : ''} onClick={() => C.setLineBg(l.text, !C.lineOn(s, l.text))}>{l.label}</button>)}{s.nodes.bandBg && <button type="button" aria-pressed={s.nodes.bandBg.visible} aria-label="Bant arka planı" className={s.nodes.bandBg.visible ? 'on' : ''} onClick={() => C.setBandBg(!s.nodes.bandBg.visible)}>BANT</button>}</div>
    <div className="packs"><span className="lbl">Paket</span>{C.PACKS.map(k => <button type="button" key={k.name} title={k.name} aria-label={`Paket rengi: ${k.name}`} className={(body?.p.tint ?? null) === k.body ? 'on' : ''} style={{ background: k.swatch }} onClick={() => C.applyPack(k)} />)}
      {body && <Color label="Paket" value={body.p.tint ?? null} clear="Kaynak" onChange={v => C.patchP([body.id], { tint: v }, 'tint')} />}</div>
    <Row label="Bant"><Seg label="Bant konumu" value={s.band.dock} onChange={(v: BandDock) => C.setDock(v)} items={[['bottom', 'Alt'], ['top', 'Üst'], ['hidden', 'Gizli'], ['free', 'Serbest']]} /></Row>
  </section>
}
const Stops = ({ stops, onChange }: { stops: Stop[]; onChange: (s: Stop[], k: string) => void }) => <div className="stops">
  <div className="bar" style={{ background: `linear-gradient(90deg,${[...stops].sort((a, b) => a.at - b.at).map(s => `${s.color} ${s.at * 100}%`).join(',')})` }} />
  {stops.map((s, i) => <div key={i} className="stop"><Color label={`Durak ${i + 1}`} value={s.color} onChange={v => onChange(stops.map((q, j) => j === i ? { ...q, color: v! } : q), 'st' + i)} /><Num label={`Durak ${i + 1} konumu`} unit="%" value={s.at * 100} min={0} max={100} digits={0} onChange={v => onChange(stops.map((q, j) => j === i ? { ...q, at: v / 100 } : q), 'sp' + i)} /><Btn icon={I.close} label={`Durak ${i + 1} sil`} disabled={stops.length <= 2} onClick={() => onChange(stops.filter((_, j) => j !== i), '')} /></div>)}
  <button type="button" className="link" onClick={() => onChange([...stops, { at: .5, color: '#FFFFFF' }], '')}>Durak ekle</button></div>

function TextPanel({ ids, n }: { ids: string[]; n: SceneNode }) {
  const s = useStore(q => q.scene), p = n.p, g = resolve(s).geo.get(n.id), P = (o: Partial<Props>, k = '') => C.patchP(ids, o, k), d = s.data
  const cur = textOf(s, n), one = ids.length === 1
  const write = (v: string) => {
    if (p.bind === 'amount') update(q => { q.data.amountCustom = v }, 'txt'); else if (p.bind === 'setCount') update(q => { q.data.setCustom = v }, 'txt')
    else if (p.bind) update(q => { q.data[p.bind === 'unit' ? 'unitText' : p.bind === 'setLabel' ? 'setLabel' : 'delivery'] = v }, 'txt'); else P({ text: v }, 'txt')
  }
  const custom = p.bind === 'amount' ? d.amountCustom !== null : p.bind === 'setCount' ? d.setCustom !== null : false
  const font = p.font === 'auto' ? 'auto' : g?.font ?? p.font!
  return <Section title="Yazı">
    {one && <><textarea data-text-edit aria-label="Metin" rows={cur.includes('\n') ? 3 : 2} value={cur} onChange={e => write(e.target.value)} />
      <div className="inline"><button type="button" className="link" onClick={() => write(cur.normalize('NFC').toLocaleUpperCase('tr-TR'))}>BÜYÜK HARF</button>
        {p.bind === 'amount' && (custom ? <button type="button" className="link" onClick={() => update(q => { q.data.amountCustom = null })}>XP değerine yeniden bağla</button> : <span className="mut">XP değerine bağlı</span>)}
        {p.bind === 'setCount' && (custom ? <button type="button" className="link" onClick={() => C.linkSets(true)}>XP hesabına yeniden bağla</button> : <span className="mut">XP hesabına bağlı</span>)}</div></>}
    <Row label="Yazı tipi"><select aria-label="Yazı tipi" value={font} onChange={e => P({ font: e.target.value, weight: undefined, ...(e.target.value === 'auto' ? { spacing: undefined, slant: undefined } : {}) })}>{p.candidates && <option value="auto">Otomatik (sığan en büyük)</option>}{FONTS.map(f => <option key={f.family} value={f.family}>{f.label}</option>)}{s.fonts.map(f => <option key={f.family} value={f.family}>{f.family} (yüklenen)</option>)}</select></Row>
    <div className="inline"><button type="button" className="link" onClick={() => set({ dialog: 'fonts' })}>Fontları karşılaştır veya yükle</button></div>
    {weightsOf(g?.font ?? '').length > 1 && <Row label="Kalınlık"><select aria-label="Kalınlık" value={p.weight ?? weightsOf(g!.font).at(-1)} onChange={e => P({ weight: Number(e.target.value) })}>{weightsOf(g!.font).map(w => <option key={w}>{w}</option>)}</select></Row>}
    <Row label="Ek kalınlık"><Slide label="Ek kalınlık" value={p.embolden ?? 0} min={0} max={.12} step={.002} digits={3} onChange={v => P({ embolden: v }, 'em')} /></Row>
    <Row label="Renk"><Color label="Yazı rengi" value={p.color!} onChange={v => P({ color: v! }, 'col')} /></Row>
    {(p.fit ?? 'box') === 'size' ? <Row label="Boyut"><Slide label="Boyut" value={p.size!} min={8} max={400} step={1} digits={0} unit="px" onChange={v => P({ size: v }, 'size')} /></Row>
      : <><Row label="Boyut" hint="Yazı kutuya sığan en büyük puntoda çizilir"><Slide label="Boyut" value={n.scale} min={.2} max={3} unit="×" onChange={v => C.patch(ids, { scale: v }, 'ts')} /></Row><Row label="Kutu"><Num label="Kutu genişliği" value={p.w!} min={10} digits={0} unit="G" onChange={v => P({ w: v }, 'w')} /><Num label="Kutu yüksekliği" value={p.h!} min={10} digits={0} unit="Y" onChange={v => P({ h: v }, 'h')} /></Row></>}
    <Row label="Harf aralığı"><Slide label="Harf aralığı" value={g?.spacing ?? 0} min={-.1} max={.5} step={.002} digits={3} onChange={v => P({ spacing: v }, 'sp')} /></Row>
    <Row label="Yatıklık"><Slide label="Yatıklık" value={g?.slant ?? 0} min={-30} max={30} step={.5} digits={1} unit="°" onChange={v => P({ slant: v }, 'sl')} /></Row>
    <Row label="Satır aralığı"><Slide label="Satır aralığı" value={p.lineHeight ?? 1} min={.6} max={2.5} onChange={v => P({ lineHeight: v }, 'lh')} /></Row>
    <Row label="Hizalama"><Seg label="Metin hizalama" value={p.align ?? 'center'} onChange={v => P({ align: v })} items={[['left', 'Sol'], ['center', 'Orta'], ['right', 'Sağ']]} /></Row>
    <Row label="Kontur"><Color label="Kontur" value={p.strokeColor ?? '#000000'} onChange={v => P({ strokeColor: v! }, 'sc')} /><Num label="Kontur kalınlığı" value={p.strokeWidth ?? 0} min={0} max={80} onChange={v => P({ strokeWidth: v }, 'sw')} /></Row>
  </Section>
}
function TextBg({ ids, n }: { ids: string[]; n: SceneNode }) {
  const s = useStore(q => q.scene), line = ids.length === 1 ? LINES.find(l => l.text === n.id) : undefined, on = line ? C.lineOn(s, n.id) : !!n.p.bgOn, color = line ? s.nodes[line.brush]?.p.color : n.p.bgColor
  return <Section title="Arka plan"><Toggle on={on} onChange={v => line ? C.setLineBg(n.id, v) : C.setTextBg(ids, v)}>Yazının arkasında fırça izi</Toggle>
    {on && <Row label="Renk"><Color label="Arka plan" value={color ?? '#CC0303'} onChange={v => line ? C.setLineBgColor(n.id, v!) : C.patchP(ids, { bgColor: v! }, 'bgc')} /></Row>}
    {on && (line ? <button type="button" className="link" onClick={() => C.selectNode(line.brush)}>Fırça katmanını düzenle</button> : <button type="button" className="link" onClick={() => C.patchP(ids, { bgSeed: Math.floor(Math.random() * 9999) })}>Yeni iz</button>)}</Section>
}
const Shadow = ({ p, P }: { p: Props; P: (o: Partial<Props>, k?: string) => void }) => <Section title="Gölge" open={!!p.shadowOpacity}>
  <Row label="Güç"><Slide label="Gölge gücü" value={p.shadowOpacity ?? 0} min={0} max={1} onChange={v => P({ shadowOpacity: v }, 'so')} /></Row><Row label="Renk"><Color label="Gölge" value={p.shadowColor ?? '#000000'} onChange={v => P({ shadowColor: v! }, 'shc')} /></Row>
  <Row label="Bulanıklık"><Slide label="Gölge bulanıklığı" value={p.shadowBlur ?? 0} min={0} max={80} step={1} digits={0} onChange={v => P({ shadowBlur: v }, 'shb')} /></Row><Row label="Kayma"><Num label="Gölge X" unit="X" value={p.shadowX ?? 0} onChange={v => P({ shadowX: v }, 'shx')} /><Num label="Gölge Y" unit="Y" value={p.shadowY ?? 0} onChange={v => P({ shadowY: v }, 'shy')} /></Row></Section>
function ImagePick({ label, onPick }: { label: string; onPick: (id: string, w: number, h: number) => void }) {
  const r = useRef<HTMLInputElement>(null)
  return <><button type="button" className="btn text" onClick={() => r.current?.click()}>{label}</button><input ref={r} hidden type="file" accept=".png,.jpg,.jpeg,.webp,.svg" aria-label={label} onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) try { const a = await importImage(f); onPick(a.id, a.w, a.h) } catch (x) { toast((x as Error).message, 'error') } }} /></>
}
function TypePanel({ ids, n }: { ids: string[]; n: SceneNode }) {
  const p = n.p, P = (o: Partial<Props>, k = '') => C.patchP(ids, o, k), s = useStore(q => q.scene), maskEdit = useStore(q => q.maskEdit), one = ids.length === 1
  const slide = (label: string, k: keyof Props, min: number, max: number, step = .01, digits = 2, def = 1, unit?: string) => <Row label={label} key={k}><Slide label={label} value={(p[k] as number) ?? def} min={min} max={max} step={step} digits={digits} unit={unit} onChange={v => P({ [k]: v }, k)} /></Row>
  const size = <Row label="Ölçü"><Num label="Genişlik" unit="G" digits={0} min={1} value={p.w ?? 0} onChange={v => P({ w: v }, 'w')} /><Num label="Yükseklik" unit="Y" digits={0} min={1} value={p.h ?? 0} onChange={v => P({ h: v }, 'h')} /></Row>
  const foils = Object.values(s.nodes).filter(m => m.type === 'foilPart').map(m => m.id)
  switch (n.type) {
    case 'text': return <><TextBg ids={ids} n={n} /><TextPanel ids={ids} n={n} /><Shadow p={p} P={P} /></>
    case 'logo': return <><Section title="Logo">{!p.assetId && <><Row label="Renk"><Color label="Logo rengi" value={p.color!} onChange={v => P({ color: v! }, 'col')} /></Row><Row label="Biçim"><Seg label="Logo biçimi" value={p.logo!} onChange={v => P({ logo: v })} items={[['steam-disc', 'Daire'], ['steam-arm', 'Kol']]} /></Row>{p.logo === 'steam-arm' && slide('Metalik geçiş', 'gloss', 0, 1)}</>}
      <div className="inline"><ImagePick label="Logoyu değiştir…" onPick={id => P({ assetId: id })} />{p.assetId && <button type="button" className="link" onClick={() => P({ assetId: undefined })}>Steam logosuna dön</button>}</div><p className="mut">Kaldırmak için katmanı gizle ya da sil. Marka kullanım hakkını kendin değerlendir.</p></Section><Shadow p={p} P={P} /></>
    case 'image': return <><Section title="Görsel">{size}<div className="inline"><ImagePick label="Görseli değiştir…" onPick={(id, w, h) => P({ assetId: id, h: p.w! * h / w })} /></div></Section><Shadow p={p} P={P} /></>
    case 'background': return <Section title="Zemin"><Row label="Dolgu"><Seg label="Zemin dolgusu" value={p.fill!} onChange={v => P({ fill: v })} items={[['solid', 'Düz'], ['linear', 'Doğrusal'], ['radial', 'Dairesel'], ['image', 'Görsel']]} /></Row>
      {(p.fill === 'solid' || p.fill === 'image') && <Row label="Renk"><Color label="Zemin" value={p.color!} onChange={v => P({ color: v! }, 'col')} /></Row>}{(p.fill === 'linear' || p.fill === 'radial') && <Stops stops={p.stops!} onChange={(v, k) => P({ stops: v }, k)} />}
      {p.fill === 'linear' && slide('Yön', 'angle', 0, 360, 1, 0, 90, '°')}{p.fill === 'radial' && <>{slide('Merkez X', 'cx', 0, 1)}{slide('Merkez Y', 'cy', 0, 1)}</>}{p.fill === 'image' && <div className="inline"><ImagePick label="Arka plan görseli seç…" onPick={id => P({ assetId: id })} /></div>}</Section>
    case 'pattern': return <Section title="Desen"><Row label="Tür"><select aria-label="Desen türü" value={p.kind} onChange={e => P({ kind: e.target.value })}><option value="halftone">Radyal tram noktaları</option><option value="dots">Düz nokta ızgarası</option><option value="rays">Işınlar</option><option value="diagonal">Diyagonal çizgiler</option><option value="shapes">Geometrik şekiller</option></select></Row><Row label="Renk"><Color label="Desen" value={p.color!} onChange={v => P({ color: v! }, 'col')} /></Row>
      {slide('Sıklık', 'density', .3, 3)}{slide('Kalınlık', 'dot', .1, 3)}{['halftone', 'rays'].includes(p.kind!) && slide('Işın sayısı', 'arms', 3, 60, 1, 0, 24)}{p.kind === 'halftone' && <>{slide('Menzil', 'reach', .4, 4)}{slide('Sola menzil', 'stretch', .2, 1.5)}{slide('Sönüm', 'fade', 0, .8)}</>}{slide('Yön', 'angle', 0, 360, 1, 0, 0, '°')}
      <Row label="Merkez"><Num label="Merkez X" unit="X" digits={0} value={p.cx!} onChange={v => P({ cx: v }, 'cx')} /><Num label="Merkez Y" unit="Y" digits={0} value={p.cy!} onChange={v => P({ cy: v }, 'cy')} /></Row></Section>
    case 'brush': return <Section title="Fırça"><Row label="Renk"><Color label="Fırça" value={p.color!} onChange={v => P({ color: v! }, 'col')} /></Row>{size}{slide('Kuruluk', 'roughness', 0, 2)}{slide('Uç eğimi', 'lean', -120, 120, 1, 0, 0)}<Row label="İz deseni"><Num label="Tohum" digits={0} value={p.seed!} onChange={v => P({ seed: v })} /><button type="button" className="link" onClick={() => P({ seed: Math.floor(Math.random() * 9999) })}>Yeni iz</button></Row></Section>
    case 'foilPart': return <Section title={n.name}><Row label="Renk"><Color label={n.name} value={p.tint ?? null} clear="Kaynak" onChange={v => P({ tint: v }, 'tint')} /></Row>{slide('Parlaklık', 'brightness', .3, 2)}{slide('Kontrast', 'contrast', .5, 1.8)}
      <Row label="Dikiş geçişi"><Slide label="Dikiş geçişi" value={p.feather ?? 3} min={0} max={12} step={1} digits={0} unit="px" onChange={v => C.patchP(foils, { feather: v }, 'fe')} /></Row>
      <div className="inline"><button type="button" className={'btn text' + (maskEdit ? ' on' : '')} onClick={() => set({ maskEdit: !maskEdit })}>{maskEdit ? 'Maske düzenlemeyi bitir' : 'Maske sınırını düzenle'}</button><ImagePick label="Folyo dokusu yükle…" onPick={id => C.patchP(foils, { assetId: id })} />{p.assetId !== 'builtin:foil' && <button type="button" className="link" onClick={() => C.patchP(foils, { assetId: 'builtin:foil' })}>Özgün folyoya dön</button>}</div></Section>
    case 'card': return <Section title="Kart"><Row label="İç renk"><Color label="Kart içi" value={p.tint ?? null} clear="Kaynak" onChange={v => P({ tint: v }, 'tint')} /></Row><Row label="Çerçeve"><Color label="Kart çerçevesi" value={p.frameTint ?? null} clear="Kaynak" onChange={v => P({ frameTint: v }, 'ft')} /></Row>{slide('Parlaklık', 'brightness', .4, 2.5)}{slide('Kontrast', 'contrast', .5, 1.8)}<div className="inline"><ImagePick label="Kart dokusu yükle…" onPick={id => P({ assetId: id })} />{p.assetId !== 'builtin:card' && <button type="button" className="link" onClick={() => P({ assetId: 'builtin:card' })}>Özgün karta dön</button>}</div></Section>
    case 'stripe': return <Section title="Şerit"><Row label="Ana renk" hint="Seçilen renkten metalik gradyan kurar"><Color label="Şerit ana rengi" value={p.stops![Math.floor(p.stops!.length / 4)].color} onChange={v => P({ stops: metal(v!) }, 'metal')} /></Row>{one && <Stops stops={p.stops!} onChange={(v, k) => P({ stops: v }, k)} />}{slide('Işık yönü', 'angle', -180, 180, 1, 0, 0, '°')}{slide('Kalınlık', 'thickness', -40, 80, 1, 0, 0)}{slide('Yüzey ışığı', 'reflect', 0, 1)}<p className="mut">Konum ve açı yukarıdaki alanlardan değişir. Şerit gövdenin dışına taşmaz.</p></Section>
    case 'glint': return <Section title="Parıltı"><Row label="Renk"><Color label="Parıltı" value={p.color!} onChange={v => P({ color: v! }, 'col')} /></Row><Row label="Yarıçap"><Slide label="Yarıçap" value={p.radius!} min={10} max={600} step={1} digits={0} onChange={v => P({ radius: v, w: v * 2, h: v * 2 }, 'rad')} /></Row>{slide('Yoğunluk', 'intensity', 0, 1.5)}{slide('Işın sayısı', 'rays', 2, 32, 1, 0, 12)}<Row label="Desen"><button type="button" className="link" onClick={() => P({ seed: Math.floor(Math.random() * 9999) })}>Yeni ışın düzeni</button></Row></Section>
    case 'drop': return <Section title="Dikkat çizgisi"><Row label="Renk"><Color label="Çizgi" value={p.color!} onChange={v => P({ color: v! }, 'col')} /></Row>{slide('Uzunluk', 'w', 5, 300, 1, 0)}{slide('Dış uç', 'r0', .5, 60, .5, 1)}{slide('İç uç', 'r1', .5, 60, .5, 1)}</Section>
    case 'shape': return <><Section title="Şekil"><Row label="Dolgu"><Seg label="Şekil dolgusu" value={(p.fill ?? 'solid') as 'solid' | 'linear' | 'radial'} onChange={v => P({ fill: v, stops: p.stops ?? [{ at: 0, color: p.color! }, { at: 1, color: '#FFFFFF' }] })} items={[['solid', 'Düz'], ['linear', 'Doğrusal'], ['radial', 'Dairesel']]} /></Row>{p.fill === 'linear' || p.fill === 'radial' ? <><Stops stops={p.stops!} onChange={(v, k) => P({ stops: v }, k)} />{slide('Yön', 'angle', 0, 360, 1, 0, 90, '°')}</> : <Row label="Renk"><Color label="Şekil" value={p.color!} onChange={v => P({ color: v! }, 'col')} /></Row>}{n.slot !== 'bandBg' && size}{['rect', 'line'].includes(p.shape!) && slide('Köşe', 'corner', 0, 200, 1, 0, 0)}<Row label="Kontur"><Color label="Şekil konturu" value={p.strokeColor ?? '#000000'} onChange={v => P({ strokeColor: v! }, 'sc')} /><Num label="Kontur kalınlığı" value={p.strokeWidth ?? 0} min={0} max={80} onChange={v => P({ strokeWidth: v }, 'sw')} /></Row></Section><Shadow p={p} P={P} /></>
    case 'shadow': return <Section title="Temas gölgesi"><Row label="Renk"><Color label="Paket gölgesi" value={p.color!} onChange={v => P({ color: v! }, 'col')} /></Row>{slide('Sağa', 'dx', -300, 300, 1, 0)}{slide('Aşağı', 'dy', -300, 300, 1, 0)}{slide('Yumuşaklık', 'blur', 0, 200, 1, 0)}{slide('Temas', 'contact', 0, 1)}</Section>
    default: return null
  }
}
function Selection() {
  const s = useStore(q => q.scene), selection = useStore(q => q.selection), ids = selection.filter(i => s.nodes[i])
  if (!ids.length) return <div className="empty"><b>Bir öğe seç</b><p>Tuvalde tıkla ya da soldaki listeden seç. Gruplarda çift tıkla içeri gir, Esc ile çık. Cmd ile tıklamak en içteki katmanı seçer.</p></div>
  const n = s.nodes[ids[0]], same = ids.every(i => s.nodes[i].type === n.type), b = C.selectionBounds(), r = resolve(s), ang = decompose(r.world.get(n.id)!).rotation
  const fixed = ['background', 'pattern'].includes(n.type), dockedBand = n.slot === 'band' && s.band.dock !== 'free'
  return <><div className="selhead"><b>{ids.length > 1 ? `${ids.length} öğe seçili` : n.name}</b></div>
    <div className="tools"><Btn icon={I.front} label="Öne getir" onClick={() => C.reorder('up')} /><Btn icon={I.back} label="Arkaya gönder" onClick={() => C.reorder('down')} /><Btn icon={I.copy} label="Çoğalt (Cmd+D)" onClick={C.duplicate} /><Btn icon={I.group} label="Grupla (Cmd+G)" onClick={C.group} disabled={ids.length < 2} /><Btn icon={I.ungroup} label="Grubu çöz (Shift+Cmd+G)" onClick={C.ungroup} disabled={!n.children} /><Btn icon={n.locked ? I.lock : I.unlock} label={n.locked ? 'Kilidi aç' : 'Kilitle'} active={n.locked} onClick={() => C.patch(ids, { locked: !n.locked })} /><Btn icon={n.visible ? I.eye : I.eyeOff} label={n.visible ? 'Gizle' : 'Göster'} onClick={() => C.patch(ids, { visible: !n.visible })} /><Btn icon={I.reset} label="Seçili öğeyi sıfırla" onClick={C.resetSelected} /><Btn icon={I.trash} label="Sil" onClick={C.remove} /></div>
    {!fixed && <Section title="Konum ve boyut">{dockedBand ? <p className="mut">Bant sabit konumda. Sürüklemek veya sayısal konum için “Serbest” seç.</p> : <>
      <Row label="Konum"><Num label="X" unit="X" value={b.x} onChange={v => C.setPos('x', v)} /><Num label="Y" unit="Y" value={b.y} onChange={v => C.setPos('y', v)} /></Row>
      <Row label="Görünür boyut"><Num label="Genişlik px" unit="G" min={1} value={b.w} onChange={v => C.scaleBy(v / b.w)} /><Num label="Yükseklik px" unit="Y" min={1} value={b.h} onChange={v => C.scaleBy(v / b.h)} /></Row>
      <Row label="Açı"><Num label="Açı" unit="°" value={ang} min={-360} max={360} onChange={v => C.rotateBy(v - ang)} /></Row>
      <div className="tools al">{([['left', 'Sola'], ['hcenter', 'Yatay ortala'], ['right', 'Sağa'], ['top', 'Üste'], ['vcenter', 'Dikey ortala'], ['bottom', 'Alta']] as const).map(([a, t], i) => <Btn key={a} label={`${t} hizala`.replace('ortala hizala', 'ortala')} icon={['M4 4v16M8 7h12M8 16h7', 'M12 4v16M5 7h14M8 16h8', 'M20 4v16M4 7h12M9 16h7', 'M4 4h16M7 8v12M16 8v7', 'M4 12h16M7 5v14M16 8v8', 'M4 20h16M7 4v12M16 9v7'][i]} onClick={() => C.align(a)} />)}<Btn label="Yatay eşit dağıt" icon="M4 4v16M20 4v16M10 8h4v8h-4z" onClick={() => C.distribute('x')} /><Btn label="Dikey eşit dağıt" icon="M4 4h16M4 20h16M8 10h8v4H8z" onClick={() => C.distribute('y')} /></div></>}
    </Section>}
    <Section title="Görünürlük"><Row label="Saydamlık"><Slide label="Opaklık" unit="%" digits={0} min={0} max={100} step={1} value={n.opacity * 100} onChange={v => C.patch(ids, { opacity: v / 100 }, 'op')} /></Row></Section>
    {n.slot === 'amount' || n.slot === 'unit' ? <Section title="Sayı düzeni"><Seg label="Satır düzeni" value={s.data.singleLine ? 'one' : 'two'} onChange={v => update(q => { q.data.singleLine = v === 'one' })} items={[['two', 'İki satır'], ['one', 'Tek satır']]} /></Section> : null}
    {same ? <TypePanel key={ids.join()} ids={ids} n={n} /> : <p className="mut pad">Farklı türde öğeler seçili. Ortak ayarlar yukarıda.</p>}</>
}
function CanvasPanel() {
  const s = useStore(q => q.scene), g = s.guides
  return <><Section title="Yerleşim"><Row label="Uyum"><select aria-label="Yerleşim uyumu" value={s.reflow} onChange={e => update(q => { q.reflow = e.target.value as never })}><option value="auto">Yeniden akış (otomatik)</option><option value="fit">Sığdır (yan yana)</option><option value="stack">Alt alta diz</option><option value="cover">Doldur (kenarları kırpar)</option></select></Row>
    <Row label="Bant yüksekliği"><Slide label="Bant yüksekliği" value={bandHeight(s) || 0} min={24} max={Math.round(s.canvas.h * .35)} step={1} digits={0} unit="px" onChange={v => update(q => { q.band.height = v }, 'bh')} /></Row>{s.band.height !== null && <button type="button" className="link" onClick={() => update(q => { q.band.height = null })}>Otomatik yüksekliğe dön</button>}
    <Row label="XP / set"><Num label="Bir set kaç XP" digits={0} min={1} max={99999} value={s.data.xpPerSet} onChange={v => update(q => { q.data.xpPerSet = Math.round(v) })} /></Row></Section>
    <Section title="Rehberler"><Toggle on={g.show} onChange={v => update(q => { q.guides.show = v })}>Rehber alanını göster</Toggle><Toggle on={g.snap} onChange={v => update(q => { q.guides.snap = v })}>Kılavuza yakala</Toggle><Row label="Kenar payı"><Num label="Rehber kenar payı" unit="px" digits={0} min={0} max={500} value={g.margin} onChange={v => update(q => { q.guides.margin = v }, 'gm')} /></Row>
      {g.custom.map((c, i) => <Row key={i} label={c.axis === 'x' ? 'Dikey çizgi' : 'Yatay çizgi'}><Num label="Kılavuz konumu" unit="px" value={c.at} onChange={v => update(q => { q.guides.custom[i].at = v }, 'gc' + i)} /><Btn icon={I.close} label="Kılavuzu sil" onClick={() => update(q => { q.guides.custom.splice(i, 1) })} /></Row>)}
      <div className="inline"><button type="button" className="link" onClick={() => update(q => { q.guides.custom.push({ axis: 'x', at: Math.round(q.canvas.w / 2) }) })}>Dikey kılavuz ekle</button><button type="button" className="link" onClick={() => update(q => { q.guides.custom.push({ axis: 'y', at: Math.round(q.canvas.h / 2) }) })}>Yatay kılavuz ekle</button></div><p className="mut">Rehberler tasarım yardımcısıdır, sitenin kuralı değildir ve çıktıya girmez.</p></Section></>
}
export function Inspector() {
  const tab = useStore(s => s.tab), sel = useStore(s => s.selection), free = useStore(s => s.scene.profile === 'free')
  useEffect(() => { if (sel.length && get().tab === 'canvas') set({ tab: 'select' }) }, [sel])
  return <aside className="right" aria-label="Ayarlar"><Quick /><div className="tabs"><button type="button" className={tab === 'select' ? 'on' : ''} onClick={() => set({ tab: 'select' })}>Seçim</button><button type="button" className={tab === 'canvas' ? 'on' : ''} onClick={() => set({ tab: 'canvas' })}>Tuval</button><button type="button" className={tab === 'listing' ? 'on' : ''} onClick={() => set({ tab: 'listing' })}>İlan{free ? ' (kapalı)' : ''}</button></div><div className="scroll">{tab === 'select' ? <Selection /> : tab === 'canvas' ? <CanvasPanel /> : <Listing />}</div></aside>
}
