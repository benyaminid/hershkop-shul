import { json, isAdmin } from "../../_lib/admin-auth.js";

export async function onRequest({ request, env }) {
  if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
  if (!(await isAdmin(request, env))) return json({ error: "נדרשת התחברות מנהל" }, 401);
  if (!env.FAMILY_DB || !env.PRODUCT_IMAGES) return json({ error: "מאגר הקהילה או ההתראות אינו זמין" }, 503);

  try {
    const [object, permissionObject, peopleResult, adminMembersResult] = await Promise.all([
      env.PRODUCT_IMAGES.get("push-subscribers.json"),
      env.PRODUCT_IMAGES.get("push-client-status.json"),
      env.PRODUCT_IMAGES.get("push-client-status.json"),
      env.FAMILY_DB.prepare(
        "SELECT p.person_id AS id,p.first_name AS firstName,p.last_name AS lastName,f.family_name AS familyName FROM persons p JOIN families f ON f.family_id=p.family_id WHERE p.is_active=1 AND p.role IN ('HEAD','SPOUSE') AND f.is_active=1 AND f.match_status='CONFIRMED'"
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
    let permissionData = { devices: {} };
    if (permissionObject) { try { permissionData = JSON.parse(await permissionObject.text()); } catch {} }
    const permissionDevices = permissionData && permissionData.devices && typeof permissionData.devices === "object" ? Object.values(permissionData.devices) : [];
    const browserPermissionGranted = permissionDevices.filter(x => x && x.permission === "granted").length;
    const completedRegistration = permissionDevices.filter(x => x && x.registered === true).length;
    let permissionData = { devices: {} };
    if (permissionObject) { try { permissionData = JSON.parse(await permissionObject.text()); } catch {} }
    const permissionDevices = permissionData && permissionData.devices && typeof permissionData.devices === "object" ? Object.values(permissionData.devices) : [];
    const browserPermissionGranted = permissionDevices.filter(x => x && x.permission === "granted").length;
    const people = peopleResult.results || [];
    const peopleById = new Map(people.map(row => [row.id, row]));
    const activePeople = new Set(peopleById.keys());
    const adminPerson = new Map((adminMembersResult.results || []).map(row => [row.adminId, row.personId]));
    const subscribedPeople = new Set();
    let unlinkedDevices = 0;
    let unlinkedDevices = 0;

    for (const sub of subs) {
      const identity = sub && sub.identity || {};
      const personId = identity.personId && activePeople.has(identity.personId) ? identity.personId : (identity.adminId ? adminPerson.get(identity.adminId) : null);
      if (personId && activePeople.has(personId)) subscribedPeople.add(personId);
      else unlinkedDevices++;
      else unlinkedDevices++;
    }

    const totalPeople = activePeople.size;
    const enabledPeople = subscribedPeople.size;
    const enabledNames = [...subscribedPeople].map(id => peopleById.get(id)).filter(Boolean).map(person => ({
      name: [person.firstName, person.lastName].filter(Boolean).join(" ") || person.familyName || "ללא שם"
    })).sort((a,b) => a.name.localeCompare(b.name, "he"));
    return json({
      totalPeople,
      enabledPeople,
      enabledNames,
      percentage: totalPeople ? Math.round(enabledPeople * 1000 / totalPeople) / 10 : 0,
      browserPermissionGranted,
      completedRegistration,
      activeSubscriptions: subs.filter(sub => sub && sub.endpoint && Object.values(sub.prefs || {}).some(pref => pref && pref.on === true)).length,
      unlinkedDevices
    });
  } catch (error) {
    console.error("Push stats failed:", error?.message || "UnknownError");
    return json({ error: "לא ניתן לטעון את נתוני ההתראות" }, 503);
  }
}
