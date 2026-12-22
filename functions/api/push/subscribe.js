import { json, sameOrigin } from "../../_lib/admin-auth.js";
import { validEndpoint, cleanPrefs, setSubscription, getPrefs, linkSubscriptionIdentity } from "../../_lib/push.js";
import { emailFor, profileNameFor } from "../../_family/google_auth.js";

// POST { action: "get" | "set" | "remove", endpoint, prefs }
export async function onRequest({ request, env }) {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!sameOrigin(request)) return json({ error: "Request rejected" }, 403);
  if (!env.PRODUCT_IMAGES) return json({ error: "האחסון עדיין לא חובר ב-Cloudflare" }, 503);
  try {
    const text = await request.text();
    if (text.length > 4000) return json({ error: "Request too large" }, 413);
    const body = JSON.parse(text);
    if (!validEndpoint(body?.endpoint)) return json({ error: "מנוי לא תקין" }, 400);
    if (body.action === "remove") {
      await setSubscription(env, body.endpoint, cleanPrefs(null));
      return json({ success: true });
    }

    // Resolve identity from the authenticated Google session itself. This covers
    // ADMIN, FAMILY_USER and COMMUNITY_USER sessions, including older sessions
    // that may not have a matching principal in the newer auth_sessions table.
    let identity = null;
    const hasGoogleCookie = (request.headers.get("Cookie") || "").split(";").some(x => x.trim().startsWith("hershkop_google="));
    const [email, googleProfileName] = await Promise.all([emailFor(request, env), profileNameFor(request, env)]);
    let accountMatched = false;
    if (email && env.FAMILY_DB) {
      const [admin, member] = await Promise.all([
        env.FAMILY_DB.prepare("SELECT admin_id AS adminId FROM admin_users WHERE lower(google_account_email)=lower(?) AND is_active=1 LIMIT 1").bind(email).first(),
        env.FAMILY_DB.prepare("SELECT u.person_id AS personId,u.family_id AS familyId FROM user_permissions u JOIN families f ON f.family_id=u.family_id WHERE lower(u.google_account_email)=lower(?) AND u.approval_status='APPROVED' AND u.is_active=1 AND f.is_active=1 AND f.match_status='CONFIRMED' AND u.person_id IS NOT NULL LIMIT 1").bind(email).first()
      ]);
      // Verified Google identity is authoritative. If it is not already linked
      // as a login account, allow a contact-email match only when exactly one
      // active person owns that address. Never accept an email supplied by the client.
      let contactMember = null;
      if (!member?.personId) {
        const matches = await env.FAMILY_DB.prepare(
          "SELECT u.person_id AS personId,u.family_id AS familyId FROM user_permissions u JOIN persons p ON p.person_id=u.person_id AND p.family_id=u.family_id JOIN families f ON f.family_id=u.family_id WHERE lower(trim(u.contact_email))=lower(trim(?)) AND u.person_id IS NOT NULL AND p.is_active=1 AND p.role IN ('HEAD','SPOUSE') AND f.is_active=1 AND f.match_status='CONFIRMED' LIMIT 2"
        ).bind(email).all();
        const rows = matches?.results || [];
        if (rows.length === 1) contactMember = rows[0];
      }
      const linkedMember = member?.personId ? member : contactMember;
      accountMatched = !!(admin?.adminId || linkedMember?.personId);
      if (accountMatched) {
        identity = {
          adminId: admin?.adminId || null,
          personId: linkedMember?.personId || null,
          familyId: linkedMember?.familyId || null,
          googleProfileName: googleProfileName || null
        };
      }
    }

    if (body.action === "get") {
      const identityLinked = await linkSubscriptionIdentity(env, body.endpoint, identity);
      const identityStatus = identityLinked ? "linked"
        : !hasGoogleCookie ? "no_session_cookie"
        : !email ? "session_not_found"
        : !accountMatched ? "account_not_matched"
        : "subscription_not_found";
      return json({ prefs: await getPrefs(env, body.endpoint), identityLinked, identityStatus });
    }
    await setSubscription(env, body.endpoint, cleanPrefs(body.prefs), identity);
    return json({ success: true, identityLinked: !!identity });
  } catch (error) {
    const code = error?.message || "";
    console.error("Push subscribe failed:", code || "UnknownError");
    if (code === "TooManySubscribers") return json({ error: "לא ניתן להוסיף עוד מנויים כרגע" }, 503);
    return json({ error: "לא ניתן לשמור את ההגדרות כרגע" }, 502);
  }
}
