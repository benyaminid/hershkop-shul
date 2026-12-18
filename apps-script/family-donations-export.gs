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
  const startedAt = Date.now();
  let stage = "signature";
  const timings = {};
  try {
    verifyDonationsExportRequest_(e);
    stage = "open_spreadsheet";
    let mark = Date.now();
    const ss = SpreadsheetApp.openById(DONATIONS_EXPORT_SPREADSHEET_ID);
    timings.open_spreadsheet_ms = Date.now() - mark;

    stage = "read_donations";
    mark = Date.now();
    const donations = readDonationsExportSheet_(ss, DONATIONS_EXPORT_DONATIONS_TAB);
    timings.read_donations_ms = Date.now() - mark;

    stage = "read_pledges";
    mark = Date.now();
    const pledges = readDonationsExportSheet_(ss, DONATIONS_EXPORT_PLEDGES_TAB);
    timings.read_pledges_ms = Date.now() - mark;

    stage = "read_standing_orders";
    mark = Date.now();
    const standingOrders = readDonationsExportSheet_(ss, DONATIONS_EXPORT_STANDING_ORDERS_TAB);
    timings.read_standing_orders_ms = Date.now() - mark;

    stage = "read_calculations";
    mark = Date.now();
    const calculations = readDonationsCalculations_(ss);
    timings.read_calculations_ms = Date.now() - mark;

    stage = "build_response";
    mark = Date.now();
    const payload = {
      ok: true,
      donations: donations,
      pledges: pledges,
      standingOrders: standingOrders,
      calculations: calculations,
      generatedAt: new Date().toISOString()
    };
    const json = JSON.stringify(payload);
    timings.serialize_ms = Date.now() - mark;
    timings.total_ms = Date.now() - startedAt;
    const bytes = Utilities.newBlob(json).getBytes().length;

    // Log timings and row counts only. Never log names, amounts, or sheet contents.
    console.log("FAMILY_DONATIONS_EXPORT_TIMING " + JSON.stringify({
      ok: true,
      timings: timings,
      row_counts: {
        donations: donations.length,
        pledges: pledges.length,
        standing_orders: standingOrders.length,
        calculations: calculations.length
      },
      response_bytes: bytes
    }));
    return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    timings.total_ms = Date.now() - startedAt;
    console.error("FAMILY_DONATIONS_EXPORT_FAILED " + JSON.stringify({
      stage: stage,
      error: String(err && err.message || err),
      timings: timings
    }));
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

function normalizeDonationNameForValidation_(value) {
  return String(value == null ? "" : value)
    .normalize("NFC")
    .trim()
    .replace(/\s+/g, " ");
}

function donationNameViolatesValidation_(value, validation, allowedCache) {
  const name = normalizeDonationNameForValidation_(value);
  if (!name || !validation) return false;

  const criteria = validation.getCriteriaType();
  const args = validation.getCriteriaValues() || [];
  let allowed = [];

  if (criteria === SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST) {
    allowed = Array.isArray(args[0]) ? args[0] : [];
  } else if (criteria === SpreadsheetApp.DataValidationCriteria.VALUE_IN_RANGE) {
    const sourceRange = args[0];
    if (!sourceRange || typeof sourceRange.getDisplayValues !== "function") return false;
    const sourceSheet = sourceRange.getSheet();
    const cacheKey = sourceSheet.getSheetId() + ":" + sourceRange.getA1Notation();

    // A dropdown source range is shared by many donation rows. Read it only once.
    if (allowedCache && allowedCache.has(cacheKey)) {
      allowed = allowedCache.get(cacheKey);
    } else {
      const firstRow = sourceRange.getRow();
      const firstColumn = sourceRange.getColumn();
      const lastUsedRow = sourceSheet.getLastRow();
      const rowCount = Math.max(0, Math.min(sourceRange.getNumRows(), lastUsedRow - firstRow + 1));
      if (!rowCount) {
        allowed = [];
      } else {
        allowed = sourceSheet.getRange(firstRow, firstColumn, rowCount, sourceRange.getNumColumns())
          .getDisplayValues()
          .reduce(function (all, row) { return all.concat(row); }, []);
      }
      if (allowedCache) allowedCache.set(cacheKey, allowed);
    }
  } else {
    // Leave other validation types to the existing formula/error checks.
    return false;
  }

  const normalizedAllowed = new Set(allowed.map(normalizeDonationNameForValidation_).filter(Boolean));
  return !normalizedAllowed.has(name);
}

function readDonationsExportSheet_(ss, tabName) {
  const sheet = ss.getSheetByName(tabName);
  if (!sheet) throw new Error("Missing sheet tab: " + tabName);

  // Avoid getDataRange(): sheets often have formatting/validation far below
  // their actual data. Read only the used rectangle.
  const lastRow = sheet.getLastRow();
  const lastColumn = sheet.getLastColumn();
  if (lastRow < 2 || lastColumn < 1) return [];

  const range = sheet.getRange(1, 1, lastRow, lastColumn);
  const values = range.getValues();
  if (!values || values.length < 2) return [];

  const headers = values[0].map(function (h) { return String(h == null ? "" : h).trim(); });
  if (!headers.some(Boolean)) throw new Error("Missing headers in tab: " + tabName);

  const isDonations = tabName === DONATIONS_EXPORT_DONATIONS_TAB;
  const nameCol = isDonations ? headers.indexOf("שם מלא") : -1;
  let nameDisplay = null;
  let nameFormulas = null;
  let nameNotes = null;
  let nameValidations = null;
  const validationAllowedCache = new Map();

  // The expensive display/formula/note/validation reads are needed only for
  // the donations "שם מלא" column, not for every cell in the sheet.
  if (nameCol >= 0) {
    const nameRange = sheet.getRange(1, nameCol + 1, lastRow, 1);
    nameDisplay = nameRange.getDisplayValues();
    nameFormulas = nameRange.getFormulas();
    nameNotes = nameRange.getNotes();
    nameValidations = nameRange.getDataValidations();
  }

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
    row.__sourceRow = r + 1;

    if (nameCol >= 0) {
      const shown = String(nameDisplay[r][0] || "").trim();
      const formula = String(nameFormulas[r][0] || "");
      const note = String(nameNotes[r][0] || "");
      const errorPattern = /^#(?:N\/A|REF!|VALUE!|ERROR!|NAME\?|DIV\/0!|NUM!|NULL!|SPILL!|CALC!|FIELD!|BLOCKED!)/i;
      const validationError = donationNameViolatesValidation_(shown, nameValidations[r][0], validationAllowedCache);
      row.__nameCellDisplay = shown;
      row.__nameCellValidationError = validationError;
      row.__nameCellError = errorPattern.test(shown) || /^שגיאה(?:\b|:)/i.test(shown) || validationError;
      row.__nameCellFormula = formula;
      row.__nameCellNote = note;
    }
    rows.push(row);
  }
  return rows;
}

