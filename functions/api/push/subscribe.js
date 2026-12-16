import { json, sameOrigin } from "../../_lib/admin-auth.js";
import { validEndpoint, cleanPrefs, setSubscription, getPrefs, linkSubscriptionIdentity } from "../../_lib/push.js";
import { principal, emailFor } from "../../_family/google_auth.js";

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
    let identity = null;
    const actor = await principal(request, env);
    if (actor?.type === "ADMIN") {
      identity = { adminId: actor.userId };
      if (actor.familyId) {
        const email = await emailFor(request, env);
        const member = email ? await env.FAMILY_DB.prepare("SELECT person_id AS personId FROM user_permissions WHERE family_id=? AND lower(google_account_email)=lower(?) AND approval_status='APPROVED' AND is_active=1 LIMIT 1").bind(actor.familyId, email).first() : null;
        if (member?.personId) identity = { ...identity, personId: member.personId, familyId: actor.familyId };
      }
    } else if (actor?.type === "FAMILY_USER" && actor.familyId) {
      const email = await emailFor(request, env);
      const member = email ? await env.FAMILY_DB.prepare("SELECT person_id AS personId FROM user_permissions WHERE family_id=? AND lower(google_account_email)=lower(?) AND approval_status='APPROVED' AND is_active=1 LIMIT 1").bind(actor.familyId, email).first() : null;
      if (member?.personId) identity = { personId: member.personId, familyId: actor.familyId };
    }
    if (body.action === "get") {
      // Opening settings also repairs identity on existing subscriptions.
      await linkSubscriptionIdentity(env, body.endpoint, identity);
      return json({ prefs: await getPrefs(env, body.endpoint) });
    }
    await setSubscription(env, body.endpoint, cleanPrefs(body.prefs), identity);
    return json({ success: true });
  } catch (error) {
    const code = error?.message || "";
    console.error("Push subscribe failed:", code || "UnknownError");
    if (code === "TooManySubscribers") return json({ error: "לא ניתן להוסיף עוד מנויים כרגע" }, 503);
    return json({ error: "לא ניתן לשמור את ההגדרות כרגע" }, 502);
  }
}
