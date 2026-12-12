import { json, sameOrigin, isAdmin } from "../_lib/admin-auth.js";
import { inventoryStocks } from "../_lib/inventory.js";

const PREFIX = "stock-requests/";

async function listRequests(env) {
  const listed = await env.PRODUCT_IMAGES.list({ prefix: PREFIX, limit: 1000 });
  const rows = await Promise.all(listed.objects.map(async object => {
    try {
      const stored = await env.PRODUCT_IMAGES.get(object.key);
      return stored ? await stored.json() : null;
    } catch { return null; }
  }));
  return rows.filter(row => row && row.status === "pending")
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

export async function onRequest({ request, env }) {
  if (!env.PRODUCT_IMAGES) return json({ error: "אחסון הבקשות אינו מוגדר" }, 503);

  if (request.method === "GET") {
    if (!(await isAdmin(request, env))) return json({ error: "נדרשת התחברות" }, 401);
    try { return json({ requests: await listRequests(env) }); }
    catch { return json({ error: "לא ניתן לטעון בקשות חידוש מלאי" }, 502); }
  }

  if (request.method === "POST") {
    if (!sameOrigin(request)) return json({ error: "Request rejected" }, 403);
    let body;
    try { body = await request.json(); } catch { return json({ error: "בקשה לא תקינה" }, 400); }
    const productId = String(body?.productId || "").trim();
    const name = String(body?.name || "").trim();
    if (!productId || productId.length > 100 || !name || name.length > 120) {
      return json({ error: "פרטי מוצר לא תקינים" }, 400);
    }

    try {
      const object = await env.PRODUCT_IMAGES.get("products.json");
      if (!object) return json({ error: "לא ניתן לאמת את המוצר" }, 503);
      const records = await object.json();
      if (!Array.isArray(records)) return json({ error: "מאגר המוצרים אינו תקין" }, 502);
      const matches = records.filter(record => String(record.fields?.["Legacy ID"] ?? record.id) === productId);
      if (matches.length !== 1) return json({ error: "המוצר לא נמצא" }, 404);
      const stocks = await inventoryStocks(env, [matches[0].id]);
      if (stocks.has(String(matches[0].id)) && stocks.get(String(matches[0].id)) > 0) {
        return json({ error: "המוצר כבר חזר למלאי" }, 409);
      }

      const key = PREFIX + encodeURIComponent(productId);
      const existing = await env.PRODUCT_IMAGES.get(key);
      if (existing) {
        const previous = await existing.json();
        if (previous.status === "pending") return json({ success: true, duplicate: true });
      }
      const data = {
        id: crypto.randomUUID(),
        productId,
        name: matches[0].fields?.Name || name,
        createdAt: new Date().toISOString(),
        status: "pending"
      };
      await env.PRODUCT_IMAGES.put(key, JSON.stringify(data), {
        httpMetadata: { contentType: "application/json; charset=utf-8", cacheControl: "no-store" }
      });
      return json({ success: true });
    } catch (error) {
      console.error("Stock request save failed:", error?.message || "UnknownError");
      return json({ error: "לא ניתן לשמור את בקשת חידוש המלאי" }, 502);
    }
  }

  if (request.method === "PATCH") {
    if (!(await isAdmin(request, env))) return json({ error: "נדרשת התחברות" }, 401);
    if (!sameOrigin(request)) return json({ error: "Request rejected" }, 403);
    let body;
    try { body = await request.json(); } catch { return json({ error: "בקשה לא תקינה" }, 400); }
    const id = String(body?.id || "");
    if (!id || id.length > 80 || body?.action !== "complete") {
      return json({ error: "פרטי עדכון לא תקינים" }, 400);
    }
    try {
      const listed = await env.PRODUCT_IMAGES.list({ prefix: PREFIX, limit: 1000 });
      for (const object of listed.objects) {
        const stored = await env.PRODUCT_IMAGES.get(object.key);
        if (!stored) continue;
        const row = await stored.json();
        if (row.id === id) {
          await env.PRODUCT_IMAGES.delete(object.key);
          return json({ success: true });
        }
      }
      return json({ error: "הבקשה לא נמצאה" }, 404);
    } catch {
      return json({ error: "לא ניתן לעדכן את הבקשה" }, 502);
    }
  }

  return json({ error: "Method not allowed" }, 405);
}
