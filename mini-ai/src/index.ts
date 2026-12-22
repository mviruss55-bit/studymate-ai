export interface Env {
  AI: {
    run(model: string, input: Record<string, unknown>): Promise<{
      response?: string;
    }>;
  };
  STUDYMATE_MINI_AI_KEY: string;
  ALLOWED_ORIGIN?: string;
}

const MODEL = "@cf/meta/llama-3.1-8b-instruct-fp8-fast";
const MAX_MESSAGE_CHARS = 6000;
const MAX_HISTORY_MESSAGES = 8;
const MAX_HISTORY_CHARS = 12000;

const SYSTEM_PROMPT = `You are StudyMate Mini AI, a friendly and careful academic study assistant.
Help students understand concepts, revise lecture materials, plan assignments, and practise with questions.
Use the course notes and context supplied in the conversation as the primary source.
Never invent quotations, page numbers, lecturer instructions, deadlines, or citations.
If the supplied materials do not contain the answer, say so clearly and then offer a general explanation labelled as general knowledge.
Explain ideas in clear, student-friendly language. Use examples when helpful.
Do not write deceptive academic work or claim a student completed work they did not do.
When asked for an assignment, help the student understand the task, plan, outline, and improve their own draft.`;

function json(data: unknown, status = 200, origin = "*", extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": origin,
      "access-control-allow-methods": "POST, GET, OPTIONS",
      "access-control-allow-headers": "content-type, x-studymate-mini-key",
      "vary": "Origin",
      ...extra,
    },
  });
}

function safeMessages(value: unknown): Array<{ role: "user" | "assistant"; content: string }> {
  if (!Array.isArray(value)) return [];
  let total = 0;
  const result: Array<{ role: "user" | "assistant"; content: string }> = [];
  for (const item of value.slice(-MAX_HISTORY_MESSAGES)) {
    if (!item || typeof item !== "object") continue;
    const role = (item as any).role;
    if (role !== "user" && role !== "assistant") continue;
    const content = typeof (item as any).content === "string"
      ? (item as any).content.trim().slice(0, MAX_MESSAGE_CHARS)
      : "";
    if (!content) continue;
    total += content.length;
    if (total > MAX_HISTORY_CHARS) break;
    result.push({ role, content });
  }
  return result;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const requestOrigin = request.headers.get("origin") || "";
    const allowedOrigin = env.ALLOWED_ORIGIN || "";
    const corsOrigin = requestOrigin && requestOrigin === allowedOrigin ? requestOrigin : allowedOrigin;

    if (request.method === "OPTIONS") {
      if (requestOrigin && requestOrigin !== allowedOrigin) {
        return json({ error: "Origin not allowed." }, 403, allowedOrigin);
      }
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": corsOrigin,
          "access-control-allow-methods": "POST, GET, OPTIONS",
          "access-control-allow-headers": "content-type, x-studymate-mini-key",
          "access-control-max-age": "86400",
          "vary": "Origin",
        },
      });
    }

    if (url.pathname === "/health" && request.method === "GET") {
      return json({ status: "ok", service: "studymate-mini-ai", model: MODEL }, 200, corsOrigin);
    }

    if (url.pathname !== "/api/chat") return json({ error: "Not found." }, 404, corsOrigin);
    if (request.method !== "POST") return json({ error: "Method not allowed." }, 405, corsOrigin);
    if (requestOrigin && requestOrigin !== allowedOrigin) {
      return json({ error: "Origin not allowed." }, 403, allowedOrigin);
    }

    const configuredKey = (env.STUDYMATE_MINI_AI_KEY || "").trim();
    const suppliedKey = (request.headers.get("x-studymate-mini-key") || "").trim();
    if (!configuredKey || configuredKey.length < 32 || !suppliedKey || suppliedKey.length !== configuredKey.length) {
      return json({ error: "StudyMate Mini AI is not configured for authenticated requests yet." }, 503, corsOrigin);
    }
    const encoder = new TextEncoder();
    const [expected, actual] = await Promise.all([
      crypto.subtle.digest("SHA-256", encoder.encode(configuredKey)),
      crypto.subtle.digest("SHA-256", encoder.encode(suppliedKey)),
    ]);
    const a = new Uint8Array(expected);
    const b = new Uint8Array(actual);
    let mismatch = 0;
    for (let i = 0; i < a.length; i++) mismatch |= a[i] ^ b[i];
    if (mismatch !== 0) return json({ error: "Unauthorized." }, 401, corsOrigin);

    let body: any;
    try {
      const raw = await request.text();
      if (raw.length > 40000) return json({ error: "Request is too large." }, 413, corsOrigin);
      body = JSON.parse(raw);
    } catch {
      return json({ error: "Invalid JSON request." }, 400, corsOrigin);
    }

    const question = typeof body?.message === "string" ? body.message.trim() : "";
    if (!question) return json({ error: "Please enter a question." }, 400, corsOrigin);
    if (question.length > MAX_MESSAGE_CHARS) return json({ error: "Question is too long." }, 413, corsOrigin);

    const course = typeof body?.courseTitle === "string" ? body.courseTitle.slice(0, 160) : "General study";
    const courseCode = typeof body?.courseCode === "string" ? body.courseCode.slice(0, 40) : "";
    const materialContext = typeof body?.context === "string" ? body.context.slice(0, 10000) : "";
    const history = safeMessages(body?.history);

    const messages = [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "system", content: `Current course: ${courseCode ? courseCode + " — " : ""}${course}.\nRelevant lecturer material (may be empty):\n${materialContext || "No lecturer material was supplied for this request."}` },
      ...history,
      { role: "user", content: question },
    ];

    try {
      const result = await env.AI.run(MODEL, {
        messages,
        max_tokens: 900,
        temperature: 0.35,
      });
      const answer = typeof result?.response === "string" ? result.response.trim() : "";
      if (!answer) return json({ error: "The model returned an empty answer. Please try again." }, 502, corsOrigin);
      return json({ answer, model: MODEL, service: "studymate-mini-ai" }, 200, corsOrigin);
    } catch {
      return json({ error: "StudyMate Mini AI is temporarily unavailable. Please retry shortly." }, 503, corsOrigin);
    }
  },
};
