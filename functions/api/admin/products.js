import { json, sameOrigin, isAdmin } from "../../_lib/admin-auth.js";
import { queueProduct, delayedProductNotify } from "../../_lib/push.js";
import { inventoryStocks, applyInventoryBatch, initializeInventoryStock, removeInventoryStock } from "../../_lib/inventory.js";

async function previewRecords(env) {
  const object = await env.PRODUCT_IMAGES.get("products.json");
  if (!object) return [];
  const records = JSON.parse(await object.text());
  if (!Array.isArray(records)) throw new Error("PreviewProductsInvalid");
  return records;
}

async function savePreviewRecords(env, records) {
  await env.PRODUCT_IMAGES.put("products.json", JSON.stringify(records), {
    httpMetadata: { contentType: "application/json; charset=utf-8", cacheControl: "no-store" }
  });
}

function cleanInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const description = typeof input.description === "string" ? input.description.trim() : "";
  const images = Array.isArray(input.images) ? input.images.filter(x => typeof x === "string").map(x => x.trim()).filter(Boolean) : (typeof input.image === "string" && input.image.trim() ? [input.image.trim()] : []);
  const emoji = typeof input.emoji === "string" ? input.emoji.trim() : "🎁";
  const price = Number(input.price);
  const stock = input.stock === "" || input.stock === null || input.stock === undefined ? null : Number(input.stock);
  const tags = Array.isArray(input.tags) ? input.tags.filter(x => x === "מבצע" || x === "חדש") : [];
  if (!name || name.length > 120 || description.length > 2000 || images.length > 12 || images.some(x => x.length > 1000) || emoji.length > 16) return null;
  if (!Number.isFinite(price) || price < 0 || (stock !== null && (!Number.isSafeInteger(stock) || stock < 0 || stock > 1000000))) return null;
  if (images.some(image => !(/^(https:\/\/|\/img\/|\/api\/images\/)/i.test(image)))) return null;
  const fields = {
    Name: name,
    Price: price,
    Description: description,
    Emoji: emoji || "🎁",
    Tags: [...new Set(tags)],
    "On Sale": tags.includes("מבצע"),
    "Show Zero": input.showZero === true,
    Hidden: input.hidden === true
  };
  fields.Images = JSON.stringify([...new Set(images)]);
  fields.Image = images[0] || null;
  fields.Stock = stock;
  return fields;
}

function present(record, stockOverride = null) {
  const f = record.fields || {};
  let images = [];
  try { const parsed = JSON.parse(f.Images || "[]"); if (Array.isArray(parsed)) images = parsed.filter(x => typeof x === "string" && x.trim()); } catch {}
  if (!images.length && f.Image) images = [f.Image];
  return {
    recordId: record.id,
    name: f.Name || "",
    price: f.Price ?? 0,
    image: images[0] || f.Image || "",
    images,
    description: f.Description || "",
    tags: Array.isArray(f.Tags) ? f.Tags : [],
    stock: stockOverride,
    emoji: f.Emoji || "🎁",
    showZero: f["Show Zero"] === true,
    hidden: f.Hidden === true,
  };
}

export async function onRequest({ request, env, waitUntil }) {
  if (!(await isAdmin(request, env))) return json({ error: "נדרשת התחברות" }, 401);
  if (request.method === "GET") {
    try {
      if (!env.PRODUCT_IMAGES) return json({ error: "Product storage is not configured" }, 503);
      const records = await previewRecords(env);
      const stocks = await inventoryStocks(env, records.map(record => record.id));
      return json({ products: records.map(record => present(record, stocks.has(String(record.id)) ? stocks.get(String(record.id)) : null)) });
    } catch (error) {
      console.error("Admin products read failed:", error?.message || "UnknownError");
      return json({ error: "לא ניתן לטעון את המוצרים" }, 502);
    }
  }
  if (!["POST", "PATCH", "DELETE"].includes(request.method)) return json({ error: "Method not allowed" }, 405);
  if (!sameOrigin(request)) return json({ error: "Request rejected" }, 403);

  try {
    const body = await request.json();

      const records = await previewRecords(env);
      if (request.method === "DELETE") {
        const recordId = typeof body?.recordId === "string" ? body.recordId : "";
        if (!/^rec[A-Za-z0-9]+$/.test(recordId)) return json({ error: "מוצר לא תקין" }, 400);
        const index = records.findIndex(record => record.id === recordId);
        if (index < 0) return json({ error: "המוצר לא נמצא" }, 404);
        if (body?.permanent === true) {
          records.splice(index, 1);
          await savePreviewRecords(env, records);
          await removeInventoryStock(env, recordId);
        } else {
          records[index].fields = { ...(records[index].fields || {}), Hidden: true };
          await savePreviewRecords(env, records);
        }
        return json({ success: true, deleted: body?.permanent === true });
      }

      const fields = cleanInput(body);
      if (!fields) return json({ error: "יש לבדוק את פרטי המוצר והשדות המספריים" }, 400);
      const requestedStock = fields.Stock;

      if (request.method === "POST") {
        const bytes = crypto.getRandomValues(new Uint8Array(7));
        const id = "rec" + Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
        const record = { id, fields };
        if (requestedStock !== null) {
          const seeded = await initializeInventoryStock(env, id, requestedStock, "admin-create-" + id);
          if (!seeded.ok) return json({ error: "לא ניתן לאתחל את מלאי המוצר החדש" }, 502);
        }
        records.push(record);
        try {
          await savePreviewRecords(env, records);
        } catch (saveError) {
          if (requestedStock !== null) await removeInventoryStock(env, id);
          throw saveError;
        }
        if (fields.Hidden !== true && waitUntil) waitUntil(queueProduct(env, fields.Name).then(() => delayedProductNotify(env)));
        return json({ success: true, product: present(record, requestedStock) }, 201);
      }

      const recordId = typeof body.recordId === "string" ? body.recordId : "";
      if (!/^rec[A-Za-z0-9]+$/.test(recordId)) return json({ error: "מוצר לא תקין" }, 400);
      const index = records.findIndex(record => record.id === recordId);
      if (index < 0) return json({ error: "המוצר לא נמצא" }, 404);
      records[index] = { ...records[index], fields };
      await savePreviewRecords(env, records);
      if (requestedStock === null) await removeInventoryStock(env, recordId);
      else {
        const updatedStock = await applyInventoryBatch(env, {
          batchId: "admin-stock-" + crypto.randomUUID(),
          operations: [{ productId: recordId, action: "set", amount: requestedStock }]
        });
        if (!updatedStock.ok) return json({ error: "פרטי המוצר נשמרו אך עדכון המלאי נכשל" }, 502);
      }
      return json({ success: true, product: present(records[index], requestedStock) });

  } catch (error) {
    console.error("Admin products write failed:", error?.message || "UnknownError");
    return json({ error: "לא ניתן לשמור כרגע. נסה שוב" }, 502);
  }
}