function readDonationsCalculations_(ss) {
  const sheet = ss.getSheetByName("חישובים");
  if (!sheet) throw new Error('Missing sheet tab: חישובים');
  const range = sheet.getRange(1, 1, Math.max(1, sheet.getLastRow()), 4);
  const values = range.getValues();
  const display = range.getDisplayValues();
  const rows = [];
  for (let r = 1; r < values.length; r++) {
    const name = String(display[r][0] || "").trim();
    if (!name) continue;
    rows.push({
      name: name,
      pledgeTotal: Number(values[r][1]) || 0,
      donationTotal: Number(values[r][2]) || 0,
      balance: Number(values[r][3]) || 0,
      sourceRow: r + 1
    });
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


/**
 * Install once from the Apps Script editor. Google Sheets remains the source
 * of truth; this pushes a secure snapshot to the Production D1 mirror.
 * Also installs a five-minute safety sync for formula/API-driven changes.
 */
function installDonationsSheetSyncTriggers() {
  const spreadsheet = SpreadsheetApp.openById(DONATIONS_EXPORT_SPREADSHEET_ID);
  const handlers = ["syncDonationsSheetToCloudflare"];
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (handlers.indexOf(trigger.getHandlerFunction()) !== -1) {
      ScriptApp.deleteTrigger(trigger);
    }
  });
  ScriptApp.newTrigger("syncDonationsSheetToCloudflare")
    .forSpreadsheet(spreadsheet)
    .onEdit()
    .create();
  ScriptApp.newTrigger("syncDonationsSheetToCloudflare")
    .timeBased()
    .everyMinutes(5)
    .create();
  return syncDonationsSheetToCloudflare();
}

/** Run manually at any time to force an immediate full sync. */
function syncDonationsSheetToCloudflare() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) {
    console.log("DONATIONS_SHEETS_SYNC_SKIPPED lock_busy");
    return { ok: false, skipped: true, reason: "lock_busy" };
  }
  try {
    const secret = PropertiesService.getScriptProperties().getProperty("SHEETS_SYNC_HMAC_SECRET");
    if (!secret) throw new Error("Missing SHEETS_SYNC_HMAC_SECRET Script Property");
    const ss = SpreadsheetApp.openById(DONATIONS_EXPORT_SPREADSHEET_ID);
    const payload = {
      donations: readDonationsExportSheet_(ss, DONATIONS_EXPORT_DONATIONS_TAB),
      pledges: readDonationsExportSheet_(ss, DONATIONS_EXPORT_PLEDGES_TAB),
      standingOrders: readDonationsExportSheet_(ss, DONATIONS_EXPORT_STANDING_ORDERS_TAB),
      calculations: readDonationsCalculations_(ss),
      generatedAt: new Date().toISOString()
    };
    const body = JSON.stringify(payload);
    const timestamp = String(Math.floor(Date.now() / 1000));
    const nonce = Utilities.getUuid().replace(/-/g, "");
    const digestBytes = Utilities.computeDigest(
      Utilities.DigestAlgorithm.SHA_256, body, Utilities.Charset.UTF_8
    );
    const digest = donationsSyncHex_(digestBytes);
    const message = timestamp + "." + nonce + "." + digest;
    const signatureBytes = Utilities.computeHmacSha256Signature(message, secret);
    const signature = Utilities.base64EncodeWebSafe(signatureBytes).replace(/=+$/, "");
    const response = UrlFetchApp.fetch(
      "https://hershkop-shul.pages.dev/api/internal/sheets-sync",
      {
        method: "post",
        contentType: "application/json",
        payload: body,
        headers: {
          "X-Sheets-Timestamp": timestamp,
          "X-Sheets-Nonce": nonce,
          "X-Sheets-Content-SHA256": digest,
          "X-Sheets-Signature": signature
        },
        muteHttpExceptions: true
      }
    );
    const status = response.getResponseCode();
    const responseText = response.getContentText();
    if (status < 200 || status >= 300) {
      throw new Error("Cloudflare sync failed HTTP " + status + ": " + responseText.slice(0, 200));
    }
    const result = JSON.parse(responseText);
    console.log("DONATIONS_SHEETS_SYNC_OK " + JSON.stringify({
      syncedAt: result.syncedAt,
      rowCounts: result.rowCounts
    }));
    return result;
  } finally {
    lock.releaseLock();
  }
}

function donationsSyncHex_(bytes) {
  return bytes.map(function (byte) {
    return (byte < 0 ? byte + 256 : byte).toString(16).padStart(2, "0");
  }).join("");
}
