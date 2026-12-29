import { hexToRgb, mixHex } from './math'
import type { Stop } from './types'
/** Bir ana renkten metalik şerit gradyanı kurar. */
export const metal = (hex: string): Stop[] => { const c = hexToRgb(hex), f = (k: number, w: number) => '#' + c.map(v => Math.round(v * k + (255 - v * k) * w).toString(16).padStart(2, '0')).join('').toUpperCase(); return [f(.55, 0), f(.9, 0), f(1, .08), f(1, .5), f(.95, 0), f(.75, 0), f(1, .1), f(.7, 0)].map((color, i) => ({ at: i / 7, color })) }
const lum = (h: string) => { const [r, g, b] = [...hexToRgb(h)].map(v => { const c = v / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4 }); return .2126 * r + .7152 * g + .0722 * b }
/** WCAG karşıtlık oranı, 1–21. */
export const contrast = (a: string, b: string) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05) }
/** Zeminde okunan ilk aday; hiçbiri okunmuyorsa siyah veya beyaz. */
export const readable = (on: string, wish: (string | undefined)[], min = 3) => wish.find((c): c is string => !!c && contrast(c, on) >= min) ?? (contrast('#000000', on) >= contrast('#FFFFFF', on) ? '#000000' : '#FFFFFF')
export interface Scheme { id: string; name: string; bg: string; dots: string; ink: string; brush: string; onBrush: string; pack: string | null; stripes: string | null; amount: string; unit: string; band: string; onBand: string; bolt: string; shadow?: string }
export const SCHEMES: Scheme[] = [
  { id: 'sari', name: 'Klasik sarı', bg: '#FFE203', dots: '#F28C00', ink: '#000000', brush: '#CC0303', onBrush: '#FFFFFF', pack: null, stripes: null, amount: '#FFE600', unit: '#FFFFFF', band: '#000000', onBand: '#FFFFFF', bolt: '#FFE203', shadow: '#C46A00' },
  { id: 'kirmizi', name: 'Kırmızı ateş', bg: '#E00A17', dots: '#8C000A', ink: '#FFFFFF', brush: '#FFE203', onBrush: '#000000', pack: null, stripes: null, amount: '#FFE600', unit: '#FFFFFF', band: '#000000', onBand: '#FFFFFF', bolt: '#FFE203' },
  { id: 'kobalt', name: 'Kobalt', bg: '#1557FF', dots: '#0A2A9E', ink: '#FFFFFF', brush: '#FFE203', onBrush: '#000000', pack: null, stripes: null, amount: '#FFE600', unit: '#FFFFFF', band: '#050F33', onBand: '#FFFFFF', bolt: '#FFE203' },
  { id: 'gece', name: 'Gece altını', bg: '#15161A', dots: '#C98A00', ink: '#FFFFFF', brush: '#FFC21A', onBrush: '#000000', pack: '#C8102E', stripes: null, amount: '#FFE600', unit: '#FFFFFF', band: '#FFC21A', onBand: '#000000', bolt: '#C8102E' },
  { id: 'mor', name: 'Mor neon', bg: '#6A1BE0', dots: '#32087A', ink: '#FFFFFF', brush: '#FF2E9A', onBrush: '#FFFFFF', pack: null, stripes: '#FF2E9A', amount: '#FFE600', unit: '#FFFFFF', band: '#19043D', onBand: '#FFFFFF', bolt: '#FFE600' },
  { id: 'turuncu', name: 'Turuncu enerji', bg: '#FF7A00', dots: '#B53C00', ink: '#000000', brush: '#000000', onBrush: '#FFE600', pack: '#1746D1', stripes: '#FFB000', amount: '#FFE600', unit: '#FFFFFF', band: '#000000', onBand: '#FFFFFF', bolt: '#FF7A00' },
  { id: 'yesil', name: 'Neon yeşil', bg: '#19D45B', dots: '#067A35', ink: '#00150A', brush: '#00150A', onBrush: '#FFFFFF', pack: null, stripes: '#22E06A', amount: '#5CFF94', unit: '#FFFFFF', band: '#00150A', onBand: '#FFFFFF', bolt: '#5CFF94' },
  { id: 'buz', name: 'Buz beyazı', bg: '#F2F6FC', dots: '#7FA6EA', ink: '#0A1A3F', brush: '#1557FF', onBrush: '#FFFFFF', pack: '#1746D1', stripes: '#BFD2F2', amount: '#FFE600', unit: '#FFFFFF', band: '#0A1A3F', onBand: '#FFFFFF', bolt: '#FFE600' },
  { id: 'turkuaz', name: 'Turkuaz', bg: '#00C9D6', dots: '#00717F', ink: '#041E26', brush: '#E3123F', onBrush: '#FFFFFF', pack: null, stripes: '#12DDEB', amount: '#FFE600', unit: '#FFFFFF', band: '#041E26', onBand: '#FFFFFF', bolt: '#12DDEB' },
  { id: 'pembe', name: 'Şeker pembe', bg: '#FF5FAE', dots: '#B90D6B', ink: '#1C0414', brush: '#6D28D9', onBrush: '#FFFFFF', pack: '#6D28D9', stripes: '#FF9BD0', amount: '#FFE600', unit: '#FFFFFF', band: '#1C0414', onBand: '#FFFFFF', bolt: '#FF5FAE' },
]
export const shadowOf = (s: Scheme) => s.shadow ?? mixHex(s.bg, '#000000', .62)
