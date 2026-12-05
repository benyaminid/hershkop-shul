const SITE="https://hershkop-shul.pages.dev";
const VERSION="2025-03-26";
const tools=[
 {name:"list_products",description:"Read products and stock from the live shop.",inputSchema:{type:"object",properties:{includeHidden:{type:"boolean"}},additionalProperties:false}},
 {name:"adjust_stock",description:"Set, increase or decrease one product stock.",inputSchema:{type:"object",properties:{productName:{type:"string"},productId:{type:"string"},action:{type:"string",enum:["set","increase","decrease"]},amount:{type:"integer",minimum:0}},required:["action","amount"],additionalProperties:false}},
 {name:"process_order",description:"Process an order and update inventory.",inputSchema:{type:"object",properties:{text:{type:"string"},updateId:{type:"string"},userId:{type:"string"}},required:["text"],additionalProperties:false}}
];
const reply=(id,result)=>Response.json({jsonrpc:"2.0",id,result});
const fail=(id,code,message)=>Response.json({jsonrpc:"2.0",id,error:{code,message}});
async function run(name,args,env){
 if(name==="list_products"){
  const r=await fetch(SITE+"/api/products");if(!r.ok)throw Error("Products unavailable");
  const d=await r.json();const a=Array.isArray(d)?d:(d.products||d.items||[]);
  return {content:[{type:"text",text:JSON.stringify(a.filter(p=>args.includeHidden||!(p.hidden||p.h)))}]};
 }
 if(name==="adjust_stock"){
  if((args.productName?1:0)+(args.productId?1:0)!==1)throw Error("Choose productName or productId");
  const r=await fetch(SITE+"/api/assistant/inventory",{method:"POST",headers:{"Content-Type":"application/json","X-Assistant-Secret":env.ASSISTANT_API_SECRET},body:JSON.stringify(args)});
  const d=await r.json();if(!r.ok)throw Error(d.error||"Stock update failed");
  return {content:[{type:"text",text:JSON.stringify(d)}]};
 }
 if(name==="process_order"){
  const id=String(args.updateId||Date.now());const user=String(args.userId||"0");
  const r=await fetch(SITE+"/api/bot/order",{method:"POST",headers:{"Content-Type":"application/json","X-Bot-Publish-Secret":env.ASSISTANT_API_SECRET},body:JSON.stringify({updateId:id,userId:user,text:args.text})});
  const d=await r.json();if(!r.ok||!d.success)throw Error(d.error||"Order processing failed");
  return {content:[{type:"text",text:JSON.stringify(d)}]};
 }
 throw Error("Unknown tool");
}
export default {async fetch(req,env){
 const url=new URL(req.url);
 if(url.pathname==="/health")return Response.json({ok:true,service:"hershkop-admin-mcp"});
 if(url.pathname!=="/mcp")return new Response("Not found",{status:404});
 if(req.method!=="POST")return new Response("Method not allowed",{status:405});
 const auth=req.headers.get("Authorization")||"";const token=auth.startsWith("Bearer ")?auth.slice(7):"";
 if(token!==env.BOT_MCP_SECRET&&token!==env.ASSISTANT_API_SECRET)return new Response("Unauthorized",{status:401});
 let m;try{m=await req.json()}catch{return new Response("Bad JSON",{status:400})}
 if(m.method==="notifications/initialized")return new Response(null,{status:202});
 if(m.method==="initialize")return reply(m.id,{protocolVersion:VERSION,capabilities:{tools:{}},serverInfo:{name:"hershkop-shul-admin",version:"1.2.0"}});
 if(m.method==="ping")return reply(m.id,{});
 if(m.method==="tools/list")return reply(m.id,{tools});
 if(m.method==="tools/call"){try{return reply(m.id,{...(await run(m.params.name,m.params.arguments||{},env)),isError:false})}catch(e){return reply(m.id,{content:[{type:"text",text:String(e.message||e)}],isError:true})}}
 return fail(m.id,-32601,"Method not found");
}};
