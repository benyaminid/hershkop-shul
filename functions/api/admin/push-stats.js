import { json, isAdmin } from "../../_lib/admin-auth.js";

export async function onRequest({ request, env }) {
  if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
  if (!(await isAdmin(request, env))) return json({ error: "נדרשת התחברות מנהל" }, 401);
  if (!env.FAMILY_DB || !env.PRODUCT_IMAGES) return json({ error: "מאגר הקהילה או ההתראות אינו זמין" }, 503);

  try {
    const [object, peopleResult, adminMembersResult] = await Promise.all([
      env.PRODUCT_IMAGES.get("push-subscribers.json"),
      env.FAMILY_DB.prepare(
        "SELECT p.person_id AS id,p.first_name AS firstName,p.last_name AS lastName,f.family_name AS familyName FROM persons p JOIN families f ON f.family_id=p.family_id WHERE p.is_active=1 AND f.is_active=1 AND f.match_status='CONFIRMED'"
      ).all(),
      env.FAMILY_DB.prepare(
        "SELECT a.admin_id AS adminId,u.person_id AS personId FROM admin_users a JOIN user_permissions u ON lower(u.google_account_email)=lower(a.google_account_email) AND u.approval_status='APPROVED' AND u.is_active=1 JOIN persons p ON p.person_id=u.person_id AND p.is_active=1 JOIN families f ON f.family_id=u.family_id AND f.is_active=1 AND f.match_status='CONFIRMED' WHERE a.is_active=1 AND u.person_id IS NOT NULL"
      ).all()
    ]);

    let stored = { subs: {} };
    if (object) {
      try { stored = JSON.parse(await object.text()); } catch {}
    }
    const subs = stored && stored.subs && typeof stored.subs === "object" ? Object.values(stored.subs) : [];
    const people = peopleResult.results || [];
    const peopleById = new Map(people.map(row => [row.id, row]));
    const activePeople = new Set(peopleById.keys());
    const adminPerson = new Map((adminMembersResult.results || []).map(row => [row.adminId, row.personId]));
    const subscribedPeople = new Set();
    const subscribedAdmins = new Set();
    let unlinkedDevices = 0;

    for (const sub of subs) {
      const identity = sub && sub.identity || {};
      const personId = identity.personId && activePeople.has(identity.personId) ? identity.personId : (identity.adminId ? adminPerson.get(identity.adminId) : null);
      if (personId && activePeople.has(personId)) {
        subscribedPeople.add(personId);
      } else if (identity.adminId) {
        subscribedAdmins.add(identity.adminId);
      } else {
        unlinkedDevices++;
      }
    }

    const totalPeople = activePeople.size;
    const enabledPeople = subscribedPeople.size;
    const enabledNames = [...subscribedPeople].map(id => peopleById.get(id)).filter(Boolean).map(person => ({
      name: [person.firstName, person.lastName].filter(Boolean).join(" ") || "ללא שם",
      familyName: person.familyName || ""
    })).sort((a,b) => a.name.localeCompare(b.name, "he"));
    return json({
      totalPeople,
      enabledPeople,
      enabledNames,
      percentage: totalPeople ? Math.round(enabledPeople * 1000 / totalPeople) / 10 : 0,
      activeDevices: subs.length,
      enabledAdmins: subscribedAdmins.size,
      unlinkedDevices,
      updatedAt: new Date().toISOString()
    });
  } catch (error) {
    console.error("Push stats failed:", error?.message || "UnknownError");
    return json({ error: "לא ניתן לטעון את נתוני ההתראות" }, 503);
  }
}
