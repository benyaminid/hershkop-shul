import { json, sameOrigin, isAdmin } from "../_lib/admin-auth.js";
import { notifyEvent } from "../_lib/push.js";

const KEY = "weekly-bulletin.json";
const SCHEDULED_KEY = "weekly-bulletin-scheduled.json";
const MAX_PAGES = 250;
const PAGE_URL = /^\/api\/images\/[a-f0-9-]{36}\.jpg$/i;

export async function onRequest({ request, env, waitUntil }) {
  if (request.method === "GET") {
    if (!env.PRODUCT_IMAGES) return json({ bulletin: null });
    try {
      const object = await env.PRODUCT_IMAGES.get(KEY);
      if (!object) return json({ bulletin: null });
      const bulletin = JSON.parse(await object.text());
      const scheduledObject = await env.PRODUCT_IMAGES.get(SCHEDULED_KEY);
      const scheduled = scheduledObject ? JSON.parse(await scheduledObject.text()) : null;
      return json({ bulletin, scheduled });
    } catch (error) {
      console.error("Bulletin read failed:", error?.message || "UnknownError");
      return json({ error: "לא ניתן לטעון את העלון" }, 502);
    }
  }

  if (request.method !== "PUT" && request.method !== "DELETE") return json({ error: "Method not allowed" }, 405);
  if (!(await isAdmin(request, env))) return json({ error: "נדרשת התחברות" }, 401);
  if (!sameOrigin(request)) return json({ error: "Request rejected" }, 403);
  if (!env.PRODUCT_IMAGES) return json({ error: "אחסון העלון עדיין לא חובר ב-Cloudflare" }, 503);

  try {
    if (request.method === "DELETE") {
      await env.PRODUCT_IMAGES.delete(SCHEDULED_KEY);
      return json({ success: true, scheduled: null });
    }
    const body = await request.json();
    const parsha = typeof body?.parsha === "string" ? body.parsha.trim().replace(/^פרשת\s*/u, "") : "";
    const pages = body?.pages;
    const sourceName = typeof body?.sourceName === "string" ? body.sourceName.trim().slice(0, 255) : "";
    if (!parsha || parsha.length > 80 || !/^[\u0590-\u05FF\s׳״'"-]+$/u.test(parsha)) {
      return json({ error: "שם הפרשה אינו תקין" }, 400);
    }
    if (!Array.isArray(pages) || pages.length < 1 || pages.length > MAX_PAGES || !pages.every(url => typeof url === "string" && PAGE_URL.test(url))) {
      return json({ error: "רשימת עמודי העלון אינה תקינה" }, 400);
    }
    const publishAt = typeof body?.publishAt === "string" ? Date.parse(body.publishAt) : null;
    const bulletin = { parsha, pages, sourceName, uploadedAt: new Date().toISOString() };
    if (body?.publishAt !== undefined) {
      if (!Number.isFinite(publishAt) || publishAt <= Date.now() + 30000 || publishAt > Date.now() + 366 * 24 * 60 * 60 * 1000) {
        return json({ error: "מועד הפרסום חייב להיות בעתיד ועד שנה מהיום" }, 400);
      }
      const scheduled = { ...bulletin, publishAt: new Date(publishAt).toISOString() };
      await env.PRODUCT_IMAGES.put(SCHEDULED_KEY, JSON.stringify(scheduled), {
        httpMetadata: { contentType: "application/json; charset=utf-8", cacheControl: "no-store" }
      });
      const currentObject = await env.PRODUCT_IMAGES.get(KEY);
      const current = currentObject ? JSON.parse(await currentObject.text()) : null;
      return json({ success: true, bulletin: current, scheduled });
    }
    bulletin.updatedAt = new Date().toISOString();
    await env.PRODUCT_IMAGES.put(KEY, JSON.stringify(bulletin), {
      httpMetadata: { contentType: "application/json; charset=utf-8", cacheControl: "no-store" }
    });
    await env.PRODUCT_IMAGES.delete(SCHEDULED_KEY);
    if (waitUntil) waitUntil(notifyEvent(env, { cat: "bulletin", title: "עלון שבועי חדש", body: "עלון פרשת " + parsha + " פורסם באתר", url: "/#bulletin" }));
    return json({ success: true, bulletin, scheduled: null });
  } catch (error) {
    console.error("Bulletin save failed:", error?.message || "UnknownError");
    return json({ error: "שמירת העלון נכשלה" }, 502);
  }
}
