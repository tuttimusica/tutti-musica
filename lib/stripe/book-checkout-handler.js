import Stripe from 'stripe';
import {createClient} from '@supabase/supabase-js';
import {validateBookPrice} from './digital-book-policy.js';
import {bookRuntime,verifyBookAccount} from './book-runtime.js';

// Checkout requires an explicit environment-specific opt-in.
export default async function handler(req,res) {
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST') return res.status(405).json({error:'method_not_allowed'});
 const env=process.env;
 const cfg=bookRuntime(env,'checkout');
 if(!cfg||!cfg.returnUrl)return res.status(503).json({error:'book_checkout_disabled'});
 const admin=createClient(cfg.url,cfg.service,{auth:{persistSession:false,autoRefreshToken:false}});
 const stripe=new Stripe(cfg.key);
 let orderId;
 try {
  const token=String(req.headers.authorization||'').match(/^Bearer (\S+)$/i)?.[1];
  if(!token)return res.status(401).json({error:'login_required'});
  const {data:{user},error:authError}=await admin.auth.getUser(token);
  if(authError||!user)return res.status(401).json({error:'login_required'});
  const bookId=req.body?.bookId;
  if(typeof bookId!=='string'||bookId!==cfg.bookId)return res.status(404).json({error:'book_unavailable'});
  const {data:book,error:bookError}=await admin.from('livros_digitais').select('id,preco,status').eq('id',bookId).maybeSingle();
  if(bookError)throw bookError;
  if(!book||book.status!==cfg.requiredStatus||Number(book.preco)!==29.9)return res.status(409).json({error:'book_unavailable'});
  const {data:access,error:accessError}=await admin.from('livros_acessos').select('id').eq('user_id',user.id).eq('livro_id',bookId).eq('situacao','ativo').maybeSingle();
  if(accessError)throw accessError;
  if(access)return res.status(409).json({error:'already_owned'});
  if(!await verifyBookAccount(stripe,cfg))return res.status(503).json({error:'stripe_account_mismatch'});
  const price=await stripe.prices.retrieve(cfg.priceId);
  if(!validateBookPrice(price,2990,cfg.live))return res.status(503).json({error:'price_mismatch'});
  const returnUrl=new URL(cfg.returnUrl);
  if(returnUrl.protocol!=='https:'||(cfg.live?!['tuttimusica.com.br','www.tuttimusica.com.br','tutti-musica.vercel.app'].includes(returnUrl.hostname):returnUrl.hostname!==env.VERCEL_URL))return res.status(503).json({error:'return_url_mismatch'});
  const {data:reserved,error:reserveError}=await admin.rpc(cfg.reserveRpc,{p_user_id:user.id,p_livro_id:bookId});
  if(reserveError){
   if(reserveError.message==='already_owned')return res.status(409).json({error:'already_owned'});
   if(reserveError.message!=='existing_order')throw reserveError;
   // Resume only a previously recorded, still-open session belonging to this buyer and book.
   const {data:pending,error:pendingError}=await admin.from('livros_pedidos')
    .select('id,stripe_session_id,livros_pedido_itens!inner(livro_id)')
    .eq('user_id',user.id).eq('status','pendente').eq('livros_pedido_itens.livro_id',bookId).maybeSingle();
   if(pendingError)throw pendingError;
   if(!pending?.stripe_session_id)return res.status(409).json({error:'order_reconciliation_required'});
   const previous=await stripe.checkout.sessions.retrieve(pending.stripe_session_id);
   const lines=await stripe.checkout.sessions.listLineItems(previous.id,{limit:2});
   if(previous.livemode!==cfg.live||previous.mode!=='payment'||previous.client_reference_id!==user.id||
    previous.metadata?.tipo!=='livro_digital'||previous.metadata?.user_id!==user.id||
    previous.metadata?.pedido_id!==pending.id||previous.metadata?.livro_id!==bookId||
    previous.currency!=='brl'||previous.amount_total!==2990||lines.has_more||
    lines.data.length!==1||lines.data[0].price?.id!==cfg.priceId||lines.data[0].quantity!==1)
    return res.status(409).json({error:'order_reconciliation_required'});
   if(previous.status==='open'&&previous.payment_status==='unpaid'&&previous.url)
    return res.status(200).json({url:previous.url});
   return res.status(409).json({error:'order_reconciliation_required'});
  }
  if(typeof reserved!=='string')throw new Error('reservation_failed');
  orderId=reserved;
  const metadata={tipo:'livro_digital',user_id:user.id,pedido_id:orderId,livro_id:bookId};
  const session=await stripe.checkout.sessions.create({mode:'payment',payment_method_types:['card'],line_items:[{price:price.id,quantity:1}],client_reference_id:user.id,metadata,success_url:returnUrl.href,cancel_url:returnUrl.href},{idempotencyKey:'tutti-book-'+orderId});
  const {error:sessionError}=await admin.from('livros_pedidos').update({stripe_session_id:session.id}).eq('id',orderId);
  if(sessionError||!session.url){await stripe.checkout.sessions.expire(session.id).catch(()=>{});throw sessionError||new Error('missing_url');}
  return res.status(200).json({url:session.url});
 }catch{
  // A network error does not prove Stripe failed to create a session.
  // Keep the reservation pending until a trusted reconciliation confirms its state.
  if(orderId)console.warn('Book checkout requires reconciliation',orderId);
  return res.status(503).json({error:'checkout_unavailable'});
 }
}
