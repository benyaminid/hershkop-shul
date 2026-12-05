const SITE="https://hershkop-shul.pages.dev",PROTOCOL="2025-03-26";
const tools=[
{name:"list_products",description:"Read the current product list and stock from production.",inputSchema:{type:"object",properties:{includeHidden:{type:"boolean",default:false}},additionalProperties:false}},
{name:"adjust_stock",description:"Set, increase, or decrease stock for one product, identified by exact name or Legacy ID.",inputSchema:{type:"object",properties:{productName:{type:"string"},productId:{type:"string"},action:{type:"string",enum:["set","increase","decrease"]},amount:{type:"integer",minimum:0,maximum:100000}},required:["action","amount"],additionalProperties:false}},
{name:"process_order",description:"Process a confirmed shop order and decrease stock for all listed products. Each line must use the exact product name followed by × quantity.",inputSchema:{type:"object",properties:{text:{type:"string",minLength:1,maxLength:8000},updateId:{type:"string",maxLength:30},userId:{type:"string",maxLength:30}},required:["text"],additionalProperties:false}}
];
function secureEqual(a,b){if(typeof a!=="string"||typeof b!=="string"||!a||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0}
function rpc(id,result){return Response.json({jsonrpc:"2.0",id,result},{headers:{"MCP-Protocol-Version":PROTOCOL}})}
function err(id,code,message){return Response.json({jsonrpc:"2.0",id,error:{code,message}},{headers:{"MCP-Protocol-Version":PROTOCOL}})}
function textContent(v){return {content:[{type:"text",text:typeof v==="string"?v:JSON.stringify(v)}]}}
async function runTool(name,args,env){
 const headers={"Content-Type":"application/json","X-Assistant-Secret":env.ASSISTANT_API_SECRET,"X-Bot-Publish-Secret":env.ASSISTANT_API_SECRET};
 if(name==="list_products"){const r=await fetch(SITE+"/api/products",{headers:{Accept:"application/json"},cache:"no-store"});if(!r.ok)throw new Error("Could not read products ("+r.status+")");const p=await r.json();return textContent(Array.isArray(p)?p.filter(x=>args.includeHidden||!x.h):p)}
 if(name==="adjust_stock"){if((args.productName?1:0)+(args.productId?1:0)!==1)throw new Error("Provide exactly one of productName or productId.");const r=await fetch(SITE+"/api/assistant/inventory",{method:"POST",headers,body:JSON.stringify(args)});const d=await r.json().catch(()=>({error:"Invalid site response"}));if(!r.ok)throw new Error(d.error||"Stock update failed");return textContent(d)}
 if(name==="process_order"){const n=new Uint32Array(1);crypto.getRandomValues(n);const updateId=String(args.updateId||String(Date.now())+String(n[0]).padStart(10,"0"));const userId=String(args.userId||"0");const r=await fetch(SITE+"/api/bot/order",{method:"POST",headers,body:JSON.stringify({updateId,userId,text:args.text})});const d=await r.json().catch(()=>({error:"Invalid site response"}));if(!r.ok||!d.success)throw new Error(d.error||"Order processing failed");return textContent(d)}
 throw new Error("Unknown tool");
}
export default {async fetch(request,env){
 const u=new URL(request.url);
 if(u.pathname==="/health"&&request.method==="GET")return Response.json({ok:true,service:"hershkop-admin-mcp",version:"1.0.0"});
 if(u.pathname!=="/mcp")return new Response("Not found",{status:404});
 if(request.method!=="POST")return new Response("Method not allowed",{status:405,headers:{Allow:"POST"}});
 const a=request.headers.get("Authorization")||"",token=a.startsWith("Bearer ")?a.slice(7):"";
 if(!secureEqual(token,env.ASSISTANT_API_SECRET)&&!secureEqual(token,env.BOT_MCP_SECRET))return new Response("Unauthorized",{status:401,headers:{"WWW-Authenticate":"Bearer"}});
 let m;try{m=await request.json()}catch{return new Response("Invalid JSON",{status:400})}
 if(!m||m.jsonrpc!=="2.0"||typeof m.method!=="string")return err(m?.id??null,-32600,"Invalid Request");
 if(m.method==="notifications/initialized")return new Response(null,{status:202});
 if(m.method==="initialize")return rpc(m.id,{protocolVersion:PROTOCOL,capabilities:{tools:{listChanged:false}},serverInfo:{name:"hershkop-shul-admin",version:"1.0.0"}});
 if(m.method==="ping")return rpc(m.id,{});
 if(m.method==="tools/list")return rpc(m.id,{tools});
 if(m.method==="tools/call"){try{return rpc(m.id,{...(await runTool(m.params?.name,m.params?.arguments||{},env)),isError:false})}catch(e){return rpc(m.id,{content:[{type:"text",text:String(e.message||"Operation failed")}],isError:true})}}
 return err(m.id,-32601,"Method not found");
}};