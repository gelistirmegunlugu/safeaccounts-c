import type { Scene } from './types'
import { getAsset } from './assets'
export interface FontInfo { family: string; label: string; weights: { w: number; file: string }[]; license: string; custom?: boolean }
const f = (family: string, label: string, weights: [number, string][], license = 'SIL OFL 1.1'): FontInfo => ({ family, label, weights: weights.map(([w, file]) => ({ w, file })), license })
export const FONTS: FontInfo[] = [
  f('SA Vurgu', 'SA Vurgu (yuvarlak noktalı Anton)', [[400, 'sa-vurgu']], 'SIL OFL 1.1 • Anton türevi'),
  f('SA Grotesk 75', 'SA Grotesk Dar', [[900, 'sa-grotesk-75']], 'SIL OFL 1.1 • Mona Sans türevi'),
  f('SA Grotesk 88', 'SA Grotesk Orta', [[900, 'sa-grotesk-88']], 'SIL OFL 1.1 • Mona Sans türevi'),
  f('SA Grotesk 100', 'SA Grotesk Geniş', [[900, 'sa-grotesk-100']], 'SIL OFL 1.1 • Mona Sans türevi'),
  f('Anton', 'Anton', [[400, 'anton']]),
  f('Barlow Condensed', 'Barlow Condensed', [[600, 'barlow-condensed-600'], [800, 'barlow-condensed-800']]),
  f('Oswald', 'Oswald', [[700, 'oswald-700']]),
  f('Archivo Black', 'Archivo Black', [[400, 'archivo-black']]),
  f('Fira Sans Condensed', 'Fira Sans Condensed', [[700, 'fira-sans-condensed-700'], [900, 'fira-sans-condensed-900']]),
  f('Sofia Sans Extra Condensed', 'Sofia Sans Extra Condensed', [[900, 'sofia-sans-extra-condensed-900']]),
]
export const FONT_SAMPLE = 'İı Iİ ğĞ üÜ şŞ çÇ öÖ'
let version = 0
export const fontVersion = () => version
const loaded = new Set<string>()
let base: Promise<void> | null = null
export function loadBuiltInFonts(): Promise<void> {
  return base ??= (async () => {
    await Promise.all(FONTS.flatMap(i => i.weights.map(async w => {
      const face = new FontFace(i.family, `url(${import.meta.env.BASE_URL}fonts/${w.file}.woff2)`, { weight: String(w.w) })
      document.fonts.add(await face.load())
    })))
    await document.fonts.ready; version++
  })()
}
export async function loadCustomFonts(scene: Scene) {
  for (const c of scene.fonts) {
    if (loaded.has(c.family + c.assetId)) continue
    const a = await getAsset(c.assetId); if (!a) continue
    const face = await new FontFace(c.family, await a.blob.arrayBuffer()).load()
    document.fonts.add(face); loaded.add(c.family + c.assetId); version++
  }
  await document.fonts.ready
}
export const weightsOf = (family: string) => FONTS.find(x => x.family === family)?.weights.map(w => w.w) ?? [400]
export const cssFont = (family: string, weight: number | undefined, size: number) => {
  const ws = weightsOf(family), w = weight && ws.includes(weight) ? weight : ws[ws.length - 1]
  return `${w} ${size}px "${family}"`
}
