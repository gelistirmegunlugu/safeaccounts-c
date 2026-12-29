import { expect, test } from '@playwright/test'
import fs from 'node:fs'
import { inkOf, jpgSize, open, pixels, same, pngSize, save, scene, state, unzip } from './helpers'
test('PNG ve JPG gerçek boyutta; yakınlaştırma çıktıyı değiştirmez', async ({ page }) => {
  await open(page); await page.getByRole('button', { name: 'Yakınlaştır', exact: true }).click(); await page.getByTestId('export').click(); await page.getByTestId('export-preview').waitFor()
  const j = await save(page, () => page.getByTestId('download').click()); expect(j.name).toMatch(/\.jpg$/); expect(jpgSize(j.data)).toEqual([1110, 750])
  await page.getByTestId('export').click(); await page.getByRole('radio', { name: 'PNG' }).click(); await page.waitForTimeout(700); const p = await save(page, () => page.getByTestId('download').click()); expect(pngSize(p.data)).toEqual([1110, 750])
  await page.getByTestId('export').click(); await page.getByTestId('export-preview').waitFor(); const j2 = await save(page, () => page.getByTestId('download').click()); expect(j2.name).not.toBe(j.name)
})
test('saydam zeminde JPG arka rengi sorulur, WebP yalnız serbestte', async ({ page }) => {
  await open(page); await page.getByRole('button', { name: 'Zemin: gizle' }).click(); await page.getByTestId('export').click(); await expect(page.getByText('JPG saydamlık taşımaz')).toBeVisible(); await expect(page.getByRole('radio', { name: 'WebP' })).toHaveCount(0)
})
test('ölçüler: içerik taşmaz, PNG boyutu doğru', async ({ page }) => {
  await open(page)
  for (const [w, h] of [[1110, 750], [1000, 640], [555, 380], [1000, 527], [1000, 747], [950, 710], [1000, 1000], [1080, 1350], [1080, 1920]]) {
    const r = await page.evaluate(async ([w, h]) => { const S = window.SA; S.commands.resize(w, h); const s = S.store.get().scene, o = S.overflowing(s).map((x: { name: string }) => x.name), e = await S.exportScene(s, { type: 'image/png', quality: 1 }); return { o, w: e.canvas.width, h: e.canvas.height } }, [w, h]); expect(r, `${w}x${h}`).toEqual({ o: [], w, h })
  }
})
test('yeniden boyutlandırma tek geri alma ve kayıpsız', async ({ page }) => {
  await open(page); const a = await pixels(page), n = (await state(page, 'past')).length; await page.getByTestId('size').click(); await page.getByRole('button', { name: /1000 × 640/ }).click(); expect((await scene(page)).canvas).toEqual({ w: 1000, h: 640 }); expect((await state(page, 'past')).length).toBe(n + 1); await page.getByLabel('Geri al (Cmd+Z)').click(); same(await pixels(page), a)
  await page.getByTestId('size').click(); await page.getByRole('button', { name: /Oran kilidi/ }).click(); await page.getByLabel('Tuval genişliği').fill('900'); await page.getByLabel('Tuval yüksekliği').fill('1200'); await page.getByRole('button', { name: 'Uygula' }).click(); expect((await scene(page)).canvas).toEqual({ w: 900, h: 1200 })
})
test('sayılar her biçimde folyoda kalır; nokta, K ve XP kesilmez', async ({ page }) => {
  await open(page); const foil = await inkOf(page, 'foil')
  for (const v of [1, 500, 1000, 8000, 10000, 55000, 99900, 99999]) for (const f of ['plain', 'dotted', 'short']) for (const one of [false, true]) {
    await page.evaluate(([v, f, one]) => window.SA.store.update((d: { data: object }) => { Object.assign(d.data, { xp: v, format: f, singleLine: one }) }), [v, f, one] as const)
    const a = await inkOf(page, 'amount'), u = await inkOf(page, 'unit'), m = `${v} ${f} ${one}`; for (const b of [a, u]) { expect(b.x0, m).toBeGreaterThan(foil.x0); expect(b.x1, m).toBeLessThan(foil.x1); expect(b.y0, m).toBeGreaterThan(foil.y0 + 40); expect(b.y1, m).toBeLessThan(foil.y1 - 30) }
    one ? expect(a.x1, m).toBeLessThan(u.x0) : expect(a.y1, m).toBeLessThan(u.y0 + 2)
  }
})
test('Türkçe glifler bütün hazır fontlarda gerçek', async ({ page }) => {
  await open(page)
  const bad = await page.evaluate(() => { const out: string[] = [], c = document.createElement('canvas'); c.width = c.height = 120; const x = c.getContext('2d', { willReadFrequently: true })!; const sig = (f: string, t: string) => { x.clearRect(0, 0, 120, 120); x.font = f; x.fillText(t, 20, 90); const d = x.getImageData(0, 0, 120, 120).data; let h = 0, n = 0; for (let i = 3; i < d.length; i += 4) { h = (h * 31 + d[i]) | 0; n += d[i] } return n ? h : 0 }; const fam = [...new Set([...document.fonts].map(f => f.family.replace(/"/g, '')))]; for (const f of fam) for (const ch of 'İıĞğÜüŞşÇçÖö0123456789.!/') { const a = sig(`60px "${f}", serif`, ch), b = sig(`60px "${f}", monospace`, ch); if (!a || a !== b) out.push(f + ':' + ch) } return { out, n: fam.length } }); expect(bad.n).toBeGreaterThanOrEqual(10); expect(bad.out).toEqual([])
})
test('düzleştirilmiş reklam yok: yazı ve logolar gizlenince iz kalmaz', async ({ page }) => {
  await open(page); const n = await page.evaluate(async () => { const S = window.SA, s = structuredClone(S.store.get().scene); for (const q of Object.values(s.nodes) as { id: string; type: string; visible: boolean }[]) if (!['background', 'group'].includes(q.type)) q.visible = false; s.nodes.band.visible = false; const c = S.rasterize(s), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] !== d[0] || d[i + 1] !== d[1] || d[i + 2] !== d[2]) n++; return n }); expect(n).toBe(0)
})
test('kaydet ve yeniden aç; taşınabilir proje boş profilde aynı görünür', async ({ page, browser }) => {
  await open(page)
  await page.getByTestId('add-image').setInputFiles({ name: 'rozet.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 60" onload="alert(1)"><script>alert(2)</script><image href="https://x.test/a.png"/><rect width="100" height="60" rx="9" fill="#0a7"/></svg>') })
  await expect.poll(async () => (await state(page, 'selection')).length).toBe(1); await page.waitForTimeout(300)
  await page.evaluate(() => { const C = window.SA.commands; C.applyPack(C.PACKS[2]); C.patchP(['stripe-lower-right-a'], { stops: [{ at: 0, color: '#FF00AA' }, { at: 1, color: '#FFFFFF' }] }) })
  await page.waitForTimeout(400); const a = await pixels(page); await page.waitForTimeout(900); await page.reload(); await expect(page.getByTestId('stage')).toBeVisible({ timeout: 30000 }); same(await pixels(page), a)
  await page.getByTestId('project-menu').click(); const f = await save(page, () => page.getByRole('button', { name: 'Proje dosyasını indir' }).click()), z = unzip(f.data), svg = Object.entries(z).find(([k]) => k.startsWith('assets/'))!; expect(Buffer.from(svg[1]).toString()).not.toMatch(/script|onload|x\.test/)
  const ctx = await browser.newContext(), q = await ctx.newPage(); await q.goto(page.url()); await expect(q.getByTestId('stage')).toBeVisible({ timeout: 30000 }); await q.getByTestId('open-project').setInputFiles({ name: 'p.safeproje', mimeType: 'application/zip', buffer: f.data }); await expect(q.getByText(/açıldı\. Önceki/)).toBeVisible(); same(await pixels(q), a); await ctx.close()
})
test('galeri 10 ile sınırlı, WebP dönüşür, 11 varyant bağımsız', async ({ page }) => {
  await open(page); const files = await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 80; c.height = 60; c.getContext('2d')!.fillRect(0, 0, 40, 60); return c.toDataURL('image/png').split(',')[1] }); void files
  const webp = Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA', 'base64'), png = Buffer.from(files, 'base64')
  await page.getByTestId('project-menu').click(); await page.getByRole('button', { name: 'İlan paketi…' }).click(); await page.getByTestId('add-current').click(); await expect.poll(async () => (await state(page, 'gallery')).length).toBe(1)
  await page.getByTestId('gallery-file').setInputFiles([{ name: 'w.webp', mimeType: 'image/webp', buffer: webp }, ...Array.from({ length: 9 }, (_, i) => ({ name: `g${i}.png`, mimeType: 'image/png', buffer: png }))])
  await expect.poll(async () => (await state(page, 'gallery')).length).toBe(10); await expect(page.getByText(/görsel sınırına ulaştın/)).toBeVisible(); await expect(page.getByTestId('add-current')).toBeDisabled()
  const z = unzip((await save(page, () => page.getByTestId('bundle').click())).data); expect(Object.keys(z)).toHaveLength(10); expect(Object.keys(z)[0]).toBe('01-kapak.jpg'); for (const v of Object.values(z)) expect([v[0], v[1]]).toEqual([0xff, 0xd8]); expect(jpgSize(z['01-kapak.jpg'])).toEqual([1110, 750])
  await page.getByRole('button', { name: 'Kapak yap' }).nth(1).click(); expect((await state(page, 'gallery'))[0].name).toBe('w'); await page.keyboard.press('Escape')
  await page.getByTestId('project-menu').click(); await page.getByRole('button', { name: 'Toplu tasarım üretimi…' }).click(); await page.getByTestId('batch').fill('1000,2000,3000,4000,5000,6000,7000,8000,9000,55000,99900,100000'); await expect(page.getByRole('alert')).toContainText('100000')
  const b = unzip((await save(page, () => page.getByRole('button', { name: 'ZIP indir' }).click())).data); expect(Object.keys(b)).toHaveLength(11); expect(jpgSize(Object.values(b)[9])).toEqual([1110, 750])
})
test('profil geçişi hiçbir şeyi silmez; dönüş seçenekleri ve uyarılar', async ({ page }) => {
  await open(page); const a = await pixels(page); await page.getByRole('radio', { name: 'Serbest' }).first().click(); same(await pixels(page), a); await page.evaluate(() => window.SA.commands.resize(900, 900)); const b = await pixels(page)
  await page.getByRole('radio', { name: 'İtemSatış • Steam' }).click(); await page.getByRole('button', { name: /Mevcut boyutu koru/ }).click(); same(await pixels(page), b); await page.getByRole('button', { name: 'İlan', exact: true }).click(); await expect(page.locator('[data-check=dimensions]')).toContainText('Öneri')
  await page.getByRole('radio', { name: 'Serbest' }).first().click(); await page.getByRole('radio', { name: 'İtemSatış • Steam' }).click(); await page.getByRole('button', { name: /Bir kopyayı uyarla/ }).click(); await expect.poll(async () => (await scene(page)).canvas.w).toBe(1110); same(await pixels(page), a); expect((await state(page, 'projects')).length).toBe(1)
  await page.getByLabel('Teslimat biçimi').selectOption('manuel'); await expect(page.locator('[data-check=deliveryMismatch].review')).toBeVisible(); await page.getByRole('button', { name: 'Katmana git' }).first().click(); expect((await state(page, 'selection')).length).toBe(1)
})
test('kural dosyası: doğrula, farkı göster, uygula, geri dön', async ({ page }) => {
  await open(page); const r = JSON.parse(fs.readFileSync('itemsatis.rules.json', 'utf8')), F = (v: unknown) => page.getByTestId('rules-file').setInputFiles({ name: 'r.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(v)) })
  await page.getByTestId('project-menu').click(); await page.getByRole('button', { name: 'Kurallar ve kaynaklar' }).click(); await F({ ...r, id: 'x' }); await expect(page.getByRole('alert')).toBeVisible(); r.image.maxImagesPerListing = 12; await F(r); await expect(page.getByRole('cell', { name: 'image.maxImagesPerListing' })).toBeVisible(); await page.getByRole('button', { name: 'Farkları uygula' }).click(); expect((await state(page, 'rules')).image.maxImagesPerListing).toBe(12); await page.getByRole('button', { name: 'Önceki sürüme dön' }).click(); expect((await state(page, 'rules')).image.maxImagesPerListing).toBe(10)
})
