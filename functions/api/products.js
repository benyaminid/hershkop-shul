const json = (body, status = 200, cache = "no-store") => new Response(JSON.stringify(body), {
  status,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": cache,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer"
  }
});

export async function onRequest({ request, env }) {
  if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
  if (!env.PRODUCT_IMAGES) return json({ error: "Product storage is unavailable" }, 503);

  try {
    const object = await env.PRODUCT_IMAGES.get("products.json");
    if (!object) return json({ error: "Preview products are not initialized" }, 503);
    const records = JSON.parse(await object.text());
    if (!Array.isArray(records)) throw new Error("ProductsStorageInvalid");

    const products = records.map(({ id, fields = {} }) => {
      let images = [];
      try {
        const parsed = JSON.parse(fields.Images || "[]");
        if (Array.isArray(parsed)) images = parsed.filter(x => typeof x === "string" && x.trim());
      } catch {}
      if (!images.length && fields.Image) images = [fields.Image];
      return {
        id: fields["Legacy ID"] ?? id,
        n: fields.Name || "מוצר ללא שם",
        p: Number(fields.Price || 0),
        s: fields.Stock === undefined || fields.Stock === null ? null : Number(fields.Stock),
        e: fields.Emoji || "🎁",
        d: fields.Description || "",
        tags: Array.isArray(fields.Tags) ? fields.Tags : [],
        t: fields["On Sale"] === true || (Array.isArray(fields.Tags) && fields.Tags.includes("מבצע")),
        z: fields["Show Zero"] === true,
        h: fields.Hidden === true,
        img: images[0] || "",
        imgs: images
      };
    });
    return json(products);
  } catch (error) {
    console.error("Products storage read failed:", error?.name || "UnknownError");
    return json({ error: "Unable to load products" }, 503);
  }
}
