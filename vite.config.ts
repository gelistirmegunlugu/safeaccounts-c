import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
// Göreli taban: hem yerelde hem GitHub Pages alt dizininde çalışır.
export default defineConfig({
  base: './', plugins: [react()],
  build: { chunkSizeWarningLimit: 1200 },
  test: { include: ['tests/unit/**/*.test.ts'] },
})
