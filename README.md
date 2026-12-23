# StudyMate AI

StudyMate AI is a responsive React + TypeScript shared learning workspace for course materials, assessment deadlines and AI-supported revision.

## Current features
- Public, read-only student workspace; approved manager accounts sign in to upload and manage shared classroom content.
- Course workspaces with manually managed courses and materials. Moodle integration remains paused pending institutional approval.
- Multi-file upload for PDF, DOCX, PPTX and TXT, with text extraction, course classification and chronological organisation.
- SHA-256 duplicate detection in the upload flow, backed by a global unique database index on non-null content hashes.
- Master Notes built from eligible lecturer notes and presentations/slides. Assessment briefs are kept separate.
- Home deadline reminders use a 15-day window. Local notifications work while StudyMate is open; background Web Push is configured through the service worker, VAPID subscriptions and an hourly Supabase Cron dispatcher. On iPhone/iPad, install StudyMate to the Home Screen and allow notifications from within the app. Background delivery still depends on device permission, browser push-service availability and a live subscription.
- Study Room revision cards, structured AI study guides and course-aware tutor chat. Chat transcripts are session-only and are not restored after the session ends; saved Academic Tools state is stored separately.
- AI uses retrieval-augmented generation (RAG): it grounds answers in the selected course, Master Notes and uploaded lecturer materials instead of treating the model's generic memory as the course syllabus.
- Optional live web research uses Gemini's Google Search grounding through the Interactions API, with provider-returned URLs displayed under a **Sources** section. When enabled, it can be used for every normal text chat question, including course learning, assignments, research and current information; Master Notes remain the primary teaching authority, with web sources used as supporting evidence.
- Live Google Search grounding is deliberately disabled by default. Enable the Supabase Edge Function secret `GEMINI_GOOGLE_SEARCH_ENABLED=true` only after confirming that the Gemini API project has paid-tier grounding access and an approved usage budget. The current implementation applies a separate six-request-per-network hourly gate; one request may still trigger multiple provider search queries.
- This is retrieval and grounded generation, not fine-tuning Gemini's model weights. Do not claim StudyMate has been trained on the entire internet. External sources are retrieved on demand and cited when the provider returns citation metadata.
- Light/dark appearance and responsive mobile/desktop layouts with a Liquid Glass visual system.

## BHRM programme knowledge map
- The service-only `studymate_bhrm_module_catalog` stores the 24 module titles listed on Zikura's public BHRM programme page, with learning outcomes, topic maps, applied skills, cross-module relationships and research starting points.
- The student's current shared `MKT101` Marketing course is included as supplementary BBM40 context; it is not represented as an official BHRM module. Zikura lists Marketing Management separately in the BHRM programme.
- Suggested Year 1/2/3 progression is explicitly indicative, derived from the candidate module-code prefixes in the development catalogue. Zikura's public programme page does not publish official year/semester placement; the current module guide and lecturer instructions take precedence.
- The AI uses the map as programme-level context alongside the actual uploaded lecturer library and assignment briefs. The map is not fine-tuning and is not a substitute for full module materials.
- Reference URLs are curated starting points, not proof that a page or textbook has been retrieved. Live Google Search grounding remains disabled by default until Gemini paid-tier access and a usage budget are confirmed.

## Run locally
1. Install Node.js 20 or later.
2. Copy .env.example to .env.
3. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to the Supabase project URL and publishable key.
4. Run npm ci to install the exact versions in package-lock.json.
5. Run npm run dev for the Vite development server.

## GitHub Actions and Cloudflare Workers
This repository deploys Cloudflare Workers Static Assets (not Cloudflare Pages).

- Worker name: studymate-ai
- Build command: npm run build
- Static asset directory: dist
- SPA fallback: enabled, so client-side routes resolve to index.html
- Preview: npm run preview:workers
- Local deploy: npm run deploy:workers after authenticating Wrangler from a trusted terminal.

GitHub Actions uses the committed npm lockfile (npm ci), audits all dependencies for high-severity advisories, type-checks Supabase Edge Functions, runs app/export/memory/push smoke checks, validates live Supabase AI streaming and Cloudflare configuration, then deploys the Worker on main.

The GitHub repository must contain these Actions secrets for automated deployment:
- CLOUDFLARE_API_TOKEN
- CLOUDFLARE_ACCOUNT_ID

Never commit API tokens, passwords, service-role keys, Supabase secret keys or Gemini keys. Only the Supabase publishable/anon key belongs in browser variables.

## Supabase
Project URL: https://jjauutcqysriuqgjtdjt.supabase.co

The application uses Supabase Auth for approved manager access, Postgres with row-level security for shared classroom content, private Storage for uploaded files, and Edge Functions for AI and document access.

The public AI and document functions are intentionally callable by the public classroom; they apply server-side per-network quotas. Legacy chat-memory endpoints are disabled; private Academic Tools state uses its own hourly quota. The MCP OAuth server uses a request-scoped Supabase client and OAuth tokens are restricted to the authenticated user's records, while ordinary classroom sessions retain shared read access.

The database has a global unique partial index on course_materials.content_hash for non-null values. This is the final database-level protection against the same file being stored twice, including concurrent uploads.

### Database migration history
The production Supabase project has 24 applied migrations; 14 historical source files are still missing from the repository. The two recent Web Push migrations and Academic Tools migration now use the exact production version timestamps. See `docs/PRODUCTION_MIGRATION_RECONCILIATION.md`. Do not run `supabase db reset` or recreate production from this repository until the historical SQL has been recovered and reconciled. Do not fabricate replacement migrations.

### Edge Function deployment
The GitHub Actions workflow deploys the Cloudflare Worker. Supabase Edge Functions are deployed separately. `studymate-push` is deployed and uses its own HMAC validation for scheduled dispatch (`verify_jwt=false`); browser subscription actions are validated and rate-limited server-side. Verify function versions and source parity after every Supabase deployment.

## AI providers
The browser calls the studymate-public-ai Supabase Edge Function. Text chat uses the private Cloudflare AI Worker as its primary route, with Gemini as a fallback. Image/PDF understanding and some multimodal operations use Gemini directly. Configure GEMINI_API_KEY as a server-side Supabase Edge Function secret when those fallback/multimodal paths are required. Never put this key in VITE_* variables or commit it to Git.

Free-tier access depends on the current provider account, model and quota eligibility. If the provider quota is unavailable or exhausted, students may receive a temporary availability or rate-limit message.

## Important operational notes
- Moodle endpoints intentionally return 410 INTEGRATION_PAUSED until institutional access is approved. Manual course creation and document upload remain available.
- Background deadline reminders use a Web Push subscription and the hourly `studymate-push-dispatch` Cron job. Subscription records are server-only; inactive devices are cleaned up after 180 days and delivery receipts after 90 days.
- `public/privacy.html` and `public/terms.html` now describe the website's shared classroom, AI processing, private file storage and Web Push flows. They remain pre-publication drafts until the operator's legal name, monitored support email, contact address and governing jurisdiction are confirmed and a qualified legal review is complete.
- Keep the deployed Supabase Edge Function source synchronized with the corresponding files in supabase/functions/.
