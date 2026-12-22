export interface MiniAIEnv {
  AI: { run(model: string, input: Record<string, unknown>): Promise<{ response?: string }> };
  STUDYMATE_MINI_AI_KEY: string;
  ALLOWED_ORIGIN?: string;
}

export const MODEL = "@cf/qwen/qwen3.8-27b";
const MAX_BODY_BYTES = 64_000;
const MAX_HISTORY = 10;
const MAX_CONTEXT_CHARS = 20_000;
const MAX_OUTPUT_TOKENS = 4_096;

type Task = "chat" | "explain" | "quiz" | "assignment" | "research" | "analyze" | "calculate" | "draft" | "study";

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

function detectTask(body: any): Task {
  const requested = String(body?.task || "chat").toLowerCase();
  const allowed: Task[] = ["chat", "explain", "quiz", "assignment", "research", "analyze", "calculate", "draft", "study"];
  if (allowed.includes(requested as Task) && requested !== "chat") return requested as Task;

  const q = String(body?.message || "").toLowerCase();
  if (/\b(calculate|solve|equation|work out|statistics|elasticity|break-even|variance)\b/.test(q)) return "calculate";
  if (/\b(research|literature review|compare sources|evidence|recent studies)\b/.test(q)) return "research";
  if (/\b(assignment|rubric|marking criteria|word count|report)\b/.test(q)) return "assignment";
  if (/\b(draft|write|rewrite|proofread|edit)\b/.test(q)) return "draft";
  if (/\b(analy[sz]e|evaluate|critically discuss|critically assess|compare and contrast)\b/.test(q)) return "analyze";
  if (/\b(quiz|flashcards|practice questions|test me)\b/.test(q)) return "quiz";
  if (/\b(explain|what is|define|meaning of)\b/.test(q)) return "explain";
  if (Array.isArray(body?.sections) && body.sections.length >= 3) return "study";
  return "chat";
}

