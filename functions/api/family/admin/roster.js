import{json}from "../../../_lib/admin-auth.js";
import{principal}from "../../../_family/google_auth.js";
export async function onRequest({request,env}){
 if(request.method!=="GET")return json({error:"Method not allowed"},405);
 const p=await principal(request,env);if(!p)return json({error:"נדרשת התחברות"},401);if(p.type!=="ADMIN")return json({error:"אין הרשאה"},403);
 try{
  const [families,people,permissions,mappings]=await Promise.all([
   env.FAMILY_DB.prepare("SELECT family_id AS id,family_name AS name,match_status AS matchStatus,is_active AS active,version FROM families WHERE is_active=1 ORDER BY family_name").all(),
   env.FAMILY_DB.prepare("SELECT person_id AS id,family_id AS familyId,role,child_index AS childIndex,first_name AS firstName,last_name AS lastName,nickname,phone_number AS phoneNumber,gender,CASE WHEN role='CHILD' AND gender='M' THEN (SELECT h.tribal_status FROM persons h WHERE h.family_id=persons.family_id AND h.role='HEAD' AND h.is_active=1 LIMIT 1) ELSE tribal_status END AS tribalStatus,version FROM persons WHERE is_active=1 ORDER BY family_id,CASE role WHEN 'HEAD' THEN 0 WHEN 'SPOUSE' THEN 1 ELSE 2 END,child_index").all(),
   env.FAMILY_DB.prepare("SELECT permission_id AS id,family_id AS familyId,person_id AS personId,contact_email AS contactEmail,google_account_email AS googleEmail,approval_status AS approvalStatus,can_manage_family AS canManageFamily,is_active AS active,version FROM user_permissions ORDER BY family_id,contact_email").all(),
   env.FAMILY_DB.prepare("SELECT mapping_id AS id,family_id AS familyId,source_anchor_key AS sourceAnchor,source_row_number AS sourceRow,mapping_approval_status AS approvalStatus,match_status AS matchStatus,version FROM source_mappings ORDER BY family_id,source_row_number").all()
  ]);
  const peopleBy=new Map(),permissionsBy=new Map(),mappingsBy=new Map();
  for(const x of people.results||[]){if(!peopleBy.has(x.familyId))peopleBy.set(x.familyId,[]);peopleBy.get(x.familyId).push(x)}
  for(const x of permissions.results||[]){if(!permissionsBy.has(x.familyId))permissionsBy.set(x.familyId,[]);permissionsBy.get(x.familyId).push(x)}
  for(const x of mappings.results||[]){if(!mappingsBy.has(x.familyId))mappingsBy.set(x.familyId,[]);mappingsBy.get(x.familyId).push(x)}
  return json({families:(families.results||[]).map(f=>({...f,people:peopleBy.get(f.id)||[],permissions:permissionsBy.get(f.id)||[],mappings:mappingsBy.get(f.id)||[]}))});
 }catch(e){console.error("Family roster review failed",e?.message||"Unknown");return json({error:"לא ניתן לטעון את רשימת המשפחות"},503)}
}