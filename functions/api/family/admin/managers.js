import{json,isAdmin,sameOrigin}from "../../../_lib/admin-auth.js";
import{principal}from "../../../_family/google_auth.js";
const EMAIL=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
async function authorize(request,env){
 const actor=await principal(request,env);
 if(actor?.type==="ADMIN")return true;
 return await isAdmin(request,env);
}
export async function onRequest({request,env}){
 if(!env.FAMILY_DB)return json({error:"מאגר המנהלים אינו זמין"},503);
 try{
  if(request.method==="GET"){
   if(!await authorize(request,env))return json({error:"נדרשת הרשאת מנהל"},401);
   const rows=await env.FAMILY_DB.prepare("SELECT google_account_email FROM admin_users WHERE is_active=1 ORDER BY lower(google_account_email)").all();
   return json({managers:(rows.results||[]).map(x=>String(x.google_account_email||"").trim().toLowerCase()).filter(Boolean)});
  }
  if(request.method==="POST"){
   if(!sameOrigin(request))return json({error:"בקשה לא מורשית"},403);
   if(!await authorize(request,env))return json({error:"נדרשת הרשאת מנהל"},401);
   let body;try{body=await request.json()}catch{return json({error:"נתונים לא תקינים"},400)}
   if(!Array.isArray(body.emails)||!body.emails.length||body.emails.length>50)return json({error:"יש להזין בין כתובת אחת ל-50 כתובות מייל"},400);
   const emails=[],seen=new Set();
   for(const value of body.emails){
    if(typeof value!=="string"||value.length>254)return json({error:"אחת מכתובות המייל אינה תקינה"},400);
    const email=value.trim().toLowerCase();
    if(!EMAIL.test(email))return json({error:"כתובת מייל לא תקינה: "+email},400);
    if(!seen.has(email)){seen.add(email);emails.push(email)}
   }
   const now=new Date().toISOString(),added=[],alreadyActive=[];
   const statements=[];
   for(const email of emails){
    const existing=await env.FAMILY_DB.prepare("SELECT admin_id,is_active FROM admin_users WHERE lower(google_account_email)=lower(?) LIMIT 1").bind(email).first();
    if(existing&&Number(existing.is_active)===1){alreadyActive.push(email);continue}
    if(existing){
     statements.push(env.FAMILY_DB.prepare("UPDATE admin_users SET is_active=1,version=version+1,updated_at=? WHERE admin_id=? AND is_active=0").bind(now,existing.admin_id));
    }else{
     statements.push(env.FAMILY_DB.prepare("INSERT INTO admin_users(admin_id,google_account_email,display_role,is_active,version,created_at,updated_at) VALUES(?,?,'ADMIN',1,1,?,?)").bind("admin-"+crypto.randomUUID(),email,now,now));
    }
    added.push(email);
   }
   if(statements.length)await env.FAMILY_DB.batch(statements);
   return json({ok:true,added,alreadyActive});
  }
  if(request.method==="DELETE"){
   if(!sameOrigin(request))return json({error:"בקשה לא מורשית"},403);
   const actor=await principal(request,env);
   if(actor?.type!=="ADMIN"&&!await isAdmin(request,env))return json({error:"נדרשת הרשאת מנהל"},401);
   let body;try{body=await request.json()}catch{return json({error:"נתונים לא תקינים"},400)}
   if(typeof body.email!=="string"||body.email.length>254)return json({error:"כתובת מייל לא תקינה"},400);
   const email=body.email.trim().toLowerCase();
   if(!EMAIL.test(email))return json({error:"כתובת מייל לא תקינה"},400);
   const target=await env.FAMILY_DB.prepare("SELECT admin_id,google_account_email FROM admin_users WHERE lower(google_account_email)=lower(?) AND is_active=1 LIMIT 1").bind(email).first();
   if(!target)return json({ok:true,removed:false});
   if(actor?.userId===target.admin_id)return json({error:"אי אפשר להסיר את חשבון המנהל שאיתו אתה מחובר"},409);
   const count=await env.FAMILY_DB.prepare("SELECT COUNT(*) AS total FROM admin_users WHERE is_active=1").first();
   if(Number(count?.total||0)<=1)return json({error:"לא ניתן להסיר את המנהל הפעיל האחרון"},409);
   const now=new Date().toISOString();
   await env.FAMILY_DB.prepare("UPDATE admin_users SET is_active=0,version=version+1,updated_at=? WHERE admin_id=? AND is_active=1").bind(now,target.admin_id).run();
   return json({ok:true,removed:true,email:String(target.google_account_email||email).toLowerCase()});
  }
  return json({error:"Method not allowed"},405);
 }catch(e){
  console.error("Managers API failed",e?.message||"Unknown");
  return json({error:"לא ניתן לעדכן את רשימת המנהלים"},503);
 }
}