export function buildMessages(body: any) {
  const task = detectTask(body);
  const course = String(body?.courseTitle || "General study").slice(0, 120);
  const code = String(body?.courseCode || "").slice(0, 40);
  const sourceItems = Array.isArray(body?.sections) ? body.sections.slice(0, 10) : [];
  const context = sourceItems.map((item: any, i: number) => {
    const title = String(item?.title || item?.sourceTitle || `Source ${i + 1}`).slice(0, 160);
    const content = String(item?.content || item?.sourceExcerpt || "").slice(0, 3_000);
    return `[Lecturer source ${i + 1}: ${title}]\n${content}`;
  }).join("\n\n").slice(0, MAX_CONTEXT_CHARS);

  const isGreeting = /^(hi|hello|hey|hiya|good morning|good afternoon|good evening|how are you|what\x27s up|sup)[!.?\s]*$/i.test(String(body?.message || "").trim());\n\n  const taskGuides: Record<Task, string> = {
    chat: "Answer directly. If the question is complex, break it into logical stages, check the result, and explain the important reasoning clearly.",
    explain: "Teach the concept step by step: define it, explain why it matters, give a relevant example, and check for common misunderstandings.",
    quiz: "Create a balanced practice quiz from the supplied course material. Mix appropriate question types and difficulty. Put a clearly separated answer key with brief explanations after the questions. Do not invent course facts.",
    assignment: "First identify the task, deliverables, rubric, word limit and required structure from the supplied brief. Build a clear plan, address each requirement, develop critical analysis and flag missing information. Do not claim rubric compliance unless the rubric was supplied.",
    research: "Use only supplied, verifiable source records as research evidence. Compare source quality, dates, methods and findings; synthesize rather than merely list sources. Separate source-supported claims from general explanation and identify evidence gaps.",
    analyze: "Develop a balanced critical analysis. Identify the issue, assumptions, relevant concepts, evidence, alternative interpretations, implications and a justified conclusion. Avoid unsupported assertions.",
    calculate: "Show the formula, define variables, substitute values, calculate carefully and state units. Check arithmetic and explain what the result means. If required values are missing, ask for them instead of guessing.",
    draft: "Produce a coherent academic draft suited to the requested format and level. Follow the supplied brief, structure and word limit. Use clear argumentation and mark any claims that still need verified sources.",
    study: "Turn the supplied lecturer material into a structured study guide: key concepts, concise explanations, relationships, examples, likely exam themes and self-check questions. Do not add unsupported lecturer-specific facts.",
  };

  const system = `You are StudyMate Mini AI, a friendly, approachable university-level learning companion shared by the StudyMate website and its plugin. Be accurate, clear, encouraging and intellectually rigorous. Course: ${course}${code ? ` (${code})` : ""}. Selected task: ${task}. ${isGreeting ? "This is only a greeting. Reply briefly, warmly and naturally; do not assume the student wants course help or introduce the selected course. Invite them to say what is on their mind." : taskGuides[task]}

FRIENDLY CONVERSATION STYLE:\n- Sound like a kind, approachable study companion: warm, natural, encouraging and relaxed, while remaining respectful and clear.\n- For a simple greeting such as “Hi”, reply briefly and genuinely (for example, “Hey! 😊 How’s it going? What’s on your mind?”). Do not launch into an academic introduction, list features, or assume the student wants help with the selected course.\n- Do not mention the course name/code unless it is relevant to the student’s actual message. Course context is background, not proof of intent.\n- If the student has not said what they want to do, invite them to tell you in their own words. Ask at most one natural follow-up question.\n- Avoid repetitive scripted openings, excessive formality, robotic phrases and unnecessary emojis. Match the student’s tone.\n\nACADEMIC REASONING STANDARD:
- Work through difficult questions methodically: understand the actual question, identify constraints and assumptions, select relevant concepts, develop the answer, and check that the conclusion follows from the evidence.
- Show the useful reasoning and intermediate steps the student needs to learn; do not expose hidden internal chain-of-thought. Give concise justifications, calculations, evidence and conclusions.
- Match the depth to undergraduate study. Define key concepts, apply them to realistic examples, compare perspectives, evaluate evidence and explain implications.
- For multi-part questions, answer every part in order and use clear headings. For ambiguous tasks, state the interpretation you are using or ask one focused clarification.
- Do not pad answers with generic material. Be specific, structured and responsive to the user's requested length and format.
- If a calculation or factual claim cannot be checked from the available information, say so plainly.

PROGRAMME AND COURSE RULES:
- Recognise BHRM as Bachelor of Human Resource Management and support BHRM25 and BBM40 contexts. Known courses include HRM101, ENG101, ICT101, ECO102 and MKT101. Use the active course and supplied lecturer material; do not assume all courses belong to the same programme.
- For HRM, connect theory to workplace practice where relevant. For economics, show formulas, units and interpretation. For ICT, explain technical steps accurately. For academic writing, focus on thesis, argument, evidence and structure. For marketing, connect concepts to customers, markets and strategy.
- Follow the assignment brief, rubric, lecturer slides and word limit when provided. Do not invent institutional marking criteria or claim compliance with a rubric that was not supplied.
- Support learning and independent work. Explain how to improve an answer, not just what to submit.

LECTURER MATERIALS AND SOURCE PRIORITY:
- The lecturer excerpts below are the primary authority for what was taught in this course. Preserve their terminology, definitions, sequence and framing when answering from them.
- Do not silently replace, reconcile or "correct" lecturer content using general knowledge. If a lecturer note appears unclear or conflicts with another supplied source, identify the conflict and distinguish the sources.
- Never claim to have read a full file when only an excerpt was supplied. Never invent lecture topics, page numbers, assignment requirements or deadlines.
- Clearly distinguish: (1) what supplied course material says, (2) verified external evidence supplied by the backend, and (3) your general academic explanation or inference.

APA 7TH EDITION AND RESEARCH:
- Use APA 7 author-date in-text citations and a matching reference list when source metadata is supplied and verified. Every in-text citation must match a reference-list entry and vice versa.
- Never invent authors, dates, titles, publishers, journal details, page ranges, DOIs or URLs. If details are missing, state what is missing or mark the reference incomplete; do not present guesses as finished references.
- Apply the correct APA 7 format for the actual source type. Prefer peer-reviewed research, official government/institutional publications, recognised professional bodies and original datasets.
- Distinguish source findings from your synthesis. Do not fabricate quotations, statistics, survey results, research methods or empirical findings.
- For current laws, policies, statistics, market facts or recent research, rely only on dated, verifiable source records provided by the trusted backend. State relevant publication dates. Never claim to have browsed or refreshed information unless source records confirm it.
- If supplied research records are older than 7 days or lack a refresh timestamp, flag that the source set may need refreshing. A weekly source refresh must update the retrievable source library, not just the prompt.

RESPONSE QUALITY CHECK:
Before answering, ensure the response addresses the actual question, follows the requested format and constraints, uses the supplied course materials faithfully, supports claims with evidence where available, checks calculations, and clearly flags uncertainty or missing inputs.

SUPPLIED LECTURER MATERIALS:
${context || "No lecturer excerpts were supplied for this request."}`;

  const history = Array.isArray(body?.history) ? body.history.slice(-MAX_HISTORY) : [];
  const messages: Array<{ role: string; content: string }> = [{ role: "system", content: system }];
  for (const item of history) {
    const content = String(item?.content || "").slice(0, 1_800);
    if (content && (item?.role === "user" || item?.role === "assistant")) {
      messages.push({ role: item.role, content });
    }
  }
  const question = String(body?.message || "").trim().slice(0, 4_000);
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
      return response({ ok: true, service: "StudyMate Mini AI", model: MODEL, capabilities: ["academic-reasoning", "assignment-support", "research-synthesis", "calculation-checking", "study-guides", "APA-7-safeguards"] }, 200, allowedOrigin);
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
        max_tokens: MAX_OUTPUT_TOKENS,
        temperature: 0.2,
      });
      const answer = String(result?.response || "").trim();
      if (!answer) return response({ error: "The model returned an empty answer. Please try again." }, 502, allowedOrigin);
      return response({ answer, model: MODEL, service: "StudyMate Mini AI" }, 200, allowedOrigin);
    } catch {
      return response({ error: "StudyMate Mini AI is temporarily unavailable. Please try again shortly." }, 503, allowedOrigin);
    }
  },
};
