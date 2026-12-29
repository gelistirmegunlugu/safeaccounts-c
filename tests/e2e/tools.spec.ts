import { expect, test } from '@playwright/test'
import { inkOf, open, pixels, same, scene, state, save } from './helpers'
const add = async (p: import('@playwright/test').Page, n: string) => { await p.getByLabel('Öğe ekle').click(); await p.locator('.menu').getByRole('button', { name: n, exact: true }).click() }
test('maske noktası sürüklenir, geri alınır', async ({ page }) => {
  await open(page); const a = await pixels(page); await page.evaluate(() => window.SA.commands.selectNode('foil')); await page.locator('[data-layer="foil"]').click(); const body = await page.evaluate(() => (Object.values(window.SA.store.get().scene.nodes) as { id: string; p: { part?: string } }[]).find(n => n.p.part === 'body')!.id)
  await page.evaluate(id => window.SA.commands.selectNode(id), body); await page.getByRole('button', { name: 'Maske sınırını düzenle' }).click()
  const pos = await page.evaluate(id => { const S = window.SA, s = S.store.get().scene, m = S.resolve(s).world.get(id), n = s.nodes[id], q = n.p.maskPath.match(/-?\d+(\.\d+)?/g).map(Number), x = q[0] - n.p.w / 2, y = q[1] - n.p.h / 2; return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]] }, body)
  const box = await page.getByTestId('stage').evaluate(e => { const b = e.getBoundingClientRect(), d = (e as HTMLElement).dataset; return [b.left + +d.ox!, b.top + +d.oy!, +d.k!] }), X = box[0] + pos[0] * box[2], Y = box[1] + pos[1] * box[2], m0 = (await scene(page)).nodes[body].p.maskPath
  await page.mouse.move(X, Y); await page.mouse.down(); await page.mouse.move(X + 15, Y + 40, { steps: 5 }); await page.mouse.up(); expect((await scene(page)).nodes[body].p.maskPath).not.toBe(m0)
  await page.getByRole('button', { name: 'Maske düzenlemeyi bitir' }).click(); await page.getByLabel('Geri al (Cmd+Z)').click(); same(await pixels(page), a, 6, 60000)
})
test('metin, bütün şekiller, parıltı, desen ve fotoğraf eklenir', async ({ page }) => {
  const errs = await open(page); await page.getByLabel('Öğe ekle').click(); const names = (await page.locator('.menu button').allTextContents()).filter(n => !/SVG/.test(n)); await page.getByLabel('Öğe ekle').click(); expect(names.length).toBeGreaterThan(5)
  for (const n of names) { const c = Object.keys((await scene(page)).nodes).length; await add(page, n); expect(Object.keys((await scene(page)).nodes).length, n).toBe(c + 1); if (n !== 'Arka plan deseni') { const b = await inkOf(page, (await state(page, 'selection'))[0]); expect(b.x1 - b.x0, n).toBeGreaterThan(5) } }
  await page.getByTestId('add-image').setInputFiles('assets/card.png'); await expect.poll(async () => (await scene(page)).nodes[(await state(page, 'selection'))[0]]?.type).toBe('image')
  await page.getByTestId('add-image').setInputFiles({ name: 'bozuk.png', mimeType: 'image/png', buffer: Buffer.from('bozuk') }); await expect(page.getByText('Görsel okunamadı.')).toBeVisible(); expect(errs).toEqual([])
})
test('şablon kaydı ve sarı şablona dönüş projeyi kaybettirmez', async ({ page }) => {
  await open(page); const y = await pixels(page); await page.getByTestId('xp').fill('8000'); const a = await pixels(page); await page.getByRole('button', { name: 'Projeler', exact: true }).click(); await page.getByRole('button', { name: 'Tasarımı şablon yap' }).click(); await expect.poll(async () => (await state(page, 'templates')).length).toBe(1)
  await page.getByTestId('project-menu').click(); await page.getByRole('button', { name: 'Tasarımı şablona döndür' }).click(); same(await pixels(page), y); await page.getByLabel('Geri al (Cmd+Z)').click(); same(await pixels(page), a)
  await page.getByTestId('project-menu').click(); await page.getByRole('button', { name: 'Yeni proje' }).click(); await expect.poll(async () => (await state(page, 'projects')).length).toBe(2); same(await pixels(page), y); await page.locator('[data-list=templates] button').first().click(); await expect.poll(async () => (await scene(page)).data.xp).toBe(8000)
})
test('özel font yüklenir ve proje dosyasında taşınır', async ({ page }) => {
  await open(page); await page.locator('[data-layer="steamText"]').click(); await page.getByRole('button', { name: 'Fontları karşılaştır veya yükle' }).click(); await page.getByText('Bu fontu kullanma ve proje').click(); await page.getByTestId('font-file').setInputFiles('public/fonts/archivo-black.woff2'); await expect.poll(async () => (await scene(page)).fonts.length).toBe(1)
  await page.getByRole('button', { name: 'Seçili yazıda kullan' }).last().click(); expect((await scene(page)).nodes.steamText.p.font).toBe((await scene(page)).fonts[0].family); const a = await pixels(page)
  await page.getByTestId('project-menu').click(); const f = await save(page, () => page.getByRole('button', { name: 'Proje dosyasını indir' }).click()); await page.evaluate(() => window.SA.commands.resetToYellow()); await page.getByTestId('open-project').setInputFiles({ name: 'p.safeproje', mimeType: 'application/zip', buffer: f.data }); await expect(page.getByText(/açıldı\. Önceki/)).toBeVisible(); same(await pixels(page), a)
})
