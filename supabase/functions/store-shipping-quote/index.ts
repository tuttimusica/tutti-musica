// Tutti Store freight quotation — isolated STAGING Edge Function.
// No live labels, checkout sessions or customer charges.
import { createClient } from 'npm:@supabase/supabase-js@2';
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST,OPTIONS'}});
Deno.serve(async(req)=>{
 if(req.method==='OPTIONS')return json({ok:true});
 if(req.method!=='POST')return json({error:'method_not_allowed'},405);
 const base=Deno.env.get('SUPABASE_URL')||'';
 let host='';
 try { host=new URL(base).hostname; } catch { return json({error:'supabase_configuration_invalid'},503); }
 if(host!=='vscuqfoyrycfzthexvjy.supabase.co')return json({error:'staging_only'},503);
 const token=/^Bearer\s+(.+)$/i.exec(req.headers.get('authorization')||'')?.[1];
 if(!token)return json({error:'login_required'},401);
 const pubkey=Deno.env.get('SUPABASE_ANON_KEY');
 if(!pubkey)return json({error:'supabase_key_missing'},503);
 const sb=createClient(base,pubkey,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:'Bearer '+token}}});
 const {data:userData,error:authError}=await sb.auth.getUser(token);
 if(authError||!userData?.user)return json({error:'invalid_session'},401);
 let input:unknown;
 try{input=await req.json();}catch{return json({error:'invalid_json'},400)}
 if(!input||typeof input!=='object'||Array.isArray(input))return json({error:'invalid_payload'},400);
 const body=input as Record<string,unknown>;
 // Inputs must be actual JSON numbers/strings, not coerced objects or invalid fractions.
 const cep=typeof body.cep==='string'?body.cep.replace(/\D/g,''):'';
 const varianteId=body.varianteId, quantidade=body.quantidade;
 if(!/^\d{8}$/.test(cep)||!Number.isSafeInteger(varianteId)||varianteId<1||!Number.isSafeInteger(quantidade)||quantidade<1||quantidade>10)
   return json({error:'invalid_quote_input'},400);
 const {data:variant,error:lookup}=await sb.from('loja_variantes')
 .select('id,produto_id,preco,ativo,produtos_loja(id,preco,publicado,peso_gramas,largura_cm,altura_cm,comprimento_cm)')
 .eq('id',varianteId).maybeSingle();
 const p=variant?.produtos_loja as unknown as {preco:number;publicado:boolean;peso_gramas:number;largura_cm:number;altura_cm:number;comprimento_cm:number}|null;
 if(lookup||!variant||!variant.ativo||!p?.publicado)return json({error:'variant_not_available'},404);
 const price=Number(variant.preco??p.preco),weight=Number(p.peso_gramas),width=Number(p.largura_cm),height=Number(p.altura_cm),length=Number(p.comprimento_cm);
 if([price,weight,width,height,length].some(x=>!Number.isFinite(x)||x<=0))return json({error:'package_measurements_missing'},409);
 const tokenME=Deno.env.get('TUTTI_MELHOR_ENVIO_SANDBOX_TOKEN');
 if(!tokenME)return json({error:'shipping_provider_not_connected',sandbox:true},503);
 const payload={from:{postal_code:'26115490'},to:{postal_code:cep},products:[{id:String(varianteId),width,height,length,weight:weight/1000,insurance_value:price,quantity:quantidade}],options:{receipt:false,own_hand:false}};
 try{
 const response=await fetch('https://sandbox.melhorenvio.com.br/api/v2/me/shipment/calculate',{
 method:'POST',headers:{Authorization:'Bearer '+tokenME,'Content-Type':'application/json','Accept':'application/json','User-Agent':'TuttiMusica (tuttimusica.tm@gmail.com)'},body:JSON.stringify(payload),signal:AbortSignal.timeout(12000)});
 if(response.status===401||response.status===403)return json({error:'carrier_authorization_required',sandbox:true},503);
 if(response.status===429)return json({error:'carrier_rate_limited',sandbox:true},503);
 if(!response.ok)return json({error:'carrier_quote_failed',sandbox:true},502);
 const raw=await response.json();
 if(!Array.isArray(raw))return json({error:'invalid_carrier_response',sandbox:true},502);
 const quotes=raw.filter((x:any)=>x&&!x.error&&x.id!=null&&(x.custom_price??x.price)!=null&&
    Number.isFinite(Number(x.custom_price??x.price))&&Number(x.custom_price??x.price)>=0)
 .map((x:any)=>({
   serviceId:String(x.id),carrier:String(x.company?.name??'Transportadora'),
   service:String(x.name??'Entrega'),price:Math.round(Number(x.custom_price??x.price)*100)/100,
   days:Number.isInteger(Number(x.custom_delivery_time??x.delivery_time))&&Number(x.custom_delivery_time??x.delivery_time)>=0
      ? Number(x.custom_delivery_time??x.delivery_time):null,
 })).slice(0,20);
 return json({
   quotes,sandbox:true,estimatedPackage:true,packageReference:{grams:weight,widthCm:width,heightCm:height,lengthCm:length,quantity:quantidade},
   note:'Valores simulados de homologação; não representam preços finais de postagem.'
 });
 }catch{return json({error:'shipping_service_unavailable'},502)}
});