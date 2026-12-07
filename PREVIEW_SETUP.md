# סביבת Preview – הרשקופ-שול

עודכן לאחרונה: 07.12.2026 09:40 (שעון ישראל)

## כתובות וענפים
- Production: https://hershkop-shul.pages.dev (ענף `main`).
- Preview: https://preview.hershkop-shul.pages.dev (ענף `preview`).
- פרויקט Cloudflare Pages: `hershkop-shul`; ענף Production מוגדר `main`.
- כל העבודה על מערכת המשפחות נעשית ב-`preview` בלבד. אין למזג ל-`main` או לשנות Production ללא אישור מפורש.

## משאבים מבודדים
- D1 Preview: `hershkop-family-preview`, UUID `96aed722-8eba-42f8-b8ce-ed16cdee9549`, אזור WEUR.
- Pages Preview binding: `FAMILY_DB` אל D1 זה.
- R2 Preview: `hershkop-shul-preview`; תמונות ותוכן בדיקה מבודדים מ-Production.
- Airtable Preview: `appVHt4cPej13ek5a`; אינו מקור האמת של מערכת המשפחות.
- אין binding של D1 המשפחות ב-Production, ולא הועתקו אליו נתוני משפחות.

## משתני Cloudflare Preview שנבדקו
ברשימת משתני Preview של Pages מופיעים:
- `GOOGLE_CLIENT_ID` – מוגדר כ-Plain text.
- `PREVIEW_MODE` – מוגדר.
- `SHEETS_SYNC_ACTOR_EMAIL` – מוגדר.
- `AIRTABLE_BASE_ID`, `AIRTABLE_TABLE_NAME` – מוגדרים.

ברשימה שנבדקה לא הופיעו הסודות הבאים:
- `ADMIN_PASSWORD` ו-`ADMIN_SESSION_SECRET` – נדרשים לכניסת הסיסמה הישנה לממשק הניהול; יש להגדיר ערכים נפרדים וחזקים ל-Preview בלבד ב-Cloudflare Pages > Settings > Variables and Secrets > Preview.
- `SHEETS_SYNC_HMAC_SECRET` – נדרש לייבוא המאובטח; יש להגדיר אותו גם ב-Apps Script Script Properties תחת `D1_SYNC_HMAC_SECRET`, באותו ערך. יש להשתמש בסוד אקראי של 32 תווים לפחות. אין להעביר סודות בצ'אט או לשמור אותם ב-GitHub.

אין צורך ב-Google OAuth Client Secret עבור Google Identity Services. יש לוודא ב-Google Cloud שה-origin המורשה הוא בדיוק:
`https://preview.hershkop-shul.pages.dev`

## מצב Google Sign-In והרשאות
- `GOOGLE_CLIENT_ID` קיים בהגדרות Preview.
- D1 מכיל רשומת מנהל פעילה אחת, והשאילתה אימתה התאמה לכתובת המנהל שהוגדרה על ידי בעל האתר; כתובת המייל אינה מתועדת כאן.
- אימות Google ID Token, בדיקת חתימה/JWKS, issuer, audience, תפוגה, email_verified ו-nonce חד-פעמי ממומשים בקוד.
- session נשמר כ-hash ב-D1 וה-cookie מוגדר HttpOnly, Secure ו-SameSite=Lax.
- משתמש Google שאינו מנהל פעיל או חבר קהילה שאושר במפורש אינו מקבל session.
- יש לבצע בדיקת דפדפן חיה של התחברות מנהל ושל חסימת חשבון לא מורשה לאחר שהפריסה זמינה.

## מצב D1 שנבדק ב-07.12.2026
- סכמת הטבלאות, האינדקסים וה-triggers קיימת.
- `admin_users`: רשומה אחת.
- `families`, `persons`, `user_permissions`, `deceased_parents`, `event_occurrences`, `audit_log`: אפס רשומות.
- לכן אין עדיין מידע אישי של משפחות ב-D1 ואין אירועים שנתיים להצגה.
- אזכרות נשארות בממשק מנהלים ייעודי בלבד ואינן מוחזרות ב-API הציבורי או באזור האישי.

## ייבוא Google Sheets – חסום עד השלמת הכנה
מקור הייבוא המתוכנן הוא הגיליון `תגובות לטופס 1`, טווח `A1:AY71`. קובץ Apps Script הוא `family-system/sheets_to_d1_sync.gs`.

לפני ייבוא יש:
1. לקרוא את כותרות הגיליון בפועל ולבנות `FAMILY_IMPORT_MAPPING_JSON` מפורש. אין לנחש עמודות.
2. לאמת את מפתח הכפילויות `dedupeColumns` ואת עמודת הזמן אם קיימת.
3. להריץ `previewFamilyImport()` בלבד, לבדוק את 70 שורות הנתונים, כפילויות, שורות לבדיקה, מספר משפחות/אנשים/הרשאות ותאריכים.
4. לבדוק בנפרד את מיפוי ההורים/האזכרות ואת קישורי ההורות הביולוגיים. אין להניח קשרים שלא מופיעים במקור.
5. להשאיר `D1_IMPORT_ENABLED=false` עד שהמיפוי והתצוגה המקדימה נבדקו. אין להפעיל ייבוא מתוך ניחוש או על בסיס כותרות לא מאומתות.
6. להגדיר את HMAC secret ב-Cloudflare Preview וב-Apps Script Script Properties לפני שליחה.
7. לאחר ייבוא בדיקה, לאשר ידנית כל משפחה וכל חשבון Google במסך `family-admin.html`. כל הרשאה מיובאת במצב `PENDING_ADMIN` ולא פעילה.

Endpoint:
`POST https://preview.hershkop-shul.pages.dev/api/family/import/sheets`

## אירועים, ימי הולדת ואזכרות
- מנועי חישוב אירועים נמצאים ב-`functions/_family/`; כללי יום הולדת וכללי יארצייט לפי מנהג חב"ד מופרדים.
- בקשות Hebcal אינן כוללות שמות, כתובות מייל או מזהי משפחה/אדם.
- אירועים מחושבים נכתבים תחילה ל-staging ומוחלפים אטומית; מקרים עמומים עוברים לתור בדיקה.
- פרסום יום הולדת דורש opt-in מפורש `publish_birthday=1`, משפחה מאושרת ו-session מורשה.
- אירועי YAHRZEIT פרטיים למנהלים בלבד. אין לפרסם אותם בקהילה.
- לא ניתן להציג עדיין אירועים כי D1 המשפחות ריק.

## בדיקות ופריסה
- ב-06.12.2026 בדיקת GitHub Actions האחרונה לענף Preview הסתיימה בהצלחה.
- פריסת Cloudflare Pages האחרונה שנבדקה לענף `preview` הסתיימה ב-`success`.
- בדיקות דפדפן חיות, אימות origin ב-Google Cloud, בדיקת הייבוא והפקת אירועים מנתונים אמיתיים עדיין לא הושלמו.
- כל שינוי עתידי מחייב עדכון README, חותמת הזמן בתפריט וגרסת המטמון ב-`sw.js`.
