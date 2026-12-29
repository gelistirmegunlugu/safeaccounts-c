import type { Scene } from '../engine/types'
import type { GalleryItem, Rules } from '../state/store'
import { setText, setsFor, groupTr } from '../engine/xp'
export type Status = 'pass' | 'advice' | 'review' | 'error' | 'manual'
export interface Result { id: string; status: Status; message: string; detail?: string; nodeId?: string; source?: string }

const SAFE_HOST = /(^|\.)itemsatis\.com$/i
export type Hit = { kind: 'telefon' | 'e-posta' | 'bağlantı' | 'uygulama' | 'steam'; match: string }
/** 55.000, 7/24, 550 adet gibi ürün sayıları telefon sayılmaz. */
export function scanText(t: string): Hit[] {
  const out: Hit[] = [], s = t.normalize('NFC')
  for (const m of s.matchAll(/[\w.+-]+@[\w-]+\.[\w.]{2,}/g)) out.push({ kind: 'e-posta', match: m[0] })
  for (const m of s.matchAll(/(?:\+?9?0[\s().-]*)?5\d{2}[\s().-]*\d{3}[\s.-]*\d{2}[\s.-]*\d{2}(?!\d)/g)) if (m[0].replace(/\D/g, '').length >= 10) out.push({ kind: 'telefon', match: m[0].trim() })
  for (const m of s.matchAll(/(?:https?:\/\/)?((?:[a-z0-9-]+\.)+(?:com|net|org|gg|me|io|tr|co|ly|link|shop|store))(\/\S*)?/gi)) {
    const at = m.index ?? 0; if (s[at - 1] === '@' || SAFE_HOST.test(m[1])) continue
    out.push({ kind: /steamcommunity\.com/i.test(m[1]) ? 'steam' : 'bağlantı', match: m[0] })
  }
  for (const m of s.matchAll(/whats?\s?app|telegram|discord|instagram|\bdm\b(?=\s*(?:at|yaz|den))/gi)) out.push({ kind: 'uygulama', match: m[0] })
  for (const m of s.matchAll(/arkadaş(?:lık)?\s+kodu|friend\s+code|trade\s*(?:link|url|bağlantı)\S*|takas\s+(?:link|bağlantı)\S*/gi)) out.push({ kind: 'steam', match: m[0] })
  return out
}
const HYPE = /garanti|%\s*100|en\s+hızlı|saniye(?:de|ler)|anında|hemen\s+(?:seviye|level)|kesin/i
export function runChecks(scene: Scene, texts: { id: string; text: string }[], gallery: Pick<GalleryItem, 'kind' | 'w' | 'h' | 'name'>[], rules: Rules, format: string): Result[] {
  const out: Result[] = [], msg = (id: string) => rules.checks.find(c => c.id === id)?.message ?? id, src = (id: string) => (rules.sources as Record<string, string>)[rules.checks.find(c => c.id === id)?.source ?? '']
  const add = (id: string, status: Status, detail?: string, nodeId?: string, message = msg(id)) => out.push({ id, status, message, detail, nodeId, source: src(id) })
  const L = scene.listing, d = scene.data, max = rules.image.maxImagesPerListing
  rules.image.formatsShown.includes(format) ? add('format', 'pass', undefined, undefined, `Dosya türü uygun: ${format.split('/')[1].toUpperCase()}`) : add('format', 'error')
  gallery.length > max ? add('count', 'error', `Şu an ${gallery.length} görsel var.`) : add('count', 'pass', undefined, undefined, `Görsel adedi: ${gallery.length} / ${max}`)
  const R = rules.image.recommended
  scene.canvas.w === R.width && scene.canvas.h === R.height ? add('dimensions', 'pass', undefined, undefined, `Önerilen ölçü: ${R.width} × ${R.height} px`) : add('dimensions', 'advice', `Tuval ${scene.canvas.w} × ${scene.canvas.h} px. Bu bir öneri, engel değil.`)
  // XP – set tutarlılığı
  const auto = setsFor(d.xp, d.xpPerSet), shown = setText(scene), num = shown && /^\d+$/.test(shown) ? Number(shown) : null; let bad = false
  if (d.setCustom !== null && num !== null && num !== auto) { bad = true; add('amountMismatch', 'review', `Kapakta ${groupTr(d.xp)} XP ve ${shown} set yazıyor. ${d.xpPerSet} XP = 1 set kuralına göre ${auto ?? 'tam set çıkmıyor'}.`, 'setNumber') }
  if (d.amountCustom !== null) { bad = true; add('amountMismatch', 'review', `XP alanında özel yazı var: “${d.amountCustom}”.`, 'amount') }
  if (L.soldXp !== null && L.soldXp !== d.xp) { bad = true; add('amountMismatch', 'review', `Satılan ürün ${groupTr(L.soldXp)} XP, kapak ${groupTr(d.xp)} XP.`, 'amount') }
  if (L.soldSets !== null && num !== null && L.soldSets !== num) { bad = true; add('amountMismatch', 'review', `Satılan ürün ${L.soldSets} set, kapak ${num} set.`, 'setNumber') }
  const words = `${L.title}\n${L.description}`
  for (const m of words.matchAll(/(\d{1,3}(?:\.\d{3})+|\d+)\s*(K)?\s*XP/gi)) { const v = Number(m[1].replace(/\./g, '')) * (m[2] ? 1000 : 1); if (v !== d.xp && v !== d.xpPerSet) { bad = true; add('amountMismatch', 'review', `İlan metninde “${m[0]}” geçiyor, kapakta ${groupTr(d.xp)} XP var.`, 'amount') } }
  for (const m of words.matchAll(/(\d[\d.]*)\s*(?:kart\s+)?set/gi)) { const v = Number(m[1].replace(/\./g, '')); if (num !== null && v !== num && v !== 1) { bad = true; add('amountMismatch', 'review', `İlan metninde “${m[0]}” geçiyor, kapakta ${num} set var.`, 'setNumber') } }
  if (!bad) L.soldXp === null ? add('amountMismatch', 'manual', 'Kapak kendi içinde tutarlı. Satılan ürünün XP ve set bilgisini girersen karşılaştırılır.') : add('amountMismatch', 'pass', undefined, undefined, 'Kapaktaki XP ve set, girdiğin ürünle eşleşiyor.')
  // Teslimat
  const autoWord = texts.find(t => /otomat/i.test(t.text)); const autoDesc = /otomatik\s+teslim/i.test(words)
  if (L.deliveryType === 'manuel' && (autoWord || autoDesc)) add('deliveryMismatch', 'review', 'Teslimat biçimi Manuel seçili ama otomatik teslimat yazıyor. Metni “HIZLI TESLİMAT” gibi gerçek hizmete uygun bir ifadeyle değiştirebilirsin.', autoWord?.id)
  else add('deliveryMismatch', autoWord ? 'manual' : 'pass', autoWord ? '7/24 otomatik teslimatın gerçekten verildiğini doğrula.' : undefined, autoWord?.id, autoWord ? undefined : 'Kapakta otomatik teslimat iddiası yok.')
  if (L.service !== 'seviye' && texts.some(t => /seviyeni|level/i.test(t.text.toLocaleLowerCase('tr-TR')))) add('deliveryMismatch', 'review', `Ürün türü “${L.service === 'kart' ? 'Kart teslimatı' : 'Kod teslimatı'}” ama kapak seviye yükseltme vaat ediyor. Rozet işleme adımını açıklamada ayır.`, texts.find(t => /seviyeni/i.test(t.text.toLocaleLowerCase('tr-TR')))?.id, 'Ürün türü ile kapak anlatımını karşılaştır.')
  // İletişim
  let hit = false
  for (const t of [...texts, { id: '', text: L.title }, { id: '', text: L.description }]) for (const h of scanText(t.text)) { hit = true; add('contactOrRedirect', 'review', h.kind === 'steam' ? `“${h.match}” geçiyor. Kesin ihlal değil, elle incele.` : `Olası ${h.kind}: “${h.match}”${t.id ? '' : ' (ilan metni)'}`, t.id || undefined) }
  if (!hit) add('contactOrRedirect', 'pass', undefined, undefined, 'Düzenlenebilir metinlerde iletişim veya yönlendirme bulunmadı.')
  const h = L.title.match(HYPE); L.title && !h ? add('misleadingTitle', 'pass', undefined, undefined, 'Başlıkta bilinen abartılı vaat kalıbı yok.') : add('misleadingTitle', h ? 'review' : 'manual', h ? `Başlıkta “${h[0]}” geçiyor.` : 'İlan başlığı girilmedi.')
  const img = Object.values(scene.nodes).find(n => n.visible && n.p.assetId && !n.p.assetId.startsWith('builtin:'))
  add('rights', 'manual', img || gallery.some(g => g.kind === 'image') ? 'Yüklenen görsellerin içindeki yazı ve QR okunamaz. Elle kontrol et.' : 'Steam adı ve logosu için kullanım hakkını sen değerlendirmelisin.', img?.id)
  add('duplicate', 'manual'); return out
}
/** Yerel güncelleme dosyasını şema ve değer bakımından doğrular. */
export function validateRules(v: unknown, base: Rules): string[] {
  const e: string[] = [], r = v as Rules
  if (!r || typeof r !== 'object') return ['Dosya bir JSON nesnesi değil.']
  if (r.schemaVersion !== base.schemaVersion) e.push(`schemaVersion ${base.schemaVersion} olmalı.`)
  if (r.id !== base.id) e.push(`Profil kimliği “${base.id}” olmalı.`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.checkedOn ?? '') || isNaN(Date.parse(r.checkedOn))) e.push('checkedOn YYYY-AA-GG biçiminde olmalı.')
  else if (Date.parse(r.checkedOn) > Date.now() + 864e5) e.push('Kontrol tarihi gelecekte olamaz.')
  const im = r.image, pos = (n: unknown) => Number.isInteger(n) && (n as number) > 0
  if (!im) e.push('image bölümü eksik.')
  else {
    if (!pos(im.recommended?.width) || !pos(im.recommended?.height)) e.push('Önerilen genişlik ve yükseklik pozitif tam sayı olmalı.')
    if (!Array.isArray(im.formatsShown) || !im.formatsShown.length || !im.formatsShown.every(f => /^image\/(jpeg|png|webp)$/.test(f))) e.push('formatsShown geçerli görsel türleri içermeli.')
    if (!pos(im.maxImagesPerListing)) e.push('maxImagesPerListing pozitif tam sayı olmalı.')
    for (const k of ['minWidth', 'minHeight', 'maxWidth', 'maxHeight', 'maxBytes'] as const) if (im[k] !== null && !pos(im[k])) e.push(`${k} null ya da pozitif tam sayı olmalı.`)
  }
  const S = r.scope
  if (!S || JSON.stringify(S.selection) !== JSON.stringify(base.scope.selection)) e.push(`Kategori “${base.scope.selection.join(' → ')}” ile eşleşmeli.`)
  if (!S || !base.scope.deliveryTypesChecked.every(t => S.deliveryTypesChecked?.includes(t))) e.push(`Teslimat tipleri eksik: ${base.scope.deliveryTypesChecked.join(', ')}.`)
  if (!Array.isArray(r.checks) || !base.checks.every(c => r.checks.some(x => x.id === c.id && typeof x.message === 'string'))) e.push('checks listesinde eksik denetim var.')
  if (!r.sources || !Object.values(r.sources).every(u => /^https:\/\/(?:[\w-]+\.)*itemsatis\.com\//.test(String(u)))) e.push('Kaynak bağlantıları https itemsatis.com adresleri olmalı.')
  if (!r.profiles?.itemsatis || !r.profiles?.free || !r.listingOnly) e.push('profiles veya listingOnly bölümü eksik.')
  return e
}
export function diffRules(a: unknown, b: unknown, path = ''): { path: string; from: string; to: string }[] {
  if (JSON.stringify(a) === JSON.stringify(b)) return []
  if (a && b && typeof a === 'object' && typeof b === 'object') return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap(k => diffRules((a as never)[k], (b as never)[k], path ? `${path}.${k}` : k))
  return [{ path, from: JSON.stringify(a) ?? '—', to: JSON.stringify(b) ?? '—' }]
}
