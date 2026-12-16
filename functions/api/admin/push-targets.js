import { json, sameOrigin, isAdmin } from "../../_lib/admin-auth.js";
import { resolvePushTargets } from "../../_lib/push.js";

export async function onRequest({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "נדרשת התחברות מנהל" }, 401);
  if (request.method === "GET") {
    if (!env.FAMILY_DB || !env.PRODUCT_IMAGES) return json({ error: "מאגר הקהילה או ההתראות אינו זמין" }, 503);
    try {
      const [families, people] = await Promise.all([
        env.FAMILY_DB.prepare("SELECT family_id AS id,family_name AS name FROM families WHERE is_active=1 AND match_status='CONFIRMED' ORDER BY family_name").all(),
        env.FAMILY_DB.prepare("SELECT p.person_id AS id,p.family_id AS familyId,p.first_name AS firstName,p.last_name AS lastName,p.gender,f.family_name AS familyName FROM persons p JOIN families f ON f.family_id=p.family_id WHERE p.is_active=1 AND f.is_active=1 AND f.match_status='CONFIRMED' ORDER BY f.family_name,CASE p.role WHEN 'HEAD' THEN 0 WHEN 'SPOUSE' THEN 1 ELSE 2 END,p.child_index").all()
      ]);
      return json({
        families: (families.results || []).map(x => ({ id: x.id, name: x.name })),
        people: (people.results || []).map(x => ({ id: x.id, familyId: x.familyId, firstName: x.firstName, lastName: x.lastName, name: [x.firstName, x.lastName].filter(Boolean).join(" "), familyName: x.familyName, gender: x.gender }))
      });
    } catch (error) {
      console.error("Push target options failed:", error?.message || "UnknownError");
      return json({ error: "לא ניתן לטעון את רשימות הקהילה" }, 503);
    }
  }
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!sameOrigin(request)) return json({ error: "Request rejected" }, 403);
  try {
    const raw = await request.text();
    if (raw.length > 12000) return json({ error: "בקשת הנמענים גדולה מדי" }, 413);
    const input = JSON.parse(raw);
    const result = await resolvePushTargets(env, input?.selection || {});
    return json({ success: true, recipients: result.recipientCount, devices: result.deviceCount, names: result.recipients });
  } catch (error) {
    if (error?.message === "NoAudience") return json({ error: "יש לבחור לפחות קהל יעד אחד" }, 400);
    console.error("Push target preview failed:", error?.message || "UnknownError");
    return json({ error: "לא ניתן לחשב את רשימת הנמענים" }, 502);
  }
}
