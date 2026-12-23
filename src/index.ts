interface Env {
  AI: { run(model: string, input: Record<string, unknown>): Promise<any> };
  ASSETS: { fetch(request: Request): Promise<Response> };
  STUDYMATE_INTERNAL_KEY: string;
}
const MODEL = "@cf/zai-org/glm-4.7-flash";

/** Apply baseline browser protections to both Worker API and asset responses. */
function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "microphone=(self), camera=(), geolocation=()");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
const json = (data: unknown, status = 200) =>
  withSecurityHeaders(Response.json(data, { status }));

function classifyReasoning(messages: Array<{ role: string; content: string }>) {
  const latestQuestion = [...messages].reverse().find(message => message.role === "user")?.content || "";
  const greeting = /^(hi|hello|hey|heya|good morning|good afternoon|good evening|howdy|salaam|assalaamu alaikum|how are you|ssp|s['’]?up|wassup|wsg)[!.?\s]*$/i.test(latestQuestion.trim());
  const complex = /\b(assignment|coursework|assessment|presentation|slide deck|slides|powerpoint|written report|research|literature review|critically|evaluate|analyse|analyze|compare|calculate|solve|formula|statistics|elasticity|break-even|variance|case study|methodology|essay|report|rubric|marking criteria|word count|academic writing|lecture notes|study notes|proofread|apa 7|multi-step|step by step|proof|justify|derive)\b/i.test(latestQuestion);
  return {
    greeting,
    complex,
    // Keep normal chat responsive; reserve extra reasoning for genuine academic tasks.
    reasoning_effort: "low",
    max_completion_tokens: greeting ? 256 : /\b(presentation|slide deck|slides|powerpoint|written report|assignment|coursework|essay|academic writing)\b/i.test(latestQuestion) ? 4200 : complex ? 2600 : 1100,
  };
}
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    // A missing hashed Vite chunk must be a real 404, never the SPA index.html.
    // Returning HTML for a missing JS module triggers Safari's "text/html is not a valid JavaScript MIME type" error.
    if (url.pathname.startsWith("/assets/")) {
      return withSecurityHeaders(new Response("This StudyMate asset is not present in the current deployment. Refresh the page to load the latest app version.", {
        status: 404,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store",
        },
      }));
    }
    if (!["/api/ai", "/api/transcribe"].includes(url.pathname)) {
      const assetResponse = await env.ASSETS.fetch(request);
      if (assetResponse.headers.get("content-type")?.toLowerCase().includes("text/html")) {
        const headers = new Headers(assetResponse.headers);
        headers.set("Cache-Control", "no-cache, no-store, must-revalidate");
        headers.set("CDN-Cache-Control", "no-store");
        return withSecurityHeaders(new Response(assetResponse.body, {
          status: assetResponse.status,
          statusText: assetResponse.statusText,
          headers,
        }));
      }
      return withSecurityHeaders(assetResponse);
    }
    if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);
    // Trim both sides so a copied secret with accidental surrounding whitespace still authenticates.
    const supplied = (request.headers.get("x-studymate-internal-key") || "").trim();
    const configuredKey = (env.STUDYMATE_INTERNAL_KEY || "").trim();
    if (!configuredKey) {
      console.error("[StudyMate AI] Internal-key authentication is unavailable", {
        reason: "worker_secret_missing",
      });
      return json({ error: "Unauthorized." }, 401);
    }
    const enc = new TextEncoder();
    // Hash both inputs first so the comparison always uses equal-length values.
    // Do not return early for a missing or differently sized supplied key.
    const [suppliedDigest, configuredDigest] = await Promise.all([
      crypto.subtle.digest("SHA-256", enc.encode(supplied)),
      crypto.subtle.digest("SHA-256", enc.encode(configuredKey)),
    ]);
    // timingSafeEqual is a Cloudflare Workers Web Crypto extension.
    const subtle = crypto.subtle as SubtleCrypto & {
      timingSafeEqual(a: ArrayBuffer, b: ArrayBuffer): boolean;
    };
    const authenticated = subtle.timingSafeEqual(suppliedDigest, configuredDigest);
    if (!authenticated) {
      console.warn("[StudyMate AI] Internal-key authentication rejected", {
        reason: supplied ? "key_value_mismatch" : "request_header_missing",
      });
      return json({ error: "Unauthorized." }, 401);
    }
    let body: any;
    try { body = await request.json(); } catch { return json({ error: "Invalid request." }, 400); }

    if (url.pathname === "/api/transcribe") {
      const dataUrl = String(body?.audioDataUrl || "");
      const match = dataUrl.match(/^data:audio\/[a-z0-9.+-]+;base64,([A-Za-z0-9+/=]+)$/i);
      if (!match || match[1].length > 11.5 * 1024 * 1024) {
        return json({ error: "The audio recording is invalid or too large." }, 400);
      }
      try {
        const result = await env.AI.run("@cf/openai/whisper-large-v3-turbo", {
          // Workers AI Whisper accepts base64-encoded audio in its audio field.
          audio: match[1],
          task: "transcribe",
          ...(typeof body?.language === "string" && /^[a-z]{2}$/i.test(body.language) ? { language: body.language.toLowerCase() } : {}),
          condition_on_previous_text: false,
          vad_filter: true,
        });
        const transcript = String(result?.text || "").trim();
        if (!transcript) return json({ error: "No clear speech was detected. Try recording again." }, 422);
        return json({ transcript, model: "@cf/openai/whisper-large-v3-turbo" });
      } catch (error) {
        console.error("[StudyMate AI] Whisper transcription failed", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
        return json({ error: "Cloudflare voice transcription is temporarily unavailable." }, 503);
      }
    }

    const { action, requestBody } = body || {};
    if (!["chat", "study_guide"].includes(action) || !requestBody) return json({ error: "Unsupported AI request." }, 400);
    const messages: Array<{ role: string; content: string }> = [];
    const systemText = requestBody.systemInstruction?.parts?.map((p: any) => p.text || "").join("\n");
    if (systemText) messages.push({ role: "system", content: systemText });
    for (const item of requestBody.contents || []) {
      const content = (item.parts || []).map((p: any) => p.text || "").join("\n");
      if (content) messages.push({ role: item.role === "model" ? "assistant" : "user", content });
    }
    try {
      const reasoning = action === "chat"
        ? classifyReasoning(messages)
        : { reasoning_effort: "medium", max_completion_tokens: 6000 };
      const result = await env.AI.run(MODEL, {
        messages: action === "chat" ? [
          ...(messages[0]?.role === "system" ? [messages[0]] : []),
          ...messages.filter(message => message.role !== "system").slice(-9)
        ] : messages,
        max_completion_tokens: reasoning.max_completion_tokens,
        reasoning_effort: reasoning.reasoning_effort,
        temperature: 0.2,
        ...(action === "chat" && body?.stream === true ? { stream: true } : {}),
        ...(action === "study_guide" ? { response_format: { type: "json_object" } } : {}),
      });
      if (action === "chat" && body?.stream === true && result && typeof result.getReader === "function") {
        return withSecurityHeaders(new Response(result, {
          headers: {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
            "X-Accel-Buffering": "no",
          },
        }));
      }
      const output = typeof result?.response === "string"
        ? result.response
        : typeof result?.choices?.[0]?.message?.content === "string"
          ? result.choices[0].message.content
          : "";
      if (!output.trim()) return json({ error: "Cloudflare AI returned an empty answer." }, 502);
      if (action === "chat") return json({ answer: output, model: MODEL, reasoning: reasoning.reasoning_effort });
      try { return json({ guide: JSON.parse(output), model: MODEL }); }
      catch { return json({ error: "Cloudflare AI returned invalid study-guide JSON." }, 502); }
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : "Cloudflare AI request failed." }, 503);
    }
  },
};
