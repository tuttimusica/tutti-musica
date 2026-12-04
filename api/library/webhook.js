// Isolated Stripe test-mode webhook for Tutti's PDF books.
// Never reuse this route or its keys for live subscriptions or physical goods.
import Stripe from 'stripe';
import {createClient} from '@supabase/supabase-js';
const STAGING='https://vscuqfoyrycfzthexvjy.supabase.co';
export const config={api:{bodyParser:false}};
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'method_not_allowed'});}
 const url=process.env.TUTTI_LIBRARY_TEST_SUPABASE_URL;
 const serviceKey=process.env.TUTTI_LIBRARY_TEST_SUPABASE_SERVICE_ROLE_KEY;
 const stripeKey=process.env.TUTTI_LIBRARY_TEST_STRIPE_SECRET_KEY;
 const signing=process.env.TUTTI_LIBRARY_TEST_WEBHOOK_SECRET;
 if(process.env.TUTTI_LIBRARY_TEST_CHECKOUT_ENABLED!=='true'||url!==STAGING||
  !serviceKey||!stripeKey?.startsWith('sk_test_')||!signing?.startsWith('whsec_'))
  return res.status(503).json({error:'webhook_not_configured'});
 const signature=req.headers['stripe-signature'];
 if(!signature)return res.status(400).json({error:'missing_signature'});
 let raw;
 try{
  const chunks=[];for await(const chunk of req)chunks.push(Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk));
  raw=Buffer.concat(chunks);
  if(raw.length>1000000)return res.status(413).json({error:'payload_too_large'});
 }catch{return res.status(400).json({error:'invalid_payload'});}
 const stripe=new Stripe(stripeKey);
 let event;
 try{event=stripe.webhooks.constructEvent(raw,signature,signing);}
 catch{return res.status(400).json({error:'invalid_webhook_signature'});}
 if(event.livemode)return res.status(400).json({error:'live_event_forbidden'});
 const db=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
 if(event.type==='checkout.session.completed'||event.type==='checkout.session.async_payment_succeeded'){
  const session=event.data.object;
  if(session.metadata?.tipo!=='livro_digital')return res.status(200).json({ignored:true});
  if(session.payment_status!=='paid')return res.status(200).json({received:true,waitingForPayment:true});
  const orderId=session.metadata?.order_id;
  const paymentIntent=typeof session.payment_intent==='string'?session.payment_intent:session.payment_intent?.id;
  if(!orderId||!paymentIntent||session.currency!=='brl'||!Number.isInteger(session.amount_total))
   return res.status(400).json({error:'invalid_book_payment'});
  const {error,result}=await (async()=>{
   const {data,error}=await db.rpc('livros_confirmar_pagamento',{
    p_event_id:event.id,p_pedido_id:orderId,p_stripe_session_id:session.id,
    p_total_centavos:session.amount_total,p_payment_intent:paymentIntent
   });return {result:data,error};
  })();
  if(error)return res.status(500).json({error:'payment_reconciliation_failed'});
  return res.status(200).json({received:true,processed:result?.processed===true});
 }
 // A refund does not automatically re-grant an entitlement.
 // Fulfillment and refunds must be reconciled separately under the refund policy.
 return res.status(200).json({received:true,ignored:true});
}
