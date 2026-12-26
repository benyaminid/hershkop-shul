import { json, isAdmin } from "../../_lib/admin-auth.js";
import { hashEndpoint } from "../../_lib/push.js";

export async function onRequest({ request, env }) {
  if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
  if (!(await isAdmin(request, env))) return json({ error: "נדרשת התחברות מנהל" }, 401);
  if (!env.FAMILY_DB || !env.PRODUCT_IMAGES) return json({ error: "מאגר הקהילה או ההתראות אינו זמין" }, 503);

  try {
    const [subsObject, clientStatusObject, peopleResult, adminMembersResult, accountPeopleResult, loginSessionsResult] = await Promise.all([
      env.PRODUCT_IMAGES.get("push-subscribers.json"),
      env.PRODUCT_IMAGES.get("push-client-status.json"),
      env.FAMILY_DB.prepare(
        "SELECT p.person_id AS id,p.first_name AS firstName,p.last_name AS lastName,f.family_name AS familyName FROM persons p JOIN families f ON f.family_id=p.family_id WHERE p.is_active=1 AND p.role IN ('HEAD','SPOUSE') AND f.is_active=1 AND f.match_status='CONFIRMED'"
      ).all(),
      env.FAMILY_DB.prepare(
        "SELECT a.admin_id AS adminId,u.person_id AS personId FROM admin_users a JOIN user_permissions u ON lower(u.google_account_email)=lower(a.google_account_email) AND u.approval_status='APPROVED' AND u.is_active=1 JOIN persons p ON p.person_id=u.person_id AND p.is_active=1 JOIN families f ON f.family_id=u.family_id AND f.is_active=1 AND f.match_status='CONFIRMED' WHERE a.is_active=1 AND u.person_id IS NOT NULL"
      ).all(),
      env.FAMILY_DB.prepare(
        "SELECT lower(google_account_email) AS email,person_id AS personId,family_id AS familyId FROM user_permissions WHERE google_account_email IS NOT NULL AND approval_status='APPROVED' AND is_active=1 AND person_id IS NOT NULL"
      ).all(),
      env.FAMILY_DB.prepare(
        "SELECT principal_type AS principalType,user_id AS userId,lower(google_account_email) AS email,family_id AS familyId,google_profile_name AS googleProfileName,MAX(created_at) AS lastLogin FROM (SELECT 'FAMILY_USER' AS principal_type,user_id,google_account_email,NULL AS family_id,google_profile_name,created_at FROM community_auth_sessions UNION ALL SELECT principal_type,user_id,google_account_email,family_id,google_profile_name,created_at FROM auth_sessions) GROUP BY principal_type,user_id,lower(google_account_email),family_id,google_profile_name ORDER BY lastLogin DESC"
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
    const normalizeProfileName = value => String(value || "").normalize("NFKC").replace(/[\u0591-\u05C7]/g, "").replace(/[״׳"'.,-]/g, " ").replace(/\s+/g, " ").trim().toLocaleLowerCase("he");
    const profileNameToPerson = new Map();
    const addProfileNameMatch = (name, personId) => {
      const key = normalizeProfileName(name);
      if (!key) return;
      if (!profileNameToPerson.has(key)) profileNameToPerson.set(key, personId);
      else if (profileNameToPerson.get(key) !== personId) profileNameToPerson.set(key, null);
    };

    // Curated Hebrew/Yiddish nickname groups. These are used only with an
    // exact family name; if more than one community member fits, the result
    // remains ambiguous and is not linked.
    const firstNameGroups = [
      ["יוסף", "יוסי", "יוסלה", "יוסל"],
      ["חנה", "חני", "חאניע"],
      ["חיה מושקא", "מושקא", "מושקי", "מושק'ה"],
      ["אברהם", "אברום", "אבראום", "אבריימל", "אברהמל", "למי"],
      ["מנחם מענדל", "מנחם מנדל", "מנחם", "מענדל", "מנדל", "מנדי"],
      ["דוד", "דודי", "דודו"],
      ["משה", "מוישי", "מויש", "מושי", "מושיק", "מושיקו"],
      ["מרדכי", "מוטי", "מוטקה", "מרדכל"],
      ["יצחק", "איציק", "איצ'ה", "איצל"],
      ["יעקב", "קובי", "יענקי", "יענקל"],
      ["יהודה", "יודה", "יוד'ל", "יודל", "יודי"],
      ["שמואל", "שמוליק", "שמולי", "שמואליק"],
      ["שמעון", "שימי", "שמעי"],
      ["בנימין", "בני", "בינימין"],
      ["אליהו", "אלי", "אליק"],
      ["אליעזר", "לייזר", "לייזרל"],
      ["שלמה", "שלומי", "שלומקה"],
      ["ישראל", "שרול", "שרוליק", "ישראליק"],
      ["חיים", "חיימקה", "חיים'ל"],
      ["אריה", "לייב", "לייבל", "לייבי"],
      ["דוב", "בער", "בערל", "דובער"],
      ["זאב", "וואלף", "וולף", "וועלוול"],
      ["רחל", "רוחל", "רוחי", "רחלי"],
      ["שרה", "שרי", "שורי"],
      ["רבקה", "רבקי", "ריקי", "רעקל"],
      ["מרים", "מירי", "מירל"],
      ["דבורה", "דבורי", "דבורה'לה"],
      ["לאה", "לאלי", "ללי"],
      ["אסתר", "אסתי", "אסתר'ל"],
      ["בתיה", "בתי", "בתיה'לה"],
      ["ציפורה", "ציפי", "פייגי"]
    ];
    const firstNameGroupByVariant = new Map();
    for (const group of firstNameGroups) {
      const normalizedGroup = [...new Set(group.map(normalizeProfileName))];
      for (const variant of normalizedGroup) firstNameGroupByVariant.set(variant, normalizedGroup);
    }

    // Curated surname spelling variants. Keep these explicit rather than using
    // broad fuzzy matching, which could incorrectly identify another family.
    const lastNameGroups = [
      ["קאפלושניק", "קפלושניק"]
    ];
    const lastNameGroupByVariant = new Map();
    for (const group of lastNameGroups) {
      const normalizedGroup = [...new Set(group.map(normalizeProfileName))];
      for (const variant of normalizedGroup) lastNameGroupByVariant.set(variant, normalizedGroup);
    }

    for (const person of people) {
      const firstName = normalizeProfileName(person.firstName);
      const lastName = normalizeProfileName(person.lastName);
      if (!firstName || !lastName) continue;
      const firstVariants = firstNameGroupByVariant.get(firstName) || [firstName];
      const lastVariants = lastNameGroupByVariant.get(lastName) || [lastName];
      for (const firstVariant of firstVariants) {
        for (const lastVariant of lastVariants) {
          addProfileNameMatch([firstVariant, lastVariant].join(" "), person.id);
        }
      }
    }
    const adminPerson = new Map((adminMembersResult.results || []).map(row => [row.adminId, row.personId]));
    const accountPerson = new Map();
    for (const row of (accountPeopleResult.results || [])) {
      if (!accountPerson.has(row.email)) accountPerson.set(row.email, row.personId);
      else if (accountPerson.get(row.email) !== row.personId) accountPerson.set(row.email, null);
    }

    // Normalize every source to a unique person key. Multiple devices and an
    // admin + family login for the same person count only once.
    const personKey = identity => {
      // Identity fields can be partially populated. Resolve each source independently
      // so an unresolved adminId does not block a valid profile-name match.
      const directPersonId = identity?.personId && activePeople.has(identity.personId)
        ? identity.personId : null;
      const adminPersonId = identity?.adminId ? adminPerson.get(identity.adminId) : null;
      const profileMatchedId = identity?.googleProfileName
        ? profileNameToPerson.get(normalizeProfileName(identity.googleProfileName))
        : null;
      const personId = directPersonId
        || (adminPersonId && activePeople.has(adminPersonId) ? adminPersonId : null)
        || (profileMatchedId && activePeople.has(profileMatchedId) ? profileMatchedId : null);
      return personId ? "person:" + personId : null;
    };
    // Count every stored subscription. Browser permission re-verification is intentionally not required.
    const subscribedPeople = new Set();
    let unlinkedDevices = 0;
    let activeSubscriptions = 0;
    for (const sub of subs) {
      if (!sub?.endpoint) continue;
      activeSubscriptions++;
      const endpointHash = await hashEndpoint(sub.endpoint);
      const browserIdentity = devicesByEndpointHash.get(endpointHash) || {};
      const subscriptionIdentity = sub?.identity || {};
      const linkedIdentity = {
        ...browserIdentity,
        ...subscriptionIdentity,
        personId: subscriptionIdentity.personId || browserIdentity.personId || null,
        familyId: subscriptionIdentity.familyId || browserIdentity.familyId || null,
        adminId: subscriptionIdentity.adminId || browserIdentity.adminId || null,
        googleProfileName: subscriptionIdentity.googleProfileName || browserIdentity.googleProfileName || null
      };
      const key = personKey(linkedIdentity);
      if (key) subscribedPeople.add(key);
      else unlinkedDevices++;
    }

    const totalPeople = activePeople.size;
    // Browser permission reports are counted as unique people where identity exists.
    // Anonymous device IDs are counted separately because no person identity is available.
    const permissionGrantedPeople = new Set();
    const unidentifiedDeviceIds = [];
    for (const [deviceId, device] of browserDevices) {
      if (device?.permission !== "granted") continue;
      // Merge partial identity records instead of allowing an empty/partial device
      // identity to hide a stronger identity stored on its matching subscription.
      const subscriptionIdentity = device?.endpointHash
        ? subscriptionsByEndpointHash.get(device.endpointHash)?.identity : null;
      const endpointIdentity = device?.endpointHash
        ? devicesByEndpointHash.get(device.endpointHash) : null;
      const linkedIdentity = {
        ...(subscriptionIdentity || {}),
        ...(endpointIdentity || {}),
        ...(device?.identity || {})
      };
      const key = personKey(linkedIdentity);
      if (key) permissionGrantedPeople.add(key);
      else unidentifiedDeviceIds.push(deviceId);
    }
    const unidentifiedPeople = unidentifiedDeviceIds.length;
    // The primary "enabled" metric is the intersection: a uniquely identified
    // person who granted browser permission and also has an active Push subscription.
    const enabledPersonKeys = new Set([...subscribedPeople].filter(key => permissionGrantedPeople.has(key)));
    const enabledPeople = enabledPersonKeys.size;

    const loginByEmail = new Map();
    for (const session of (loginSessionsResult.results || [])) {
      if (!session.email) continue;
      const prior = loginByEmail.get(session.email);
      if (!prior || String(session.lastLogin || "") > String(prior.lastLogin || "")) loginByEmail.set(session.email, session);
    }
    const notListedLogins = [];
    const seenLoginKeys = new Set();
    for (const session of loginByEmail.values()) {
      const adminId = (adminMembersResult.results || []).find(row =>
        String(row.adminId || "").toLowerCase() === String(session.userId || "").toLowerCase()
      )?.adminId || null;
      const resolvedPersonId = accountPerson.get(session.email) || null;
      const identity = {
        personId: resolvedPersonId,
        adminId,
        googleProfileName: session.googleProfileName || null
      };
      const key = personKey(identity);
      if (key && enabledPersonKeys.has(key)) continue;
      const uniqueKey = key || ("email:" + session.email);
      if (seenLoginKeys.has(uniqueKey)) continue;
      seenLoginKeys.add(uniqueKey);

      const matchingDevices = browserDevices
        .map(([, device]) => device)
        .filter(device => device?.identity && personKey(device.identity) === key && key);
      let reason = "לא נמצא דיווח מהמכשיר על הרשאת התראות. ייתכן שההתחברות בוצעה ממכשיר או מדפדפן אחר.";
      if (matchingDevices.some(device => device.permission === "denied")) {
        reason = "המשתמש חסם התראות בדפדפן. יש לאפשר התראות בהגדרות האתר בדפדפן.";
      } else if (matchingDevices.some(device => device.permission === "default")) {
        reason = "עדיין לא ניתנה הרשאה להתראות בדפדפן. יש לאשר את בקשת ההתראות באתר.";
      } else if (matchingDevices.some(device => device.permission === "granted" && (!device.registered || !device.endpointHash))) {
        reason = "ההרשאה בדפדפן אושרה, אך לא נוצר מנוי Push במכשיר.";
      } else if (matchingDevices.some(device => device.permission === "granted" && device.endpointHash)) {
        const hasSub = matchingDevices.some(device => subscriptionsByEndpointHash.has(device.endpointHash));
        reason = hasSub
          ? "קיים מנוי Push במכשיר, אך הוא לא שויך לזהות המשתמש או שהשיוך אינו מלא."
          : "הדפדפן דיווח על הרשאה, אך המנוי אינו קיים עוד בשרת ההתראות.";
      } else if (key && subscribedPeople.has(key)) {
        reason = "נמצא מנוי Push פעיל, אך לא נמצא דיווח הרשאה תואם מהמכשיר.";
      }
      const person = resolvedPersonId ? peopleById.get(resolvedPersonId) : null;
      const name = person
        ? [person.firstName, person.lastName].filter(Boolean).join(" ")
        : (session.googleProfileName || session.email);
      notListedLogins.push({ name, reason, lastLogin: session.lastLogin || null });
    }
    notListedLogins.sort((a,b) => a.name.localeCompare(b.name, "he"));

    const enabledNames = [...enabledPersonKeys]
      .filter(key => key.startsWith("person:"))
      .map(key => peopleById.get(key.slice(7)))
      .filter(Boolean)
      .map(person => ({ name: [person.firstName, person.lastName].filter(Boolean).join(" ") || person.familyName || "ללא שם" }))
      .sort((a,b) => a.name.localeCompare(b.name, "he"));


    // Anonymous browser reports have no person identity. Their stable browser IDs
    // are deduplicated, but separate anonymous browsers cannot safely be merged as one person.
    return json({
      totalPeople,
      enabledPeople,
      enabledNames,
      notListedLogins,
      identifiedPermissionGrantedPeople: permissionGrantedPeople.size,
      percentage: totalPeople ? Math.round(enabledPeople * 1000 / totalPeople) / 10 : 0,
      activeSubscriptions,
      unlinkedDevices,
      permissionGrantedPeople: permissionGrantedPeople.size,
      unidentifiedPeople
    });
  } catch (error) {
    console.error("Push stats failed:", error?.message || "UnknownError");
    return json({ error: "לא ניתן לטעון את נתוני ההתראות" }, 503);
  }
}
