/**
 * Torah aliyah roster rules.
 *
 * Input events must already have their occurrence date resolved to the local
 * Gregorian civil date after applying the approved Hebrew-calendar/sunset rules.
 * Age must be calculated from the Hebrew birthday, not from Gregorian years.
 */

const TRIBAL_ORDER = Object.freeze({ COHEN: 0, LEVI: 1, ISRAEL: 2, UNKNOWN: 3 });

function parseCivilDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new TypeError("eventDate must be YYYY-MM-DD");
  }
  const date = new Date(value + "T00:00:00.000Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new RangeError("eventDate is not a valid Gregorian date");
  }
  return date;
}

/**
 * Project rule: an event on Shabbat belongs to that Shabbat; all other
 * weekdays, including Friday and Sunday, belong to the immediately preceding
 * Shabbat.
 */
export function previousShabbatDate(eventDate) {
  const date = parseCivilDate(eventDate);
  const weekday = date.getUTCDay(); // Sunday=0 ... Shabbat=6
  const daysBack = weekday === 6 ? 0 : weekday + 1;
  date.setUTCDate(date.getUTCDate() - daysBack);
  return date.toISOString().slice(0, 10);
}

function requiredString(value, name) {
  if (typeof value !== "string" || !value.trim()) throw new TypeError(name + " is required");
  return value.trim();
}

function addCandidate(roster, event, person, reasonCode) {
  const key = event.shabbatDate + "|" + event.familyId + "|" + person.personId;
  let entry = roster.get(key);
  if (!entry) {
    const tribalStatus = person.tribalStatus || "UNKNOWN";
    entry = {
      shabbatDate: event.shabbatDate,
      familyId: event.familyId,
      familyName: event.familyName,
      personId: person.personId,
      personName: person.personName,
      tribalStatus,
      needsReview: tribalStatus === "UNKNOWN",
      reasons: []
    };
    roster.set(key, entry);
  }
  entry.reasons.push({
    code: reasonCode,
    eventType: event.eventType,
    eventDate: event.eventDate,
    hebrewDate: event.hebrewDate || null,
    subjectPersonId: event.subjectPersonId,
    subjectName: event.subjectName
  });
}

/**
 * Build a deduplicated roster from already-resolved annual events.
 *
 * Event shape:
 * {
 *   familyId, familyName, eventType: "BIRTHDAY"|"YAHRZEIT", eventDate,
 *   subjectRole: "HEAD"|"SPOUSE"|"CHILD"|"DECEASED_PARENT",
 *   subjectPersonId, subjectName, subjectGender, ageOnEvent,
 *   head: { personId, personName, tribalStatus },
 *   subjectTribalStatus? // required for a qualifying adult son
 * }
 *
 * Birthday policy:
 * - Head, spouse, daughter, and boy under 13: head of household is listed.
 * - A male child on/after his 13th Hebrew birthday is listed instead of his
 *   father for that event.
 * - If another event in the same family maps to the same Shabbat and requires
 *   the father, the father is also listed.
 * - Yahrzeit events list the head of household.
 */
export function buildAliyahRoster(events) {
  if (!Array.isArray(events)) throw new TypeError("events must be an array");
  const roster = new Map();

  for (const raw of events) {
    if (!raw || typeof raw !== "object") throw new TypeError("Each event must be an object");
    const familyId = requiredString(raw.familyId, "familyId");
    const familyName = requiredString(raw.familyName, "familyName");
    const eventType = raw.eventType;
    if (!["BIRTHDAY", "YAHRZEIT"].includes(eventType)) throw new TypeError("Unsupported eventType");
    const eventDate = requiredString(raw.eventDate, "eventDate");
    const shabbatDate = previousShabbatDate(eventDate);
    const subjectRole = raw.subjectRole;
    if (!["HEAD", "SPOUSE", "CHILD", "DECEASED_PARENT"].includes(subjectRole)) {
      throw new TypeError("Unsupported subjectRole");
    }
    const head = raw.head;
    if (!head || typeof head !== "object") throw new TypeError("head is required");
    const headPerson = {
      personId: requiredString(head.personId, "head.personId"),
      personName: requiredString(head.personName, "head.personName"),
      tribalStatus: head.tribalStatus || "UNKNOWN"
    };
    const event = {
      familyId, familyName, eventType, eventDate, shabbatDate,
      subjectRole,
      subjectPersonId: raw.subjectPersonId || null,
      subjectName: raw.subjectName || null
    };

    if (eventType === "YAHRZEIT") {
      addCandidate(roster, event, headPerson, "HEAD_FOR_YAHRZEIT");
      continue;
    }

    const adultSonBirthday =
      subjectRole === "CHILD" &&
      raw.subjectGender === "M" &&
      Number.isInteger(raw.ageOnEvent) &&
      raw.ageOnEvent >= 13;

    if (adultSonBirthday) {
      const son = {
        personId: requiredString(raw.subjectPersonId, "subjectPersonId"),
        personName: requiredString(raw.subjectName, "subjectName"),
        tribalStatus: raw.subjectTribalStatus || "UNKNOWN"
      };
      addCandidate(roster, event, son, "SON_BIRTHDAY_FROM_13");
    } else {
      addCandidate(roster, event, headPerson, "HEAD_FOR_FAMILY_BIRTHDAY");
    }
  }

  return [...roster.values()].map(entry => ({
    ...entry,
    reasons: entry.reasons.sort((a,b) =>
      a.eventDate.localeCompare(b.eventDate) ||
      a.code.localeCompare(b.code)
    )
  })).sort((a,b) =>
    a.shabbatDate.localeCompare(b.shabbatDate) ||
    (TRIBAL_ORDER[a.tribalStatus] ?? 9) - (TRIBAL_ORDER[b.tribalStatus] ?? 9) ||
    a.familyName.localeCompare(b.familyName, "he") ||
    a.personName.localeCompare(b.personName, "he")
  );
}
