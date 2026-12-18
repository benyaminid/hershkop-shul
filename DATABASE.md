# נתונים, מסדי נתונים ו-API

## מקורות אמת
| מידע | מקור אמת פעיל |
|---|---|
| פרטי קטלוג מוצרים: שם, מחיר, תמונות, תיאור, תגיות והסתרה | Cloudflare R2, `products.json` |
| יתרות מלאי | Cloudflare D1, מסד `hershkop-inventory` |
| נתוני ההגרלה והזוכים הנוכחיים | Cloudflare R2, `weekly-lottery.json` |
| באנרים | API ב-Cloudflare/R2, עם fallback ל-`banners.json`; כרטיסים מובנים עשויים להיות בקוד |
| נתוני משפחות והרשאות | Cloudflare D1, מסד `hershkop-family` |
| תרומות, התחייבויות והוראות קבע | Google Sheets הוא מקור האמת; עותק קריאה מסונכרן נשמר ב-D1 במסד `hershkop-family` |
| קישור רשומות כספיות לאנשי קשר | D1, לצורכי מיפוי בלבד; לא כמקור לערכים כספיים או לפרטי הוראות קבע |
| תוכן fallback/סטטי | קובצי המאגר, לרבות `site.json` ו-`assets/data/home-fallback.js` לפי אופן הטעינה בפועל |

## D1 ומלאי
- מסד Production למלאי: `hershkop-inventory`, binding `INVENTORY_DB`.
- טבלאות מרכזיות שתועדו: `inventory`, `inventory_batches`, `inventory_operations`.
- `functions/_lib/inventory.js` הוא שכבת הגישה המחייבת למלאי.
- שינוי מלאי מתבצע בטרנזקציה, עם מזהה batch ייחודי ובדיקת hash למניעת הפעלה חוזרת.
- שדה `Stock` בתוך `products.json` הוא סמן האם המוצר מנהל מלאי בלבד. המספר שבו אינו היתרה הפעילה.
- endpoint ביקורת מלאי: `GET /api/admin/inventory-audit`, למנהל מאומת בלבד.
- אין לכתוב מלאי ישירות ל-R2 או ל-Airtable.

## R2
Buckets פעילים/שתועדו:
- `hershkop-product-images`: נתוני מוצרים ותמונות ב-Production.
- `hershkop-d1-backups`: גיבויי D1 פרטיים.
- `hershkop-shul-preview`: נתוני/תמונות Preview, ככל שהסביבה עדיין מוגדרת כך. יש לאמת את ההגדרות בחשבון לפני שינוי.

קובצי R2 מרכזיים שתועדו:
- `products.json`: פרטי קטלוג.
- `weekly-lottery.json`: מצב ההגרלה וההיסטוריה.
- `legacy-winners-archive.json`: ארכיון היסטורי לקריאה/שחזור ידני בלבד, ללא מסלול API שוטף.

## Airtable
Airtable מנותק מ-Production ואינו מקור אמת פעיל. רשומות/ייצואים ישנים נשמרים כארכיון בלבד. אין להחזיר חיבור או להוסיף שימוש ב-Airtable בלי הוראה מפורשת ובדיקת השפעה על המערכת.

