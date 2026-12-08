/**
 * Chabad yahrzeit Adar rules supplied and approved for this project.
 * Hebrew leap-year cycle: years 0,3,6,8,11,14,17 modulo 19.
 */
const LEAP_REMAINDERS = new Set([0,3,6,8,11,14,17]);
const ADAR_MONTHS = new Set(["ADAR","ADAR_I","ADAR_II"]);
const MONTH_NAMES = Object.freeze({
  NISSAN:"Nisan", IYYAR:"Iyyar", SIVAN:"Sivan", TAMUZ:"Tamuz",
  AV:"Av", ELUL:"Elul", TISHREI:"Tishrei", CHESHVAN:"Cheshvan",
  KISLEV:"Kislev", TEVET:"Tevet", SHEVAT:"Shvat",
  ADAR:"Adar", ADAR_I:"Adar1", ADAR_II:"Adar2"
});
export function isHebrewLeapYear(year) {
  if(!Number.isInteger(year)||year<1) throw new RangeError("Invalid Hebrew year");
  return LEAP_REMAINDERS.has(year%19);
}
/**
 * Death date fields: {hebrewYear,hebrewMonth,hebrewDay}.
 * Returns the community yahrzeit date in targetHebrewYear.
 */
export function chabadYahrzeitHebrewDate(death,targetHebrewYear) {
  if(!death||typeof death!=="object") throw new TypeError("death date is required");
  const {hebrewYear,hebrewMonth,hebrewDay}=death;
  if(!Number.isInteger(hebrewYear)||hebrewYear<5000||hebrewYear>6500) throw new RangeError("Invalid death Hebrew year");
  if(!Number.isInteger(targetHebrewYear)||targetHebrewYear<=hebrewYear||targetHebrewYear>6500) throw new RangeError("Target year must be after death year");
  if(!MONTH_NAMES[hebrewMonth]) throw new TypeError("Unsupported Hebrew month");
  if(!Number.isInteger(hebrewDay)||hebrewDay<1||hebrewDay>30) throw new RangeError("Invalid Hebrew day");
  const targetLeap=isHebrewLeapYear(targetHebrewYear);
  let month=hebrewMonth;
  let day=hebrewDay;

  if(hebrewMonth==="ADAR_I" && hebrewDay===30 && !targetLeap) {
    month="SHEVAT";
    day=30;
  } else if(ADAR_MONTHS.has(hebrewMonth)) {
    if(targetLeap) {
      if(hebrewMonth==="ADAR") month="ADAR_I";
    } else {
      month="ADAR";
    }
  }
  return {hebrewYear:targetHebrewYear,hebrewMonth:month,hebrewDay:day};
}
function validGregorianParts(payload) {
  if(!payload||!Number.isInteger(payload.gy)||!Number.isInteger(payload.gm)||!Number.isInteger(payload.gd)) return null;
  const date=String(payload.gy).padStart(4,"0")+"-"+String(payload.gm).padStart(2,"0")+"-"+String(payload.gd).padStart(2,"0");
  const parsed=new Date(date+"T00:00:00.000Z");
  if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==date) return null;
  return date;
}
/**
 * Convert community-specific Adar yahrzeit dates to Gregorian occurrences.
 * The request contains only Hebrew date components and no person/family data.
 */
export async function fetchChabadAdarYahrzeitOccurrences(events,{targetYears,fetchImpl=fetch}={}) {
  if(!Array.isArray(events)) throw new TypeError("events must be an array");
  if(!Array.isArray(targetYears)||!targetYears.length||targetYears.some(y=>!Number.isInteger(y))) {
    throw new TypeError("targetYears must be a non-empty array of Hebrew years");
  }
  if(typeof fetchImpl!=="function") throw new TypeError("fetchImpl must be a function");
  const output=[];
  for(const event of events) {
    if(!event||typeof event.eventId!=="string"||!event.eventId.trim()) throw new TypeError("eventId is required");
    if(event.type!=="YAHRZEIT") throw new TypeError("Only yahrzeit events are supported");
    if(!ADAR_MONTHS.has(event.hebrewMonth)) throw new TypeError("This adapter only handles Adar yahrzeits");
    for(const targetYear of targetYears) {
      const date=chabadYahrzeitHebrewDate({
        hebrewYear:event.hebrewYear,
        hebrewMonth:event.hebrewMonth,
        hebrewDay:event.hebrewDay
      },targetYear);
      const params=new URLSearchParams({
        cfg:"json",h2g:"1",strict:"1",
        hy:String(date.hebrewYear),
        hm:MONTH_NAMES[date.hebrewMonth],
        hd:String(date.hebrewDay)
      });
      const response=await fetchImpl("https://www.hebcal.com/converter?"+params.toString(),{method:"GET"});
      if(!response.ok) {
        const error=new Error("Hebcal converter request failed with HTTP "+response.status);
        error.status=response.status;
        throw error;
      }
      const payload=await response.json();
      const occurrenceDate=validGregorianParts(payload);
      if(!occurrenceDate) throw new Error("Hebcal converter returned an invalid Gregorian date");
      output.push({
        eventId:event.eventId,
        type:"YAHRZEIT",
        occurrenceDate,
        hebrewYear:date.hebrewYear,
        hebrewMonth:date.hebrewMonth,
        hebrewDay:date.hebrewDay,
        hebrewDate:payload.hebrew||null
      });
    }
  }
  return output.sort((a,b)=>a.occurrenceDate.localeCompare(b.occurrenceDate)||a.eventId.localeCompare(b.eventId));
}
