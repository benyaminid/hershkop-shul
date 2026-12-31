import { json, sameOrigin, isAdmin } from "../../_lib/admin-auth.js";
const CONFIG_KEY="shabbat-screen-config.json";
const MAX_IMAGE=10*1024*1024,MAX_PDF=20*1024*1024;
const IMAGE_TYPES={"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif"};
export async function onRequest({request,env}){
 if(!(await isAdmin(request,env)))return json({error:"נדרשת התחברות"},401);
 if(!sameOrigin(request))return json({error:"Request rejected"},403);
 if(!env.PRODUCT_IMAGES)return json({error:"אחסון הקבצים אינו זמין"},503);
 try{
  const object=await env.PRODUCT_IMAGES.get(CONFIG_KEY);
  if(!object)return json({error:"הגדרות המסך טרם נוצרו"},404);
  const config=JSON.parse(await object.text());
  const url=new URL(request.url),slot=url.searchParams.get("slot")==="default"?"defaultMedia":"media";
  if(request.method==="POST"){
   const form=await request.formData(),file=form.get("file");
   if(!file||typeof file.arrayBuffer!=="function")return json({error:"לא נבחר קובץ"},400);
   const pdf=file.type==="application/pdf"||/\.pdf$/i.test(file.name||"");
   if(pdf)return json({error:"תמונת ברירת מחדל חייבת להיות קובץ תמונה ולא PDF"},415);
   const ext=IMAGE_TYPES[file.type];
   if(!ext)return json({error:"אפשר להעלות JPG, PNG, WEBP או GIF בלבד"},415);
   if(file.size<=0||file.size>MAX_IMAGE)return json({error:"תמונה מוגבלת ל-10MB"},413);
   const key=crypto.randomUUID()+"."+ext;
   await env.PRODUCT_IMAGES.put(key,file.stream(),{httpMetadata:{contentType:file.type,cacheControl:"public, max-age=31536000, immutable"}});
   const media={url:"/api/images/"+key,type:file.type,name:String(file.name||"").slice(0,180),uploadedAt:Date.now()};
   const previous=config[slot];
   if(previous?.url){const oldKey=previous.url.split("/").pop();if(/^[a-f0-9-]{36}\.(jpg|png|webp|gif|pdf)$/.test(oldKey))await env.PRODUCT_IMAGES.delete(oldKey)}
   config[slot]=media;config.updatedAt=Date.now();
   await env.PRODUCT_IMAGES.put(CONFIG_KEY,JSON.stringify(config),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}});
   return json({success:true,media,slot});
  }
  if(request.method==="DELETE"){
   const previous=config[slot];
   if(previous?.url){const oldKey=previous.url.split("/").pop();if(/^[a-f0-9-]{36}\.(jpg|png|webp|gif|pdf)$/.test(oldKey))await env.PRODUCT_IMAGES.delete(oldKey)}
   config[slot]=null;config.updatedAt=Date.now();
   await env.PRODUCT_IMAGES.put(CONFIG_KEY,JSON.stringify(config),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}});
   return json({success:true,slot});
  }
  return json({error:"Method not allowed"},405);
 }catch(error){console.error("Screen media operation failed:",error?.message||"UnknownError");return json({error:"לא ניתן לשמור או להסיר את הקובץ"},502)}
}