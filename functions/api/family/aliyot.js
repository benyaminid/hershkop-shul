import { json, isAdmin } from "../../_lib/admin-auth.js";
import { buildAliyahRoster, previousShabbatDate } from "../../_family/aliyah_rules.js";

function eventWindowEnd(shabbat) {
  const date = new Date(shabbat + "T00:00:00.000Z");
  date.setUTCDate(date.getUTCDate() + 6);
  return date.toISOString().slice(0, 10);
}

export async function onRequest({ request, env }) {
  if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
  if (!(await isAdmin(request, env))) return json({ error: "נדרשת התחברות" }, 401);
  if (!env.FAMILY_DB) return json({ error: "Family database is not configured" }, 503);

  const url = new URL(request.url);
  const shabbat = url.searchParams.get("shabbat") || "";
  try {
    if (previousShabbatDate(shabbat) !== shabbat) return json({ error: "SHABBAT_DATE_REQUIRED" }, 400);
  } catch {
    return json({ error: "INVALID_SHABBAT_DATE" }, 400);
  }

  try {
    const end = eventWindowEnd(shabbat);
    const result = await env.FAMILY_DB.prepare(`
      SELECT occurrence_id,event_key,family_id,family_name,event_type,event_date,hebrew_date,
        subject_role,subject_person_id,subject_name,subject_gender,subject_age,
        subject_tribal_status,head_person_id,head_name,head_tribal_status,
        calculation_status,review_reason,generated_at
      FROM event_occurrences
      WHERE event_date>=? AND event_date<=?
      ORDER BY event_date,family_name,subject_name
    `).bind(shabbat, end).all();
    const rows = result.results || [];
    const ready = rows.filter(row => row.calculation_status === "READY").map(row => ({
      familyId: row.family_id,
      familyName: row.family_name,
      eventType: row.event_type,
      eventDate: row.event_date,
      subjectRole: row.subject_role,
      subjectPersonId: row.subject_person_id,
      subjectName: row.subject_name,
      subjectGender: row.subject_gender,
      ageOnEvent: row.subject_age,
      subjectTribalStatus: row.subject_tribal_status,
      head: {
        personId: row.head_person_id,
        personName: row.head_name,
        tribalStatus: row.head_tribal_status
      }
    }));
    const roster = buildAliyahRoster(ready);
    const review = rows.filter(row => row.calculation_status === "NEEDS_REVIEW").map(row => ({
      occurrenceId: row.occurrence_id,
      familyId: row.family_id,
      familyName: row.family_name,
      eventType: row.event_type,
      eventDate: row.event_date,
      hebrewDate: row.hebrew_date,
      subjectName: row.subject_name,
      reason: row.review_reason || "CALCULATION_NEEDS_REVIEW"
    }));
    for (const entry of roster) {
      if (entry.needsReview) review.push({
        familyId: entry.familyId,
        familyName: entry.familyName,
        personId: entry.personId,
        personName: entry.personName,
        eventDate: entry.reasons[0]?.eventDate || null,
        reason: "TRIBAL_STATUS_UNKNOWN"
      });
    }
    const generatedAt = rows.reduce((latest, row) => row.generated_at > latest ? row.generated_at : latest, "") || null;
    return json({
      shabbatDate: shabbat,
      eventWindowStart: shabbat,
      eventWindowEnd: end,
      roster,
      review,
      generatedAt,
      attribution: "Hebcal calendar data: CC BY 4.0"
    });
  } catch (error) {
    console.error("Family aliyah query failed:", error?.message || "UnknownError");
    return json({ error: "לא ניתן לחשב את רשימת העליות" }, 503);
  }
}
