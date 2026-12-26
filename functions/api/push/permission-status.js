import { json, sameOrigin } from "../../_lib/admin-auth.js";
import { emailFor, profileNameFor } from "../../_family/google_auth.js";
import { hashEndpoint, validEndpoint, linkSubscriptionIdentity } from "../../_lib/push.js";

export async function onRequest({ request, env }) {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!sameOrigin(request)) return json({ error: "Request rejected" }, 403);
  if (!env.PRODUCT_IMAGES) return json({ error: "האחסון אינו זמין" }, 503);
  try {
    const body = await request.json();
    const deviceId = typeof body?.deviceId === "string" ? body.deviceId : "";
    const permission = body?.permission;
    const endpoint = typeof body?.endpoint === "string" && validEndpoint(body.endpoint) ? body.endpoint : null;
    if (!/^[a-f0-9-]{16,64}$/i.test(deviceId) || !["granted","denied","default"].includes(permission)) return json({ error: "נתונים לא תקינים" }, 400);
    const endpointHash = permission === "granted" && endpoint ? await hashEndpoint(endpoint) : null;
    const key = "push-client-status.json";
    const object = await env.PRODUCT_IMAGES.get(key);
    let data = { devices: {} };
    if (object) { try { data = JSON.parse(await object.text()); } catch {} }
    if (!data.devices || typeof data.devices !== "object") data.devices = {};
    let identity = null;
    const [email, googleProfileName] = await Promise.all([emailFor(request, env), profileNameFor(request, env)]);
    if (email && env.FAMILY_DB) {
      const [admin, member] = await Promise.all([
        env.FAMILY_DB.prepare("SELECT admin_id AS adminId FROM admin_users WHERE lower(google_account_email)=lower(?) AND is_active=1 LIMIT 1").bind(email).first(),
        env.FAMILY_DB.prepare("SELECT u.person_id AS personId,u.family_id AS familyId FROM user_permissions u JOIN families f ON f.family_id=u.family_id WHERE lower(u.google_account_email)=lower(?) AND u.approval_status='APPROVED' AND u.is_active=1 AND f.is_active=1 AND f.match_status='CONFIRMED' AND u.person_id IS NOT NULL LIMIT 1").bind(email).first()
      ]);
      let contactMember = null;
      if (!member?.personId) {
        const matches = await env.FAMILY_DB.prepare(
          "SELECT u.person_id AS personId,u.family_id AS familyId FROM user_permissions u JOIN persons p ON p.person_id=u.person_id AND p.family_id=u.family_id JOIN families f ON f.family_id=u.family_id WHERE lower(trim(u.contact_email))=lower(trim(?)) AND u.person_id IS NOT NULL AND p.is_active=1 AND p.role IN ('HEAD','SPOUSE') AND f.is_active=1 AND f.match_status='CONFIRMED' LIMIT 2"
        ).bind(email).all();
        const rows = matches?.results || [];
        if (rows.length === 1) contactMember = rows[0];
      }
      const linkedMember = member?.personId ? member : contactMember;
      if (admin?.adminId || linkedMember?.personId || googleProfileName) identity = {
        adminId: admin?.adminId || null,
        personId: linkedMember?.personId || null,
        familyId: linkedMember?.familyId || null,
        googleProfileName: googleProfileName || null
      };
    } else if (googleProfileName) {
      identity = { adminId: null, personId: null, familyId: null, googleProfileName };
    }
    // When the browser reports permission after Google sign-in, refresh the
    // identity on the existing subscription too. This does not create a new
    // subscription and allows old anonymous subscriptions to become identified.
    if (identity && endpoint && permission === "granted") {
      try {
        await linkSubscriptionIdentity(env, endpoint, identity);
      } catch (error) {
        console.error("Push identity relink failed:", error?.message || "UnknownError");
      }
    }
    const previous = data.devices[deviceId] || {};
    data.devices[deviceId] = {
      permission,
      endpointHash,
      registered: body.registered === true || previous.registered === true,
      identity: identity || previous.identity || null,
      updatedAt: Date.now()
    };
    await env.PRODUCT_IMAGES.put(key, JSON.stringify(data), { httpMetadata: { contentType: "application/json; charset=utf-8", cacheControl: "no-store" } });
    return json({ success: true });
  } catch {
    return json({ error: "לא ניתן לשמור את מצב ההרשאה" }, 503);
  }
}
