const LIVE_KEY = "weekly-bulletin.json";
const SCHEDULED_KEY = "weekly-bulletin-scheduled.json";

export default {
  async scheduled(controller, env) {
    const object = await env.PRODUCT_IMAGES.get(SCHEDULED_KEY);
    if (!object) return;
    let scheduled;
    try {
      scheduled = await object.json();
    } catch (error) {
      console.error("Scheduled bulletin JSON is invalid", String(error).slice(0, 300));
      return;
    }
    const publishAt = Date.parse(scheduled?.publishAt || "");
    if (!Number.isFinite(publishAt) || publishAt > Date.now()) return;
    if (!Array.isArray(scheduled.pages) || !scheduled.pages.length || !scheduled.parsha) {
      console.error("Scheduled bulletin payload is incomplete");
      return;
    }
    const bulletin = {
      parsha: scheduled.parsha,
      pages: scheduled.pages,
      sourceName: scheduled.sourceName || "",
      updatedAt: new Date().toISOString()
    };
    await env.PRODUCT_IMAGES.put(LIVE_KEY, JSON.stringify(bulletin), {
      httpMetadata: { contentType: "application/json; charset=utf-8", cacheControl: "no-store" }
    });
    await env.PRODUCT_IMAGES.delete(SCHEDULED_KEY);
    console.log("Scheduled bulletin published", JSON.stringify({ parsha: bulletin.parsha, pages: bulletin.pages.length, publishedAt: bulletin.updatedAt }));
  },
  async fetch() {
    return new Response("Not found", { status: 404 });
  }
};
