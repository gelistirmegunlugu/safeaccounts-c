import { expect, test } from '@playwright/test'
import { drag, inkOf, open, pixels, same, pt, scene, state } from './helpers'
const xp = (p: import('@playwright/test').Page) => p.getByTestId('xp')

test('ilk açılış: İtemSatış, 1110×750, oran kilidi, alt bant, 55K', async ({ page }) => {
  const errs = await open(page), s = await scene(page)
  expect([s.canvas.w, s.canvas.h, s.lockAspect, s.profile, s.band.dock, s.data.xp]).toEqual([1110, 750, true, 'itemsatis', 'bottom', 55000])
  await expect(xp(page)).toHaveValue('55K'); await expect(page.getByTestId('sets')).toHaveValue('550'); expect(errs).toEqual([])
})
test('XP ve set iki yönde bağlı; hatalı giriş değeri bozmaz', async ({ page }) => {
  await open(page); const set = page.getByTestId('sets')
  for (const [a, b] of [['1000', '10'], ['8000', '80'], ['55.000', '550'], ['99900', '999']]) { await xp(page).fill(a); await expect(set).toHaveValue(b) }
  for (const bad of ['100000', '-4', 'abc', '12.34']) { await xp(page).fill(bad); await expect(page.getByRole('alert')).toBeVisible(); expect((await scene(page)).data.xp).toBe(99900) }
  await xp(page).fill('99999'); await expect(set).toHaveValue(''); await expect(page.getByText('Tam set çıkmıyor')).toBeVisible()
  const hid = await page.evaluate(() => [...window.SA.resolve(window.SA.store.get().scene).hidden]); for (const i of ['setNumber', 'setLabel', 'separator']) expect(hid).toContain(i)
  const z = await inkOf(page, 'bolt'), d = await inkOf(page, 'delivery'); expect(Math.abs((z.x0 + d.x1) / 2 - 555)).toBeLessThan(3)
  await set.fill('80'); expect((await scene(page)).data.xp).toBe(8000); await set.fill('1000'); await expect(page.getByRole('alert')).toContainText('99.999')
})
test('tıkla, çift tıkla gir, Esc ile çık, sürükle, oklar, geri al', async ({ page }) => {
  await open(page); const c = async (x: number, y: number, o = {}) => { const p = await pt(page, x, y); await page.mouse.click(p.x, p.y, o) }, d = async (x: number, y: number) => { const p = await pt(page, x, y); await page.mouse.dblclick(p.x, p.y) }
  await c(140, 90); expect(await state(page, 'selection')).toEqual(['steamIcon'])
  await c(860, 330); expect(await state(page, 'selection')).toEqual(['product'])
  await d(885, 100); expect((await state(page, 'selection'))[0]).toBe('cards')
  await d(885, 100); expect((await state(page, 'selection'))[0]).toBe('cardGroup-black')
  await page.keyboard.press('Escape'); expect((await state(page, 'selection'))[0]).toBe('cards')
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); expect(await state(page, 'selection')).toEqual([])
  const b0 = await inkOf(page, 'steamIcon'), n0 = (await state(page, 'past')).length
  await drag(page, 140, 90, 40, 60); const b1 = await inkOf(page, 'steamIcon'); expect(Math.abs(b1.x0 - b0.x0 - 40)).toBeLessThan(8); expect((await state(page, 'past')).length).toBe(n0 + 1)
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('Shift+ArrowDown'); const b2 = await inkOf(page, 'steamIcon'); expect([Math.round(b2.x0 - b1.x0), Math.round(b2.y0 - b1.y0)]).toEqual([1, 10])
  await page.keyboard.press('ControlOrMeta+z'); await page.keyboard.press('ControlOrMeta+z'); expect(await inkOf(page, 'steamIcon')).toEqual(b0)
  await page.keyboard.press('Shift+ControlOrMeta+z'); expect(await inkOf(page, 'steamIcon')).toEqual(b1)
})
test('tutamaçla ölçekle ve döndür', async ({ page }) => {
  await open(page); const p = await pt(page, 140, 90); await page.mouse.click(p.x, p.y); await page.waitForTimeout(200)
  const h = await page.evaluate(() => { const s = window.SA.store.get().scene, b = window.SA.worldBounds(window.SA.resolve(s), 'steamIcon'); return b })
  const s0 = (await scene(page)).nodes.steamIcon; await drag(page, h.x + h.w, h.y + h.h, 40, 40); const s1 = (await scene(page)).nodes.steamIcon; expect(s1.scale).toBeGreaterThan(s0.scale * 1.15)
  await page.keyboard.press('ControlOrMeta+z'); expect((await scene(page)).nodes.steamIcon).toEqual(s0)
  const k = Number(await page.getByTestId('stage').getAttribute('data-k')); await drag(page, h.x + h.w / 2, h.y - 22 / k, 90, 60); expect(Math.abs((await scene(page)).nodes.steamIcon.rotation)).toBeGreaterThan(20)
})
test('katman listesi, çoklu seçim, hizala, dağıt, grupla, çoğalt, kilitle, sıfırla, sil', async ({ page }) => {
  await open(page); const L = (id: string) => page.locator(`[data-layer="${id}"]`), T = (n: string) => page.getByRole('button', { name: n, exact: true })
  await L('steamText').click(); await L('levelText').click({ modifiers: ['Shift'] }); await L('raiseText').click({ modifiers: ['Shift'] })
  await T('Sola hizala').click(); const xs = await Promise.all(['steamText', 'levelText', 'raiseText'].map(i => page.evaluate(i => { const s = window.SA.store.get().scene; return window.SA.worldBounds(window.SA.resolve(s), i).x }, i))); expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(.5)
  await page.keyboard.press('ControlOrMeta+z'); await T('Dikey eşit dağıt').click()
  const before = await pixels(page); await T('Grupla (Cmd+G)').click(); same(await pixels(page), before); const g = (await state(page, 'selection'))[0]; expect((await scene(page)).nodes[g].children).toHaveLength(3)
  await T('Grubu çöz (Shift+Cmd+G)').click(); same(await pixels(page), before)
  await L('steamIcon').click(); await page.keyboard.press('ControlOrMeta+d'); const id = (await state(page, 'selection'))[0]; expect(id).not.toBe('steamIcon')
  await T('Kilitle').click(); await page.keyboard.press('Delete'); expect((await scene(page)).nodes[id]).toBeTruthy(); await T('Kilidi aç').click(); await page.keyboard.press('Delete'); expect((await scene(page)).nodes[id]).toBeFalsy()
  await L('steamIcon').click(); const o = (await scene(page)).nodes.steamIcon; await page.keyboard.press('Shift+ArrowRight'); await T('Seçili öğeyi sıfırla').click(); expect((await scene(page)).nodes.steamIcon).toEqual(o)
  await L('steamIcon').dblclick(); await page.getByLabel('Katman adı').fill('Logo'); await page.keyboard.press('Enter'); expect((await scene(page)).nodes.steamIcon.name).toBe('Logo')
})
test('metin yazarken kısayollar karışmaz; özel metin korunur', async ({ page }) => {
  await open(page); await page.locator('[data-layer="levelText"]').click(); const t = page.locator('[data-text-edit]'); await t.fill('gücünü şimdi'); await page.getByRole('button', { name: 'BÜYÜK HARF' }).click(); expect((await scene(page)).nodes.levelText.p.text).toBe('GÜCÜNÜ ŞİMDİ')
  await t.press('Backspace'); await t.press('ArrowLeft'); const s = await scene(page); expect(s.nodes.levelText).toBeTruthy(); expect(s.nodes.levelText.x).toBeCloseTo((await page.evaluate(() => window.SA.createYellowScene().nodes.levelText.x)), 5)
  await page.getByRole('button', { name: 'XP ile bağlı. Bağlantıyı kapat' }).click(); await page.getByTestId('sets').fill('BOL'); await xp(page).fill('1000'); expect((await scene(page)).data.setCustom).toBe('BOL')
  await page.getByRole('button', { name: /yeniden bağla/ }).first().click(); await expect(page.getByTestId('sets')).toHaveValue('10')
})
test('bant konumları tam geri döner', async ({ page }) => {
  await open(page); await page.locator('[data-layer="steamIcon"]').click(); await page.keyboard.press('Shift+ArrowRight'); const a = await pixels(page), B = (n: string) => page.getByRole('radiogroup', { name: 'Bant konumu' }).getByRole('radio', { name: n })
  for (const n of ['Üst', 'Gizli', 'Serbest', 'Üst']) { await B(n).click(); expect(await page.evaluate(() => window.SA.overflowing(window.SA.store.get().scene).filter((o: { id: string }) => o.id.startsWith('card')))).toEqual([]) }
  await B('Alt').click(); same(await pixels(page), a)
  await B('Serbest').click(); await page.locator('[data-layer="band"]').click(); await drag(page, 555, 735, 0, -120); expect((await inkOf(page, 'bandBg')).y0).toBeLessThan(560); await B('Alt').click(); same(await pixels(page), a)
})
test('tek şerit rengi yalnız o şeridi etkiler', async ({ page }) => {
  await open(page)
  const diff = await page.evaluate(async () => {
    const S = window.SA, s0 = S.store.get().scene; await S.prepare(s0); const a = S.rasterize(s0)
    S.commands.patchP(['stripe-upper-left'], { stops: [{ at: 0, color: '#00AA88' }, { at: 1, color: '#00FFCC' }] }); const s1 = S.store.get().scene, b = S.rasterize(s1)
    const m = document.createElement('canvas'); m.width = a.width; m.height = a.height; const x = m.getContext('2d')!; S.renderScene(x, s1, { only: 'stripe-upper-left' })
    const A = a.getContext('2d').getImageData(0, 0, a.width, a.height).data, B = b.getContext('2d').getImageData(0, 0, a.width, a.height).data, M = x.getImageData(0, 0, a.width, a.height).data, w = a.width; let out = 0, inn = 0
    for (let i = 0; i < A.length; i += 4) if (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) > 6) { let near = false; for (const o of [0, -4, 4, -4 * w, 4 * w]) if (M[i + 3 + o] > 0) near = true; near ? inn++ : out++ }
    return { out, inn }
  }); expect(diff.inn).toBeGreaterThan(500); expect(diff.out).toBe(0)
})
test('dar ekranda paneller çekmece olur', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 700 }); await open(page); await expect(page.locator('.left')).toBeHidden(); await page.getByLabel('Katmanlar çekmecesi').click(); await expect(page.locator('.left')).toBeVisible(); await page.getByLabel('Ayarlar çekmecesi').click(); await expect(xp(page)).toBeVisible()
})
