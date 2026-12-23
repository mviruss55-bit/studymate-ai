import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { webkit } from 'playwright';

const baseUrl = 'http://127.0.0.1:5173';
const server = spawn('npm', ['run', 'dev', '--', '--host', '127.0.0.1'], {
  stdio: 'ignore',
  env: process.env,
});
let browser;

async function waitForServer() {
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(baseUrl);
      if (response.ok) return;
    } catch {
      // Vite is still starting.
    }
    await delay(500);
  }
  throw new Error('Vite did not become ready for WebKit mobile QA.');
}

async function assertNoHorizontalOverflow(page, label) {
  const metrics = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
  }));
  if (metrics.document > metrics.viewport + 2) {
    throw new Error(label + ': horizontal overflow (' + metrics.document + 'px > ' + metrics.viewport + 'px).');
  }
  console.log('PASS ' + label);
}

try {
  await waitForServer();
  browser = await webkit.launch({ headless: true });

  for (const theme of ['light', 'dark']) {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'reduce',
    });
    await context.addInitScript(value => {
      localStorage.setItem('studymate-theme', value);
    }, theme);
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await page.waitForSelector('.lg-header', { timeout: 20_000 });
    await page.waitForTimeout(700);

    const actualTheme = await page.evaluate(() => document.documentElement.dataset.studymateTheme);
    if (actualTheme !== theme) throw new Error('Expected ' + theme + ' theme, got ' + actualTheme + '.');
    console.log('PASS iPhone-sized WebKit renders ' + theme + ' theme');
    await assertNoHorizontalOverflow(page, theme + ' Home viewport has no horizontal overflow');

    const contentWidth = await page.locator('.app .content').evaluate(el => el.getBoundingClientRect().width);
    if (contentWidth > 390 || contentWidth < 300) throw new Error(theme + ': main content width is outside the iPhone viewport.');

    const chatLauncher = page.locator('.global-ai-chat-bubble').first();
    if (await chatLauncher.count()) {
      await chatLauncher.click({ force: true });
      await page.waitForSelector('.floating-ai-chat.sm-chat-sheet', { timeout: 10_000 });
      const chat = page.locator('.floating-ai-chat.sm-chat-sheet');
      const chatWidth = await chat.evaluate(el => el.getBoundingClientRect().width);
      if (chatWidth > 390 + 2) throw new Error(theme + ': chat sheet exceeds iPhone viewport width.');

      const messagePane = page.locator('.floating-ai-chat-messages');
      const overflowY = await messagePane.evaluate(el => getComputedStyle(el).overflowY);
      if (overflowY !== 'auto' && overflowY !== 'scroll') throw new Error(theme + ': long chat messages are not vertically scrollable.');

      const headerTitle = page.locator('.sm-ai-header-title');
      if (!(await headerTitle.isVisible())) throw new Error(theme + ': centered StudyMate AI chat title is missing.');
      const headerLayout = await page.locator('.floating-ai-chat.sm-chat-sheet > .floating-ai-chat-header').evaluate(el => getComputedStyle(el).gridTemplateColumns);
      if (!headerLayout) throw new Error(theme + ': compact chat header layout is missing.');

      const minimize = page.locator('.sm-ai-minimize-chat');
      if (!(await minimize.isVisible())) throw new Error(theme + ': chat minimize control is missing.');
      await minimize.click();
      await page.waitForSelector('.floating-ai-chat.sm-chat-sheet', { state: 'detached', timeout: 5000 });
      console.log('PASS ' + theme + ' chat scroll, title and minimise behaviour');
    } else {
      throw new Error('The floating StudyMate AI launcher was not rendered.');
    }

    if (pageErrors.length) throw new Error(theme + ' browser page errors: ' + pageErrors.join(' | '));
    await context.close();
  }
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
