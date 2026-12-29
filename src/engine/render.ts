import type { Mat, Rect, Scene, SceneNode, Props } from './types'
import { apply, clamp, ID, inv, mapRect, matScale, mul, rgba, rng, trs, union, mixHex } from './math'
import { computeFrames, regions, resolveText, type Frame } from './layout'
import { amountText } from './xp'
import { drawText, layoutText, type TextGeom } from './text'
import { ctx2d, makeCanvas, type Cv } from './canvas'
import { bodyAlpha, bodyShade, BRUSH_PAD, brushTexture, cached, cardTexture, FOIL_H, FOIL_W, foilPart, halftoneDots } from './textures'
import { imageOf } from './assets'
import { fontVersion } from './fonts'
import { siSteam } from 'simple-icons'
type X = CanvasRenderingContext2D

// ---------- Yerleşim çözümü ----------
export interface Resolved { scene: Scene; frames: Map<string, Frame>; world: Map<string, Mat>; parent: Map<string, string>; hidden: Set<string>; geo: Map<string, TextGeom>; bounds: Map<string, Rect> }
const memo = new WeakMap<Scene, { v: number; r: Resolved }>()
export const textOf = (s: Scene, n: SceneNode) => n.p.bind === 'amount' ? amountText(s) : resolveText(s, n)
export function resolve(scene: Scene): Resolved {
  const h = memo.get(scene); if (h && h.v === fontVersion()) return h.r
  const r: Resolved = { scene, frames: computeFrames(scene), world: new Map(), parent: new Map(), hidden: new Set(), geo: new Map(), bounds: new Map() }
  const walk = (id: string, pm: Mat, off: boolean) => {
    const n = scene.nodes[id]; if (!n) return
    const f = r.frames.get(id), docked = n.slot === 'band' && scene.band.dock !== 'free'
    const base = f ? mul(pm, trs(f.x, f.y, 0, f.s)) : pm, m = docked ? base : mul(base, trs(n.x, n.y, n.rotation, n.scale))
    r.world.set(id, m); const hid = off || !n.visible || !!f?.hidden; if (hid) r.hidden.add(id)
    if (n.type === 'text') r.geo.set(id, layoutText(n.p, textOf(scene, n), f?.w ? { w: f.w, h: f.h! } : undefined, f?.sizeMul ?? 1))
    n.children?.forEach(c => { r.parent.set(c, id); walk(c, m, hid) })
    r.bounds.set(id, localBounds(r, n))
  }
  scene.root.forEach(id => walk(id, ID, false)); memo.set(scene, { v: fontVersion(), r }); return r
}
/** Üst öğe ∘ yerleşim çerçevesi: düğümün kendi x/y/açı/ölçeği bunun içinde yaşar. */
export function parentMatrix(r: Resolved, id: string): Mat {
  const p = r.parent.get(id), pm = p ? r.world.get(p)! : ID, f = r.frames.get(id); return f ? mul(pm, trs(f.x, f.y, 0, f.s)) : pm
}
function localBounds(r: Resolved, n: SceneNode): Rect {
  const p = n.p, f = r.frames.get(n.id)
  if (n.type === 'group') {
    const kids = (n.children ?? []).filter(c => r.scene.nodes[c]?.visible && !r.frames.get(c)?.hidden && !['shadow', 'sheen'].includes(r.scene.nodes[c].type))
    const me = inv(r.world.get(n.id)!); return union(kids.map(c => mapRect(mul(me, r.world.get(c)!), r.bounds.get(c)!)).filter(b => b.w > 0))
  }
  if (n.type === 'text') { const k = r.geo.get(n.id)!.ink; return { ...k } }
  if (n.type === 'background' || n.type === 'pattern') { const m = inv(r.world.get(n.id)!); return mapRect(m, { x: 0, y: 0, w: r.scene.canvas.w, h: r.scene.canvas.h }) }
  if (n.type === 'drop') { const L = p.w!, a = p.r0!, b = p.r1!, R = Math.max(a, b); return { x: -L / 2 - a, y: -R, w: L + a + b, h: 2 * R } }
  if (n.type === 'shadow') return { x: -FOIL_W / 2, y: -FOIL_H / 2, w: FOIL_W, h: FOIL_H }
  const w = f?.w ?? p.w ?? 100, h = f?.h ?? p.h ?? 100
  return { x: -w / 2, y: -h / 2, w, h }
}
export const worldBounds = (r: Resolved, id: string) => mapRect(r.world.get(id)!, r.bounds.get(id)!)

