import { defineConfig, devices } from '@playwright/test'
export default defineConfig({
  testDir: 'tests/e2e', timeout: 60000, fullyParallel: true, workers: 4, reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:5274', viewport: { width: 1440, height: 900 }, acceptDownloads: true },
  webServer: { command: 'npm run build && npm run preview', url: 'http://127.0.0.1:5274', reuseExistingServer: false, timeout: 90000 },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }, { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } } }],
})
