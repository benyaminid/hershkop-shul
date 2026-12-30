import { quietEndIfActive } from "../functions/_lib/push.js";
const SUBS_KEY = "push-subscribers.json";
const VAPID_KEY = "push-vapid.json";
const GABBAI_PHONE_SUFFIXES = ["586796770", "525914335"];
const GABBAI_WHATSAPP_BY_SUFFIX = { "586796770": "972586796770", "525914335": "972525914335" };
const enc = new TextEncoder();
const TRIBAL_ORDER = Object.freeze({ COHEN: 0, LEVI: 1, ISRAEL: 2, UNKNOWN: 3 });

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
function isoDay(date) { return date.toISOString().slice(0, 10); }
function addDays(value, days) {
  const date = new Date(value + "T00:00:00.000Z");
  date.setUTCDate(date.getUTCDate() + days);
  return isoDay(date);
}
function hebrewNumeral(value) {
  let n = Number(value);
  const parts = [];
  for (const [amount, letter] of [[400,"ת"],[300,"ש"],[200,"ר"],[100,"ק"]]) {
    while (n >= amount) { parts.push(letter); n -= amount; }
  }
  if (n === 15) { parts.push("טו"); n = 0; }
  else if (n === 16) { parts.push("טז"); n = 0; }
  for (const [amount, letter] of [[90,"צ"],[80,"פ"],[70,"ע"],[60,"ס"],[50,"נ"],[40,"מ"],[30,"ל"],[20,"כ"],[10,"י"],[9,"ט"],[8,"ח"],[7,"ז"],[6,"ו"],[5,"ה"],[4,"ד"],[3,"ג"],[2,"ב"],[1,"א"]]) {
    if (n >= amount) { parts.push(letter); n -= amount; }
  }
  return parts.join("");
}
function markedHebrewNumeral(value) {
  return value.length === 1 ? value + "’" : value.slice(0, -1) + "״" + value.slice(-1);
}
function hebrewDateWords(value) {
  const date = new Date(value + "T12:00:00.000Z");
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US-u-ca-hebrew-nu-latn", {
    day: "numeric", month: "long", timeZone: "Asia/Jerusalem"
  }).formatToParts(date).map(part => [part.type, part.value]));
  const month = new Intl.DateTimeFormat("he-IL-u-ca-hebrew", {
    month: "long", timeZone: "Asia/Jerusalem"
  }).format(date);
  const day = hebrewNumeral(parts.day);
  return markedHebrewNumeral(day) + " " + month;
}
function hebrewDateWithWeekday(value) {
  const date = new Date(value + "T12:00:00.000Z");
  const weekday = new Intl.DateTimeFormat("he-IL", {
    weekday: "long", timeZone: "Asia/Jerusalem"
  }).format(date);
  const dayName = weekday.startsWith("יום ") ? weekday.slice(4) : weekday;
  return dayName + " " + hebrewDateWords(value);
}
function tribalLabel(value) {
  return ({ COHEN: "כהן", LEVI: "לוי", ISRAEL: "ישראל", UNKNOWN: "לא ידוע", NOT_APPLICABLE: "לא רלוונטי" })[value] || value || "לא ידוע";
}
function confirmationLabel(value) {
  return value === "YES" ? "מעוניין בעלייה" :
    value === "NO" ? "לא מעוניין בעלייה" :
    value === "PENDING" ? "ממתין להודעת אימות" : "";
}
function activeStandingOrder(value) {
  const progress = String(value ?? "").normalize("NFC").trim();
  if (/^ללא\s+הגבלה$/i.test(progress)) return true;
  const match = progress.match(/^(\d+)\s*\/\s*(\d+)$/);
  return Boolean(match && Number(match[1]) < Number(match[2]));
}
function buildRoster(events) {
  const roster = new Map();
  for (const raw of events) {
    const weekday = new Date(raw.eventDate + "T00:00:00.000Z").getUTCDay();
    const date = new Date(raw.eventDate + "T00:00:00.000Z");
    date.setUTCDate(date.getUTCDate() - (weekday === 6 ? 0 : weekday + 1));
    const shabbatDate = isoDay(date);
    const head = {
      personId: raw.head.personId,
      personName: raw.head.personName,
      tribalStatus: raw.head.tribalStatus || "UNKNOWN"
    };
    const add = (person, code) => {
      const key = shabbatDate + "|" + person.personId;
      let entry = roster.get(key);
      if (!entry) {
        entry = {
          shabbatDate, familyId: raw.familyId, familyName: raw.familyName,
          personId: person.personId, personName: person.personName,
          tribalStatus: person.tribalStatus || "UNKNOWN",
          needsReview: (person.tribalStatus || "UNKNOWN") === "UNKNOWN", reasons: []
        };
        roster.set(key, entry);
      }
      entry.reasons.push({
        code, eventType: raw.eventType, eventDate: raw.eventDate,
        hebrewDate: raw.hebrewDate || null, subjectPersonId: raw.subjectPersonId,
        subjectName: raw.subjectName
      });
    };
    if (raw.eventType === "YAHRZEIT") add(head, "HEAD_FOR_YAHRZEIT");
    else if (raw.subjectRole === "CHILD" && raw.subjectGender === "M" && Number.isInteger(raw.subject_age) && raw.subject_age >= 13) {
      add({ personId: raw.subjectPersonId, personName: raw.subjectName, tribalStatus: raw.subjectTribalStatus || "UNKNOWN" }, "SON_BIRTHDAY_FROM_13");
    } else add(head, "HEAD_FOR_FAMILY_BIRTHDAY");
  }
  return [...roster.values()].map(entry => ({
    ...entry,
    reasons: entry.reasons.sort((a,b) => a.eventDate.localeCompare(b.eventDate) || a.code.localeCompare(b.code))
  })).sort((a,b) =>
    a.shabbatDate.localeCompare(b.shabbatDate) ||
    (TRIBAL_ORDER[a.tribalStatus] ?? 9) - (TRIBAL_ORDER[b.tribalStatus] ?? 9) ||
    a.familyName.localeCompare(b.familyName, "he") ||
    a.personName.localeCompare(b.personName, "he")
  );
}
async function loadWeeklyRoster(env, shabbatDate, weekStart) {
  const end = addDays(shabbatDate, 6);
  const rowsResult = await env.FAMILY_DB.prepare(`
    SELECT e.family_id,e.family_name,e.event_type,e.event_date,e.hebrew_date,
      e.subject_role,e.subject_person_id,e.subject_name,e.subject_gender,e.subject_age,
      e.subject_tribal_status,e.head_person_id,e.head_name,e.head_tribal_status
    FROM event_occurrences e
    JOIN families f ON f.family_id=e.family_id AND f.is_active=1
    WHERE e.event_date>=? AND e.event_date<=? AND e.calculation_status='READY'
    ORDER BY e.event_date,e.family_name,e.subject_name
  `).bind(shabbatDate, end).all();
  const events = (rowsResult.results || []).map(row => ({
    familyId: row.family_id, familyName: row.family_name,
    eventType: row.event_type, eventDate: row.event_date, hebrewDate: row.hebrew_date,
    subjectRole: row.subject_role, subjectPersonId: row.subject_person_id,
    subjectName: row.subject_name, subjectGender: row.subject_gender,
    subject_age: row.subject_age, subjectTribalStatus: row.subject_tribal_status,
    head: { personId: row.head_person_id, personName: row.head_name, tribalStatus: row.head_tribal_status }
  }));
  const roster = buildRoster(events);
  const [orders, subsObject] = await Promise.all([
    env.FAMILY_DB.prepare("SELECT person_id AS personId,payment_progress AS paymentProgress FROM standing_orders WHERE person_id IS NOT NULL").all(),
    env.PRODUCT_IMAGES.get(SUBS_KEY)
  ]);
  const activePeople = new Set((orders.results || []).filter(x => activeStandingOrder(x.paymentProgress)).map(x => x.personId));
  const subs = subsObject ? JSON.parse(await subsObject.text()) : { subs: {} };
  const subscribedPeople = new Set(Object.values(subs.subs || {}).map(x => x?.identity?.personId).filter(Boolean));
  for (const entry of roster) {
    entry.isActiveCommunityMember = activePeople.has(entry.personId);
    entry.hasNotificationSubscription = subscribedPeople.has(entry.personId);
    const confirmationObject = await env.PRODUCT_IMAGES.get("aliyah-confirmations/" + weekStart + "/" + entry.personId + ".json");
    const confirmation = confirmationObject ? JSON.parse(await confirmationObject.text()) : null;
    entry.confirmation = confirmation ? { status: confirmation.status } : null;
  }
  return roster;
}
async function getParsha(shabbatDate) {
  try {
    const params = new URLSearchParams({
      v: "1", cfg: "json", start: shabbatDate, end: shabbatDate,
      s: "on", i: "on", lg: "he-x-NoNikud", leyning: "off"
    });
    const response = await fetch("https://www.hebcal.com/hebcal?" + params.toString(), { signal: AbortSignal.timeout(12000) });
    if (!response.ok) return "לא צוינה";
    const payload = await response.json();
    const item = (payload.items || []).find(x =>
      x.date === shabbatDate && (x.category === "parashat" || /^פרשת\\s/.test(x.title || "") || /^Parashat\\s/.test(x.title || ""))
    );
    return item ? String(item.hebrew || item.title).replace(/^(פרשת|Parashat)\\s*/, "").replace(/[\\u0591-\\u05C7]/g, "").trim() : "לא צוינה";
  } catch {
    return "לא צוינה";
  }
}
function makeWhatsAppText(roster, parsha, shabbatDate) {
  const lines = [
    "📜 *עליות לתורה לשבת הנוכחית*",
    "פרשת " + parsha,
    "שבת: " + hebrewDateWithWeekday(shabbatDate),
    "",
    "*רשימת העולים*"
  ];
  if (!roster.length) lines.push("לא נמצאו עולים לשבת זו.");
  roster.forEach((entry, index) => {
    lines.push(
      "━━━━━━━━━━━━━━",
      "🔹 *עולה " + (index + 1) + ": " + entry.personName + "*",
      "משפחה: " + (entry.familyName || "לא ידוע"),
      "מעמד: " + tribalLabel(entry.tribalStatus),
      "אימות: " + (confirmationLabel(entry.confirmation?.status) || "טרם נשלחה בקשת אימות"),
      "חבר קהילה פעיל: " + (entry.isActiveCommunityMember ? "כן" : "לא"),
      "מנוי להתראות: " + (entry.hasNotificationSubscription ? "כן" : "לא")
    );
    for (const reason of entry.reasons || []) {
      lines.push(
        (reason.eventType === "YAHRZEIT" ? "אזכרה" : "יום הולדת") + " של " +
        (reason.subjectName || "בן משפחה") + " · " + hebrewDateWords(reason.eventDate)
      );
    }
    if (entry.needsReview) lines.push("⚠️ נדרש בירור: מעמד כהן/לוי/ישראל אינו ידוע.");
    lines.push("");
  });
  lines.push("━━━━━━━━━━━━━━", "המידע מתייחס לעולים לשבת הנוכחית בלבד.", "הופק מאתר הרשקופ שול.");
  return lines.join("\n");
}
async function vapidAuthorization(env, endpoint) {
  const object = await env.PRODUCT_IMAGES.get(VAPID_KEY);
  if (!object) throw new Error("Push VAPID keys are missing from R2");
  const stored = JSON.parse(await object.text());
  if (!stored.publicKey || !stored.privateJwk) throw new Error("Push VAPID keys are incomplete");
  const key = await crypto.subtle.importKey("jwk", stored.privateJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const header = b64url(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64url(enc.encode(JSON.stringify({
    aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: "https://hershkop-shul.pages.dev/"
  })));
  const signature = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(header + "." + claims)));
  return "vapid t=" + header + "." + claims + "." + b64url(signature) + ", k=" + stored.publicKey;
}
async function sendPing(env, endpoint) {
  return fetch(endpoint, { method: "POST", headers: { Authorization: await vapidAuthorization(env, endpoint), TTL: "86400", Urgency: "normal" } });
}
async function runReminder(env, dateKey, options = {}) {
  const shabbatDate = options.shabbatDate || addDays(dateKey, 1);
  const weekStart = addDays(shabbatDate, -6);
  const dedupeKey = options.dedupeKey || dateKey;
  if (await env.PRODUCT_IMAGES.get("weekly-gabbai-reminder-sent/" + dedupeKey + ".json")) return { skipped: "already-sent" };
  const [personResult, object] = await Promise.all([
    env.FAMILY_DB.prepare(
      "SELECT person_id AS id, replace(replace(replace(replace(replace(phone_number,' ',''),'-',''),'(',''),')',''),'+','') AS normalizedPhone FROM persons WHERE is_active=1 AND (" +
      GABBAI_PHONE_SUFFIXES.map(() => "replace(replace(replace(replace(replace(phone_number,' ',''),'-',''),'(',''),')',''),'+','') LIKE ?").join(" OR ") + ")"
    ).bind(...GABBAI_PHONE_SUFFIXES.map(suffix => "%" + suffix)).all(),
    env.PRODUCT_IMAGES.get(SUBS_KEY)
  ]);
  const gabbaimByPersonId = new Map((personResult.results || []).filter(row => row.id).map(row => [row.id, GABBAI_WHATSAPP_BY_SUFFIX[GABBAI_PHONE_SUFFIXES.find(suffix => row.normalizedPhone.endsWith(suffix))] || GABBAI_WHATSAPP]));
  const personIds = new Set(gabbaimByPersonId.keys());
  if (!personIds.size) throw new Error("Gabbai phone numbers were not found in active community records");
  if (!object) throw new Error("Push subscribers file is missing from R2");
  const subscribers = JSON.parse(await object.text());
  if (!subscribers?.subs || typeof subscribers.subs !== "object") throw new Error("Push subscribers file has an invalid format");
  const targets = Object.entries(subscribers.subs).filter(([, sub]) => personIds.has(sub?.identity?.personId));
  if (!targets.length) throw new Error("Gabbai has no active push subscription linked to the phone number");

  const [roster, parsha] = await Promise.all([
    loadWeeklyRoster(env, shabbatDate, weekStart),
    getParsha(shabbatDate)
  ]);
  const messageText = makeWhatsAppText(roster, parsha, shabbatDate);
  const encodedWhatsAppText = encodeURIComponent(messageText);
  for (const [, sub] of targets) {
    const phone = gabbaimByPersonId.get(sub?.identity?.personId);
    const whatsappUrl = "https://wa.me/" + phone + "?text=" + encodedWhatsAppText;
    const whatsappAppUrl = "whatsapp://send?phone=" + phone + "&text=" + encodedWhatsAppText;
    const message = {
      cat: "aliyah", title: "תזכורת לגבאי",
      body: "בוקר טוב, רשימת העולים לתורה לשבת הקרובה מוכנה לצפייה ולשליחה ב-WhatsApp.",
      url: "/aliyot.html",
      actions: [{ action: "weekly-gabbai-whatsapp", title: "פתיחת WhatsApp" }],
      data: { kind: "weekly-gabbai-reminder", url: "/aliyot.html", whatsappUrl, whatsappAppUrl },
      at: Date.now()
    };
    sub.outbox = (sub.outbox || []).concat(message).slice(-5);
  }
  await env.PRODUCT_IMAGES.put(SUBS_KEY, JSON.stringify(subscribers), {
    httpMetadata: { contentType: "application/json; charset=utf-8", cacheControl: "no-store" }
  });
  const responses = await Promise.allSettled(targets.map(([, sub]) => sendPing(env, sub.endpoint)));
  const accepted = [], dead = [];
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
  await env.PRODUCT_IMAGES.put("weekly-gabbai-reminder-sent/" + dedupeKey + ".json", JSON.stringify({
    date: dateKey, dedupeKey, sentAt: new Date().toISOString(), devices: accepted.length,
    shabbatDate, rosterCount: roster.length, parsha
  }), { httpMetadata: { contentType: "application/json; charset=utf-8", cacheControl: "no-store" } });
  return { sent: accepted.length, rosterCount: roster.length, parsha };
}

