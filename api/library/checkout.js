// Tutti Biblioteca Digital — test-only Checkout. No access to production billing.
// All secrets MUST be scoped to the dedicated staging Git branch in Vercel.
import Stripe from 'stripe';
import {createClient} from '@supabase/supabase-js';
const STAGING='https://vscuqfoyrycfzthexvjy.supabase.co';
function closed(res,reason='Item Indisponível'){
 res.setHeader('Cache-Control','no-store');
 return res.status(503).json({error:'library_checkout_not_approved',message:reason});
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'method_not_allowed'});}
 if(process.env.TUTTI_LIBRARY_TEST_CHECKOUT_ENABLED!=='true')return closed(res);
 const url=process.env.TUTTI_LIBRARY_TEST_SUPABASE_URL;
 const serviceKey=process.env.TUTTI_LIBRARY_TEST_SUPABASE_SERVICE_ROLE_KEY;
 const stripeKey=process.env.TUTTI_LIBRARY_TEST_STRIPE_SECRET_KEY;
 if(url!==STAGING || !serviceKey || !stripeKey?.startsWith('sk_test_'))return closed(res);
 const token=req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
 if(!token)return res.status(401).json({error:'authentication_required'});
 const bookId=String(req.body?.bookId||'');
 if(!/^[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(bookId))
  return res.status(400).json({error:'invalid_book'});
 try{
  const db=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:auth,error:authError}=await db.auth.getUser(token);
  const user=auth?.user;
  if(authError||!user||!user.email_confirmed_at)return res.status(401).json({error:'verified_account_required'});
  const {data:book,error:bookError}=await db.from('livros_digitais')
   .select('id,titulo,preco,status').eq('id',bookId).single();
  if(bookError||!book||book.status!=='disponivel'||!(Number(book.preco)>0))
   return res.status(409).json({error:'book_unavailable',message:'Item Indisponível'});
  const {data:owns}=await db.from('livros_acessos').select('id')
   .eq('livro_id',bookId).eq('user_id',user.id).eq('situacao','ativo').maybeSingle();
  if(owns)return res.status(409).json({error:'already_owned',message:'Livro já disponível na sua biblioteca.'});
  const {data:files,error:filesError}=await db.from('livros_arquivos')
   .select('id').eq('livro_id',bookId).limit(1);
  if(filesError||!files?.length)return res.status(409).json({error:'pdf_not_ready'});
  const cents=Math.round(Number(book.preco)*100);
  if(!Number.isSafeInteger(cents)||cents<50||cents>100000000)return res.status(400).json({error:'invalid_price'});
  const {data:order,error:orderError}=await db.from('livros_pedidos').insert({
   user_id:user.id,status:'pendente',total:Number(book.preco),moeda:'BRL'
  }).select('id').single();
  if(orderError||!order)return res.status(503).json({error:'cannot_create_order'});
  const {error:itemError}=await db.from('livros_pedido_itens').insert({
   pedido_id:order.id,livro_id:bookId,preco_pago:Number(book.preco)
  });
  if(itemError){
   await db.from('livros_pedidos').update({status:'falhou'}).eq('id',order.id);
   return res.status(503).json({error:'cannot_create_order_items'});
  }
  const stripe=new Stripe(stripeKey);
  const host=process.env.VERCEL_URL;
  if(!host||!/^[a-z0-9-]+\.vercel\.app$/i.test(host)){
   await db.from('livros_pedidos').update({status:'falhou'}).eq('id',order.id);
   return closed(res,'Checkout temporariamente indisponível.');
  }
  const root=`https://${host}`;
  let session;
  try{
   session=await stripe.checkout.sessions.create({
    mode:'payment',customer_email:user.email,
    line_items:[{price_data:{currency:'brl',product_data:{name:book.titulo},unit_amount:cents},quantity:1}],
    success_url:`${root}/loja?livro_checkout=retorno`,
    cancel_url:`${root}/loja?livro_checkout=cancelado`,
    client_reference_id:user.id,
    metadata:{tipo:'livro_digital',order_id:order.id,user_id:user.id,book_id:bookId}
   },{idempotencyKey:`tutti-library-${order.id}`});
  }catch{
   await db.from('livros_pedidos').update({status:'falhou'}).eq('id',order.id);
   return res.status(503).json({error:'test_payment_unavailable'});
  }
  const {error:saved}=await db.from('livros_pedidos').update({stripe_session_id:session.id}).eq('id',order.id);
  if(saved){try{await stripe.checkout.sessions.expire(session.id);}catch{}return res.status(503).json({error:'cannot_link_checkout'});}
  return res.status(200).json({checkoutUrl:session.url,orderId:order.id});
 }catch{
  return res.status(500).json({error:'library_checkout_error'});
 }
}
