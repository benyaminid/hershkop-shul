# נתונים, מסדי נתונים ו-API

## מקורות אמת
| מידע | מקור אמת פעיל |
|---|---|
| פרטי קטלוג מוצרים: שם, מחיר, תמונות, תיאור, תגיות והסתרה | Cloudflare R2, `products.json` |
| יתרות מלאי | Cloudflare D1, מסד `hershkop-inventory` |
| נתוני ההגרלה והזוכים הנוכחיים | Cloudflare R2, `weekly-lottery.json` |
| באנרים | API ב-Cloudflare/R2, עם fallback ל-`banners.json`; כרטיסים מובנים עשויים להיות בקוד |
| נתוני משפחות והרשאות | Cloudflare D1 |
| נתוני משפחות והרשאות | Cloudflare D1, מסד `hershkop-family` |
| תרומות והתחייבויות | Google Sheets דרך WebApp מאומת, עד להשלמת מיגרציה ל-D1 |
| הוראות קבע וקישור לאנשי קשר | Cloudflare D1, טבלת `standing_orders` |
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

## Google Sheets ותרומות
- תרומות והתחייבויות נקראות כרגע משני טאבים ב-Google Spreadsheet באמצעות Google Apps Script WebApp מאומת: `תרומות` ו-`התחיבויות`.
- כל כניסה לעמוד המנהלים מפעילה בקשת API חדשה ללא מטמון; ה-API פונה ל-WebApp, וה-WebApp קורא מחדש את הטאבים. תגובת ה-API מסומנת `Cache-Control: no-store`, קריאת השרת ל-WebApp מוגדרת ללא Cloudflare cache, וה-Service Worker אינו מיירט או שומר בקשות `/api/` במטמון.
- גם הדף האישי של תרומות והתחייבויות פונה ל-WebApp בכל טעינה. לכן Google Sheets נשאר מקור האמת הפעיל לתרומות ולהתחייבויות עד להשלמת מיגרציה מאומתת ל-D1.
- הוראות קבע נשמרות ב-D1 בטבלה `standing_orders`, עם קישור באמצעות `person_id` ו-`family_id` לרשומת איש הקשר. כל שורה נשמרת כהוראה עצמאית, גם כאשר לאותו מספר טלפון יש כמה הוראות. `payment_progress` שומר ערכי X/Y או `ללא הגבלה`; סכום העסקה נשמר ב-`amount_ils`. התאמת שורות מתבצעת לפי מספר טלפון מנורמל. ה-WebApp הנוכחי אינו מחזיר הוראות קבע, וה-API משתמש ב-D1.
- השרת משתמש בחתימת HMAC וב-endpoint מוגן כדי לקבל את נתוני התרומות וההתחייבויות. יש לשמור על אימות הבקשה ועל הרשאות מנהל.
- הקריאה היא לצפייה; אין לשנות את הגיליון דרך מסלול התצוגה.
- אין לנתק את Google Sheets לפני ייבוא כל התרומות וההתחייבויות מהמקור החי, אימות מספרי הרשומות והסכומים, ובדיקת היתרות לכל אדם.
- פענוח תאריכים משותף נמצא ב-`assets/donations-common.js`. הוא מטפל במספרים סידוריים של Sheets, ISO, פורמטים מספריים של תאריך ושעה.
- API המשפחה מאתר שדות תאריך חלופיים לפי שמותיהם, ולא מסתמך רק על עמודה בשם `date`.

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
