/**
 * Transactional inventory storage in D1.
 * R2 remains the product-catalog source; D1 is the sole live stock source.
 * Each inventory batch is atomic and idempotent. A repeated batch ID with the
 * same payload returns the original result without applying stock twice.
 */
const MAX_STOCK = 1000000;

function statement(db, sql, ...values) {
  return db.prepare(sql).bind(...values);
}

async function payloadHash(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}

export async function inventoryStocks(env, productIds) {
  const db = env.INVENTORY_DB;
  if (!db?.prepare) throw new Error("InventoryDatabaseUnavailable");
  const ids = [...new Set((productIds || []).map(String).filter(Boolean))];
  if (!ids.length) return new Map();
  const placeholders = ids.map(() => "?").join(",");
  const result = await statement(db, `SELECT product_id, stock FROM inventory WHERE product_id IN (${placeholders})`, ...ids).all();
  return new Map((result.results || []).map(row => [String(row.product_id), Number(row.stock)]));
}


/**
 * Create the initial stock row for a newly-created catalog product, then
 * record its starting balance through the same audited/idempotent batch path.
 */
export async function initializeInventoryStock(env, productId, stock, batchId) {
  const db = env.INVENTORY_DB;
  if (!db?.prepare) throw new Error("InventoryDatabaseUnavailable");
  const id = String(productId || "");
  const amount = Number(stock);
  if (!id || id.length > 100 || !Number.isSafeInteger(amount) || amount < 0 || amount > MAX_STOCK) {
    throw new Error("InvalidInitialInventory");
  }
  const now = new Date().toISOString();
  const inserted = await statement(db,
    "INSERT OR IGNORE INTO inventory(product_id,stock,updated_at) VALUES(?,0,?)",
    id, now
  ).run();
  if (Number(inserted?.meta?.changes || 0) !== 1) {
    return { ok: false, reason: "inventory_row_already_exists" };
  }
  const result = await applyInventoryBatch(env, {
    batchId,
    operations: [{ productId: id, action: "set", amount }]
  });
  if (!result.ok) {
    await statement(db, "DELETE FROM inventory WHERE product_id=? AND stock=0", id).run();
  }
  return result;
}

export async function removeInventoryStock(env, productId) {
  const db = env.INVENTORY_DB;
  if (!db?.prepare) throw new Error("InventoryDatabaseUnavailable");
  await statement(db, "DELETE FROM inventory WHERE product_id=?", String(productId)).run();
}

/**
 * operations: [{ productId, action: "decrease"|"increase"|"set", amount }]
 * The batch is committed only if every product exists and every resulting
 * balance is valid. The D1 batch transaction serializes competing writes.
 */
