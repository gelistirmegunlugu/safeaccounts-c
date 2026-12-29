import type { Scene, XpFormat } from './types'
export const XP_MIN = 1, XP_MAX = 99999
export type XpResult = { ok: true; value: number } | { ok: false; error: string }

/** 55000, 55.000, 55 000, 55K, 55K XP → 55000. Hatalı girişte değer kırpılmaz, neyin yanlış olduğu söylenir. */
export function parseXp(input: string): XpResult {
  const s = input.normalize('NFC').trim().toLocaleUpperCase('tr-TR').replace(/\s*XP$/, '').trim()
  if (!s) return { ok: false, error: 'XP değeri boş. 1 ile 99.999 arasında bir tam sayı yaz.' }
  if (/^[-−–]/.test(s)) return { ok: false, error: 'XP negatif olamaz. En az 1 yaz.' }
  let v: number
  const k = s.match(/^(\d+)(?:[.,](\d{1,3}))?\s*K$/)
  if (k) { v = Math.round(Number(`${k[1]}.${k[2] ?? 0}`) * 1000) }
  else if (/^\d+$/.test(s)) v = Number(s)
  else if (/^\d{1,3}([.,  ]\d{3})+$/.test(s)) v = Number(s.replace(/\D/g, ''))
  else if (/^\d+[.,]\d+$/.test(s)) return { ok: false, error: 'Ondalıklı ya da hatalı ayırıcı. Binlik için 55.000 biçimini kullan.' }
  else return { ok: false, error: `“${input.trim()}” anlaşılamadı. Örnek: 55000, 55.000 veya 55K.` }
  if (v < XP_MIN) return { ok: false, error: 'XP en az 1 olmalı.' }
  if (v > XP_MAX) return { ok: false, error: `${groupTr(v)} beş basamağı aşıyor. En fazla 99.999 yazabilirsin.` }
  return { ok: true, value: v }
}
export const groupTr = (v: number) => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
export function formatXp(v: number, f: XpFormat) {
  if (f === 'plain') return String(v)
  if (f === 'short' && v >= 1000 && v % 1000 === 0) return v / 1000 + 'K'
  return groupTr(v)
}
/** Tam set çıkmıyorsa null. Yuvarlama yapılmaz. */
export const setsFor = (xp: number, per: number): number | null => per > 0 && xp % per === 0 ? xp / per : null
export const amountText = (s: Scene) => s.data.amountCustom ?? formatXp(s.data.xp, s.data.format)
export const setText = (s: Scene): string | null => {
  if (s.data.setCustom !== null) return s.data.setCustom.trim() || null
  const n = setsFor(s.data.xp, s.data.xpPerSet); return n === null ? null : String(n)
}
