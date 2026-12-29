import { BASE as J } from './layout'
import type { NodeType, Props, Scene, SceneNode, Slot } from './types'
export const SCENE_VERSION = 1
type Opt = Partial<Omit<SceneNode, 'p' | 'type' | 'id'>>
export const mk = (id: string, name: string, type: NodeType, p: Props, o: Opt = {}): SceneNode => ({ id, name, type, x: 0, y: 0, rotation: 0, scale: 1, opacity: 1, visible: true, locked: false, p, ...o })
/** SVG yolundaki bütün x,y çiftlerinin sınırı. H/V kullanılmayan yollar içindir. */
export function pathBox(d: string) {
  const n = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number), xs = n.filter((_, i) => i % 2 === 0), ys = n.filter((_, i) => i % 2 === 1)
  const x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}
export const STRIPE_STOPS = () => J.productGroup.stripeGradient.map((color, i, a) => ({ at: i / (a.length - 1), color }))
const mid = (b: number[]) => ({ x: b[0] + b[2] / 2, y: b[1] + b[3] / 2 })
/** Başlık satırları ve ayrı katman olarak duran fırça zeminleri. */
export const LINES = [
  { text: 'steamText', brush: 'brush-steam', label: 'STEAM', also: ['steamIcon'] },
  { text: 'levelText', brush: 'brush-level', label: 'SEVİYENİ', also: [] as string[] },
  { text: 'raiseText', brush: 'brush', label: 'YÜKSELT!', also: [] as string[] },
] as const
export function lineBrush(id: string, color: string): SceneNode {
  const H = J.headline, slot = { slot: 'headline' as Slot }, p = { color, roughness: 1 }
  if (id === 'brush-steam') return mk(id, 'STEAM fırçası', 'brush', { ...p, w: 610, h: 172, lean: -16, seed: 29 }, { x: 330, y: 135, rotation: -1.2, ...slot })
  if (id === 'brush-level') return mk(id, 'SEVİYENİ fırçası', 'brush', { ...p, w: 624, h: 206, lean: -20, seed: 47 }, { x: 330, y: 303, rotation: H.middleAngleDeg, ...slot })
  return mk('brush', 'Kırmızı fırça', 'brush', { ...p, w: H.brushBox.width, h: H.brushBox.height, lean: H.brushBox.lean, seed: 11 }, { x: H.brushBox.center[0], y: H.brushBox.center[1], rotation: H.brushAngleDeg, ...slot })
}
export function createYellowScene(): Scene {
  const nodes: Record<string, SceneNode> = {}, add = (n: SceneNode) => { nodes[n.id] = n; return n.id }
  const B = J.contentBoxesXYWH, H = J.headline, G = J.productGroup, [px, py] = G.pivotInFoil, hl: { slot: Slot } = { slot: 'headline' }
  const root: string[] = []
  root.push(add(mk('background', 'Zemin', 'background', { fill: 'solid', color: J.background.color, angle: 90, cx: .5, cy: .5, stops: [{ at: 0, color: J.background.color }, { at: 1, color: '#FFB800' }] }, { locked: true })))
  root.push(add(mk('pattern', 'Tram noktaları', 'pattern', { kind: 'halftone', color: J.background.halftone, cx: J.background.halftoneCenter[0], cy: J.background.halftoneCenter[1], density: 1, dot: 1, arms: 24, reach: 1.24, stretch: .56, fade: .3, angle: 0, seed: 7 }, { opacity: J.background.halftoneOpacity, slot: 'product' })))
  root.push(add(mk('steamIcon', 'Steam simgesi', 'logo', { logo: 'steam-disc', color: H.outline, w: B.steamIcon[2], h: B.steamIcon[3] }, { ...mid(B.steamIcon), ...hl })))
  root.push(add(mk('steamText', 'STEAM yazısı', 'text', { text: H.top, font: H.fonts.steam, weight: 900, fit: 'box', w: B.steamText[2], h: B.steamText[3], spacing: H.spacing.steam, slant: H.slant.steam, color: H.outline, align: 'center' }, { ...mid(B.steamText), ...hl })))
  root.push(add(mk('levelText', 'SEVİYENİ yazısı', 'text', { text: H.middle, font: H.fonts.level, fit: 'box', w: H.levelBox.width, h: H.levelBox.height, spacing: H.spacing.level, slant: H.slant.level, color: H.outline, align: 'center' }, { x: H.levelBox.center[0], y: H.levelBox.center[1], rotation: H.middleAngleDeg, ...hl })))
  root.push(add(mk('brush', 'Kırmızı fırça', 'brush', { color: H.brushColor, w: H.brushBox.width, h: H.brushBox.height, lean: H.brushBox.lean, seed: 11, roughness: 1 }, { x: H.brushBox.center[0], y: H.brushBox.center[1], rotation: H.brushAngleDeg, ...hl })))
  root.push(add(mk('raiseText', 'YÜKSELT! yazısı', 'text', { text: H.bottom, font: H.fonts.raise, fit: 'box', w: H.raiseBox.width, h: H.raiseBox.height, spacing: H.spacing.raise, slant: H.slant.raise, color: H.light, align: 'center' }, { x: H.raiseBox.center[0], y: H.raiseBox.center[1], rotation: H.bottomAngleDeg, ...hl })))
  // Dikkat çizgileri
  for (const [side, name] of [['left', 'Sol dikkat çizgileri'], ['right', 'Sağ dikkat çizgileri']] as const) {
    const kids = J.accents[side].map(([a, b], i) => {
      const dx = b[0] - a[0], dy = b[1] - a[1]
      return add(mk(`accent-${side}-${i + 1}`, `Çizgi ${i + 1}`, 'drop', { w: Math.hypot(dx, dy), r0: a[2], r1: b[2], color: J.accents.color }, { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, rotation: Math.atan2(dy, dx) * 180 / Math.PI }))
    })
    root.push(add(mk(`accents-${side}`, name, 'group', {}, { children: kids, slot: 'product' })))
  }
  // Ürün: çocuk koordinatları folyo pikseli − pivot
  const S = J.productShadow
  const shadow = add(mk('shadow', 'Paket gölgesi', 'shadow', { color: S.color, dx: S.dx, dy: S.dy, blur: S.blur, contact: S.contact }, { opacity: S.opacity }))
  const cards = G.cards.backToFront.map(c => {
    const card = add(mk(`card-${c.id}`, c.name, 'card', { assetId: 'builtin:card', w: G.cards.size[0], h: G.cards.size[1], tint: c.tint, frameTint: c.tint, brightness: c.tint ? 1 : 1.25, contrast: 1, interior: G.cards.interiorRoundedRectXYWHR }))
    const kids = [card]
    if (c.id === 'black') kids.push(add(mk('cardLogo', 'Kart logosu', 'logo', { logo: 'steam-arm', color: '#FFFFFF', gloss: .5, w: G.cards.logoDiameter, h: G.cards.logoDiameter }, { x: G.cards.logoCenterOnFrontCard[0] - G.cards.size[0] / 2, y: G.cards.logoCenterOnFrontCard[1] - G.cards.size[1] / 2 })))
    return add(mk(`cardGroup-${c.id}`, c.name, 'group', {}, { children: kids, x: c.center[0] - px, y: c.center[1] - py, rotation: c.angleDeg, scale: c.width / G.cards.size[0] }))
  })
  const cardsG = add(mk('cards', 'Kartlar', 'group', { path: G.cards.clipPath, ox: px, oy: py }, { children: cards }))
  const [fw, fh] = G.foil.size, foilAt = { x: fw / 2 - px, y: fh / 2 - py }
  const part = (id: string, name: string, part: 'body' | 'top' | 'bottom') => add(mk(id, name, 'foilPart', { part, assetId: 'builtin:foil', w: fw, h: fh, maskPath: G.foil.bodyMaskPath, feather: G.foil.featherPx, tint: null, brightness: 1, contrast: 1 }, foilAt))
  const foil = add(mk('foil', 'Folyo ambalaj', 'group', {}, { children: [part('foil-bottom', 'Alt pres kenarı', 'bottom'), part('foil-body', 'Paket gövdesi', 'body'), part('foil-top', 'Gümüş yırtık', 'top')] }))
  const stripes = add(mk('stripes', 'Altın şeritler', 'group', {}, {
    children: G.graphics.map(g => { const b = pathBox(g.path), cx = b.x + b.w / 2, cy = b.y + b.h / 2; return add(mk(`stripe-${g.id}`, g.name, 'stripe', { path: g.path, ox: cx, oy: cy, w: b.w, h: b.h, stops: STRIPE_STOPS(), angle: -38, thickness: 0, reflect: .9 }, { x: cx - px, y: cy - py })) }),
  }))
  const A = G.amount, U = G.unit
  const amount = add(mk('amount', 'XP sayısı', 'text', { bind: 'amount', font: 'auto', candidates: A.candidates, fit: 'box', w: A.boxXYWH[2], h: A.boxXYWH[3], color: A.color, align: 'center' }, { x: A.boxXYWH[0] + A.boxXYWH[2] / 2 - px, y: A.boxXYWH[1] + A.boxXYWH[3] / 2 - py, rotation: A.angleDeg, slot: 'amount' }))
  const unit = add(mk('unit', 'XP birimi', 'text', { bind: 'unit', font: U.font, spacing: U.spacing, slant: U.slant, fit: 'box', w: U.boxXYWH[2], h: U.boxXYWH[3], color: U.color, align: 'center' }, { x: U.boxXYWH[0] + U.boxXYWH[2] / 2 - px, y: U.boxXYWH[1] + U.boxXYWH[3] / 2 - py, rotation: U.angleDeg, slot: 'unit' }))
  const sheen = add(mk('sheen', 'Yüzey yansıması', 'sheen', { w: fw, h: fh }, { opacity: .16, ...foilAt }))
  const glints = add(mk('glints', 'Parıltılar', 'group', {}, { children: G.glintsXYRadius.map(([x, y, r], i) => add(mk(`glint-${i + 1}`, `Parıltı ${i + 1}`, 'glint', { radius: r, w: r * 2, h: r * 2, rays: 12, color: '#FFE9B8', intensity: 1, seed: 3 + i * 4 }, { x: x - px, y: y - py, rotation: -G.clockwiseDegrees }))) }))
  root.push(add(mk('product', 'Kart paketi', 'group', {}, { children: [shadow, cardsG, foil, stripes, amount, unit, sheen, glints], x: G.pivotInCanvas[0], y: G.pivotInCanvas[1], rotation: G.clockwiseDegrees, scale: G.scale, slot: 'product' })))
  // Bant
  const T = J.band, fs = { font: T.font, spacing: T.spacing, fit: 'size' as const, size: T.fontSize, color: T.color, align: 'left' as const }
  root.push(add(mk('band', 'Bilgi bandı', 'group', {}, { slot: 'band', children: [
    add(mk('bandBg', 'Bant zemini', 'shape', { shape: 'rect', color: T.background, w: J.canvas.width, h: J.canvas.bandHeight }, { slot: 'bandBg' })),
    add(mk('setNumber', 'Set sayısı', 'text', { ...fs, bind: 'setCount' }, { slot: 'setNumber' })),
    add(mk('setLabel', 'KART SETİ yazısı', 'text', { ...fs, bind: 'setLabel' }, { slot: 'setLabel' })),
    add(mk('separator', 'Ayırıcı', 'shape', { shape: 'rect', color: T.color, w: B.separator[2], h: B.separator[3] }, { slot: 'separator' })),
    add(mk('bolt', 'Şimşek', 'shape', { shape: 'bolt', color: T.boltColor, w: B.bolt[2], h: B.bolt[3] }, { slot: 'bolt' })),
    add(mk('delivery', 'Teslimat yazısı', 'text', { ...fs, bind: 'delivery' }, { slot: 'delivery' })),
  ] })))
  return {
    version: SCENE_VERSION, canvas: { w: J.canvas.width, h: J.canvas.height }, lockAspect: true, profile: 'itemsatis',
    band: { dock: J.canvas.bandDock as 'bottom', height: null }, reflow: 'auto',
    data: { xp: A.raw, format: 'short', singleLine: false, amountCustom: null, unitText: U.text, xpPerSet: J.defaults.xpPerSet, setCustom: null, setLabel: T.labels.set, delivery: J.defaults.deliveryLabel },
    root, nodes, fonts: [], guides: { show: false, margin: 30, snap: true, custom: [] },
    listing: { title: '', description: '', deliveryType: 'otomatik', service: 'seviye', soldXp: null, soldSets: null },
  }
}
