/**
 * Privacy-minimizing adapter for Hebcal's Yahrzeit + Anniversary REST API.
 * Only date fields, event type, and short synthetic request labels are sent.
 * No family names, person names, database IDs, emails, or other personal fields.
 *
 * API attribution: https://www.hebcal.com/home/1705/yahrzeit-anniversary-api
 * API-generated content is CC BY 4.0; the website must credit Hebcal.
 */
const API_URL = "https://www.hebcal.com/yahrzeit";
const MONTHS = Object.freeze({
  NISSAN:"Nisan", IYYAR:"Iyyar", SIVAN:"Sivan", TAMUZ:"Tamuz",
  AV:"Av", ELUL:"Elul", TISHREI:"Tishrei", CHESHVAN:"Cheshvan",
  KISLEV:"Kislev", TEVET:"Tevet", SHEVAT:"Shvat",
  ADAR:"Adar", ADAR_I:"Adar1", ADAR_II:"Adar2"
});
const CHUNK_SIZE = 40;

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === value;
}
function addGregorian(params, index, date) {
  if (!validDate(date)) throw new TypeError("Invalid Gregorian source date");
  const [year,month,day] = date.split("-");
  params.set("y"+index,year);
  params.set("m"+index,String(Number(month)));
  params.set("d"+index,String(Number(day)));
}
function addHebrew(params,index,event) {
  const month=MONTHS[event.hebrewMonth];
  if (!month || !Number.isInteger(event.hebrewDay) || event.hebrewDay<1 || event.hebrewDay>30 ||
      !Number.isInteger(event.hebrewYear) || event.hebrewYear<5000 || event.hebrewYear>6500) {
    throw new TypeError("Invalid explicit Hebrew source date");
  }
  params.set("hy"+index,String(event.hebrewYear));
  params.set("hm"+index,month);
  params.set("hd"+index,String(event.hebrewDay));
}
function needsManualReview(event) {
  if (event.dateStatus !== "COMPLETE") return "SOURCE_DATE_NOT_COMPLETE";
  if (event.type === "YAHRZEIT" && ["ADAR","ADAR_I","ADAR_II","AMBIGUOUS_ADAR"].includes(event.hebrewMonth)) {
    return "YAHRZEIT_ADAR_RULE_PENDING";
  }
  if (event.type === "BIRTHDAY" && event.dateOrigin === "EXPLICIT_HEBREW" &&
      event.hebrewMonth === "ADAR_I" && event.hebrewDay === 30) {
    return "ADAR_I_30_COMMUNITY_OVERRIDE_REQUIRED";
  }
  if (event.dateOrigin === "FROM_GREGORIAN" && event.afterSunset === "UNKNOWN") {
    return "SUNSET_STATUS_UNKNOWN";
  }
  return null;
}
function makeRequestChunk(events,years) {
  const params=new URLSearchParams({cfg:"json",v:"yahrzeit",years:String(years),hebdate:"on"});
  const byToken=new Map();
  events.forEach((event,offset)=>{
    const index=offset+1;
    const token="e"+index;
    byToken.set(token,event);
    params.set("n"+index,token);
    params.set("t"+index,event.type==="BIRTHDAY"?"Birthday":"Yahrzeit");
    if(event.dateOrigin==="EXPLICIT_HEBREW") addHebrew(params,index,event);
    else if(event.dateOrigin==="FROM_GREGORIAN") {
      addGregorian(params,index,event.gregorianDate);
      if(event.afterSunset==="YES") params.set("s"+index,"on");
    } else throw new TypeError("Unsupported dateOrigin");
  });
  return {body:params.toString(),byToken};
}

/**
 * Returns {occurrences, review}. Each event contains:
 * eventId, type, dateOrigin, dateStatus, and the applicable Gregorian or Hebrew date fields.
 * years is limited to 1..5. Hebcal defaults to the current Hebrew year.
 */
export async function fetchHebrewOccurrences(events,{fetchImpl=fetch,years=2}={}) {
  if(!Array.isArray(events)) throw new TypeError("events must be an array");
  if(!Number.isInteger(years)||years<1||years>5) throw new RangeError("years must be between 1 and 5");
  if(typeof fetchImpl!=="function") throw new TypeError("fetchImpl must be a function");
  const ready=[],review=[],seen=new Set(),occurrences=[],returned=new Set();
  for(const event of events) {
    if(!event || typeof event!=="object") throw new TypeError("Each event must be an object");
    if(typeof event.eventId!=="string"||!event.eventId.trim()) throw new TypeError("eventId is required");
    if(seen.has(event.eventId)) throw new TypeError("eventId values must be unique");
    seen.add(event.eventId);
    if(!["BIRTHDAY","YAHRZEIT"].includes(event.type)) throw new TypeError("Unsupported event type");
    const reason=needsManualReview(event);
    if(reason) review.push({eventId:event.eventId,status:"NEEDS_REVIEW",reason});
    else ready.push(event);
  }
  async function requestEvents(batch,requestYears) {
    const {body,byToken}=makeRequestChunk(batch,requestYears);
    const response=await fetchImpl(API_URL,{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body});
    if(!response.ok) {const error=new Error("Hebcal API request failed with HTTP "+response.status);error.status=response.status;throw error}
    const payload=await response.json();
    if(!payload || !Array.isArray(payload.items)) throw new Error("Hebcal API returned an invalid response");
    for(const item of payload.items) {
      const event=byToken.get(item.name);
      if(!event || !validDate(item.date)) continue;
      returned.add(event.eventId);
      occurrences.push({eventId:event.eventId,type:event.type,occurrenceDate:item.date,hebrewDate:item.hdate||null,anniversary:Number.isInteger(item.anniversary)?item.anniversary:null});
    }
  }
  for(let offset=0;offset<ready.length;offset+=CHUNK_SIZE) await requestEvents(ready.slice(offset,offset+CHUNK_SIZE),years);
  // Hebcal can omit individual entries from a multi-person response. Retry missing
  // entries one at a time with a wider range before declaring them unresolved.
  for(const event of ready.filter(x=>!returned.has(x.eventId))) {
    await requestEvents([event],Math.min(years+1,5));
    if(!returned.has(event.eventId)) review.push({eventId:event.eventId,status:"NEEDS_REVIEW",reason:"NO_OCCURRENCE_RETURNED"});
  }
  occurrences.sort((a,b)=>a.occurrenceDate.localeCompare(b.occurrenceDate)||a.eventId.localeCompare(b.eventId));
  return {occurrences,review};
}
