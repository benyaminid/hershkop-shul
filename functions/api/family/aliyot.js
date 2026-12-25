import { json, isAdmin } from "../../_lib/admin-auth.js";
import { buildAliyahRoster } from "../../_family/aliyah_rules.js";
import { getAliyahConfirmationStatus, getPushSubscriptionPersonIds } from "../../_lib/push.js";

function addDays(value, days) {
  const date = new Date(value + "T00:00:00.000Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function isActiveStandingOrder(progress) {
  const value = String(progress ?? "").normalize("NFC").trim();
  if (/^ללא\s+הגבלה$/i.test(value)) return true;
  const match = value.match(/^(\d+)\s*\/\s*(\d+)$/);
  return Boolean(match && Number(match[1]) < Number(match[2]));
}

export async function onRequest({ request, env }) {
  if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
  if (!(await isAdmin(request, env))) return json({ error: "נדרשת התחברות" }, 401);
  if (!env.FAMILY_DB) return json({ error: "Family database is not configured" }, 503);

  const url = new URL(request.url);
  const week = url.searchParams.get("week") || "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) return json({ error: "INVALID_WEEK_START" }, 400);
  const weekDate = new Date(week + "T00:00:00.000Z");
  if (Number.isNaN(weekDate.getTime()) || weekDate.toISOString().slice(0,10) !== week || weekDate.getUTCDay() !== 0) return json({ error: "WEEK_MUST_START_SUNDAY" }, 400);

  try {
    // The query key remains the Sunday before the selected Shabbat for backwards-compatible confirmation records.
    // Events assigned to this Shabbat by previousShabbatDate occur from Saturday through the following Friday.
    const shabbat = addDays(week, 6);
    const end = addDays(shabbat, 6);
    const result = await env.FAMILY_DB.prepare(`
      SELECT e.occurrence_id,e.event_key,e.family_id,e.family_name,e.event_type,e.event_date,e.hebrew_date,
        e.subject_role,e.subject_person_id,e.subject_name,e.subject_gender,e.subject_age,
        e.subject_tribal_status,e.head_person_id,e.head_name,e.head_tribal_status,
        e.calculation_status,e.review_reason,e.generated_at
      FROM event_occurrences e
      JOIN families f ON f.family_id=e.family_id AND f.is_active=1
      WHERE e.event_date>=? AND e.event_date<=?
      ORDER BY e.event_date,e.family_name,e.subject_name
    `).bind(shabbat, end).all();
    const rows = result.results || [];
    const ready = rows.filter(row => row.calculation_status === "READY").map(row => ({
      familyId: row.family_id,
      familyName: row.family_name,
      eventType: row.event_type,
      eventDate: row.event_date,
      hebrewDate: row.hebrew_date,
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
    const subscribedPersonIds = await getPushSubscriptionPersonIds(env);
    for (const entry of roster) {
      entry.hasNotificationSubscription = subscribedPersonIds.has(entry.personId);
    }
    const standingOrders = await env.FAMILY_DB.prepare(
      "SELECT person_id AS personId, payment_progress AS paymentProgress FROM standing_orders WHERE person_id IS NOT NULL"
    ).all();
    const activeCommunityPersonIds = new Set(
      (standingOrders.results || [])
        .filter(order => isActiveStandingOrder(order.paymentProgress))
        .map(order => order.personId)
    );
    for (const entry of roster) {
      entry.isActiveCommunityMember = activeCommunityPersonIds.has(entry.personId);
    }
    const review = rows.filter(row => row.calculation_status === "NEEDS_REVIEW").map(row => ({
      occurrenceId: row.occurrence_id,
      familyId: row.family_id,
      familyName: row.family_name,
      eventType: row.event_type,
      eventDate: row.event_date,
      hebrewDate: row.hebrew_date,
      subjectName: row.subject_name,
      tribalStatus: row.head_tribal_status,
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
    const [unassignedRows,latestRun] = await Promise.all([
      env.FAMILY_DB.prepare("SELECT r.review_id AS id,r.event_key AS eventKey,r.family_name AS familyName,r.event_type AS eventType,r.subject_role AS subjectRole,r.subject_name AS subjectName,r.source_date AS sourceDate,r.reason,r.generated_at AS generatedAt,h.tribal_status AS tribalStatus FROM event_calculation_reviews r JOIN families f ON f.family_id=r.family_id AND f.is_active=1 LEFT JOIN persons h ON h.family_id=r.family_id AND h.role='HEAD' AND h.is_active=1 ORDER BY r.family_name,r.subject_name LIMIT 500").all(),
      env.FAMILY_DB.prepare("SELECT generation_id AS generationId,started_at AS startedAt,completed_at AS completedAt,status,occurrence_count AS occurrenceCount,review_count AS reviewCount FROM event_generation_runs ORDER BY started_at DESC LIMIT 1").first()
    ]);
    const generatedAt = rows.reduce((latest, row) => row.generated_at > latest ? row.generated_at : latest, "") || latestRun?.completedAt || null;
    if (env.PRODUCT_IMAGES) {
      await Promise.all(roster.map(async entry => {
        const confirmation = await getAliyahConfirmationStatus(env, week, entry.personId);
        entry.confirmation = confirmation ? { status: confirmation.status, sentAt: confirmation.sentAt, respondedAt: confirmation.respondedAt } : null;
      }));
    }
    return json({
      weekStart: week,
      eventWindowStart: shabbat,
      eventWindowEnd: end,
      roster,
      review,
      unassignedReview: unassignedRows.results || [],
      latestRun: latestRun || null,
      generatedAt,
      attribution: "Hebcal calendar data: CC BY 4.0"
    });
  } catch (error) {
    console.error("Family aliyah query failed:", error?.message || "UnknownError");
    return json({ error: "לא ניתן לחשב את רשימת העליות" }, 503);
  }
}
