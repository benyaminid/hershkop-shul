const SUBS_KEY = "push-subscribers.json";
const VAPID_KEY = "push-vapid.json";
const BATCH_KEY = "push-batch.json";
export const CATS = ["lottery", "products", "bulletin", "news"];
const MAX_SUBS = 3000;
const MAX_OUTBOX = 5;
const SITE = "https://hershkop-shul.pages.dev/";
const HOST_OK = ["googleapis.com", "push.services.mozilla.com", "push.apple.com", "notify.windows.com"];
const enc = new TextEncoder();
let vapidCache = null;

function b64url(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function readJson(env, key, fallback) {
  const object = await env.PRODUCT_IMAGES.get(key);
  if (!object) return fallback;
  try { return JSON.parse(await object.text()); } catch { return fallback; }
}

async function writeJson(env, key, value, extra = {}) {
  return env.PRODUCT_IMAGES.put(key, JSON.stringify(value), {
    httpMetadata: { contentType: "application/json; charset=utf-8", cacheControl: "no-store" },
    ...extra
  });
}

export function validEndpoint(endpoint) {
  if (typeof endpoint !== "string" || endpoint.length > 1000) return false;
  let url;
  try { url = new URL(endpoint); } catch { return false; }
  if (url.protocol !== "https:" || url.username || url.password) return false;
  return HOST_OK.some(h => url.hostname === h || url.hostname.endsWith("." + h));
}

export async function hashEndpoint(endpoint) {
  return b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(endpoint))));
}

// ---------- Israel time helpers ----------
function ilParts(ms) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(new Date(ms));
  const get = type => Number(parts.find(p => p.type === type).value);
  return { y: get("year"), m: get("month"), d: get("day"), h: get("hour"), mi: get("minute") };
}
function ilOffset(ms) {
  const p = ilParts(ms);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi) - Math.floor(ms / 60000) * 60000;
}
function ilToUtc(y, m, d, h) {
  const guess = Date.UTC(y, m - 1, d, h);
  return guess - ilOffset(guess);
}
export function nextOccurrence(hour, now) {
  const p = ilParts(now);
  let at = ilToUtc(p.y, p.m, p.d, hour);
  if (at <= now) at = ilToUtc(p.y, p.m, p.d + 1, hour);
  return at;
}

