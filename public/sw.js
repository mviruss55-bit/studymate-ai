/* StudyMate's service worker does not cache private classroom data or
 * intercept application requests. It displays both scheduled Web Push and
 * local notifications, then focuses StudyMate when the student taps one.
 */

self.addEventListener('push', event => {
  event.waitUntil((async () => {
    let payload = {};
    try {
      payload = event.data ? event.data.json() : {};
    } catch {
      payload = { title: 'StudyMate AI', body: 'You have an upcoming study reminder.', url: '/' };
    }

    const title = typeof payload.title === 'string' && payload.title.trim()
      ? payload.title.trim().slice(0, 90)
      : 'StudyMate AI';
    const body = typeof payload.body === 'string'
      ? payload.body.trim().slice(0, 220)
      : 'You have an upcoming study reminder.';
    const candidate = typeof payload.url === 'string' ? payload.url : '/';
    let targetUrl = '/';
    try {
      const parsed = new URL(candidate, self.location.origin);
      if (parsed.origin === self.location.origin) {
        targetUrl = parsed.pathname + parsed.search + parsed.hash;
      }
    } catch {
      targetUrl = '/';
    }

    // iOS/iPadOS requires a notification to be shown from the push event.
    await self.registration.showNotification(title, {
      body,
      tag: typeof payload.tag === 'string' ? payload.tag.slice(0, 100) : 'studymate-reminder',
      data: { url: targetUrl },
      renotify: false,
    });
  })());
});

self.addEventListener('notificationclick', event => {
  const candidate = typeof event.notification.data?.url === 'string'
    ? event.notification.data.url
    : '/';
  let targetUrl = '/';
  try {
    const parsed = new URL(candidate, self.location.origin);
    if (parsed.origin === self.location.origin) {
      targetUrl = parsed.pathname + parsed.search + parsed.hash;
    }
  } catch {
    targetUrl = '/';
  }
  event.notification.close();

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true
    });

    for (const client of windows) {
      if (new URL(client.url).origin !== self.location.origin) continue;
      if ('navigate' in client && new URL(client.url).pathname !== targetUrl) {
        await client.navigate(targetUrl);
      }
      if ('focus' in client) {
        await client.focus();
        return;
      }
    }

    await self.clients.openWindow(targetUrl);
  })());
});
