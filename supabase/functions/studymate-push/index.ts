import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import * as webpush from "npm:web-push@4.0.0";

const VAPID_PUBLIC_KEY = "BKvVQrVrM02lsMr4m6nke9uZBOpqfhVdNvDGDgpZpdDfSMgjAPdmcqb95YSCPN-qOfx0HzwIf5tKbnvHsBuoAqA";
const VAPID_SUBJECT = "https://studymate-ai.mviruss55.workers.dev";
const ALLOWED_ORIGINS = new Set([
  "https://studymate-ai.mviruss55.workers.dev",
]);
const encoder = new TextEncoder();
const decoder = new TextDecoder();

type PushConfig = { vapid_private_key: string; cron_secret: string };
type PushSubscriptionPayload = {
  endpoint: string;
  expirationTime?: number | null;
  keys: { p256dh: string; auth: string };
};

let cachedAdmin: SupabaseClient | null = null;
let cachedPushConfig: { value: PushConfig; loadedAt: number } | null = null;
let vapidConfigured = false;

function getAdmin(): SupabaseClient {
  if (cachedAdmin) return cachedAdmin;
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) throw new Error("Push service is not configured.");
  cachedAdmin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return cachedAdmin;
}

async function getPushConfig(force = false): Promise<PushConfig> {
  if (!force && cachedPushConfig && Date.now() - cachedPushConfig.loadedAt < 5 * 60_000) {
    return cachedPushConfig.value;
  }
  const { data, error } = await getAdmin().rpc("studymate_get_push_config");
  if (error || !data?.vapid_private_key || !data?.cron_secret) {
    throw new Error("Background notification secrets are not configured.");
  }
  const value: PushConfig = {
    vapid_private_key: String(data.vapid_private_key),
    cron_secret: String(data.cron_secret),
  };
  cachedPushConfig = { value, loadedAt: Date.now() };
  return value;
}

function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = origin && ALLOWED_ORIGINS.has(origin) ? origin : "https://studymate-ai.mviruss55.workers.dev";
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
  };
}

function json(data: unknown, status = 200, origin: string | null = null): Response {
  return new Response(JSON.stringify(data), { status, headers: corsHeaders(origin) });
}

function decodeBase64Url(value: string): Uint8Array {
  const normal = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normal + "=".repeat((4 - (normal.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}

async function sha256(value: string): Promise<string> {
  return toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value))));
}

function isValidDeviceId(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function isAllowedPushEndpoint(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
    const host = url.hostname.toLowerCase();
    return host === "web.push.apple.com" ||
      host.endsWith(".push.apple.com") ||
      host === "fcm.googleapis.com" ||
      host.endsWith(".push.services.mozilla.com") ||
      host.endsWith(".notify.windows.com") ||
      host.endsWith(".push.windows.com");
  } catch {
    return false;
  }
}

function isValidSubscription(value: unknown): value is PushSubscriptionPayload {
  if (!value || typeof value !== "object") return false;
  const sub = value as Record<string, unknown>;
  if (typeof sub.endpoint !== "string" || sub.endpoint.length > 4096 || !isAllowedPushEndpoint(sub.endpoint)) return false;
  if (!sub.keys || typeof sub.keys !== "object") return false;
  const keys = sub.keys as Record<string, unknown>;
  if (typeof keys.p256dh !== "string" || typeof keys.auth !== "string") return false;
  try {
    return decodeBase64Url(keys.p256dh).length === 65 &&
      decodeBase64Url(keys.auth).length === 16;
  } catch {
    return false;
  }
}

function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let i = 0; i < left.length; i++) difference |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return difference === 0;
}