// ---------- Shabbat quiet window (Israel): from 40 minutes before Friday sunset until 50 minutes after Saturday sunset ----------
// Sunset is computed (NOAA algorithm) for central Israel, so the window follows the seasons. Cities differ by only a few minutes.
const SHABBAT_LAT = 32.0;
const SHABBAT_LON = 34.85;
const SHABBAT_BEFORE_MIN = 40;
const SHABBAT_AFTER_MIN = 50;
function ilWeekday(ms) {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jerusalem", weekday: "short" }).format(new Date(ms));
  return { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[name];
}
function sunsetUtc(y, m, d) {
  const rad = x => x * Math.PI / 180, deg = x => x * 180 / Math.PI;
  const n = Math.floor(275 * m / 9) - Math.floor((m + 9) / 12) * (1 + Math.floor((y - 4 * Math.floor(y / 4) + 2) / 3)) + d - 30;
  const lngHour = SHABBAT_LON / 15;
  const t = n + ((18 - lngHour) / 24);
  const meanAnomaly = 0.9856 * t - 3.289;
  let longitude = meanAnomaly + 1.916 * Math.sin(rad(meanAnomaly)) + 0.020 * Math.sin(rad(2 * meanAnomaly)) + 282.634;
  longitude = ((longitude % 360) + 360) % 360;
  let ra = deg(Math.atan(0.91764 * Math.tan(rad(longitude))));
  ra = ((ra % 360) + 360) % 360;
  ra = (ra + (Math.floor(longitude / 90) * 90 - Math.floor(ra / 90) * 90)) / 15;
  const sinDec = 0.39782 * Math.sin(rad(longitude));
  const cosDec = Math.cos(Math.asin(sinDec));
  const cosH = (Math.cos(rad(90.833)) - sinDec * Math.sin(rad(SHABBAT_LAT))) / (cosDec * Math.cos(rad(SHABBAT_LAT)));
  const h = deg(Math.acos(Math.max(-1, Math.min(1, cosH)))) / 15;
  let ut = h + ra - 0.06571 * t - 6.622 - lngHour;
  ut = ((ut % 24) + 24) % 24;
  return Date.UTC(y, m - 1, d) + ut * 3600000;
}
// Returns the UTC time at which the quiet window ends if `ms` falls inside it, otherwise 0.
export function shabbatEndIfActive(ms) {
  const day = ilWeekday(ms);
  if (day !== 5 && day !== 6) return 0;
  const p = ilParts(ms);
  const friday = new Date(Date.UTC(p.y, p.m - 1, p.d - (day === 6 ? 1 : 0)));
  const saturday = new Date(friday.getTime() + 86400000);
  const start = sunsetUtc(friday.getUTCFullYear(), friday.getUTCMonth() + 1, friday.getUTCDate()) - SHABBAT_BEFORE_MIN * 60000;
  const end = sunsetUtc(saturday.getUTCFullYear(), saturday.getUTCMonth() + 1, saturday.getUTCDate()) + SHABBAT_AFTER_MIN * 60000;
  return ms >= start && ms < end ? end : 0;
}

// ---------- Holidays in Israel (no notifications, same as Shabbat) ----------
// Hebrew-calendar days on which work is restricted. Chol HaMoed is not included.
// Rosh Hashana 1-2, Yom Kippur 10, Sukkot 15-16, Shemini Atzeret/Simchat Torah 22 (Tishri); Pesach 15 and 21 (Nisan); Shavuot 6 (Sivan).
const HOLIDAY_DAYS = { Tishri: [1, 2, 10, 15, 16, 22], Nisan: [15, 21], Sivan: [6] };
const hebrewFmt = new Intl.DateTimeFormat("en-US", { calendar: "hebrew", timeZone: "Asia/Jerusalem", day: "numeric", month: "long" });
const holidayRunCache = new Map();
function holidayRuns(year) {
  if (holidayRunCache.has(year)) return holidayRunCache.get(year);
  const days = [];
  for (let t = Date.UTC(year, 0, 1, 10); t < Date.UTC(year + 1, 0, 1, 10); t += 86400000) {
    const parts = hebrewFmt.formatToParts(new Date(t));
    const day = Number(parts.find(p => p.type === "day").value);
    const month = parts.find(p => p.type === "month").value;
    const key = Object.keys(HOLIDAY_DAYS).find(m => month.startsWith(m));
    if (key && HOLIDAY_DAYS[key].includes(day)) days.push(t);
  }
  const runs = [];
  for (const t of days) {
    const last = runs[runs.length - 1];
    if (last && last.last + 86400000 === t) last.last = t;
    else runs.push({ first: t, last: t });
  }
  const out = runs.map(r => {
    const prev = new Date(r.first - 86400000), end = new Date(r.last);
    return {
      start: sunsetUtc(prev.getUTCFullYear(), prev.getUTCMonth() + 1, prev.getUTCDate()) - SHABBAT_BEFORE_MIN * 60000,
      end: sunsetUtc(end.getUTCFullYear(), end.getUTCMonth() + 1, end.getUTCDate()) + SHABBAT_AFTER_MIN * 60000
    };
  });
  holidayRunCache.set(year, out);
  return out;
}
// Returns the UTC time at which a holiday quiet period ends if `ms` falls inside it, otherwise 0.
export function holidayEndIfActive(ms) {
  const y = ilParts(ms).y;
  for (const year of [y - 1, y]) for (const r of holidayRuns(year)) if (ms >= r.start && ms < r.end) return r.end;
  return 0;
}
// Shabbat or holiday: the UTC time the quiet period ends, or 0 when notifications may be sent.
export function quietEndIfActive(ms) {
  return Math.max(shabbatEndIfActive(ms), holidayEndIfActive(ms));
}

// ---------- VAPID (keys are generated once and kept privately in R2) ----------
async function loadVapid(env) {
  if (vapidCache) return vapidCache;
  let stored = await readJson(env, VAPID_KEY, null);
  if (!stored || !stored.publicKey || !stored.privateJwk) {
    const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const publicKey = b64url(new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey)));
    const privateJwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
    await writeJson(env, VAPID_KEY, { publicKey, privateJwk, createdAt: new Date().toISOString() }, { onlyIf: { etagDoesNotMatch: "*" } });
    stored = await readJson(env, VAPID_KEY, null);
  }
  if (!stored || !stored.publicKey || !stored.privateJwk) throw new Error("VapidUnavailable");
  const key = await crypto.subtle.importKey("jwk", stored.privateJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  vapidCache = { publicKey: stored.publicKey, key };
  return vapidCache;
}

export async function getPublicKey(env) {
  return (await loadVapid(env)).publicKey;
}

export async function vapidHeader(env, endpoint) {
  const { publicKey, key } = await loadVapid(env);
  const header = b64url(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64url(enc.encode(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: (env.SITE_URL || SITE)
  })));
  const signature = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(header + "." + claims)));
  return "vapid t=" + header + "." + claims + "." + b64url(signature) + ", k=" + publicKey;
}

// A payload-less push only wakes the service worker; it then fetches its message from /api/push/inbox.
async function ping(env, endpoint) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { Authorization: await vapidHeader(env, endpoint), TTL: "86400", Urgency: "normal" }
  });
  return response.status;
}

// ---------- state ----------
export async function getPushSubscriptionPersonIds(env) {
  if (!env.PRODUCT_IMAGES) return new Set();
  const data = await loadSubs(env);
  return new Set(
    Object.values(data.subs || {})
      .map(sub => sub?.identity?.personId)
      .filter(Boolean)
  );
}

