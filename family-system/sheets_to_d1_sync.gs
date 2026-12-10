/**
 * Initial-only importer for "תגובות לטופס 1" A1:AY71.
 * No data is sent unless D1_IMPORT_ENABLED=true and endpoint + HMAC secret are configured.
 * Column mapping is deliberately explicit: unknown source headers are never guessed.
 */

const SOURCE_SHEET = "תגובות לטופס 1";
const SOURCE_RANGE = "A1:AY71";
const PROP = PropertiesService.getScriptProperties();

function familyImportConfig_() {
  const raw = PROP.getProperty("FAMILY_IMPORT_MAPPING_JSON");
  if (!raw) throw new Error("Missing FAMILY_IMPORT_MAPPING_JSON Script Property. No source columns will be guessed.");
  const cfg = JSON.parse(raw);
  if (!cfg.familyName || !cfg.head || !cfg.head.firstName || !cfg.head.lastName) {
    throw new Error("Mapping must define familyName and head.firstName/head.lastName.");
  }
  if (!Array.isArray(cfg.dedupeColumns) || !cfg.dedupeColumns.length) {
    throw new Error("Mapping must define dedupeColumns explicitly. Latest duplicate wins is based on these verified columns.");
  }
  cfg.dedupeColumns.forEach(colIndex_);
  if (cfg.sourceTimestamp) colIndex_(cfg.sourceTimestamp);
  if (cfg.permissions && !Array.isArray(cfg.permissions)) throw new Error("permissions must be an array of explicit column mappings.");
  return cfg;
}

