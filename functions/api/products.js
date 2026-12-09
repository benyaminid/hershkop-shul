import { inventoryStocks } from "../_lib/inventory.js";

const json = (body, status = 200, cache = "no-store") => new Response(JSON.stringify(body), {
  status,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": cache,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer"
  }
});

const localImage = (value) => {
  if (!value) return "";
  try {
    const url = new URL(value);
    if (url.hostname === "hershkop-shul.netlify.app" && url.pathname.startsWith("/img/")) {
      return url.pathname;
    }
  } catch {
    // Keep non-URL image values unchanged.
  }
  return value;
};

export async function onRequest({ request, env }) {
  if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
  if (!env.PRODUCT_IMAGES) {
    console.error("Product image storage binding is missing");
    return json({ error: "Product storage is not configured" }, 503);
  }

  try {
    const object = await env.PRODUCT_IMAGES.get("products.json");
    if (!object) return json({ error: "Products are not initialized" }, 503);
    const records = JSON.parse(await object.text());
    if (!Array.isArray(records)) throw new Error("InvalidProductsPayload");

    const stocks = await inventoryStocks(env, records.map(record => record.id));
    const products = records.map(({ id, fields = {} }) => {
      let images = [];
      try {
        const parsed = JSON.parse(fields.Images || "[]");
        if (Array.isArray(parsed)) images = parsed.filter(x => typeof x === "string" && x.trim());
      } catch {}
      if (!images.length && fields.Image) images = [fields.Image];
      images = images.map(localImage);
      return {
        id: fields["Legacy ID"] ?? id,
        n: fields.Name || "מוצר ללא שם",
        p: Number(fields.Price || 0),
        s: stocks.has(String(id)) ? stocks.get(String(id)) : null,
        e: fields.Emoji || "🎁",
        d: fields.Description || "",
        tags: Array.isArray(fields.Tags) ? fields.Tags : [],
        t: Array.isArray(fields.Tags) && fields.Tags.includes("מבצע"),
        z: fields["Show Zero"] === true,
        h: fields.Hidden === true,
        img: images[0] || "",
        imgs: images
      };
    });
    return json(products);
  } catch (error) {
    console.error("Products R2 read failed:", error?.name || "UnknownError");
    return json({ error: "Unable to load products" }, 500);
  }
}
