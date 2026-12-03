# סביבת Preview – הרשקופ-שול

## כתובות וסנכרון

- אתר Production: https://hershkop-shul.pages.dev (ענף `main`).
- אתר Preview: https://preview.hershkop-shul.pages.dev (ענף `preview`, לאחר ש-Cloudflare Pages יוצר את פריסת הענף).
- כל commit לענף `preview` יוצר פריסת בדיקה בלבד. אין למזג את ענף preview אל main כדי לפרסם עד שבעל האתר בדק ואישר את התוצאה.
- קוד המקור וה-README בענף preview הם סביבת העבודה. main נשאר ללא שינוי.

## הפרדת נתונים – חובה לפני בדיקת פעולות ניהול

הקוד של האתר משתמש ב-Airtable וב-Cloudflare R2, ולא ב-D1. לכן אין להגדיר את סביבת Preview עם אותם credentials או אותו R2 bucket של Production.

ב-Cloudflare Dashboard > Workers & Pages > hershkop-shul > Settings:

1. תחת Builds & deployments, ודא ש-Preview deployments פעיל לענפים שאינם main.
2. תחת Variables and Secrets, עבור ל-Preview environment והגדר משתנים נפרדים:
   - `AIRTABLE_TOKEN`: טוקן קריאה של Airtable בדיקה.
   - `AIRTABLE_WRITE_TOKEN`: טוקן כתיבה של Airtable בדיקה.
   - `AIRTABLE_BASE_ID`: Base בדיקה נפרד עם טבלאות Products ו-Lottery Winners והסכמה התואמת ל-Production.
   - `AIRTABLE_TABLE_NAME`: `Products`.
   - `WINNERS_AIRTABLE_TOKEN`: טוקן בדיקה בלבד אם מסלול הזוכים משתמש בו.
   - `ADMIN_PASSWORD`: סיסמת מנהל נפרדת ל-Preview.
   - `ADMIN_SESSION_SECRET`: מפתח אקראי נפרד ל-Preview.
3. תחת Functions > R2 bucket bindings, הוסף binding בשם `PRODUCT_IMAGES` שמצביע ל-bucket נפרד, למשל `hershkop-shul-preview`. אין לחבר את bucket הייצור.
4. אם מוגדרים bindings נוספים ב-Production, אל תעתיק אותם אוטומטית. הוסף ל-Preview רק bindings שנדרשים לקוד, עם משאבי בדיקה נפרדים.
5. שמור את ההגדרות ב-Preview environment בלבד, לא ב-Production.

## בדיקת בטיחות

- לפני יצירת מוצרים, העלאת תמונות, שינוי הגרלה, באנרים או עלון, ודא ש-Preview מחובר ל-Airtable Base ול-R2 bucket של בדיקה בלבד.
- אם משתני Preview או binding חסרים, ה-API עשוי להחזיר שגיאת תצורה. זה מצב בטוח ועדיף על חיבור לנתוני Production.
- אין להשתמש בסיסמת המנהל של Production בסביבת Preview.
- אין להפעיל התראות או לשלוח הודעות למנויי Production מתוך Preview.
- כתובת Preview היא כתובת בדיקה, אך אינה בהכרח מוגנת בסיסמה. אל תכניס בה מידע אישי או סודי.

## פרסום גרסה

1. עובדים ובודקים רק בענף `preview`.
2. בודקים את הפריסה ואת פעולות האתר בסביבת נתונים נפרדת.
3. רק לאחר אישור בעל האתר יוצרים Pull Request מ-`preview` אל `main`.
4. ממזגים רק את השינויים שנבדקו. המיזוג יפעיל פריסת Production אוטומטית.

## מצב ההקמה

- נוצר ענף GitHub בשם `preview` על בסיס `main`.
- תיעוד ההקמה נשמר בענף זה.
- לא בוצע שינוי ב-`main`, ב-Production, ב-DNS, ב-Netlify או בנתונים.
- אין חיבור מאומת לחשבון Cloudflare מתוך חיבור GitHub הנוכחי; לכן הפעלת Preview ב-Dashboard והגדרת משתני Preview ו-R2 הם שלב תשתיתי שטרם ניתן לבצע דרך GitHub.
