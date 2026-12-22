interface Env {
  AI: { run(model: string, input: Record<string, unknown>): Promise<any> };
  ASSETS: { fetch(request: Request): Promise<Response> };
  STUDYMATE_INTERNAL_KEY: string;
}
const MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== "/api/ai") return env.ASSETS.fetch(request);
    if (request.method !== "POST") return Response.json({ error: "Method not allowed." }, { status: 405 });
    // Trim both sides so a copied secret with accidental surrounding whitespace still authenticates.
    const supplied = (request.headers.get("x-studymate-internal-key") || "").trim();
    const configuredKey = (env.STUDYMATE_INTERNAL_KEY || "").trim();
    if (!configuredKey || !supplied || supplied.length !== configuredKey.length) {
      console.warn("[StudyMate AI] Internal-key authentication rejected", {
        reason: !configuredKey ? "worker_secret_missing" : !supplied ? "request_header_missing" : "key_length_mismatch",
        suppliedLength: supplied.length,
        configuredLength: configuredKey.length,
      });
      return Response.json({ error: "Unauthorized." }, { status: 401 });
    }
    const enc = new TextEncoder();
    const [a, b] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(supplied)), crypto.subtle.digest("SHA-256", enc.encode(configuredKey))]);
    const x = new Uint8Array(a), y = new Uint8Array(b);
    let diff = 0;
    for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
    if (diff !== 0) {
      console.warn("[StudyMate AI] Internal-key authentication rejected", {
        reason: "key_value_mismatch",
        suppliedLength: supplied.length,
        configuredLength: configuredKey.length,
      });
      return Response.json({ error: "Unauthorized." }, { status: 401 });
    }
    let body: any;
    try { body = await request.json(); } catch { return Response.json({ error: "Invalid request." }, { status: 400 }); }
    const { action, requestBody } = body || {};
    if (!["chat", "study_guide"].includes(action) || !requestBody) return Response.json({ error: "Unsupported AI request." }, { status: 400 });
    const messages: Array<{ role: string; content: string }> = [];
    const systemText = requestBody.systemInstruction?.parts?.map((p: any) => p.text || "").join("\n");
    if (systemText) messages.push({ role: "system", content: systemText });
    for (const item of requestBody.contents || []) {
      const content = (item.parts || []).map((p: any) => p.text || "").join("\n");
      if (content) messages.push({ role: item.role === "model" ? "assistant" : "user", content });
    }
    try {
      const result = await env.AI.run(MODEL, { messages, max_tokens: action === "chat" ? 2600 : 6000, ...(action === "study_guide" ? { response_format: { type: "json_object" } } : {}) });
      const output = typeof result?.response === "string" ? result.response : "";
      if (!output.trim()) return Response.json({ error: "Cloudflare AI returned an empty response." }, { status: 502 });
      if (action === "chat") return Response.json({ answer: output, model: MODEL });
      try { return Response.json({ guide: JSON.parse(output), model: MODEL }); }
      catch { return Response.json({ error: "Cloudflare AI returned invalid study-guide JSON." }, { status: 502 }); }
    } catch (error) {
      return Response.json({ error: error instanceof Error ? error.message : "Cloudflare AI request failed." }, { status: 503 });
    }
  },
};
