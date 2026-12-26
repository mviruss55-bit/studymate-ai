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

  // Reproduce iOS Home Screen launch independently from browser mode, including
  // a first-read localStorage failure. Standalone detection must still succeed.
  const standaloneContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  });
  await standaloneContext.addInitScript(() => {
    const nativeStorage = window.localStorage;
    let denyFirstRead = true;
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        if (denyFirstRead) {
          denyFirstRead = false;
          throw new Error('Simulated iOS first-launch storage restriction');
        }
        return nativeStorage;
      },
    });
    Object.defineProperty(navigator, 'standalone', {
      configurable: true,
      value: true,
    });
  });
  const standalonePage = await standaloneContext.newPage();
  const standaloneErrors = [];
  standalonePage.on('pageerror', error => standaloneErrors.push(error.message));
  await standalonePage.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 30_000 });
  await standalonePage.waitForSelector('.lg-header', { timeout: 20_000 });
  const standaloneBoot = await standalonePage.evaluate(() => {
    const root = document.documentElement;
    const app = document.querySelector('#root > .app');
    const main = app?.querySelector(':scope > .main');
    const header = main?.querySelector(':scope > .lg-header');
    const rootStyle = getComputedStyle(root);
    const bodyStyle = getComputedStyle(document.body);
    const appStyle = app ? getComputedStyle(app) : null;
    const mainStyle = main ? getComputedStyle(main) : null;
    const headerStyle = header ? getComputedStyle(header) : null;
    const box = element => {
      const r = element?.getBoundingClientRect();
      return r ? { top:r.top, bottom:r.bottom, width:r.width, height:r.height } : null;
    };
    return {
      standalone: root.classList.contains('studymate-standalone'),
      displayMode: root.dataset.appDisplayMode,
      themeFallback: root.dataset.studymateTheme,
      rootMinHeight: rootStyle.minHeight,
      bodyMinHeight: bodyStyle.minHeight,
      appMinHeight: appStyle?.minHeight || '',
      appIsolation: appStyle?.isolation || '',
      mainPaddingTop: Number.parseFloat(mainStyle?.paddingTop || '0'),
      mainPaddingBottom: Number.parseFloat(mainStyle?.paddingBottom || '0'),
      headerPosition: headerStyle?.position || '',
      header: box(header),
      viewport: { width:innerWidth, height:innerHeight },
      documentWidth: Math.max(root.scrollWidth, document.body.scrollWidth),
      standaloneShellApplied: getComputedStyle(root).getPropertyValue('--studymate-standalone-shell').trim() === 'ready',
    };
  });
  if (!standaloneBoot.standalone || standaloneBoot.displayMode !== 'standalone'
    || standaloneBoot.themeFallback !== 'light'
    || standaloneBoot.headerPosition !== 'fixed'
    || !standaloneBoot.header || standaloneBoot.header.top > 1
    || standaloneBoot.mainPaddingTop < standaloneBoot.header.height - 2
    || standaloneBoot.mainPaddingBottom < 110
    || standaloneBoot.documentWidth > standaloneBoot.viewport.width + 2
    || !standaloneBoot.standaloneShellApplied
    || standaloneErrors.length) {
    throw new Error('iOS Home Screen boot/layout did not remain stable when first-launch theme storage is unavailable: '
      + JSON.stringify({ standaloneBoot, standaloneErrors }));
  }
  console.log('PASS iOS Home Screen mode is detected independently of storage and receives the dedicated standalone shell');
  await standaloneContext.close();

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
    const browserMode = await page.evaluate(() => ({
      classPresent: document.documentElement.classList.contains('studymate-standalone'),
      mode: document.documentElement.dataset.appDisplayMode,
    }));
    if (browserMode.classPresent || browserMode.mode !== 'browser') {
      throw new Error(theme + ': normal Safari/browser mode must not receive standalone-only layout rules: ' + JSON.stringify(browserMode));
    }
    const viewportMeta = await page.locator('meta[name="viewport"]').getAttribute('content') || '';
    if (!viewportMeta.includes('interactive-widget=resizes-content')) {
      throw new Error(theme + ': installed iPhone app does not request layout-viewport resizing when the keyboard opens: ' + viewportMeta);
    }
    console.log('PASS iPhone-sized WebKit renders ' + theme + ' theme with keyboard-resizing viewport metadata');

    const pwaBrand = await page.evaluate(async () => {
      const touchIcon = document.querySelector('link[rel="apple-touch-icon"]');
      const favicon = document.querySelector('link[rel="icon"][type="image/png"]');
      const manifestLink = document.querySelector('link[rel="manifest"]');
      const manifestResponse = manifestLink ? await fetch(manifestLink.href, { cache: 'no-store' }) : null;
      const manifest = manifestResponse?.ok ? await manifestResponse.json() : null;
      const iconHref = touchIcon?.href || '';
      const iconResponse = iconHref ? await fetch(iconHref, { cache: 'no-store' }) : null;
      const brandImage = document.querySelector('.studymate-ai-logo img');
      const chatbotImage = document.querySelector('.studymate-ai-chatbot-icon img');
      return {
        touchIconHref: touchIcon?.getAttribute('href') || '',
        touchIconLoaded: Boolean(iconResponse?.ok && iconResponse.headers.get('content-type')?.includes('image/png')),
        faviconHref: favicon?.getAttribute('href') || '',
        manifestDisplay: manifest?.display || '',
        manifestIcons: Array.isArray(manifest?.icons) ? manifest.icons.map(icon => ({ src: icon.src, sizes: icon.sizes, type: icon.type })) : [],
        officialMarkRendered: Boolean(brandImage?.complete && brandImage.naturalWidth > 0 && brandImage.currentSrc.includes('/brand/apple-touch-icon.png')),
        chatbotMascotRendered: Boolean(chatbotImage?.complete && chatbotImage.naturalWidth > 0 && chatbotImage.currentSrc.includes('/brand/studymate-chatbot-avatar.webp')),
      };
    });
    if (!pwaBrand.touchIconHref.includes('/brand/apple-touch-icon.png')
      || !pwaBrand.touchIconLoaded
      || !pwaBrand.faviconHref.includes('/brand/apple-touch-icon.png')
      || pwaBrand.manifestDisplay !== 'standalone'
      || !pwaBrand.manifestIcons.some(icon => icon.src.includes('/brand/apple-touch-icon.png') && icon.type === 'image/png')
      || !pwaBrand.officialMarkRendered
      || !pwaBrand.chatbotMascotRendered) {
      throw new Error(theme + ': approved StudyMate logo, chatbot mascot and Home Screen icon must all render: ' + JSON.stringify(pwaBrand));
    }
    console.log('PASS ' + theme + ' approved StudyMate logo, separate robot chatbot avatar and Home Screen PNG icon load');

    // The physical device uses the installed PWA/standalone display mode.
    // Simulate its html class so the root-level status-bar backdrop is present.
    await page.evaluate(() => {
      document.documentElement.classList.add('studymate-standalone');
      document.documentElement.dataset.appDisplayMode = 'standalone';
    });
    const standaloneLayers = await page.evaluate(() => {
      const app = document.querySelector('#root > .app');
      const backdrop = getComputedStyle(document.documentElement, '::before');
      const appStyle = app ? getComputedStyle(app) : null;
      return {
        standalone: document.documentElement.classList.contains('studymate-standalone'),
        backdropZ: Number.parseInt(backdrop.zIndex, 10),
        appZ: appStyle ? Number.parseInt(appStyle.zIndex, 10) : NaN,
        appPosition: appStyle?.position ?? 'missing',
        appIsolation: appStyle?.isolation ?? 'missing',
      };
    });
    if (!standaloneLayers.standalone || !Number.isFinite(standaloneLayers.backdropZ)
      || !Number.isFinite(standaloneLayers.appZ)
      || standaloneLayers.appZ <= standaloneLayers.backdropZ
      || standaloneLayers.appPosition !== 'relative'
      || standaloneLayers.appIsolation !== 'isolate') {
      throw new Error(theme + ': standalone status-bar backdrop is stacked above the StudyMate app: ' + JSON.stringify(standaloneLayers));
    }
    console.log('PASS ' + theme + ' installed-app shell is stacked above the status-bar backdrop');

    const headerMetrics = await page.locator('.app .main > .lg-header').evaluate(el => {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      const brand = el.querySelector('.mobilebrand');
      const brandStyle = brand ? getComputedStyle(brand) : null;
      const title = document.querySelector('.app .main > .content h1');
      const titleRect = title?.getBoundingClientRect();
      return {
        top: rect.top,
        bottom: rect.bottom,
        height: rect.height,
        position: style.position,
        brandVisible: Boolean(brand && brandStyle?.display !== 'none' && brandStyle?.visibility !== 'hidden' && brandRectVisible(brand)),
        titleTop: titleRect?.top ?? null,
        titleGap: titleRect ? titleRect.top - rect.bottom : null,
        background: style.backgroundColor,
      };
      function brandRectVisible(node) {
        const box = node.getBoundingClientRect();
        return box.width > 0 && box.height > 0 && box.bottom > 0 && box.top < innerHeight;
      }
    });
    const titleGap = headerMetrics.titleGap;
    if (headerMetrics.top > 1 || headerMetrics.position !== 'fixed'
      || headerMetrics.height < 50 || headerMetrics.height > 140
      || !headerMetrics.brandVisible || titleGap === null || titleGap < 8 || titleGap > 85) {
      throw new Error(theme + ': iPhone toolbar/Home title geometry is incorrect: ' + JSON.stringify(headerMetrics));
    }
    console.log('PASS ' + theme + ' fixed iPhone header, visible brand and bounded Home-title gap');

    const preferencesTrigger = page.locator('.preferences-trigger');
    if (!(await preferencesTrigger.isVisible())) throw new Error(theme + ': top-bar Preferences control is missing.');
    await preferencesTrigger.evaluate((element) => element.click());
    if (await preferencesTrigger.getAttribute('aria-expanded') !== 'true') {
      throw new Error(theme + ': Preferences trigger did not open its menu.');
    }
    const preferencesMenu = page.locator('.preferences-menu');
    await preferencesMenu.waitFor({ state: 'visible', timeout: 5000 });
    for (const label of ['Light','Dark','Compact layout','Larger text','Reduce motion','Reduce transparency']) {
      if (!(await preferencesMenu.getByText(label, { exact: true }).isVisible())) {
        throw new Error(theme + ': Preferences is missing the ' + label + ' control.');
      }
    }
    const largerTextToggle = preferencesMenu.locator('.preferences-switch-row').filter({ hasText: 'Larger text' }).locator('input[type="checkbox"]');
    await largerTextToggle.evaluate(el => { el.click(); });
    await page.waitForFunction(() => document.documentElement.dataset.studymateText === 'large');
    const largeTextState = await page.evaluate(() => ({
      enabled: document.documentElement.dataset.studymateText === 'large',
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    }));
    if (!largeTextState.enabled || largeTextState.overflow) {
      throw new Error(theme + ': Larger text preference did not apply cleanly: ' + JSON.stringify(largeTextState));
    }
    await largerTextToggle.evaluate(el => { el.click(); });
    await page.waitForFunction(() => document.documentElement.dataset.studymateText === 'normal');
    const reducedTransparencyToggle = preferencesMenu.locator('.preferences-switch-row')
      .filter({ hasText: 'Reduce transparency' }).locator('input[type="checkbox"]');
    await reducedTransparencyToggle.evaluate(el => { el.click(); });
    await page.waitForFunction(() => document.documentElement.dataset.studymateTransparency === 'reduced');
    await page.keyboard.press('Escape');
    await preferencesMenu.waitFor({ state: 'hidden', timeout: 5000 });
    console.log('PASS preferences controls update device state and Larger text causes no horizontal overflow');
    // Simulate the iOS installed-PWA mode and verify its fixed status-bar backdrop.
    await page.evaluate(() => {
      document.documentElement.classList.add('studymate-standalone');
      document.documentElement.dataset.appDisplayMode = 'standalone';
    });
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

    const standaloneShell = await page.evaluate(() => {
      const root = document.documentElement;
      const app = document.querySelector('#root > .app');
      const main = app?.querySelector(':scope > .main');
      const header = main?.querySelector(':scope > .lg-header');
      const dock = document.querySelector('.lg-dock-wrap');
      const launcher = document.querySelector('[data-global-ai-launcher="true"]');
      const box = element => {
        const r = element?.getBoundingClientRect();
        return r ? { top:r.top, bottom:r.bottom, width:r.width, height:r.height } : null;
      };
      return {
        mode: root.dataset.appDisplayMode || (root.classList.contains('studymate-standalone') ? 'standalone' : 'browser'),
        viewport: { width:innerWidth, height:innerHeight },
        app: box(app),
        main: box(main),
        header: box(header),
        dock: box(dock),
        launcher: box(launcher),
        mainPaddingTop: Number.parseFloat(getComputedStyle(main).paddingTop),
        mainPaddingBottom: Number.parseFloat(getComputedStyle(main).paddingBottom),
        documentWidth: Math.max(root.scrollWidth, document.body.scrollWidth),
      };
    });
    if (standaloneShell.mode !== 'standalone'
      || !standaloneShell.app || standaloneShell.app.height < standaloneShell.viewport.height - 2
      || !standaloneShell.main || !standaloneShell.header
      || standaloneShell.header.top > 1
      || standaloneShell.header.height > 140
      || standaloneShell.mainPaddingTop < standaloneShell.header.height - 2
      || standaloneShell.mainPaddingBottom < 110
      || (standaloneShell.dock && (standaloneShell.dock.top < 0 || standaloneShell.dock.bottom > standaloneShell.viewport.height + 2))
      || (standaloneShell.launcher && (standaloneShell.launcher.top < 0 || standaloneShell.launcher.bottom > standaloneShell.viewport.height + 2))
      || standaloneShell.documentWidth > standaloneShell.viewport.width + 2) {
      throw new Error(theme + ': installed Home Screen shell must fill the viewport, reserve its header and keep floating controls inside safe bounds: '
        + JSON.stringify(standaloneShell));
    }
    console.log('PASS ' + theme + ' standalone shell fills the iPhone viewport with header, dock and assistant inside safe bounds');

    await assertNoHorizontalOverflow(page, theme + ' Home viewport has no horizontal overflow');
    const mobileBrandSurface = await page.locator('.mobilebrand .studymate-ai-logo').evaluate(el => {
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return {
        width: rect.width,
        height: rect.height,
        borderWidth: style.borderTopWidth,
        background: style.backgroundColor,
        shadow: style.boxShadow,
        cornerRadius: Number.parseFloat(style.borderTopLeftRadius),
        overflow: style.overflow,
        clipPath: style.clipPath,
      };
    });
    if (mobileBrandSurface.width < 38 || mobileBrandSurface.height < 38
      || mobileBrandSurface.borderWidth !== '0px'
      || mobileBrandSurface.background !== 'rgba(0, 0, 0, 0)'
      || mobileBrandSurface.shadow !== 'none'
      || mobileBrandSurface.cornerRadius < 7
      || mobileBrandSurface.overflow !== 'hidden'
      || !mobileBrandSurface.clipPath.includes('round')) {
      throw new Error(theme + ': approved header logo must blend directly into the header without a second tile: ' + JSON.stringify(mobileBrandSurface));
    }
    console.log('PASS ' + theme + ' mobile brand mark has no secondary tile');

    const coursePickerLayout = await page.evaluate(() => {
      const fixture = document.createElement('div');
      fixture.className = 'manager-auth-backdrop course-selection-backdrop';
      fixture.innerHTML = `
        <section class="manager-auth-card course-selection-card">
          <span class="manager-auth-kicker">PERSONALISE YOUR STUDY SPACE</span>
          <div class="manager-auth-icon">✦</div>
          <h2>Choose your courses for this academic year</h2>
          <p class="course-selection-description">Select the four courses you are studying. We will remember your choices on this device.</p>
          <div class="course-selection-progress"><span>YOUR COURSES</span><strong>2 <i>/ 4 selected</i></strong></div>
          <div class="course-selection-list">
            <label class="course-selection-option"><input type="checkbox"><span class="course-selection-option-copy"><strong>Academic Writing Skills and Professional Communication</strong><small>ENG101-BBM40,BHRM25</small></span><span class="course-selection-check"></span></label>
            <label class="course-selection-option"><input type="checkbox"><span class="course-selection-option-copy"><strong>Human Resource Development and Organisational Behaviour</strong><small>HRM101-BHRM25</small></span><span class="course-selection-check"></span></label>
          </div>
        </section>`;
      document.body.appendChild(fixture);
      const card = fixture.querySelector('.course-selection-card');
      const heading = card.querySelector('h2');
      const description = card.querySelector('.course-selection-description');
      const options = [...card.querySelectorAll('.course-selection-option')];
      const bounds = el => {
        const r = el.getBoundingClientRect();
        return { left:r.left, right:r.right, width:r.width, scrollWidth:el.scrollWidth, clientWidth:el.clientWidth };
      };
      const result = {
        viewport: document.documentElement.clientWidth,
        documentWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
        card: bounds(card),
        heading: bounds(heading),
        description: bounds(description),
        options: options.map(bounds),
      };
      fixture.remove();
      return result;
    });
    const withinViewport = box => box.left >= -1 && box.right <= coursePickerLayout.viewport + 1;
    if (!withinViewport(coursePickerLayout.card)
      || coursePickerLayout.card.width > 460 + 1
      || coursePickerLayout.heading.scrollWidth > coursePickerLayout.heading.clientWidth + 1
      || coursePickerLayout.description.scrollWidth > coursePickerLayout.description.clientWidth + 1
      || coursePickerLayout.options.some(option => !withinViewport(option)
        || option.scrollWidth > option.clientWidth + 1)
      || coursePickerLayout.documentWidth > coursePickerLayout.viewport + 2) {
      throw new Error(theme + ': first-run course picker must fit the iPhone viewport and wrap long labels: ' + JSON.stringify(coursePickerLayout));
    }
    console.log('PASS ' + theme + ' course picker fits the iPhone viewport without clipped titles');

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
              <small>Tracks deadlines due within 15 days; overdue items remain visible for 10 days.</small>
              <div class="reminder-notification-row">
                <strong>Background notifications</strong>
                <button class="reminder-notification-toggle" aria-pressed="false"><span>Off</span><span class="reminder-notification-switch"><i></i></span></button>
              </div>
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
      const notificationRow = rect(fixture.querySelector('.reminder-notification-row'));
      const notificationToggle = rect(fixture.querySelector('.reminder-notification-toggle'));
      const assignmentHeading = rect(fixture.querySelector('.assignment-help-current-heading'));
      const rows = [...fixture.querySelectorAll('.assignment-help-item')].map(row => ({
        row: rect(row),
        copy: rect(row.querySelector('.assignment-help-item-copy')),
        status: rect(row.querySelector('.assignment-help-item-status'))
      }));
      fixture.remove();
      return {reminderToggle,reminderActions,notificationRow,notificationToggle,assignmentHeading,rows};
    });
    if (layout.reminderActions.top < layout.reminderToggle.bottom + 10) {
      throw new Error(theme + ': reminder counters overlap the reminder message/header.');
    }
    if (layout.notificationToggle.height < 32 || layout.notificationToggle.height > 44
      || layout.notificationRow.right > 360 || layout.notificationToggle.left < layout.notificationRow.left) {
      throw new Error(theme + ': single background notification On/Off switch is not compact or contained.');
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

    const chatLauncher = page.locator('[data-global-ai-launcher="true"].global-ai-chat-bubble');
    if (await chatLauncher.count() !== 1) throw new Error(theme + ': exactly one app-wide AI launcher must be mounted.');
    await chatLauncher.waitFor({ state: 'visible', timeout: 5000 });
    const homeBox = await chatLauncher.boundingBox();
    if (!homeBox || homeBox.x < 0 || homeBox.y < 0 || homeBox.x + homeBox.width > 390 || homeBox.y + homeBox.height > 844) {
      throw new Error(theme + ': global AI launcher is off-screen on Home: ' + JSON.stringify(homeBox));
    }

    await page.evaluate(() => {
      document.documentElement.classList.add('studymate-master-notes-open');
      const reader = document.createElement('div');
      reader.id = 'ci-master-notes-reader';
      reader.className = 'master-notes-window is-expanded';
      reader.style.cssText = 'position:fixed;inset:0;z-index:2147483000;pointer-events:auto;background:rgba(0,0,0,.2)';
      document.body.appendChild(reader);
    });
    const launcherState = await chatLauncher.evaluate(el => {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return {
        position: style.position,
        zIndex: Number.parseInt(style.zIndex, 10),
        display: style.display,
        visibility: style.visibility,
        opacity: Number.parseFloat(style.opacity),
        pointerEvents: style.pointerEvents,
        borderRadius: style.borderRadius,
        right: Math.round(innerWidth - rect.right),
        bottom: Math.round(innerHeight - rect.bottom),
        width: rect.width,
        height: rect.height,
        aspectRatio: rect.width / Math.max(1, rect.height),
        core: (() => {
          const core = el.querySelector('.sm-ai-launcher-core');
          if (!core) return null;
          const r = core.getBoundingClientRect();
          return { borderRadius: getComputedStyle(core).borderRadius, width: r.width, height: r.height };
        })(),
        receivesPointer: hit === el || el.contains(hit),
      };
    });
    if (launcherState.position !== 'fixed' || launcherState.zIndex <= 2147483000
      || launcherState.display === 'none' || launcherState.visibility === 'hidden'
      || launcherState.opacity < 0.95 || launcherState.pointerEvents === 'none'
      || launcherState.width < 44 || launcherState.height < 44
      || Math.abs(launcherState.width - launcherState.height) > 1.5
      || launcherState.borderRadius !== '50%'
      || Math.abs(launcherState.aspectRatio - 1) > 0.03
      || !launcherState.core || launcherState.core.borderRadius !== '50%'
      || Math.abs(launcherState.core.width - launcherState.core.height) > 1.5
      || launcherState.right > 24 || launcherState.bottom < 90 || launcherState.bottom > 150
      || !launcherState.receivesPointer) {
      throw new Error(theme + ': global AI launcher must be docked, visible and tappable above the real Master Notes z-index: ' + JSON.stringify(launcherState));
    }
    // Open chat while the simulated full-screen Master Notes reader is still
    // present. This catches portal stacking bugs that can hide the chat top row.
    await chatLauncher.click();
    await page.waitForSelector('.floating-ai-chat.sm-chat-sheet', { timeout: 10_000 });
    const masterNotesChatStack = await page.evaluate(() => {
      const panel = document.querySelector('.floating-ai-chat.sm-chat-sheet');
      const header = panel?.querySelector(':scope > .floating-ai-chat-header');
      const title = header?.querySelector('.sm-ai-header-title');
      const titleRect = title?.getBoundingClientRect();
      const panelZ = Number.parseInt(getComputedStyle(panel).zIndex, 10);
      const overlay = document.getElementById('ci-master-notes-reader');
      const overlayZ = Number.parseInt(getComputedStyle(overlay).zIndex, 10);
      const hit = titleRect
        ? document.elementFromPoint(titleRect.left + titleRect.width / 2, titleRect.top + titleRect.height / 2)
        : null;
      return {
        title: title?.textContent?.trim(),
        headerVisible: Boolean(header && getComputedStyle(header).visibility === 'visible'
          && header.getBoundingClientRect().height >= 68),
        titleVisible: Boolean(titleRect && titleRect.width > 0 && titleRect.height > 0),
        panelZ,
        overlayZ,
        titleReceivesHit: Boolean(header && hit && header.contains(hit)),
      };
    });
    if (masterNotesChatStack.title !== 'StudyMate AI' || !masterNotesChatStack.headerVisible
      || !masterNotesChatStack.titleVisible || masterNotesChatStack.panelZ <= masterNotesChatStack.overlayZ
      || !masterNotesChatStack.titleReceivesHit) {
      throw new Error(theme + ': AI chat header must remain visible and on top of expanded Master Notes: ' + JSON.stringify(masterNotesChatStack));
    }
    console.log('PASS ' + theme + ' AI chat top row stays visible above expanded Master Notes');
    await page.evaluate(() => {
      document.getElementById('ci-master-notes-reader')?.remove();
      document.documentElement.classList.remove('studymate-master-notes-open');
    });
    const chat = page.locator('.floating-ai-chat.sm-chat-sheet');
    const chatGeometry = await chat.evaluate(el => {
      const r = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return { x:r.x, y:r.y, width:r.width, height:r.height, position:style.position, borderRadius:style.borderRadius };
    });
    if (chatGeometry.width > 390 + 2 || chatGeometry.position !== 'fixed'
      || chatGeometry.y > 1 || chatGeometry.height < 800
      || chatGeometry.borderRadius !== '0px') {
      throw new Error(theme + ': standalone AI chat sheet must occupy the installed app viewport edge-to-edge: ' + JSON.stringify(chatGeometry));
    }

    const messagePane = page.locator('.floating-ai-chat-messages');
    const overflowY = await messagePane.evaluate(el => getComputedStyle(el).overflowY);
    if (overflowY !== 'auto' && overflowY !== 'scroll') throw new Error(theme + ': long chat messages are not vertically scrollable.');

    const chatHeader = page.locator('.floating-ai-chat.sm-chat-sheet > .floating-ai-chat-header');
    const headerTitle = page.locator('.sm-ai-header-title');
    const headerLogo = page.locator('.sm-ai-header-logo');
    const minimize = page.locator('.sm-ai-minimize-chat');
    const clear = page.locator('.sm-ai-clear-chat');
    const headerGeometry = await chatHeader.evaluate(el => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      const panel = el.parentElement.getBoundingClientRect();
      const title = el.querySelector('.sm-ai-header-title')?.getBoundingClientRect();
      const logoElement = el.querySelector('.sm-ai-header-logo');
      const logo = logoElement?.getBoundingClientRect();
      const logoStyle = logoElement ? getComputedStyle(logoElement) : null;
      const brand = el.querySelector('.sm-ai-header-brand')?.getBoundingClientRect();
      const min = el.querySelector('.sm-ai-minimize-chat')?.getBoundingClientRect();
      const clr = el.querySelector('.sm-ai-clear-chat')?.getBoundingClientRect();
      return {
        left: r.left, right: r.right,
        top: r.top, bottom: r.bottom, height: r.height,
        panelTop: panel.top, panelBottom: panel.bottom,
        display: s.display, position: s.position, flexShrink: s.flexShrink,
        visibility: s.visibility, opacity: Number.parseFloat(s.opacity),
        title: title ? { x: title.x, y: title.y, width: title.width, height: title.height } : null,
        logo: logo ? { x: logo.x, y: logo.y, width: logo.width, height: logo.height } : null,
        brand: brand ? { x: brand.x, y: brand.y, width: brand.width, height: brand.height } : null,
        logoOverflow: logoStyle?.overflow || '',
        logoRadius: logoStyle?.borderTopLeftRadius || '',
        logoClip: logoStyle?.clipPath || '',
        minimize: min ? { x: min.x, y: min.y, width: min.width, height: min.height } : null,
        clear: clr ? { x: clr.x, y: clr.y, width: clr.width, height: clr.height } : null,
      };
    });
    const insideHeader = (r, minWidth = 26, minHeight = 26) => Boolean(r
      && r.width >= minWidth && r.height >= minHeight
      && r.x >= headerGeometry.left - 1 && r.x + r.width <= headerGeometry.right + 1
      && r.y >= headerGeometry.top - 1 && r.y + r.height <= headerGeometry.bottom + 1
      && r.y + r.height > 0 && r.y < 844);
    const titleText = (await headerTitle.textContent())?.trim();
    if (headerGeometry.display !== 'grid' || headerGeometry.position !== 'relative'
      || headerGeometry.flexShrink !== '0' || headerGeometry.height < 68
      || headerGeometry.top < -1 || headerGeometry.top > 4
      || headerGeometry.visibility !== 'visible' || headerGeometry.opacity < .95
      || titleText !== 'StudyMate AI'
      || !insideHeader(headerGeometry.title, 60, 14)
      || !insideHeader(headerGeometry.logo, 36, 36)
      || !insideHeader(headerGeometry.brand, 100, 26)
      || !insideHeader(headerGeometry.minimize, 32, 32)
      || !insideHeader(headerGeometry.clear, 32, 32)
      || Math.abs((headerGeometry.brand.x + headerGeometry.brand.width / 2) - (headerGeometry.left + headerGeometry.width / 2)) > 12
      || headerGeometry.minimize.x + headerGeometry.minimize.width > headerGeometry.left + 54
      || headerGeometry.clear.x < headerGeometry.left + headerGeometry.width * 0.78
      || headerGeometry.clear.x + headerGeometry.clear.width < headerGeometry.right - 54
      || headerGeometry.logoOverflow !== 'hidden'
      || !headerGeometry.logoClip.includes('round')
      || !headerGeometry.logoRadius) {

      throw new Error(theme + ': StudyMate AI chat top row is missing, clipped or outside the visible sheet: ' + JSON.stringify(headerGeometry));
    }
    if (!(await headerTitle.isVisible()) || !(await headerLogo.isVisible())
      || !(await minimize.isVisible()) || !(await clear.isVisible())) {
      throw new Error(theme + ': AI chat brand or top controls are not visible.');
    }
    console.log('PASS ' + theme + ' chat centred mascot/name, right-side clear action and rounded corners remain visible');

    const assistantIdentity = await page.evaluate(() => {
      const pane = document.querySelector('.floating-ai-chat.sm-chat-sheet .floating-ai-chat-messages');
      if (!pane) throw new Error('AI transcript pane is missing.');
      const article = document.createElement('article');
      article.className = 'floating-ai-chat-message assistant sm-msg sm-msg--ai';
      const label = document.createElement('small');
      label.className = 'sm-ai-message-brand';
      label.textContent = 'StudyMate AI';
      const message = document.createElement('div');
      message.className = 'chat-markdown';
      message.textContent = 'This is a sample assistant response.';
      article.append(label, message);
      pane.appendChild(article);
      const result = {
        text: label.textContent.trim(),
        iconCount: label.querySelectorAll('img, svg, .studymate-ai-chatbot-icon').length,
        display: getComputedStyle(label).display,
        fontSize: Number.parseFloat(getComputedStyle(label).fontSize),
      };
      article.remove();
      return result;
    });
    if (assistantIdentity.text !== 'StudyMate AI' || assistantIdentity.iconCount !== 0
      || assistantIdentity.display !== 'block' || assistantIdentity.fontSize < 11) {
      throw new Error(theme + ': assistant reply bubble must show the StudyMate AI name only: ' + JSON.stringify(assistantIdentity));
    }
    console.log('PASS ' + theme + ' assistant reply bubble uses name-only sender identity');

    // Exercise the actual iOS focus path. Keep screen.height at the full
    // device height while WebKit shrinks the layout and visual viewports.
    const keyboardInput = page.locator('.floating-ai-chat.sm-chat-sheet .floating-ai-chat-composer textarea');
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'userAgent', {
        configurable: true,
        value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
      });
      try { Object.defineProperty(window.screen, 'height', { configurable: true, value: 844 }); } catch {}
    });
    await page.setViewportSize({ width: 390, height: 500 });
    await keyboardInput.focus();
    await page.waitForFunction(() => document.documentElement.classList.contains('studymate-keyboard-open'), { timeout: 5000 });
    const backgroundScrollLock = await page.evaluate(async () => {
      const root = document.documentElement;
      const body = document.body;
      const appRoot = document.getElementById('root');
      const originalTop = body.style.top;
      window.scrollTo(0, 280);
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return {
        keyboardOpen: root.classList.contains('studymate-keyboard-open'),
        chatOpen: root.classList.contains('studymate-chat-open'),
        pageScrollY: window.scrollY,
        bodyPosition: getComputedStyle(body).position,
        bodyHeight: getComputedStyle(body).height,
        bodyOverflow: getComputedStyle(body).overflow,
        rootOverflow: getComputedStyle(root).overflow,
        appRootOverflow: getComputedStyle(appRoot).overflow,
        originalTop,
        messageOverflow: getComputedStyle(document.querySelector('.floating-ai-chat-messages')).overflowY,
      };
    });
    if (!backgroundScrollLock.keyboardOpen || !backgroundScrollLock.chatOpen
      || backgroundScrollLock.pageScrollY !== 0
      || backgroundScrollLock.bodyPosition !== 'fixed'
      || backgroundScrollLock.bodyOverflow !== 'hidden'
      || backgroundScrollLock.rootOverflow !== 'hidden'
      || backgroundScrollLock.appRootOverflow !== 'hidden'
      || !['auto', 'scroll'].includes(backgroundScrollLock.messageOverflow)) {
      throw new Error(theme + ': opening the iPhone keyboard must not let the homepage scroll behind chat: ' + JSON.stringify(backgroundScrollLock));
    }
    console.log('PASS ' + theme + ' keyboard-open chat pins the document and keeps scrolling inside the transcript');
    const keyboardComposer = await page.evaluate(() => {
      const panel = document.querySelector('.floating-ai-chat.sm-chat-sheet');
      const header = panel?.querySelector(':scope > .floating-ai-chat-header');
      const messages = panel?.querySelector('.floating-ai-chat-messages');
      const composer = panel?.querySelector(':scope > .floating-ai-chat-composer');
      const input = composer?.querySelector('textarea');
      const bounds = element => {
        const r = element?.getBoundingClientRect();
        return r ? { top: r.top, bottom: r.bottom, height: r.height, width: r.width } : null;
      };
      const inputRect = input?.getBoundingClientRect();
      const hit = inputRect
        ? document.elementFromPoint(inputRect.left + inputRect.width / 2, inputRect.top + inputRect.height / 2)
        : null;
      return {
        panel: bounds(panel),
        header: bounds(header),
        messages: bounds(messages),
        composer: bounds(composer),
        input: bounds(input),
        accessoryHeight: Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--studymate-keyboard-accessory-height')) || 0,
        bottomInset: panel && composer ? panel.getBoundingClientRect().bottom - composer.getBoundingClientRect().bottom : 0,
        composerPosition: getComputedStyle(composer).position,
        messagesPaddingBottom: Number.parseFloat(getComputedStyle(messages).paddingBottom) || 0,
        inputReceivesHit: Boolean(input && hit && (hit === input || input.contains(hit))),
      };
    });
    if (!keyboardComposer.panel || !keyboardComposer.header || !keyboardComposer.messages
      || !keyboardComposer.composer || !keyboardComposer.input
      || keyboardComposer.accessoryHeight !== 0
      || keyboardComposer.composer.height < 45
      || keyboardComposer.bottomInset < 0 || keyboardComposer.bottomInset > 16
      || keyboardComposer.composerPosition !== 'absolute'
      || keyboardComposer.composer.top <= keyboardComposer.header.bottom
      || keyboardComposer.messagesPaddingBottom < 100
      || !keyboardComposer.inputReceivesHit) {
      throw new Error(theme + ': composer must sit just above the already-resized iPhone viewport without a duplicate accessory gap: ' + JSON.stringify(keyboardComposer));
    }
    console.log('PASS ' + theme + ' iPhone keyboard keeps the composer close to the resized viewport edge');

    // Reproduce the first screenshot: iOS dismisses the keyboard but leaves the
    // textarea focused. The app must detect viewport restoration and blur it.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(() => {
      const input = document.querySelector('.floating-ai-chat-composer textarea');
      const root = document.documentElement;
      return document.activeElement !== input
        && !root.classList.contains('studymate-keyboard-open')
        && root.style.getPropertyValue('--studymate-keyboard-accessory-height').trim() === '0px';
    }, { timeout: 5000 });
    const dismissedKeyboardState = await page.evaluate(() => ({
      activeElement: document.activeElement?.tagName || '',
      keyboardClass: document.documentElement.classList.contains('studymate-keyboard-open'),
      accessoryHeight: document.documentElement.style.getPropertyValue('--studymate-keyboard-accessory-height'),
      composerPosition: getComputedStyle(document.querySelector('.floating-ai-chat-composer')).position,
    }));
    if (dismissedKeyboardState.activeElement === 'TEXTAREA' || dismissedKeyboardState.keyboardClass
      || dismissedKeyboardState.accessoryHeight !== '0px' || dismissedKeyboardState.composerPosition === 'absolute') {
      throw new Error(theme + ': hiding the software keyboard must blur the field and restore the normal composer: ' + JSON.stringify(dismissedKeyboardState));
    }
    console.log('PASS ' + theme + ' dismissing the keyboard clears focus and restores the normal Home/chat composer');

    // Reopen the keyboard, then minimise while focused. This separately verifies
    // the explicit chat-close path and that a running conversation is preserved.
    await page.setViewportSize({ width: 390, height: 500 });
    await keyboardInput.focus();
    await page.waitForFunction(() => document.documentElement.classList.contains('studymate-keyboard-open'), { timeout: 5000 });
    await minimize.evaluate(element => element.click());
    await page.waitForFunction(() => {
      const input = document.querySelector('.floating-ai-chat-composer textarea');
      const launcher = document.querySelector('[data-global-ai-launcher="true"]');
      const root = document.documentElement;
      return launcher?.getAttribute('aria-expanded') === 'false'
        && document.activeElement !== input
        && !root.classList.contains('studymate-keyboard-open')
        && root.style.getPropertyValue('--studymate-keyboard-accessory-height').trim() === '0px';
    }, { timeout: 5000 });
    console.log('PASS ' + theme + ' minimising chat blurs the composer and clears keyboard state');
    await page.setViewportSize({ width: 390, height: 844 });
    await chatLauncher.click();
    await page.waitForSelector('.floating-ai-chat.sm-chat-sheet', { timeout: 5000 });

    const reducedTransparency = await page.evaluate(() => {
      const root = document.documentElement;
      const header = document.querySelector('.floating-ai-chat.sm-chat-sheet > .floating-ai-chat-header');
      const dock = document.querySelector('.mobile-nav.liquid-nav.lg-dock');
      const launcher = document.querySelector('.global-ai-chat-bubble');
      const composer = document.querySelector('.floating-ai-chat.sm-chat-sheet .floating-ai-chat-composer');
      const readFilters = element => {
        if (!element) return { standard: 'missing', webkit: 'missing' };
        const style = getComputedStyle(element);
        return {
          standard: style.backdropFilter,
          webkit: style.getPropertyValue('-webkit-backdrop-filter') || style.webkitBackdropFilter || '',
          inline: element.style.cssText,
        };
      };
      const matchedHeaderFilters = [];
      const collectRules = rules => {
        for (const rule of rules) {
          if (rule.selectorText && rule.style) {
            try {
              if (header && header.matches(rule.selectorText)) {
                const standard = rule.style.getPropertyValue('backdrop-filter');
                const webkit = rule.style.getPropertyValue('-webkit-backdrop-filter');
                if (standard || webkit) matchedHeaderFilters.push({
                  selector: rule.selectorText, standard, webkit,
                  standardPriority: rule.style.getPropertyPriority('backdrop-filter'),
                  webkitPriority: rule.style.getPropertyPriority('-webkit-backdrop-filter'),
                });
              }
            } catch { /* Ignore unsupported CSSOM selectors. */ }
          }
          if (rule.cssRules) collectRules(rule.cssRules);
        }
      };
      for (const sheet of document.styleSheets) {
        try { collectRules(sheet.cssRules); } catch { /* Ignore cross-origin stylesheets. */ }
      }
      return {
        rootTheme: root.dataset.studymateTheme,
        rootTransparency: root.dataset.studymateTransparency,
        header: readFilters(header),
        dock: readFilters(dock),
        launcher: readFilters(launcher),
        composer: readFilters(composer),
        matchedHeaderFilters: matchedHeaderFilters.slice(-12),
      };
    });
    const filtersDisabled = value => value.standard === 'none'
      && (value.webkit === '' || value.webkit === 'none');
    if (reducedTransparency.rootTransparency !== 'reduced'
      || !filtersDisabled(reducedTransparency.header) || !filtersDisabled(reducedTransparency.dock)
      || !filtersDisabled(reducedTransparency.launcher) || !filtersDisabled(reducedTransparency.composer)) {
      throw new Error(theme + ': the in-app Reduce transparency preference must disable standard and WebKit backdrop filters on the launcher, header, composer and dock: ' + JSON.stringify(reducedTransparency));
    }

    await minimize.evaluate(element => element.click());
    await page.waitForFunction(() => {
      const launcher = document.querySelector('[data-global-ai-launcher="true"]');
      const chatPanel = document.querySelector('.floating-ai-chat.sm-chat-sheet');
      return launcher?.getAttribute('aria-expanded') === 'false'
        && (!chatPanel || chatPanel.hasAttribute('inert'));
    }, { timeout: 5000 });
    const closedState = await page.evaluate(() => {
      const launcher = document.querySelector('[data-global-ai-launcher="true"]');
      const chatPanel = document.querySelector('.floating-ai-chat.sm-chat-sheet');
      return {
        expanded: launcher?.getAttribute('aria-expanded'),
        panelDetached: !chatPanel,
        panelInert: chatPanel?.hasAttribute('inert') ?? false,
      };
    });
    if (closedState.expanded !== 'false' || (!closedState.panelDetached && !closedState.panelInert)) {
      throw new Error(theme + ': minimise did not close and deactivate the chat panel: ' + JSON.stringify(closedState));
    }
    console.log('PASS ' + theme + ' chat scroll, title and minimise behaviour');

    // The global chat is required on every primary workspace, not only Home.
    for (const tabName of ['Home', 'Courses', 'Assignments', 'Library', 'AI Tools']) {
      const tab = page.locator('.lg-dock-tab').filter({ hasText: tabName });
      if (await tab.count() !== 1) throw new Error(theme + ': missing or duplicate ' + tabName + ' navigation tab.');
      await tab.click({ force: true });
      await page.waitForTimeout(120);
      const launcherState = await chatLauncher.evaluate(el => {
        const r = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return {
          visible: style.display !== 'none' && style.visibility === 'visible' && Number.parseFloat(style.opacity) >= .95,
          width: r.width,
          height: r.height,
          right: innerWidth - r.right,
          bottom: innerHeight - r.bottom,
        };
      });
      if (!launcherState.visible || launcherState.width < 44 || launcherState.height < 44
        || launcherState.right < 0 || launcherState.bottom > (page.viewportSize()?.height ?? 844)) {
        throw new Error(theme + ': global AI launcher is missing or off-screen on ' + tabName + ': ' + JSON.stringify(launcherState));
      }
      await chatLauncher.click({ force: true });
      await page.waitForSelector('.floating-ai-chat.sm-chat-sheet', { timeout: 5000 });
      const routeHeader = await page.evaluate(() => {
        const panel = document.querySelector('.floating-ai-chat.sm-chat-sheet');
        const header = panel?.querySelector(':scope > .floating-ai-chat-header');
        const title = header?.querySelector('.sm-ai-header-title');
        const rect = header?.getBoundingClientRect();
        const titleRect = title?.getBoundingClientRect();
        const style = header ? getComputedStyle(header) : null;
        const logo = header?.querySelector('.sm-ai-header-logo')?.getBoundingClientRect();
        return {
          title: title?.textContent?.trim(),
          height: rect?.height ?? 0,
          top: rect?.top ?? -999,
          display: style?.display ?? 'missing',
          flexShrink: style?.flexShrink ?? 'missing',
          opacity: Number.parseFloat(style?.opacity ?? '0'),
          logoVisible: Boolean(logo && logo.width >= 24 && logo.height >= 24),
          visible: Boolean(header && style?.display !== 'none' && style?.visibility === 'visible'
            && Number.parseFloat(style?.opacity ?? '0') >= 0.95
            && style?.flexShrink === '0'
            && rect && rect.top >= -1 && rect.height >= 68 && rect.bottom <= innerHeight + 1
            && titleRect && titleRect.width > 0 && titleRect.height > 0
            && logo && logo.width >= 24 && logo.height >= 24),
        };
      });
      if (routeHeader.title !== 'StudyMate AI' || !routeHeader.visible) {
        throw new Error(theme + ': AI chat top header is missing on ' + tabName + ': ' + JSON.stringify(routeHeader));
      }
      await page.locator('.sm-ai-minimize-chat').click({ force: true });
      await page.waitForFunction(() => {
        const launcher = document.querySelector('[data-global-ai-launcher="true"]');
        const panel = document.querySelector('.floating-ai-chat.sm-chat-sheet');
        return launcher?.getAttribute('aria-expanded') === 'false'
          && (!panel || panel.hasAttribute('inert'));
      }, { timeout: 5000 });
    }
    console.log('PASS ' + theme + ' global AI launcher and chat header remain available on Home, Courses, Assignments, Library and AI Tools');

    if (pageErrors.length) throw new Error(theme + ' browser page errors: ' + pageErrors.join(' | '));
    await context.close();
  }
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