function colIndex_(letter) {
  if (typeof letter !== "string" || !/^[A-Z]{1,3}$/.test(letter)) throw new Error("Invalid column mapping: " + letter);
  return letter.split("").reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)-1;
}
function cell_(row, letter) {
  if (!letter) return "";
  return row[colIndex_(letter)];
}
function clean_(value) {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}
function timestamp_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) return value.toISOString();
  const s=clean_(value);if(!s)return null;const d=new Date(s);return isNaN(d.getTime())?null:d.toISOString();
}
function safeDate_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) return Utilities.formatDate(value,SpreadsheetApp.getActive().getSpreadsheetTimeZone(),"yyyy-MM-dd");
  const s = clean_(value);
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return null;
}
function idFor_(kind, sourceRow, discriminator) {
  const secret = PROP.getProperty("ID_DERIVATION_SECRET");
  if (!secret) throw new Error("Missing ID_DERIVATION_SECRET Script Property.");
  const material = [SpreadsheetApp.getActive().getId(),SOURCE_SHEET,sourceRow,kind,discriminator || ""].join("|");
  const bytes = Utilities.computeHmacSha256Signature(material,secret);
  return kind.toUpperCase().slice(0,3) + "-" + bytes.slice(0,16).map(b=>(b<0?b+256:b).toString(16).padStart(2,"0")).join("");
}
function hebrewNumeralText_(n){n=Number(n);if(!Number.isInteger(n)||n<1||n>999)return null;if(n===15)return "ט״ו";if(n===16)return "ט״ז";let s="";for(const [v,l] of [[400,"ת"],[300,"ש"],[200,"ר"],[100,"ק"],[90,"צ"],[80,"פ"],[70,"ע"],[60,"ס"],[50,"נ"],[40,"מ"],[30,"ל"],[20,"כ"],[10,"י"],[9,"ט"],[8,"ח"],[7,"ז"],[6,"ו"],[5,"ה"],[4,"ד"],[3,"ג"],[2,"ב"],[1,"א"]])while(n>=v){s+=l;n-=v}return s.length===1?s+"׳":s.slice(0,-1)+"״"+s.slice(-1)}
function makeBirthOperation_(personId,familyId,row,map,now) {
  if (!map) return null;
  const greg = safeDate_(cell_(row,map.gregorian));
  const dayRaw = cell_(row,map.hebrewDay);
  const day = dayRaw === "" ? null : Number(dayRaw);
  const month = clean_(cell_(row,map.hebrewMonth)).toUpperCase() || null;
  const yearRaw = cell_(row,map.hebrewYear);
  const year = yearRaw === "" ? null : Number(yearRaw);
  const sunset = clean_(cell_(row,map.afterSunset)).toUpperCase() || "UNKNOWN";
  if (!greg && day === null && !month && year === null) return null;
  const validDay = day === null || (Number.isInteger(day) && day >= 1 && day <= 30);
  const validYear = year === null || (Number.isInteger(year) && year >= 5000 && year <= 6500);
  const validMonth = month === null || ["NISSAN","IYYAR","SIVAN","TAMUZ","AV","ELUL","TISHREI","CHESHVAN","KISLEV","TEVET","SHEVAT","ADAR","ADAR_I","ADAR_II","AMBIGUOUS_ADAR"].includes(month);
  const complete = (greg || (day !== null && month));
  return {
    table:"person_birth_dates", action:"INSERT",
    payload:{
      person_id:personId,family_id:familyId,birth_gregorian_date:greg,
      birth_hebrew_day:null,birth_hebrew_month:validMonth?month:"AMBIGUOUS_ADAR",
      birth_hebrew_year:null,birth_hebrew_day_text:validDay&&day!==null?hebrewNumeralText_(day):null,birth_hebrew_year_text:validYear&&year!==null?hebrewNumeralText_(year%1000):null,date_origin:greg?"FROM_GREGORIAN":"EXPLICIT_HEBREW",
      born_after_sunset:["YES","NO","UNKNOWN"].includes(sunset)?sunset:"UNKNOWN",
      date_status:validDay&&validYear&&validMonth&&complete&&(!greg||sunset!=="UNKNOWN")?"COMPLETE":"NEEDS_REVIEW"
    }
  };
}
function makePersonOps_(row, familyId, sourceRow, role, index, map, cfg) {
  const first = clean_(cell_(row,map.firstName));
  const last = clean_(cell_(row,map.lastName)) || clean_(cell_(row,cfg.head.lastName));
  if (!first || !last) return [];
  const personId = idFor_("person",sourceRow,role+":"+index);
  const ops = [{
    table:"persons",action:"INSERT",
    payload:{
      person_id:personId,family_id:familyId,role:role,
      child_index:role==="CHILD"?index:null,
      first_name:first,last_name:last,
      gender:gender_(cell_(row,map.gender)),
      nickname:clean_(cell_(row,map.nickname)) || null,
      publish_birthday:0,is_active:1
    }
  }];
  const birth = makeBirthOperation_(personId,familyId,row,map.birthDate,cfg.now);
  if (birth) ops.push(birth);
  return ops;
}
function buildFamilyRowPlan_(row,sourceRow,cfg) {
  const familyName = clean_(cell_(row,cfg.familyName));
  const headFirst = clean_(cell_(row,cfg.head.firstName));
  const headLast = clean_(cell_(row,cfg.head.lastName));
  if (!familyName || !headFirst || !headLast) {
    return {source_row:sourceRow,status:"NEEDS_REVIEW",reason:"Missing family/head name",operations:[]};
  }
  const familyId = idFor_("family",sourceRow,"primary");
  const ops = [{
    table:"families",action:"INSERT",
    payload:{family_id:familyId,family_name:familyName,match_status:"NEEDS_REVIEW",is_active:1}
  }];
  ops.push({
    table:"source_mappings",action:"INSERT",
    payload:{
      mapping_id:idFor_("mapping",sourceRow,"family"),
      source_sheet:SOURCE_SHEET,source_anchor_key:"ROW:"+sourceRow,
      entity_scope:"FAMILY",source_row_number:sourceRow,
      source_column_range:"A:AY",source_timestamp:cfg.sourceTimestamp?timestamp_(cell_(row,cfg.sourceTimestamp)):null,
      family_id:familyId,person_id:null,deceased_parent_id:null,
      mapping_approval_status:"PENDING_REVIEW",match_status:"NEEDS_REVIEW"
    }
  });
  ops.push(...makePersonOps_(row,familyId,sourceRow,"HEAD",0,cfg.head,cfg));
  if (cfg.spouse && clean_(cell_(row,cfg.spouse.firstName))) {
    ops.push(...makePersonOps_(row,familyId,sourceRow,"SPOUSE",0,cfg.spouse,cfg));
  }
  (cfg.children || []).forEach((child,i)=>{
    if (clean_(cell_(row,child.firstName))) ops.push(...makePersonOps_(row,familyId,sourceRow,"CHILD",i+1,child,cfg));
  });
  // Optional contact/Google-account permissions are imported inactive and pending admin approval.
  (cfg.permissions || []).forEach((permission,i)=>{
    const role=String(permission.personRole||"HEAD").toUpperCase();
    const childIndex=role==="CHILD"?Number(permission.childIndex||0):0;
    if(!["HEAD","SPOUSE","CHILD"].includes(role)||(role==="CHILD"&&(!Number.isInteger(childIndex)||childIndex<1||childIndex>9))) {
      throw new Error("Invalid permission personRole/childIndex in mapping.");
    }
    const personId=idFor_("person",sourceRow,role+":"+childIndex);
    if(role==="CHILD"&&!clean_(cell_(row,(cfg.children||[])[childIndex-1]?.firstName))) return;
    if(role==="SPOUSE"&&(!cfg.spouse||!clean_(cell_(row,cfg.spouse.firstName)))) return;
    const googleEmail=clean_(cell_(row,permission.googleAccountEmail)).toLowerCase();
    const contactEmail=clean_(cell_(row,permission.contactEmail)).toLowerCase();
    if(!googleEmail&&!contactEmail)return;
    const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if((googleEmail&&!emailPattern.test(googleEmail))||(contactEmail&&!emailPattern.test(contactEmail))) throw new Error("Invalid email in mapped permission field at source row "+sourceRow+".");
    ops.push({table:"user_permissions",action:"INSERT",payload:{
      permission_id:idFor_("permission",sourceRow,role+":"+childIndex+":"+i),
      family_id:familyId,person_id:personId,
      contact_email:contactEmail||null,google_account_email:googleEmail||null,
      approval_status:"PENDING_ADMIN",can_manage_family:(role==="HEAD"||role==="SPOUSE")?1:0,is_active:0
    }});
  });
  // Deceased-parent fields are intentionally configurable; no father/mother column assumptions.
  const childIds=(cfg.children || []).map((child,i)=>({index:i+1,id:idFor_("person",sourceRow,"CHILD:"+(i+1))})).filter(x=>clean_(cell_(row,(cfg.children||[])[x.index-1].firstName)));
  (cfg.deceasedParents || []).forEach((parent,i)=>{
    const fullName = clean_(cell_(row,parent.fullName));
    if (!fullName) return;
    const parentId = idFor_("deceased",sourceRow,(parent.role||"UNKNOWN")+":"+i);
    ops.push({
      table:"deceased_parents",action:"INSERT",
      payload:{
        deceased_parent_id:parentId,family_id:familyId,
        parent_role:parent.role,full_name:fullName,
        death_gregorian_date:safeDate_(cell_(row,parent.deathGregorian)),
        death_hebrew_day:null,
        death_hebrew_day_text:parent.deathHebrewDay?hebrewNumeralText_(Number(cell_(row,parent.deathHebrewDay))):null,
        death_hebrew_month:clean_(cell_(row,parent.deathHebrewMonth)).toUpperCase()||null,
        death_hebrew_year:null,
        death_hebrew_year_text:parent.deathHebrewYear?hebrewNumeralText_(Number(cell_(row,parent.deathHebrewYear))%1000):null,
        date_origin:parent.deathGregorian?"FROM_GREGORIAN":"EXPLICIT_HEBREW",
        death_after_sunset:clean_(cell_(row,parent.afterSunset)).toUpperCase()||"UNKNOWN",
        date_status:"NEEDS_REVIEW"
      }
    });
    if (parent.linkToHead === true) {
      const headId=idFor_("person",sourceRow,"HEAD:0");
      ops.push({table:"parent_child_links",action:"INSERT",payload:{link_id:idFor_("link",sourceRow,parent.role+":"+headId),family_id:familyId,deceased_parent_id:parentId,person_id:headId,relation_type:"BIOLOGICAL",is_active:1}});
    }
    if (parent.linkToChildren === true) childIds.forEach(child=>ops.push({table:"parent_child_links",action:"INSERT",payload:{link_id:idFor_("link",sourceRow,parent.role+":"+child.id),family_id:familyId,deceased_parent_id:parentId,person_id:child.id,relation_type:"BIOLOGICAL",is_active:1}}));
  });
  const signature = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,JSON.stringify(row)));
  return {
    source_row:sourceRow,family_id:familyId,status:"NEEDS_REVIEW",
    batch_id:idFor_("batch",sourceRow,signature),
    idempotency_key:idFor_("idem",sourceRow,signature),
    operations:ops
  };
}

