# פריסה, תשתיות ובדיקות

## מאגר וענפים
- GitHub: [benyaminid/hershkop-shul](https://github.com/benyaminid/hershkop-shul).
- Production: ענף `main`, אתר [hershkop-shul.pages.dev](https://hershkop-shul.pages.dev/).
- Preview: ענף `preview`, אתר [preview.hershkop-shul.pages.dev](https://preview.hershkop-shul.pages.dev/).
- ברירת המחדל לכל שינוי היא `main`/Production. אין לשנות את `preview` ללא בקשה מפורשת.
- כל commit ל-`main` מפעיל פריסת Cloudflare Pages. יש לאגד שינויים ל-commit אחד כשאפשר.

## Cloudflare
- Pages project: `hershkop-shul`.
- Cloudflare Dashboard: https://dash.cloudflare.com/
- Pages Functions נמצאות בתיקיית `functions/`.\n- Worker `hershkop-bulletin-scheduler` בודק בכל דקה פרסום עלון מתוזמן מול R2 `hershkop-product-images`; קוד המקור נמצא ב-`workers/bulletin-scheduler.js`.
- R2 ו-D1 הם חלק ממקורות הנתונים; ראו [DATABASE.md](DATABASE.md).
- אין להניח שהגדרות Build, bindings, secrets או מכסות נשארו כפי שתועדו בעבר. יש לבדוק בחשבון לפני שינוי.

## כללי פריסה
1. לפני שינוי בדוק את HEAD של `main`, את הקבצים הרלוונטיים ואת השינויים שנכנסו מאז העבודה הקודמת.
2. שמור על שינוי ממוקד. אין לשכתב רכיבים שאינם קשורים.
3. לאחר שינוי קוד/תוכן באתר, עדכן את חותמת הזמן בתפריט `index.html` לפי שעון ישראל ואת שורת העדכון ב-README.
4. כאשר קובצי האתר/נכסים שמנוהלים ב-Service Worker משתנים, הגדל את גרסת המטמון ב-`sw.js` ועדכן את תווית הגרסה באתר כך שתתאים. שינוי תיעוד בלבד אינו מצריך שינוי מטמון.
5. בדוק תחביר, JSON, נתיבים, סדר טעינת scripts, הרשאות ו-fallback.
6. אמת את סטטוס פריסת Cloudflare לפני דיווח שהפריסה הסתיימה.
7. בדוק באתר החי רק מה שבוצע בפועל; אל תציג בדיקה סטטית כאימות דפדפן.

## PWA ומטמון
קבצים מרכזיים:
- `manifest.webmanifest`
- `sw.js`
- `icons/`
- קישורי טעינה וגרסת האתר ב-`index.html`

בכל שינוי בקובץ סטטי יש לבדוק אם הוא מנוהל במטמון Service Worker. אין לשמור מידע אישי או תשובות API פרטיות במטמון ציבורי. לאחר שינוי אייקון יש לבדוק התקנה בפועל באנדרואיד ובמכשירים רלוונטיים.

## גיבוי
Worker `hershkop-d1-backup` מגבה לפי התיעוד את מסדי Production ל-R2 פרטי. פרטים, שמות buckets ותהליך שחזור נמצאים ב-[DATABASE.md](DATABASE.md). אין להניח שגיבוי הצליח בלי לבדוק ריצה וקובץ dump.

## הרשאות
- GitHub: קריאה וכתיבה למאגר ולענף הרלוונטי.
- Cloudflare: הרשאות נפרדות ל-Pages, Functions, R2, D1 ו-Secrets לפי הצורך.
- Google Sheets/Apps Script: הרשאות נפרדות לקריאת נתוני תרומות/התחייבויות.
- Airtable אינו חיבור פעיל ל-Production.
אין להעביר tokens או secrets בטקסט רגיל. הרשאת GitHub לבדה אינה מעניקה גישה לנתוני Cloudflare או Google.

## בדיקות לפני ואחרי שינוי
לפני:
- לקרוא קוד ונתונים פעילים, לא רק README.
- לבדוק שימושי API, bindings, fallback ושינויים מקבילים של עורכים אחרים.
- לזהות פעולות בלתי הפיכות או שינויי הרשאות.

אחרי:
- בדיקת תחביר JavaScript/JSON.
- בדיקת קישורים ונתיבים.
- בדיקת API והרשאות בלי לשנות נתוני אמת.
- בדיקת RTL, מובייל ו-PWA לפי היקף השינוי.
- בדיקת fallback ותאימות לאחור.
- אימות פריסה ובדיקה חיה, אם ניתן.
- עדכון המסמכים המתאימים ו-[CHANGELOG.md](CHANGELOG.md).

אין לרשום זוכה פיקטיבי, לבצע הפחתת מלאי או ליצור הזמנה אמיתית לצורך בדיקה.
