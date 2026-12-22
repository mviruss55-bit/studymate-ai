# StudyMate AI

## What is included
- Responsive React + TypeScript student workspace with light/dark themes.
- Supabase Auth sign-in/sign-up wiring.
- Student-owned course workspaces, assignment tracking, private multi-document uploads and automatic document organisation.
- Course-specific, topic-structured Master Notes built only from eligible lecturer notes and lecture presentations/slides; assessment briefs remain separate.
- Home reminders for reports, presentations and exams from 15 days before the deadline, plus overdue tracking.
- A self-guided Study Room with revision cards generated from course Master Notes.
- Assessment recovery and grouping for Written Reports, Presentations, Exams, Coursework, Essays and Tests.
- Manual course/document management. External Moodle integration is paused.

## Run locally
1. Install Node.js 20 or later.
2. Copy `.env.example` to `.env`.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to your Supabase project URL and publishable key.
4. Run `npm install`, then `npm run dev`.

## Cloudflare Pages deployment
- Framework preset: **Vite**
- Build command: `npm run build`
- Build output directory: `dist`
- Root directory: `/`
- Add these production environment variables in Cloudflare Pages:
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_ANON_KEY`

Use only the Supabase publishable/anon key in frontend environment variables. Never add a service-role key, Supabase secret key, password, access token, or AI provider key to Cloudflare's frontend variables or this repository.

## Supabase
Project URL: `https://jjauutcqysriuqgjtdjt.supabase.co`

The `studymate-files` bucket is private and accepts PDF, DOCX, PPTX and TXT files up to 25 MB. Row-level security restricts student records to their owner.

## Current project status
StudyMate currently focuses on student-managed courses, private document uploads, automatic text extraction, assessment tracking and lecturer-only Master Notes. Moodle endpoints are intentionally paused and return `410 INTEGRATION_PAUSED`; use manual course and document upload features until institutional integration is approved.

## Gemini-powered Study Room setup

The Study Room's AI Study Guide and course-aware tutor chat use Google's Gemini Developer API through the authenticated Supabase Edge Function `studymate-ai`. The Gemini API key is server-side only and must never be added to frontend environment variables or committed to Git.

Before using the AI button:
1. Create a Gemini API key in [Google AI Studio](https://aistudio.google.com/apikey). Select an eligible free-tier project/model; do not link billing if you want to remain on the free tier.
2. In Supabase Dashboard → Edge Functions → Secrets, add `GEMINI_API_KEY` with the key value.
3. The `studymate-ai` Edge Function is deployed with JWT verification enabled. The browser calls it through the signed-in Supabase session.
4. Build/deploy the updated frontend through Cloudflare Pages.

The function uses `gemini-3.5-flash-lite`, sets stateless requests, and supports a course-aware tutor conversation and structured JSON study guides with explained chapters, learning objectives, revision questions, flashcards and study tips. Free-tier access is subject to Google's account/project eligibility, model availability and rate limits. Google may use data submitted through its unpaid API tier to improve its products; review Google's current Gemini API terms before sending sensitive or confidential material. If the free quota is unavailable or exhausted, the function returns an error and does not fall back to a paid provider.