async function loadSubs(env) {
  const data = await readJson(env, SUBS_KEY, { subs: {} });
  if (!data || typeof data.subs !== "object" || !data.subs) return { subs: {} };
  return data;
}
async function saveSubs(env, data) { await writeJson(env, SUBS_KEY, data); }

export function cleanPrefs(input) {
  const out = {};
  for (const c of CATS) {
    const p = input && typeof input === "object" ? input[c] : null;
    if (p && p.on === true) {
      const hour = Number.isInteger(p.hour) && p.hour >= 5 && p.hour <= 23 ? p.hour : 8;
      out[c] = { on: true, mode: p.mode === "daily" ? "daily" : "now", hour };
    } else {
      out[c] = { on: false, mode: "now", hour: 8 };
    }
  }
  return out;
}
export function hasAny(prefs) { return CATS.some(c => prefs[c] && prefs[c].on); }

export async function setSubscription(env, endpoint, prefs, identity = null) {
  const data = await loadSubs(env);
  const id = await hashEndpoint(endpoint);
  {
    const existing = data.subs[id];
    if (!existing && Object.keys(data.subs).length >= MAX_SUBS) throw new Error("TooManySubscribers");
    const pending = (existing?.pending || []).filter(m => m.cat === "broadcast" || m.cat === "aliyah" || (prefs[m.cat]?.on && prefs[m.cat].mode === "daily"));
    data.subs[id] = { endpoint, prefs, identity: identity && typeof identity === "object" ? { personId: identity.personId || null, familyId: identity.familyId || null, adminId: identity.adminId || null, googleProfileName: typeof identity.googleProfileName === "string" ? identity.googleProfileName.slice(0,160) : (existing?.identity?.googleProfileName || null) } : (existing?.identity || null), outbox: existing?.outbox || [], pending, createdAt: existing?.createdAt || Date.now(), updatedAt: Date.now() };
  }
  await saveSubs(env, data);
}

export async function getPrefs(env, endpoint) {
  const data = await loadSubs(env);
  const sub = data.subs[await hashEndpoint(endpoint)];
  if (!sub) return null;
  // The former "news" category was enabled automatically for everyone.
  // It now represents optional publications and ads, so reset that legacy default.
  if (sub.newsDefaultMigrated !== true) {
    if (sub.prefs?.news?.on === true) sub.prefs.news = { on: false, mode: "now", hour: 8 };
    sub.newsDefaultMigrated = true;
    sub.updatedAt = Date.now();
    await saveSubs(env, data);
  }
  return sub.prefs || null;
}

// Link an existing browser subscription to the authenticated account when settings are opened.
// This repairs older subscriptions that were saved before identity linking was added.
export async function linkSubscriptionIdentity(env, endpoint, identity) {
  const data = await loadSubs(env);
  const sub = data.subs[await hashEndpoint(endpoint)];
  if (!sub) return false;
  // A stored identity remains valid after Google logout. Report its presence
  // without exposing the linked person's identifiers to the browser.
  if (!identity || typeof identity !== "object") {
    return !!(sub.identity?.personId || sub.identity?.adminId);
  }
  sub.identity = {
    ...(sub.identity || {}),
    personId: identity.personId || sub.identity?.personId || null,
    familyId: identity.familyId || sub.identity?.familyId || null,
    adminId: identity.adminId || sub.identity?.adminId || null,
    googleProfileName: identity.googleProfileName || sub.identity?.googleProfileName || null
  };
  sub.updatedAt = Date.now();
  await saveSubs(env, data);
  return true;
}

export async function takeOutbox(env, endpoint) {
  const data = await loadSubs(env);
  const sub = data.subs[await hashEndpoint(endpoint)];
  if (!sub || !sub.outbox?.length) return [];
  const messages = sub.outbox.map(({ cat, title, body, url, actions, data }) => ({ cat, title, body, url, ...(Array.isArray(actions) ? { actions } : {}), ...(data && typeof data === "object" ? { data } : {}) }));
  sub.outbox = [];
  await saveSubs(env, data);
  return messages;
}

async function deliver(env, data, hashes) {
  if (!hashes.length) return { accepted: [], failed: [], dead: [] };
  const accepted = [], failed = [], dead = [];
  for (let i = 0; i < hashes.length; i += 25) {
    const part = hashes.slice(i, i + 25);
    const results = await Promise.allSettled(part.map(h => ping(env, data.subs[h].endpoint)));
    results.forEach((r, k) => {
      const id = part[k];
      if (r.status === "fulfilled" && r.value >= 200 && r.value < 300) accepted.push(id);
      else {
        failed.push(id);
        if (r.status === "fulfilled" && (r.value === 404 || r.value === 410)) dead.push(id);
      }
    });
  }
  if (dead.length) {
    const fresh = await loadSubs(env);
    dead.forEach(h => { delete fresh.subs[h]; });
    await saveSubs(env, fresh);
  }
  return { accepted, failed, dead };
}

