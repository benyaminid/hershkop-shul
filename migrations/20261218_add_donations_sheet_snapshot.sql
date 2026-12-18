-- Synced snapshot of the live Google Sheets donations workbook.
-- Google Sheets remains the source of truth; D1 is a read-optimized mirror.
CREATE TABLE IF NOT EXISTS donations_sheet_snapshot_chunks (
  snapshot_id TEXT NOT NULL,
  section TEXT NOT NULL CHECK(section IN ('donations','pledges','standingOrders','calculations')),
  chunk_index INTEGER NOT NULL CHECK(chunk_index >= 0),
  payload_json TEXT NOT NULL,
  PRIMARY KEY(snapshot_id, section, chunk_index)
);

CREATE TABLE IF NOT EXISTS donations_sheet_sync_state (
  state_key TEXT PRIMARY KEY CHECK(state_key = 'active'),
  snapshot_id TEXT NOT NULL,
  source_generated_at TEXT,
  synced_at TEXT NOT NULL,
  row_counts_json TEXT NOT NULL,
  payload_sha256 TEXT NOT NULL
);
