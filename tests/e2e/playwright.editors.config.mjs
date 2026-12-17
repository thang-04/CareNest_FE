import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';

// Chỉ dùng với BE dev trỏ đúng bản sao QA. Không chạy seed, prepYear hay các project phụ thuộc.
const target = process.env.E2E_BE_URL || 'http://localhost:8080/api';
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+\/api$/.test(target) || !process.env.E2E_PG_DB?.startsWith('eduqa_')) {
  throw new Error('Cần BE local và E2E_PG_DB=eduqa_… khớp DB tạm của BE.');
}
const url = 'http://localhost:5191';
export default defineConfig({
  testDir: fileURLToPath(new URL('./system/', import.meta.url)),
  testMatch: ['**/edu-editor-layout.spec.mjs', '**/branch-date-grid.spec.mjs'],
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: fileURLToPath(new URL('../../playwright-report/editors', import.meta.url)) }],
  ],
  outputDir: fileURLToPath(new URL('../../test-results/editors', import.meta.url)),
  use: { baseURL: url, locale: 'vi-VN', viewport: { width: 1440, height: 900 }, screenshot: 'only-on-failure' },
  webServer: {
    cwd: fileURLToPath(new URL('../../', import.meta.url)),
    command: 'node node_modules/vite/bin/vite.js --host localhost --port 5191 --strictPort',
    url,
    reuseExistingServer: false,
    env: {
      VITE_USE_MOCK: 'false',
      VITE_API_BASE_URL: '/be-api',
      VITE_SCHOOL_CONFIG_API: 'true',
      VITE_AUTH_MODE: 'mock', // đăng nhập Keycloak dev trực tiếp
      DEV_BE_TARGET: new URL(target).origin,
    },
  },
});
