async function getLottery(env) {
  if (!env.PRODUCT_IMAGES) throw new Error("LotteryStorageUnavailable");
  const object = await env.PRODUCT_IMAGES.get("weekly-lottery.json");
  if (!object) throw new Error("LotteryStorageUnavailable");
  const lottery = JSON.parse(await object.text());
  if (!lottery || !Array.isArray(lottery.nums) || lottery.nums.length !== 5 ||
      !lottery.registrations || typeof lottery.registrations !== "object" ||
      Array.isArray(lottery.registrations)) throw new Error("LotteryStorageInvalid");
  const numbers = lottery.nums.map(value => String(value));
  if (numbers.some(value => !/^[0-9]{1,4}$/.test(value)) || new Set(numbers).size !== 5) {
    throw new Error("LotteryConfigInvalid");
  }
  return { lottery, numbers };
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
    /^[\\p{L}\\p{M}][\\p{L}\\p{M}\\s'’-]*$/u.test(value.trim());
}

export async function onRequest({ request, env }) {
  try {
    const { lottery, numbers } = await getLottery(env);

    if (request.method === "GET") {
      const winners = numbers.map(number => {
        const registration = lottery.registrations[number] || null;
        return {
          number,
          registered: !!registration,
          firstName: registration?.firstName || "",
          lastName: registration?.lastName || ""
        };
      });
      return json({ winners });
    }

    if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

    const body = await request.json();
    const number = String(body?.number ?? "");
    const firstName = typeof body?.firstName === "string" ? body.firstName.trim() : "";
    const lastName = typeof body?.lastName === "string" ? body.lastName.trim() : "";

    if (!numbers.includes(number) || !validName(firstName) || !validName(lastName)) {
      return json({ error: "נא למלא שם פרטי ושם משפחה תקינים" }, 400);
    }
    if (lottery.registrations[number]) return json({ error: "הזכייה במספר זה כבר נרשמה" }, 409);

    lottery.registrations = {
      ...lottery.registrations,
      [number]: { firstName, lastName, registeredAt: new Date().toISOString() }
    };
    await env.PRODUCT_IMAGES.put("weekly-lottery.json", JSON.stringify(lottery), {
      httpMetadata: { contentType: "application/json; charset=utf-8", cacheControl: "no-store" }
    });
    return json({ success: true });
  } catch (error) {
    console.error("Winner registration failed:", error?.message || "UnknownError");
    return json({ error: "לא ניתן לטעון או לשמור את נתוני הזוכים כרגע" }, 503);
  }
}
