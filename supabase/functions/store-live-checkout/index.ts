// PRODUCTION SOURCE ONLY. DO NOT DEPLOY OR ENABLE before end-to-end rehearsal, fiscal/legal clearance and explicit launch approval.
import Stripe from 'npm:stripe@23.1.0';
import {createClient} from 'npm:@supabase/supabase-js@2';
const PROJECT='viwxalwpvuvgcyxsdjbi';
const PRODUCTION_SITE='https://tutti-musica.vercel.app';
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':PRODUCTION_SITE,'Access-Control-Allow-Headers':'authorization, apikey, x-client-info, content-type','Access-Control-Allow-Methods':'POST,OPTIONS'}});
function envSecret(){return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||Deno.env.get('TUTTI_STORE_PROD_SERVICE_ROLE_KEY')||'';}
function liveConfig(){
  const url=Deno.env.get('SUPABASE_URL')||'';
  let host='';try{host=new URL(url).hostname}catch{}
  const stripeKey=Deno.env.get('TUTTI_STORE_LIVE_SECRET_KEY')||'';
  const webhookSecret=Deno.env.get('TUTTI_STORE_LIVE_WEBHOOK_SECRET')||'';
  const serviceKey=envSecret();
  const carrierToken=Deno.env.get('TUTTI_MELHOR_ENVIO_LIVE_TOKEN')||'';
  const enabled=Deno.env.get('TUTTI_STORE_LIVE_ENABLED')==='true'&&
    Deno.env.get('TUTTI_STORE_FISCAL_READY')==='true'&&
    Deno.env.get('TUTTI_STORE_LOGISTICS_READY')==='true'&&
    Deno.env.get('TUTTI_STORE_FINAL_RELEASE_APPROVED')==='true'&&
    Deno.env.get('TUTTI_STORE_LIVE_ACCOUNT_ID')==='acct_1UZuju0U9nB6Q0cf';
  if(host!==PROJECT+'.supabase.co'||!enabled||!/^sk_live_/.test(stripeKey)||!/^whsec_/.test(webhookSecret)||!serviceKey||!carrierToken)return null;
  return {url,stripeKey,serviceKey,carrierToken};
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return json({ok:true});
 if(req.method!=='POST')return json({error:'method_not_allowed'},405);
 const origin=req.headers.get('origin');
 if(origin&&origin!==PRODUCTION_SITE)return json({error:'invalid_origin'},403);
 const config=liveConfig();
 if(!config)return json({error:'store_live_checkout_disabled'},503);
 const authHeader=req.headers.get('authorization')||'';
 const token=/^Bearer\s+(.+)$/i.exec(authHeader)?.[1];
 if(!token)return json({error:'login_required'},401);
 const publishable=Deno.env.get('SUPABASE_ANON_KEY')||'';
 if(!publishable)return json({error:'public_key_missing'},503);
 const userClient=createClient(config.url,publishable,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error:userErr}=await userClient.auth.getUser(token);
 if(userErr||!user?.email||!user.email_confirmed_at)return json({error:'verified_login_required'},401);
 let input:any;try{input=await req.json()}catch{return json({error:'invalid_json'},400)}
 if(!input||typeof input!=='object'||Array.isArray(input))return json({error:'invalid_body'},400);
 const variantId=input.variantId,quantity=input.quantity,addressId=input.addressId,serviceId=input.serviceId;
 if(!Number.isSafeInteger(variantId)||variantId<1||!Number.isSafeInteger(quantity)||quantity<1||quantity>10||
 typeof addressId!=='string'||!/^[0-9a-f-]{36}$/i.test(addressId)||typeof serviceId!=='string'||!/^[0-9]{1,4}$/.test(serviceId))
 return json({error:'invalid_checkout_selection'},400);
 const admin=createClient(config.url,config.serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:address,error:addrError}=await admin.from('loja_enderecos').select('*').eq('id',addressId).eq('user_id',user.id).maybeSingle();
 if(addrError||!address)return json({error:'shipping_address_not_found'},400);
 const {data:variant,error:vErr}=await admin.from('loja_variantes').select('id,ativo,preco,produtos_loja(id,preco,publicado,nome,peso_gramas,largura_cm,altura_cm,comprimento_cm)').eq('id',variantId).maybeSingle();
 const product=variant?.produtos_loja as any;
 if(vErr||!variant?.ativo||!product?.publicado)return json({error:'unavailable_product'},409);
 const grams=Number(product.peso_gramas),width=Number(product.largura_cm),height=Number(product.altura_cm),length=Number(product.comprimento_cm),price=Number(variant.preco??product.preco);
 if([grams,width,height,length,price].some(x=>!Number.isFinite(x)||x<=0))return json({error:'invalid_package_measurements'},409);
 const shipReq={from:{postal_code:'26115490'},to:{postal_code:String(address.cep)},products:[{id:String(variantId),width,height,length,weight:grams/1000,insurance_value:price,quantity}],options:{receipt:false,own_hand:false}};
 let carrier:any;
 try{
   const resp=await fetch('https://melhorenvio.com.br/api/v2/me/shipment/calculate',{
     method:'POST',headers:{Authorization:'Bearer '+config.carrierToken,'Content-Type':'application/json','Accept':'application/json','User-Agent':'TuttiMusica (tuttimusica.tm@gmail.com)'},body:JSON.stringify(shipReq),signal:AbortSignal.timeout(12000)});
   if(!resp.ok)return json({error:'carrier_quote_failed'},503);
   const results=await resp.json();
   if(!Array.isArray(results))return json({error:'invalid_carrier_response'},503);
   carrier=results.find((q:any)=>!q.error&&String(q.id)===serviceId&&(q.custom_price??q.price)!=null&&Number.isFinite(Number(q.custom_price??q.price))&&Number(q.custom_price??q.price)>=0);
 }catch{return json({error:'carrier_unavailable'},503)}
 if(!carrier)return json({error:'shipping_service_unavailable'},409);
 const shipping=Math.round(Number(carrier.custom_price??carrier.price)*100)/100;
 const freight={live:true,service_id:serviceId,name:String(carrier.name??'Entrega'),carrier:String(carrier.company?.name??'Transportadora'),days:Number(carrier.custom_delivery_time??carrier.delivery_time)||null,cep:String(address.cep)};
 const expires=Math.floor(Date.now()/1000)+30*60;
 const {data:order,error:reservationErr}=await admin.rpc('loja_reservar_pedido_live',{
   p_user_id:user.id,p_variante_id:variantId,p_quantidade:quantity,p_endereco:address,
   p_frete:freight,p_frete_valor:shipping,p_expires_at:new Date(expires*1000).toISOString()
 });
 if(reservationErr||!order?.id)return json({error:reservationErr?.message==='insufficient_physical_stock'?'out_of_stock':'reservation_failed'},409);
 const stripe=new Stripe(config.stripeKey);
 let createdSessionId:string|null=null;
 try{
   // Line items represent the checked DB price and quoted delivery. The browser cannot set amounts.
   const productsCents=Math.round((Number(order.subtotal)-Number(order.discount))*100);
   const freightCents=Math.round(Number(order.shipping)*100);
   if(productsCents<50||freightCents<0)throw Error('invalid_order_totals');
   const session=await stripe.checkout.sessions.create({
     mode:'payment',expires_at:expires,customer_email:user.email,client_reference_id:order.id,
     line_items:[
       {price_data:{currency:'brl',product_data:{name:String(order.product_name)+' ('+quantity+'x)'},unit_amount:productsCents},quantity:1},
       ...(freightCents>0?[{price_data:{currency:'brl',product_data:{name:'Frete '+freight.carrier+' — '+freight.name},unit_amount:freightCents},quantity:1}]:[])
     ],
     metadata:{store:'tutti_store_live',order_id:order.id,environment:PROJECT},
     success_url:PRODUCTION_SITE+'/loja?store_checkout=success',
     cancel_url:PRODUCTION_SITE+'/loja?store_checkout=cancel',
   },{idempotencyKey:'tutti-live-order-'+order.id});
   createdSessionId=session.id;
   if(!session.url||session.livemode!==true)throw Error('unsafe_stripe_session');
   const {data:attached,error:attachErr}=await admin.from('loja_pedidos')
     .update({stripe_checkout_session_id:session.id})
     .eq('id',order.id).eq('status','aguardando_pagamento')
     .select('id').single();
   if(attachErr||!attached?.id)throw Error('checkout_persistence_failed');
   return json({url:session.url,orderId:order.id,live:true});
 }catch(e){
   // For failures after creating the Stripe session, expire it before releasing stock.
   // A session awaiting payment must not stay payable after its reservation is cancelled.
   const stripeErr=e as {message?:string};
   try{
     const {data:attached}=await admin.from('loja_pedidos').select('stripe_checkout_session_id').eq('id',order.id).maybeSingle();
     const toExpire=createdSessionId||attached?.stripe_checkout_session_id;
     if(toExpire)await stripe.checkout.sessions.expire(toExpire);
     const releaseKey='create_failed_'+order.id;
     const {error:releaseErr}=await admin.rpc('loja_liberar_reserva_live',{p_pedido_id:order.id,p_event_id:releaseKey});
     if(releaseErr)throw releaseErr;
   }catch{ /* Fail closed: operator needs to inspect unmatched reservation. */ }
   return json({error:'store_live_session_failed',detail:stripeErr.message==='checkout_persistence_failed'?'checkout_persistence_failed':undefined},503);
 }
});
