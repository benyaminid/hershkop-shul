/**
 * Community birthday Adar rules (distinct from Chabad yahrzeit rules).
 * Simple-year Adar maps to Adar II in leap years. Adar I in leap years
 * maps to the single Adar in common years, except 30 Adar I -> 30 Shevat.
 */
const LEAP_REMAINDERS=new Set([0,3,6,8,11,14,17]);
const ADAR=new Set(["ADAR","ADAR_I","ADAR_II"]);
const MONTHS=Object.freeze({NISSAN:"Nisan",IYYAR:"Iyyar",SIVAN:"Sivan",TAMUZ:"Tamuz",AV:"Av",ELUL:"Elul",TISHREI:"Tishrei",CHESHVAN:"Cheshvan",KISLEV:"Kislev",TEVET:"Tevet",SHEVAT:"Shvat",ADAR:"Adar",ADAR_I:"Adar1",ADAR_II:"Adar2"});
export function isBirthdayHebrewLeapYear(year){if(!Number.isInteger(year)||year<1)throw new RangeError("Invalid Hebrew year");return LEAP_REMAINDERS.has(year%19)}
export function communityBirthdayHebrewDate(birth,targetYear){
 if(!birth||typeof birth!=="object")throw new TypeError("Birth date is required");
 const {hebrewYear,hebrewMonth,hebrewDay}=birth;
 if(!Number.isInteger(hebrewYear)||hebrewYear<5000||hebrewYear>6500)throw new RangeError("Invalid birth Hebrew year");
 if(!Number.isInteger(targetYear)||targetYear<=hebrewYear||targetYear>6500)throw new RangeError("Target year must be after birth year");
 if(!ADAR.has(hebrewMonth))throw new TypeError("This helper only handles Adar birthdays");
 if(!Number.isInteger(hebrewDay)||hebrewDay<1||hebrewDay>30)throw new RangeError("Invalid Hebrew day");
 const sourceLeap=isBirthdayHebrewLeapYear(hebrewYear),targetLeap=isBirthdayHebrewLeapYear(targetYear);
 if(hebrewMonth==="ADAR"&&sourceLeap)throw new RangeError("ADAR source month is invalid in a leap year");
 if((hebrewMonth==="ADAR_I"||hebrewMonth==="ADAR_II")&&!sourceLeap)throw new RangeError("ADAR_I/ADAR_II source month requires a leap year");
 if(hebrewDay===30&&(hebrewMonth==="ADAR"||hebrewMonth==="ADAR_II"))throw new RangeError("Day 30 is invalid in this Adar month");
 let month=hebrewMonth,day=hebrewDay;
 if(hebrewMonth==="ADAR")month=targetLeap?"ADAR_II":"ADAR";
 else if(hebrewMonth==="ADAR_I"){
  if(!targetLeap){month=hebrewDay===30?"SHEVAT":"ADAR";if(hebrewDay===30)day=30}
 }else if(hebrewMonth==="ADAR_II"&&!targetLeap)month="ADAR";
 return{hebrewYear:targetYear,hebrewMonth:month,hebrewDay:day};
}
function validGregorian(payload){
 if(!payload||!Number.isInteger(payload.gy)||!Number.isInteger(payload.gm)||!Number.isInteger(payload.gd))return null;
 const value=String(payload.gy).padStart(4,"0")+"-"+String(payload.gm).padStart(2,"0")+"-"+String(payload.gd).padStart(2,"0"),d=new Date(value+"T00:00:00.000Z");
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value?value:null;
}
export async function fetchCommunityBirthdayAdarOccurrences(events,{targetYears,fetchImpl=fetch}={}){
 if(!Array.isArray(events))throw new TypeError("events must be an array");
 if(!Array.isArray(targetYears)||!targetYears.length||targetYears.some(y=>!Number.isInteger(y)))throw new TypeError("targetYears must be a non-empty array of Hebrew years");
 if(typeof fetchImpl!=="function")throw new TypeError("fetchImpl must be a function");
 const output=[];
 for(const event of events){
  if(!event||typeof event.eventId!=="string"||!event.eventId.trim())throw new TypeError("eventId is required");
  if(event.type!=="BIRTHDAY")throw new TypeError("Only birthdays are supported");
  if(!ADAR.has(event.hebrewMonth))throw new TypeError("This adapter only handles Adar birthdays");
  for(const targetYear of targetYears){
   const date=communityBirthdayHebrewDate({hebrewYear:event.hebrewYear,hebrewMonth:event.hebrewMonth,hebrewDay:event.hebrewDay},targetYear),params=new URLSearchParams({cfg:"json",h2g:"1",strict:"1",hy:String(date.hebrewYear),hm:MONTHS[date.hebrewMonth],hd:String(date.hebrewDay)});
   const response=await fetchImpl("https://www.hebcal.com/converter?"+params.toString(),{method:"GET"});
   if(!response.ok){const error=new Error("Hebcal converter failed with HTTP "+response.status);error.status=response.status;throw error}
   const payload=await response.json(),occurrenceDate=validGregorian(payload);
   if(!occurrenceDate)throw new Error("Hebcal converter returned an invalid Gregorian date");
   output.push({eventId:event.eventId,type:"BIRTHDAY",occurrenceDate,hebrewYear:date.hebrewYear,hebrewMonth:date.hebrewMonth,hebrewDay:date.hebrewDay,hebrewDate:`${date.hebrewDay} ${MONTHS[date.hebrewMonth]} ${date.hebrewYear}`,age:targetYear-event.hebrewYear});
  }
 }
 return output.sort((a,b)=>a.occurrenceDate.localeCompare(b.occurrenceDate)||a.eventId.localeCompare(b.eventId));
}
