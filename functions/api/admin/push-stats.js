import { json, isAdmin } from "../../_lib/admin-auth.js";
import { hashEndpoint } from "../../_lib/push.js";

export async function onRequest({ request, env }) {
  if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
  if (!(await isAdmin(request, env))) return json({ error: "נדרשת התחברות מנהל" }, 401);
  if (!env.FAMILY_DB || !env.PRODUCT_IMAGES) return json({ error: "מאגר הקהילה או ההתראות אינו זמין" }, 503);

  try {
    const [subsObject, clientStatusObject, peopleResult, adminMembersResult] = await Promise.all([
      env.PRODUCT_IMAGES.get("push-subscribers.json"),
      env.PRODUCT_IMAGES.get("push-client-status.json"),
      env.FAMILY_DB.prepare(
        "SELECT p.person_id AS id,p.first_name AS firstName,p.last_name AS lastName,f.family_name AS familyName FROM persons p JOIN families f ON f.family_id=p.family_id WHERE p.is_active=1 AND p.role IN ('HEAD','SPOUSE') AND f.is_active=1 AND f.match_status='CONFIRMED'"
      ).all(),
      env.FAMILY_DB.prepare(
        "SELECT a.admin_id AS adminId,u.person_id AS personId FROM admin_users a JOIN user_permissions u ON lower(u.google_account_email)=lower(a.google_account_email) AND u.approval_status='APPROVED' AND u.is_active=1 JOIN persons p ON p.person_id=u.person_id AND p.is_active=1 JOIN families f ON f.family_id=u.family_id AND f.is_active=1 AND f.match_status='CONFIRMED' WHERE a.is_active=1 AND u.person_id IS NOT NULL"
      ).all()
    ]);

    let stored = { subs: {} };
    if (subsObject) { try { stored = JSON.parse(await subsObject.text()); } catch {} }
    const subs = stored && stored.subs && typeof stored.subs === "object" ? Object.values(stored.subs) : [];
    let clientStatus = { devices: {} };
    if (clientStatusObject) { try { clientStatus = JSON.parse(await clientStatusObject.text()); } catch {} }
    const browserDevices = clientStatus && clientStatus.devices && typeof clientStatus.devices === "object" ? Object.entries(clientStatus.devices) : [];
    // Join browser permission reports to their actual Push subscription by endpoint hash.
    // This recovers identity when permission was reported before/without a Google session.
    const devicesByEndpointHash = new Map();
    for (const [, device] of browserDevices) {
      if (device?.endpointHash && device?.identity) devicesByEndpointHash.set(device.endpointHash, device.identity);
    }
    const subscriptionsByEndpointHash = new Map();
    for (const sub of subs) {
      if (sub?.endpoint) subscriptionsByEndpointHash.set(await hashEndpoint(sub.endpoint), sub);
    }

    const people = peopleResult.results || [];
    const peopleById = new Map(people.map(row => [row.id, row]));
    const activePeople = new Set(peopleById.keys());
    const normalizeProfileName = value => String(value || "").normalize("NFKC").replace(/[\\u0591-\\u05C7]/g, "").replace(/[״׳"'.,-]/g, " ").replace(/\\s+/g, " ").trim().toLocaleLowerCase("he");
    const profileNameToPerson = new Map();
    for (const person of people) {
      const fullName = normalizeProfileName([person.firstName, person.lastName].filter(Boolean).join(" "));
      if (fullName && !profileNameToPerson.has(fullName)) profileNameToPerson.set(fullName, person.id);
      else if (fullName && profileNameToPerson.get(fullName) !== person.id) profileNameToPerson.set(fullName, null);
    }
    // Known nickname used by a community member's Google profile.
    const nicknameAliases = new Map([["מושקי בנימיני", "חיה מושקא בנימיני"]]);
    for (const [alias, target] of nicknameAliases) {
      const personId = profileNameToPerson.get(normalizeProfileName(target));
      if (personId) profileNameToPerson.set(normalizeProfileName(alias), personId);
    }
    const adminPerson = new Map((adminMembersResult.results || []).map(row => [row.adminId, row.personId]));

    // Normalize every source to a unique person key. Multiple devices and an
    // admin + family login for the same person count only once.
    const personKey = identity => {
      const profileMatchedId = identity?.googleProfileName
        ? profileNameToPerson.get(normalizeProfileName(identity.googleProfileName))
        : null;
      const personId = identity?.personId && activePeople.has(identity.personId)
        ? identity.personId
        : (identity?.adminId ? adminPerson.get(identity.adminId) : (profileMatchedId && activePeople.has(profileMatchedId) ? profileMatchedId : null));
      if (personId && activePeople.has(personId)) return "person:" + personId;
      return null;
    };
    // Count every stored subscription. Browser permission re-verification is intentionally not required.
    const subscribedPeople = new Set();
    let unlinkedDevices = 0;
    let activeSubscriptions = 0;
    for (const sub of subs) {
      if (!sub?.endpoint) continue;
      activeSubscriptions++;
      const endpointHash = await hashEndpoint(sub.endpoint);
      const linkedIdentity = sub?.identity || devicesByEndpointHash.get(endpointHash) || {};
      const key = personKey(linkedIdentity);
      if (key) subscribedPeople.add(key);
      else unlinkedDevices++;
    }

    const totalPeople = activePeople.size;
    const enabledPeople = subscribedPeople.size;
    // Browser permission reports are counted as unique people where identity exists.
    // Anonymous device IDs are counted separately because no person identity is available.
    const permissionGrantedPeople = new Set();
    const unidentifiedDeviceIds = [];
    for (const [deviceId, device] of browserDevices) {
      if (device?.permission !== "granted") continue;
      const linkedIdentity = device?.identity
        || (device?.endpointHash ? devicesByEndpointHash.get(device.endpointHash) : null)
        || (device?.endpointHash ? subscriptionsByEndpointHash.get(device.endpointHash)?.identity : null)
        || {};
      const key = personKey(linkedIdentity);
      if (key) permissionGrantedPeople.add(key);
      else unidentifiedDeviceIds.push(deviceId);
    }
    const unidentifiedPeople = unidentifiedDeviceIds.length;
    const enabledNames = [...subscribedPeople]
      .filter(key => key.startsWith("person:"))
      .map(key => peopleById.get(key.slice(7)))
      .filter(Boolean)
      .map(person => ({ name: [person.firstName, person.lastName].filter(Boolean).join(" ") || person.familyName || "ללא שם" }))
      .sort((a,b) => a.name.localeCompare(b.name, "he"));


    // Total includes both identified people and anonymous browser permission reports.
    // Anonymous reports cannot be deduplicated across browsers without a Google identity.
    const totalPermissionGranted = permissionGrantedPeople.size + unidentifiedPeople;

    return json({
      totalPeople,
      enabledPeople,
      enabledNames,
      percentage: totalPeople ? Math.round(enabledPeople * 1000 / totalPeople) / 10 : 0,
      activeSubscriptions,
      unlinkedDevices,
      permissionGrantedPeople: totalPermissionGranted,
      unidentifiedPeople,
      unidentifiedDeviceIds: unidentifiedDeviceIds.sort()
    });
  } catch (error) {
    console.error("Push stats failed:", error?.message || "UnknownError");
    return json({ error: "לא ניתן לטעון את נתוני ההתראות" }, 503);
  }
}
