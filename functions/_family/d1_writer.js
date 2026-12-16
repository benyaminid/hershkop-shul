/**
 * Cloudflare D1 writer for the family events system.
 * The only trusted identity is a server-side session_id resolved from auth_sessions.
 * Never pass a session object, role, family_id, or audit data from the browser as authority.
 */

const TABLES = Object.freeze({
  families: {
    pk: "family_id",
    insert: ["family_id","family_name","match_status","source_timestamp","is_active"],
    update: ["family_name","match_status","is_active"],
  },
  persons: {
    pk: "person_id",
    insert: ["person_id","family_id","role","child_index","first_name","last_name","nickname","phone_number","gender","tribal_status","publish_birthday","is_active"],
    update: ["role","child_index","first_name","last_name","nickname","phone_number","gender","tribal_status","publish_birthday","is_active"]
  },
  person_birth_dates: {
    pk: "person_id",
    insert: ["person_id","family_id","birth_gregorian_date","birth_hebrew_day","birth_hebrew_month","birth_hebrew_year","birth_hebrew_day_text","birth_hebrew_year_text","date_origin","born_after_sunset","date_status"],
    update: ["birth_gregorian_date","birth_hebrew_day","birth_hebrew_month","birth_hebrew_year","birth_hebrew_day_text","birth_hebrew_year_text","date_origin","born_after_sunset","date_status"]
  },
  deceased_parents: {
    pk: "deceased_parent_id",
    insert: ["deceased_parent_id","family_id","parent_role","full_name","death_gregorian_date","death_hebrew_day","death_hebrew_month","death_hebrew_year","death_hebrew_day_text","death_hebrew_year_text","date_origin","death_after_sunset","date_status"],
    update: ["full_name","death_gregorian_date","death_hebrew_day","death_hebrew_month","death_hebrew_year","death_hebrew_day_text","death_hebrew_year_text","date_origin","death_after_sunset","date_status"],
  },
  parent_child_links: {
    pk: "link_id",
    insert: ["link_id","family_id","deceased_parent_id","person_id","relation_type","is_active"],
    update: ["deceased_parent_id","person_id","relation_type","is_active"],
  },
  source_mappings: {
    pk: "mapping_id",
    insert: ["mapping_id","source_sheet","source_anchor_key","entity_scope","source_row_number","source_column_range","source_timestamp","family_id","person_id","deceased_parent_id","mapping_approval_status","match_status"],
    update: ["mapping_approval_status","match_status"],
    adminOnly: true
  },
  user_permissions: {
    pk: "permission_id",
    insert: ["permission_id","family_id","person_id","contact_email","google_account_email","approval_status","can_manage_family","is_active"],
    update: ["contact_email","google_account_email","approval_status","can_manage_family","is_active"],
    adminOnly: true
  }
});

const PII_KEYS = new Set([
  "id_number","national_id","tz","teudat_zehut","phone","mobile",
  "telephone","address","street","city","zip","notes","free_text"
]);
const MONTHS = new Set([
  "NISSAN","IYYAR","SIVAN","TAMUZ","AV","ELUL","TISHREI","CHESHVAN",
  "KISLEV","TEVET","SHEVAT","ADAR","ADAR_I","ADAR_II","AMBIGUOUS_ADAR"
]);
const SUNSET = new Set(["YES","NO","UNKNOWN"]);

export class D1WriteError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = "D1WriteError";
    this.code = code;
    this.status = status;
  }
}

