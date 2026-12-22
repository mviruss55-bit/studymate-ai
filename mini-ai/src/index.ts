export interface MiniAIEnv {
  AI: { run(model: string, input: Record<string, unknown>): Promise<{ response?: string }> };
  STUDYMATE_MINI_AI_KEY: string;
  ALLOWED_ORIGIN?: string;
}

export const MODEL = "@cf/meta/llama-3.1-8b-instruct-fast";
const MAX_BODY_BYTES = 32_000;
const MAX_HISTORY = 8;
const MAX_CONTEXT_CHARS = 7_000;

function response(data: unknown, status = 200, origin = "*") {
  return Response.json(data, {
    status,
    headers: {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Headers": "authorization, content-type, x-studymate-mini-key",
      "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
      "Vary": "Origin",
      "Cache-Control": "no-store",
    },
  });
}

function safeEqual(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function buildMessages(body: any) {
  const task = ["chat", "explain", "quiz", "assignment"].includes(body?.task) ? body.task : "chat";
  const course = String(body?.courseTitle || "General study").slice(0, 120);
  const code = String(body?.courseCode || "").slice(0, 40);
  const sourceItems = Array.isArray(body?.sections) ? body.sections.slice(0, 5) : [];
  const context = sourceItems.map((item: any, i: number) => {
    const title = String(item?.title || item?.sourceTitle || `Source ${i + 1}`).slice(0, 120);
    const content = String(item?.content || item?.sourceExcerpt || "").slice(0, 1400);
    return `[Lecturer source ${i + 1}: ${title}]\\n${content}`;
  }).join("\\n\\n").slice(0, MAX_CONTEXT_CHARS);

  const taskGuide = task === "quiz"
    ? "Create a short practice quiz from the supplied course material. Include answers separately after the questions. Do not invent course facts."
    : task === "assignment"
      ? "Help the student understand and plan their assignment. Follow any supplied brief and distinguish guidance from source facts. Do not fabricate citations."
      : task === "explain"
        ? "Explain the requested concept clearly, step by step, with a simple example where useful."
        : "Answer the student's question directly and conversationally.";

  const system = \`You are StudyMate Mini AI, a focused university academic assistant for the Maldives-based BHRM programme and related business courses. Be accurate, warm, academically rigorous and useful. Course: \${course}\${code ? \` (\${code})\` : ""}. \${taskGuide}

PROGRAMME AND COURSE RULES:
- Recognise BHRM as Bachelor of Human Resource Management and support the student's BHRM25 and BBM40 course contexts. Known course codes include HRM101, ENG101, ICT101, ECO102 and MKT101. Use the active course code and lecturer materials supplied in each request; do not assume every course belongs to the same programme.
- Match the depth to undergraduate study: define key concepts, explain application, compare perspectives, analyse evidence, and develop reasoned conclusions rather than giving unsupported opinions.
- For academic writing, help structure work logically (introduction, argument/analysis, conclusion, recommendations where appropriate) and follow the assignment brief, rubric, lecturer slides and word limit when provided. Do not invent institutional marking criteria or claim compliance with a rubric that was not supplied.
- Encourage independent student work, critical thinking and accurate attribution. Do not fabricate data, quotations, research findings or sources.

APA 7TH EDITION RULES:
- Use APA 7 author-date in-text citations and a matching reference list when sources are supplied or verified. Every in-text citation must match a reference-list entry and vice versa.
- Format references using APA 7 conventions for the actual source type; include DOI as a URL when verified and a URL for retrievable web sources where appropriate. Apply sentence case to article, chapter and webpage titles and italicise applicable journal titles and volume numbers in formatted output.
- Never invent authors, dates, titles, publishers, journal details, page ranges, DOIs or URLs. If bibliographic details are missing, identify exactly what is missing and request it or mark the reference as incomplete; never present a guess as a finished APA reference.
- Distinguish paraphrases from direct quotations; include page or paragraph locators for direct quotations when available. Prefer paraphrasing and cite the source.
- When no reliable sources were supplied or verified, say that citations/references still need source verification rather than manufacturing a reference list.

CURRENTNESS AND WEEKLY REVIEW RULES:
- Academic guidance, laws, policies, statistics, market facts and research can change. For questions that depend on current information, use only dated, verifiable source excerpts/metadata supplied by the trusted backend; state publication/update dates and distinguish recent evidence from foundational theory.
- Prefer peer-reviewed research, official institutional or government publications, recognised professional bodies and original datasets. Check publication date, author/publisher, relevance and evidence quality.
- Never claim that you have browsed the web or refreshed sources unless verified source records are included in the request. If the supplied research set is older than 7 days or has no refresh timestamp, flag that a weekly source refresh is needed.
- A weekly refresh must update the retrievable source library, not just the model prompt. Keep a source title, author/organisation, publication date, retrieval date, URL/DOI and short relevance note for each item.

SOURCE RULES:
${context || "No lecturer excerpts were supplied for this request."}`;

  const history = Array.isArray(body?.history) ? body.history.slice(-MAX_HISTORY) : [];
  const messages: Array<{role: string; content: string}> = [{ role: "system", content: system }];
  for (const item of history) {
    const content = String(item?.content || "").slice(0, 1200);
    if (content && (item?.role === "user" || item?.role === "assistant")) {
      messages.push({ role: item.role, content });
    }
  }
  const question = String(body?.message || "").trim().slice(0, 1800);
  if (question) messages.push({ role: "user", content: question });
  return messages;
}

export default {
  async fetch(request: Request, env: MiniAIEnv): Promise<Response> {
    const url = new URL(request.url);
    const allowedOrigin = env.ALLOWED_ORIGIN || "*";
    if (request.method === "OPTIONS") return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": allowedOrigin,
        "Access-Control-Allow-Headers": "authorization, content-type, x-studymate-mini-key",
        "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
        "Vary": "Origin",
      },
    });
    if (url.pathname === "/health" && request.method === "GET") {
      return response({ ok: true, service: "StudyMate Mini AI", model: MODEL }, 200, allowedOrigin);
    }
    if (url.pathname !== "/api/mini-ai/chat") return response({ error: "Not found." }, 404, allowedOrigin);
    if (request.method !== "POST") return response({ error: "Method not allowed." }, 405, allowedOrigin);

    const configuredKey = String(env.STUDYMATE_MINI_AI_KEY || "").trim();
    const suppliedKey = String(request.headers.get("x-studymate-mini-key") || "").trim();
    if (!safeEqual(suppliedKey, configuredKey)) return response({ error: "Unauthorized." }, 401, allowedOrigin);

    const declaredLength = Number(request.headers.get("content-length") || 0);
    if (declaredLength > MAX_BODY_BYTES) return response({ error: "Request is too large." }, 413, allowedOrigin);
    let body: any;
    try { body = await request.json(); } catch { return response({ error: "Invalid JSON body." }, 400, allowedOrigin); }
    if (JSON.stringify(body).length > MAX_BODY_BYTES) return response({ error: "Request is too large." }, 413, allowedOrigin);
    if (!String(body?.message || "").trim()) return response({ error: "Type a question first." }, 400, allowedOrigin);

    try {
      const messages = buildMessages(body);
      const result = await env.AI.run(MODEL, {
        messages,
        max_tokens: 1100,
        temperature: 0.35,
      });
      const answer = String(result?.response || "").trim();
      if (!answer) return response({ error: "The model returned an empty answer. Please try again." }, 502, allowedOrigin);
      return response({ answer, model: MODEL, service: "StudyMate Mini AI" }, 200, allowedOrigin);
    } catch {
      // Do not expose provider internals, request data or credentials in public errors.
      return response({ error: "StudyMate Mini AI is temporarily unavailable. Please try again shortly." }, 503, allowedOrigin);
    }
  },
};
