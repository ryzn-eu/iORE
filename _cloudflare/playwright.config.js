import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  reporter: 'line',
  timeout: 45000,
  webServer: {
    command: 'python3 -m http.server 4181 --bind 127.0.0.1 --directory ..',
    url: 'http://127.0.0.1:4181',
    stderr: 'ignore',
  },
  use: {
    baseURL: 'http://127.0.0.1:4181',
    reducedMotion: 'reduce',
    launchOptions: { executablePath: process.env.CHROMIUM },
  },
})
