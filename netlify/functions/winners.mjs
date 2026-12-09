const json = (body, status = 410) => new Response(JSON.stringify(body), {
  status,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer"
  }
});

// Netlify is a retired deployment. Airtable-backed legacy API is intentionally disabled.
export default async (request) => {
  return json({ error: "This legacy endpoint is disabled. Use the Cloudflare Pages site." }, 410);
};
