import { expect, type Page } from '@playwright/test'
import { unzipSync } from 'fflate'
import fs from 'node:fs'
/* eslint-disable @typescript-eslint/no-explicit-any */
declare global { interface Window { SA: any } }
export const PASS = 'deneme-sifresi-1'
/** İlk açılışta şifre belirler, sonrakilerde girer. */
export const enter = async (page: Page, pass = PASS) => { const f = page.locator('.gate input[type=password]'); await expect(f.first()).toBeVisible(); for (const i of await f.all()) await i.fill(pass); await page.locator('.gate .pri').click(); await expect(page.getByTestId('stage')).toBeVisible({ timeout: 30000 }) }
export const settled = (page: Page) => expect.poll(() => state(page, 'saved')).toBe('saved')
export const open = async (page: Page) => { const errs: string[] = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => m.type() === 'error' && errs.push(m.text())); await page.goto('/'); await enter(page); return errs }
export const scene = (page: Page) => page.evaluate(() => window.SA.store.get().scene)
export const state = (page: Page, k: string) => page.evaluate(q => window.SA.store.get()[q], k)
/** Tuval pikselini ekran noktasına çevirir. */
export const pt = async (page: Page, x: number, y: number) => page.getByTestId('stage').evaluate((e, [x, y]) => { const b = e.getBoundingClientRect(), d = (e as HTMLElement).dataset; return { x: b.left + Number(d.ox) + x * Number(d.k), y: b.top + Number(d.oy) + y * Number(d.k) } }, [x, y])
export const drag = async (page: Page, x: number, y: number, dx: number, dy: number) => { const a = await pt(page, x, y), b = await pt(page, x + dx, y + dy); await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 }); await page.mouse.move(b.x, b.y, { steps: 4 }); await page.mouse.up() }
/** Bir öğeyi yalnız çizip gerçek piksel sınırlarını döndürür. */
export const inkOf = (page: Page, id: string) => page.evaluate(id => { const s = window.SA.store.get().scene, c = document.createElement('canvas'), M = 200; c.width = s.canvas.w + 2 * M; c.height = s.canvas.h + 2 * M; const x = c.getContext('2d', { willReadFrequently: true })!; window.SA.renderScene(x, s, { only: id, ox: M, oy: M }); const d = x.getImageData(0, 0, c.width, c.height).data; let a = 1e9, b = 1e9, e = -1, f = -1; for (let i = 3, n = 0; i < d.length; i += 4, n++) if (d[i] > 100) { const X = n % c.width, Y = Math.floor(n / c.width); a = Math.min(a, X); e = Math.max(e, X); b = Math.min(b, Y); f = Math.max(f, Y) } return { x0: a - M, y0: b - M, x1: e - M, y1: f - M } }, id)
/** Gerçek çıktı pikselleri (RGBA). */
export const pixels = async (page: Page) => Buffer.from(await page.evaluate(async () => { const s = window.SA.store.get().scene; await window.SA.prepare(s); const c = window.SA.rasterize(s), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let t = ''; for (let i = 0; i < d.length; i += 32768) t += String.fromCharCode(...d.subarray(i, i + 32768)); return btoa(t) }), 'base64')
/** WebKit aynı sahnede birkaç pikseli 1/255 oynatabiliyor; doku baştan üretilince fark en çok 5/255 olur (o testte sınır ayrıca verilir). */
export const same = (a: Buffer, b: Buffer, max = 1, count = 200) => { expect(a.length).toBe(b.length); let n = 0, m = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { n++; m = Math.max(m, Math.abs(a[i] - b[i])) } expect(m, 'en büyük piksel farkı').toBeLessThanOrEqual(max); expect(n, 'farklı değer sayısı').toBeLessThan(count) }
export const save = async (page: Page, click: () => Promise<void>) => { const [d] = await Promise.all([page.waitForEvent('download'), click()]); return { name: d.suggestedFilename(), data: fs.readFileSync((await d.path())!), path: (await d.path())! } }
export const unzip = (b: Buffer) => unzipSync(new Uint8Array(b))
export const pngSize = (b: Buffer | Uint8Array) => { const v = Buffer.from(b); return [v.readUInt32BE(16), v.readUInt32BE(20)] }
export const jpgSize = (u: Buffer | Uint8Array) => { const b = Buffer.from(u); let i = 2; while (i < b.length) { const m = b[i + 1], l = b.readUInt16BE(i + 2); if (m >= 0xc0 && m <= 0xc3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + l } return [0, 0] }
