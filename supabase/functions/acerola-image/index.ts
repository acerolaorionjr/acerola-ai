import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const ALLOWED_ORIGINS = new Set([
  "https://acerolaorionjr.github.io",
  "http://localhost:3000",
  "http://localhost:5173"
]);
const MAX_PROMPT = 5000;
const MAX_REFERENCE_IMAGES = 4;
const MAX_REFERENCE_BYTES = 8 * 1024 * 1024;

function headers(origin: string | null) {
  const h: Record<string,string> = {
    "Content-Type":"application/json; charset=utf-8",
    "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods":"POST, OPTIONS",
    "Access-Control-Max-Age":"86400",
    "Cache-Control":"no-store",
    "Vary":"Origin",
    "X-Content-Type-Options":"nosniff"
  };
  if (origin && ALLOWED_ORIGINS.has(origin)) h["Access-Control-Allow-Origin"]=origin;
  return h;
}
function json(data: unknown,status=200,origin:string|null=null){
  return new Response(JSON.stringify(data),{status,headers:headers(origin)});
}
async function authorized(req:Request){
  const auth=req.headers.get("Authorization");
  const key=Deno.env.get("SUPABASE_PUBLISHABLE_KEY")||Deno.env.get("SUPABASE_ANON_KEY")||"";
  const url=Deno.env.get("SUPABASE_URL")||"";
  if(!auth?.startsWith("Bearer ")||!key||!url)return false;
  try{
    return (await fetch(url+"/auth/v1/user",{headers:{Authorization:auth,apikey:key}})).ok;
  }catch{return false;}
}
Deno.serve(async(req:Request)=>{
  const origin=req.headers.get("Origin");
  if(origin&&!ALLOWED_ORIGINS.has(origin))return json({error:"Origin not allowed",code:"ORIGIN_NOT_ALLOWED"},403,origin);
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers:headers(origin)});
  if(req.method!=="POST")return json({error:"POST only"},405,origin);
  if(!(await authorized(req)))return json({error:"Authentication required",code:"AUTH_REQUIRED"},401,origin);
  const key=Deno.env.get("OPENAI_API_KEY")||"";
  if(!key)return json({error:"OpenAI API key is not configured",code:"OPENAI_NOT_CONFIGURED"},503,origin);
  let body:any;
  try{body=await req.json();}catch{return json({error:"Invalid JSON",code:"INVALID_JSON"},400,origin);}
  const prompt=String(body?.prompt||"").trim();
  if(!prompt)return json({error:"prompt is required",code:"PROMPT_REQUIRED"},400,origin);
  if(prompt.length>MAX_PROMPT)return json({error:"prompt is too long",code:"PROMPT_TOO_LONG"},413,origin);

  const size=["1024x1024","1024x1536","1536x1024","auto"].includes(body?.size)?body.size:"auto";
  const quality=["low","medium","high","auto"].includes(body?.quality)?body.quality:"auto";
  const format=["png","webp","jpeg"].includes(body?.output_format)?body.output_format:"png";
  const background=["transparent","opaque","auto"].includes(body?.background)?body.background:"auto";
  const refs=Array.isArray(body?.images)?body.images.slice(0,MAX_REFERENCE_IMAGES):[];
  const input:any[]=[{type:"input_text",text:prompt}];
  for(const ref of refs){
    const data=String(ref?.data||"");
    if(!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=\r\n]+$/i.test(data))continue;
    const bytes=Math.floor(data.split(",")[1].replace(/\s+/g,"").length*3/4);
    if(bytes>MAX_REFERENCE_BYTES)continue;
    input.push({type:"input_image",image_url:data,detail:"high"});
  }

  const imageModels=refs.length
    ? ["gpt-image-2.5-sunburst","gpt-image-2"]
    : ["gpt-image-2.5-flare","gpt-image-2"];
  let lastMessage="Image generation failed";
  let lastCode="IMAGE_GENERATION_FAILED";
  let lastStatus=502;

  for(const imageModel of imageModels){
    try{
      const r=await fetch("https://api.openai.com/v1/responses",{
        method:"POST",
        headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},
        body:JSON.stringify({
          // Use a current mainline model to orchestrate the image-generation tool.
          model:"gpt-6-luna",
          input,
          tool_choice:{type:"image_generation"},
          tools:[{
            type:"image_generation",
            model:imageModel,
            action:refs.length?"auto":"generate",
            background,
            size,
            quality,
            output_format:format
          }]
        })
      });
      const raw=await r.text();
      let data:any={};try{data=JSON.parse(raw);}catch{}
      if(!r.ok){
        lastMessage=String(data?.error?.message||"Image generation failed").slice(0,500);
        lastCode=r.status===429?"IMAGE_QUOTA_OR_RATE_LIMIT":"IMAGE_GENERATION_FAILED";
        lastStatus=r.status===429?429:502;
        // Authentication and quota failures affect both models; do not retry them.
        if(r.status===401||r.status===403||r.status===429)break;
        continue;
      }
      const call=(data?.output||[]).find((x:any)=>x?.type==="image_generation_call");
      const b64=call?.result||"";
      if(!b64){
        lastMessage="The image model returned no image.";
        lastCode="IMAGE_EMPTY";
        lastStatus=502;
        continue;
      }
      return json({
        ok:true,
        image:"data:image/"+format+";base64,"+b64,
        format,
        size,
        quality,
        model:imageModel
      },200,origin);
    }catch(error){
      lastMessage=error instanceof Error?error.message:"Image service unavailable";
      lastCode="IMAGE_NETWORK_FAILED";
      lastStatus=502;
    }
  }
  return json({error:lastMessage,code:lastCode},lastStatus,origin);
});
