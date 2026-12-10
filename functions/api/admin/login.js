import { json } from "../../_lib/admin-auth.js";
export async function onRequest({request}){
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 return json({error:"התחברות באמצעות סיסמה בוטלה. יש להתחבר עם חשבון Google שהוגדר כמנהל."},410);
}
