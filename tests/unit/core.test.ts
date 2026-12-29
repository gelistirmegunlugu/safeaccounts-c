import { describe, expect, it } from 'vitest'
import { formatXp, parseXp, setsFor } from '../../src/engine/xp'
import { diffRules, scanText, validateRules } from '../../src/rules/checks'
import { decompose, inv, mul, noise, trs } from '../../src/engine/math'
import rules from '../../itemsatis.rules.json'
const val = (s: string) => { const r = parseXp(s); return r.ok ? r.value : r.error }
describe('XP girişi', () => {
  it.each([['55000', 55000], ['55.000', 55000], ['55K XP', 55000], ['55k', 55000], ['55.000 XP', 55000], ['1', 1], ['500', 500], ['99900', 99900], ['99.999', 99999], ['99,9K', 99900]])('%s', (a, b) => expect(val(a)).toBe(b))
  it.each(['100000', '100K', '-5', '', 'abc', '12.34', '0', '5..000', '1e4'])('reddeder: %s', s => expect(typeof val(s)).toBe('string'))
  it('biçimler', () => { expect(formatXp(55000, 'short')).toBe('55K'); expect(formatXp(99999, 'short')).toBe('99.999'); expect(formatXp(99900, 'short')).toBe('99.900'); expect(formatXp(500, 'short')).toBe('500'); expect(formatXp(1000, 'dotted')).toBe('1.000'); expect(formatXp(55000, 'plain')).toBe('55000') })
  it('set kuralı yuvarlamaz', () => expect([1000, 8000, 55000, 99900, 99999, 1].map(v => setsFor(v, 100))).toEqual([10, 80, 550, 999, null, null]))
})
describe('metin taraması', () => {
  it('ürün sayılarını telefon sanmaz', () => { for (const t of ['55.000 XP', '7/24 OTOMATİK TESLİMAT', '550 adet', '550 KART SETİ', '99.999', '1000 set 100000 XP']) expect(scanText(t)).toEqual([]) })
  it('iletişimi bulur', () => { expect(scanText('0532 123 45 67')[0].kind).toBe('telefon'); expect(scanText('a@b.com')[0].kind).toBe('e-posta'); expect(scanText('discord.gg/abc').length).toBeGreaterThan(0); expect(scanText('https://www.itemsatis.com/x')).toEqual([]); expect(scanText('Arkadaş kodu 12345')[0].kind).toBe('steam') })
})
describe('kural dosyası', () => {
  it('geçerli dosyayı kabul eder', () => expect(validateRules(rules, rules)).toEqual([]))
  it('bozuk değerleri reddeder', () => { const b = structuredClone(rules); b.image.maxImagesPerListing = -1; b.checkedOn = '29.12.2026'; b.sources.form = 'http://kotu.site'; expect(validateRules(b, rules)).toHaveLength(3) })
  it('farkı gösterir', () => { const b = structuredClone(rules); b.image.maxImagesPerListing = 12; expect(diffRules(rules, b)).toEqual([{ path: 'image.maxImagesPerListing', from: '10', to: '12' }]) })
})
describe('dönüşüm', () => {
  it('çöz ve ters al', () => { const m = trs(10, 20, 30, 2), d = decompose(mul(inv(trs(5, 5, 10, 1.5)), mul(trs(5, 5, 10, 1.5), m))); expect(d.x).toBeCloseTo(10); expect(d.rotation).toBeCloseTo(30); expect(d.scale).toBeCloseTo(2) })
  it('gürültü sabit', () => expect(noise(1.3, 2.7, 5)).toBe(noise(1.3, 2.7, 5)))
})
