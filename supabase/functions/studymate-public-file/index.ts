import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: corsHeaders });

async function hashClientIp(req: Request): Promise<string> {
  const forwarded = req.headers.get("cf-connecting-ip")
    || req.headers.get("x-real-ip")
    || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "unknown-client";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(forwarded));
  return Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) return json({ error: "Secure file access is not configured." }, 503);

  let body: any;
  try {
    const raw = await req.text();
    if (raw.length > 3000) return json({ error: "Invalid request size." }, 413);
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Invalid request body." }, 400);
  }

  const materialId = String(body?.materialId || "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(materialId)) {
    return json({ error: "The requested course document could not be found." }, 404);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const ipHash = await hashClientIp(req);
  for (const [endpoint, seconds, limit] of [["file_minute", 60, 30], ["file_day", 86400, 300]] as const) {
    const { data: allowed, error } = await admin.rpc("consume_studymate_public_quota", {
      p_ip_hash: ipHash,
      p_endpoint: endpoint,
      p_window_seconds: seconds,
      p_max_requests: limit,
    });
    if (error) return json({ error: "Secure file access is temporarily unavailable." }, 503);
    if (allowed !== true) return json({ error: "Too many document requests. Please wait and try again later." }, 429);
  }

  const { data: material, error: materialError } = await admin
    .from("course_materials")
    .select("storage_path")
    .eq("id", materialId)
    .maybeSingle();

  if (materialError || !material?.storage_path) {
    return json({ error: "The original document is not available." }, 404);
  }

  const storagePath = String(material.storage_path);
  const parts = storagePath.split("/");
  if (parts.length !== 2 || !/^[0-9a-f-]{36}$/i.test(parts[0]) || parts[1].includes("..")) {
    return json({ error: "The stored document path is invalid." }, 500);
  }

  const { data: signed, error: signError } = await admin
    .storage.from("studymate-files")
    .createSignedUrl(storagePath, 60);

  if (signError || !signed?.signedUrl) {
    return json({ error: "Could not create a secure document link. Please try again." }, 503);
  }

  return json({ signedUrl: signed.signedUrl, expiresIn: 60 });
});
