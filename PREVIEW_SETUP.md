# סביבת Preview – הרשקופ-שול

## כתובות ופריסה

- Production: https://hershkop-shul.pages.dev (ענף `main`).
- Preview: https://preview.hershkop-shul.pages.dev (ענף `preview`).
- Cloudflare Pages מוגדר לפרוס ענפי Preview אוטומטית. `main` נשאר ענף הייצור.
- אין למזג את `preview` אל `main` בלי בדיקה ואישור מפורש של בעל האתר.

## משאבים מבודדים שהוקמו

- R2 Preview bucket: `hershkop-shul-preview`.
- Binding בסביבת Preview: `PRODUCT_IMAGES` -> `hershkop-shul-preview`.
- הועתקו לדלי הבדיקות 85 קובצי תמונה ו-3 קובצי JSON ציבוריים: `site-content.json`, `site-banners.json`, `weekly-bulletin.json`.
- נוצר `weekly-lottery.json` נפרד עם נתוני ההגרלה הציבוריים וההיסטוריה, ללא רישומי זוכים/פרטי ילדים.
- לא הועתקו `push-subscribers.json`, `push-vapid.json` או נתוני Push פרטיים.
- נוצר Airtable Base נפרד בשם "הרשקופ-שול Preview" (ID: `appVHt4cPej13ek5a`) עם טבלאות `Products` ו-`Lottery Winners`. הועתקו אליו 69 מוצרי קטלוג; טבלת הזוכים נשארה ריקה.
- כדי שה-Preview יעבוד בלי לשתף טוקנים עם Production, קטלוג המוצרים של Preview נטען ונשמר ב-`products.json` בתוך R2. פעולות הניהול בענף Preview קוראות וכותבות לקובץ הזה בלבד. ההגרלה נשמרת ב-`weekly-lottery.json` בתוך R2.

## משתני Preview

הוגדרו ב-Cloudflare Pages Preview:
- `PREVIEW_MODE=true`
- `AIRTABLE_BASE_ID=appVHt4cPej13ek5a`
- `AIRTABLE_TABLE_NAME=Products`
- Binding `PRODUCT_IMAGES` לדלי Preview.

הקוד בענף Preview עודכן להשתמש במזהי טבלאות Airtable החדשים במקרה של fallback:
- Products: `tblECRtFJ1fWAHCuI`
- Lottery Winners: `tblzt0lSCWzvdKa1o`

**נדרשת הגדרה ידנית חד-פעמית של שני סודות Preview בלבד** ב-Cloudflare Dashboard > Workers & Pages > hershkop-shul > Settings > Variables and Secrets > Preview:
- `ADMIN_PASSWORD`: סיסמת מנהל חדשה ונפרדת לסביבת Preview.
- `ADMIN_SESSION_SECRET`: מחרוזת אקראית חזקה ונפרדת ל-Preview.

אין להשתמש בסיסמת Production. אין לשלוח סודות בצ'אט או לשמור אותם ב-GitHub. אחרי הגדרת הסודות יש לבצע redeploy לענף `preview`.

אין צורך להגדיר `AIRTABLE_TOKEN`, `AIRTABLE_WRITE_TOKEN` או `WINNERS_AIRTABLE_TOKEN` עבור מסלולי Preview הנוכחיים, משום שהקטלוג, ניהול המוצרים וההגרלה משתמשים ב-R2 המבודד. בסיס Airtable הנפרד נשמר כעותק בדיקה ואפשר לחברו בעתיד אם יוגדרו לו טוקנים ייעודיים.

## כללי בטיחות

- אין לחבר את Preview ל-R2 או ל-Airtable של Production.
- אין להעתיק נתוני Push, סיסמאות, tokens, session secrets או פרטי ילדים מסביבת Production.
- אין להפעיל שליחת התראות מתוך Preview. קוד שמירת המוצרים בענף Preview אינו מפעיל את התראות המוצר.
- כתובת Preview אינה נחשבת פרטית או מוגנת בסיסמה. אין להזין בה מידע אישי או סודי.
- אין למזג ל-`main` לפני בדיקה ואישור מפורש של בעל האתר.

## אימות ומצב נוכחי

