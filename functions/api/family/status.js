import { json, isAdmin } from "../../_lib/admin-auth.js";

export async function onRequest({ request, env }) {
  if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
  if (!(await isAdmin(request, env))) return json({ error: "נדרשת התחברות" }, 401);
  if (!env.FAMILY_DB) return json({ error: "Family database is not configured" }, 503);
  try {
    const [families, persons, occurrences, review, unassignedReview, latestRun] = await Promise.all([
      env.FAMILY_DB.prepare("SELECT COUNT(*) AS n FROM families").first(),
      env.FAMILY_DB.prepare("SELECT COUNT(*) AS n FROM persons WHERE is_active=1").first(),
      env.FAMILY_DB.prepare("SELECT COUNT(*) AS n FROM event_occurrences").first(),
      env.FAMILY_DB.prepare("SELECT COUNT(*) AS n FROM event_occurrences WHERE calculation_status='NEEDS_REVIEW'").first(),
      env.FAMILY_DB.prepare("SELECT COUNT(*) AS n FROM event_calculation_reviews").first(),
      env.FAMILY_DB.prepare("SELECT generation_id,status,started_at,completed_at,occurrence_count,review_count FROM event_generation_runs ORDER BY started_at DESC LIMIT 1").first()
    ]);
    return json({
      configured: true,
      counts: {
        families: Number(families?.n || 0),
        persons: Number(persons?.n || 0),
        occurrences: Number(occurrences?.n || 0),
        needsReview: Number(review?.n || 0),
        unassignedReview: Number(unassignedReview?.n || 0),
        latestGeneration: latestRun || null
      }
    });
  } catch (error) {
    console.error("Family status query failed:", error?.message || "UnknownError");
    return json({ error: "לא ניתן לקרוא את מצב מערכת המשפחות" }, 503);
  }
}