## Google Sheets: תרומות, התחייבויות והוראות קבע
- Google Sheets ב-Google Drive נשאר מקור האמת היחיד והעדכני לשלושת סוגי הנתונים: תרומות, התחייבויות והוראות קבע. אין לערוך את העותק ב-D1 כמקור עצמאי ואין להציגו כמקור האמת.
- Cloudflare D1 במסד `hershkop-family` מחזיק עותק קריאה מסונכרן כדי שדפי האתר לא יצטרכו להמתין לקריאה מלאה מ-Google Sheets בכל טעינה.
- הסנכרון מתבצע ב-Apps Script לאחר עריכה בגיליון, ובנוסף סנכרון גיבוי כל 5 דקות כדי לכלול גם שינויים שמגיעים מנוסחאות או מאינטגרציות שאינן מפעילות onEdit.
- התקנת הטריגרים מתבצעת פעם אחת באמצעות `installDonationsSheetSyncTriggers()` בקובץ `apps-script/family-donations-export.gs`. ההרצה דורשת הרשאה חד-פעמית של בעל הסקריפט ל-Google Sheets, לטריגרים ול-UrlFetchApp. לאחר מכן אין צורך בהפעלה ידנית שוטפת.
- הסנכרון נשלח ל-`POST /api/internal/sheets-sync` עם HMAC על timestamp, nonce ו-SHA-256 של גוף הבקשה. הוא שומר את כל ארבעת המערכים: תרומות, התחייבויות, הוראות קבע וחישובים. הנתונים נכתבים כ-snapshot חדש, ורק לאחר השלמת הכתיבה מוחלף מצביע ה-snapshot הפעיל.
- טבלאות העותק הן `donations_sheet_snapshot_chunks` ו-`donations_sheet_sync_state`. הקריאה מתבצעת דרך `functions/_family/donations_snapshot.js`.
- `GET /api/admin/donations` ו-`GET /api/family/donations` קוראים מ-D1 כאשר קיים snapshot תקין. לפני הסנכרון הראשון הם ממשיכים להשתמש בקריאה החיה הקיימת מ-Apps Script, כדי לשמור על רציפות.
- דף המנהלים עדיין דורש הרשאת ADMIN; הדף האישי עדיין מסנן את הנתונים לפי המשפחה המחוברת. אין לחשוף את endpoint הסנכרון ללא אימות HMAC.
- אם הסנכרון נכשל, ה-snapshot הקודם נשאר פעיל. יש לבדוק את יומן Apps Script ואת לוגי Cloudflare; אין למחוק את הגיליון או את כתובת ה-WebApp.
- טבלת D1 `standing_orders` נשארת טבלת מיפוי לאנשי קשר לצורכי רכיבים אחרים. אין להשתמש בה כמקור לערכים כספיים או לפרטי הוראות קבע במקום snapshot הגיליון.
- פענוח תאריכים משותף נמצא ב-`assets/donations-common.js`; העשרת תאריכי התחייבות נעשית בשרת באמצעות `functions/_family/pledge_months.js`.
- הקריאה היא לצפייה; הסנכרון אינו כותב שינויים חזרה ל-Google Sheets.

## API
ה-API ממומש ב-Cloudflare Pages Functions תחת `functions/`. נקודות קצה מרכזיות שתועדו:
- `GET /api/products`: קריאת פרטי מוצרים ושילוב יתרות D1.
- `GET /api/lottery` ו-`POST /api/lottery`: קריאה/ביצוע הגרלה.
- `GET /api/winners` ו-`POST /api/winners`: קריאה/רישום זוכים בהתאם למימוש והרשאות.
- `GET /api/banners` ו-`PUT /api/banners`: קריאה וניהול באנרים.
- `GET /api/discount` ו-endpoint מנהל לעדכון הנחה.
- API למשפחה, תרומות, מלאי, עלון, Push וכלי מנהלים נמצא בתתי-התיקיות של `functions/api/`.

לפני שימוש או שינוי ב-endpoint יש לקרוא את קובץ ה-Function ואת קובצי `functions/_lib/` הרלוונטיים. רשימה זו אינה תחליף לסכמות ולבדיקת הרשאות בקוד.

## גיבויים
- Worker: `hershkop-d1-backup`, קוד: `workers/d1-backup.js`.
- לפי התיעוד האחרון, גיבוי Production יומי מתבצע בשעה 02:00 UTC לשני מסדי Production: `hershkop-family` ו-`hershkop-inventory`.
- dumps נשמרים ב-`hershkop-d1-backups` תחת `daily/family/` ו-`daily/inventory/`, עם manifest ו-SHA-256.
- קבצים בני יותר מ-90 יום נמחקים אוטומטית. יש לאמת את ה-Worker ואת התזמון בחשבון לפני שחזור או שינוי.
- GitHub מגבה קוד בלבד, לא נתוני D1.
