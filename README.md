# StudyMate AI — website starter

## What is included
- Responsive React + TypeScript website shell with a light Liquid Glass-inspired interface and optional dark mode.
- Supabase Auth sign-in/sign-up wiring (requires environment variables).
- Dashboard and navigation for Courses, Assignments, Lecture Library, Study Room and Settings.
- Course workspace entry points for Assignments, Tutorials/materials and continuous Master Notes.
- No sample Moodle courses or fake assignment records.

## Run locally
1. Install Node.js 20 or later.
2. Copy `.env.example` to `.env`.
3. Fill in your Supabase project URL and **publishable/anon key**.
4. Run `npm install`, then `npm run dev`.

## Supabase
Project URL: `https://jjauutcqysriuqgjtdjt.supabase.co`
Use the publishable/anon key only in the frontend. Never put a Supabase secret/service-role key, Moodle token, or Gemini API key in this project or in a public repository.

## Current project status
StudyMate currently focuses on student-managed courses, private document uploads, automatic text extraction, organised Master Notes, assignment tracking and reminders. External learning-platform integration is paused until institutional approval. Keep all provider credentials and AI secrets on a secure server; never commit them to the frontend or public repository.
