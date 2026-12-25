// Opens the sim in a real browser and lets a script play it. For tests and pictures; needs Playwright.
//   const { page, shot, close } = await open('quality=low&still');
//   With `still` in the address nothing moves by itself: page.evaluate(() => { for (...) sim.tick(1/60); sim.draw(1/60); })
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

export async function open(query = '', { width = 960, height = 540, scale = 1 } = {}) {
  const { chromium } = createRequire(import.meta.url)('playwright'), server = await serve(), browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale }), errors = [];
  page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${server.address().port}/?${query}`); await page.waitForFunction(() => window.sim?.ready || window.sim?.stopped, null, { timeout: 180000 });
  return { page, errors, shot: async (path) => { await page.waitForTimeout(150); await page.screenshot({ path }); }, close: async () => { await browser.close(); server.close(); } };
}
