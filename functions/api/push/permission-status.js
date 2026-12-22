import { json, sameOrigin } from "../../_lib/admin-auth.js";
import { emailFor, profileNameFor } from "../../_family/google_auth.js";
import { hashEndpoint, validEndpoint } from "../../_lib/push.js";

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
      if (admin?.adminId || member?.personId) identity = {
        adminId: admin?.adminId || null,
        personId: member?.personId || null,
        familyId: member?.familyId || null,
        googleProfileName: googleProfileName || null
      };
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