async function verifyCronRequest(request: Request, rawBody: string): Promise<boolean> {
  const timestamp = request.headers.get("x-studymate-timestamp") || "";
  const signature = request.headers.get("x-studymate-signature") || "";
  if (!/^\d{10}$/.test(timestamp) || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const config = await getPushConfig();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(config.cron_secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signed = await crypto.subtle.sign("HMAC", key, encoder.encode(timestamp + "." + rawBody));
  const expected = toHex(new Uint8Array(signed));
  return constantTimeEqual(expected, signature.toLowerCase());
}

async function consumeDeviceQuota(admin: SupabaseClient, action: string, deviceId: string, request: Request): Promise<boolean> {
  const deviceFingerprint = await sha256("push:" + action + ":device:" + deviceId);
  const { data: deviceAllowed, error: deviceError } = await admin.rpc("consume_studymate_public_quota", {
    p_fingerprint: deviceFingerprint,
    p_limit: 30,
    p_window_seconds: 3600,
  });
  if (deviceError) throw new Error("Notification request could not be rate-checked.");
  if (deviceAllowed !== true) return false;

  // Also cap setup attempts per network so callers cannot evade the device
  // limit by generating a fresh browser UUID on every request.
  const clientAddress = request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-real-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "";
  if (clientAddress) {
    const networkFingerprint = await sha256("push:" + action + ":network:" + clientAddress);
    const { data: networkAllowed, error: networkError } = await admin.rpc("consume_studymate_public_quota", {
      p_fingerprint: networkFingerprint,
      p_limit: 90,
      p_window_seconds: 3600,
    });
    if (networkError) throw new Error("Notification request could not be rate-checked.");
    if (networkAllowed !== true) return false;
  }
  return true;
}

async function subscribe(deviceId: string, subscription: PushSubscriptionPayload, request: Request): Promise<void> {
  const admin = getAdmin();
  if (!(await consumeDeviceQuota(admin, "subscribe", deviceId, request))) {
    throw new Response("Too many notification setup attempts. Try again later.", { status: 429 });
  }
  const endpointHash = await sha256(subscription.endpoint);
  const deviceHash = await sha256(deviceId);
  const { error } = await admin.from("studymate_push_subscriptions").upsert({
    endpoint_hash: endpointHash,
    device_id_hash: deviceHash,
    endpoint: subscription.endpoint,
    p256dh: subscription.keys.p256dh,
    auth: subscription.keys.auth,
    updated_at: new Date().toISOString(),
    last_seen_at: new Date().toISOString(),
  }, { onConflict: "endpoint_hash" });
  if (error) throw new Error("The device subscription could not be saved.");
}

async function unsubscribe(deviceId: string, endpoint: string, request: Request): Promise<void> {
  const admin = getAdmin();
  if (!(await consumeDeviceQuota(admin, "unsubscribe", deviceId, request))) {
    throw new Response("Too many notification setup attempts. Try again later.", { status: 429 });
  }
  const [endpointHash, deviceHash] = await Promise.all([sha256(endpoint), sha256(deviceId)]);
  const { error } = await admin.from("studymate_push_subscriptions")
    .delete()
    .eq("endpoint_hash", endpointHash)
    .eq("device_id_hash", deviceHash);
  if (error) throw new Error("The device subscription could not be removed.");
}

async function dispatchDueReminders(): Promise<Record<string, number>> {
  const admin = getAdmin();
  const config = await getPushConfig();
  if (!vapidConfigured) {
    (webpush as any).setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, config.vapid_private_key);
    vapidConfigured = true;
  }

  const now = new Date();
  const windowEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const [{ data: assignments, error: assignmentError }, { data: courses, error: courseError }, { data: subscriptions, error: subscriptionError }] = await Promise.all([
    admin.from("assignments")
      .select("id,title,due_at,status,course_id")
      .gte("due_at", now.toISOString())
      .lte("due_at", windowEnd.toISOString())
      .limit(500),
    admin.from("courses").select("id,title").limit(500),
    admin.from("studymate_push_subscriptions")
      .select("endpoint_hash,device_id_hash,endpoint,p256dh,auth")
      .limit(1000),
  ]);
  if (assignmentError || courseError || subscriptionError) {
    throw new Error("The background reminder queue could not be loaded.");
  }

  const eligibleAssignments = (assignments || []).filter((item: any) =>
    !["completed", "submitted"].includes(String(item.status || "").toLowerCase())
  );
  const activeSubscriptions = subscriptions || [];
  if (!eligibleAssignments.length || !activeSubscriptions.length) {
    return { eligible: eligibleAssignments.length, subscriptions: activeSubscriptions.length, sent: 0, expired: 0, failed: 0 };
  }

  const assignmentIds = eligibleAssignments.map((item: any) => item.id);
  const { data: sentRows, error: sentError } = await admin.from("studymate_push_deliveries")
    .select("assignment_id,endpoint_hash,due_at")
    .in("assignment_id", assignmentIds)
    .limit(5000);
  if (sentError) throw new Error("Previous notification deliveries could not be checked.");

  const sentKeys = new Set((sentRows || []).map((row: any) =>
    row.assignment_id + "|" + row.endpoint_hash + "|" + new Date(row.due_at).toISOString()
  ));
  const courseNames = new Map((courses || []).map((course: any) => [course.id, course.title || "Course"]));
  let sent = 0;
  let expired = 0;
  let failed = 0;

  for (const assignment of eligibleAssignments as any[]) {
    const due = new Date(assignment.due_at);
    const daysLeft = Math.max(0, Math.ceil((due.getTime() - now.getTime()) / 86_400_000));
    const dueAt = due.toISOString();
    const courseTitle = courseNames.get(assignment.course_id) || "Course";
    for (const subscription of activeSubscriptions as any[]) {
      const deliveryKey = assignment.id + "|" + subscription.endpoint_hash + "|" + dueAt;
      if (sentKeys.has(deliveryKey)) continue;
      const payload = {
        title: "Upcoming StudyMate deadline",
        body: String(assignment.title || "Assessment") + " is due in " + daysLeft + " day(s) · " + courseTitle,
        url: "/",
        tag: "studymate-deadline-" + assignment.id + ":" + dueAt.slice(0, 10),
      };
      try {
        await (webpush as any).sendNotification({
          endpoint: subscription.endpoint,
          keys: { p256dh: subscription.p256dh, auth: subscription.auth },
        }, JSON.stringify(payload), { TTL: 86_400, urgency: "normal" });
        const { error: insertError } = await admin.from("studymate_push_deliveries").upsert({
          assignment_id: assignment.id,
          endpoint_hash: subscription.endpoint_hash,
          due_at: dueAt,
          sent_at: new Date().toISOString(),
        }, { onConflict: "assignment_id,endpoint_hash,due_at" });
        if (insertError) throw new Error("Delivery receipt could not be stored.");
        sentKeys.add(deliveryKey);
        sent++;
      } catch (error) {
        const statusCode = Number((error as { statusCode?: number })?.statusCode || 0);
        if (statusCode === 404 || statusCode === 410) {
          await admin.from("studymate_push_subscriptions").delete().eq("endpoint_hash", subscription.endpoint_hash);
          expired++;
        } else {
          failed++;
          console.warn("[StudyMate Push] Delivery failed", { statusCode: statusCode || 0 });
        }
      }
    }
  }
  return { eligible: eligibleAssignments.length, subscriptions: activeSubscriptions.length, sent, expired, failed };
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin");
  if (origin && !ALLOWED_ORIGINS.has(origin)) return json({ error: "Origin not allowed." }, 403, null);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(origin) });

  const url = new URL(request.url);
  if (request.method === "GET" && url.pathname.endsWith("/vapid-public-key")) {
    return json({ publicKey: VAPID_PUBLIC_KEY }, 200, origin);
  }
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405, origin);

  const rawBody = await request.text();
  if (rawBody.length > 16_000) return json({ error: "Request body is too large." }, 413, origin);

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return json({ error: "Invalid JSON." }, 400, origin);
  }

  try {
    if (body.action === "dispatch") {
      if (!await verifyCronRequest(request, rawBody)) return json({ error: "Unauthorized." }, 401, origin);
      return json({ ok: true, ...(await dispatchDueReminders()) }, 200, origin);
    }

    if (body.action === "subscribe") {
      if (!isValidDeviceId(body.deviceId) || !isValidSubscription(body.subscription)) {
        return json({ error: "Invalid device or push subscription." }, 400, origin);
      }
      await subscribe(body.deviceId, body.subscription, request);
      return json({ ok: true }, 200, origin);
    }

    if (body.action === "unsubscribe") {
      if (!isValidDeviceId(body.deviceId) || typeof body.endpoint !== "string" || !isAllowedPushEndpoint(body.endpoint)) {
        return json({ error: "Invalid device or subscription endpoint." }, 400, origin);
      }
      await unsubscribe(body.deviceId, body.endpoint, request);
      return json({ ok: true }, 200, origin);
    }

    return json({ error: "Unsupported notification action." }, 400, origin);
  } catch (error) {
    if (error instanceof Response) {
      return json({ error: await error.text() }, error.status, origin);
    }
    console.error("[StudyMate Push] Request failed", {
      name: error instanceof Error ? error.name : "UnknownError",
    });
    return json({ error: "Background notifications are temporarily unavailable." }, 503, origin);
  }
});