function fail(code, message, status = 400) {
  throw new D1WriteError(code, message, status);
}
function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function rejectPii(value, path = "payload") {
  if (!isObject(value) && !Array.isArray(value)) return;
  for (const [key, item] of Object.entries(value)) {
    if (PII_KEYS.has(key.toLowerCase())) fail("FORBIDDEN_PII_FIELD", `Forbidden field: ${path}.${key}`);
    if (isObject(item) || Array.isArray(item)) rejectPii(item, `${path}.${key}`);
  }
}
function nonEmpty(value, label) {
  if (typeof value !== "string" || !value.trim()) fail("INVALID_INPUT", `${label} is required`);
  return value.trim();
}
function sqlValue(value) {
  return value === undefined ? null : value;
}
function stmt(db, sql, ...values) {
  return db.prepare(sql).bind(...values);
}
function scalar(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

async function resolveActor(db, sessionId, nowUtc) {
  nonEmpty(sessionId, "session_id");
  const session = await stmt(db, `
    SELECT session_id,principal_type,user_id,google_account_email,family_id,expires_at,revoked_at
    FROM auth_sessions WHERE session_id=?
  `, sessionId).first();
  if (!session || session.revoked_at || Date.parse(session.expires_at) <= Date.parse(nowUtc)) {
    fail("INVALID_SESSION", "Session is missing, expired, or revoked", 401);
  }
  const email = String(session.google_account_email || "").trim().toLowerCase();
  if (!email) fail("INVALID_SESSION", "Session has no verified Google identity", 401);

  if (session.principal_type === "ADMIN") {
    const admin = await stmt(db, `
      SELECT admin_id FROM admin_users
      WHERE lower(google_account_email)=? AND is_active=1
    `, email).first();
    if (!admin) fail("INACTIVE_ADMIN", "Administrator is inactive", 403);
    return { actorType: "ADMIN", actorUserId: session.user_id, actorEmail: email, familyId: null, sessionId };
  }

  if (session.principal_type !== "FAMILY_USER" || !session.family_id) {
    fail("INVALID_SESSION", "Invalid principal scope", 401);
  }
  const permission = await stmt(db, `
    SELECT permission_id FROM user_permissions
    WHERE family_id=? AND lower(google_account_email)=?
      AND is_active=1 AND approval_status='APPROVED'
  `, session.family_id, email).first();
  if (!permission) fail("PERMISSION_NOT_APPROVED", "Family permission is not active and approved", 403);
  return {
    actorType: "FAMILY_USER", actorUserId: session.user_id,
    actorEmail: email, familyId: session.family_id, sessionId
  };
}

function applyInsertDefaults(table,payload,familyId,now) {
  const defaults = {
    families:{match_status:"NEEDS_REVIEW",is_active:1},
    persons:{child_index:null,nickname:null,gender:"UNKNOWN",tribal_status:"UNKNOWN",publish_birthday:0,is_active:1},
    person_birth_dates:{birth_gregorian_date:null,birth_hebrew_day:null,birth_hebrew_month:null,birth_hebrew_year:null,date_origin:"UNKNOWN",born_after_sunset:"UNKNOWN",date_status:"PARTIAL"},
    deceased_parents:{death_gregorian_date:null,death_hebrew_day:null,death_hebrew_month:null,death_hebrew_year:null,date_origin:"UNKNOWN",death_after_sunset:"UNKNOWN",date_status:"NEEDS_REVIEW"},
    parent_child_links:{is_active:1},
    source_mappings:{source_timestamp:null,person_id:null,deceased_parent_id:null,mapping_approval_status:"PENDING_REVIEW",match_status:"NEEDS_REVIEW"},
    user_permissions:{person_id:null,contact_email:null,google_account_email:null,approval_status:"PENDING_ADMIN",can_manage_family:0,is_active:0}
  };
  const row={...(defaults[table]||{}),...payload,family_id:familyId,version:1,updated_at:now};
  if(table==="user_permissions" || table==="source_mappings") row.created_at=now;
  return row;
}

function validateValues(table, row) {
  if (table === "persons") {
    if (!["HEAD","SPOUSE","CHILD"].includes(row.role)) fail("INVALID_ROLE", "Invalid person role");
    if (row.role === "CHILD" && (!Number.isInteger(row.child_index) || row.child_index < 1 || row.child_index > 9)) {
      fail("INVALID_CHILD_INDEX", "CHILD requires child_index from 1 to 9");
    }
    if (row.role !== "CHILD" && row.child_index !== null && row.child_index !== undefined) {
      fail("NON_CHILD_WITH_INDEX", "Only CHILD may have child_index");
    }
    if (!row.first_name || !row.last_name) fail("MISSING_PERSON_NAME", "first_name and last_name are required");
    if (row.phone_number != null && (typeof row.phone_number !== "string" || row.phone_number.length > 30 || !/^[+0-9().\s-]+$/.test(row.phone_number) || (row.phone_number.match(/\d/g) || []).length < 7 || (row.phone_number.match(/\d/g) || []).length > 15)) fail("INVALID_PHONE_NUMBER", "phone_number must contain 7-15 digits and valid phone characters");
    if (!["COHEN","LEVI","ISRAEL","UNKNOWN","NOT_APPLICABLE"].includes(row.tribal_status || "UNKNOWN")) fail("INVALID_TRIBAL_STATUS", "tribal_status must be COHEN, LEVI, ISRAEL, UNKNOWN, or NOT_APPLICABLE");
    if (row.gender === "F" && row.tribal_status && !["UNKNOWN","NOT_APPLICABLE"].includes(row.tribal_status)) fail("TRIBAL_STATUS_NOT_APPLICABLE", "Female persons must use UNKNOWN or NOT_APPLICABLE for tribal status");
    if (row.gender === "M" && row.tribal_status === "NOT_APPLICABLE") fail("TRIBAL_STATUS_REQUIRED", "Male persons require a tribal status or UNKNOWN");
  }
  if (table === "person_birth_dates" || table === "deceased_parents") {
    const month = table === "persons" ? null : (table === "person_birth_dates" ? row.birth_hebrew_month : row.death_hebrew_month);
    if (month != null && !MONTHS.has(month)) fail("INVALID_HEBREW_MONTH", "Invalid Hebrew month");
    const sunset = table === "person_birth_dates" ? row.born_after_sunset : row.death_after_sunset;
    if (sunset !== undefined && !SUNSET.has(sunset)) fail("INVALID_SUNSET_FLAG", "Invalid sunset value");
    const day = table === "person_birth_dates" ? row.birth_hebrew_day : row.death_hebrew_day;
    if (day != null && (!Number.isInteger(day) || day < 1 || day > 30)) fail("INVALID_HEBREW_DAY", "Hebrew day must be 1-30");
  }
  if (table === "deceased_parents" && !["FATHER","MOTHER"].includes(row.parent_role)) {
    fail("INVALID_PARENT_ROLE", "parent_role must be FATHER or MOTHER");
  }
  if (table === "parent_child_links" && !["BIOLOGICAL","GUARDIANSHIP","OTHER"].includes(row.relation_type)) {
    fail("INVALID_RELATION_TYPE", "Invalid parent-child relation");
  }
  if (table === "source_mappings" && (!["FAMILY","HEAD","SPOUSE","CHILD","FATHER","MOTHER"].includes(row.entity_scope) || !["PENDING_REVIEW","APPROVED","REJECTED"].includes(row.mapping_approval_status))) fail("INVALID_SOURCE_MAPPING", "Invalid source mapping scope or approval state");
  if (table === "user_permissions" && !["PENDING_ADMIN","APPROVED","REVOKED"].includes(row.approval_status)) {
    fail("INVALID_APPROVAL_STATUS", "Invalid approval status");
  }
}

function auditRows(table, operation, id, familyId, oldRow, newRow, actor, batchId, now) {
  const cfg = TABLES[table];
  const fields = operation === "INSERT" ? cfg.insert : cfg.update;
  const personId = table === "persons" || table === "person_birth_dates" ? id :
    (newRow.person_id || oldRow?.person_id || null);
  const deceasedParentId = table === "deceased_parents" ? id :
    (newRow.deceased_parent_id || oldRow?.deceased_parent_id || null);
  const rows = [];
  for (const field of fields) {
    const before = operation === "INSERT" ? null : oldRow[field] ?? null;
    const after = newRow[field] ?? null;
    if (operation === "UPDATE" && Object.is(before, after)) continue;
    rows.push({
      audit_id: crypto.randomUUID(), batch_id: batchId,
      operation_type: operation, actor_type: actor.actorType,
      actor_user_id: actor.actorUserId, actor_email: actor.actorEmail,
      change_source: actor.changeSource, table_name: table,
      record_id: id, family_id: familyId, person_id: personId,
      deceased_parent_id: deceasedParentId, field_name: field,
      old_value: scalar(before), new_value: scalar(after), changed_at_utc: now
    });
  }
  return rows;
}

function insertAuditStatement(db, row) {
  return stmt(db, `INSERT INTO audit_log (
    audit_id,batch_id,operation_type,actor_type,actor_user_id,actor_email,
    change_source,table_name,record_id,family_id,person_id,deceased_parent_id,
    field_name,old_value,new_value,changed_at_utc
  ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  row.audit_id,row.batch_id,row.operation_type,row.actor_type,row.actor_user_id,
  row.actor_email,row.change_source,row.table_name,row.record_id,row.family_id,
  row.person_id,row.deceased_parent_id,row.field_name,row.old_value,row.new_value,row.changed_at_utc);
}

/**
 * Apply a validated set of mutations as one atomic D1 batch.
 * input: { batch_id, idempotency_key, changeSource, source_sheet, operations }
 * sessionId is taken from a secure HttpOnly cookie by the server route, never from JSON.
 */
export async function writeFamilyBatch({ db, sessionId, input, now = new Date().toISOString() }) {
  if (!db?.prepare || !db?.batch) fail("D1_UNAVAILABLE", "D1 binding is unavailable", 503);
  if (!isObject(input) || !Array.isArray(input.operations) || input.operations.length < 1 || input.operations.length > 100) {
    fail("INVALID_BATCH", "Batch must contain 1-100 operations");
  }
  const batchId = nonEmpty(input.batch_id, "batch_id");
  const idempotencyKey = nonEmpty(input.idempotency_key, "idempotency_key");
  const changeSource = input.change_source || "PERSONAL_AREA";
  if (!["PERSONAL_AREA","ADMIN","SHEETS_SYNC"].includes(changeSource)) fail("INVALID_CHANGE_SOURCE", "Invalid change source");
  const actor = await resolveActor(db, sessionId, now);
  if ((changeSource === "ADMIN" || changeSource === "SHEETS_SYNC") && actor.actorType !== "ADMIN") {
    fail("ADMIN_SCOPE_REQUIRED", "Administrator privileges required", 403);
  }
  actor.changeSource = changeSource;

  const requestHashBytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify({ change_source:changeSource, source_sheet:String(input.source_sheet || "API"), operations:input.operations })));
  const requestHash = Array.from(new Uint8Array(requestHashBytes), b=>b.toString(16).padStart(2,"0")).join("");
  const duplicate = await stmt(db, "SELECT batch_id,status,request_hash FROM batches WHERE idempotency_key=? OR batch_id=?", idempotencyKey, batchId).first();
  if (duplicate) {
    if (duplicate.request_hash !== requestHash) fail("IDEMPOTENCY_KEY_REUSE", "Batch identifier was reused with different content", 409);
    if (duplicate.status === "COMMITTED" || duplicate.status === "NOOP_COMMITTED") {
      return { ok: true, idempotent: true, batch_id: duplicate.batch_id, status: duplicate.status };
    }
    fail("BATCH_IN_PROGRESS", "A batch with this identifier already exists", 409);
  }

  const prepared = [];
  const seen = new Set();
  const audit = [];
  let hasChanges = false;

  for (const operation of input.operations) {
    if (!isObject(operation) || !["INSERT","UPDATE"].includes(operation.action)) fail("INVALID_OPERATION", "Each operation must be INSERT or UPDATE");
    const table = operation.table;
    const cfg = TABLES[table];
    if (!cfg) fail("UNKNOWN_TABLE", `Table ${table} is not writable`);
    const payload = operation.payload;
    if (!isObject(payload)) fail("INVALID_PAYLOAD", "Operation payload must be an object");
    rejectPii(payload);
    const id = nonEmpty(payload[cfg.pk], cfg.pk);
    const key = `${table}:${id}`;
    if (seen.has(key)) fail("DUPLICATE_RECORD_IN_BATCH", "A record may appear only once per batch");
    seen.add(key);

    const familyId = actor.actorType === "FAMILY_USER" ? actor.familyId : nonEmpty(payload.family_id || (table === "families" ? id : ""), "family_id");
    if (payload.family_id && payload.family_id !== familyId) fail("CROSS_FAMILY_ACCESS_DENIED", "Cannot write another family", 403);
    if (cfg.adminOnly && actor.actorType !== "ADMIN") fail("ADMIN_SCOPE_REQUIRED", "This record requires administrator privileges", 403);

    const oldRow = operation.action === "UPDATE"
      ? await stmt(db, `SELECT * FROM ${table} WHERE ${cfg.pk}=? AND family_id=?`, id, familyId).first()
      : null;
    if (operation.action === "UPDATE" && !oldRow) fail("RECORD_NOT_FOUND", "Record not found in the authorized family", 404);
    if (operation.action === "INSERT") {
      const exists = await stmt(db, `SELECT ${cfg.pk} FROM ${table} WHERE ${cfg.pk}=?`, id).first();
      if (exists) fail("DUPLICATE_PRIMARY_KEY", "Record already exists", 409);
    }

    const allowed = operation.action === "INSERT" ? cfg.insert : cfg.update;
    for (const field of Object.keys(payload)) {
      if ([cfg.pk,"family_id","expected_version"].includes(field)) continue;
      if (!allowed.includes(field)) fail("DISALLOWED_FIELD", `Field ${field} is not writable on ${table}`);
    }

    let row;
    if (operation.action === "INSERT") {
      row = applyInsertDefaults(table,payload,familyId,now);
      validateValues(table, row);
      const cols = cfg.insert.concat(["version","updated_at"]);
      if (table === "user_permissions" || table === "source_mappings") cols.push("created_at");
      const values = cols.map(c => c === "version" ? 1 : c === "updated_at" || c === "created_at" ? now : row[c] ?? null);
      prepared.push({ table, action: "INSERT", id, familyId, row, sql: `INSERT INTO ${table} (${cols.join(",")}) VALUES (${cols.map(()=>"?").join(",")})`, values });
      audit.push(...auditRows(table,"INSERT",id,familyId,null,row,actor,batchId,now));
      hasChanges = true;
    } else {
      if (!Number.isInteger(payload.expected_version) || payload.expected_version < 1) fail("MISSING_EXPECTED_VERSION", "UPDATE requires expected_version");
      if (oldRow.version !== payload.expected_version) fail("STALE_VERSION_CONFLICT", "Record version is stale", 409);
      row = { ...oldRow };
      for (const field of allowed) if (Object.hasOwn(payload,field)) row[field] = payload[field];
      row.version = oldRow.version + 1;
      row.updated_at = now;
      validateValues(table,row);
      const changed = allowed.filter(f => Object.hasOwn(payload,f) && !Object.is(oldRow[f] ?? null,row[f] ?? null));
      if (changed.length) {
        const sets = changed.map(f => `${f}=?`).concat(["version=version+1","updated_at=?"]);
        const values = changed.map(f => row[f] ?? null).concat([now,id,familyId,payload.expected_version]);
        prepared.push({
          table,action:"UPDATE",id,familyId,row,
          sql:`UPDATE ${table} SET ${sets.join(",")} WHERE ${cfg.pk}=? AND family_id=? AND version=?`,
          values
        });
        audit.push(...auditRows(table,"UPDATE",id,familyId,oldRow,row,actor,batchId,now));
        hasChanges = true;
      }
    }
  }

  const statements = [
    stmt(db, `INSERT INTO batches (batch_id,idempotency_key,request_hash,source_sheet,change_source,actor_type,actor_user_id,actor_email,status,has_changes,created_at_utc)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      batchId,idempotencyKey,requestHash,String(input.source_sheet || "API"),changeSource,actor.actorType,actor.actorUserId,actor.actorEmail,"PENDING",hasChanges?1:0,now)
  ];

  for (const item of prepared) {
    statements.push(stmt(db, `INSERT INTO write_guards (guard_id,batch_id,session_id,family_id,table_name,record_id,operation,expected_version,created_at)
      VALUES (?,?,?,?,?,?,?,?,?)`,
      crypto.randomUUID(),batchId,sessionId,item.familyId,item.table,item.id,item.action,item.action==="UPDATE"?input.operations.find(op=>op.table===item.table && op.payload[TABLES[item.table].pk]===item.id).payload.expected_version:null,now));
    statements.push(stmt(db,item.sql,...item.values));
  }
  for (const row of audit) statements.push(insertAuditStatement(db,row));
  statements.push(stmt(db,"DELETE FROM write_guards WHERE batch_id=?",batchId));
  statements.push(stmt(db,"UPDATE batches SET status=?,completed_at_utc=? WHERE batch_id=?",hasChanges?"COMMITTED":"NOOP_COMMITTED",now,batchId));

  try {
    await db.batch(statements);
  } catch (error) {
    const message = String(error?.message || error);
    if (message.includes("STALE_VERSION_CONFLICT")) fail("STALE_VERSION_CONFLICT","Record version changed during write",409);
    if (message.includes("AUTHORIZATION_REVOKED")) fail("AUTHORIZATION_REVOKED","Session or permission was revoked during write",403);
    if (message.includes("UNIQUE constraint")) fail("CONFLICT","A unique constraint rejected the batch",409);
    throw error;
  }
  return { ok:true, idempotent:false, batch_id:batchId, status:hasChanges?"COMMITTED":"NOOP_COMMITTED", changed_fields:audit.length };
}
