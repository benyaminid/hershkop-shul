import { json, sameOrigin } from "../../_lib/admin-auth.js";
import { principal, emailFor } from "../../_family/google_auth.js";
import { getPushSubscriptionPersonIds } from "../../_lib/push.js";
import { rebuildEventOccurrences } from "../../_family/event_generation.js";
import { sendBirthdayAliyahRequest } from "../../_lib/push.js";

function upcomingShabbatWeek() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date()).map(x => [x.type, x.value]));
  const today = new Date(parts.year + "-" + parts.month + "-" + parts.day + "T00:00:00Z");
  const start = new Date(today);
  start.setUTCDate(start.getUTCDate() + ((6 - start.getUTCDay() + 7) % 7));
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
      return json({ code: "PUSH_SUBSCRIPTION_REQUIRED", error: "כדי לשלוח בקשת עלייה לתורה, יש להפעיל קבלת התראות ולהירשם להתראות במכשיר הזה." }, 409);
    }
    await ensureFreshEvents(env.FAMILY_DB);
    const week = upcomingShabbatWeek();
    const events = await env.FAMILY_DB.prepare(
      "SELECT DISTINCT e.event_type AS type,CASE WHEN e.event_type='BIRTHDAY' THEN p.first_name ELSE e.subject_name END AS name FROM event_occurrences e LEFT JOIN persons p ON p.person_id=e.subject_person_id AND p.family_id=e.family_id WHERE e.family_id=? AND e.calculation_status='READY' AND e.event_date>=? AND e.event_date<=? AND e.event_type IN ('BIRTHDAY','YAHRZEIT')"
    ).bind(user.familyId, week.start, week.end).all();
    const eventNames = {};
    for (const row of events.results || []) {
      const name = String(row.name || "").trim().split(/\s+/)[0];
      if (!name) continue;
      if (!eventNames[row.type]) eventNames[row.type] = [];
      if (!eventNames[row.type].includes(name)) eventNames[row.type].push(name);
    }
    const eventTypes = Object.keys(eventNames);
    if (!eventTypes.length) return json({ error: "לא נמצאו אירועים מאומתים במשפחה לקראת השבת הקרובה" }, 404);

    // The gabbai phone is stored as a family contact. Match both local 05X and +972 formats.
    const target = await env.FAMILY_DB.prepare(
      "SELECT person_id AS id FROM persons WHERE is_active=1 AND replace(replace(replace(replace(replace(phone_number,' ',''),'-',''),'(',''),')',''),'+','') LIKE ?"
    ).bind("%586796770").all();
    const targetPersonIds = (target.results || []).map(x => x.id);
    if (!targetPersonIds.length) return json({ error: "מספר הטלפון של הגבאי לא נמצא בפרטי הקהילה" }, 404);

    const result = await sendBirthdayAliyahRequest(env, {
      targetPersonIds, familyId: user.familyId, week: week.start, eventTypes, eventNames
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