- ענף `preview` נפרס בהצלחה לאחר השינויים האחרונים; יש להמתין לסיום הפריסה העדכנית ולבדוק את הכתובת.
- נוצרו והוגדרו משאבי R2 ו-Airtable מבודדים.
- הועתקו 69 רשומות מוצרים ל-Airtable Preview ו-69 רשומות ל-`products.json` ב-R2.
- הועתקו 85 קובצי תמונה ו-3 קובצי JSON ציבוריים ל-R2 Preview; קובץ ההגרלה נוצר בנפרד.
- קוד Preview עודכן כך שקריאת מוצרים וניהול מוצרים יעבדו מול R2 Preview, ולא מול Airtable Production.
- סודות ההתחברות לממשק הניהול עדיין לא הוגדרו. עד להגדרתם, ממשק הניהול לא יוכל לאמת מנהל.
- יש לאמת בפועל את כל מסלולי ה-API ואת התצוגה בדפדפן אחרי שהפריסה תסתיים.
- לא שונו `main`, הגדרות Production, נתוני Production, DNS או דלי Production.


## מערכת משפחות ואירועים – Preview בלבד
- D1 ייעודי: `hershkop-family-preview` (UUID: `96aed722-8eba-42f8-b8ce-ed16cdee9549`), אזור WEUR, ללא read replicas.
- Pages Preview binding: `FAMILY_DB` -> מסד D1 זה. אין binding מקביל ב-Production.
- הוחלה סכמת `family_events_schema.sql`: טבלאות משפחות, אנשים, תאריכים, אזכרות, הרשאות, sessions, audit ו-event_occurrences. אומתו 14 טבלאות ו-3 triggers.
- טאב המשפחות הוסר מ-`admin.html`; ניהול ימי ההולדת הועבר לעמוד הייעודי `birthdays.html`, והגישה למידע המשפחתי מבוססת Google sessions.
- מסד D1 ריק מנתוני משפחות. לא חובר Google Sheet ולא בוצע ייבוא. נוצרה רשומת מנהל ראשונה בטבלת `admin_users` במסד D1. קוד Google OAuth ואימות ID Token מומש בענף Preview, אך `GOOGLE_CLIENT_ID` עדיין לא הוגדר ולכן התחברות בפועל טרם אפשרית.
- זרימת Google Identity Services ומנגנון session קיימים בקוד. עדיין נדרשת הגדרת `GOOGLE_CLIENT_ID`, וכן חיבור מקור הנתונים, ייבוא משפחות והפקת מופעי אירועים שנתיים ב-`event_occurrences`.
- רשימת מנהלי Google נשמרת בטבלת `admin_users` במסד D1 הפרטי, דרך binding שרת `FAMILY_DB`. כתובות המייל אינן נשמרות בקובצי האתר או במאגר GitHub, ואין API ציבורי לקריאת הטבלה. הרשומה הראשונה הוזנה ישירות ל-D1; פרטי המייל עצמם אינם מתועדים בקובצי המאגר. עד להגדרת `GOOGLE_CLIENT_ID` ואימות ה-deployment, הרשומה היא הכנת הרשאות בלבד ולא התחברות פעילה.
- סודות ההתחברות למנהל Preview הקיים (`ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`) עדיין מחייבים הגדרה ידנית ב-Cloudflare Pages > Settings > Variables and Secrets > Preview, לפי סעיף זה. אין להשתמש בסיסמאות Production.


## התחברות Google ועמוד ימי הולדת – Preview בלבד
- נוצר עמוד `birthdays.html`, המקושר דרך "הרש-קישורים" בשם "ימי הולדת בקהילה".
- מסלולי התחברות: `/api/family/auth/config`, `/api/family/auth/google`, `/api/family/auth/session`, `/api/family/auth/logout`. אימות ID Token מתבצע בצד השרת מול Google JWKS, עם בדיקת חתימה RS256, issuer, audience, תפוגה ו-`email_verified`.
- Session אקראי נשמר כ-hash ב-D1; cookie הוא HttpOnly, Secure, SameSite=Lax. כתובות מייל נשארות בטבלאות D1 הפרטיות בלבד.
- נדרש להגדיר ב-Cloudflare Pages Preview משתנה `GOOGLE_CLIENT_ID` עם OAuth Client ID ולהוסיף ב-Google Cloud Authorized JavaScript origin: `https://preview.hershkop-shul.pages.dev`. אין צורך ב-Client Secret לזרימת Google Identity Services.
- `/api/family/birthdays` דורש session של מנהל פעיל או חבר קהילה שאושר במפורש ב-`user_permissions` (סטטוס `APPROVED`, הרשאה פעילה), כאשר המשפחה פעילה ובמצב `CONFIRMED`. אימות Google לבדו אינו מעניק גישה. מוחזרים רק אירועי `BIRTHDAY` עם `persons.publish_birthday=1`; אירועי `YAHRZEIT` אינם מוחזרים.
- `/api/family/my-people` ו-`/api/family/share` מאפשרים שינוי שיתוף רק למשתמש עם הרשאה מאושרת, פעילה ו-`can_manage_family=1` ב-`user_permissions`. הרשאות ההורים ונתוני המשפחות טרם יובאו.
- `admin.html`: הוסר טאב המשפחות. מנהל Google פעיל ב-D1 מקבל הרשאה ל-API הקיים דרך `isAdmin`.
- יצירת מופעי אירועים שנתיים וייבוא נתוני משפחות עדיין לא בוצעו; לכן הרשימה תישאר ריקה עד חיבור מקור הנתונים והפקת `event_occurrences`. עד לייבוא ואישור רשומות החברות, חשבונות Google רגילים שאינם מנהלים פעילים ייחסמו ולא יקבלו session.
- הקישור והשינויים נמצאים ב-Preview בלבד. אין לשנות `main` או Production ללא אישור מפורש.


