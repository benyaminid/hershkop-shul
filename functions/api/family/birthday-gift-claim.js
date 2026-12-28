import { json, sameOrigin } from "../../_lib/admin-auth.js";
import { principal } from "../../_family/google_auth.js";
import { rebuildEventOccurrences } from "../../_family/event_generation.js";

function currentWeek() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date()).map(x => [x.type, x.value]));
  const today = new Date(parts.year + "-" + parts.month + "-" + parts.day + "T00:00:00Z");
  today.setUTCDate(today.getUTCDate() - today.getUTCDay() + 6);
  const end = today.toISOString().slice(0, 10);
  today.setUTCDate(today.getUTCDate() - 6);
  return { start: today.toISOString().slice(0, 10), end };
}

export async function onRequest({ request, env }) {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!sameOrigin(request)) return json({ error: "Request rejected" }, 403);
  const user = await principal(request, env);
  if (!user || !["FAMILY_USER", "ADMIN"].includes(user.type) || !user.familyId) return json({ error: "נדרשת התחברות לחשבון משפחה" }, 401);
  try {
    const body = await request.json();
    const ids = Array.isArray(body?.personIds) ? [...new Set(body.personIds.filter(x => typeof x === "string" && x.length <= 100))] : [];
    if (!ids.length || ids.length > 30) return json({ error: "רשימת הזכאים אינה תקינה" }, 400);
    const state = await env.FAMILY_DB.prepare("SELECT (SELECT MAX(updated_at) FROM person_birth_dates) AS sourceUpdatedAt,(SELECT MAX(completed_at) FROM event_generation_runs WHERE status='COMPLETED') AS generatedAt").first();
    if (state?.sourceUpdatedAt && (!state.generatedAt || Date.parse(state.generatedAt) < Date.parse(state.sourceUpdatedAt))) {
      const running = await env.FAMILY_DB.prepare("SELECT generation_id FROM event_generation_runs WHERE status='RUNNING' LIMIT 1").first();
      if (!running) await rebuildEventOccurrences(env.FAMILY_DB);
    }
    const week = currentWeek();
    const marks = ids.map(() => "?").join(",");
    const rows = await env.FAMILY_DB.prepare("SELECT p.person_id AS id, p.first_name AS firstName, p.last_name AS lastName, e.subject_age AS age, e.event_date AS eventDate FROM event_occurrences e JOIN persons p ON p.person_id=e.subject_person_id AND p.family_id=e.family_id WHERE e.event_type='BIRTHDAY' AND e.calculation_status='READY' AND p.family_id=? AND p.is_active=1 AND p.role='CHILD' AND e.subject_age BETWEEN 6 AND 12 AND e.event_date>=? AND e.event_date<=? AND p.person_id IN (" + marks + ")").bind(user.familyId, week.start, week.end, ...ids).all();
    if ((rows.results || []).length !== ids.length) return json({ error: "חלק מהזכאים אינם תואמים לרשימת ימי ההולדת הנוכחית" }, 400);
    if (!env.PRODUCT_IMAGES) return json({ error: "אחסון היסטוריית הזכיות אינו זמין" }, 503);
    const key = "gift-eligibility-history.json";
    const stored = await env.PRODUCT_IMAGES.get(key);
    const history = stored ? JSON.parse(await stored.text()) : { fathers: [], birthdays: [] };
    if (!Array.isArray(history.fathers)) history.fathers = [];
    if (!Array.isArray(history.birthdays)) history.birthdays = [];
    let added = 0;
    for (const person of rows.results || []) {
      const sourceId = "birthday:" + person.id + ":" + week.start;
      if (history.birthdays.some(item => item.sourceId === sourceId)) continue;
      history.birthdays.push({ sourceId, personId: person.id, name: [person.firstName, person.lastName].filter(Boolean).join(" "), amount: 50, age: person.age, eventDate: person.eventDate, createdAt: new Date().toISOString() });
      added++;
    }
    await env.PRODUCT_IMAGES.put(key, JSON.stringify(history), { httpMetadata: { contentType: "application/json; charset=utf-8", cacheControl: "no-store" } });
    return json({ success: true, added, alreadyRecorded: rows.results.length - added });
  } catch (error) {
    console.error("Birthday gift history write failed:", error?.message || "UnknownError");
    return json({ error: "לא ניתן לשמור את זכאות מתנת יום ההולדת כרגע" }, 503);
  }
}
