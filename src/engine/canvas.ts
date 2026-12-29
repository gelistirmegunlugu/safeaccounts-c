export type Cv = HTMLCanvasElement
export const makeCanvas = (w: number, h: number): Cv => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c }
export const ctx2d = (c: Cv, read = false) => {
  const x = c.getContext('2d', read ? { willReadFrequently: true } : undefined)!
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; return x
}
/** Katman başına tek kayıt tutan önbellek. */
export class SlotCache<T> {
  private m = new Map<string, { key: string; v: T }>()
  constructor(private max = 60) {}
  get(slot: string, key: string, make: () => T): T {
    const h = this.m.get(slot)
    if (h && h.key === key) { this.m.delete(slot); this.m.set(slot, h); return h.v }
    const v = make(); this.m.delete(slot); this.m.set(slot, { key, v })
    if (this.m.size > this.max) this.m.delete(this.m.keys().next().value!)
    return v
  }
  clear() { this.m.clear() }
}
