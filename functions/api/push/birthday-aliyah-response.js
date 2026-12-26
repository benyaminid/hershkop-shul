import { json } from "../../_lib/admin-auth.js";
import { recordBirthdayAliyahResponse } from "../../_lib/push.js";

export async function onRequest({ request, env }) {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!env.PRODUCT_IMAGES) return json({ error: "אחסון ההתראות אינו זמין" }, 503);
  try {
    const raw = await request.text();
    if (raw.length > 3000) return json({ error: "הבקשה גדולה מדי" }, 413);
    const input = JSON.parse(raw);
    const result = await recordBirthdayAliyahResponse(env, {
      endpoint: String(input.endpoint || ""),
      requestId: String(input.requestId || ""),
      token: String(input.token || "")
    });
    return json({ success: true, ...result });
  } catch (error) {
    if (error?.message === "SubscriptionIdentityMismatch") return json({ error: "המכשיר אינו משויך לחשבון הגבאי" }, 403);
    if (error?.message === "ConfirmationNotFound") return json({ error: "בקשת העלייה לא נמצאה או שפג תוקפה" }, 404);
    return json({ error: "לא ניתן לאשר את בקשת העלייה" }, 400);
  }
}