## מערכת המשפחות – הרחבה v102
- כניסה לממשקי מנהלים: `birthdays.html` באמצעות חשבון Google מנהל פעיל. משם מופיעים קישורים פרטיים ל-`aliyot.html`, `yahrzeits.html` ו-`audit.html`.
- `/api/family/admin/yahrzeits` ו-`/api/family/admin/audit` בודקים session מסוג ADMIN בצד השרת; הסתרת הקישור בדפדפן אינה מנגנון אבטחה.
- יומן Audit נשאר append-only. שינוי opt-in לשיתוף יום הולדת מבוצע בטרנזקציה אחת הכוללת write guard, עדכון גרסה ורשומת Audit.
- session של משתמש משפחתי כולל family_id מאושר, וכל בקשה מאמתת שההרשאה לאותה משפחה עדיין פעילה ומאושרת.
- מנוע יצירת מופעי האירועים השנתיים עדיין לא חובר למסד Preview. אין לייבא נתונים עד השלמת מיפוי עמודות המקור ובדיקות חישוב/הרשאות.


## אזור אישי וכתיבה מיידית – v103
- משתמש משפחתי יכול להיכנס ל-`family.html` רק עם session מסוג `FAMILY_USER` ומשפחה מאושרת. נדרשת גם הרשאת `can_manage_family=1` כדי לקרוא/לעדכן פרטים.
- `/api/family/my-family` מחזיר רק את בני המשפחה של ה-family_id שנקבע בשרת. אזכרות אינן מוחזרות באזור האישי.
- `/api/family/update` שומר שינויים מיד ב-D1 ומוסיף רשומת Audit לכל שדה ששונה באותה טרנזקציה. שינוי גרסה מתחרה מחזיר conflict ולא דורס מידע.
- `/api/family/share` משתמש ב-write guard וב-Audit גם לעדכון opt-in לפרסום.
- הוחל ב-D1 Preview trigger `trg_write_guard_require_family_manager`; הוא מוודא שגם ברמת מסד הנתונים למשתמש משפחתי יש הרשאת ניהול פעילה. קובץ מיגרציה נמצא ב-`family-system/migrations/2026-12-06-family-manager-write-guard.sql`.
- בדיקות דפדפן והרשאות חיות עדיין נדרשות. אין לייבא את הגיליון לפני מיפוי הכותרות והשלמת מנוע האירועים.


## הקשחת Google Sign-In ואזור אישי – v104
- כל ניסיון Google Sign-In מקבל nonce חד-פעמי מהשרת, בתוקף 5 דקות. השרת מאמת שה-claim `nonce` ב-ID Token תואם ושטרם נעשה בו שימוש.
- הטבלה `google_auth_nonces` קיימת ב-D1 Preview. המיגרציה המתאימה נמצאת ב-`family-system/migrations/2026-12-06-google-auth-nonce.sql`.
- משתמש משפחתי מאושר עם `can_manage_family=1` יכול לפתוח `family.html` ולעדכן רק את בני משפחתו. השינויים נשמרים מיידית ב-D1 ומתועדים ב-Audit. אין גישה לנתוני אזכרה מתוך האזור האישי.
- אין עדיין מנוע רענון אירועים שנתי או מיפוי מאומת של A1:AY71; אין להפעיל ייבוא עד השלמתם.