// ---------- Yaprak çizimleri ----------
const STEAM = siSteam.path
function fillStyle(x: X, p: Props, w: number, h: number): string | CanvasGradient {
  if (p.fill !== 'linear' && p.fill !== 'radial') return p.color ?? '#000'
  const a = (p.angle ?? 90) * Math.PI / 180, L = Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a)), cx = ((p.cx ?? .5) - .5) * w, cy = ((p.cy ?? .5) - .5) * h
  const g = p.fill === 'linear' ? x.createLinearGradient(-Math.cos(a) * L / 2, -Math.sin(a) * L / 2, Math.cos(a) * L / 2, Math.sin(a) * L / 2) : x.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(w, h) * .6)
  for (const s of [...(p.stops ?? [])].sort((m, n) => m.at - n.at)) g.addColorStop(clamp(s.at), s.color)
  return g
}
function shadower(x: X, p: Props) {
  // Tuval gölgesi dönüşümden etkilenmez; bu yüzden cihaz ölçeğine elle çevrilir.
  const t = x.getTransform(), k = Math.hypot(t.a, t.b), on = (p.shadowOpacity ?? 0) > 0
  return (v: boolean) => {
    if (v && on) { const dx = p.shadowX ?? 0, dy = p.shadowY ?? 0; x.shadowColor = rgba(p.shadowColor ?? '#000000', p.shadowOpacity!); x.shadowBlur = (p.shadowBlur ?? 0) * k; x.shadowOffsetX = t.a * dx + t.c * dy; x.shadowOffsetY = t.b * dx + t.d * dy }
    else { x.shadowColor = 'rgba(0,0,0,0)'; x.shadowBlur = x.shadowOffsetX = x.shadowOffsetY = 0 }
  }
}
function drawLogo(x: X, n: SceneNode) {
  const p = n.p, w = p.w!, h = p.h!, sh = shadower(x, p)
  const im = imageOf(p.assetId)
  if (im) { const k = Math.min(w / im.width, h / im.height); sh(true); x.drawImage(im, -im.width * k / 2, -im.height * k / 2, im.width * k, im.height * k); sh(false); return }
  if (p.logo === 'steam-arm') {
    const c = cached('arm' + n.id, JSON.stringify([p.color, p.gloss]), () => {
      const S = 1000, c = makeCanvas(S, S), y = ctx2d(c); y.scale(S / 24, S / 24)
      y.beginPath(); y.arc(12, 12, 11.86, 0, 7); const g = y.createLinearGradient(0, 13, 12, 13), G = p.gloss ?? 0
      g.addColorStop(0, mixHex(p.color!, '#5F7796', G)); g.addColorStop(.28, mixHex(p.color!, '#D5DFEE', G)); g.addColorStop(.5, p.color!); g.addColorStop(1, p.color!)
      y.fillStyle = g; y.fill(); y.globalCompositeOperation = 'destination-out'; y.fillStyle = '#000'; y.fill(new Path2D(STEAM)); return c
    })
    sh(true); x.drawImage(c, -w / 2, -h / 2, w, h); sh(false); return
  }
  x.save(); sh(true); x.translate(-w / 2, -h / 2); x.scale(w / 24, h / 24); x.fillStyle = p.color!; x.fill(new Path2D(STEAM)); x.restore(); sh(false)
}
function drawShape(x: X, n: SceneNode, f?: Frame) {
  const p = n.p, w = f?.w ?? p.w!, h = f?.h ?? p.h!, sh = shadower(x, p)
  x.beginPath()
  if (p.shape === 'ellipse') x.ellipse(0, 0, w / 2, h / 2, 0, 0, 7)
  else if (p.shape === 'triangle') { x.moveTo(0, -h / 2); x.lineTo(w / 2, h / 2); x.lineTo(-w / 2, h / 2); x.closePath() }
  else if (p.shape === 'bolt') { const q = [[.80, .02], [.02, .52], [.42, .54], [.12, .98], [.98, .41], [.58, .39]], r = Math.min(w, h) * .03; q.forEach(([a, b], i) => { const X = (a - .5) * (w - 2 * r), Y = (b - .5) * (h - 2 * r); i ? x.lineTo(X, Y) : x.moveTo(X, Y) }); x.closePath() }
  else if (p.corner) x.roundRect(-w / 2, -h / 2, w, h, Math.min(p.corner, w / 2, h / 2))
  else x.rect(-w / 2, -h / 2, w, h)
  x.fillStyle = fillStyle(x, p, w, h); sh(true); x.fill(); sh(false)
  if (p.shape === 'bolt') { x.lineJoin = 'round'; x.strokeStyle = x.fillStyle; x.lineWidth = Math.min(w, h) * .06; x.stroke() }
  if (p.strokeWidth) { x.lineJoin = 'round'; x.strokeStyle = p.strokeColor ?? '#000'; x.lineWidth = p.strokeWidth; x.stroke() }
}
function drawDrop(x: X, p: Props) {
  const L = p.w!, a = p.r0!, b = p.r1!, t = Math.asin(clamp((a - b) / Math.max(L, .01), -1, 1)), A = Math.PI / 2 - t
  x.beginPath(); x.arc(-L / 2, 0, a, A, Math.PI * 2 - A); x.arc(L / 2, 0, b, -A, A); x.closePath(); x.fillStyle = p.color!; x.fill()
}
function drawGlint(x: X, p: Props) {
  const R = p.radius!, I = p.intensity ?? 1, rand = rng(p.seed ?? 1), N = Math.max(2, Math.round(p.rays ?? 12)), col = p.color!
  const halo = x.createRadialGradient(0, 0, 0, 0, 0, R * .5)
  halo.addColorStop(0, rgba(col, clamp(.95 * I))); halo.addColorStop(.22, rgba(col, clamp(.55 * I))); halo.addColorStop(.55, rgba(col, clamp(.14 * I))); halo.addColorStop(1, rgba(col, 0))
  x.fillStyle = halo; x.beginPath(); x.arc(0, 0, R * .5, 0, 7); x.fill()
  for (let i = 0; i < N; i++) {
    const a = i / N * Math.PI * 2 + (rand() - .5) * .28, len = R * (i % 3 === 0 ? .86 + rand() * .14 : .32 + rand() * .32), w = R * (i % 3 === 0 ? .021 : .014)
    x.save(); x.rotate(a); const g = x.createLinearGradient(0, 0, len, 0)
    g.addColorStop(0, rgba('#FFFFFF', clamp(I))); g.addColorStop(.35, rgba('#FFF9E8', clamp(.85 * I))); g.addColorStop(1, rgba(col, 0))
    x.fillStyle = g; x.beginPath(); x.moveTo(0, -w); x.quadraticCurveTo(len * .3, -w * .5, len, 0); x.quadraticCurveTo(len * .3, w * .5, 0, w); x.closePath(); x.fill(); x.restore()
  }
  const core = x.createRadialGradient(0, 0, 0, 0, 0, R * .13)
  core.addColorStop(0, rgba('#FFFFFF', clamp(I * 1.2))); core.addColorStop(.5, rgba('#FFFFFF', clamp(.95 * I))); core.addColorStop(1, rgba('#FFFFFF', 0))
  x.fillStyle = core; x.beginPath(); x.arc(0, 0, R * .13, 0, 7); x.fill()
}
function drawPattern(x: X, n: SceneNode, b: Rect, wide: boolean) {
  // Dar yerleşimlerde başlık yanında değildir; desen her yöne eşit yayılır.
  const p = wide ? n.p : { ...n.p, stretch: 1 }, cx = p.cx!, cy = p.cy!; x.fillStyle = p.color!; x.beginPath()
  const far = Math.max(Math.hypot(cx - b.x, cy - b.y), Math.hypot(b.x + b.w - cx, b.y + b.h - cy), Math.hypot(cx - b.x, b.y + b.h - cy), Math.hypot(b.x + b.w - cx, cy - b.y)), den = p.density ?? 1, ang = (p.angle ?? 0) * Math.PI / 180
  if (p.kind === 'halftone') { for (const d of halftoneDots(n.id, p)) { const X = cx + d.x, Y = cy + d.y; if (X < b.x - 4 || Y < b.y - 4 || X > b.x + b.w + 4 || Y > b.y + b.h + 4) continue; x.moveTo(X + d.r, Y); x.arc(X, Y, d.r, 0, 7) } }
  else if (p.kind === 'dots') { const st = 22 / den, r = 3 * (p.dot ?? 1); for (let Y = b.y, j = 0; Y < b.y + b.h + st; Y += st * .866, j++) for (let X = b.x + (j % 2) * st / 2; X < b.x + b.w + st; X += st) { x.moveTo(X + r, Y); x.arc(X, Y, r, 0, 7) } }
  else if (p.kind === 'rays') { const N = Math.max(2, Math.round(p.arms ?? 16)); for (let i = 0; i < N; i++) { const a = ang + i / N * Math.PI * 2, w = Math.PI / N * clamp(p.dot ?? 1, .1, 1.9) / 2; x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a - w) * far * 1.2, cy + Math.sin(a - w) * far * 1.2); x.lineTo(cx + Math.cos(a + w) * far * 1.2, cy + Math.sin(a + w) * far * 1.2); x.closePath() } }
  else if (p.kind === 'diagonal') { const st = 40 / den, w = st * .42 * (p.dot ?? 1); x.save(); x.translate(cx, cy); x.rotate(ang + Math.PI / 4); for (let q = -far; q < far; q += st) x.rect(q, -far, w, far * 2); x.restore() }
  else { const rand = rng(p.seed ?? 1), N = Math.round(26 * den); for (let i = 0; i < N; i++) { const X = b.x + rand() * b.w, Y = b.y + rand() * b.h, r = (10 + rand() * 34) * (p.dot ?? 1), a = rand() * 7, k = 3 + Math.floor(rand() * 3); for (let q = 0; q <= k; q++) { const t = a + q / k * Math.PI * 2; q ? x.lineTo(X + Math.cos(t) * r, Y + Math.sin(t) * r) : x.moveTo(X + Math.cos(t) * r, Y + Math.sin(t) * r) } } }
  x.fill()
}
function drawStripe(x: X, r: Resolved, n: SceneNode, q: number) {
  // Folyo uzayında çizilir, gövde maskesiyle kesilir, kırışıklık ışığı üstünden geçirilir.
  const p = n.p, body = Object.values(r.scene.nodes).find(m => m.type === 'foilPart' && m.p.part === 'body')
  const paint = (y: X) => {
    y.translate(-(p.ox ?? 0), -(p.oy ?? 0)); const path = new Path2D(p.path), th = p.thickness ?? 0
    const a = (p.angle ?? 0) * Math.PI / 180, L = (Math.abs(p.w! * Math.cos(a)) + Math.abs(p.h! * Math.sin(a))) / 2, g = y.createLinearGradient(p.ox! - Math.cos(a) * L, p.oy! - Math.sin(a) * L, p.ox! + Math.cos(a) * L, p.oy! + Math.sin(a) * L)
    for (const s of p.stops ?? []) g.addColorStop(clamp(s.at), s.color)
    y.fillStyle = y.strokeStyle = g; y.lineJoin = 'round'; y.fill(path)
    if (th > 0) { y.lineWidth = th; y.stroke(path) } else if (th < 0) { y.globalCompositeOperation = 'destination-out'; y.lineWidth = -th; y.stroke(path); y.globalCompositeOperation = 'source-over' }
  }
  if (!body || r.hidden.has(body.id)) { x.save(); paint(x); x.restore(); return }
  const bm = r.world.get(body.id)!, rel = mul(inv(bm), r.world.get(n.id)!), alpha = bodyAlpha(body.p), shade = bodyShade(body.p); if (!alpha || !shade) return
  const c = cached('stripe' + n.id, JSON.stringify([p, rel.map(v => +v.toFixed(3)), body.p.assetId, body.p.maskPath, body.p.feather, q]), () => {
    const c = makeCanvas(FOIL_W * q, FOIL_H * q), y = ctx2d(c); y.scale(q, q); y.save(); y.translate(FOIL_W / 2, FOIL_H / 2); y.transform(...rel); paint(y); y.restore()
    y.globalCompositeOperation = 'source-atop'; y.globalAlpha = clamp(p.reflect ?? .9); y.drawImage(shade, 0, 0); y.globalAlpha = 1
    y.globalCompositeOperation = 'destination-in'; y.drawImage(alpha, 0, 0); return c
  })
  const back = mul(inv(r.world.get(n.id)!), bm); x.save(); x.transform(...back); x.drawImage(c, -FOIL_W / 2, -FOIL_H / 2, FOIL_W, FOIL_H); x.restore()
}
const leafIds = (s: Scene, id: string): string[] => s.nodes[id]?.children?.flatMap(c => leafIds(s, c)) ?? [id]
function drawShadow(x: X, r: Resolved, n: SceneNode) {
  const p = n.p, me = inv(r.world.get(n.id)!), parent = r.parent.get(n.id), src = (parent ? leafIds(r.scene, parent) : []).filter(i => ['foilPart', 'card'].includes(r.scene.nodes[i].type) && !r.hidden.has(i))
  if (!src.length) return
  const q = .25, M = 420, W = (FOIL_W + 2 * M) * q, H = (FOIL_H + 2 * M + 300) * q, oy = 300
  const key = JSON.stringify([p, src.map(i => [i, r.scene.nodes[i].p, mul(me, r.world.get(i)!).map(v => +v.toFixed(2))])])
  const c = cached('shadow' + n.id, key, () => {
    const s = makeCanvas(W, H), y = ctx2d(s); y.scale(q, q); y.translate(FOIL_W / 2 + M, FOIL_H / 2 + M + oy)
    for (const i of src) { y.save(); y.transform(...mul(me, r.world.get(i)!)); drawLeaf(y, r, i, .5); y.restore() }
    y.setTransform(1, 0, 0, 1, 0, 0); y.globalCompositeOperation = 'source-in'; y.fillStyle = '#000'; y.fillRect(0, 0, W, H)
    const out = makeCanvas(W, H), z = ctx2d(out), far = W * 3; let dark = false
    const cast = (blur: number, dx: number, dy: number, a: number) => { z.shadowColor = rgba(dark ? mixHex(p.color!, '#1E0C00', .8) : p.color!, a); z.shadowBlur = blur * q * 2; z.shadowOffsetX = far + dx * q; z.shadowOffsetY = dy * q; z.drawImage(s, -far, 0) }
    cast(p.blur!, p.dx!, p.dy!, 1); if (p.contact) { dark = true; cast(p.blur! * .3, p.dx! * .28, p.dy! * .28, p.contact) }
    return out
  })
  // Çarpma karışımı zeminin doygunluğunu korur; sarıda zeytuni leke bırakmaz.
  x.save(); x.globalCompositeOperation = 'multiply'; x.drawImage(c, -FOIL_W / 2 - M, -FOIL_H / 2 - M - oy, W / q, H / q); x.restore()
}
export function drawLeaf(x: X, r: Resolved, id: string, q = 1) {
  const n = r.scene.nodes[id], p = n.p
  switch (n.type) {
    case 'text':
      if (p.bgOn) { const g = r.geo.get(id)!.ink, bw = g.w + g.h * .42, bh = g.h * 1.34, { c, k } = brushTexture(id, { w: bw, h: bh, color: p.bgColor ?? '#CC0303', seed: p.bgSeed ?? 21, roughness: 1, lean: -bh * .1 }); x.drawImage(c, g.x + g.w / 2 - bw / 2 - BRUSH_PAD, g.y + g.h / 2 - bh / 2 - BRUSH_PAD, c.width / k, c.height / k) }
      drawText(x, r.geo.get(id)!, p, shadower(x, p)); break
    case 'logo': drawLogo(x, n); break
    case 'image': { const im = imageOf(p.assetId), sh = shadower(x, p); if (im) { sh(true); x.drawImage(im, -p.w! / 2, -p.h! / 2, p.w!, p.h!); sh(false) } break }
    case 'background': {
      const { w, h } = r.scene.canvas, im = p.fill === 'image' ? imageOf(p.assetId) : null
      x.save(); x.translate(w / 2, h / 2); x.fillStyle = fillStyle(x, p, w, h); x.fillRect(-w / 2, -h / 2, w, h)
      if (im) { const k = Math.max(w / im.width, h / im.height); x.beginPath(); x.rect(-w / 2, -h / 2, w, h); x.clip(); x.drawImage(im, -im.width * k / 2, -im.height * k / 2, im.width * k, im.height * k) }
      x.restore(); break
    }
    case 'pattern': drawPattern(x, n, r.bounds.get(id)!, ['side', 'cover'].includes(regions(r.scene).mode)); break
    case 'brush': { const { c, k } = brushTexture(id, p); x.drawImage(c, -p.w! / 2 - BRUSH_PAD, -p.h! / 2 - BRUSH_PAD, c.width / k, c.height / k); break }
    case 'foilPart': { const c = foilPart(id, p); if (c) x.drawImage(c, -FOIL_W / 2, -FOIL_H / 2); break }
    case 'card': { const c = cardTexture(id, p); if (c) { const sh = shadower(x, { shadowColor: '#000000', shadowOpacity: .5, shadowBlur: 42, shadowX: 10, shadowY: 12 }); sh(true); x.drawImage(c, -p.w! / 2, -p.h! / 2, p.w!, p.h!); sh(false) } break }
    case 'stripe': drawStripe(x, r, n, q); break
    case 'glint': drawGlint(x, p); break
    case 'drop': drawDrop(x, p); break
    case 'shape': drawShape(x, n, r.frames.get(id)); break
    case 'shadow': drawShadow(x, r, n); break
    case 'sheen': { const b = Object.values(r.scene.nodes).find(m => m.type === 'foilPart' && m.p.part === 'body'); const c = b && !r.hidden.has(b.id) && bodyShade(b.p, true); if (c) x.drawImage(c, -FOIL_W / 2, -FOIL_H / 2); break }
  }
}
function clipFor(x: X, n: SceneNode) { if (n.type === 'group' && n.p.path) { const c = new Path2D(); c.addPath(new Path2D(n.p.path), new DOMMatrix([1, 0, 0, 1, -(n.p.ox ?? 0), -(n.p.oy ?? 0)])); x.clip(c) } }
export interface RenderOpts { scale?: number; quality?: number; skip?: Set<string>; skipTypes?: Set<string>; ox?: number; oy?: number; only?: string }
/** Tek çizim motoru: ekran, küçük resimler ve dışa aktarım aynı işlevi kullanır. */
export function renderScene(x: X, scene: Scene, o: RenderOpts = {}) {
  const r = resolve(scene), k = o.scale ?? 1
  const draw = (c: X, id: string) => {
    const n = scene.nodes[id]; if (!n || r.hidden.has(id) || o.skip?.has(id) || o.skipTypes?.has(n.type) || n.opacity <= 0) return
    const m = r.world.get(id)!, set = (y: X) => y.setTransform(k * m[0], k * m[1], k * m[2], k * m[3], k * m[4] + (o.ox ?? 0), k * m[5] + (o.oy ?? 0))
    c.save()
    if (n.children) {
      set(c)
      if (n.opacity < 1) { const t = makeCanvas(c.canvas.width, c.canvas.height), y = ctx2d(t); set(y); clipFor(y, n); n.children.forEach(i => draw(y, i)); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = n.opacity; c.drawImage(t, 0, 0) }
      else { clipFor(c, n); n.children.forEach(i => draw(c, i)) }
    } else { set(c); c.globalAlpha = n.opacity; drawLeaf(c, r, id, o.quality ?? 1) }
    c.restore()
  }
  if (o.only) draw(x, o.only); else scene.root.forEach(id => draw(x, id))
}
export function renderToCanvas(scene: Scene, scale: number, o: RenderOpts = {}): Cv {
  const c = makeCanvas(Math.round(scene.canvas.w * scale), Math.round(scene.canvas.h * scale)); renderScene(ctx2d(c), scene, { ...o, scale }); return c
}

