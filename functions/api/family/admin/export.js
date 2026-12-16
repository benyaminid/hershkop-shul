import{principal}from"../../../_family/google_auth.js";
const enc=new TextEncoder();
const esc=v=>String(v??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
const roles={HEAD:"ראש בית האב",SPOUSE:"בת זוג",CHILD:"ילד/ה"};
const genders={M:"זכר",F:"נקבה",UNKNOWN:"לא צוין"};
const tribes={COHEN:"כהן",LEVI:"לוי",ISRAEL:"ישראל",UNKNOWN:"לא צוין",NOT_APPLICABLE:"לא רלוונטי"};
const months={NISSAN:"ניסן",IYYAR:"אייר",SIVAN:"סיוון",TAMUZ:"תמוז",AV:"אב",ELUL:"אלול",TISHREI:"תשרי",CHESHVAN:"חשוון",KISLEV:"כסלו",TEVET:"טבת",SHEVAT:"שבט",ADAR:"אדר",ADAR_I:"אדר א׳",ADAR_II:"אדר ב׳",AMBIGUOUS_ADAR:"אדר (לא ידוע איזה)"};
const statuses={CONFIRMED:"מאושרת",NEEDS_REVIEW:"ממתינה לבדיקה",REJECTED:"נדחתה",COMPLETE:"מלא",PARTIAL:"חלקי",PENDING_ADMIN:"ממתין לאישור מנהל",APPROVED:"מאושר",REVOKED:"בוטל",YES:"כן",NO:"לא",UNKNOWN:"לא ידוע",EXPLICIT_HEBREW:"תאריך עברי מפורש",FROM_GREGORIAN:"הומר מתאריך לועזי"};
const yn=v=>v==null?"":Number(v)===1?"כן":"לא";
function crc32(bytes){let c=0xffffffff;for(let i=0;i<bytes.length;i++){c^=bytes[i];for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0)}return(c^0xffffffff)>>>0}
function u16(v){return[v&255,(v>>>8)&255]}
function u32(v){return[v&255,(v>>>8)&255,(v>>>16)&255,(v>>>24)&255]}
function concat(parts){const n=parts.reduce((a,b)=>a+b.length,0),out=new Uint8Array(n);let p=0;for(const b of parts){out.set(b,p);p+=b.length}return out}
function zipStore(files){
 const locals=[],centrals=[];let offset=0;
 for(const file of files){
  const name=enc.encode(file.name),data=enc.encode(file.data),crc=crc32(data);
  const local=concat([new Uint8Array([0x50,0x4b,0x03,0x04,...u16(20),...u16(0x0800),...u16(0),...u16(0),...u16(0),...u32(crc),...u32(data.length),...u32(data.length),...u16(name.length),...u16(0)]),name,data]);
  locals.push(local);
  const central=concat([new Uint8Array([0x50,0x4b,0x01,0x02,...u16(20),...u16(20),...u16(0x0800),...u16(0),...u16(0),...u16(0),...u32(crc),...u32(data.length),...u32(data.length),...u16(name.length),...u16(0),...u16(0),...u16(0),...u16(0),...u32(0),...u32(offset)]),name]);
  centrals.push(central);offset+=local.length;
 }
 const cd=concat(centrals),end=new Uint8Array([0x50,0x4b,0x05,0x06,...u16(0),...u16(0),...u16(files.length),...u16(files.length),...u32(cd.length),...u32(offset),...u16(0)]);
 return concat([...locals,cd,end]);
}
function col(n){let s="";for(n++;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s}
function sheetXml(rows){
 const body=rows.map((row,ri)=>'<row r="'+(ri+1)+'">'+row.map((v,ci)=>'<c r="'+col(ci)+(ri+1)+'" t="inlineStr"><is><t xml:space="preserve">'+esc(v)+'</t></is></c>').join("")+'</row>').join("");
 return'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="18"/><sheetData>'+body+'</sheetData></worksheet>';
}
function makeXlsx(sheets){
 const sheetEntries=sheets.map((s,i)=>({name:"xl/worksheets/sheet"+(i+1)+".xml",data:sheetXml(s.rows)}));
 const types='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+sheets.map((s,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join("")+'</Types>';
 const rootRels='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';
 const workbook='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'+sheets.map((s,i)=>'<sheet name="'+esc(s.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join("")+'</sheets></workbook>';
 const rels='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+sheets.map((s,i)=>'<Relationship Id="rId'+(i+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join("")+'</Relationships>';
 return zipStore([{name:"[Content_Types].xml",data:types},{name:"_rels/.rels",data:rootRels},{name:"xl/workbook.xml",data:workbook},{name:"xl/_rels/workbook.xml.rels",data:rels},...sheetEntries]);
}
export async function onRequest({request,env}){
 if(request.method!=="GET")return new Response("Method not allowed",{status:405});
 const p=await principal(request,env);
 if(!p)return new Response("נדרשת התחברות",{status:401});
 if(p.type!=="ADMIN")return new Response("אין הרשאה",{status:403});
 if(!env.FAMILY_DB)return new Response("מסד הנתונים אינו זמין",{status:503});
 try{
  const [members,yahrzeits]=await Promise.all([
   env.FAMILY_DB.prepare(`SELECT f.family_name AS familyName,f.match_status AS familyStatus,p.role,p.child_index AS childIndex,p.first_name AS firstName,p.last_name AS lastName,p.nickname,p.gender,CASE WHEN p.role='CHILD' AND p.gender='M' THEN h.tribal_status WHEN p.role='CHILD' AND p.gender='F' THEN 'NOT_APPLICABLE' WHEN p.role='CHILD' THEN 'UNKNOWN' ELSE p.tribal_status END AS tribalStatus,p.publish_birthday AS publishBirthday,b.birth_gregorian_date AS birthGregorianDate,COALESCE(b.birth_hebrew_day_text,CAST(b.birth_hebrew_day AS TEXT)) AS birthHebrewDay,b.birth_hebrew_month AS birthHebrewMonth,COALESCE(b.birth_hebrew_year_text,CAST(b.birth_hebrew_year AS TEXT)) AS birthHebrewYear,b.born_after_sunset AS bornAfterSunset,b.date_status AS birthDateStatus,(SELECT group_concat(u.contact_email) FROM user_permissions u WHERE u.family_id=p.family_id AND (u.person_id=p.person_id OR u.person_id IS NULL)) AS contactEmails,(SELECT group_concat(u.google_account_email) FROM user_permissions u WHERE u.family_id=p.family_id AND (u.person_id=p.person_id OR u.person_id IS NULL)) AS googleEmails,(SELECT group_concat(u.approval_status) FROM user_permissions u WHERE u.family_id=p.family_id AND (u.person_id=p.person_id OR u.person_id IS NULL)) AS permissionStatuses,(SELECT MAX(u.can_manage_family) FROM user_permissions u WHERE u.family_id=p.family_id AND (u.person_id=p.person_id OR u.person_id IS NULL)) AS canManageFamily,(SELECT MAX(u.is_active) FROM user_permissions u WHERE u.family_id=p.family_id AND (u.person_id=p.person_id OR u.person_id IS NULL)) AS permissionActive FROM families f JOIN persons p ON p.family_id=f.family_id LEFT JOIN persons h ON h.family_id=f.family_id AND h.role='HEAD' AND h.is_active=1 LEFT JOIN person_birth_dates b ON b.person_id=p.person_id AND b.family_id=p.family_id WHERE f.is_active=1 AND p.is_active=1 ORDER BY f.family_name,CASE p.role WHEN 'HEAD' THEN 0 WHEN 'SPOUSE' THEN 1 ELSE 2 END,p.child_index`).all(),
   env.FAMILY_DB.prepare(`SELECT f.family_name AS familyName,d.parent_role AS parentRole,d.full_name AS fullName,d.death_gregorian_date AS deathGregorianDate,COALESCE(d.death_hebrew_day_text,CAST(d.death_hebrew_day AS TEXT)) AS deathHebrewDay,d.death_hebrew_month AS deathHebrewMonth,COALESCE(d.death_hebrew_year_text,CAST(d.death_hebrew_year AS TEXT)) AS deathHebrewYear,d.death_after_sunset AS deathAfterSunset,d.date_origin AS dateOrigin,d.date_status AS dateStatus,(SELECT group_concat(p.first_name||' '||p.last_name) FROM parent_child_links l JOIN persons p ON p.person_id=l.person_id AND p.family_id=l.family_id AND p.is_active=1 WHERE l.deceased_parent_id=d.deceased_parent_id AND l.is_active=1) AS linkedPeople FROM deceased_parents d JOIN families f ON f.family_id=d.family_id WHERE f.is_active=1 ORDER BY f.family_name,d.parent_role,d.full_name`).all()
  ]);
  const memberRows=[["שם משפחה","סטטוס משפחה","תפקיד במשפחה","מספר ילד","שם פרטי","שם משפחה של החבר","כינוי","מגדר","מעמד","תאריך לידה לועזי","יום עברי","חודש עברי","שנה עברית","נולד/ה אחרי השקיעה","סטטוס תאריך לידה","פרסום יום הולדת","כתובת קשר","חשבון Google","סטטוס הרשאה","ניהול פרטי משפחה","הרשאת התחברות פעילה"]];
  for(const x of members.results||[])memberRows.push([x.familyName,statuses[x.familyStatus]||x.familyStatus,roles[x.role]||x.role,x.childIndex??"",x.firstName,x.lastName,x.nickname,genders[x.gender]||x.gender,tribes[x.tribalStatus]||x.tribalStatus,x.birthGregorianDate,x.birthHebrewDay??"",months[x.birthHebrewMonth]||x.birthHebrewMonth,x.birthHebrewYear??"",statuses[x.bornAfterSunset]||x.bornAfterSunset,statuses[x.birthDateStatus]||x.birthDateStatus,yn(x.publishBirthday),x.contactEmails,x.googleEmails,String(x.permissionStatuses||"").split(",").map(v=>statuses[v]||v).join(", "),yn(x.canManageFamily),yn(x.permissionActive)]);
  const yRows=[["שם משפחה","תפקיד ההורה שנפטר","שם הנפטר/ת","תאריך פטירה לועזי","יום עברי","חודש עברי","שנה עברית","פטירה אחרי השקיעה","מקור תאריך","סטטוס תאריך","בני משפחה מקושרים"]];
  for(const x of yahrzeits.results||[])yRows.push([x.familyName,x.parentRole==="FATHER"?"אב":"אם",x.fullName,x.deathGregorianDate,x.deathHebrewDay??"",months[x.deathHebrewMonth]||x.deathHebrewMonth,x.deathHebrewYear??"",statuses[x.deathAfterSunset]||x.deathAfterSunset,statuses[x.dateOrigin]||x.dateOrigin,statuses[x.dateStatus]||x.dateStatus,x.linkedPeople]);
  const bytes=makeXlsx([{name:"חברי קהילה",rows:memberRows},{name:"אזכרות",rows:yRows}]);
  const date=new Date().toISOString().slice(0,10),filename="hershkop-community-"+date+".xlsx";
  return new Response(bytes,{status:200,headers:{"Content-Type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","Content-Disposition":"attachment; filename=\"hershkop-community.xlsx\"; filename*=UTF-8''"+encodeURIComponent("חברי-קהילה-"+date+".xlsx"),"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Content-Length":String(bytes.length)}});
 }catch(e){console.error("Community Excel export failed",e?.message||"Unknown");return new Response("לא ניתן לייצא את נתוני הקהילה",{status:503,headers:{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store"}})}
}