async function runBirthdayGreetings(env, dateKey) {
  const sentKey = "birthday-push-sent/" + dateKey + ".json";
  if (await env.PRODUCT_IMAGES.get(sentKey)) return { skipped: "already-sent" };
  const result = await env.FAMILY_DB.prepare(`
    SELECT DISTINCT e.subject_person_id AS personId,e.family_id AS familyId,
      e.subject_name AS subjectName,e.subject_role AS role
    FROM event_occurrences e
    JOIN persons p ON p.person_id=e.subject_person_id AND p.family_id=e.family_id
    JOIN families f ON f.family_id=e.family_id
    WHERE e.event_type='BIRTHDAY' AND e.calculation_status='READY'
      AND e.event_date=? AND e.subject_person_id IS NOT NULL
      AND p.is_active=1 AND f.is_active=1 AND f.match_status='CONFIRMED'
    ORDER BY e.subject_name
  `).bind(dateKey).all();
  const birthdays=result.results||[];
  if(!birthdays.length){
    await env.PRODUCT_IMAGES.put(sentKey,JSON.stringify({date:dateKey,sentAt:new Date().toISOString(),birthdays:0,devices:0}));
    return {sent:0,birthdays:0};
  }
  const familyIds=[...new Set(birthdays.filter(x=>x.role==="CHILD").map(x=>x.familyId).filter(Boolean))];
  const parents=familyIds.length?await env.FAMILY_DB.prepare(
    "SELECT person_id AS personId,family_id AS familyId FROM persons WHERE is_active=1 AND role IN ('HEAD','SPOUSE') AND family_id IN ("+familyIds.map(()=>"?").join(",")+")"
  ).bind(...familyIds).all():{results:[]};
  const people=new Map();
  const add=id=>{if(!id)return null;if(!people.has(id))people.set(id,{self:[],children:[]});return people.get(id)};
  for(const b of birthdays){
    const name=String(b.subjectName||"בן/בת המשפחה").trim();
    const self=add(b.personId);if(self&&!self.self.includes(name))self.self.push(name);
    if(b.role==="CHILD")for(const p of parents.results||[])if(p.familyId===b.familyId){const x=add(p.personId);if(x&&!x.children.includes(name))x.children.push(name)}
  }
  const object=await env.PRODUCT_IMAGES.get(SUBS_KEY);
  if(!object)throw new Error("Push subscribers file is missing from R2");
  const subscribers=JSON.parse(await object.text());
  if(!subscribers?.subs||typeof subscribers.subs!=="object")throw new Error("Push subscribers file has an invalid format");
  const adminIds=[...new Set(Object.values(subscribers.subs).map(x=>x?.identity?.adminId).filter(Boolean))];
  const adminRows=adminIds.length?await env.FAMILY_DB.prepare(
    "SELECT a.admin_id AS adminId,u.person_id AS personId FROM admin_users a JOIN user_permissions u ON lower(u.google_account_email)=lower(a.google_account_email) AND u.approval_status='APPROVED' AND u.is_active=1 WHERE a.is_active=1 AND u.person_id IS NOT NULL AND a.admin_id IN ("+adminIds.map(()=>"?").join(",")+")"
  ).bind(...adminIds).all():{results:[]};
  const adminPeople=new Map((adminRows.results||[]).map(x=>[x.adminId,x.personId]));
  const targets=[],quietUntil=quietEndIfActive(Date.now());
  let queued=0;
  for(const [hash,sub] of Object.entries(subscribers.subs)){
    const id=sub?.identity?.personId||adminPeople.get(sub?.identity?.adminId);
    const person=id?people.get(id):null;if(!person)continue;
    const body=person.self.length&&person.children.length
      ?"יום הולדת שמח! 🎉 היום חוגגים גם לך וגם ל"+person.children.join(" ו")+"."
      :person.self.length
        ?(person.self.length===1?"מזל טוב, "+person.self[0]+"! מאחלים לך יום הולדת שמח! 🎂":"מזל טוב! מאחלים לכם יום הולדת שמח! 🎂")
        :"מזל טוב! היום יום ההולדת של "+person.children.join(" ו")+". 🎉";
    const message={
      cat:"birthday",title:"יום הולדת שמח! 🎉",body,url:"/birthdays.html",
      actions:[{action:"birthday-page",title:"צפייה בימי ההולדת"}],
      data:{kind:"birthday-greeting",url:"/birthdays.html"},at:Date.now()
    };
    if(quietUntil){sub.pending=(sub.pending||[]).concat({...message,dueAt:quietUntil}).slice(-20);queued++}
    else{sub.outbox=(sub.outbox||[]).concat(message).slice(-5);targets.push({hash,endpoint:sub.endpoint})}
  }
  if(!targets.length&&!queued){
    await env.PRODUCT_IMAGES.put(sentKey,JSON.stringify({date:dateKey,sentAt:new Date().toISOString(),birthdays:birthdays.length,devices:0}));
    return {sent:0,birthdays:birthdays.length,reason:"no-linked-subscribers"};
  }
  await env.PRODUCT_IMAGES.put(SUBS_KEY,JSON.stringify(subscribers),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}});
  if(queued){
    await env.PRODUCT_IMAGES.put(sentKey,JSON.stringify({date:dateKey,sentAt:new Date().toISOString(),birthdays:birthdays.length,queued}),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}});
    return {sent:0,queued,birthdays:birthdays.length};
  }
  const responses=await Promise.allSettled(targets.map(x=>sendPing(env,x.endpoint)));
  const accepted=[],dead=[];
  responses.forEach((r,i)=>{if(r.status==="fulfilled"&&r.value.status>=200&&r.value.status<300)accepted.push(i);else if(r.status==="fulfilled"&&[404,410].includes(r.value.status))dead.push(i)});
  if(dead.length){
    const freshObject=await env.PRODUCT_IMAGES.get(SUBS_KEY),fresh=freshObject?JSON.parse(await freshObject.text()):{subs:{}};
    for(const i of dead)delete fresh.subs[targets[i].hash];
    await env.PRODUCT_IMAGES.put(SUBS_KEY,JSON.stringify(fresh),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}});
  }
  if(!accepted.length)throw new Error("Birthday push delivery failed for all recipient devices");
  await env.PRODUCT_IMAGES.put(sentKey,JSON.stringify({date:dateKey,sentAt:new Date().toISOString(),birthdays:birthdays.length,recipientPeople:people.size,devices:accepted.length}),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}});
  return {sent:accepted.length,birthdays:birthdays.length,recipients:people.size};
}

