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
