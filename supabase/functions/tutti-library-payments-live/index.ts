import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import Stripe from "npm:stripe@23.1.0";
import { createClient } from "npm:@supabase/supabase-js@2.118.0";

const EXPECTED_PRODUCTION = "https://viwxalwpvuvgcyxsdjbi.supabase.co";
// Dedicated commercial API: live checkout requires separate verified live keys,
// verified live webhook secret, and an explicit release flag. Default: CLOSED.
const corsBase = {
  "Access-Control-Allow-Methods":"POST, GET, OPTIONS",
  "Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type",
  "Cache-Control":"no-store",
};
function json(body:unknown,status=200,origin="*"){
 return new Response(JSON.stringify(body),{
  status,headers:{...corsBase,"Access-Control-Allow-Origin":origin,"Content-Type":"application/json; charset=utf-8"}
 });
}
function originAllowed(origin:string|null):boolean{
 return !!origin && /^https:\/\/tutti-musica\.vercel\.app$/i.test(origin);
}
function credentials(){
 const url=Deno.env.get("SUPABASE_URL")||"";
 const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
 const stripeKey=Deno.env.get("TUTTI_LIBRARY_LIVE_STRIPE_SECRET_KEY")||"";
 const signing=Deno.env.get("TUTTI_LIBRARY_LIVE_WEBHOOK_SECRET")||"";
 const enabled=Deno.env.get("TUTTI_LIBRARY_LIVE_CHECKOUT_ENABLED")==="true" &&
  url===EXPECTED_PRODUCTION && service.length>40 && stripeKey.startsWith("sk_live_") &&
  signing.startsWith("whsec_");
 return {url,service,stripeKey,signing,enabled};
}
Deno.serve(async(req:Request)=>{
 const path=new URL(req.url).pathname;
 const origin=req.headers.get("origin");
 const allowed=originAllowed(origin);
 const corsOrigin=allowed?origin!:"null";
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:{...corsBase,
  "Access-Control-Allow-Origin":corsOrigin}});
 if(req.method==="GET"&&path.endsWith("/status")){
  return json({service:"tutti-biblioteca",environment:"production",salesEnabled:enabled,mode:enabled?"live":"review"});
 }
 const {url,service,stripeKey,signing,enabled}=credentials();
 if(req.method!=="POST")return json({error:"method_not_allowed"},405,corsOrigin);
 if(path.endsWith("/checkout")){
  if(!allowed)return json({error:"origin_not_allowed"},403,corsOrigin);
  if(!enabled)return json({error:"library_checkout_not_approved",message:"Item Indisponível"},503,corsOrigin);
  const token=req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if(!token)return json({error:"authentication_required"},401,corsOrigin);
  try{
   const body=await req.json();
   const bookId=String(body.bookId||"");
   if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(bookId))
    return json({error:"invalid_book"},400,corsOrigin);
   const db=createClient(url,service,{auth:{autoRefreshToken:false,persistSession:false}});
   const {data:auth,error:authError}=await db.auth.getUser(token);
   const user=auth.user;
   if(authError||!user?.email_confirmed_at||!user.email)return json({error:"verified_account_required"},401,corsOrigin);
   const {data:book,error:bookError}=await db.from("livros_digitais")
    .select("id,titulo,preco,status").eq("id",bookId).single();
   if(bookError||!book||book.status!=="disponivel"||!(Number(book.preco)>0))
    return json({error:"book_unavailable",message:"Item Indisponível"},409,corsOrigin);
   const {data:license}=await db.from("livros_acessos").select("id")
    .eq("livro_id",bookId).eq("user_id",user.id).eq("situacao","ativo").maybeSingle();
   if(license)return json({error:"already_owned"},409,corsOrigin);
   const {data:files}=await db.from("livros_arquivos").select("id").eq("livro_id",bookId).limit(1);
   if(!files?.length)return json({error:"pdf_not_ready"},409,corsOrigin);
   const cents=Math.round(Number(book.preco)*100);
   if(!Number.isSafeInteger(cents)||cents<50||cents>100000000)
    return json({error:"invalid_price"},400,corsOrigin);
   const {data:order,error:orderError}=await db.from("livros_pedidos").insert({
    user_id:user.id,status:"pendente",total:Number(book.preco),moeda:"BRL"
   }).select("id").single();
   if(orderError||!order)return json({error:"order_failed"},503,corsOrigin);
   const {error:itemError}=await db.from("livros_pedido_itens").insert({
    pedido_id:order.id,livro_id:bookId,preco_pago:Number(book.preco)
   });
   if(itemError){
    await db.from("livros_pedidos").update({status:"falhou"}).eq("id",order.id);
    return json({error:"order_items_failed"},503,corsOrigin);
   }
   const stripe=new Stripe(stripeKey,{httpClient:Stripe.createFetchHttpClient()});
   let session;
   try{
    session=await stripe.checkout.sessions.create({
     mode:"payment",customer_email:user.email,
     line_items:[{price_data:{currency:"brl",product_data:{name:book.titulo},unit_amount:cents},quantity:1}],
     success_url:origin+"/loja?livro_checkout=retorno",
     cancel_url:origin+"/loja?livro_checkout=cancelado",
     client_reference_id:user.id,
     metadata:{tipo:"livro_digital",order_id:order.id,user_id:user.id,book_id:bookId}
    },{idempotencyKey:"tutti-library-"+order.id});
   }catch{
    await db.from("livros_pedidos").update({status:"falhou"}).eq("id",order.id);
    return json({error:"test_payment_unavailable"},503,corsOrigin);
   }
   const {error:saved}=await db.from("livros_pedidos").update({
    stripe_session_id:session.id
   }).eq("id",order.id);
   if(saved){
    try{await stripe.checkout.sessions.expire(session.id);}catch{}
    return json({error:"session_link_failed"},503,corsOrigin);
   }
   return json({checkoutUrl:session.url,orderId:order.id},200,corsOrigin);
  }catch{return json({error:"invalid_request"},400,corsOrigin);}
 }
 if(path.endsWith("/webhook")){
  if(!enabled)return json({error:"webhook_not_configured"},503);
  const signature=req.headers.get("stripe-signature");
  if(!signature)return json({error:"missing_signature"},400);
  const raw=await req.text();
  if(raw.length>1000000)return json({error:"payload_too_large"},413);
  const stripe=new Stripe(stripeKey,{httpClient:Stripe.createFetchHttpClient()});
  let event:Stripe.Event;
  try{
   event=await stripe.webhooks.constructEventAsync(raw,signature,signing,undefined,
    Stripe.createSubtleCryptoProvider());
  }catch{return json({error:"invalid_webhook_signature"},400);}
  if(event.livemode)return json({error:"live_event_forbidden"},400);
  if(event.type!=="checkout.session.completed"&&event.type!=="checkout.session.async_payment_succeeded")
   return json({received:true,ignored:true});
  const session=event.data.object as Stripe.Checkout.Session;
  if(session.metadata?.tipo!=="livro_digital")return json({received:true,ignored:true});
  if(session.payment_status!=="paid")return json({received:true,waitingForPayment:true});
  const orderId=session.metadata?.order_id;
  const paymentIntent=typeof session.payment_intent==="string"
   ?session.payment_intent:session.payment_intent?.id;
  if(!orderId||!paymentIntent||session.currency!=="brl"||!Number.isInteger(session.amount_total))
   return json({error:"invalid_book_payment"},400);
  const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await db.rpc("livros_confirmar_pagamento",{
   p_event_id:event.id,p_pedido_id:orderId,p_stripe_session_id:session.id,
   p_total_centavos:session.amount_total,p_payment_intent:paymentIntent
  });
  if(error)return json({error:"reconciliation_failed"},500);
  return json({received:true,processed:data?.processed===true});
 }
 return json({error:"unknown_route"},404,corsOrigin);
});
