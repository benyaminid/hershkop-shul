import{json}from "../../../_lib/admin-auth.js";
import{principal}from "../../../_family/google_auth.js";
function isActiveStandingOrder(progress){
 const value=String(progress??"").normalize("NFC").trim();
 if(/^ללא\\s+הגבלה$/i.test(value))return true;
 const match=value.match(/^(\\d+)\\s*\\/\\s*(\\d+)$/);
 return Boolean(match&&Number(match[1])<Number(match[2]));
}
export async function onRequest({request,env}){
 if(request.method!=="GET")return json({error:"Method not allowed"},405);
 const p=await principal(request,env);if(!p)return json({error:"נדרשת התחברות"},401);if(p.type!=="ADMIN")return json({error:"אין הרשאה"},403);
 try{
  const [families,people,births,permissions,mappings,deceased,links,standingOrders]=await Promise.all([
   env.FAMILY_DB.prepare("SELECT family_id AS id,family_name AS name,match_status AS matchStatus,is_active AS active,version,source_timestamp AS sourceTimestamp,updated_at AS updatedAt FROM families WHERE is_active=1 ORDER BY family_name").all(),
   env.FAMILY_DB.prepare("SELECT person_id AS id,family_id AS familyId,role,child_index AS childIndex,first_name AS firstName,last_name AS lastName,nickname,phone_number AS phoneNumber,gender,tribal_status AS tribalStatus,publish_birthday AS publishBirthday,is_active AS active,version,updated_at AS updatedAt FROM persons ORDER BY family_id,CASE role WHEN 'HEAD' THEN 0 WHEN 'SPOUSE' THEN 1 ELSE 2 END,child_index").all(),
   env.FAMILY_DB.prepare("SELECT person_id AS personId,family_id AS familyId,birth_gregorian_date AS gregorianDate,birth_hebrew_day AS hebrewDayNumber,COALESCE(birth_hebrew_day_text,CAST(birth_hebrew_day AS TEXT)) AS hebrewDay,birth_hebrew_month AS hebrewMonth,birth_hebrew_year AS hebrewYearNumber,COALESCE(birth_hebrew_year_text,CAST(birth_hebrew_year AS TEXT)) AS hebrewYear,date_origin AS dateOrigin,born_after_sunset AS afterSunset,date_status AS dateStatus,version,updated_at AS updatedAt FROM person_birth_dates").all(),
   env.FAMILY_DB.prepare("SELECT permission_id AS id,family_id AS familyId,person_id AS personId,contact_email AS contactEmail,google_account_email AS googleEmail,approval_status AS approvalStatus,can_manage_family AS canManageFamily,is_active AS active,version,created_at AS createdAt,updated_at AS updatedAt FROM user_permissions ORDER BY family_id,contact_email").all(),
   env.FAMILY_DB.prepare("SELECT mapping_id AS id,family_id AS familyId,source_sheet AS sourceSheet,source_anchor_key AS sourceAnchor,entity_scope AS entityScope,source_row_number AS sourceRow,source_column_range AS sourceColumnRange,source_timestamp AS sourceTimestamp,person_id AS personId,deceased_parent_id AS deceasedParentId,mapping_approval_status AS approvalStatus,match_status AS matchStatus,version,created_at AS createdAt,updated_at AS updatedAt FROM source_mappings ORDER BY family_id,source_row_number").all(),
   env.FAMILY_DB.prepare("SELECT deceased_parent_id AS id,family_id AS familyId,parent_role AS role,full_name AS fullName,death_gregorian_date AS gregorianDate,death_hebrew_day AS hebrewDayNumber,COALESCE(death_hebrew_day_text,CAST(death_hebrew_day AS TEXT)) AS hebrewDay,death_hebrew_month AS hebrewMonth,death_hebrew_year AS hebrewYearNumber,COALESCE(death_hebrew_year_text,CAST(death_hebrew_year AS TEXT)) AS hebrewYear,date_origin AS dateOrigin,death_after_sunset AS afterSunset,date_status AS dateStatus,version,updated_at AS updatedAt FROM deceased_parents ORDER BY family_id,parent_role").all(),
   env.FAMILY_DB.prepare("SELECT link_id AS id,family_id AS familyId,deceased_parent_id AS deceasedParentId,person_id AS personId,relation_type AS relationType,is_active AS active,version,updated_at AS updatedAt FROM parent_child_links ORDER BY family_id,deceased_parent_id").all(),
   env.FAMILY_DB.prepare("SELECT person_id AS personId,payment_progress AS paymentProgress FROM standing_orders WHERE person_id IS NOT NULL").all()
  ]);
  const grouped=(rows,key)=>{const map=new Map();for(const x of rows.results||[]){if(!map.has(x[key]))map.set(x[key],[]);map.get(x[key]).push(x)}return map};
  const peopleBy=grouped(people,"familyId"),birthBy=new Map((births.results||[]).map(x=>[x.personId,x]));
  const activeStandingOrderPersonIds=new Set((standingOrders.results||[]).filter(order=>isActiveStandingOrder(order.paymentProgress)).map(order=>order.personId));
  const permissionsBy=grouped(permissions,"familyId"),mappingsBy=grouped(mappings,"familyId"),deceasedBy=grouped(deceased,"familyId"),linksBy=grouped(links,"familyId");
  return json({families:(families.results||[]).map(f=>{const familyPeople=peopleBy.get(f.id)||[],head=familyPeople.find(person=>person.role==="HEAD"),headStatus=head?.tribalStatus||"UNKNOWN";return{...f,isActiveCommunityMember:Boolean(head&&Number(head.active)===1&&activeStandingOrderPersonIds.has(head.id)),people:familyPeople.map(person=>({...person,...(person.role==="CHILD"?{tribalStatus:person.gender==="M"?headStatus:person.gender==="F"?"NOT_APPLICABLE":"UNKNOWN"}:{}),birth:birthBy.get(person.id)||null})),permissions:permissionsBy.get(f.id)||[],mappings:mappingsBy.get(f.id)||[],deceasedParents:deceasedBy.get(f.id)||[],links:linksBy.get(f.id)||[]}})});
 }catch(e){console.error("Family roster review failed",e?.message||"Unknown");return json({error:"לא ניתן לטעון את רשימת המשפחות"},503)}
}