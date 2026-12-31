import{json}from "../../_lib/admin-auth.js";
import{principal}from "../../_family/google_auth.js";
function iso(d){return d.toISOString().slice(0,10)}
function addDays(s,n){const d=new Date(s+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+n);return iso(d)}
function todayIsrael(){const p=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jerusalem",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date()).map(x=>[x.type,x.value]));return p.year+"-"+p.month+"-"+p.day}
function parseParshiot(payload,start,end){
 const seen=new Map();
 for(const item of payload.items||[]){
  if(!item.date||item.date<start||item.date>end)continue;
  const isParsha=item.category==="parashat"||String(item.title||"").startsWith("פרשת ")||String(item.title||"").startsWith("Parashat ");
  if(!isParsha||new Date(item.date+"T00:00:00Z").getUTCDay()!==6)continue;
  const rawLabel=String(item.hebrew||item.title||"").replace(/[\u0591-\u05C7]/g,"").trim();
  const label=rawLabel.replace(/^(?:פרשת|Parashat)\s*/,"").trim();
  if(label&&!seen.has(label))seen.set(label,{date:item.date,label});
 }
 return [...seen.values()].sort((a,b)=>a.date.localeCompare(b.date));
}
export async function onRequest({request,env}){
 if(request.method!=="GET")return json({error:"Method not allowed"},405);
 if(!await principal(request,env))return json({error:"נדרשת התחברות Google"},401);
 const start=todayIsrael(),end=addDays(start,400);
 const params=new URLSearchParams({v:"1",cfg:"json",start,end,s:"on",i:"on",lg:"he-x-NoNikud",leyning:"off"});
 const upstreamUrl="https://www.hebcal.com/hebcal?"+params.toString();
 const cacheKey=new Request(new URL("/__internal-cache/birthday-parshiot?start="+start+"&end="+end,request.url).toString(),{method:"GET"});
 const cache=typeof caches!=="undefined"?caches.default:null;
 let cached=null;
 try{if(cache){const hit=await cache.match(cacheKey);if(hit)cached=await hit.json()}}catch(e){console.warn("Birthday parsha cache read failed",e?.message||"Unknown")}
 let lastError=null;
 for(let attempt=0;attempt<2;attempt++){
  try{
   const response=await fetch(upstreamUrl,{headers:{"Accept":"application/json"},signal:AbortSignal.timeout(10000)});
   if(!response.ok)throw new Error("HEBCAL_HTTP_"+response.status);
   const payload=await response.json();
   const parshiot=parseParshiot(payload,start,end);
   if(!parshiot.length)throw new Error("HEBCAL_PARSHIOT_EMPTY");
   if(cache){try{await cache.put(cacheKey,new Response(JSON.stringify({parshiot}),{headers:{"Content-Type":"application/json","Cache-Control":"public, max-age=31536000"}}))}catch(e){console.warn("Birthday parsha cache write failed",e?.message||"Unknown")}}
   return json({parshiot});
  }catch(e){
   lastError=e;
   if(attempt===0)await new Promise(resolve=>setTimeout(resolve,350));
  }
 }
 if(cached?.parshiot?.length){
  console.warn("Birthday parsha options served from stale cache",lastError?.message||"Unknown");
  return json({parshiot:cached.parshiot,stale:true});
 }
 console.error("Birthday parsha options failed",lastError?.message||"Unknown");
 return json({error:"לא ניתן לטעון את פרשות השבוע כרגע. נסה שוב בעוד כמה דקות."},503);
}