export async function applyInventoryBatch(env, { batchId, operations }) {
  const db = env.INVENTORY_DB;
  if (!db?.prepare || !db?.batch) throw new Error("InventoryDatabaseUnavailable");
  if (typeof batchId !== "string" || !/^[A-Za-z0-9:_-]{8,180}$/.test(batchId)) throw new Error("InvalidInventoryBatchId");
  if (!Array.isArray(operations) || !operations.length || operations.length > 40) throw new Error("InvalidInventoryOperations");

  const ops = operations.map(item => ({
    productId: String(item?.productId || ""),
    action: String(item?.action || "decrease"),
    amount: Number(item?.amount)
  })).sort((a, b) => a.productId.localeCompare(b.productId));

  const seen = new Set();
  for (const op of ops) {
    if (!op.productId || op.productId.length > 100 || seen.has(op.productId)) throw new Error("InvalidOrDuplicateInventoryProduct");
    seen.add(op.productId);
    if (!["decrease", "increase", "set"].includes(op.action) || !Number.isSafeInteger(op.amount) || op.amount < 0 || op.amount > MAX_STOCK) throw new Error("InvalidInventoryAmount");
    if (op.action !== "set" && op.amount < 1) throw new Error("InventoryAdjustmentMustBePositive");
  }

  const hash = await payloadHash(ops);
  const now = new Date().toISOString();
  const eligibleParts = [];
  const eligibleParams = [];
  for (const op of ops) {
    if (op.action === "decrease") {
      eligibleParts.push("(product_id=? AND stock>=?)");
      eligibleParams.push(op.productId, op.amount);
    } else if (op.action === "increase") {
      eligibleParts.push("(product_id=? AND stock+?<=?)");
      eligibleParams.push(op.productId, op.amount, MAX_STOCK);
    } else {
      eligibleParts.push("(product_id=? AND ? BETWEEN 0 AND ?)");
      eligibleParams.push(op.productId, op.amount, MAX_STOCK);
    }
  }

  const statements = [
    statement(db, `
      INSERT INTO inventory_batches(batch_id,payload_hash,status,created_at)
      SELECT ?,?,'PENDING',?
      WHERE (SELECT COUNT(*) FROM inventory WHERE ${eligibleParts.join(" OR ")})=?
      ON CONFLICT(batch_id) DO NOTHING
    `, batchId, hash, now, ...eligibleParams, ops.length)
  ];

  for (const op of ops) {
    const expression = op.action === "set" ? "?" : op.action === "increase" ? "stock+?" : "stock-?";
    const guard = op.action === "decrease" ? "stock>=?" : op.action === "increase" ? "stock+?<=?" : "? BETWEEN 0 AND ?";
    const guardParams = op.action === "increase"
      ? [op.amount, MAX_STOCK]
      : op.action === "set" ? [op.amount, MAX_STOCK] : [op.amount];
    statements.push(statement(db, `
      INSERT INTO inventory_operations(
        operation_id,batch_id,product_id,qty,action,before_stock,after_stock,status,created_at
      )
      SELECT ?,?,?,?, ?,stock,${expression},'PENDING',?
      FROM inventory
      WHERE product_id=? AND ${guard}
        AND EXISTS(SELECT 1 FROM inventory_batches WHERE batch_id=? AND status='PENDING')
      ON CONFLICT(operation_id) DO NOTHING
    `, `${batchId}:${op.productId}`, batchId, op.productId, op.amount, op.action,
      op.amount, now, op.productId, ...guardParams, batchId));
  }

  const ids = ops.map(op => op.productId);
  const placeholders = ids.map(() => "?").join(",");
  statements.push(statement(db, `
    UPDATE inventory
    SET stock=(SELECT after_stock FROM inventory_operations
               WHERE batch_id=? AND product_id=inventory.product_id AND status='PENDING'),
        updated_at=?
    WHERE product_id IN (${placeholders})
      AND EXISTS(SELECT 1 FROM inventory_batches WHERE batch_id=? AND status='PENDING')
      AND (SELECT COUNT(*) FROM inventory_operations WHERE batch_id=? AND status='PENDING')=?
  `, batchId, now, ...ids, batchId, batchId, ops.length));

  statements.push(statement(db, `
    UPDATE inventory_operations SET status='APPLIED'
    WHERE batch_id=? AND status='PENDING' AND changes()=?
  `, batchId, ops.length));

  statements.push(statement(db, `
    UPDATE inventory_batches SET status='APPLIED'
    WHERE batch_id=? AND status='PENDING'
      AND (SELECT COUNT(*) FROM inventory_operations WHERE batch_id=? AND status='APPLIED')=?
  `, batchId, batchId, ops.length));

  const result = await db.batch(statements);
  const createdNow = Number(result?.[0]?.meta?.changes || 0) === 1;
  const batch = await statement(db, "SELECT batch_id,payload_hash,status FROM inventory_batches WHERE batch_id=?", batchId).first();

  if (!batch) return { ok: false, reason: "insufficient_or_missing_stock" };
  if (batch.payload_hash !== hash) return { ok: false, reason: "idempotency_conflict" };
  if (batch.status !== "APPLIED") throw new Error("InventoryBatchNotCommitted");

  const saved = await statement(db, `
    SELECT product_id,qty,action,before_stock,after_stock
    FROM inventory_operations WHERE batch_id=? ORDER BY product_id
  `, batchId).all();
  if ((saved.results || []).length !== ops.length) throw new Error("InventoryBatchLogIncomplete");

  return {
    ok: true,
    duplicate: !createdNow,
    batchId,
    items: (saved.results || []).map(row => ({
      productId: String(row.product_id),
      qty: Number(row.qty),
      action: row.action,
      before: Number(row.before_stock),
      after: Number(row.after_stock)
    }))
  };
}