// ---------- events ----------
// During Shabbat and holidays nothing is sent: messages wait and are released when the quiet period ends.
export async function notifyEvent(env, ev) {
  try {
    if (!env.PRODUCT_IMAGES || !CATS.includes(ev.cat)) return;
    const data = await loadSubs(env);
    const now = Date.now();
    const msg = { cat: ev.cat, title: ev.title, body: ev.body, url: ev.url || "/", at: now };
    const targets = [];
    for (const [id, sub] of Object.entries(data.subs)) {
      const p = sub.prefs?.[ev.cat];
      if (!p || !p.on) continue;
      const hold = quietEndIfActive(now);
      if (p.mode === "daily" || hold) {
        const wanted = p.mode === "daily" ? nextOccurrence(p.hour, now) : now;
        const dueAt = quietEndIfActive(wanted) || wanted;
        sub.pending = (sub.pending || []).concat({ ...msg, dueAt }).slice(-20);
      } else {
        sub.outbox = (sub.outbox || []).concat(msg).slice(-MAX_OUTBOX);
        targets.push(id);
      }
    }
    await saveSubs(env, data);
    await deliver(env, data, targets);
  } catch (error) {
    console.error("Push notify failed:", error?.message || "UnknownError");
  }
}

export async function queueProduct(env, name) {
  try {
    if (!env.PRODUCT_IMAGES) return;
    const batch = await readJson(env, BATCH_KEY, {});
    const names = (batch.names || []).concat(String(name || "").slice(0, 80)).slice(-20);
    await writeJson(env, BATCH_KEY, { names, count: (batch.count || 0) + 1, lastAt: Date.now() });
  } catch (error) {
    console.error("Push queue failed:", error?.message || "UnknownError");
  }
}

async function sendProductBatch(env) {
  const batch = await readJson(env, BATCH_KEY, {});
  if (!batch.count) return;
  await writeJson(env, BATCH_KEY, {});
  const names = (batch.names || []).filter(Boolean);
  const shown = names.slice(0, 3).join(", ") + (batch.count > 3 ? " ועוד" : "");
  await notifyEvent(env, {
    cat: "products",
    title: batch.count === 1 ? "מוצר חדש בהרש-שופ" : "מוצרים חדשים בהרש-שופ",
    body: batch.count === 1 ? (names[0] || "נוסף מוצר חדש לחנות") : "נוספו " + batch.count + " מוצרים: " + shown,
    url: "/#shop-all"
  });
}

// Several products are usually saved one after another; wait for a quiet moment and send one message.
export async function delayedProductNotify(env) {
  try {
    await new Promise(resolve => setTimeout(resolve, 20000));
    const batch = await readJson(env, BATCH_KEY, {});
    if (!batch.count || Date.now() - batch.lastAt < 15000) return;
    await sendProductBatch(env);
  } catch (error) {
    console.error("Push product notify failed:", error?.message || "UnknownError");
  }
}

// Called every ~15 minutes: releases daily-digest messages whose hour has arrived. Does nothing during Shabbat or holidays.
export async function flushDue(env) {
  const out = { moved: 0, pings: 0, batch: false };
  if (quietEndIfActive(Date.now())) return { ...out, quiet: true };
  const batch = await readJson(env, BATCH_KEY, {});
  if (batch.count && Date.now() - batch.lastAt > 60000) { await sendProductBatch(env); out.batch = true; }
  const data = await loadSubs(env);
  const now = Date.now();
  const targets = [];
  let changed = false;
  for (const [id, sub] of Object.entries(data.subs)) {
    const keep = [], due = [];
    for (const m of sub.pending || []) (m.dueAt <= now ? due : keep).push(m);
    const before = (sub.outbox || []).length;
    sub.outbox = (sub.outbox || []).filter(m => now - m.at < 3 * 86400000);
    if (sub.outbox.length !== before) changed = true;
    if (due.length) {
      sub.pending = keep;
      sub.outbox = sub.outbox.concat(due.map(({ dueAt, ...m }) => m)).slice(-MAX_OUTBOX);
      targets.push(id);
      out.moved += due.length;
      changed = true;
    }
  }
  if (changed) await saveSubs(env, data);
  await deliver(env, data, targets);
  out.pings = targets.length;
  return out;
}


