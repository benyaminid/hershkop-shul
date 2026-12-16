import { json, sameOrigin } from "../../_lib/admin-auth.js";
import { recordAliyahResponse } from "../../_lib/push.js";

export async function onRequest({ request, env }) {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!sameOrigin(request)) return json({ error: "Request rejected" }, 403);
  if (!env.PRODUCT_IMAGES) return json({ error: "Push storage unavailable" }, 503);
  try {
    const raw = await request.text();
    if (raw.length > 3000) return json({ error: "Request too large" }, 413);
    const input = JSON.parse(raw);
    const week = String(input.week || "");
    const personId = String(input.personId || "");
    const token = String(input.token || "");
    const endpoint = String(input.endpoint || "");
    const response = String(input.response || "");
    const date = new Date(week + "T00:00:00.000Z");
    if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(week) || Number.isNaN(date.getTime()) || date.toISOString().slice(0,10) !== week || date.getUTCDay() !== 0 || !personId || personId.length > 128 || token.length > 100) return json({ error: "Invalid confirmation" }, 400);
    const result = await recordAliyahResponse(env, { endpoint, week, personId, token, response });
    return json({ success: true, ...result });
  } catch (error) {
    if (error?.message === "SubscriptionIdentityMismatch") return json({ error: "המכשיר אינו משויך לאיש הקשר הזה" }, 403);
    if (error?.message === "ConfirmationNotFound") return json({ error: "בקשת האימות לא נמצאה או שפג תוקפה" }, 404);
    return json({ error: "לא ניתן לשמור את התשובה" }, 400);
  }
}
