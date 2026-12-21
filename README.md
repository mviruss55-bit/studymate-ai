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

## Important integration status
This is the frontend foundation, not a finished connected product. Moodle token encryption, authorised Moodle API calls, automatic sync, Gemini server-side functions, Storage policies, Master Notes persistence, quiz generation, and deployment still need implementation and testing. Moodle is intentionally shown as not connected and no fake student data is inserted.