export default {
  async scheduled(controller, env, ctx) {
    const local=ilTime(controller.scheduledTime);
    const isOneOffTest=controller.cron==="12 22 26 12 *";
    const dateKey=local.year+"-"+local.month+"-"+local.day;
    if(isOneOffTest){
      ctx.waitUntil(runReminder(env,dateKey,{shabbatDate:"2027-01-02",dedupeKey:"one-off-test-20261227-0012"}).catch(error=>{
        console.error(JSON.stringify({event:"weekly_gabbai_reminder_test_failed",date:dateKey,error:error?.message||"UnknownError"}));throw error;
      }));
      return;
    }
    if(Number(local.hour)!==8)return;
    ctx.waitUntil(runBirthdayGreetings(env,dateKey).catch(error=>{
      console.error(JSON.stringify({event:"birthday_greeting_push_failed",date:dateKey,error:error?.message||"UnknownError"}));throw error;
    }));
    if(local.weekday==="Fri")ctx.waitUntil(runReminder(env,dateKey).catch(error=>{
      console.error(JSON.stringify({event:"weekly_gabbai_reminder_failed",date:dateKey,error:error?.message||"UnknownError"}));throw error;
    }));
  },
  async fetch() { return new Response("Weekly gabbai reminder worker is active.", { status: 200 }); }
};