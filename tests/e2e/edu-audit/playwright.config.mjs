import { defineConfig } from '@playwright/test';
import editors from '../playwright.editors.config.mjs';
if (
  process.env.E2E_COVERAGE_CLONE !== process.env.E2E_PG_DB ||
  !/^eduqa_[a-z0-9_]+$/.test(process.env.E2E_PG_DB) ||
  (process.env.E2E_KC_TOKEN_URL && !/^http:\/\/(localhost|127\.0\.0\.1):\d+\//.test(process.env.E2E_KC_TOKEN_URL))
) {
  throw new Error('Chỉ chạy với Keycloak local và bản sao SQL tạm đã xác nhận bằng E2E_COVERAGE_CLONE.');
}
export default defineConfig({
  ...editors,
  testDir: '.',
  testMatch: '**/*.spec.mjs',
  reporter: 'list',
  outputDir: '../../../test-results/coverage',
});
