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

    // Course data loads asynchronously; allow first-run onboarding to appear
    // before interacting with the header behind its blocking backdrop.
    const courseSelection = page.locator('.course-selection-backdrop');
    // Shared-course retrieval can take longer than initial shell rendering.
    await courseSelection.waitFor({ state: 'visible', timeout: 45_000 }).catch(() => undefined);
    if (await courseSelection.isVisible().catch(() => false)) {
      const courseOptions = page.locator('.course-selection-option input[type="checkbox"]');
      await page.waitForFunction(() => document.querySelectorAll('.course-selection-option input[type="checkbox"]').length > 0, null, { timeout: 15_000 });
      const optionCount = await courseOptions.count();
      const requiredCount = Math.min(4, optionCount);
      for (let index = 0; index < optionCount; index++) {
        const option = courseOptions.nth(index);
        const checked = await option.isChecked();
        if (index < requiredCount && !checked) await option.check({ force: true });
      }
      const saveCourses = page.getByRole('button', { name: /Save my courses/ });
      await saveCourses.waitFor({ state: 'visible', timeout: 5000 });
      await page.waitForFunction(() => {
        const save = document.querySelector<HTMLButtonElement>('.course-selection-save');
        return Boolean(save && !save.disabled);
      }, null, { timeout: 5000 });
      await saveCourses.click({ force: true });
      await courseSelection.waitFor({ state: 'detached', timeout: 5000 });
      console.log('PASS first-run course selection can be completed before header interaction');
    }
    const preferencesTrigger = page.locator('.preferences-trigger');
    if (!(await preferencesTrigger.isVisible())) throw new Error(theme + ': top-bar Preferences control is missing.');
    await preferencesTrigger.click();
    const preferencesMenu = page.locator('.preferences-menu');
    await preferencesMenu.waitFor({ state: 'visible', timeout: 5000 });
    for (const label of ['Light','Dark','Compact layout','Larger text','Reduce motion','Reduce transparency']) {
      if (!(await preferencesMenu.getByText(label, { exact: true }).isVisible())) {
        throw new Error(theme + ': Preferences is missing the ' + label + ' control.');
      }
    }
    await page.keyboard.press('Escape');
    await preferencesMenu.waitFor({ state: 'hidden', timeout: 5000 });
    console.log('PASS preferences menu exposes theme and interface controls');
    // Simulate the iOS installed-PWA mode and verify its fixed status-bar backdrop.
    await page.evaluate(() => document.documentElement.classList.add('studymate-standalone'));
    const statusEdge = await page.evaluate(() => {
      const style = getComputedStyle(document.documentElement, '::before');
      return {
        position: style.position,
        top: style.top,
        width: Number.parseFloat(style.width),
        height: Number.parseFloat(style.height),
        background: style.backgroundColor,
      };
    });
    if (statusEdge.position !== 'fixed' || Number.parseFloat(statusEdge.top) !== 0
      || statusEdge.width < 390 * 0.8 || statusEdge.height < 6) {
      throw new Error(theme + ': standalone status-bar edge is not a full-width fixed top surface: ' + JSON.stringify(statusEdge));
    }
    const edgeRgb = statusEdge.background.match(/\d+/g)?.map(Number) || [];
    if (edgeRgb.length < 3) throw new Error(theme + ': status-bar edge color is not resolved.');
    if (theme === 'dark' && edgeRgb.slice(0,3).some(channel => channel > 8)) {
      throw new Error('dark standalone status-bar edge must blend into the black AI/home canvas.');
    }
    if (theme === 'light' && !(edgeRgb[0] > 225 && edgeRgb[1] > 225 && edgeRgb[2] > 225)) {
      throw new Error('light standalone status-bar edge must blend into the pearl canvas.');
    }
    console.log('PASS ' + theme + ' standalone status-bar edge follows the theme');

    await assertNoHorizontalOverflow(page, theme + ' Home viewport has no horizontal overflow');

    // Regression-test the exact iPhone layouts reported by the student.
    // These fixture nodes use the production class names and loaded stylesheets.
    const layout = await page.evaluate(() => {
      const app = document.querySelector('.app');
      if (!app) throw new Error('StudyMate app root was not found for layout regression checks.');
      const fixture = document.createElement('div');
      fixture.style.cssText = 'position:fixed;left:0;top:0;width:min(360px,calc(100vw - 30px));visibility:hidden;pointer-events:none;z-index:-1;';
      fixture.innerHTML = `
        <section class="reminders-panel home-deadline-reminders" style="width:100%">
          <div class="reminders-panel-toggle">
            <span class="reminders-panel-icon">◷</span>
            <span class="reminders-panel-heading">
              <strong>Deadline reminders</strong>
              <small>15-day upcoming deadline tracking is on by default, with a 10-day overdue period.</small>
              <small class="reminder-notification-message">Browser notification permission granted</small>
            </span>
          </div>
          <div class="reminders-category-actions">
            <button class="reminders-category-button">Upcoming <b>0</b></button>
            <button class="reminders-category-button overdue">Overdue <b>1</b></button>
            <button class="reminders-category-button">Submission status to verify <b>7</b></button>
          </div>
        </section>
        <section class="assignment-help-current" style="width:100%;margin-top:12px">
          <div class="assignment-help-current-heading">
            <div><strong>Coursework to work on</strong><small>Academic Writing Skills</small></div>
            <button>All assignments ›</button>
          </div>
          ${['Academic Writing Skills — In-class Essay','Academic Writing Skills — Written Report','Academic Writing Skills — Presentation'].map((title, i) => `
            <button class="assignment-help-item">
              <span class="assignment-help-item-copy"><strong>${title}</strong><small>Written assessment · Due 30 Jan 2027</small></span>
              <span class="assignment-help-item-status">${i === 0 ? 'Overdue' : 'Upcoming'}</span>
            </button>`).join('')}
        </section>`;
      app.appendChild(fixture);
      const rect = el => { const r = el.getBoundingClientRect(); return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,width:r.width,height:r.height}; };
      const reminderToggle = rect(fixture.querySelector('.reminders-panel-toggle'));
      const reminderActions = rect(fixture.querySelector('.reminders-category-actions'));
      const reminderNotice = fixture.querySelector('.reminder-notification-message');
      const noticeStyle = getComputedStyle(reminderNotice);
      const assignmentHeading = rect(fixture.querySelector('.assignment-help-current-heading'));
      const rows = [...fixture.querySelectorAll('.assignment-help-item')].map(row => ({
        row: rect(row),
        copy: rect(row.querySelector('.assignment-help-item-copy')),
        status: rect(row.querySelector('.assignment-help-item-status'))
      }));
      fixture.remove();
      return {reminderToggle,reminderActions,notice:{fontSize:noticeStyle.fontSize,height:rect(reminderNotice).height},assignmentHeading,rows};
    });
    if (layout.reminderActions.top < layout.reminderToggle.bottom + 10) {
      throw new Error(theme + ': reminder counters overlap the reminder message/header.');
    }
    if (Number.parseFloat(layout.notice.fontSize) > 13 || layout.notice.height > 34) {
      throw new Error(theme + ': reminder permission message is not a compact status chip.');
    }
    if (layout.rows.length !== 3) throw new Error(theme + ': coursework assignment rows were not rendered.');
    for (let i = 0; i < layout.rows.length; i++) {
      const item = layout.rows[i];
      if (item.copy.right > item.status.left - 4) {
        throw new Error(theme + ': coursework title/date text collides with its deadline badge.');
      }
      if (item.row.height < 58) {
        throw new Error(theme + ': coursework row has insufficient vertical space.');
      }
      if (i > 0 && item.row.top < layout.rows[i - 1].row.bottom + 4) {
        throw new Error(theme + ': coursework rows overlap each other.');
      }
    }
    console.log('PASS ' + theme + ' reminder and coursework phone layouts stay separated');
    const reminderSurface = await page.evaluate(() => {
      const fixture = document.createElement('section');
      fixture.className = 'home-deadline-reminders reminders-panel';
      fixture.style.cssText = 'position:fixed;left:0;top:0;width:360px;visibility:hidden;pointer-events:none;';
      fixture.innerHTML = '<div class="reminders-panel-toggle"><span class="reminders-panel-icon">◷</span><span class="reminders-panel-heading"><strong>Deadline reminders</strong><small>Tracks deadlines due within 15 days.</small></span></div><div class="reminders-category-actions"><button class="reminders-category-button">Upcoming <b>0</b></button><button class="reminders-category-button overdue">Overdue <b>1</b></button><button class="reminders-category-button">Submission status to verify <b>7</b></button></div>';
      document.querySelector('.app').appendChild(fixture);
      const panel = fixture.getBoundingClientRect();
      const summary = fixture.querySelector('.reminders-panel-toggle');
      const summaryStyle = getComputedStyle(summary);
      const counterStyle = getComputedStyle(fixture.querySelector('.reminders-category-button'));
      const data = {
        panelRadius: parseFloat(getComputedStyle(fixture).borderTopLeftRadius),
        summaryRadius: parseFloat(summaryStyle.borderTopLeftRadius),
        summaryBorder: summaryStyle.borderTopWidth,
        summaryBackground: summaryStyle.backgroundImage,
        summaryWidth: summary.getBoundingClientRect().width,
        counterRadius: parseFloat(counterStyle.borderTopLeftRadius),
        counterBackground: counterStyle.backgroundImage,
        counterCount: fixture.querySelectorAll('.reminders-category-button').length,
        panelWidth: panel.width,
      };
      fixture.remove();
      return data;
    });
    if (reminderSurface.summaryRadius < 14 || reminderSurface.panelRadius < 18
      || reminderSurface.counterRadius < 10 || reminderSurface.summaryWidth >= reminderSurface.panelWidth) {
      throw new Error(theme + ': reminder sub-surfaces do not share the rounded inset-card hierarchy.');
    }
    if (reminderSurface.counterCount !== 3 || reminderSurface.summaryBackground === 'none'
      || reminderSurface.counterBackground === 'none') {
      throw new Error(theme + ': reminder surfaces are not fully styled.');
    }
    console.log('PASS ' + theme + ' reminder panel has matching inset and counter surfaces');



    const contentWidth = await page.locator('.app .content').evaluate(el => el.getBoundingClientRect().width);
    if (contentWidth > 390 || contentWidth < 300) throw new Error(theme + ': main content width is outside the iPhone viewport.');

    const chatLauncher = page.locator('.global-ai-chat-bubble').first();
    if (await chatLauncher.count()) {
      const launcherLayer = await chatLauncher.evaluate(el => ({
        position: getComputedStyle(el).position,
        zIndex: Number.parseInt(getComputedStyle(el).zIndex, 10),
      }));
      if (launcherLayer.position !== 'fixed' || launcherLayer.zIndex <= 9998) {
        throw new Error(theme + ': global AI launcher must remain above the full-screen Master Notes reader.');
      }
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