## מנוע אירועים עבריים – v105
- מנוע האירועים נמצא ב-`functions/_family/event_generation.js` ומשתמש במתאמי Hebcal ובכללי אדר נפרדים ליום הולדת וליארצייט.
- כל בקשות Hebcal מכילות תאריכים בלבד ומזהי אירוע מלאכותיים. לא נשלחים שמות, דוא"ל או מזהי משפחה/אדם. עמוד העליות מציג ייחוס CC BY 4.0.
- מנהל Google יכול להפעיל רענון דרך כפתור "חשב מחדש אירועים" בעמוד העליות. שינוי פרטי משפחה באזור האישי מפעיל רענון רקע לאחר שמירת הנתונים.
- התוצאות נבנות בטבלאות staging ומוחלפות אטומית; כשל משאיר את התוצאות הקודמות. ריצות מקבילות נחסמות ב-D1.
- אירוע חסר/עמום נשמר בתור בדיקה פרטי ולא נכנס לרשימת העליות. תאריך לועזי שהתוצאה שלו באדר מסומן לבדיקה עד שתאריך עברי מקור יאומת.
- מסד Preview עדיין ריק ממשפחות, ולכן אין עדיין מופעי אירועים מחושבים. אין להפעיל ייבוא עד אימות מיפוי כותרות הגיליון.


## ייבוא Google Sheets ואישור משתמשים – v106
- Endpoint הייבוא: `POST https://preview.hershkop-shul.pages.dev/api/family/import/sheets`.
- Cloudflare Pages Preview כולל `SHEETS_SYNC_ACTOR_EMAIL` של מנהל פעיל. יש להגדיר ב-Preview secret בשם `SHEETS_SYNC_HMAC_SECRET` (לפחות 32 תווים אקראיים), ולהגדיר את אותו הערך ב-Apps Script Script Properties בשם `D1_SYNC_HMAC_SECRET`. אין לשלוח את הסוד בצ'אט או לשמור אותו ב-GitHub.
- Apps Script Script Properties נדרשים: `FAMILY_IMPORT_MAPPING_JSON`, `ID_DERIVATION_SECRET`, `D1_IMPORT_ENDPOINT` (כתובת ה-Preview לעיל), `D1_SYNC_HMAC_SECRET`, `D1_IMPORT_ENABLED`. השאר את `D1_IMPORT_ENABLED=false` עד לסיום מיפוי ובדיקות.
- `FAMILY_IMPORT_MAPPING_JSON` חייב לכלול `dedupeColumns` מפורשים. אפשר להגדיר `sourceTimestamp` אם קיימת עמודת זמן אמינה. כפילויות נפתרות לפי מפתח העמודות שנבחר, והערך האחרון/החדש ביותר נשמר. אין לנחש עמודות.
- אפשר להגדיר `permissions` עם מיפוי מפורש של חשבון Google ודוא"ל קשר לראש המשפחה/בן זוג/ילד. הרשומות נוצרות לא פעילות ובסטטוס `PENDING_ADMIN` בלבד.
- לאחר ייבוא, מנהל נכנס ל-`family-admin.html`, מאשר את המשפחה ומיפוי המקור, ואז מאשר בנפרד כל חשבון Google. רק לאחר אישור המשפחה והרשאת משתמש פעילה ניתן להתחבר. `can_manage_family=1` נדרש לעריכת פרטי המשפחה.
- הייבוא לא הופעל. אין לשנות `D1_IMPORT_ENABLED` ל-true עד בדיקת preview של 70 הרשומות, כמות כפילויות, הרשאות, תאריכים ומיפויי מקור.


## עדכון מסך אישור משפחות – v107
- במסך `family-admin.html` אפשר לעדכן כתובת חשבון Google ודוא"ל קשר, לאשר או לשלול הרשאה, ולבחור אם המשתמש ינהל את המשפחה. כל שינוי דורש session ADMIN ונרשם ב-Audit.
- כדי לאשר משתמש: אשר תחילה את המשפחה, הזן כתובת Google תקינה, ואז בחר "אשר גישה". אישור ללא כתובת Google או לפני אישור המשפחה נדחה בשרת.
- משפחה מאושרת ללא ראש פעיל תופיע בתור הבדיקה של אירועים עם `ACTIVE_HEAD_MISSING`.


## מעמד כהונה
- במסך `family-admin.html` אפשר להגדיר לגברים בלבד: `COHEN`, `LEVI`, `ISRAEL` או `UNKNOWN`. הממשק לא מאפשר לקבוע מעמד לנשים; כל שינוי נבדק בשרת ונרשם ב-Audit.
- אין להניח שמעמד חסר הוא ישראל. עד לאימות, השאר `UNKNOWN` כדי שעמוד העליות יסמן לבדיקה.
