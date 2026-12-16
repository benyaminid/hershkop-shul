/**
 * Hershkop Shul - secure read-only export for the family donations page.
 *
 * Apps Script deployment:
 *   Execute as: Me
 *   Who has access: Anyone
 *
 * Required Script Property:
 *   SHEETS_SYNC_HMAC_SECRET
 * Keep the existing value. It must match the Cloudflare Production secret.
 */
const DONATIONS_EXPORT_SPREADSHEET_ID = "1Z9XiUOGSUB8zEEiyuAJHXgcTEg9f_hAq06-kR9vPWCE";
const DONATIONS_EXPORT_DONATIONS_TAB = "תרומות";
const DONATIONS_EXPORT_PLEDGES_TAB = "התחיבויות";
const DONATIONS_EXPORT_STANDING_ORDERS_TAB = "הוראות קבע";
const DONATIONS_EXPORT_MAX_CLOCK_SKEW_SECONDS = 300;

function doGet(e) {
  try {
    verifyDonationsExportRequest_(e);
    const ss = SpreadsheetApp.openById(DONATIONS_EXPORT_SPREADSHEET_ID);
    const donations = readDonationsExportSheet_(ss, DONATIONS_EXPORT_DONATIONS_TAB);
    const pledges = readDonationsExportSheet_(ss, DONATIONS_EXPORT_PLEDGES_TAB);
    const standingOrders = readDonationsExportSheet_(ss, DONATIONS_EXPORT_STANDING_ORDERS_TAB);
    return donationsExportJsonOutput_({
      ok: true,
      donations: donations,
      pledges: pledges,
      standingOrders: standingOrders,
      generatedAt: new Date().toISOString()
    });
  } catch (err) {
    console.error("Family donations export failed: " + String(err && err.message || err));
    return donationsExportJsonOutput_({ ok: false, error: "UNAUTHORIZED_OR_EXPORT_FAILED" });
  }
}

function verifyDonationsExportRequest_(e) {
  const params = e && e.parameter || {};
  const timestamp = String(params.ts || "");
  const nonce = String(params.nonce || "");
  const supplied = String(params.sig || "");
  if (!/^\d{10}$/.test(timestamp) || !/^[A-Za-z0-9_-]{16,80}$/.test(nonce) || !supplied) {
    throw new Error("Missing or malformed signature parameters");
  }
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - Number(timestamp)) > DONATIONS_EXPORT_MAX_CLOCK_SKEW_SECONDS) {
    throw new Error("Request timestamp expired");
  }
  const secret = PropertiesService.getScriptProperties().getProperty("SHEETS_SYNC_HMAC_SECRET");
  if (!secret) throw new Error("Missing SHEETS_SYNC_HMAC_SECRET Script Property");

  const bytes = Utilities.computeHmacSha256Signature(timestamp + "." + nonce, secret);
  const expected = Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, "");
  if (!donationsExportConstantTimeEquals_(expected, supplied)) throw new Error("Invalid request signature");

  const cache = CacheService.getScriptCache();
  const nonceKey = "family_sync_nonce_" + nonce;
  if (cache.get(nonceKey)) throw new Error("Request nonce already used");
  cache.put(nonceKey, "1", 600);
}

function donationsExportConstantTimeEquals_(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function readDonationsExportSheet_(ss, tabName) {
  const sheet = ss.getSheetByName(tabName);
  if (!sheet) throw new Error("Missing sheet tab: " + tabName);
  const values = sheet.getDataRange().getValues();
  if (!values || values.length < 2) return [];
  const headers = values[0].map(function (h) { return String(h == null ? "" : h).trim(); });
  if (!headers.some(Boolean)) throw new Error("Missing headers in tab: " + tabName);
  const timezone = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || "Asia/Jerusalem";
  const rows = [];
  for (let r = 1; r < values.length; r++) {
    const cells = values[r];
    if (cells.every(function (v) { return v === "" || v === null; })) continue;
    const row = {};
    for (let c = 0; c < headers.length; c++) {
      if (!headers[c]) continue;
      const value = cells[c];
      row[headers[c]] = value instanceof Date
        ? Utilities.formatDate(value, timezone, "dd.MM.yyyy")
        : value;
    }
    rows.push(row);
  }
  return rows;
}

function donationsExportJsonOutput_(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Run this once from the editor to verify spreadsheet access and tab names.
 * It does not read or print personal row data.
 */
function testDonationsExportSetup() {
  const ss = SpreadsheetApp.openById(DONATIONS_EXPORT_SPREADSHEET_ID);
  const standingOrdersSheet = ss.getSheetByName(DONATIONS_EXPORT_STANDING_ORDERS_TAB);
  const result = {
    spreadsheet: ss.getName(),
    donationsTabExists: !!ss.getSheetByName(DONATIONS_EXPORT_DONATIONS_TAB),
    pledgesTabExists: !!ss.getSheetByName(DONATIONS_EXPORT_PLEDGES_TAB),
    standingOrdersTabExists: !!ss.getSheetByName(DONATIONS_EXPORT_STANDING_ORDERS_TAB),
    donationsRows: ss.getSheetByName(DONATIONS_EXPORT_DONATIONS_TAB).getLastRow(),
    pledgesRows: ss.getSheetByName(DONATIONS_EXPORT_PLEDGES_TAB).getLastRow(),
    standingOrdersRows: standingOrdersSheet ? standingOrdersSheet.getLastRow() : 0,
    hasSyncSecret: !!PropertiesService.getScriptProperties().getProperty("SHEETS_SYNC_HMAC_SECRET")
  };
  console.log(JSON.stringify(result));
  return result;
}
