const LETTERS = [[400,"ת"],[300,"ש"],[200,"ר"],[100,"ק"],[90,"צ"],[80,"פ"],[70,"ע"],[60,"ס"],[50,"נ"],[40,"מ"],[30,"ל"],[20,"כ"],[10,"י"],[9,"ט"],[8,"ח"],[7,"ז"],[6,"ו"],[5,"ה"],[4,"ד"],[3,"ג"],[2,"ב"],[1,"א"]];
function numeral(value) {
  let n = value, out = "";
  if (n === 15) out = "טו";
  else if (n === 16) out = "טז";
  else {
    for (const [amount, letter] of LETTERS) {
      while (n >= amount) { out += letter; n -= amount; }
    }
  }
  return out.length === 1 ? out + "'" : out.slice(0, -1) + '"' + out.slice(-1);
}
export function hebrewYearLabel(value) {
  let raw = String(value ?? "").trim();
  if (!raw) return "";
  if (/^\d{4}$/.test(raw)) {
    const year = Number(raw);
    if (year >= 5000 && year <= 6500) return numeral(year % 1000);
  }
  raw = raw.replace(/״/g, '"').replace(/׳/g, "'").replace(/^ה['"]?(?=[א-תךםןףץ])/, "");
  const letters = raw.replace(/['"]/g, "");
  if (/^[א-תךםןףץ]+$/.test(letters)) return letters.length === 1 ? letters + "'" : letters.slice(0, -1) + '"' + letters.slice(-1);
  return raw;
}

export function hebrewDateLabel(value) {
  const raw = String(value ?? "").trim();
  return raw.replace(/\bAdar I\b/g,"Adar1").replace(/\bAdar II\b/g,"Adar2").replace(/ (5[0-9]{3})$/, (_, year) => " " + hebrewYearLabel(year));
}