function loadImportPlans_() {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SOURCE_SHEET);
  if (!sheet) throw new Error("Source sheet not found: " + SOURCE_SHEET);
  const values = sheet.getRange(SOURCE_RANGE).getValues();
  if (values.length !== 71) throw new Error("Expected A1:AY71 (71 rows including header).");
  const cfg = familyImportConfig_(), latest=new Map(), invalid=[];
  values.slice(1).forEach((row,i)=>{
    const sourceRow=i+2,parts=cfg.dedupeColumns.map(col=>clean_(cell_(row,col)).normalize("NFC").toLowerCase());
    if(parts.some(v=>!v)){invalid.push({row,sourceRow});return}
    const key=JSON.stringify(parts),timestamp=cfg.sourceTimestamp?timestamp_(cell_(row,cfg.sourceTimestamp)):null,prior=latest.get(key);
    if(!prior){latest.set(key,{row,sourceRow,timestamp});return}
    const newer=timestamp&&prior.timestamp?(Date.parse(timestamp)>Date.parse(prior.timestamp)||(Date.parse(timestamp)===Date.parse(prior.timestamp)&&sourceRow>prior.sourceRow)):sourceRow>prior.sourceRow;
    if(newer)latest.set(key,{row,sourceRow,timestamp});
  });
  const selected=[...latest.values()].sort((a,b)=>a.sourceRow-b.sourceRow).map(x=>buildFamilyRowPlan_(x.row,x.sourceRow,cfg));
  invalid.forEach(x=>selected.push({source_row:x.sourceRow,status:"NEEDS_REVIEW",reason:"Missing deduplication key",operations:[]}));
  selected.sort((a,b)=>a.source_row-b.source_row);
  return{plans:selected,duplicatesDropped:values.length-1-latest.size-invalid.length,sourceRowsSeen:values.length-1};
}
function plansDigest_(plans) {
  const bytes=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,JSON.stringify(plans));
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/,"");
}

