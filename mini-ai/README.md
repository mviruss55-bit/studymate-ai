# StudyMate Mini AI

A separately deployable, isolated AI service for StudyMate. It does not replace or modify the production AI route.

## Architecture

- Cloudflare Worker: `studymate-mini-ai`
- Inference: Cloudflare Workers AI, model `@cf/meta/llama-3.1-8b-instruct-fast`
- Lecturer material: supplied as small, relevant excerpts by the trusted StudyMate backend (retrieval remains in the existing Supabase data layer).
- Authentication: `STUDYMATE_MINI_AI_KEY` secret; never expose it in browser code.
- Keep the existing Supabase public quota guard in front of this service when integrating it.

This is a focused model-backed assistant, not a foundation model trained from scratch. GitHub stores the source; Cloudflare runs inference.

## Deploy independently

From this directory, use the repository's existing Wrangler toolchain:

```sh
npx wrangler secret put STUDYMATE_MINI_AI_KEY
npx wrangler deploy --config mini-ai/wrangler.jsonc
```

Set `ALLOWED_ORIGIN` as a Worker variable to the production StudyMate origin when browser CORS is needed. Prefer server-to-server calls from Supabase and do not put the secret in the website.

## API

- `GET /health`: public health/model metadata only.
- `POST /api/mini-ai/chat`: requires `x-studymate-mini-key`.

Example body:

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

## Validation

Run the isolated contract tests with Node 24+:

```sh
node --experimental-strip-types --test mini-ai/tests/*.test.ts
```

The main StudyMate app continues to use its current AI route until a documented quality, latency, security and failure-recovery test gate is passed.