// ---------- Seçim ----------
let hitC: Cv | null = null
/** Piksel doğruluğunda en üstteki yaprak. */
export function hitTest(scene: Scene, px: number, py: number, tol = 2, skipLocked = true): string | null {
  const r = resolve(scene); hitC ??= makeCanvas(9, 9); const x = ctx2d(hitC, true), k = 4 / Math.max(tol, .5)
  const visit = (id: string, locked: boolean, clips: SceneNode[]): string | null => {
    const n = scene.nodes[id]; if (!n || r.hidden.has(id)) return null; const lk = locked || n.locked
    if (n.children) { const cl = n.p.path ? [...clips, n] : clips; for (let i = n.children.length - 1; i >= 0; i--) { const h = visit(n.children[i], lk, cl); if (h) return h } return null }
    if ((lk && skipLocked) || ['shadow', 'sheen', 'pattern', 'background'].includes(n.type)) return null
    const m = r.world.get(id)!, [lx, ly] = apply(inv(m), px, py), b = r.bounds.get(id)!, e = (tol + 2) / matScale(m)
    if (lx < b.x - e || ly < b.y - e || lx > b.x + b.w + e || ly > b.y + b.h + e) return null
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, 9, 9); x.save()
    const v: Mat = [k, 0, 0, k, 4.5 - px * k, 4.5 - py * k]
    for (const c of clips) { x.setTransform(...mul(v, r.world.get(c.id)!)); clipFor(x, c) }
    x.setTransform(...mul(v, m)); drawLeaf(x, r, id, .5); x.restore()
    const d = x.getImageData(0, 0, 9, 9).data; let c = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 60) c++
    if (c > 8) return id
    // Harf araları da tıklanabilsin: metin kutusunun içi yakalanır.
    return n.type === 'text' && lx > b.x && ly > b.y && lx < b.x + b.w && ly < b.y + b.h ? id : null
  }
  for (let i = scene.root.length - 1; i >= 0; i--) { const h = visit(scene.root[i], false, []); if (h) return h }
  return null
}
/** Tuvalin dışına taşan gerçek öğeler. */
export function overflowing(scene: Scene): { id: string; name: string }[] {
  const r = resolve(scene), { w, h } = scene.canvas, out: { id: string; name: string }[] = []
  for (const [id] of r.world) {
    const n = scene.nodes[id]; if (r.hidden.has(id) || n.children || ['background', 'pattern', 'shadow', 'sheen', 'glint', 'stripe'].includes(n.type) || n.slot === 'bandBg') continue
    if (n.opacity === 0) continue
    // Kart ve folyo dosyalarının saydam kenar payı taşma sayılmaz.
    const raw = r.bounds.get(id)!, m = n.type === 'card' ? 50 : n.type === 'foilPart' ? 78 : 0, b = mapRect(r.world.get(id)!, { x: raw.x + m, y: raw.y + (n.type === 'foilPart' && n.p.part !== 'top' ? 200 : m), w: raw.w - 2 * m, h: raw.h - (n.type === 'foilPart' ? (n.p.part === 'bottom' ? 253 : 353) : 2 * m) })
    if (b.x < -1 || b.y < -1 || b.x + b.w > w + 1 || b.y + b.h > h + 1) out.push({ id, name: n.name })
  }
  return out
}
