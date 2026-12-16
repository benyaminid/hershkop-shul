import { json, sameOrigin, isAdmin } from "../../_lib/admin-auth.js";
import { broadcastEvent, resolvePushTargets } from "../../_lib/push.js";

// Admin-only broadcast to all active Push subscribers, regardless of notification category preferences.
export async function onRequest({ request, env, waitUntil }) {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!(await isAdmin(request, env))) return json({ error: "נדרשת התחברות" }, 401);
  if (!sameOrigin(request)) return json({ error: "Request rejected" }, 403);
  if (!env.PRODUCT_IMAGES) return json({ error: "אחסון ההתראות עדיין לא חובר" }, 503);
  try {
    const raw = await request.text();
    if (raw.length > 20000) return json({ error: "ההודעה ארוכה מדי" }, 413);
    const input = JSON.parse(raw);
    const body = typeof input?.body === "string" ? input.body.trim() : "";
    const selection = input?.selection && typeof input.selection === "object" ? input.selection : { all: true };
    if (!body || body.length > 500) return json({ error: "יש להזין הודעה באורך של עד 500 תווים" }, 400);
    const target = await resolvePushTargets(env, selection);
    if (waitUntil) {
      waitUntil(broadcastEvent(env, body, selection, target));
      return json({ success: true, accepted: true, recipients: target.recipientCount, devices: target.deviceCount });
    }
    const result = await broadcastEvent(env, body, selection, target);
    return json({ success: true, ...result });
  } catch (error) {
    console.error("Push broadcast failed:", error?.message || "UnknownError");
    return json({ error: "לא ניתן לשלוח את ההתראה כרגע" }, 502);
  }
}
