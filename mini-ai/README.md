# StudyMate Mini AI

A separately deployable, shared AI service for the StudyMate website and plugin. Both clients use the same API contract and server-side model configuration.

## Architecture

- Cloudflare Worker: `studymate-mini-ai`
- Model: `@cf/qwen/qwen3.8-27b` (Qwen 3.8 27B, Workers AI)
- Lecturer material: relevant excerpts supplied by the trusted StudyMate backend.
- Authentication: `STUDYMATE_MINI_AI_KEY` secret; never expose it in browser code.
- Keep the existing Supabase quota guard in front when integrating the service.
- Existing production AI remains unchanged until live integration and quality gates pass.

## Academic capabilities

- Stronger multi-step undergraduate reasoning and critical analysis.
- Automatic task recognition for explanations, assignments, research, calculations, drafting, quizzes and study guides.
- Course-aware support for HRM101, ENG101, ICT101, ECO102 and MKT101.
- Lecturer-note-first answers that preserve source terminology and flag conflicts or missing material.
- APA 7 safeguards that prohibit invented citations and bibliographic details.
- Larger relevant source context and longer answer budget for substantial tasks.
- Safe errors, server-side authentication and no browser-side model credentials.

## Deploy independently

From the repository root:

```sh
npx wrangler secret put STUDYMATE_MINI_AI_KEY --config mini-ai/wrangler.jsonc
npx wrangler deploy --config mini-ai/wrangler.jsonc
```

Set `ALLOWED_ORIGIN` as a Worker variable if browser CORS is required. Prefer server-to-server calls from Supabase; do not put the secret in website or plugin code.

## API

- `GET /health`: public health/model/capability metadata.
- `POST /api/mini-ai/chat`: requires `x-studymate-mini-key`.

The request contract remains compatible with existing clients:

```json
{
  "task": "chat",
  "courseTitle": "Academic Writing Skills",
  "courseCode": "ENG101",
  "message": "Explain a thesis statement in simple terms.",
  "history": [],
  "sections": [
    { "title": "Lecture 2", "content": "Relevant lecturer notes..." }
  ]
}
```

Optional task values: `chat`, `explain`, `quiz`, `assignment`, `research`, `analyze`, `calculate`, `draft`, `study`. If omitted or unknown, Mini AI classifies the request automatically.

## Validation

```sh
node --experimental-strip-types --test mini-ai/tests/*.test.ts
```

The main StudyMate app continues to use its current AI route until model availability, quality, latency, security, quota and failure-recovery tests pass. A passing contract test is not proof of live inference or client integration.
