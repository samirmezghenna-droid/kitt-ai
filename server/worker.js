// Cloudflare Worker: secrets OPENAI_API_KEY; options MODEL and ALLOWED_ORIGIN.
export default{async fetch(req,env){const origin=req.headers.get("Origin")||"",allowed=env.ALLOWED_ORIGIN||"*",h={"Access-Control-Allow-Origin":allowed==="*"?"*":origin===allowed?allowed:"null","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type","Vary":"Origin"};if(req.method==="OPTIONS")return new Response(null,{headers:h});if(allowed!=="*"&&origin!==allowed)return Response.json({error:"Origin not allowed"},{status:403,headers:h});const path=new URL(req.url).pathname;
if(req.method==="POST"&&path.endsWith("/voice")){
if(!env.OPENAI_API_KEY)return new Response("Missing API key",{status:503,headers:h});
try{
const sdp=await req.text();
if(!sdp||sdp.length>200000)return new Response("Invalid SDP",{status:400,headers:h});
const session={type:"realtime",model:env.VOICE_MODEL||"gpt-realtime-2.1-mini",output_modalities:["audio"],instructions:"Speak only in French. Use an original adult masculine voice: low register, calm, controlled, measured pace, precise articulation, restrained dry wit and a subtle synthetic/metallic character. Do not imitate or claim to be any real actor or existing character. Read the supplied text faithfully; do not add commentary.",audio:{output:{voice:env.VOICE_NAME||"cedar",speed:0.92}}};
const form=new FormData();
form.set("sdp",sdp);
form.set("session",new Blob([JSON.stringify(session)],{type:"application/json"}),"session.json");
const upstream=await fetch("https://api.openai.com/v1/realtime/calls",{method:"POST",headers:{Authorization:"Bearer "+env.OPENAI_API_KEY},body:form});
const answer=await upstream.text();
if(!upstream.ok)return new Response(answer||"Realtime voice provider error",{status:upstream.status,headers:h});
return new Response(answer,{status:200,headers:{...h,"Content-Type":"application/sdp"}});
}catch{return new Response("Realtime voice connection failed",{status:502,headers:h})}
}
if(req.method!=="POST")return Response.json({error:"Method not allowed"},{status:405,headers:h});if(!env.OPENAI_API_KEY)return Response.json({error:"Missing API key"},{status:503,headers:h});try{const b=await req.json();if(!Array.isArray(b.messages)||!b.messages.length)return Response.json({error:"messages required"},{status:400,headers:h});const r=await fetch("https://api.openai.com/v1/chat/completions",{method:"POST",headers:{Authorization:"Bearer "+env.OPENAI_API_KEY,"Content-Type":"application/json"},body:JSON.stringify({model:env.MODEL||"gpt-4o-mini",messages:b.messages.slice(-20),temperature:.7,max_tokens:500})});const d=await r.json();if(!r.ok)return Response.json({error:d.error?.message||"Provider error"},{status:r.status,headers:h});return Response.json({reply:d.choices?.[0]?.message?.content||""},{headers:h})}catch{return Response.json({error:"Invalid request"},{status:400,headers:h})}}}