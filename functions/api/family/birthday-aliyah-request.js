import { json, sameOrigin } from "../../_lib/admin-auth.js";
import { principal, emailFor } from "../../_family/google_auth.js";
import { getPushSubscriptionPersonIds } from "../../_lib/push.js";
import { rebuildEventOccurrences } from "../../_family/event_generation.js";
import { sendBirthdayAliyahRequest } from "../../_lib/push.js";

function upcomingShabbatWindow() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date()).map(x => [x.type, x.value]));
  const start = new Date(parts.year + "-" + parts.month + "-" + parts.day + "T00:00:00Z");
  const daysUntilShabbat = (6 - start.getUTCDay() + 7) % 7;
  start.setUTCDate(start.getUTCDate() + daysUntilShabbat);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 6);
  return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) };
}

async function ensureFreshEvents(db) {
  const state = await db.prepare("SELECT (SELECT MAX(updated_at) FROM person_birth_dates) AS sourceUpdatedAt,(SELECT MAX(completed_at) FROM event_generation_runs WHERE status='COMPLETED') AS generatedAt").first();
  if (!state?.sourceUpdatedAt || state.generatedAt && Date.parse(state.generatedAt) >= Date.parse(state.sourceUpdatedAt)) return;
  const running = await db.prepare("SELECT generation_id FROM event_generation_runs WHERE status='RUNNING' LIMIT 1").first();
  if (!running) await rebuildEventOccurrences(db);
}

export async function onRequest({ request, env }) {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!sameOrigin(request)) return json({ error: "בקשה לא מורשית" }, 403);
  const user = await principal(request, env);
  if (!user || !user.familyId) return json({ error: "נדרשת התחברות לחשבון משפחה" }, 401);
  if (!env.FAMILY_DB || !env.PRODUCT_IMAGES) return json({ error: "מאגר הקהילה או ההתראות אינו זמין" }, 503);
  try {
    const email = await emailFor(request, env);
    const member = email ? await env.FAMILY_DB.prepare("SELECT person_id AS personId FROM user_permissions WHERE lower(google_account_email)=lower(?) AND family_id=? AND approval_status='APPROVED' AND is_active=1 AND person_id IS NOT NULL LIMIT 1").bind(email, user.familyId).first() : null;
    const subscribedPeople = await getPushSubscriptionPersonIds(env);
    if (!member?.personId || !subscribedPeople.has(member.personId)) {
      return json({ code: "PUSH_SUBSCRIPTION_REQUIRED", error: "כדי לשלוח בקשה לגבאי, חובה להפעיל התראות ולהירשם למנוי Push במכשיר הזה." }, 409);
    }
    const raw = await request.text();
    if (raw.length > 4000) return json({ error: "הבקשה גדולה מדי" }, 413);
    const input = JSON.parse(raw);
    const personIds = Array.isArray(input.personIds)
      ? [...new Set(input.personIds.filter(x => typeof x === "string" && x.length <= 128))].slice(0, 10)
      : [];
    if (!personIds.length) return json({ error: "לא נמצאו פרטי יום הולדת לבקשה" }, 400);

    await ensureFreshEvents(env.FAMILY_DB);
    const week = upcomingShabbatWindow();
    const birthdays = await env.FAMILY_DB.prepare(
      "SELECT DISTINCT e.subject_person_id AS id,e.subject_name AS name FROM event_occurrences e JOIN persons p ON p.person_id=e.subject_person_id AND p.family_id=e.family_id WHERE e.family_id=? AND e.event_type='BIRTHDAY' AND e.calculation_status='READY' AND e.subject_person_id IN (" + personIds.map(() => "?").join(",") + ") AND e.event_date>=? AND e.event_date<=? AND p.is_active=1"
    ).bind(user.familyId, ...personIds, week.start, week.end).all();
    const rows = birthdays.results || [];
    if (!rows.length) return json({ error: "לא נמצאו ימי הולדת מאומתים במשפחה לשבוע הנוכחי" }, 404);

    const family = await env.FAMILY_DB.prepare("SELECT family_name AS name FROM families WHERE family_id=? AND is_active=1 AND match_status='CONFIRMED'").bind(user.familyId).first();
    if (!family) return json({ error: "פרטי המשפחה אינם זמינים" }, 404);

    // The gabbai phone is stored as a family contact. Match both local 05X and +972 formats.
    const target = await env.FAMILY_DB.prepare(
      "SELECT person_id AS id FROM persons WHERE is_active=1 AND replace(replace(replace(replace(replace(phone_number,' ',''),'-',''),'(',''),')',''),'+','') LIKE ?"
    ).bind("%586796770").all();
    const targetPersonIds = (target.results || []).map(x => x.id);
    if (!targetPersonIds.length) return json({ error: "מספר הטלפון של הגבאי לא נמצא בפרטי הקהילה" }, 404);

    const result = await sendBirthdayAliyahRequest(env, {
      targetPersonIds, familyId: user.familyId, week: week.start,
      familyName: family.name, birthdayNames: rows.map(x => x.name).filter(Boolean)
    });
    return json({ success: true, ...result });
  } catch (error) {
    const code = error?.message || "";
    console.error("Birthday aliyah request failed:", code || "UnknownError");
    if (code === "GabbaiNotFound") return json({ error: "לא נמצא מספר טלפון משויך לגבאי" }, 404);
    if (code === "GabbaiNotSubscribed") return json({ error: "הגבאי לא רשום כרגע להתראות במכשיר הזה. יש להפעיל התראות ולהתחבר לחשבון Google." }, 409);
    if (code === "GabbaiPushDeliveryFailed") return json({ error: "ההתראה לא הצליחה להגיע למכשיר הגבאי. בדוק שההתראות פעילות." }, 502);
    return json({ error: "לא ניתן לשלוח את בקשת העלייה כרגע" }, 502);
  }
}