// Resolve a manual Push audience to unique active subscriptions. Old anonymous subscriptions remain eligible for "all".
function isoDayPlus(date, days) {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function todayInIsrael() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
export async function resolvePushTargets(env, input = {}) {
  if (!env.PRODUCT_IMAGES || !env.FAMILY_DB) throw new Error("PushStorageUnavailable");
  const selection = {
    all: input.all === true,
    admins: input.admins === true,
    men: input.men === true,
    women: input.women === true,
    birthdayWeek: input.birthdayWeek === true,
    familyIds: Array.isArray(input.familyIds) ? [...new Set(input.familyIds.filter(x => typeof x === "string" && x.length <= 128))].slice(0, 100) : [],
    personIds: Array.isArray(input.personIds) ? [...new Set(input.personIds.filter(x => typeof x === "string" && x.length <= 128))].slice(0, 300) : []
  };
  if (!selection.all && !selection.admins && !selection.men && !selection.women && !selection.birthdayWeek && !selection.familyIds.length && !selection.personIds.length) {
    throw new Error("NoAudience");
  }

  const db = env.FAMILY_DB;
  if (selection.birthdayWeek) {
    const state = await db.prepare("SELECT (SELECT MAX(updated_at) FROM person_birth_dates) AS sourceUpdatedAt,(SELECT MAX(completed_at) FROM event_generation_runs WHERE status='COMPLETED') AS generatedAt,(SELECT COUNT(*) FROM persons p JOIN person_birth_dates b ON b.person_id=p.person_id AND b.family_id=p.family_id JOIN families f ON f.family_id=p.family_id WHERE p.is_active=1 AND f.is_active=1 AND f.match_status='CONFIRMED' AND b.date_status='COMPLETE' AND b.date_origin IN ('FROM_GREGORIAN','EXPLICIT_HEBREW') AND NOT EXISTS(SELECT 1 FROM event_occurrences e WHERE e.event_key='BIRTHDAY:'||p.person_id) AND NOT EXISTS(SELECT 1 FROM event_calculation_reviews v WHERE v.event_key='BIRTHDAY:'||p.person_id)) AS missingBirthdays").first();
    const stale = state?.sourceUpdatedAt && (!state.generatedAt || Date.parse(state.generatedAt) < Date.parse(state.sourceUpdatedAt));
    const missing = Number(state?.missingBirthdays) > 0;
    if (stale || missing) {
      const running = await db.prepare("SELECT generation_id FROM event_generation_runs WHERE status='RUNNING' LIMIT 1").first();
      if (!running) {
        const { rebuildEventOccurrences } = await import("../_family/event_generation.js");
        await rebuildEventOccurrences(db);
      }
    }
  }
  const [subsData, validFamilies, explicitPeople, men, women, birthdayPeople] = await Promise.all([
    loadSubs(env),
    selection.familyIds.length
      ? db.prepare("SELECT family_id AS id FROM families WHERE is_active=1 AND match_status='CONFIRMED' AND family_id IN (" + selection.familyIds.map(() => "?").join(",") + ")").bind(...selection.familyIds).all()
      : Promise.resolve({ results: [] }),
    selection.personIds.length
      ? db.prepare("SELECT p.person_id AS id FROM persons p JOIN families f ON f.family_id=p.family_id WHERE p.is_active=1 AND f.is_active=1 AND f.match_status='CONFIRMED' AND p.person_id IN (" + selection.personIds.map(() => "?").join(",") + ")").bind(...selection.personIds).all()
      : Promise.resolve({ results: [] }),
    selection.men ? db.prepare("SELECT p.person_id AS id FROM persons p JOIN families f ON f.family_id=p.family_id WHERE p.is_active=1 AND p.gender='M' AND f.is_active=1 AND f.match_status='CONFIRMED'").all() : Promise.resolve({ results: [] }),
    selection.women ? db.prepare("SELECT p.person_id AS id FROM persons p JOIN families f ON f.family_id=p.family_id WHERE p.is_active=1 AND p.gender='F' AND f.is_active=1 AND f.match_status='CONFIRMED'").all() : Promise.resolve({ results: [] }),
    selection.birthdayWeek ? (() => {
      const today = todayInIsrael();
      return db.prepare("SELECT DISTINCT e.subject_person_id AS id FROM event_occurrences e JOIN persons p ON p.person_id=e.subject_person_id AND p.family_id=e.family_id JOIN families f ON f.family_id=e.family_id WHERE e.event_type='BIRTHDAY' AND e.calculation_status='READY' AND e.subject_person_id IS NOT NULL AND e.event_date>=? AND e.event_date<=? AND p.is_active=1 AND f.is_active=1 AND f.match_status='CONFIRMED'")
        .bind(today, isoDayPlus(today, 6)).all();
    })() : Promise.resolve({ results: [] })
  ]);

  const familySet = new Set((validFamilies.results || []).map(x => x.id));
  const activeAdmins = selection.admins ? await db.prepare("SELECT admin_id AS id FROM admin_users WHERE is_active=1").all() : { results: [] };
  const adminSet = new Set((activeAdmins.results || []).map(x => x.id));
  const personSet = new Set([
    ...(explicitPeople.results || []).map(x => x.id),
    ...(men.results || []).map(x => x.id),
    ...(women.results || []).map(x => x.id),
    ...(birthdayPeople.results || []).map(x => x.id)
  ]);

  // Some people also have an administrator account. Older Push subscriptions
  // stored only adminId, so resolve their approved family/person identity here.
  const adminMembers = (selection.familyIds.length || selection.personIds.length || selection.men || selection.women || selection.birthdayWeek)
    ? await db.prepare("SELECT a.admin_id AS adminId,u.person_id AS personId,u.family_id AS familyId FROM admin_users a JOIN user_permissions u ON lower(u.google_account_email)=lower(a.google_account_email) AND u.approval_status='APPROVED' AND u.is_active=1 JOIN families f ON f.family_id=u.family_id AND f.is_active=1 AND f.match_status='CONFIRMED' WHERE a.is_active=1 AND u.person_id IS NOT NULL").all()
    : { results: [] };
  const adminMemberMap = new Map((adminMembers.results || []).map(x => [x.adminId, { personId: x.personId, familyId: x.familyId }]));
  const matched = [];
  for (const [hash, sub] of Object.entries(subsData.subs || {})) {
    const storedIdentity = sub.identity || {};
    const linked = storedIdentity.adminId ? adminMemberMap.get(storedIdentity.adminId) : null;
    const identity = {
      ...storedIdentity,
      personId: storedIdentity.personId || linked?.personId || null,
      familyId: storedIdentity.familyId || linked?.familyId || null
    };
    const hit = selection.all ||
      (selection.admins && adminSet.has(identity.adminId)) ||
      (identity.familyId && familySet.has(identity.familyId)) ||
      (identity.personId && personSet.has(identity.personId));
    if (hit) matched.push({ hash, sub, identity });
  }
  const recipientKeys = new Set();
  for (const x of matched) recipientKeys.add(x.identity.personId ? "person:" + x.identity.personId : x.identity.adminId ? "admin:" + x.identity.adminId : "device:" + x.hash);
  const personIds = [...new Set(matched.map(x => x.identity.personId).filter(Boolean))];
  const adminIds = [...new Set(matched.map(x => x.identity.adminId).filter(Boolean))];
  const [personRows, adminRows] = await Promise.all([
    personIds.length ? db.prepare("SELECT person_id AS id,first_name AS firstName,last_name AS lastName FROM persons WHERE person_id IN (" + personIds.map(() => "?").join(",") + ")").bind(...personIds).all() : Promise.resolve({ results: [] }),
    adminIds.length ? db.prepare("SELECT admin_id AS id,google_account_email AS email FROM admin_users WHERE admin_id IN (" + adminIds.map(() => "?").join(",") + ")").bind(...adminIds).all() : Promise.resolve({ results: [] })
  ]);
  const labels = new Map();
  for (const p of personRows.results || []) labels.set("person:" + p.id, [p.firstName, p.lastName].filter(Boolean).join(" "));
  for (const a of adminRows.results || []) labels.set("admin:" + a.id, a.email);
  const recipients = [...recipientKeys].map(key => labels.get(key) || (key.startsWith("device:") ? "מנוי ללא שיוך" : "משתמש")).sort((a, b) => a.localeCompare(b, "he"));
  return { hashes: matched.map(x => x.hash), recipientCount: recipientKeys.size, deviceCount: matched.length, recipients: recipients.slice(0, 30), subsData };
}

// Admin broadcast: send one manual message to the selected audience, deduplicating devices across overlapping groups.
export async function broadcastEvent(env, body, selection = { all: true }, resolvedTarget = null) {
  const target = resolvedTarget || await resolvePushTargets(env, selection);
  const data = target.subsData || await loadSubs(env);
  const now = Date.now();
  const hold = quietEndIfActive(now);
  const msg = { cat: "broadcast", title: "הרשקופ-שול", body, url: "/", at: now };
  let queued = 0;
  for (const id of target.hashes) {
    const sub = data.subs[id];
    if (!sub) continue;
    if (hold) {
      sub.pending = (sub.pending || []).concat({ ...msg, dueAt: hold }).slice(-20);
      queued++;
    } else {
      sub.outbox = (sub.outbox || []).concat(msg).slice(-MAX_OUTBOX);
    }
  }
  await saveSubs(env, data);
  if (!hold) await deliver(env, data, target.hashes);
  return { recipients: target.recipientCount, devices: target.deviceCount, queued };
}


// ---------- Torah aliyah confirmations ----------
function aliyahConfirmationKey(week, personId) {
  return "aliyah-confirmations/" + week + "/" + personId + ".json";
}

export async function getAliyahConfirmationStatus(env, week, personId) {
  if (!env.PRODUCT_IMAGES || !/^\d{4}-\d{2}-\d{2}$/.test(week || "") || !personId) return null;
  return readJson(env, aliyahConfirmationKey(week, personId), null);
}

export async function sendAliyahConfirmation(env, { week, personId, parsha, reason, body }) {
  if (!env.PRODUCT_IMAGES || !env.FAMILY_DB) throw new Error("PushStorageUnavailable");
  const person = await env.FAMILY_DB.prepare(
    "SELECT person_id AS id FROM persons p JOIN families f ON f.family_id=p.family_id WHERE p.person_id=? AND p.is_active=1 AND f.is_active=1 AND f.match_status='CONFIRMED' LIMIT 1"
  ).bind(personId).first();
  if (!person) throw new Error("PersonNotFound");

  const data = await loadSubs(env);
  // Send a copy to the community admin and the gabbai as observers.
  // Only the person being invited receives response buttons and may answer.
  const observersResult = await env.FAMILY_DB.prepare(
    "SELECT DISTINCT u.person_id AS id FROM admin_users a JOIN user_permissions u ON lower(u.google_account_email)=lower(a.google_account_email) AND u.approval_status='APPROVED' AND u.is_active=1 AND u.person_id IS NOT NULL JOIN persons p ON p.person_id=u.person_id AND p.is_active=1 JOIN families f ON f.family_id=p.family_id AND f.is_active=1 AND f.match_status='CONFIRMED' WHERE a.is_active=1 AND lower(a.google_account_email) IN ('benyaminid@gmail.com','kapush99@gmail.com')"
  ).all();
  const observerIds = new Set((observersResult.results || []).map(row => row.id).filter(id => id && id !== personId));
  const candidateDevices = Object.entries(data.subs || {}).filter(([, sub]) => sub.identity?.personId === personId).map(([id]) => id);
  const observerDevices = Object.entries(data.subs || {}).filter(([, sub]) => observerIds.has(sub.identity?.personId)).map(([id]) => id);
  const devices = [...new Set([...candidateDevices, ...observerDevices])];
  if (!devices.length) {
    await writeJson(env, aliyahConfirmationKey(week, personId), {
      week, personId, parsha, reason, status: "FAILED",
      token: null, sentAt: new Date().toISOString(), response: null, respondedAt: null
    });
    return { devices: 0, queued: false, sent: false };
  }

  const token = b64url(crypto.getRandomValues(new Uint8Array(24)));
  const record = {
    week, personId, parsha, reason, status: "PENDING",
    token, sentAt: new Date().toISOString(), response: null, respondedAt: null
  };
  await writeJson(env, aliyahConfirmationKey(week, personId), record);

  const now = Date.now();
  const hold = quietEndIfActive(now);
  for (const id of devices) {
    const sub = data.subs[id];
    const isCandidate = sub.identity?.personId === personId;
    const message = {
      cat: "aliyah",
      title: "אימות עליה לתורה",
      body,
      url: "/aliyot.html",
      ...(isCandidate ? {
        actions: [
          { action: "aliyah-yes", title: "מעוניין בעלייה" },
          { action: "aliyah-no", title: "לא מעוניין בעלייה" }
        ],
        data: { kind: "aliyah-confirmation", week, personId, token, url: "/aliyot.html" }
      } : {}),
      at: now
    };
    if (hold) sub.pending = (sub.pending || []).concat({ ...message, dueAt: hold }).slice(-20);
    else sub.outbox = (sub.outbox || []).concat(message).slice(-5);
  }
  await saveSubs(env, data);
  if (hold) return { devices: devices.length, queued: true, sent: false };

  const delivery = await deliver(env, data, devices);
  if (delivery.failed.length) {
    const fresh = await loadSubs(env);
    for (const id of delivery.failed) {
      const sub = fresh.subs[id];
      if (sub) sub.outbox = (sub.outbox || []).filter(message => message.data?.token !== token);
    }
    await saveSubs(env, fresh);
  }
  const candidateAccepted = delivery.accepted.filter(id => candidateDevices.includes(id));
  if (!candidateAccepted.length) {
    record.status = "FAILED";
    await writeJson(env, aliyahConfirmationKey(week, personId), record);
    return { devices: delivery.accepted.length, queued: false, sent: false, observersNotified: delivery.accepted.length > 0 };
  }
  return { devices: delivery.accepted.length, queued: false, sent: true, observersNotified: delivery.accepted.some(id => observerDevices.includes(id)) };
}

export async function recordAliyahResponse(env, { endpoint, week, personId, token, response }) {
  if (!validEndpoint(endpoint) || !["YES", "NO"].includes(response)) throw new Error("InvalidResponse");
  const data = await loadSubs(env);
  const sub = data.subs[await hashEndpoint(endpoint)];
  if (!sub || sub.identity?.personId !== personId) throw new Error("SubscriptionIdentityMismatch");
  const key = aliyahConfirmationKey(week, personId);
  const record = await readJson(env, key, null);
  if (!record || !token || record.token !== token) throw new Error("ConfirmationNotFound");
  if (record.status !== "PENDING") return { status: record.status, alreadyAnswered: true };
  record.status = response;
  record.response = response;
  record.respondedAt = new Date().toISOString();
  await writeJson(env, key, record);
  return { status: response, alreadyAnswered: false };
}


// ---------- Birthday aliyah request to the gabbai ----------
function birthdayAliyahRequestKey(requestId) {
  return "birthday-aliyah-requests/" + requestId + ".json";
}
export async function sendBirthdayAliyahRequest(env, { targetPersonIds, familyId, week, eventTypes, eventNames }) {
  if (!env.PRODUCT_IMAGES || !env.FAMILY_DB) throw new Error("PushStorageUnavailable");
  const targets = new Set(targetPersonIds || []);
  if (!targets.size) throw new Error("GabbaiNotFound");
  const data = await loadSubs(env);
  const matches = Object.entries(data.subs || {}).filter(([, sub]) => targets.has(sub.identity?.personId));
  const devices = matches.map(([id]) => id);
  if (!devices.length) throw new Error("GabbaiNotSubscribed");

  const requestId = crypto.randomUUID();
  const token = b64url(crypto.getRandomValues(new Uint8Array(24)));
  const record = {
    requestId, token, targetPersonIds: [...targets], familyId, week,
    eventTypes: [...new Set((eventTypes || []).filter(x => x === "BIRTHDAY" || x === "YAHRZEIT"))],
    eventNames: {
      BIRTHDAY: [...new Set((eventNames?.BIRTHDAY || []).filter(x => typeof x === "string").map(x => x.trim().split(/\s+/)[0]).filter(Boolean))],
      YAHRZEIT: [...new Set((eventNames?.YAHRZEIT || []).filter(x => typeof x === "string").map(x => x.trim().split(/\s+/)[0]).filter(Boolean))]
    },
    status: "PENDING", sentAt: new Date().toISOString(), respondedAt: null
  };
  await writeJson(env, birthdayAliyahRequestKey(requestId), record);
  const hasBirthday = record.eventTypes.includes("BIRTHDAY");
  const hasYahrzeit = record.eventTypes.includes("YAHRZEIT");
  const joinNames = names => names.length < 2 ? (names[0] || "") : names.slice(0,-1).join(", ") + " ו" + names[names.length-1];
  const parts = [];
  if (hasBirthday && record.eventNames.BIRTHDAY.length) parts.push((record.eventNames.BIRTHDAY.length > 1 ? "ימי ההולדת של " : "יום ההולדת של ") + joinNames(record.eventNames.BIRTHDAY));
  if (hasYahrzeit && record.eventNames.YAHRZEIT.length) parts.push((record.eventNames.YAHRZEIT.length > 1 ? "האזכרות של " : "האזכרה של ") + joinNames(record.eventNames.YAHRZEIT));
  const totalEvents = record.eventNames.BIRTHDAY.length + record.eventNames.YAHRZEIT.length;
  const verb = totalEvents > 1 ? "שיחולו" : hasYahrzeit ? "שתחול" : "שיחול";
  const body = "עקב " + parts.join(" ו") + ", " + verb + " בטווח הימים בין שבת זו ויום שישי הבא. לתשומת לבכם, אין בשליחת בקשה זו התחייבות לקבלת עלייה לתורה. יש לעקוב אחר ההתראות לקבלת בקשת אימות מהגבאי.";
  const now = Date.now();
  const hold = quietEndIfActive(now);
  for (const id of devices) {
    const sub = data.subs[id];
    const message = {
      cat: "aliyah", title: "בקשת עלייה לתורה לשבת", body,
      url: "/aliyot.html",
      actions: [
        { action: "birthday-aliyah-ignore", title: "התעלם" },
        { action: "birthday-aliyah-open", title: "צפייה באפליקציה" }
      ],
      data: { kind: "birthday-aliyah-request", requestId, token, personId: [...targets][0], url: "/aliyot.html" },
      at: now
    };
    if (hold) sub.pending = (sub.pending || []).concat({ ...message, dueAt: hold }).slice(-20);
    else sub.outbox = (sub.outbox || []).concat(message).slice(-5);
  }
  await saveSubs(env, data);
  if (hold) return { devices: devices.length, queued: true, sent: false, requestId };
  const delivery = await deliver(env, data, devices);
  if (!delivery.accepted.length) {
    record.status = "FAILED";
    await writeJson(env, birthdayAliyahRequestKey(requestId), record);
    throw new Error("GabbaiPushDeliveryFailed");
  }
  return { devices: delivery.accepted.length, queued: false, sent: true, requestId };
}

export async function recordBirthdayAliyahResponse(env, { endpoint, requestId, token }) {
  if (!validEndpoint(endpoint) || !requestId || requestId.length > 100) throw new Error("InvalidResponse");
  const data = await loadSubs(env);
  const sub = data.subs[await hashEndpoint(endpoint)];
  const record = await readJson(env, birthdayAliyahRequestKey(requestId), null);
  if (!record || !token || record.token !== token) throw new Error("ConfirmationNotFound");
  if (!sub || !record.targetPersonIds?.includes(sub.identity?.personId)) throw new Error("SubscriptionIdentityMismatch");
  if (record.status !== "PENDING") return { status: record.status, alreadyAnswered: true };
  record.status = "APPROVED";
  record.respondedAt = new Date().toISOString();
  await writeJson(env, birthdayAliyahRequestKey(requestId), record);
  return { status: "APPROVED", alreadyAnswered: false };
}
