# StudyMate Mini AI (prototype)

An isolated academic-chat service for evaluating a smaller Cloudflare-hosted open model before changing the production StudyMate AI chat.

## Architecture

- Runtime: Cloudflare Worker with Workers AI binding.
- Candidate model: `@cf/meta/llama-3.1-8b-instruct-fp8-fast`.
- Knowledge grounding: the calling application supplies only relevant course/lecturer material in `context`.
- Secrets: `STUDYMATE_MINI_AI_KEY` is a Worker secret and must never be committed.
- Browser origin: set `ALLOWED_ORIGIN` to the exact deployed StudyMate website origin.

This is an inference service using an existing open model, not a language model trained from scratch. StudyMate-specific behaviour comes from the system prompt and the course context supplied at request time.

## API

- `GET /health` returns service and model metadata.
- `POST /api/chat` requires the `x-studymate-mini-key` header.

Request body:

```json
{
  "message": "Explain academic writing in two simple sentences.",
  "courseTitle": "Academic Writing Skills",
  "courseCode": "ENG101",
  "context": "Relevant lecturer notes...",
  "history": []
}
```

Response body:

```json
{
  "answer": "…",
  "model": "@cf/meta/llama-3.1-8b-instruct-fp8-fast",
  "service": "studymate-mini-ai"
}
```

## Deploy separately

From this directory, use the repository's pinned Wrangler version:

1. Configure `ALLOWED_ORIGIN` to the actual StudyMate website origin.
2. Create a strong random secret for `STUDYMATE_MINI_AI_KEY` in Cloudflare Worker secrets.
3. Deploy this Worker as `studymate-mini-ai`.
4. Keep the secret only in the server-side caller; never expose it to browser JavaScript.
5. Run a small evaluation set covering simple explanations, course-note questions, assignment guidance, and quiz generation.

## Safety and limits

- This prototype is not connected to production chat and does not replace Gemini.
- It accepts only short chat requests, caps history and context, and returns no-store responses.
- It does not fetch Supabase records itself; the trusted server-side caller must retrieve relevant materials and pass only the necessary excerpts.
- Evaluate answer accuracy, latency, and cost against the existing model before switching traffic.
