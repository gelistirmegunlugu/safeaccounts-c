import base from '../../layout.json'
import ref from '../../reference-layout.json'
import type { Scene, SceneNode } from './types'
import { amountText, setText } from './xp'
import { layoutText } from './text'
export interface Frame { x: number; y: number; s: number; w?: number; h?: number; sizeMul?: number; hidden?: boolean }
export const BASE = base, REF = ref
export const BASE_W = base.canvas.width, BASE_H = base.canvas.height, BASE_BAND = base.canvas.bandHeight
/** Taban koordinatlarda görünür mürekkep bölgeleri. */
const HEAD = { x0: 9, y0: 61, x1: 644, y1: 619 }, PROD = { x0: 646, y0: 27, x1: 1068, y1: 614 }
export const defaultBand = (w: number, h: number) => Math.round(Math.min(h * BASE_BAND / BASE_H, w * BASE_BAND / BASE_W * 1.12))
export function resolveText(s: Scene, n: SceneNode): string {
  const d = s.data
  switch (n.p.bind) {
    case 'unit': return d.unitText
    case 'setCount': return setText(s) ?? ''
    case 'setLabel': return d.setLabel
    case 'delivery': return d.delivery
    default: return n.p.text ?? ''
  }
}
export function bandHeight(s: Scene) { return s.band.dock === 'hidden' ? 0 : s.band.height ?? defaultBand(s.canvas.w, s.canvas.h) }
export interface Regions { head: Frame; prod: Frame; band: Frame & { h: number; w: number }; free: Frame; mode: string }

