# סביבת Preview – הרשקופ-שול

עודכן לאחרונה: 07.12.2026 12:22 (שעון ישראל)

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
- חשבון מנהל פעיל מקבל הרשאת ADMIN. כל חשבון אחר חייב להופיע ברשימת המיילים המאושרת ב-D1 Preview כדי לקבל session מסוג COMMUNITY_USER או FAMILY_USER.
- חבר קהילה שטרם קיבל הרשאת משפחה יכול להתחבר ולצפות רק ברשימת ימי ההולדת המשותפים; אין לו גישה לאזור האישי, לעריכת נתוני משפחה או לעמודי מנהלים.
- הרשאת FAMILY_USER מחייבת בנוסף אישור מנהל מפורש ב-user_permissions ומשפחה מאושרת; בכל בקשה נבדקת מחדש גם נוכחות המייל ברשימת ההרשאות.
- יש לבצע בדיקת דפדפן חיה של התחברות מנהל ושל חסימת חשבון לא מורשה לאחר שהפריסה זמינה.

## רשימת מיילים מורשית להתחברות (07.12.2026)
- נטענו 68 כתובות תקינות וייחודיות מעמודת "דואר אלקטרוני" בלבד בגיליון `תגובות לטופס 1`.
- כפילות אחת אוחדה לפי ההופעה המאוחרת. רשומה אחת בפורמט שגוי הושארה בחוץ ולא תוקנה בניחוש.
- הנתונים נשמרים בטבלת `community_login_allowlist` ב-D1 Preview בלבד. אין API ציבורי לקריאת הרשימה.
- `community_auth_sessions` שומרת sessions למורשים שטרם אושרה להם הרשאת משפחה. הרשאות אלה מאפשרות רק צפייה ברשימת ימי ההולדת המשותפים, לא עריכת משפחה או ניהול.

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


## בדיקת הרשאות מייל (07.12.2026 12:22)
- בוצע ייבוא של 68 כתובות תקינות וייחודיות לטבלת allowlist פרטית ב-D1 Preview. כתובת פגומה אחת הוחרגה; כתובת כפולה אוחדה.
- התחברות Google מאומתת בשרת מול Google ID Token, nonce חד-פעמי וכתובת email_verified.
- חשבון שאינו מנהל ואינו נמצא ב-allowlist נדחה ב-HTTP 403 לפני יצירת session.
- מורשה ללא הרשאת משפחה מקבל COMMUNITY_USER עם session בטבלה נפרדת; הרשאה זו אינה מאפשרת פעולות משפחה או ניהול.
- לא שונו Production, main, או הגדרות OAuth ב-Google Cloud.
- נדרשת בדיקת דפדפן חיה לשני מצבים: מייל מורשה ומייל שאינו ברשימה.


## ייבוא קובץ המתפללים (v111)
- פתח כמנהל את `family-import.html` בסביבת Preview ובחר את קובץ ה-XLSX המקורי. התצוגה המקדימה מציגה ספירות בלבד.
- לחיצה על ייבוא שולחת שדות מותרים בלבד ל-`/api/family/admin/import`. הייבוא משתמש ב-`writeFamilyBatch` ומדלג על שורות שכבר קיימות לפי `source_mappings`.
- כפילויות לפי כתובת מייל מאוחדות לפי חותמת הזמן העדכנית; רשומה ללא מייל תקין נשמרת ללא הרשאת התחברות.
- כל משפחה דורשת אישור מנהל בנפרד לפני הופעה בציבור. שיתוף יום הולדת הוא opt-in ואינו מופעל בייבוא.
