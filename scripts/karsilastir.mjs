// Teslim ve karşılaştırma görsellerini uygulamanın kendi dışa aktarımıyla üretir. Önce `npm run dev`.
import { chromium } from '@playwright/test'
import fs from 'node:fs'
const enter = async () => { const f = p.locator('.gate input[type=password]'); await f.first().waitFor(); for (const i of await f.all()) await i.fill('karsilastirma-1'); await p.locator('.gate .pri').click(); await p.getByTestId('stage').waitFor() }
let FP; const out = 'docs/karsilastirma/', b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1440, height: 900 } })
await p.goto(process.env.URL ?? 'http://127.0.0.1:5273'); await enter(); await p.waitForTimeout(500)
const shot = async (name, o = {}) => { const s = await p.evaluate(async o => { const S = window.SA, C = S.commands; S.store.set({ scene: S.createYellowScene() }); if (o.size) C.resize(...o.size); if (o.pack != null) C.applyPack(C.PACKS[o.pack]); if (o.scheme) C.applyScheme(S.schemes.SCHEMES.find(k => k.id === o.scheme)); for (const l of o.lines ?? []) C.setLineBg(l, true); if (o.off) { C.setLineBg('raiseText', false); C.setBandBg(false) } if (o.dock) C.setDock(o.dock); S.store.update(d => { Object.assign(d.data, o.data ?? {}); if (o.bare) for (const n of Object.values(d.nodes)) if (n.type === 'text' || n.type === 'path' || /logo|steam|bolt|separator/i.test(n.id)) n.visible = false }); const r = await S.exportScene(S.store.get().scene, { type: 'image/png', quality: 1 }); return r.canvas.toDataURL('image/png').split(',')[1] }, o); fs.writeFileSync(out + name + '.png', Buffer.from(s, 'base64')) }
const D = { format: 'dotted' }
for (const [n, d] of [['55K', {}], ['55.000', D]]) for (const size of [[1110, 750], [1000, 640]]) await shot(`cikti-${n}-${size.join('x')}`, { data: d, size })
await shot('cikti-1000-1110x750', { data: { xp: 1000, format: 'plain' } })
for (const [i, n] of ['siyah', 'kirmizi', 'kobalt', 'gumus', 'mor'].entries()) await shot('paket-' + n, { pack: i })
const ids = await p.evaluate(() => window.SA.schemes.SCHEMES.map(k => [k.id, k.name]))
for (const [id] of ids) await shot('renk-' + id, { scheme: id })
await shot('zemin-hepsi', { lines: ['steamText', 'levelText'] }); await shot('zemin-yok', { off: true }); await shot('zemin-gece', { scheme: 'gece', lines: ['steamText', 'levelText'] })
await shot('yazi-ve-logo-gizli', { bare: true })
await p.setViewportSize({ width: 1500, height: 900 })
const u = f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64')
const q0 = await b.newPage(); const sheet = async (name, w, html) => { const p = html.includes('data:image') ? q0 : FP; await p.setViewportSize({ width: w, height: 400 }); await p.evaluate(h => { document.body.innerHTML = '<div id=q style="background:#fff;color:#111;font:600 18px system-ui;padding:20px;display:inline-block">' + h + '</div>'; document.documentElement.style.overflow = document.body.style.overflow = 'visible'; document.body.style.height = 'auto' }, html); await p.evaluate(() => Promise.all([...document.images].map(i => i.decode()))); await p.locator('#q').screenshot({ path: out + name + '.png' }) }
const fig = (t, f, w) => `<figure style="margin:0"><figcaption style="margin-bottom:8px">${t}</figcaption><img src="${u(f)}" width=${w}></figure>`, row = h => `<div style="display:flex;gap:20px;align-items:flex-start">${h}</div>`
for (const [r, n] of [['55K', '55K'], ['55000', '55.000'], ['1000', '1000']]) await sheet('yan-yana-' + n, 1900, row(fig('Referans', `references/yellow-${r}.png`, 780) + fig('Uygulama çıktısı (1110×750 PNG)', `${out}cikti-${n}-1110x750.png`, 780) + fig('250 px', `${out}cikti-${n}-1110x750.png`, 250)))
await sheet('renk-kombinasyonlari', 1900, `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:20px">${ids.map(([i, n]) => fig(n, `${out}renk-${i}.png`, 445)).join('')}</div>`)
await sheet('yazi-zeminleri', 1900, row(fig('Hepsi açık', `${out}zemin-hepsi.png`, 600) + fig('Hepsi kapalı', `${out}zemin-yok.png`, 600) + fig('Gece altını, hepsi açık', `${out}zemin-gece.png`, 600)))
await sheet('paket-renkleri', 1900, row(['siyah', 'kirmizi', 'kobalt', 'gumus', 'mor'].map(n => fig(n, `${out}paket-${n}.png`, 345)).join('')))
await p.goto(p.url()); await enter(); const fam = await p.evaluate(() => [...new Set([...document.fonts].map(f => f.family.replace(/"/g, '')))])
FP = p; await sheet('font-ornekleri', 1700, fam.map(f => `<div style="font:12px system-ui;margin-top:8px">${f}</div><div style="font:34px '${f}';white-space:nowrap">İı Iİ ğĞ üÜ şŞ çÇ öÖ&nbsp; SEVİYENİ&nbsp; YÜKSELT!&nbsp; 7/24 OTOMATİK TESLİMAT&nbsp; 55.000</div>`).join(''))
await b.close()
