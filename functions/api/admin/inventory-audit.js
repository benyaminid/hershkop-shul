import { json, isAdmin } from "../../_lib/admin-auth.js";

export async function onRequest({request,env}){
 if(request.method!=="GET")return json({error:"Method not allowed"},405);
 if(!(await isAdmin(request,env)))return json({error:"נדרשת התחברות מנהל"},401);
 if(!env.PRODUCT_IMAGES||!env.INVENTORY_DB)return json({error:"שירות המלאי אינו מוגדר"},503);
 try{
  const object=await env.PRODUCT_IMAGES.get("products.json");
  if(!object)throw new Error("ProductsMissing");
  const products=JSON.parse(await object.text());
  if(!Array.isArray(products))throw new Error("ProductsInvalid");
  const result=await env.INVENTORY_DB.prepare("SELECT product_id,stock FROM inventory ORDER BY product_id").all();
  const rows=result.results||[];
  const rowMap=new Map(rows.map(row=>[String(row.product_id),Number(row.stock)]));
  const catalogIds=new Set(products.map(product=>String(product.id)));
  const tracked=products.filter(product=>product.fields?.Stock!==null&&product.fields?.Stock!==undefined);
  const trackedIds=new Set(tracked.map(product=>String(product.id)));
  const missing=tracked.filter(product=>!rowMap.has(String(product.id))).map(product=>({id:product.id,name:product.fields?.Name||""}));
  const unexpected=rows.filter(row=>!trackedIds.has(String(row.product_id))).map(row=>String(row.product_id));
  const orphan=rows.filter(row=>!catalogIds.has(String(row.product_id))).map(row=>String(row.product_id));
  const invalid=rows.filter(row=>!Number.isSafeInteger(Number(row.stock))||Number(row.stock)<0).map(row=>String(row.product_id));
  return json({
   ok:missing.length===0&&unexpected.length===0&&orphan.length===0&&invalid.length===0,
   checkedAt:new Date().toISOString(),
   catalogProducts:products.length,
   trackedProducts:tracked.length,
   inventoryRows:rows.length,
   missingInventoryRows:missing,
   unexpectedInventoryRows:unexpected,
   orphanInventoryRows:orphan,
   invalidStockRows:invalid
  });
 }catch(error){
  console.error("Inventory audit failed",error?.message||"UnknownError");
  return json({error:"לא ניתן להשלים בדיקת תקינות מלאי"},502);
 }
}
