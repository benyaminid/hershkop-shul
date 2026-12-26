const SUBS_KEY = "push-subscribers.json";
const VAPID_KEY = "push-vapid.json";
const GABBAI_PHONE_SUFFIX = "586796770";
const GABBAI_WHATSAPP = "972586796770";
const enc = new TextEncoder();

function b64url(bytes) {
  let value = "";
  for (const byte of bytes) value += String.fromCharCode(byte);
  return btoa(value).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function ilTime(ms) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23"
  }).formatToParts(new Date(ms));
  return Object.fromEntries(parts.map(part => [part.type, part.value]));
}

async function vapidAuthorization(env, endpoint) {
  const object = await env.PRODUCT_IMAGES.get(VAPID_KEY);
  if (!object) throw new Error("Push VAPID keys are missing from R2");
  const stored = JSON.parse(await object.text());
  if (!stored.publicKey || !stored.privateJwk) throw new Error("Push VAPID keys are incomplete");
  const key = await crypto.subtle.importKey("jwk", stored.privateJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const header = b64url(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64url(enc.encode(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: "https://hershkop-shul.pages.dev/"
  })));
  const signature = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(header + "." + claims)));
  return "vapid t=" + header + "." + claims + "." + b64url(signature) + ", k=" + stored.publicKey;
}

async function sendPing(env, endpoint) {
  return fetch(endpoint, {
    method: "POST",
    headers: { Authorization: await vapidAuthorization(env, endpoint), TTL: "86400", Urgency: "normal" }
  });
}

async function runReminder(env, dateKey) {
  if (await env.PRODUCT_IMAGES.get("weekly-gabbai-reminder-sent/" + dateKey + ".json")) return { skipped: "already-sent" };

  const result = await env.FAMILY_DB.prepare(
    "SELECT person_id AS id FROM persons WHERE is_active=1 AND replace(replace(replace(replace(replace(phone_number,' ',''),'-',''),'(',''),')',''),'+','') LIKE ?"
  ).bind("%" + GABBAI_PHONE_SUFFIX).all();
  const personIds = new Set((result.results || []).map(row => row.id).filter(Boolean));
  if (!personIds.size) throw new Error("Gabbai phone number was not found in active community records");

  const object = await env.PRODUCT_IMAGES.get(SUBS_KEY);
  if (!object) throw new Error("Push subscribers file is missing from R2");
  const subscribers = JSON.parse(await object.text());
  if (!subscribers || !subscribers.subs || typeof subscribers.subs !== "object") throw new Error("Push subscribers file has an invalid format");

  const messageText = "תזכורת: יש לקבל את רשימת העולים לתורה לשבת הקרובה.";
  const whatsappUrl = "https://wa.me/" + GABBAI_WHATSAPP + "?text=" + encodeURIComponent(messageText);
  const message = {
    cat: "aliyah",
    title: "תזכורת לגבאי",
    body: "בוקר טוב, תזכורת לקבלת רשימת העולים לתורה לשבת הקרובה.",
    url: "/aliyot.html",
    actions: [{ action: "weekly-gabbai-whatsapp", title: "פתיחת WhatsApp" }],
    data: { kind: "weekly-gabbai-reminder", url: "/aliyot.html", whatsappUrl },
    at: Date.now()
  };

  const targets = Object.entries(subscribers.subs).filter(([, sub]) => personIds.has(sub?.identity?.personId));
  if (!targets.length) throw new Error("Gabbai has no active push subscription linked to the phone number");

  for (const [, sub] of targets) sub.outbox = (sub.outbox || []).concat(message).slice(-5);
  await env.PRODUCT_IMAGES.put(SUBS_KEY, JSON.stringify(subscribers), {
    httpMetadata: { contentType: "application/json; charset=utf-8", cacheControl: "no-store" }
  });

  const responses = await Promise.allSettled(targets.map(([, sub]) => sendPing(env, sub.endpoint)));
  const accepted = [];
  const dead = [];
  responses.forEach((response, index) => {
    if (response.status === "fulfilled" && response.value.status >= 200 && response.value.status < 300) accepted.push(index);
    else if (response.status === "fulfilled" && [404, 410].includes(response.value.status)) dead.push(index);
  });

  if (dead.length) {
    const freshObject = await env.PRODUCT_IMAGES.get(SUBS_KEY);
    const fresh = freshObject ? JSON.parse(await freshObject.text()) : { subs: {} };
    for (const index of dead) delete fresh.subs[targets[index][0]];
    await env.PRODUCT_IMAGES.put(SUBS_KEY, JSON.stringify(fresh), {
      httpMetadata: { contentType: "application/json; charset=utf-8", cacheControl: "no-store" }
    });
  }
  if (!accepted.length) throw new Error("Push delivery failed for the gabbai's devices");

  await env.PRODUCT_IMAGES.put("weekly-gabbai-reminder-sent/" + dateKey + ".json", JSON.stringify({
    date: dateKey, sentAt: new Date().toISOString(), devices: accepted.length
  }), { httpMetadata: { contentType: "application/json; charset=utf-8", cacheControl: "no-store" } });
  return { sent: accepted.length };
}

export default {
  async scheduled(controller, env, ctx) {
    const local = ilTime(controller.scheduledTime);
    if (local.weekday !== "Fri" || Number(local.hour) !== 8) return;
    const dateKey = local.year + "-" + local.month + "-" + local.day;
    ctx.waitUntil(runReminder(env, dateKey).catch(error => {
      console.error(JSON.stringify({ event: "weekly_gabbai_reminder_failed", date: dateKey, error: error?.message || "UnknownError" }));
      throw error;
    }));
  },
  async fetch() {
    return new Response("Weekly gabbai reminder worker is active.", { status: 200 });
  }
};
