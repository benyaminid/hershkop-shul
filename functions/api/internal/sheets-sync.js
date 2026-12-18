import{json}from "../../_lib/admin-auth.js";

const enc=new TextEncoder();
const SECTIONS=["donations","pledges","standingOrders","calculations"];
function hex(bytes){return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("")}
function b64url(bytes){let s="";for(const b of new Uint8Array(bytes))s+=String.fromCharCode(b);return btoa(s).replace(/\\+/g,"-").replace(/\\//g,"_").replace(/=+$/g,"")}
async function sha256(value){return hex(await crypto.subtle.digest("SHA-256",enc.encode(value)))}
async function hmac(secret,message){const key=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);return b64url(await crypto.subtle.sign("HMAC",key,enc.encode(message)))}
function equal(a,b){if(typeof a!=="string"||typeof b!=="string"||a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0}
function chunks(rows,maxBytes=48000){
  const result=[];let current=[],size=2;
  for(const row of rows){
    const text=JSON.stringify(row),added=enc.encode(text).length+(current.length?1:0);
    if(current.length&&size+added>maxBytes){result.push(current);current=[];size=2}
    current.push(row);size+=added;
  }
  if(current.length||!result.length)result.push(current);
  return result;
}
export async function onRequest({request,env}){
  if(request.method!=="POST")return json({error:"Method not allowed"},405);
  if(!env.FAMILY_DB||!env.SHEETS_SYNC_HMAC_SECRET)return json({error:"Sync not configured"},503);
  try{
    const timestamp=request.headers.get("x-sheets-timestamp")||"";
    const nonce=request.headers.get("x-sheets-nonce")||"";
    const suppliedHash=request.headers.get("x-sheets-content-sha256")||"";
    const suppliedSignature=request.headers.get("x-sheets-signature")||"";
    if(!/^\\d{10}$/.test(timestamp)||!/^[A-Za-z0-9_-]{16,80}$/.test(nonce)||!/^[a-f0-9]{64}$/.test(suppliedHash)||!suppliedSignature)return json({error:"Invalid signature headers"},401);
    if(Math.abs(Math.floor(Date.now()/1000)-Number(timestamp))>300)return json({error:"Expired sync request"},401);
    const body=await request.text();
    if(enc.encode(body).length>5*1024*1024)return json({error:"Sync payload too large"},413);
    const actualHash=await sha256(body);
    if(!equal(actualHash,suppliedHash))return json({error:"Payload hash mismatch"},401);
    const expected=await hmac(env.SHEETS_SYNC_HMAC_SECRET,timestamp+"."+nonce+"."+actualHash);
    if(!equal(expected,suppliedSignature))return json({error:"Invalid signature"},401);
    const payload=JSON.parse(body);
    if(!payload||SECTIONS.some(section=>!Array.isArray(payload[section])))return json({error:"Incomplete Sheets payload"},400);
    if(SECTIONS.some(section=>payload[section].length>20000))return json({error:"Too many rows"},413);

    const now=new Date().toISOString();
    const nonceRow=await env.FAMILY_DB.prepare(
      "INSERT INTO sync_nonces(nonce,created_at,expires_at) VALUES(?,?,?) ON CONFLICT(nonce) DO NOTHING RETURNING nonce"
    ).bind(nonce,now,new Date(Date.now()+10*60*1000).toISOString()).first();
    if(!nonceRow)return json({error:"Sync request already used"},409);

    const previous=await env.FAMILY_DB.prepare("SELECT snapshot_id FROM donations_sheet_sync_state WHERE state_key='active'").first();
    const snapshotId=crypto.randomUUID();
    const rowCounts=Object.fromEntries(SECTIONS.map(section=>[section,payload[section].length]));
    const statements=[];
    for(const section of SECTIONS){
      const pieces=chunks(payload[section]);
      for(let i=0;i<pieces.length;i++){
        statements.push(env.FAMILY_DB.prepare(
          "INSERT INTO donations_sheet_snapshot_chunks(snapshot_id,section,chunk_index,payload_json) VALUES(?,?,?,?)"
        ).bind(snapshotId,section,i,JSON.stringify(pieces[i])));
      }
    }
    statements.push(env.FAMILY_DB.prepare(
      "INSERT INTO donations_sheet_sync_state(state_key,snapshot_id,source_generated_at,synced_at,row_counts_json,payload_sha256) VALUES('active',?,?,?,?,?) ON CONFLICT(state_key) DO UPDATE SET snapshot_id=excluded.snapshot_id,source_generated_at=excluded.source_generated_at,synced_at=excluded.synced_at,row_counts_json=excluded.row_counts_json,payload_sha256=excluded.payload_sha256"
    ).bind(snapshotId,String(payload.generatedAt||""),now,JSON.stringify(rowCounts),actualHash));
    if(previous?.snapshot_id)statements.push(env.FAMILY_DB.prepare("DELETE FROM donations_sheet_snapshot_chunks WHERE snapshot_id=?").bind(previous.snapshot_id));
    statements.push(env.FAMILY_DB.prepare("DELETE FROM sync_nonces WHERE expires_at<?").bind(now));
    await env.FAMILY_DB.batch(statements);
    return json({ok:true,snapshotId,syncedAt:now,generatedAt:payload.generatedAt||null,rowCounts});
  }catch(error){
    console.error("Donations Sheets sync failed",String(error?.message||error).slice(0,180));
    return json({error:"Donations sync failed"},500);
  }
}
