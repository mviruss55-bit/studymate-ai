# StudyMate AI — release readiness

**Audit date:** 23 December 2026  
**Repository:** `mviruss55-bit/studymate-ai`  
**Production Supabase project:** `jjauutcqysriuqgjtdjt`  
**Last successful full CI/deployment:** run `51348749388`, commit `b787fadd7b5baec51425250a804806af654335bb` — passed on 23 December 2026. Later main-branch commits exposed a failing chat-header geometry assertion in the WebKit smoke test, so Cloudflare deployment was skipped until that regression is fixed.

This is a living operational checklist. A green build means the code passed the automated checks; it does not, by itself, mean every external provider, account setting or physical device has been verified.

## Completed in this hardening pass

| Area | Result |
|---|---|
| Four iPhone UI repairs | Implemented: single-column assignment cards, readable coursework/status rows, separated Academic Tools header/selector, compact deadline permission state. |
| Liquid Glass design system | Centralised responsive light/dark tokens, functional glass layer, readable content layer, reduced motion/transparency fallbacks. |
| Dependency integrity | Committed lockfile v3; production dependency parser fix pinned to `image-size@2.4.0`; CI uses `npm ci` and audits all dependencies for high-severity advisories. |
| Database access | Verified all 16 public tables have RLS enabled; service-only sensitive RPCs do not grant execute to anon/authenticated. Shared classroom read policies remain intentional. Push subscription/delivery tables remain service-role-only with no client policies by design. |
| Uploaded materials | Production check found 43 course materials, all processed, with no duplicate content-hash groups. |
| Web Push infrastructure | VAPID private key and scheduler HMAC secret stored in Supabase Vault; push subscription/delivery tables are service-role-only; Web Push Edge Function deployed; hourly Cron dispatcher installed; cleanup job removes inactive subscriptions after 180 days and delivery receipts after 90 days. |
| Push runtime probes | Public VAPID-key endpoint returned HTTP 200; signed dispatcher returned HTTP 200; malformed/unsafe endpoint was rejected with HTTP 400; a synthetic subscription was stored and unsubscribed successfully, leaving no test row. |
| Service worker | Handles `push` events and displays a notification, then safely focuses/navigates StudyMate when the notification is tapped. It does not cache private classroom documents. |
| Documents and coursework | Existing CI checks passed for PowerPoint parse/archive/export, Word/PDF generation, upload/deadline contracts and session-only chat. |
| Push FK performance | Added the missing `studymate_push_deliveries(endpoint_hash)` index after confirming the existing primary key starts with `assignment_id`. The live performance advisor no longer reports an unindexed foreign key. |
| Deployment and WebKit validation | Last successful main commit `b787fadd7b5baec51425250a804806af654335bb` passed the full GitHub Actions workflow and Cloudflare deployment. iPhone-sized WebKit checks passed in light and dark mode, with no Home horizontal overflow and successful chat scroll/title/minimise checks. This is browser-engine emulation, not physical iPhone/APNs validation. |

## Remaining release blockers

### 1. AI provider capacity — account owner action

Production logs have repeatedly shown:
- Cloudflare Workers AI exhausted its daily free allocation of 10,000 neurons.
- Gemini fallback exhausted its free-tier Generate Content request allowance (20 requests/day for the configured model at the time of the log).

The routing and fallback code are present, but no code change can create additional provider quota. The operator must choose an approved paid allocation or supply an approved alternative provider/API key and budget. Do not enable billing or replace account keys without the account owner's explicit approval. Re-test chat, long-form academic tasks, image/PDF understanding and voice after provider capacity is restored.

### 2. Supabase Auth leaked-password protection — dashboard/plan action

The Supabase security advisor reports leaked-password protection disabled. Supabase documents this feature as available on Pro and above. The connected project tools do not expose the Auth password-security setting. The project owner must enable it in Supabase Authentication settings (and confirm the plan supports it), then re-run the security advisor.

### 3. Historical migration recovery — database owner/release engineering

Production has 25 applied migration records. Fourteen historical SQL source files are absent from the repository. The latest push and Academic Tools files now match production version timestamps. See `docs/PRODUCTION_MIGRATION_RECONCILIATION.md`.

Do not run `supabase db reset`, replay invented SQL or modify production migration history merely to make local files line up. Recover source files or create a reviewed staging baseline after schema comparison.

### 4. Legal operator details — operator/legal reviewer

The privacy notice and terms now describe the shared classroom, uploaded content, AI processing and Web Push. Both remain pre-publication drafts. Required details are still placeholders:
- legal/operator name;
- monitored support/privacy email;
- contact/business address;
- governing jurisdiction and applicable student/privacy requirements;
- final retention/deletion process and incident contact.

A qualified reviewer must approve these documents before public release. These details cannot be safely invented.

### 5. Real iPhone/iPad verification — physical device required

Automated checks and server-side probes cannot verify Apple's actual Home Screen installation, permission prompt, APNs delivery, lock-screen notification display, device focus behaviour or battery/network conditions.

Required acceptance test on a real supported iPhone/iPad:
1. Open the production StudyMate site in Safari and use **Share → Add to Home Screen**.
2. Launch the installed icon.
3. Open Home → Deadline reminders → **Allow deadline notifications / Enable background alerts** and accept the OS permission prompt.
4. Confirm the app reports **Background alerts enabled** only after its subscription is saved.
5. Close StudyMate completely and deliver a real test reminder to the device.
6. Confirm the notification appears while closed, tapping it opens the correct StudyMate page, and disabling alerts removes the server subscription.
7. Repeat once in light and once in dark appearance.

Until a real device has successfully subscribed and received a push, the service is configured but no student's device is registered. The production subscription table currently contains zero registered devices. The deployed push Edge Function is version 3 and its source matches Git; the two Cron jobs are active. The live VAPID endpoint and signed dispatcher tests pass.

## Release gates

A public release should not be signed off until all of the following are true:

- [ ] Current `main` commit has a successful full CI run and successful Cloudflare deployment.
- [ ] Latest `studymate-push` Edge Function source is deployed and its live public-key and signed-dispatch probes pass.
- [ ] A real iPhone/iPad has completed the full background push acceptance test.
- [ ] Provider billing/quota and an explicit usage budget are approved; production AI and voice tests pass.
- [ ] Supabase leaked-password protection is enabled and the security advisor is rechecked.
- [ ] Historical migration source is recovered or a reviewed staging baseline/reconciliation is approved.
- [ ] Operator contact and legal details are supplied; Privacy Notice and Terms receive legal review and are published as final versions.
- [ ] Moodle remains disabled until the institution explicitly authorises its integration.

## Known product scope decisions

- Moodle integration remains intentionally paused pending institutional approval.
- The shared classroom is intentionally readable to visitors; do not describe all course data as private student-only records.
- Chat transcripts are session-only. Academic Tools state is separate.
- StudyMate Mini AI remains a separately deployable prototype/service and is not the current production AI route.
- Google Search grounding remains disabled by default until its paid-tier eligibility and usage budget are confirmed.
