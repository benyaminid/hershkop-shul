const RETENTION_DAYS = 90;
const BACKUP_PREFIX = "daily";

function quoteIdentifier(value) {
  return '"' + String(value).replaceAll('"', '""') + '"';
}

function sqlLiteral(value) {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("Non-finite numeric value in database");
    return String(value);
  }
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "boolean") return value ? "1" : "0";
  if (value instanceof ArrayBuffer) {
    const bytes = new Uint8Array(value);
    return "X'" + Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("") + "'";
  }
  if (ArrayBuffer.isView(value)) {
    const bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    return "X'" + Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("") + "'";
  }
  if (typeof value === "object") value = JSON.stringify(value);
  return "'" + String(value).replaceAll("'", "''") + "'";
}

async function exportDatabase(db, dbName, exportedAt) {
  const schemaResult = await db.prepare(`
    SELECT type, name, tbl_name, sql
    FROM sqlite_master
    WHERE sql IS NOT NULL
      AND name NOT LIKE 'sqlite_%'
      AND name NOT LIKE '_cf_%'
    ORDER BY CASE type
      WHEN 'table' THEN 0
      WHEN 'index' THEN 1
      WHEN 'view' THEN 2
      WHEN 'trigger' THEN 3
      ELSE 4 END, name
  `).all();
  const schema = schemaResult.results || [];
  const tables = schema.filter(item => item.type === "table");
  const statements = [
    "-- Hershkop Shul D1 backup",
    "-- Database: " + dbName,
    "-- Exported at: " + exportedAt,
    "PRAGMA foreign_keys=OFF;",
    "BEGIN TRANSACTION;"
  ];
  let rowCount = 0;

  for (const item of tables) statements.push(item.sql + ";");

  for (const table of tables) {
    const result = await db.prepare("SELECT * FROM " + quoteIdentifier(table.name)).all();
    const rows = result.results || [];
    rowCount += rows.length;
    for (const row of rows) {
      const columns = Object.keys(row);
      if (!columns.length) continue;
      statements.push(
        "INSERT INTO " + quoteIdentifier(table.name) +
        " (" + columns.map(quoteIdentifier).join(", ") + ") VALUES (" +
        columns.map(column => sqlLiteral(row[column])).join(", ") + ");"
      );
    }
  }

  for (const item of schema.filter(item => item.type !== "table")) {
    statements.push(item.sql + ";");
  }
  statements.push("COMMIT;");
  return {
    sql: statements.join("\n") + "\n",
    tableCount: tables.length,
    rowCount,
    schemaObjectCount: schema.length
  };
}

async function pruneOldBackups(bucket, dbName, now) {
  const cutoff = now - RETENTION_DAYS * 24 * 60 * 60 * 1000;
  let cursor;
  const remove = [];
  do {
    const page = await bucket.list({
      prefix: BACKUP_PREFIX + "/" + dbName + "/",
      limit: 1000,
      cursor
    });
    for (const object of page.objects || []) {
      if (object.uploaded && new Date(object.uploaded).getTime() < cutoff) remove.push(object.key);
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  if (remove.length) await bucket.delete(remove);
  return remove.length;
}

async function backupOne(db, dbName, bucket, now) {
  const exportedAt = new Date(now).toISOString();
  const dump = await exportDatabase(db, dbName, exportedAt);
  const bytes = new TextEncoder().encode(dump.sql);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const sha256 = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
  const day = exportedAt.slice(0, 10);
  const stamp = exportedAt.replaceAll(":", "-").replaceAll(".", "-");
  const base = BACKUP_PREFIX + "/" + dbName + "/" + day + "/" + stamp;
  const sqlKey = base + ".sql";
  const manifestKey = base + ".json";

  await bucket.put(sqlKey, dump.sql, {
    httpMetadata: { contentType: "application/sql; charset=utf-8" },
    customMetadata: {
      database: dbName,
      exportedAt,
      sha256,
      tableCount: String(dump.tableCount),
      rowCount: String(dump.rowCount)
    }
  });
  const manifest = {
    format: "sqlite-sql-dump",
    version: 1,
    database: dbName,
    exportedAt,
    sqlKey,
    sha256,
    tableCount: dump.tableCount,
    rowCount: dump.rowCount,
    schemaObjectCount: dump.schemaObjectCount
  };
  await bucket.put(manifestKey, JSON.stringify(manifest, null, 2), {
    httpMetadata: { contentType: "application/json; charset=utf-8" }
  });
  const deleted = await pruneOldBackups(bucket, dbName, now);
  return { database: dbName, sqlKey, manifestKey, bytes: bytes.byteLength, sha256, tableCount: dump.tableCount, rowCount: dump.rowCount, deletedOldObjects: deleted };
}

async function runBackup(env) {
  const now = Date.now();
  const results = [];
  results.push(await backupOne(env.FAMILY_DB, "family", env.BACKUP_BUCKET, now));
  results.push(await backupOne(env.INVENTORY_DB, "inventory", env.BACKUP_BUCKET, now));
  return { completedAt: new Date(now).toISOString(), retentionDays: RETENTION_DAYS, backups: results };
}

export default {
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(runBackup(env).then(result => {
      console.log("D1 backup completed", JSON.stringify(result));
    }).catch(error => {
      console.error("D1 backup failed", String(error).slice(0, 500));
      throw error;
    }));
  },
  async fetch() {
    return new Response("Not found", { status: 404 });
  }
};
