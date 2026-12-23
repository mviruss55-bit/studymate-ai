/* StudyMate's service worker is intentionally lightweight: it does not cache
 * private classroom data or intercept application requests. It displays
 * notifications created by the open app and focuses StudyMate when tapped.
 */
self.addEventListener('notificationclick', event => {
  event.notification.close();

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true
    });

    for (const client of windows) {
      if (new URL(client.url).origin !== self.location.origin) continue;
      if ('focus' in client) {
        await client.focus();
        return;
      }
    }

    await self.clients.openWindow('/');
  })());
});
