import { json, sameOrigin, isAdmin } from "../../_lib/admin-auth.js";
import { sendAliyahConfirmation } from "../../_lib/push.js";

export async function onRequest({ request, env, waitUntil }) {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!(await isAdmin(request, env))) return json({ error: "נדרשת התחברות מנהל" }, 401);
  if (!sameOrigin(request)) return json({ error: "Request rejected" }, 403);
  if (!env.FAMILY_DB || !env.PRODUCT_IMAGES) return json({ error: "מאגר הקהילה או ההתראות אינו זמין" }, 503);
  try {
    const raw = await request.text();
    if (raw.length > 5000) return json({ error: "הבקשה גדולה מדי" }, 413);
    const input = JSON.parse(raw);
    const week = String(input.week || "");
    const personId = String(input.personId || "");
    const parsha = String(input.parsha || "").trim();
    const reason = String(input.reason || "").trim();
    const body = String(input.body || "").trim();
    const date = new Date(week + "T00:00:00.000Z");
    if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(week) || Number.isNaN(date.getTime()) || date.toISOString().slice(0,10) !== week || date.getUTCDay() !== 0) return json({ error: "תאריך השבוע אינו תקין" }, 400);
    if (!personId || personId.length > 128 || !parsha || parsha.length > 80 || !reason || reason.length > 180 || !body || body.length > 500) return json({ error: "פרטי האימות חסרים או ארוכים מדי" }, 400);
    const result = await sendAliyahConfirmation(env, { week, personId, parsha, reason, body });
    return json({ success: true, ...result });
  } catch (error) {
    if (error?.message === "PersonNotFound") return json({ error: "איש הקשר לא נמצא או אינו פעיל" }, 404);
    console.error("Aliyah confirmation send failed:", error?.message || "UnknownError");
    return json({ error: "לא ניתן לשלוח את בקשת האימות כרגע" }, 502);
  }
}
