const SPREADSHEET_ID = "1Z9XiUOGSUB8zEEiyuAJHXgcTEg9f_hAq06-kR9vPWCE";
const SECRET_PROPERTY = "SHEETS_SYNC_HMAC_SECRET";
function doGet(e) {
  try {
    const p = (e && e.parameter) || {};
    const ts = String(p.ts || ""), nonce = String(p.nonce || ""), sig = String(p.sig || "");
    if (!/^\d{10}$/.test(ts) || !/^[A-Za-z0-9_-]{20,80}$/.test(nonce) || !sig) return output({error:"unauthorized"}, 401);
    if (Math.abs(Math.floor(Date.now()/1000) - Number(ts)) > 300) return output({error:"expired"}, 401);
    const secret = PropertiesService.getScriptProperties().getProperty(SECRET_PROPERTY);
    if (!secret) return output({error:"missing_secret"}, 500);
    const expected = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(ts + "." + nonce, secret)).replace(/=+$/,"");
    if (!constantTimeEqual(sig, expected)) return output({error:"unauthorized"}, 401);
    const cache = CacheService.getScriptCache(), key = "donations_nonce_" + nonce;
    if (cache.get(key)) return output({error:"replay"}, 401);
    cache.put(key, "1", 300);
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const donations = readSheet(ss, "תרומות", ["תאריך","שם מלא","סכום","צורת תשלום","באמצעות","הונפקה קבלה","הערות","קטגוריה","תרומה כללית","מידע גולמי"]);
    const pledges = readSheet(ss, "התחיבויות", ["תאריך","שנה","פרשה/חג","כיבוד","שם מלא","סכום","הערות","נשלח SMS"]);
    return output({donations:donations.map(r=>({date:r["תאריך"],name:r["שם מלא"],amount:r["סכום"],paymentMethod:r["צורת תשלום"],via:r["באמצעות"],receipt:r["הונפקה קבלה"],notes:r["הערות"],category:r["קטגוריה"],generalDonation:r["תרומה כללית"],raw:r["מידע גולמי"]})),pledges:pledges.map(r=>({date:r["תאריך"],year:r["שנה"],parsha:r["פרשה/חג"],refreshment:r["כיבוד"],name:r["שם מלא"],amount:r["סכום"],notes:r["הערות"],sms:r["נשלח SMS"]}))});
  } catch (err) { return output({error:String(err && err.message || err)}, 500); }
}
function readSheet(ss, name, expectedHeaders) {
  const sh = ss.getSheetByName(name);
  if (!sh) throw new Error("Sheet not found: " + name);
  const values = sh.getDataRange().getDisplayValues();
  if (!values.length) return [];
  const headers = values[0].map(x=>String(x).trim());
  expectedHeaders.forEach(h=>{if(headers.indexOf(h)<0)throw new Error("Missing column: "+h+" in "+name)});
  return values.slice(1).filter(row=>row.some(v=>String(v).trim()!=="")).map(row=>{
    const obj={};headers.forEach((h,i)=>obj[h]=row[i]??"");return obj;
  });
}
function constantTimeEqual(a,b) {
  if (a.length !== b.length) return false;
  let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;
}
function output(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}