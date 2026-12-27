import assert from 'node:assert/strict';
import { type Browser, chromium } from 'playwright-core';
import { preview } from 'vite';
import { personalProjects } from '../src/projects';

const LOAD_MS = 45_000;
const DRIVER_NOISE = 'GL Driver Message';
const SETTINGS = JSON.stringify({ version: 1, fullscreenOnPlay: false });

const server = await preview({ configFile: false, appType: 'mpa', preview: { port: 4173 } });
const origin = server.resolvedUrls!.local[0];

async function openPage(browser: Browser, path: string) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes(DRIVER_NOISE)) return;
    if (['error', 'warning'].includes(message.type())) problems.push(`${message.type()}: ${message.text()}`);
  });
  page.on('pageerror', (error) => problems.push(`uncaught: ${error.message}`));
  page.on('requestfailed', (request) => problems.push(`failed: ${request.url()} ${request.failure()?.errorText}`));
  page.on('response', (response) => {
    if (response.status() >= 400) problems.push(`${response.status()}: ${response.url()}`);
  });
  await page.addInitScript((settings) => {
    Object.defineProperty(navigator, 'hardwareConcurrency', { value: 2 });
    localStorage.setItem('kryo.world.settings', settings);
  }, SETTINGS);
  await page.goto(origin + path);
  return { page, problems };
}

async function checkHome(browser: Browser) {
  const html = await (await fetch(origin)).text();
  for (const { title, tagline } of personalProjects) {
    assert(html.includes(title) && html.includes(tagline.replace('&', '&amp;')), `${title} is in the raw HTML`);
  }

  const { page, problems } = await openPage(browser, '');
  const rows = page.locator('button[data-row]');
  assert.equal(await rows.count(), 8);

  await rows.first().focus();
  await page.keyboard.press('ArrowDown');
  await page.locator('button[data-row][aria-current]', { hasText: personalProjects[1].title }).waitFor();

  await page.getByRole('button', { name: `zoom ${personalProjects[1].title}` }).click();
  const lightbox = page.getByRole('dialog');
  await lightbox.waitFor();
  await page.keyboard.press('Escape');
  await lightbox.waitFor({ state: 'detached' });

  assert.deepEqual(problems, []);
  await page.close();
}

async function checkWorld(browser: Browser) {
  const html = await (await fetch(`${origin}world`)).text();
  assert(html.includes('Loading game files'), 'the loading screen is in the raw HTML');

  const { page, problems } = await openPage(browser, 'world');
  await page.getByRole('progressbar').waitFor({ state: 'detached', timeout: LOAD_MS });
  await page.getByRole('button', { name: 'Play' }).click();
  await page.waitForFunction(() => document.pointerLockElement !== null, undefined, { timeout: LOAD_MS });

  assert.deepEqual(problems, []);
}

async function checkTouch(browser: Browser) {
  const context = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${origin}world`);
  await page.getByRole('progressbar').waitFor({ state: 'detached', timeout: LOAD_MS });
  await page.getByRole('button', { name: 'Play' }).tap();

  const touch = await context.newCDPSession(page);
  const stick = page.getByTestId('stick');
  await stick.waitFor();
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 90, y: 310, id: 0 }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 90, y: 200, id: 0 }] });
  await page.getByRole('button', { name: /^Inspect/ }).waitFor({ timeout: LOAD_MS });
  const inspect = (await page.getByRole('button', { name: /^Inspect/ }).boundingBox())!;
  const held = { x: 90, y: 200, id: 0 };
  const tapped = { x: inspect.x + 10, y: inspect.y + 10, id: 1 };
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [held, tapped] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [tapped] });
  await page.getByRole('dialog').waitFor();
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.getByRole('button', { name: 'Close' }).tap();
  await page.getByRole('button', { name: 'Pause' }).tap();
  await page.getByRole('button', { name: 'Resume' }).waitFor();

  await page.getByRole('button', { name: 'Teleport' }).tap();
  await page.getByRole('button', { name: 'tracker' }).tap();
  await stick.waitFor();
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 90, y: 310, id: 0 }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 90, y: 200, id: 0 }] });
  await page.getByRole('button', { name: 'Inspect tracker' }).waitFor({ timeout: LOAD_MS });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

  assert.deepEqual(errors, []);
  await context.close();
}

async function checkCrash(browser: Browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.route('**/assets/World-*.js', (route) => route.abort());
  await page.goto(`${origin}world`);
  await page.getByRole('button', { name: 'Reload' }).waitFor();
  await page.close();
}

const executablePath = process.env.CHROME_PATH;
const browser = await chromium.launch({
  ...(executablePath ? { executablePath } : { channel: 'chrome' }),
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

const results = await Promise.all(
  [checkHome, checkWorld, checkTouch, checkCrash].map(async (check) => {
    try {
      await check(browser);
      console.log(`PASS ${check.name}`);
      return true;
    } catch (error) {
      console.error(`FAIL ${check.name}`, error);
      return false;
    }
  })
);

await browser.close();
await server.close();
process.exit(results.every(Boolean) ? 0 : 1);