/** Preview only. Only a digest is stored; the personal import plan stays in memory. */
function previewFamilyImport() {
  const loaded=loadImportPlans_(),plans=loaded.plans;
  PropertiesService.getDocumentProperties().setProperty("LAST_IMPORT_PREVIEW_HASH",plansDigest_(loaded));
  return {
    source_sheet:SOURCE_SHEET,source_range:SOURCE_RANGE,source_rows_seen:loaded.sourceRowsSeen,
    duplicate_rows_dropped:loaded.duplicatesDropped,
    families_ready:plans.filter(p=>p.operations.length>0).length,
    rows_needing_review:plans.filter(p=>p.operations.length===0).length,
    permission_operations:plans.reduce((n,p)=>n+p.operations.filter(o=>o.table==="user_permissions").length,0),
    operation_count:plans.reduce((n,p)=>n+p.operations.length,0),
    rows:plans.map(p=>({source_row:p.source_row,status:p.status,reason:p.reason||null,operation_count:p.operations.length}))
  };
}

function sendFamilyImportPreviewed() {
  if (PROP.getProperty("D1_IMPORT_ENABLED") !== "true") {
    throw new Error("D1 import is disabled. Set D1_IMPORT_ENABLED=true only after staging review and explicit operator approval.");
  }
  const endpoint = PROP.getProperty("D1_IMPORT_ENDPOINT");
  const secret = PROP.getProperty("D1_SYNC_HMAC_SECRET");
  if (!endpoint || !secret) throw new Error("Missing D1_IMPORT_ENDPOINT or D1_SYNC_HMAC_SECRET.");
  const expectedHash=PropertiesService.getDocumentProperties().getProperty("LAST_IMPORT_PREVIEW_HASH");
  if (!expectedHash) throw new Error("Run previewFamilyImport() first.");
  const loaded=loadImportPlans_(),plans=loaded.plans;
  if (plansDigest_(loaded)!==expectedHash) throw new Error("The source sheet or mapping changed after preview. Run previewFamilyImport() again and review it.");
  const readyPlans=plans.filter(p=>p.operations.length);
  const results = [];
  readyPlans.forEach(plan=>{
    const body = JSON.stringify({
      batch_id:plan.batch_id,idempotency_key:plan.idempotency_key,
      source_sheet:SOURCE_SHEET,change_source:"SHEETS_SYNC",
      operations:plan.operations
    });
    const timestamp = String(Math.floor(Date.now()/1000));
    const nonce = Utilities.getUuid();
    const signature = Utilities.base64EncodeWebSafe(
      Utilities.computeHmacSha256Signature(timestamp+"."+nonce+"."+body,secret)
    ).replace(/=+$/,"");
    const response = UrlFetchApp.fetch(endpoint,{
      method:"post",contentType:"application/json",payload:body,
      muteHttpExceptions:true,
      headers:{
        "X-Import-Timestamp":timestamp,
        "X-Import-Nonce":nonce,
        "X-Import-Signature":signature
      }
    });
    results.push({source_row:plan.source_row,http_status:response.getResponseCode()});
    if (response.getResponseCode()<200 || response.getResponseCode()>=300) {
      throw new Error("Import stopped at source row "+plan.source_row+" (HTTP "+response.getResponseCode()+"). No personal data was written to logs.");
    }
  });
  return {sent:results.length,results:results};
}
