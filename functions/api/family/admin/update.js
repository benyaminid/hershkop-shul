import{json,sameOrigin}from "../../../_lib/admin-auth.js";
import{principal,sessionIdFor}from "../../../_family/google_auth.js";
import{writeFamilyBatch}from "../../../_family/d1_writer.js";
import{rebuildEventOccurrences}from "../../../_family/event_generation.js";
const TABLES=new Set(["families","persons","person_birth_dates","deceased_parents","parent_child_links","source_mappings","user_permissions"]);
const EMAIL=/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/;
export async function onRequest(context){
 const{request,env}=context;
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 if(!sameOrigin(request))return json({error:"בקשה לא מורשית"},403);
 const actor=await principal(request,env);
 if(!actor)return json({error:"נדרשת התחברות"},401);
 if(actor.type!=="ADMIN")return json({error:"אין הרשאה"},403);
 let body;try{body=await request.json()}catch{return json({error:"נתונים לא תקינים"},400)}
 if(typeof body.familyId!=="string"||!Array.isArray(body.operations)||body.operations.length<1||body.operations.length>100)return json({error:"נתוני העדכון אינם תקינים"},400);
 try{
  const family=await env.FAMILY_DB.prepare("SELECT family_id FROM families WHERE family_id=? AND is_active=1").bind(body.familyId).first();
  if(!family)return json({error:"המשפחה אינה פעילה"},404);
  const deactivatingPeople=new Set(body.operations.filter(op=>op?.table==="persons"&&op.action==="UPDATE"&&Number(op.payload?.is_active)===0).map(op=>op.payload.person_id));
  for(const op of body.operations){
   if(!op||!TABLES.has(op.table)||!["UPDATE","INSERT"].includes(op.action)||!op.payload||op.payload.family_id!==body.familyId)return json({error:"נמצאו נתוני עדכון לא תקינים"},400);
   const p=op.payload;
   if(op.table==="families"&&(op.action!=="UPDATE"||p.family_id!==body.familyId||!["CONFIRMED","NEEDS_REVIEW","REJECTED"].includes(p.match_status||"CONFIRMED")||(p.family_name!==undefined&&(!String(p.family_name).trim()||String(p.family_name).length>150))))return json({error:"פרטי המשפחה אינם תקינים"},400);
   if(op.table==="persons"){
    if(p.first_name!==undefined&&(!String(p.first_name).trim()||String(p.first_name).length>100))return json({error:"שם פרטי אינו תקין"},400);
    if(p.last_name!==undefined&&(!String(p.last_name).trim()||String(p.last_name).length>100))return json({error:"שם משפחה אינו תקין"},400);
    if(p.phone_number!=null&&(String(p.phone_number).length>30||!/^\\+?[0-9().\\s-]+$/.test(String(p.phone_number))||(String(p.phone_number).match(/\\d/g)||[]).length<7||(String(p.phone_number).match(/\\d/g)||[]).length>15))return json({error:"מספר טלפון אינו תקין"},400);
    if(p.gender!==undefined&&!["M","F","UNKNOWN"].includes(p.gender))return json({error:"מגדר אינו תקין"},400);
    if(p.tribal_status!==undefined){if(!["COHEN","LEVI","ISRAEL","UNKNOWN","NOT_APPLICABLE"].includes(p.tribal_status))return json({error:"מעמד אינו תקין"},400);const currentPerson=await env.FAMILY_DB.prepare("SELECT role FROM persons WHERE person_id=? AND family_id=?").bind(p.person_id,body.familyId).first();if(currentPerson?.role==="CHILD"||p.role==="CHILD")return json({error:"מעמד הילד נגזר מראש המשפחה ואינו ניתן לעריכה בנפרד"},400);}
    if(p.publish_birthday!==undefined&&![0,1].includes(Number(p.publish_birthday)))return json({error:"הגדרת פרסום יום הולדת אינה תקינה"},400);
   }
   if(op.table==="person_birth_dates"||op.table==="deceased_parents"){
    const birth=op.table==="person_birth_dates",date=p[birth?"birth_gregorian_date":"death_gregorian_date"];
    if(date&&!/^\\d{4}-\\d{2}-\\d{2}$/.test(date))return json({error:"תאריך לועזי אינו תקין"},400);
    const month=p[birth?"birth_hebrew_month":"death_hebrew_month"];
    if(month!=null&&!["NISSAN","IYYAR","SIVAN","TAMUZ","AV","ELUL","TISHREI","CHESHVAN","KISLEV","TEVET","SHEVAT","ADAR","ADAR_I","ADAR_II","AMBIGUOUS_ADAR"].includes(month))return json({error:"חודש עברי אינו תקין"},400);
    const sunset=p[birth?"born_after_sunset":"death_after_sunset"];
    if(sunset!==undefined&&!["YES","NO","UNKNOWN"].includes(sunset))return json({error:"הגדרת אחרי שקיעה אינה תקינה"},400);
    const status=p.date_status;if(status!==undefined&&!["COMPLETE","PARTIAL","NEEDS_REVIEW"].includes(status))return json({error:"סטטוס תאריך אינו תקין"},400);
   }
   if(op.table==="deceased_parents"&&p.parent_role!==undefined&&!["FATHER","MOTHER"].includes(p.parent_role))return json({error:"תפקיד הורה אינו תקין"},400);
   if(op.table==="parent_child_links"&&p.relation_type!==undefined&&!["BIOLOGICAL","GUARDIANSHIP","OTHER"].includes(p.relation_type))return json({error:"סוג קשר אינו תקין"},400);
   if(op.table==="source_mappings"){
    if(p.mapping_approval_status!==undefined&&!["PENDING_REVIEW","APPROVED","REJECTED"].includes(p.mapping_approval_status))return json({error:"סטטוס אישור מקור אינו תקין"},400);
    if(p.match_status!==undefined&&!["CONFIRMED","NEEDS_REVIEW","REJECTED"].includes(p.match_status))return json({error:"סטטוס התאמה אינו תקין"},400);
   }
   if(op.table==="user_permissions"){
    const current=await env.FAMILY_DB.prepare("SELECT u.person_id,p.role,p.is_active AS personActive FROM user_permissions u LEFT JOIN persons p ON p.person_id=u.person_id AND p.family_id=u.family_id WHERE u.permission_id=? AND u.family_id=?").bind(p.permission_id,body.familyId).first();
    if(current&&((current.personActive!==null&&Number(current.personActive)===0)||deactivatingPeople.has(current.person_id))){p.is_active=0;p.approval_status="REVOKED";p.can_manage_family=0;p.google_account_email=null;}
    else if(current&&["HEAD","SPOUSE"].includes(current.role)&&Number(p.is_active)===1&&p.approval_status==="APPROVED"){p.can_manage_family=1;}
    for(const key of ["contact_email","google_account_email"])if(p[key]&&(!EMAIL.test(String(p[key]))||String(p[key]).length>254))return json({error:"כתובת אימייל אינה תקינה"},400);
    if(p.approval_status!==undefined&&!["PENDING_ADMIN","APPROVED","REVOKED"].includes(p.approval_status))return json({error:"סטטוס הרשאה אינו תקין"},400);
    for(const key of ["can_manage_family","is_active"])if(p[key]!==undefined&&![0,1].includes(Number(p[key])))return json({error:"הגדרת הרשאה אינה תקינה"},400);
   }
  }
  const result=await writeFamilyBatch({db:env.FAMILY_DB,sessionId:await sessionIdFor(request),input:{batch_id:crypto.randomUUID(),idempotency_key:crypto.randomUUID(),source_sheet:"FAMILY_ADMIN_EDIT",change_source:"ADMIN",operations:body.operations}});
  context.waitUntil?.(rebuildEventOccurrences(env.FAMILY_DB).catch(e=>console.error("Background family event refresh failed",e?.status||e?.message||"Unknown")));
  return json({ok:true,batchId:result.batch_id,changedFields:result.changed_fields});
 }catch(e){
  console.error("Family admin data update failed",e?.code||e?.message||"Unknown");
  return json({error:e?.code==="STALE_VERSION_CONFLICT"?"הנתונים השתנו מאז הטעינה. רענן ונסה שוב.":e?.code==="CONFLICT"?"העדכון מתנגש בנתון קיים. בדוק כתובות אימייל כפולות.":"לא ניתן לשמור את פרטי המשפחה"},e?.status||503);
 }
}