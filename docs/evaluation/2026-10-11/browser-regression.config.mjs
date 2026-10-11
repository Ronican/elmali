import { defineConfig } from '../../../node_modules/@playwright/test/index.mjs';
export default defineConfig({testDir:new URL('../../../tests',import.meta.url).pathname,testMatch:'music-evaluation-browser.spec.ts',
  workers:1,timeout:30000,use:{trace:'retain-on-failure'}});
