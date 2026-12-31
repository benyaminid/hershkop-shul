import { json } from "../../_lib/admin-auth.js";
import { notifyEvent } from "../../_lib/push.js";

const IMAGE_TYPES = new Map([["image/jpeg","jpg"],["image/png","png"],["image/webp","webp"],["image/gif","gif"]]);
const MAX_IMAGE=15*1024*1024, MAX_PDF=20*1024*1024;
const PARSHIYOT=["בראשית","נח","לך-לך","וירא","חיי-שרה","תולדות","ויצא","וישלח","וישב","מקץ","ויגש","ויחי","שמות","וארא","בא","בשלח","יתרו","משפטים","תרומה","תצוה","כי-תשא","ויקהל","פקודי","ויקרא","צו","שמיני","תזריע","מצורע","אחרי-מות","קדושים","אמור","בהר","בחוקותי","במדבר","נשא","בהעלותך","שלח","קרח","חוקת","בלק","פינחס","מטות","מסעי","דברים","ואתחנן","עקב","ראה","שופטים","כי-תצא","כי-תבוא","נצבים","וילך","האזינו","וזאת-הברכה"];
function equalSecret(a,b){if(typeof a!=="string"||typeof b!=="string"||!a||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0}
function israelDate(){const p=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jerusalem",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());const v=Object.fromEntries(p.map(x=>[x.type,x.value]));return v.year+"-"+v.month+"-"+v.day}
function cleanParsha(s){const n=String(s||"").normalize("NFKC").replace(/\.pdf$/i,"").replace(/[._]+/g," ").replace(/^.*?פרשת\s*/u,"").trim(),compact=n.replace(/[\s_-]/g,"");return PARSHIYOT.find(p=>compact.includes(p.replace(/[-\s]/g,"")))||""}
export async function onRequest({request,env,waitUntil}){
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 const supplied=request.headers.get("X-Bot-Publish-Secret");
  const authorized=(env.BOT_PUBLISH_SECRET&&equalSecret(supplied,env.BOT_PUBLISH_SECRET))||(env.ASSISTANT_API_SECRET&&equalSecret(supplied,env.ASSISTANT_API_SECRET));
  if(!authorized)return json({error:"Unauthorized"},401);
 if(!env.PRODUCT_IMAGES)return json({error:"אחסון האתר אינו זמין"},503);
 const url=new URL(request.url),kind=url.searchParams.get("kind"),filename=String(request.headers.get("X-File-Name")||"upload").replace(/[\r\n"]/g,"").slice(0,180),contentType=(request.headers.get("Content-Type")||"").split(";")[0].toLowerCase(),declared=Number(request.headers.get("Content-Length")||"0");
 if(kind==="screen"){
  const ext=IMAGE_TYPES.get(contentType);if(!ext)return json({error:"יש לשלוח תמונת JPG, PNG, WEBP או GIF"},415);
  if(declared>10*1024*1024)return json({error:"התמונה גדולה מדי"},413);
  const bytes=await request.arrayBuffer();if(!bytes.byteLength||bytes.byteLength>10*1024*1024)return json({error:"גודל התמונה אינו תקין"},413);
  const configObject=await env.PRODUCT_IMAGES.get("shabbat-screen-config.json");
  if(!configObject)return json({error:"מסך שבת עדיין לא הוגדר בממשק הניהול"},409);
  let config;try{config=JSON.parse(await configObject.text())}catch{return json({error:"הגדרות מסך שבת אינן תקינות"},502)}
  if(typeof config.key!=="string"||config.key.length<32)return json({error:"מסך שבת עדיין לא הוגדר בממשק הניהול"},409);
  const key=crypto.randomUUID()+"."+ext,src="/api/images/"+key;
  await env.PRODUCT_IMAGES.put(key,bytes,{httpMetadata:{contentType,cacheControl:"public, max-age=31536000, immutable"}});
  const previous=config.media;
  config.media={url:src,type:contentType,name:filename||"זמני שבת",uploadedAt:Date.now()};
  config.updatedAt=Date.now();
  await env.PRODUCT_IMAGES.put("shabbat-screen-config.json",JSON.stringify(config),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}});
  if(previous?.url){const oldKey=previous.url.split("/").pop();if(/^[a-f0-9-]{36}\.(jpg|png|webp|gif|pdf)$/.test(oldKey))await env.PRODUCT_IMAGES.delete(oldKey)}
  return json({success:true,kind:"screen",url:src,bytes:bytes.byteLength,enabled:config.enabled===true});
 }
 if(kind==="image"){
  const ext=IMAGE_TYPES.get(contentType);if(!ext)return json({error:"סוג התמונה אינו נתמך"},415);if(declared>MAX_IMAGE)return json({error:"התמונה גדולה מדי"},413);
  const bytes=await request.arrayBuffer();if(!bytes.byteLength||bytes.byteLength>MAX_IMAGE)return json({error:"גודל התמונה אינו תקין"},413);
  const key=crypto.randomUUID()+"."+ext,src="/api/images/"+key;await env.PRODUCT_IMAGES.put(key,bytes,{httpMetadata:{contentType,cacheControl:"public, max-age=31536000, immutable"}});
  let banners=[];try{const old=await env.PRODUCT_IMAGES.get("site-banners.json");if(old){const parsed=JSON.parse(await old.text());if(Array.isArray(parsed))banners=parsed}}catch{}
  banners.unshift({id:"telegram-"+key,type:"image",src,date:israelDate(),popup:true,popupHours:24,publishedAt:Date.now(),w:Number(request.headers.get("X-Image-Width"))||0,h:Number(request.headers.get("X-Image-Height"))||0,alt:filename.replace(/\.[^.]+$/,"").slice(0,180)});
  await env.PRODUCT_IMAGES.put("site-banners.json",JSON.stringify(banners.slice(0,100)),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}});
  if(waitUntil)waitUntil(notifyEvent(env,{cat:"news",title:"באנר חדש בהרשקופ-שול",body:"פורסם באנר חדש באתר",url:"/#updates"}));
  return json({success:true,kind:"image",url:src,bytes:bytes.byteLength});
 }
 if(kind==="pdf"){
  if(contentType!=="application/pdf")return json({error:"יש לשלוח קובץ PDF"},415);if(declared>MAX_PDF)return json({error:"קובץ העלון גדול מדי"},413);
  const bytes=await request.arrayBuffer();if(bytes.byteLength<5||bytes.byteLength>MAX_PDF||String.fromCharCode(...new Uint8Array(bytes.slice(0,5)))!=="%PDF-")return json({error:"קובץ PDF לא תקין"},400);
  const parsha=cleanParsha(request.headers.get("X-Parsha")||filename);if(!parsha)return json({error:"לא זוהתה פרשה בשם הקובץ. יש לכלול את שם הפרשה בשם הקובץ."},400);
  const key=crypto.randomUUID()+".pdf",pdfUrl="/api/images/"+key;await env.PRODUCT_IMAGES.put(key,bytes,{httpMetadata:{contentType:"application/pdf",contentDisposition:'inline; filename="weekly-bulletin.pdf"',cacheControl:"public, max-age=31536000, immutable"}});
  const bulletin={parsha,pages:[],pdfUrl,sourceName:filename,updatedAt:new Date().toISOString()};await env.PRODUCT_IMAGES.put("weekly-bulletin.json",JSON.stringify(bulletin),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}});
  if(waitUntil)waitUntil(notifyEvent(env,{cat:"bulletin",title:"עלון שבועי חדש",body:"עלון פרשת "+parsha+" פורסם באתר",url:"/#bulletin"}));
  return json({success:true,kind:"pdf",parsha,url:pdfUrl,bytes:bytes.byteLength});
 }
 return json({error:"סוג פרסום לא מוכר"},400);
}