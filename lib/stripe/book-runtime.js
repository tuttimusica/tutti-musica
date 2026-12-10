// Commercial configuration: independently gate checkout and webhook.
export function bookRuntime(env=process.env, purpose='checkout') {
 const live=env.VERCEL_ENV==='production';
 const test=env.VERCEL_ENV==='preview';
 if(!live&&!test)return null;
 const url=live?'https://viwxalwpvuvgcyxsdjbi.supabase.co':'https://vscuqfoyrycfzthexvjy.supabase.co';
 if(env.VITE_SUPABASE_URL!==url)return null;
 if(live){
  if(env.TUTTI_STRIPE_LIVE_ACCOUNT_ID!=='acct_1UZuju0U9nB6Q0cf')return null;
  if(purpose==='checkout'&&env.TUTTI_BOOK_LIVE_CHECKOUT_ENABLED!=='true')return null;
  if(purpose==='webhook'&&env.TUTTI_BOOK_LIVE_WEBHOOK_ENABLED!=='true')return null;
  const key=env.TUTTI_STRIPE_LIVE_SECRET_KEY;
  const service=env.TUTTI_PRO_SUPABASE_SERVICE_ROLE_KEY;
  if(!/^(sk|rk)_live_[A-Za-z0-9]+$/.test(key||'')||!service)return null;
  if(purpose==='webhook'&&!env.TUTTI_BOOK_LIVE_WEBHOOK_SECRET?.startsWith('whsec_'))return null;
  return {live,url,key,service,bookId:'b3f2631c-6ac8-42f5-a014-4ae01a090442',priceId:'price_1UkXbN0U9nB6Q0cf9no8lMMu',secret:env.TUTTI_BOOK_LIVE_WEBHOOK_SECRET,reserveRpc:'livros_reservar_pedido_comercial',closeRpc:'livros_encerrar_pedido_comercial',returnUrl:env.TUTTI_BOOK_LIVE_RETURN_URL,requiredStatus:'disponivel'};
 }
 if(env.TUTTI_BOOK_TEST_CHECKOUT!=='true'||env.SUPABASE_URL!==url||!env.STRIPE_SECRET_KEY?.startsWith('sk_test_')||!env.SUPABASE_SERVICE_ROLE_KEY||!env.TUTTI_BOOK_TEST_PRICE_ID||!env.TUTTI_BOOK_TEST_BOOK_ID)return null;
 if(purpose==='webhook'&&!env.TUTTI_BOOK_TEST_WEBHOOK_SECRET?.startsWith('whsec_'))return null;
 return {live,url,key:env.STRIPE_SECRET_KEY,service:env.SUPABASE_SERVICE_ROLE_KEY,bookId:env.TUTTI_BOOK_TEST_BOOK_ID,priceId:env.TUTTI_BOOK_TEST_PRICE_ID,secret:env.TUTTI_BOOK_TEST_WEBHOOK_SECRET,reserveRpc:'livros_reservar_pedido_teste',closeRpc:'livros_encerrar_pedido_teste',returnUrl:env.TUTTI_BOOK_TEST_RETURN_URL,requiredStatus:'em_breve'};
}
export async function verifyBookAccount(stripe,cfg){
 if(!cfg.live)return true;
 const owner=await stripe.accounts.retrieve();
 return owner.id==='acct_1UZuju0U9nB6Q0cf';
}
