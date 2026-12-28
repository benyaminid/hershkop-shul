import { hebrewYearLabel } from "../../_lib/hebrew-year.js";
import { json, isAdmin } from "../../_lib/admin-auth.js";

function dateLabel(value) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString("he-IL", { timeZone: "Asia/Jerusalem", dateStyle: "short", timeStyle: "short" }) : "";
}
export async function onRequest({ request, env }) {
  if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
  if (!(await isAdmin(request, env))) return json({ error: "נדרשת התחברות מנהל" }, 401);
  if (!env.PRODUCT_IMAGES) return json({ error: "אחסון היסטוריית הזכיות אינו זמין" }, 503);
  try {
    const object = await env.PRODUCT_IMAGES.get("gift-eligibility-history.json");
    const history = object ? JSON.parse(await object.text()) : { fathers: [], birthdays: [] };
    const present = (item, kind) => ({
      name: String(item.name || ""),
      detail: kind === "fathers" ? "מספר זכייה " + String(item.number || "") : "יום הולדת · גיל " + String(item.age || ""),
      parsha: kind === "fathers" ? String(item.parsha || "") : "",
      year: item.createdAt && Number.isFinite(new Date(item.createdAt).getTime()) ? hebrewYearLabel(new Intl.DateTimeFormat("he-IL-u-ca-hebrew", { timeZone: "Asia/Jerusalem", year: "numeric" }).format(new Date(item.createdAt))) : "",
      dateLabel: dateLabel(item.createdAt)
    });
    return json({
      fathers: (Array.isArray(history.fathers) ? history.fathers : []).map(item => present(item, "fathers")).reverse(),
      birthdays: (Array.isArray(history.birthdays) ? history.birthdays : []).map(item => present(item, "birthdays")).reverse()
    });
  } catch (error) {
    console.error("Admin gift history read failed:", error?.message || "UnknownError");
    return json({ error: "לא ניתן לטעון את היסטוריית הזכיות" }, 503);
  }
}
