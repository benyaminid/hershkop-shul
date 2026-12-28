async function getAllowedNumbers(request, env) {
  let values = null;
  if (env.PRODUCT_IMAGES) {
    const object = await env.PRODUCT_IMAGES.get("weekly-lottery.json");
    if (object) {
      const lottery = JSON.parse(await object.text());
      values = lottery?.nums;
    }
  }
  if (!values) {
    const response = await fetch(new URL("/site.json", request.url), { cache: "no-store" });
    if (!response.ok) throw new Error("LotteryConfigUnavailable");
    const site = await response.json();
    values = site?.winners?.nums;
  }
  if (!Array.isArray(values) || values.length !== 5) throw new Error("LotteryConfigInvalid");
  const numbers = values.map((value) => String(value));
  if (numbers.some((value) => !/^[0-9]{1,4}$/.test(value)) || new Set(numbers).size !== 5) {
    throw new Error("LotteryConfigInvalid");
  }
  return new Set(numbers);
}

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer"
  }
});

function validName(value) {
  return typeof value === "string" &&
    value.trim().length > 0 &&
    value.trim().length <= 50 &&
    /^[\p{L}\p{M}][\p{L}\p{M}\s'’-]*$/u.test(value.trim());
}

export async function onRequest({ request, env }) {
  if (request.method === "GET") {
    try {
      const allowedNumbers = await getAllowedNumbers(request, env);
      if (!env.PRODUCT_IMAGES) throw new Error("WinnerStorageUnavailable");
      const object = await env.PRODUCT_IMAGES.get("weekly-lottery.json");
      if (!object) throw new Error("WinnerStorageUnavailable");
      const lottery = JSON.parse(await object.text());
      const registrations = lottery?.registrations && typeof lottery.registrations === "object" && !Array.isArray(lottery.registrations)
        ? lottery.registrations : {};
      const winners = Array.from(allowedNumbers).map(number => {
        const registration = registrations[number] || null;
        return {
          number,
          registered: !!registration,
          firstName: registration?.firstName || "",
          lastName: registration?.lastName || ""
        };
      });
      return json({ winners });
    } catch (error) {
      console.error("Winner status lookup failed:", error?.message || "UnknownError");
      return json({ error: "Unable to load winner status", diagnostic: error?.message || "UnknownError" }, 503);
    }
  }

  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const body = await request.json();
    const number = String(body?.number ?? "");
    const allowedNumbers = await getAllowedNumbers(request, env);
    const firstName = body?.firstName?.trim();
    const lastName = body?.lastName?.trim();

    if (!allowedNumbers.has(number) || !validName(firstName) || !validName(lastName)) {
      return json({ error: "נא למלא שם פרטי ושם משפחה תקינים" }, 400);
    }

    if (!env.PRODUCT_IMAGES) throw new Error("WinnerStorageUnavailable");
    const object = await env.PRODUCT_IMAGES.get("weekly-lottery.json");
    if (!object) throw new Error("WinnerStorageUnavailable");
    const lottery = JSON.parse(await object.text());
    if (!lottery || !Array.isArray(lottery.nums) ||
        !lottery.registrations || typeof lottery.registrations !== "object" ||
        Array.isArray(lottery.registrations)) {
      throw new Error("LotteryStorageInvalid");
    }
    if (!lottery.nums.map(String).includes(number)) {
      return json({ error: "המספר אינו שייך להגרלה הנוכחית" }, 400);
    }
    if (lottery.registrations[number]) return json({ error: "הזכייה במספר זה כבר נרשמה" }, 409);
    lottery.registrations = {
      ...lottery.registrations,
      [number]: { firstName, lastName, registeredAt: new Date().toISOString() }
    };
    await env.PRODUCT_IMAGES.put("weekly-lottery.json", JSON.stringify(lottery), {
      httpMetadata: { contentType: "application/json; charset=utf-8", cacheControl: "no-store" }
    });
    try {
      const key = "gift-eligibility-history.json";
      const stored = await env.PRODUCT_IMAGES.get(key);
      const history = stored ? JSON.parse(await stored.text()) : { fathers: [], birthdays: [] };
      if (!Array.isArray(history.fathers)) history.fathers = [];
      const sourceId = "fathers:" + number + ":" + String(lottery.date || lottery.wk || "");
      if (!history.fathers.some(item => item.sourceId === sourceId)) {
        history.fathers.push({ sourceId, name: firstName + " " + lastName, number, amount: 50, createdAt: new Date().toISOString(), parsha: String(lottery.parsha || lottery.wk || "") });
        await env.PRODUCT_IMAGES.put(key, JSON.stringify(history), { httpMetadata: { contentType: "application/json; charset=utf-8", cacheControl: "no-store" } });
      }
    } catch (historyError) {
      console.error("Winner gift history write failed:", historyError?.message || "UnknownError");
    }
    return json({ success: true });
  } catch (error) {
    console.error("Winner registration failed:", error?.message || "UnknownError");
    return json({ error: "לא ניתן לשמור כרגע. נסו שוב מאוחר יותר" }, 503);
  }
}
