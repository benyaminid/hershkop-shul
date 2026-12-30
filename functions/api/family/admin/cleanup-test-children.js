import{json,sameOrigin}from "../../../_lib/admin-auth.js";
import{principal}from "../../../_family/google_auth.js";

const TARGETS=[
 {personId:"f7a4c9d2-6e31-4b85-9c20-7a6d3e8f1b42",familyId:"ad876da2-8271-41f7-89f4-23a0af5ad99a"},
 {personId:"e6b5a2c1-9d73-4f80-a621-3c8d5e7f9012",familyId:"ad876da2-8271-41f7-89f4-23a0af5ad99a"}
];

export async function onRequest({request,env}){
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 if(!sameOrigin(request))return json({error:"בקשה לא מורשית"},403);
 const actor=await principal(request,env);
 if(actor?.type!=="ADMIN")return json({error:"נדרשת הרשאת מנהל אתר"},403);
 if(!env.FAMILY_DB)return json({error:"מאגר המשפחות אינו זמין"},503);
 let body;try{body=await request.json()}catch{return json({error:"נתונים לא תקינים"},400)}
 if(body?.confirm!=="DELETE_THE_TWO_TEST_CHILDREN")return json({error:"אישור מחיקה חסר"},400);

 try{
  for(const target of TARGETS){
   const person=await env.FAMILY_DB.prepare("SELECT person_id,role,is_active FROM persons WHERE person_id=? AND family_id=?").bind(target.personId,target.familyId).first();
   if(!person||person.role!=="CHILD"||Number(person.is_active)!==0)return json({error:"הרשומה אינה תואמת לרשומת בדיקה לא פעילה; המחיקה בוטלה"},409);
   const refs=await env.FAMILY_DB.prepare(`
    SELECT
     (SELECT COUNT(*) FROM parent_child_links WHERE person_id=?) AS links,
     (SELECT COUNT(*) FROM user_permissions WHERE person_id=?) AS permissions,
     (SELECT COUNT(*) FROM source_mappings WHERE person_id=?) AS mappings,
     (SELECT COUNT(*) FROM event_occurrences WHERE subject_person_id=? OR head_person_id=?) AS occurrences,
     (SELECT COUNT(*) FROM event_occurrences_stage WHERE subject_person_id=? OR head_person_id=?) AS staged
   `).bind(target.personId,target.personId,target.personId,target.personId,target.personId,target.personId,target.personId).first();
   if(Object.values(refs||{}).some(value=>Number(value)>0))return json({error:"נמצאו הפניות פעילות או היסטוריות לרשומת בדיקה; המחיקה בוטלה לשמירה על שלמות הנתונים"},409);
  }

  const statements=[];
  for(const target of TARGETS){
   statements.push(env.FAMILY_DB.prepare("DELETE FROM person_birth_dates WHERE person_id=? AND family_id=?").bind(target.personId,target.familyId));
   statements.push(env.FAMILY_DB.prepare("DELETE FROM event_calculation_reviews WHERE event_key=?").bind("BIRTHDAY:"+target.personId));
   statements.push(env.FAMILY_DB.prepare("DELETE FROM event_calculation_reviews_stage WHERE event_key=?").bind("BIRTHDAY:"+target.personId));
   statements.push(env.FAMILY_DB.prepare("DELETE FROM persons WHERE person_id=? AND family_id=? AND role='CHILD' AND is_active=0").bind(target.personId,target.familyId));
  }
  const result=await env.FAMILY_DB.batch(statements);
  const remaining=await env.FAMILY_DB.prepare("SELECT COUNT(*) AS n FROM persons WHERE person_id IN (?,?)").bind(TARGETS[0].personId,TARGETS[1].personId).first();
  if(Number(remaining?.n)!==0)return json({error:"המחיקה לא הושלמה במלואה; נדרשת בדיקה נוספת"},500);
  return json({ok:true,deleted:TARGETS.length,verified:true});
 }catch(error){
  console.error("Test child cleanup failed",error?.message||"Unknown");
  return json({error:"המחיקה נכשלה ולא ניתן לאמת את השלמתה"},500);
 }
}