/** Yalnızca başlangıç kayıtlarından hesaplar. Önceki sonucu hiçbir zaman girdi olarak kullanmaz. */
export function regions(s: Scene): Regions {
  const { w: W, h: H } = s.canvas, dock = s.band.dock, bh = bandHeight(s), Hc = H - bh, top = dock === 'top' ? bh : 0
  let mode: string = s.reflow, head: Frame, prod: Frame
  const asp = W / Hc
  if (mode === 'auto') mode = asp >= 1.34 ? 'side' : asp >= .92 ? 'split' : 'stack'
  if (mode === 'fit') mode = 'side'
  const at = (b: typeof HEAD, sc: number, x: number, y: number): Frame => ({ x: x - b.x0 * sc, y: y - b.y0 * sc, s: sc })
  if (mode === 'side') {
    if (dock !== 'hidden' && W === ref.canvas.width && H === ref.canvas.height && s.band.height === null) {
      const k = ref.productGroup.scale / base.productGroup.scale
      head = { s: k, x: ref.productGroup.pivotInCanvas[0] - k * base.productGroup.pivotInCanvas[0], y: ref.productGroup.pivotInCanvas[1] - k * base.productGroup.pivotInCanvas[1] + top }
      prod = head
    } else {
      const free = dock === 'hidden', sc = Math.min(W / (free ? 1086 : BASE_W), Hc / 606), left = Hc - 592 * sc
      const y = left * .483 + 3.5 * sc - 28 * sc, k = free ? Math.min(1.03, Hc / 606 / sc) : 1
      head = { s: sc, x: (W - (free ? 1086 : BASE_W) * sc) / 2, y: top + y }
      prod = at(PROD, sc * k, W - (W - (free ? 1086 : BASE_W) * sc) / 2 - (free ? 12 : 42) * sc - (PROD.x1 - PROD.x0) * sc * k, top + (Hc - (PROD.y1 - PROD.y0) * sc * k) / 2 - 1.4 * sc)
      if (!free) prod = head
    }
  } else if (mode === 'split') {
    const m = W * .015, a = Math.min((W * .55 - m) / (HEAD.x1 - HEAD.x0), Hc * .94 / (HEAD.y1 - HEAD.y0)), b = Math.min((W * .44 - m) / (PROD.x1 - PROD.x0), Hc * .94 / (PROD.y1 - PROD.y0))
    head = at(HEAD, a, m, top + (Hc - (HEAD.y1 - HEAD.y0) * a) * .42); prod = at(PROD, b, W - m - (PROD.x1 - PROD.x0) * b, top + (Hc - (PROD.y1 - PROD.y0) * b) * .55)
  } else if (mode === 'stack') {
    const hw = HEAD.x1 - HEAD.x0, hh = HEAD.y1 - HEAD.y0, pw = PROD.x1 - PROD.x0, ph = PROD.y1 - PROD.y0, g = Hc * .03
    const a = Math.min(W * .93 / hw, (Hc - 3 * g) * .47 / hh), b = Math.min(W * .88 / pw, (Hc - 3 * g - hh * a) / ph), rest = (Hc - hh * a - ph * b) / 3
    head = at(HEAD, a, (W - hw * a) / 2, top + rest); prod = at(PROD, b, (W - pw * b) / 2, top + rest * 2 + hh * a)
  } else {
    const sc = Math.max(W / BASE_W, Hc / 643)
    head = prod = { s: sc, x: (W - BASE_W * sc) / 2, y: top + (Hc - 643 * sc) / 2 }
  }
  const bs = Math.min(W / BASE_W, Math.max(bh, 1) / BASE_BAND), fs = Math.min(W / BASE_W, H / BASE_H)
  return { head, prod, mode, band: { s: bs, x: 0, y: dock === 'top' ? 0 : H - bh, w: W / bs, h: bh / bs }, free: { s: fs, x: (W - BASE_W * fs) / 2, y: (H - BASE_H * fs) / 2 } }
}
export function computeFrames(s: Scene): Map<string, Frame> {
  const out = new Map<string, Frame>(), R = regions(s), by: Partial<Record<string, SceneNode>> = {}
  for (const n of Object.values(s.nodes)) {
    if (!n.slot) continue
    if (n.slot === 'headline') out.set(n.id, R.head)
    else if (n.slot === 'product') out.set(n.id, R.prod)
    else if (n.slot === 'free') out.set(n.id, R.free)
    else if (n.slot === 'band') out.set(n.id, { ...R.band, hidden: s.band.dock === 'hidden' })
    else by[n.slot] = n
  }
  const { w: BW, h: BH } = R.band, b = base.contentBoxesXYWH, dy = BH / 2 - BASE_BAND / 2
  if (by.bandBg) out.set(by.bandBg.id, { x: BW / 2, y: BH / 2, s: 1, w: BW, h: BH })
  // Bant akışı: solda set, sağa yaslı teslimat, ayırıcı kalan boşluğun ortasında.
  const top = base.canvas.height - BASE_BAND, L = b.setText[0], RM = BASE_W - (b.deliveryText[0] + b.deliveryText[2]), wGap = base.band.wordGap
  const gB = b.deliveryText[0] - b.bolt[0] - b.bolt[2]
  const vis = (n?: SceneNode) => !!n && n.visible, sets = setText(s) !== null
  const txt = (n: SceneNode | undefined, m: number) => n ? layoutText(n.p, resolveText(s, n), undefined, m) : null
  const N = sets && vis(by.setNumber) ? by.setNumber : undefined, T = sets && vis(by.setLabel) ? by.setLabel : undefined, D = vis(by.delivery) ? by.delivery : undefined, Z = vis(by.bolt) ? by.bolt : undefined
  const P = (N || T) && (D || Z) && vis(by.separator) ? by.separator : undefined
  const widths = (m: number) => {
    const n = N ? txt(N, m)!.ink.w * N.scale : 0, t = T ? txt(T, m)!.ink.w * T.scale : 0, d = D ? txt(D, m)!.ink.w * D.scale : 0
    const z = Z ? b.bolt[2] * Z.scale * m : 0, wg = N && T ? wGap * (N.p.size ?? 60) * m : 0, zg = Z && D ? gB * m : 0
    return { n, t, d, z, wg, zg, set: n + wg + t, del: z + zg + d }
  }
  let m = 1, w = widths(1)
  const minSep = P ? 52 : (N || T) && (D || Z) ? 40 : 0, avail = BW - L - RM
  if (w.set + w.del + minSep > avail) { m = (avail - minSep) / (w.set + w.del); w = widths(m) }
  const both = (N || T) && (D || Z)
  const baseY = b.deliveryText[1] - top + b.deliveryText[3] + dy
  const yText = (n: SceneNode) => { const g = txt(n, 1)!; return baseY - g.oy }
  const yc = (n: SceneNode) => m === 1 ? yText(n) : BH / 2 + (yText(n) - BH / 2) * m
  const yBox = (r: number[]) => BH / 2 + (r[1] + r[3] / 2 - top + dy - BH / 2)
  let x0 = both ? L : (BW - w.set) / 2, x1 = both ? BW - RM - w.del : (BW - w.del) / 2
  if (N) out.set(N.id, { x: x0, y: yc(N), s: 1, sizeMul: m })
  if (T) out.set(T.id, { x: x0 + w.n + w.wg, y: yc(T), s: 1, sizeMul: m })
  if (Z) out.set(Z.id, { x: x1 + w.z / 2, y: yBox(b.bolt), s: m })
  if (D) out.set(D.id, { x: x1 + w.z + w.zg, y: yc(D), s: 1, sizeMul: m })
  if (P) out.set(P.id, { x: (x0 + w.set + x1) / 2, y: yBox(b.separator), s: 1 })
  for (const n of [by.setNumber, by.setLabel, by.separator, by.bolt, by.delivery]) if (n && !out.has(n.id)) out.set(n.id, { x: BW / 2, y: BH / 2, s: 1, hidden: true })
  // Sayı ve birim: iki satır ya da tek satır
  const A = by.amount, U = by.unit
  if (A && U && s.data.singleLine) {
    const a = base.productGroup.amount.boxXYWH, u = base.productGroup.unit.boxXYWH, tot = a[2] * .95, uw = tot * .33, gap = tot * .045
    const t = base.productGroup.amount.angleDeg * Math.PI / 180, ca = [a[0] + a[2] / 2, a[1] + a[3] / 2], cu = [u[0] + u[2] / 2, u[1] + u[3] / 2]
    const c = [(ca[0] + cu[0]) / 2, (ca[1] + cu[1]) / 2], place = (id: string, from: number[], along: number, w: number) =>
      out.set(id, { x: c[0] + along * Math.cos(t) - from[0], y: c[1] + along * Math.sin(t) - from[1], s: 1, w, h: a[3] })
    place(A.id, ca, -(uw + gap) / 2, tot - uw - gap); place(U.id, cu, (tot - uw) / 2, uw)
  }
  // Uzun sayılar referanstaki gibi daha dar ve yüksek; folyonun sağ kenarında nefes payı kalır.
  else if (A && amountText(s).length >= 5) {
    const w = A.p.w!, h = A.p.h!, t = A.rotation * Math.PI / 180, dx = -.018 * w, dy = -.045 * h
    out.set(A.id, { x: dx * Math.cos(t) - dy * Math.sin(t), y: dx * Math.sin(t) + dy * Math.cos(t), s: 1, w: w * .96, h: h * 1.07 })
  }
  return out
}
