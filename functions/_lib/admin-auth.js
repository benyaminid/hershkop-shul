const encoder = new TextEncoder();
const COOKIE = "hershkop_admin";

function hex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}

async function signature(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(message)));
}

export function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer"
    }
  });
}

export function sameOrigin(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; }
  catch { return false; }
}

export async function createSession(secret) {
  const exp = Math.floor(Date.now() / 1000) + 8 * 60 * 60;
  const message = "hershkop-admin:" + exp;
  const sig = hex(await signature(secret, message));
  return { value: exp + "." + sig, exp };
}

export async function isAdmin(request, env) {
  if (!env.ADMIN_SESSION_SECRET) return await isGoogleAdmin(request, env);
  const cookie = request.headers.get("Cookie") || "";
  const match = cookie.split(";").map(x => x.trim()).find(x => x.startsWith(COOKIE + "="));
  if (!match) return false;
  const parts = match.slice(COOKIE.length + 1).split(".");
  if (parts.length !== 2 || !/^[0-9]+$/.test(parts[0])) return false;
  const exp = Number(parts[0]);
  if (!Number.isSafeInteger(exp) || exp <= Math.floor(Date.now() / 1000)) return false;
  const expected = hex(await signature(env.ADMIN_SESSION_SECRET, "hershkop-admin:" + exp));
  if (expected.length !== parts[1].length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ parts[1].charCodeAt(i);
  return diff === 0 || await isGoogleAdmin(request, env);
}

export function sessionCookie(value, maxAge) {
  return COOKIE + "=" + value + "; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=" + maxAge;
}

export function clearSessionCookie() {
  return COOKIE + "=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0";
}

async function isGoogleAdmin(request,env){
 try{
  if(!env.FAMILY_DB)return false;
  const prefix="hershkop_google=";
  const item=(request.headers.get("Cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith(prefix));
  if(!item)return false;
  const token=decodeURIComponent(item.slice(prefix.length));
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));
  const id=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
  const row=await env.FAMILY_DB.prepare("SELECT s.user_id FROM auth_sessions s JOIN admin_users a ON a.admin_id=s.user_id AND a.is_active=1 WHERE s.session_id=? AND s.principal_type='ADMIN' AND s.revoked_at IS NULL AND s.expires_at>?").bind(id,new Date().toISOString()).first();
  return !!row;
 }catch{return false}
}
