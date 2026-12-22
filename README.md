# StudyMate AI

StudyMate AI is a responsive React + TypeScript shared learning workspace for course materials, assessment deadlines and AI-supported revision.

## Current features
- Public, read-only student workspace; approved manager accounts sign in to upload and manage shared classroom content.
- Course workspaces with manually managed courses and materials. Moodle integration is paused pending institutional approval.
- Multi-file upload for PDF, DOCX, PPTX and TXT, with text extraction, course classification and chronological organisation.
- SHA-256 duplicate detection in the upload flow, backed by a global unique database index on non-null content hashes.
- Master Notes built from eligible lecturer notes and presentations/slides. Assessment briefs are kept separate.
- Home deadline reminders for supported assessment types, showing upcoming deadlines within 15 days and overdue items.
- Study Room revision cards, structured AI study guides and course-aware tutor chat.
- Light/dark appearance and responsive mobile/desktop layouts with a Liquid Glass visual system.

## Run locally
1. Install Node.js 20 or later.
2. Copy `.env.example` to `.env`.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to the Supabase project URL and publishable key.
4. Run `npm install`.
5. Run `npm run dev` for the Vite development server.

## Cloudflare Workers deployment
This repository is configured for Cloudflare Workers Static Assets (not Cloudflare Pages).

- Worker name: `studymate-ai`
- Build command: `npm run build`
- Static asset directory: `dist`
- SPA fallback: enabled, so client-side routes resolve to `index.html`
- Preview: `npm run preview:workers`
- Deploy: `npm run deploy:workers`

Authenticate Wrangler from a trusted local terminal with `npx wrangler login`, then run the deploy command. The repository does not contain Cloudflare account credentials or API tokens. Do not commit API tokens, passwords, service-role keys, Supabase secret keys or Gemini keys. If deployment is later automated through GitHub Actions, store the Cloudflare API token and account ID as repository Actions secrets rather than in source files.

Frontend environment variables required in the Cloudflare Worker build:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Only the Supabase publishable/anon key belongs in the browser. Never expose a service-role or secret key in frontend variables.

## Supabase
Project URL: `https://jjauutcqysriuqgjtdjt.supabase.co`

The application uses Supabase Auth for approved manager access, Postgres with row-level security for shared classroom content, private storage for uploaded files, and Edge Functions for AI requests. Public users can read the shared classroom; only approved manager accounts can create or update shared learning content.

The database has a global unique partial index on `course_materials.content_hash` for non-null values. This is the final database-level protection against the same file being stored twice, including concurrent uploads.

## Gemini-powered Study Room
The browser invokes the `studymate-public-ai` Supabase Edge Function. Configure `GEMINI_API_KEY` as a server-side Edge Function secret in Supabase Dashboard → Edge Functions → Secrets. Never put this key in `VITE_*` variables or commit it to Git.

The function supports course-aware tutor chat and structured study guides. Public AI requests are rate-limited. Free-tier access depends on Google's current account, model and quota eligibility; if the quota is unavailable or exhausted, students may receive a temporary availability or rate-limit message.

## Important operational notes
- Moodle endpoints are intentionally paused and return `410 INTEGRATION_PAUSED` until institutional access is approved.
- The Cloudflare Workers configuration is committed, but an actual deployment still requires authentication to the correct Cloudflare account.
- The CI workflow runs the TypeScript check and Vite production build. A successful build does not by itself verify the live Cloudflare deployment, Supabase secrets, browser notifications or Moodle access.
