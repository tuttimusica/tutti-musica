// Tutti Store: read-only Melhor Envio shipment tracking, STAGING ONLY.
// No label purchases, cart operations, shipping fees or status mutations.
import {createClient} from 'npm:@supabase/supabase-js@2';
const ORIGIN='https://tutti-musica-git-feature-tutti-store-sandbox-20261203-tutti8.vercel.app';
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{
 'Content-Type':'application/json','Cache-Control':'no-store',
 'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Headers':'authorization, apikey, x-client-info, content-type',
 'Access-Control-Allow-Methods':'POST,OPTIONS'}});
Deno.serve(async(req)=>{
 if(req.method==='OPTIONS')return json({ok:true});
 if(req.method!=='POST')return json({error:'method_not_allowed'},405);
 const base=Deno.env.get('SUPABASE_URL')||'';
 let host='';try{host=new URL(base).hostname;}catch{}
 if(host!=='vscuqfoyrycfzthexvjy.supabase.co')return json({error:'staging_only'},503);
 const token=/^Bearer\s+(.+)$/i.exec(req.headers.get('authorization')||'')?.[1];
 const key=Deno.env.get('SUPABASE_ANON_KEY')||'';
 if(!token||!key)return json({error:'login_required'},401);
 const client=createClient(base,key,{auth:{persistSession:false,autoRefreshToken:false},
  global:{headers:{Authorization:'Bearer '+token}}});
 const {data:{user},error:authError}=await client.auth.getUser(token);
 if(authError||!user)return json({error:'login_required'},401);
 const {data:isAdmin,error:adminError}=await client.rpc('loja_admin_verificado');
 if(adminError||isAdmin!==true)return json({error:'admin_only'},403);
 let body:unknown;try{body=await req.json();}catch{return json({error:'invalid_json'},400);}
 if(!body||typeof body!=='object'||Array.isArray(body))return json({error:'invalid_request'},400);
 const orderId=(body as Record<string,unknown>).orderId;
 if(typeof orderId!=='string'||!/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(orderId))return json({error:'invalid_order_id'},400);
 const {data:order,error:orderErr}=await client.from('loja_pedidos')
  .select('id,status,loja_envios(etiqueta_ref)').eq('id',orderId).maybeSingle();
 if(orderErr||!order)return json({error:'order_not_found'},404);
 if(!['pago','em_preparacao','em_producao','enviado','entregue'].includes(order.status))
  return json({error:'order_unpaid'},409);
 const shipments=order.loja_envios as unknown as {etiqueta_ref:string|null}[];
 const reference=shipments?.[0]?.etiqueta_ref||'';
 if(!/^[a-z0-9-]{5,100}$/i.test(reference))return json({error:'valid_melhor_envio_reference_required'},409);
 const carrierToken=Deno.env.get('TUTTI_MELHOR_ENVIO_SANDBOX_TOKEN')||'';
 if(!carrierToken)return json({error:'carrier_not_connected'},503);
 try{
   const response=await fetch('https://sandbox.melhorenvio.com.br/api/v2/me/shipment/tracking',{
     method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json',
       'Authorization':'Bearer '+carrierToken,
       'User-Agent':'TuttiMusica (tuttimusica.tm@gmail.com)'},
     body:JSON.stringify({orders:[reference]}),signal:AbortSignal.timeout(12000)
   });
   if(!response.ok)return json({error:'carrier_tracking_unavailable'},502);
   const raw=await response.json();
   // Read-only, restrict size of the external payload. No guarantee of carrier status.
   const serialized=JSON.stringify(raw);
   if(serialized.length>10000)return json({error:'carrier_response_too_large'},502);
   return json({sandbox:true,reference,tracking:raw,automaticOrderUpdate:false});
 }catch{return json({error:'carrier_unavailable'},502);}
});
