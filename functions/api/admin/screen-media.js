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
  if(request.method==="POST"){
   const form=await request.formData(),file=form.get("file");
   if(!file||typeof file.arrayBuffer!=="function")return json({error:"לא נבחר קובץ"},400);
   const pdf=file.type==="application/pdf"||/\.pdf$/i.test(file.name||"");
   const ext=pdf?"pdf":IMAGE_TYPES[file.type];
   if(!ext)return json({error:"אפשר להעלות JPG, PNG, WEBP, GIF או PDF בלבד"},415);
   if(file.size<=0||file.size>(pdf?MAX_PDF:MAX_IMAGE))return json({error:pdf?"קובץ PDF מוגבל ל-20MB":"תמונה מוגבלת ל-10MB"},413);
   const type=pdf?"application/pdf":file.type,key=crypto.randomUUID()+"."+ext;
   await env.PRODUCT_IMAGES.put(key,file.stream(),{httpMetadata:{contentType:type,cacheControl:"public, max-age=31536000, immutable"}});
   const media={url:"/api/images/"+key,type,name:String(file.name||"").slice(0,180)};
   if(config.media?.url){const oldKey=config.media.url.split("/").pop();if(/^[a-f0-9-]{36}\.(jpg|png|webp|gif|pdf)$/.test(oldKey))await env.PRODUCT_IMAGES.delete(oldKey)}
   config.media=media;config.updatedAt=Date.now();
   await env.PRODUCT_IMAGES.put(CONFIG_KEY,JSON.stringify(config),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}});
   return json({success:true,media});
  }
  if(request.method==="DELETE"){
   if(config.media?.url){const oldKey=config.media.url.split("/").pop();if(/^[a-f0-9-]{36}\.(jpg|png|webp|gif|pdf)$/.test(oldKey))await env.PRODUCT_IMAGES.delete(oldKey)}
   config.media=null;config.updatedAt=Date.now();
   await env.PRODUCT_IMAGES.put(CONFIG_KEY,JSON.stringify(config),{httpMetadata:{contentType:"application/json; charset=utf-8",cacheControl:"no-store"}});
   return json({success:true});
  }
  return json({error:"Method not allowed"},405);
 }catch(error){console.error("Screen media operation failed:",error?.message||"UnknownError");return json({error:"לא ניתן לשמור או להסיר את הקובץ"},502)}
}