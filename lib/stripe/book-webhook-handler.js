import Stripe from 'stripe';
import {createClient} from '@supabase/supabase-js';
import {validateBookPayment} from './digital-book-policy.js';

import {sendBookTestReceipt} from './digital-book-receipt.js';


async function rawBody(req){
 const chunks=[];let size=0;
 for await(const chunk of req){const b=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk);size+=b.length;if(size>1048576)throw new Error('body_too_large');chunks.push(b);}
 return Buffer.concat(chunks);
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({error:'method_not_allowed'});
 const env=process.env;
 if(env.VERCEL_ENV!=='preview'||env.TUTTI_BOOK_TEST_CHECKOUT!=='true'||
 env.SUPABASE_URL!=='https://vscuqfoyrycfzthexvjy.supabase.co'||env.VITE_SUPABASE_URL!==env.SUPABASE_URL||
 !env.STRIPE_SECRET_KEY?.startsWith('sk_test_')||!env.SUPABASE_SERVICE_ROLE_KEY||
 !env.TUTTI_BOOK_TEST_WEBHOOK_SECRET||!env.TUTTI_BOOK_TEST_PRICE_ID)
 return res.status(503).json({error:'book_webhook_disabled'});
 const stripe=new Stripe(env.STRIPE_SECRET_KEY);
 let event;
 try{const sig=req.headers['stripe-signature'];if(typeof sig!=='string')throw new Error('signature');event=stripe.webhooks.constructEvent(await rawBody(req),sig,env.TUTTI_BOOK_TEST_WEBHOOK_SECRET);}
 catch{return res.status(400).json({error:'invalid_signature'});}
 if(event.livemode!==false)return res.status(400).json({error:'environment_mismatch'});
 if(!['checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.expired','charge.refunded'].includes(event.type))return res.status(200).json({received:true,ignored:true});
 const incoming=event.data.object;
 if(event.type!=='charge.refunded'&&incoming.metadata?.tipo!=='livro_digital')return res.status(200).json({received:true,ignored:true});
 const admin=createClient(env.SUPABASE_URL,env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
 try{
 let session;
 let closing=null;
 if(event.type==='charge.refunded'){
  const charge=await stripe.charges.retrieve(incoming.id);
  if(charge.livemode!==false||charge.currency!=='brl'||charge.amount!==2990||charge.amount_refunded!==2990||charge.refunded!==true||typeof charge.payment_intent!=='string')return res.status(200).json({received:true,ignored:true});
  const refunds=await stripe.refunds.list({charge:charge.id,limit:100});
  if(refunds.has_more||refunds.data.filter(x=>x.status==='succeeded').reduce((sum,x)=>sum+x.amount,0)!==2990)return res.status(200).json({received:true,ignored:true});
  const matches=await stripe.checkout.sessions.list({payment_intent:charge.payment_intent,limit:2});
  if(matches.has_more||matches.data.length!==1)return res.status(200).json({received:true,ignored:true});
  session=await stripe.checkout.sessions.retrieve(matches.data[0].id);
  if(session.payment_intent!==charge.payment_intent)return res.status(400).json({error:'payment_mismatch'});
  closing='full_refund';
 }else{
  session=await stripe.checkout.sessions.retrieve(incoming.id);
  if(event.type==='checkout.session.expired'){
   if(session.status!=='expired'||session.payment_status!=='unpaid')return res.status(400).json({error:'expiration_mismatch'});
   closing='expired';
  }
 }
 if(session.metadata?.tipo!=='livro_digital')return res.status(200).json({received:true,ignored:true});
 if(session.livemode!==false||session.mode!=='payment')return res.status(400).json({error:'environment_mismatch'});
 const {data:order,error:orderError}=await admin.from('livros_pedidos').select('id,user_id,status,total,moeda,stripe_session_id').eq('stripe_session_id',session.id).maybeSingle();
 if(orderError||!order)throw orderError||new Error('order_missing');
 const {data:items,error:itemError}=await admin.from('livros_pedido_itens').select('livro_id,preco_pago').eq('pedido_id',order.id);
 if(itemError)throw itemError;
 if(items?.length!==1||items[0].livro_id!==env.TUTTI_BOOK_TEST_BOOK_ID||Number(items[0].preco_pago)!==29.9||order.moeda!=='BRL'||Number(order.total)!==29.9)return res.status(400).json({error:'order_mismatch'});
 const lines=await stripe.checkout.sessions.listLineItems(session.id,{limit:2});
 if(closing){
  if(session.client_reference_id!==order.user_id||session.metadata?.user_id!==order.user_id||session.metadata?.pedido_id!==order.id||session.metadata?.livro_id!==items[0].livro_id||session.currency!=='brl'||session.amount_total!==2990||lines.has_more||lines.data.length!==1||lines.data[0].price?.id!==env.TUTTI_BOOK_TEST_PRICE_ID||lines.data[0].quantity!==1)return res.status(400).json({error:'closing_mismatch'});
  const {data,error}=await admin.rpc('livros_encerrar_pedido_teste',{p_event_id:event.id,p_session_id:session.id,p_payment_intent:typeof session.payment_intent==='string'?session.payment_intent:null,p_tipo:closing});
  if(error)throw error;
  return res.status(200).json({received:true,processed:data?.processed===true});
 }
 if(lines.has_more||!validateBookPayment(session,{...order,livro_id:items[0].livro_id,total_centavos:2990},lines.data,env.TUTTI_BOOK_TEST_PRICE_ID,false)){
 if(session.payment_status!=='paid')return res.status(200).json({received:true,not_paid:true});
 return res.status(400).json({error:'payment_mismatch'});
 }
 const pi=await stripe.paymentIntents.retrieve(session.payment_intent,{expand:['latest_charge']});
 const charge=pi.latest_charge;
 if(pi.status!=='succeeded'||pi.currency!=='brl'||pi.amount_received!==2990||!charge||typeof charge==='string'||charge.refunded||charge.disputed||charge.amount_refunded>0)return res.status(400).json({error:'payment_reversed_or_invalid'});
 const {data,error}=await admin.rpc('livros_confirmar_pagamento',{p_event_id:event.id,p_pedido_id:order.id,p_stripe_session_id:session.id,p_total_centavos:2990,p_payment_intent:session.payment_intent});
 if(error)throw error;
 // Receipt failure never rolls back an entitlement. Retry only via controlled reconciliation.
 let receipt='disabled';
 if(env.TUTTI_BOOK_TEST_EMAIL==='true'&&data?.processed===true&&order.status==='pendente'){
 try{
 const {data:buyer,error:buyerError}=await admin.auth.admin.getUserById(order.user_id);
 if(buyerError)throw buyerError;
 if(buyer.user?.email_confirmed_at)receipt=(await sendBookTestReceipt({orderId:order.id,email:buyer.user.email})).status;
 else receipt='unverified_email';
 }catch{receipt='failed';console.warn('Book test receipt failed',order.id);}
 }
 return res.status(200).json({received:true,processed:data?.processed===true,receipt});
 }catch{return res.status(503).json({error:'fulfillment_unavailable'});}
}
