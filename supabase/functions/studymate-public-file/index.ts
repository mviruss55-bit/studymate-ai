import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  const length = Number(req.headers.get("content-length") || "0");
  if (length > 2000) return json({ error: "Request is too large." }, 413);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) return json({ error: "Public document access is not configured." }, 503);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Invalid request." }, 400); }
  const materialId = String(body?.materialId || "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(materialId)) return json({ error: "Choose a valid course document." }, 400);

  const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("studymate-file:" + ip));
  const fingerprint = Array.from(new Uint8Array(digest)).map(value => value.toString(16).padStart(2, "0")).join("");
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: allowed, error: quotaError } = await admin.rpc("consume_studymate_public_quota", {
    p_fingerprint: fingerprint, p_limit: 100, p_window_seconds: 3600,
  });
  if (quotaError) return json({ error: "Document access is temporarily unavailable." }, 503);
  if (allowed !== true) return json({ error: "Too many document requests from this network. Please try again later." }, 429);

  const { data: material, error } = await admin.from("course_materials")
    .select("storage_path,user_id,course_id,title,content_text,detected_metadata")
    .eq("id", materialId)
    .not("storage_path", "is", null)
    .maybeSingle();
  if (error || !material?.storage_path || !material?.user_id || !material?.course_id) {
    return json({ error: "This course document is unavailable." }, 404);
  }
  const expectedPrefix = material.user_id + "/";
  if (!String(material.storage_path).startsWith(expectedPrefix)) {
    return json({ error: "This document is not in the shared course library." }, 404);
  }
  const { data: signed, error: signError } = await admin.storage
    .from("studymate-files").createSignedUrl(material.storage_path, 60);
  if (signError || !signed?.signedUrl) return json({ error: "Could not prepare this document. Please try again." }, 502);
  const metadata = material.detected_metadata && typeof material.detected_metadata === "object" ? material.detected_metadata : {};
  return json({ signedUrl: signed.signedUrl, expiresIn: 60, archiveEntry: typeof metadata.archiveEntry === "string" ? metadata.archiveEntry : null, mimeType: typeof metadata.mimeType === "string" ? metadata.mimeType : "application/octet-stream", fileName: typeof metadata.originalFileName === "string" ? metadata.originalFileName : material.title, previewText: typeof material.content_text === "string" ? material.content_text.slice(0, 80000) : "" });
});
