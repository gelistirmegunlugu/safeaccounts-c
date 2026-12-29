import type React from 'react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Stage as KStage, Layer, Image as KImage, Rect, Line, Transformer, Circle, Group, Path } from 'react-konva'
import type Konva from 'konva'
import { begin, commit, get, set, update, useStore } from '../state/store'
import { moveBy, parentOf, pathTo, select, selectNode, targets, transformTo } from '../state/commands'
import { hitTest, overflowing, renderScene, resolve, worldBounds } from '../engine/render'
import { ctx2d, makeCanvas } from '../engine/canvas'
import { apply, decompose, matScale, trs, union } from '../engine/math'
import { ensureImages } from '../engine/assets'
import type { Rect as R } from '../engine/types'
const ACC = '#2F7BFF'
type Guide = { axis: 'x' | 'y'; at: number }

export function useCamera(box: { w: number; h: number }) {
  const zoom = useStore(s => s.zoom), cv = useStore(s => s.scene.canvas)
  const fit = Math.min((box.w - 56) / cv.w, (box.h - 56) / cv.h)
  return zoom === 'fit' ? Math.max(.05, fit) : zoom
}
/** Fare noktasındaki yaprağı, geçerli grup düzeyine göre seçilecek öğeye çevirir. */
function pick(x: number, y: number, tol: number, deep: boolean): { id: string; scope: string | null; leaf: string } | null {
  const { scene, scope } = get(), leaf = hitTest(scene, x, y, tol); if (!leaf) return null
  const path = pathTo(scene, leaf); if (deep) return { id: leaf, scope: parentOf(scene, leaf), leaf }
  const i = scope ? path.indexOf(scope) : -1
  return i >= 0 && i < path.length - 1 ? { id: path[i + 1], scope, leaf } : { id: path[0], scope: null, leaf }
}
export function Stage() {
  const host = useRef<HTMLDivElement>(null), [box, setBox] = useState({ w: 800, h: 600 }), [pan, setPan] = useState({ x: 0, y: 0 })
  const scene = useStore(s => s.scene), selection = useStore(s => s.selection), zoomSet = useStore(s => s.zoom), maskEdit = useStore(s => s.maskEdit)
  const k = useCamera(box), img = useRef<Konva.Image>(null), tr = useRef<Konva.Transformer>(null), layer = useRef<Konva.Layer>(null), stage = useRef<Konva.Stage>(null)
  const [buf] = useState(() => makeCanvas(8, 8)), [guides, setGuides] = useState<Guide[]>([]), [hover, setHover] = useState<string | null>(null), [space, setSpace] = useState(false), [marquee, setMarquee] = useState<R | null>(null), [assetTick, setTick] = useState(0)
  const W = scene.canvas.w, H = scene.canvas.h, ox = Math.round((box.w - W * k) / 2 + pan.x), oy = Math.round((box.h - H * k) / 2 + pan.y)
  useLayoutEffect(() => { const e = host.current!, ro = new ResizeObserver(() => setBox({ w: e.clientWidth, h: e.clientHeight })); ro.observe(e); return () => ro.disconnect() }, [])
  useEffect(() => { if (zoomSet === 'fit') setPan({ x: 0, y: 0 }) }, [zoomSet, W, H])
  useEffect(() => { let on = true; void ensureImages(scene).then(() => on && setTick(t => t + 1)); return () => { on = false } }, [Object.values(scene.nodes).map(n => n.p.assetId ?? '').join()])
  // Ekran çizimi: dışa aktarımla aynı motor, yalnızca ölçek farklı.
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const q = Math.min(k * devicePixelRatio, 3, 5200 / Math.max(W, H)), w = Math.round(W * q), h = Math.round(H * q)
      if (buf.width !== w || buf.height !== h) { buf.width = w; buf.height = h }
      const x = ctx2d(buf); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, w, h); renderScene(x, scene, { scale: q, quality: .6 }); img.current?.getLayer()?.batchDraw()
    }); return () => cancelAnimationFrame(id)
  }, [scene, k, assetTick, buf, W, H])
  const r = resolve(scene), sel = selection.filter(i => scene.nodes[i] && !r.hidden.has(i))
  const movable = targets().filter(i => !r.hidden.has(i)), proxies = movable.filter(i => !['background', 'pattern'].includes(scene.nodes[i].type) && !(scene.nodes[i].slot === 'band' && scene.band.dock !== 'free'))
  useEffect(() => { const t = tr.current; if (!t || !layer.current) return; t.nodes(maskEdit ? [] : proxies.map(i => layer.current!.findOne('#px-' + i)!).filter(Boolean)); t.getLayer()?.batchDraw() }, [proxies.join(), scene, k, maskEdit])
  useEffect(() => {
    const d = (e: KeyboardEvent) => { if (e.code === 'Space' && !(e.target as HTMLElement).closest('input,textarea,select,button,[contenteditable]')) { e.preventDefault(); setSpace(true) } }, u = (e: KeyboardEvent) => e.code === 'Space' && setSpace(false)
    addEventListener('keydown', d); addEventListener('keyup', u); return () => { removeEventListener('keydown', d); removeEventListener('keyup', u) }
  }, [])
  const at = (e: { clientX: number; clientY: number }) => { const b = host.current!.getBoundingClientRect(); return { x: (e.clientX - b.left - ox) / k, y: (e.clientY - b.top - oy) / k } }
  const snapLines = (skip: string[]) => {
    const g = scene.guides, xs = [0, W / 2, W], ys = [0, H / 2, H], bad = new Set(skip)
    if (g.show) { xs.push(g.margin, W - g.margin); ys.push(g.margin, H - g.margin) } g.custom.forEach(c => (c.axis === 'x' ? xs : ys).push(c.at))
    for (const id of scene.root) { const n = scene.nodes[id]; if (bad.has(id) || r.hidden.has(id) || ['background', 'pattern'].includes(n.type)) continue; const b = worldBounds(r, id); xs.push(b.x, b.x + b.w / 2, b.x + b.w); ys.push(b.y, b.y + b.h / 2, b.y + b.h) }
    return { xs, ys }
  }
  const down = (ev: Konva.KonvaEventObject<PointerEvent>) => {
    const e = ev.evt; if (ev.target.getParent()?.className === 'Transformer' || ev.target.name() === 'handle') return
    ;(document.activeElement as HTMLElement)?.blur?.()
    const p0 = at(e), start = { x: e.clientX, y: e.clientY }
    const track = (move: (e: PointerEvent) => void, up: () => void) => { const f = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', f); removeEventListener('pointercancel', f); up() }; addEventListener('pointermove', move); addEventListener('pointerup', f); addEventListener('pointercancel', f) }
    if (space || e.button === 1) { const o = pan; track(m => setPan({ x: o.x + m.clientX - start.x, y: o.y + m.clientY - start.y }), () => {}); return }
    if (e.button !== 0 || maskEdit) return
    const hit = pick(p0.x, p0.y, 3 / k, e.metaKey || e.ctrlKey)
    if (!hit) {
      if (!e.shiftKey) select([], null)
      track(m => { const q = at(m); setMarquee({ x: Math.min(p0.x, q.x), y: Math.min(p0.y, q.y), w: Math.abs(q.x - p0.x), h: Math.abs(q.y - p0.y) }) }, () => setMarquee(b => {
        if (b && b.w * k > 5 && b.h * k > 5) { const s = get().scene, rr = resolve(s); const ids = s.root.filter(i => { const n = s.nodes[i], w = worldBounds(rr, i); return !n.locked && !rr.hidden.has(i) && !['background', 'pattern'].includes(n.type) && w.x >= b.x && w.y >= b.y && w.x + w.w <= b.x + b.w && w.y + w.h <= b.y + b.h }); queueMicrotask(() => select(ids, null)) }
        return null
      })); return
    }
    if (e.shiftKey) { selectNode(hit.id, true); return }
    // Seçili öğenin üstünde başlayan sürükleme, listeden seçilmiş iç katmanı da taşır.
    const path = pathTo(scene, hit.leaf); if (!path.some(i => selection.includes(i))) select([hit.id], hit.scope)
    const s0 = get().scene, ids = targets(); if (!ids.length) return
    const r0 = resolve(s0), b0 = union(ids.map(i => worldBounds(r0, i))), L = snapLines(ids.flatMap(i => pathTo(s0, i))); let on = false
    track(m => {
      let dx = (m.clientX - start.x) / k, dy = (m.clientY - start.y) / k
      if (!on) { if (Math.hypot(dx, dy) * k < 4) return; on = true; begin() }
      if (m.shiftKey) Math.abs(dx) > Math.abs(dy) ? dy = 0 : dx = 0
      const g: Guide[] = []
      if (s0.guides.snap && !m.altKey) {
        const near = (lines: number[], pts: number[]) => { let best = 6 / k, d = 0, l: number | null = null; for (const v of lines) for (const q of pts) if (Math.abs(v - q) < best) { best = Math.abs(v - q); d = v - q; l = v } return { d, l } }
        const X = near(L.xs, [b0.x + dx, b0.x + b0.w / 2 + dx, b0.x + b0.w + dx]), Y = near(L.ys, [b0.y + dy, b0.y + b0.h / 2 + dy, b0.y + b0.h + dy])
        dx += X.d; dy += Y.d; if (X.l !== null) g.push({ axis: 'x', at: X.l }); if (Y.l !== null) g.push({ axis: 'y', at: Y.l })
      }
      setGuides(g); moveBy(s0, ids, dx, dy)
    }, () => { setGuides([]); if (on) commit() })
  }
  // Tarayıcının kendi olayı: Konva, ayrı noktalara yapılan hızlı tıklamaları da çift sayıyor.
  const dbl = (ev: React.MouseEvent) => {
    if (maskEdit) return; const p = at(ev.nativeEvent), { scene: s, selection: q } = get(), leaf = hitTest(s, p.x, p.y, 3 / k); if (!leaf) return
    const path = pathTo(s, leaf), i = path.findIndex(x => q.includes(x))
    if (i >= 0 && i < path.length - 1) select([path[i + 1]], path[i])
    else if (s.nodes[leaf].type === 'text') { set({ tab: 'select', right: true }); setTimeout(() => document.querySelector<HTMLElement>('[data-text-edit]')?.focus(), 30) }
  }
  const wheel = (e: Konva.KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault()
    if (e.evt.ctrlKey || e.evt.metaKey) { const n = Math.min(6, Math.max(.08, k * Math.exp(-e.evt.deltaY * .008))), p = at(e.evt); setPan(o => ({ x: o.x + (p.x - W / 2) * (k - n), y: o.y + (p.y - H / 2) * (k - n) })); set({ zoom: n }) }
    else if (zoomSet !== 'fit') setPan(o => ({ x: o.x - e.evt.deltaX, y: o.y - e.evt.deltaY }))
  }
  const startScene = useRef(scene)
  const onTransform = () => { for (const i of movable) { const n = layer.current!.findOne('#px-' + i); if (n) transformTo(startScene.current, i, trs(n.x(), n.y(), n.rotation(), Math.abs(n.scaleX()))) } }
  const over = overflowing(scene), px = 1 / k
  const outline = (id: string, color: string, w: number, dash?: number[]) => { const m = r.world.get(id), b = r.bounds.get(id); if (!m || !b) return null; const pts = [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]].flatMap(([x, y]) => apply(m, x, y)); return <Line key={id + color} points={pts} closed stroke={color} strokeWidth={w * px} dash={dash?.map(d => d * px)} listening={false} /> }
  return <div className="stage" onDoubleClick={dbl} ref={host} data-testid="stage" data-k={k} data-ox={ox} data-oy={oy} style={{ cursor: space ? 'grab' : hover ? 'move' : 'default' }}>
    <KStage ref={stage} width={box.w} height={box.h} onPointerDown={down} onWheel={wheel} onPointerMove={e => { if (!e.evt.buttons) { const p = at(e.evt), h = maskEdit ? null : pick(p.x, p.y, 2 / k, e.evt.metaKey); setHover(h?.id ?? null) } }} onPointerLeave={() => setHover(null)}>
      <Layer listening={false} x={ox} y={oy} scaleX={k} scaleY={k}><Rect width={W} height={H} fill="#fff" shadowColor="#000" shadowBlur={24} shadowOpacity={.45} /><KImage ref={img} image={buf} width={W} height={H} />{/* Yalnız ekranda: tasarım hangi renkte olursa olsun sınırı görünür */}<Rect x={-1.5 * px} y={-1.5 * px} width={W + 3 * px} height={H + 3 * px} stroke="#FFFFFF" strokeWidth={1.5 * px} /><Rect x={-2.75 * px} y={-2.75 * px} width={W + 5.5 * px} height={H + 5.5 * px} stroke="#0009" strokeWidth={px} /></Layer>
      <Layer ref={layer} x={ox} y={oy} scaleX={k} scaleY={k}>
        {scene.guides.show && <Rect x={scene.guides.margin} y={scene.guides.margin} width={W - 2 * scene.guides.margin} height={H - 2 * scene.guides.margin} stroke="#12B5CB" strokeWidth={px} dash={[6 * px, 5 * px]} listening={false} />}
        {scene.guides.custom.map((g, i) => <Line key={i} points={g.axis === 'x' ? [g.at, 0, g.at, H] : [0, g.at, W, g.at]} stroke="#12B5CB" strokeWidth={px} listening={false} />)}
        {over.map(o => outline(o.id, '#FF3B6B', 1.5, [5, 4]))}
        {hover && !sel.includes(hover) && outline(hover, ACC, 1.2)}
        {sel.filter(i => !proxies.includes(i)).map(i => outline(i, ACC, 1.6))}
        {proxies.map(i => { const b = r.bounds.get(i)!, d = decompose(r.world.get(i)!); return <Rect key={i} id={'px-' + i} x={d.x} y={d.y} rotation={d.rotation} scaleX={d.scale} scaleY={d.scale} offsetX={-b.x} offsetY={-b.y} width={b.w} height={b.h} fill="transparent" listening={false} /> })}
        <Transformer ref={tr} keepRatio enabledAnchors={['top-left', 'top-right', 'bottom-left', 'bottom-right']} flipEnabled={false} rotationSnaps={[0, 45, 90, 135, 180, 225, 270, 315]} rotationSnapTolerance={3} anchorSize={9} anchorCornerRadius={2} anchorStroke={ACC} borderStroke={ACC} borderStrokeWidth={1.5} rotateAnchorOffset={22} ignoreStroke
          onTransformStart={() => { startScene.current = get().scene; begin() }} onTransform={onTransform} onTransformEnd={() => { onTransform(); commit() }} />
        {guides.map((g, i) => <Line key={i} points={g.axis === 'x' ? [g.at, -20, g.at, H + 20] : [-20, g.at, W + 20, g.at]} stroke="#FF2D9B" strokeWidth={px} listening={false} />)}
        {marquee && <Rect {...marquee} width={marquee.w} height={marquee.h} fill="rgba(47,123,255,.12)" stroke={ACC} strokeWidth={px} listening={false} />}
        {maskEdit && <MaskEditor px={px} />}
      </Layer>
    </KStage>
    {over.length > 0 && <button className="chip warn over" onClick={() => selectNode(over[0].id)} title={over.map(o => o.name).join(', ')}>Tuvalden taşan: {over.slice(0, 2).map(o => o.name).join(', ')}{over.length > 2 ? ` +${over.length - 2}` : ''}</button>}
  </div>
}
/** Gövde maskesinin yol noktalarını folyo üzerinde sürükleyerek düzenler. */
function MaskEditor({ px }: { px: number }) {
  const scene = useStore(s => s.scene), body = Object.values(scene.nodes).find(n => n.p.part === 'body'); if (!body) return null
  const m = resolve(scene).world.get(body.id)!, d = decompose(m), path = body.p.maskPath!, nums = path.match(/-?\d+(\.\d+)?/g)!.map(Number), s = 1 / matScale(m)
  const cx = body.p.w! / 2, cy = body.p.h! / 2
  const write = (i: number, x: number, y: number) => { let q = -1; const next = path.replace(/-?\d+(\.\d+)?/g, v => { q++; return q === i * 2 ? String(Math.round(x)) : q === i * 2 + 1 ? String(Math.round(y)) : v }); update(D => { for (const n of Object.values(D.nodes)) if (n.type === 'foilPart') n.p.maskPath = next }, 'mask') }
  return <Group x={d.x} y={d.y} rotation={d.rotation} scaleX={d.scale} scaleY={d.scale}><Group x={-cx} y={-cy}>
    <Path data={path} stroke="#19E3FF" strokeWidth={2 * px * s} listening={false} />
    {Array.from({ length: nums.length / 2 }, (_, i) => <Circle key={i} name="handle" x={nums[i * 2]} y={nums[i * 2 + 1]} radius={6 * px * s} fill="#fff" stroke="#0A9DB5" strokeWidth={2 * px * s} draggable onDragStart={begin} onDragMove={e => write(i, e.target.x(), e.target.y())} onDragEnd={commit} />)}
  </Group></Group>
}
