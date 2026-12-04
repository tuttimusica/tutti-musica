// PRODUCTION SOURCE ONLY. Do not deploy before launch approval; verify Stripe live event signatures.
import Stripe from 'npm:stripe@23.1.0';
import {createClient} from 'npm:@supabase/supabase-js@2';
const PROJECT='viwxalwpvuvgcyxsdjbi';
const respond=(status:number,obj:unknown)=>new Response(JSON.stringify(obj),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
Deno.serve(async req=>{
 if(req.method!=='POST')return respond(405,{error:'method_not_allowed'});
 const url=Deno.env.get('SUPABASE_URL')||'';
 let host='';try{host=new URL(url).hostname}catch{}
 if(host!==PROJECT+'.supabase.co')return respond(503,{error:'staging_only'});
 const stripeKey=Deno.env.get('TUTTI_STORE_LIVE_SECRET_KEY')||'';
 const signatureSecret=Deno.env.get('TUTTI_STORE_LIVE_WEBHOOK_SECRET')||'';
 const serviceKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||Deno.env.get('TUTTI_STORE_PROD_SERVICE_ROLE_KEY')||'';
 if(Deno.env.get('TUTTI_STORE_LIVE_ENABLED')!=='true'||
   Deno.env.get('TUTTI_STORE_FISCAL_READY')!=='true'||
   Deno.env.get('TUTTI_STORE_LOGISTICS_READY')!=='true'||
   Deno.env.get('TUTTI_STORE_FINAL_RELEASE_APPROVED')!=='true'||
   Deno.env.get('TUTTI_STORE_LIVE_ACCOUNT_ID')!=='acct_1UZuju0U9nB6Q0cf'||!stripeKey.startsWith('sk_live_')||
   !signatureSecret.startsWith('whsec_')||!serviceKey)
   return respond(503,{error:'store_live_webhook_disabled'});
 const signature=req.headers.get('stripe-signature');
 if(!signature)return respond(400,{error:'missing_stripe_signature'});
 const stripe=new Stripe(stripeKey);
 let event:Stripe.Event;
 try{event=await stripe.webhooks.constructEventAsync(await req.text(),signature,signatureSecret);}
 catch{return respond(400,{error:'invalid_signature'});}
 if(!event.livemode)return respond(400,{error:'test_events_not_supported'});
 const allowed=['checkout.session.completed','checkout.session.async_payment_succeeded',
   'checkout.session.async_payment_failed','checkout.session.expired'];
 if(!allowed.includes(event.type))return respond(200,{ignored:true});
 const session=event.data.object as Stripe.Checkout.Session;
 const orderId=session.metadata?.order_id||'';
 if(session.metadata?.store!=='tutti_store_live'||session.metadata?.environment!==PROJECT||
   !/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(orderId))return respond(200,{ignored:true});
 const admin=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:order,error:orderError}=await admin.from('loja_pedidos')
 .select('id,subtotal,desconto,frete,total,status,stripe_checkout_session_id').eq('id',orderId).maybeSingle();
 if(orderError)return respond(500,{error:'order_lookup_failed'});
 if(!order)return respond(200,{ignored:true});
 if(order.stripe_checkout_session_id!==session.id)return respond(409,{error:'unmatched_checkout_session'});
 if(session.currency!=='brl'||session.livemode!==true)return respond(400,{error:'unsafe_checkout_session'});
 if(Math.round(Number(order.total)*100)!==session.amount_total)return respond(409,{error:'order_amount_mismatch'});
 const successful=event.type==='checkout.session.async_payment_succeeded'||
  (event.type==='checkout.session.completed'&&session.payment_status==='paid');
 if(successful){
   const paymentIntent=typeof session.payment_intent==='string'?session.payment_intent:session.payment_intent?.id||'';
   const {data,error}=await admin.rpc('loja_finalizar_pedido_live',{
     p_pedido_id:orderId,p_event_id:event.id,p_payment_intent:paymentIntent});
   if(error)return respond(500,{error:'order_settlement_failed'});
   return respond(200,{status:data});
 }
 if(event.type==='checkout.session.expired'||event.type==='checkout.session.async_payment_failed'){
   const {data,error}=await admin.rpc('loja_liberar_reserva_live',{
     p_pedido_id:orderId,p_event_id:event.id});
   if(error)return respond(500,{error:'reservation_release_failed'});
   return respond(200,{status:data});
 }
 // checkout.session.completed may mean Pix pending, not paid.
 return respond(200,{pending:true});
});
