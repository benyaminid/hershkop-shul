import{json,sameOrigin}from "../../../_lib/admin-auth.js";
import{principal,sessionIdFor}from "../../../_family/google_auth.js";
import{writeFamilyBatch}from "../../../_family/d1_writer.js";
const EMAIL=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export async function onRequest({request,env}){
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 if(!sameOrigin(request))return json({error:"בקשה לא מורשית"},403);
 const actor=await principal(request,env);if(!actor)return json({error:"נדרשת התחברות"},401);if(actor.type!=="ADMIN")return json({error:"אין הרשאה"},403);
 let b;try{b=await request.json()}catch{return json({error:"נתונים לא תקינים"},400)}
 const firstName=String(b.firstName||"").trim(),lastName=String(b.lastName||"").trim(),email=String(b.email||"").trim().toLowerCase(),phoneNumber=String(b.phoneNumber||"").trim();
 if(!firstName||firstName.length>100||!lastName||lastName.length>100||email.length>254||!EMAIL.test(email)||phoneNumber.length>30||!/^[+0-9().\\s-]+$/.test(phoneNumber)||(phoneNumber.match(/\\d/g)||[]).length<7||(phoneNumber.match(/\\d/g)||[]).length>15)return json({error:"יש להזין שם פרטי, שם משפחה, אימייל ומספר טלפון תקינים"},400);
 try{
  const existing=await env.FAMILY_DB.prepare("SELECT permission_id FROM user_permissions WHERE lower(google_account_email)=lower(?) AND approval_status='APPROVED' AND is_active=1 LIMIT 1").bind(email).first();
  if(existing)return json({error:"כתובת האימייל כבר משויכת למשפחה אחרת"},409);
  const familyId=crypto.randomUUID(),personId=crypto.randomUUID(),permissionId=crypto.randomUUID();
  const operations=[
   {table:"families",action:"INSERT",payload:{family_id:familyId,family_name:lastName,match_status:"CONFIRMED",source_timestamp:null,is_active:1}},
   {table:"persons",action:"INSERT",payload:{person_id:personId,family_id:familyId,role:"HEAD",child_index:null,first_name:firstName,last_name:lastName,nickname:null,phone_number:phoneNumber,gender:"UNKNOWN",tribal_status:"UNKNOWN",publish_birthday:0,is_active:1}},
   {table:"user_permissions",action:"INSERT",payload:{permission_id:permissionId,family_id:familyId,person_id:personId,contact_email:email,google_account_email:email,approval_status:"APPROVED",can_manage_family:1,is_active:1}}
  ];
  const result=await writeFamilyBatch({db:env.FAMILY_DB,sessionId:await sessionIdFor(request),input:{batch_id:crypto.randomUUID(),idempotency_key:crypto.randomUUID(),source_sheet:"ADMIN_FAMILY_CREATE",change_source:"ADMIN",operations}});
  return json({ok:true,familyId,personId,permissionId,batchId:result.batch_id});
 }catch(e){
  console.error("Family creation failed",e?.code||e?.message||"Unknown");
  const status=e?.status||503;
  return json({error:e?.code==="CONFLICT"?"כתובת האימייל כבר משויכת למשפחה אחרת":e?.code==="DUPLICATE_PRIMARY_KEY"?"נוצרה התנגשות במזהה. נסה שוב.":"לא ניתן ליצור את המשפחה"},status);
 }
}