const json = (body, status = 410) => new Response(JSON.stringify(body), {
  status,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  }
});

// Netlify is a retired deployment. Airtable-backed legacy API is intentionally disabled.
export default async (request) => {
  if (request?.method !== "GET") return json({ error: "Legacy API disabled" }, 410);
  return json({ error: "This legacy endpoint is disabled. Use the Cloudflare Pages site." }, 410);
};
