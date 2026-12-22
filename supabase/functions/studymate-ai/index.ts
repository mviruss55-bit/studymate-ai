import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: corsHeaders });

const schema = {
  type: "object", additionalProperties: false,
  properties: {
    courseOverview: { type: "string" },
    learningObjectives: { type: "array", items: { type: "string" } },
    chapters: { type: "array", items: { type: "object", additionalProperties: false, properties: {
      title: { type: "string" }, explanation: { type: "string" }, keyConcepts: { type: "array", items: { type: "string" } },
      workedExample: { type: "string" }, examFocus: { type: "array", items: { type: "string" } },
    }, required: ["title", "explanation", "keyConcepts", "workedExample", "examFocus"] } },
    revisionQuestions: { type: "array", items: { type: "object", additionalProperties: false, properties: {
      question: { type: "string" }, answer: { type: "string" }, difficulty: { type: "string", enum: ["Basic", "Intermediate", "Advanced"] },
    }, required: ["question", "answer", "difficulty"] } },
    flashcards: { type: "array", items: { type: "object", additionalProperties: false, properties: {
      front: { type: "string" }, back: { type: "string" },
    }, required: ["front", "back"] } },
    studyTips: { type: "array", items: { type: "string" } },
  },
  required: ["courseOverview", "learningObjectives", "chapters", "revisionQuestions", "flashcards", "studyTips"],
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const token = req.headers.get("Authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return json({ error: "Please sign in to StudyMate before using AI Study Room." }, 401);
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const apiKey = Deno.env.get("OPENAI_API_KEY");
  if (!supabaseUrl || !anonKey) return json({ error: "StudyMate authentication is not configured." }, 500);
  if (!apiKey) return json({ error: "AI is not configured yet. Add OPENAI_API_KEY to your Supabase Edge Function secrets." }, 503);

  const authClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: user, error: authError } = await authClient.auth.getUser(token);
  if (authError || !user.user) return json({ error: "Your StudyMate session is invalid or expired. Please sign in again." }, 401);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Invalid request body." }, 400); }
  const courseTitle = String(body?.courseTitle || "").trim().slice(0, 160);
  const courseCode = String(body?.courseCode || "").trim().slice(0, 80);
  if (!courseTitle || !Array.isArray(body?.sections) || !body.sections.length) {
    return json({ error: "Choose a course with Master Notes first." }, 400);
  }

  const sections = body.sections.slice(0, 12).map((section: any) => ({
    title: String(section?.title || section?.sourceTitle || "Course topic").slice(0, 160),
    summary: String(section?.summary || "").slice(0, 1800),
    topics: Array.isArray(section?.topicBlocks) ? section.topicBlocks.slice(0, 10).map((topic: any) => ({
      title: String(topic?.title || "").slice(0, 160),
      paragraphs: Array.isArray(topic?.paragraphs) ? topic.paragraphs.slice(0, 6).map((p: any) => String(p).slice(0, 1100)) : [],
    })) : [],
    keyPoints: Array.isArray(section?.keyPoints) ? section.keyPoints.slice(0, 12).map((p: any) => String(p).slice(0, 500)) : [],
    glossary: Array.isArray(section?.glossary) ? section.glossary.slice(0, 12).map((item: any) => ({
      term: String(item?.term || "").slice(0, 100), definition: String(item?.definition || "").slice(0, 400),
    })) : [],
    sourceExcerpt: String(section?.content || "").slice(0, 1800),
  }));
  const source = JSON.stringify({ courseTitle, courseCode, sections });
  if (source.length > 30000) return json({ error: "This course has too much source text for one request. Generate a guide from fewer chapters at a time." }, 413);

  const prompt = `Create a high-quality study guide using ONLY the supplied lecturer material.
Course: ${courseTitle} (${courseCode || "no course code"}).

Teach the concepts in clear student-friendly language, not merely by copying the source. Preserve terminology, formulas, distinctions and examples accurately. Do not invent facts, references, course requirements or syllabus topics. If no worked example is supported, say so. Make revision questions test understanding and application and provide source-grounded model answers. Keep flashcards concise and useful for active recall. Flag unclear or missing information. Exclude assignment instructions from study content.

LECTURER MATERIAL:
${source}`;

  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gpt-6.1-terra", store: false, max_output_tokens: 6000,
        input: [{ role: "user", content: [{ type: "input_text", text: prompt }] }],
        text: { format: { type: "json_schema", name: "studymate_course_study_guide", strict: true, schema } },
      }),
    });
    const result = await response.json();
    if (!response.ok) {
      return json({ error: result?.error?.message || "The AI service could not complete this request." }, response.status === 429 ? 429 : 502);
    }
    const output = (result.output || []).flatMap((item: any) => item.content || [])
      .filter((item: any) => item.type === "output_text").map((item: any) => item.text).join("");
    if (!output) return json({ error: "The AI returned no study guide. Please try again." }, 502);
    return json({ guide: JSON.parse(output), model: "gpt-6.1-terra" });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Unexpected AI service error." }, 500);
  }
});
