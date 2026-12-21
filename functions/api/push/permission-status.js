import { json, sameOrigin } from "../../_lib/admin-auth.js";

export async function onRequest({ request, env }) {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!sameOrigin(request)) return json({ error: "Request rejected" }, 403);
  if (!env.PRODUCT_IMAGES) return json({ error: "האחסון אינו זמין" }, 503);
  try {
    const body = await request.json();
    const deviceId = typeof body?.deviceId === "string" ? body.deviceId : "";
    const permission = body?.permission;
    if (!/^[a-f0-9-]{16,64}$/i.test(deviceId) || !["granted","denied","default"].includes(permission)) return json({ error: "נתונים לא תקינים" }, 400);
    const key = "push-client-status.json";
    const object = await env.PRODUCT_IMAGES.get(key);
    let data = { devices: {} };
    if (object) { try { data = JSON.parse(await object.text()); } catch {} }
    if (!data.devices || typeof data.devices !== "object") data.devices = {};
    data.devices[deviceId] = { permission, registered: body.registered === true || data.devices[deviceId]?.registered === true, updatedAt: Date.now() };
    await env.PRODUCT_IMAGES.put(key, JSON.stringify(data), { httpMetadata: { contentType: "application/json; charset=utf-8", cacheControl: "no-store" } });
    return json({ success: true });
  } catch {
    return json({ error: "לא ניתן לשמור את מצב ההרשאה" }, 503);
  }
}
