import { json, isAdmin } from "../../_lib/admin-auth.js";

export async function onRequest({ request, env }) {
  if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
  if (!(await isAdmin(request, env))) return json({ error: "נדרשת התחברות מנהל" }, 401);
  if (!env.FAMILY_DB || !env.PRODUCT_IMAGES) return json({ error: "מאגר הקהילה או ההתראות אינו זמין" }, 503);

  try {
    const [object, peopleResult] = await Promise.all([
      env.PRODUCT_IMAGES.get("push-subscribers.json"),
      env.FAMILY_DB.prepare(
        "SELECT p.person_id AS id,p.first_name AS firstName,p.last_name AS lastName,f.family_name AS familyName FROM persons p JOIN families f ON f.family_id=p.family_id WHERE p.is_active=1 AND p.role IN ('HEAD','SPOUSE') AND f.is_active=1 AND f.match_status='CONFIRMED'"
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
    const subscribedPeople = new Set();

    for (const sub of subs) {
      const identity = sub && sub.identity || {};
      const personId = identity.personId && activePeople.has(identity.personId) ? identity.personId : null;
      if (personId) subscribedPeople.add(personId);
    }

    const totalPeople = activePeople.size;
    const enabledPeople = subscribedPeople.size;
    const enabledNames = [...subscribedPeople].map(id => peopleById.get(id)).filter(Boolean).map(person => ({
      name: person.familyName || [person.firstName, person.lastName].filter(Boolean).join(" ") || "ללא שם"
    })).sort((a,b) => a.name.localeCompare(b.name, "he"));
    return json({
      totalPeople,
      enabledPeople,
      enabledNames,
      percentage: totalPeople ? Math.round(enabledPeople * 1000 / totalPeople) / 10 : 0,
      activeDevices: subs.length,
      updatedAt: new Date().toISOString()
    });
  } catch (error) {
    console.error("Push stats failed:", error?.message || "UnknownError");
    return json({ error: "לא ניתן לטעון את נתוני ההתראות" }, 503);
  }
}
