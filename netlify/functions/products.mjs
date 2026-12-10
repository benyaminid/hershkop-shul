const json = () => new Response(JSON.stringify({ error: "Legacy API disabled" }), {
  status: 410,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  }
});

export default async () => json();
