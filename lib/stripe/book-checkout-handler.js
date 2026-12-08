import Stripe from 'stripe';
import {createClient} from '@supabase/supabase-js';
import {validateBookPrice} from './digital-book-policy.js';

// Preview only. Never use the production database or live Stripe keys.
export default async function handler(req,res) {
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST') return res.status(405).json({error:'method_not_allowed'});
 const env=process.env;
 if(env.VERCEL_ENV!=='preview'||env.TUTTI_BOOK_TEST_CHECKOUT!=='true'||
    env.SUPABASE_URL!=='https://vscuqfoyrycfzthexvjy.supabase.co'||
    env.VITE_SUPABASE_URL!==env.SUPABASE_URL||!env.STRIPE_SECRET_KEY?.startsWith('sk_test_')||
    !env.SUPABASE_SERVICE_ROLE_KEY||!env.TUTTI_BOOK_TEST_PRICE_ID||!env.TUTTI_BOOK_TEST_RETURN_URL)
  return res.status(503).json({error:'book_checkout_disabled'});
 const admin=createClient(env.SUPABASE_URL,env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
 const stripe=new Stripe(env.STRIPE_SECRET_KEY);
 let orderId;
 try {
  const token=String(req.headers.authorization||'').match(/^Bearer (\S+)$/i)?.[1];
  if(!token)return res.status(401).json({error:'login_required'});
  const {data:{user},error:authError}=await admin.auth.getUser(token);
  if(authError||!user)return res.status(401).json({error:'login_required'});
  const bookId=req.body?.bookId;
  if(typeof bookId!=='string'||bookId!==env.TUTTI_BOOK_TEST_BOOK_ID)return res.status(404).json({error:'book_unavailable'});
  const {data:book,error:bookError}=await admin.from('livros_digitais').select('id,preco,status').eq('id',bookId).maybeSingle();
  if(bookError)throw bookError;
  if(!book||book.status!=='em_breve'||Number(book.preco)!==29.9)return res.status(409).json({error:'book_unavailable'});
  const {data:access,error:accessError}=await admin.from('livros_acessos').select('id').eq('user_id',user.id).eq('livro_id',bookId).eq('situacao','ativo').maybeSingle();
  if(accessError)throw accessError;
  if(access)return res.status(409).json({error:'already_owned'});
  const price=await stripe.prices.retrieve(env.TUTTI_BOOK_TEST_PRICE_ID);
  if(!validateBookPrice(price,2990,false))return res.status(503).json({error:'price_mismatch'});
  const returnUrl=new URL(env.TUTTI_BOOK_TEST_RETURN_URL);
  if(returnUrl.protocol!=='https:'||returnUrl.hostname!==env.VERCEL_URL)return res.status(503).json({error:'return_url_mismatch'});
  const {data:reserved,error:reserveError}=await admin.rpc('livros_reservar_pedido_teste',{p_user_id:user.id,p_livro_id:bookId});
  if(reserveError){
   if(['existing_order','already_owned'].includes(reserveError.message))return res.status(409).json({error:reserveError.message});
   throw reserveError;
  }
  if(typeof reserved!=='string')throw new Error('reservation_failed');
  orderId=reserved;
  const metadata={tipo:'livro_digital',user_id:user.id,pedido_id:orderId,livro_id:bookId};
  const session=await stripe.checkout.sessions.create({mode:'payment',payment_method_types:['card'],line_items:[{price:price.id,quantity:1}],client_reference_id:user.id,metadata,success_url:returnUrl.href,cancel_url:returnUrl.href},{idempotencyKey:'tutti-book-'+orderId});
  const {error:sessionError}=await admin.from('livros_pedidos').update({stripe_session_id:session.id}).eq('id',orderId);
  if(sessionError||!session.url){await stripe.checkout.sessions.expire(session.id).catch(()=>{});throw sessionError||new Error('missing_url');}
  return res.status(200).json({url:session.url});
 }catch{
  if(orderId)await admin.from('livros_pedidos').update({status:'falhou'}).eq('id',orderId).eq('status','pendente');
  return res.status(503).json({error:'checkout_unavailable'});
 }
}
