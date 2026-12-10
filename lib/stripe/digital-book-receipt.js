// Test receipts only: explicit opt-in, allowlisted recipient, no public PDF URL.
export async function sendBookTestReceipt({orderId,email,env=process.env,request=fetch}){
 if(env.VERCEL_ENV!=='preview'||env.TUTTI_BOOK_TEST_EMAIL!=='true')return {status:'disabled'};
 if(!env.TUTTI_BOOK_RESEND_API_KEY||!env.TUTTI_BOOK_TEST_EMAIL_TO||!email||
 email.toLowerCase()!==env.TUTTI_BOOK_TEST_EMAIL_TO.toLowerCase())return {status:'not_allowlisted'};
 if(!/^[0-9a-f-]{36}$/i.test(orderId))throw new Error('invalid_order');
 const response=await request('https://api.resend.com/emails',{
 method:'POST',headers:{Authorization:'Bearer '+env.TUTTI_BOOK_RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'tutti-book-test-'+orderId},
 body:JSON.stringify({from:'Tutti Escola de Música <naoresponda@tuttimusica.com.br>',to:[email],subject:'[TESTE] Tutti — compra de livro confirmada',text:'Homologação: pagamento simulado de R$ 29,90 confirmado. Nenhuma cobrança real. Consulte Minha Biblioteca no ambiente de testes. Tutti: Cada som faz parte.'})
 });
 const data=await response.json();
 if(!response.ok||typeof data.id!=='string')throw new Error('receipt_send_failed');
 return {status:'accepted',id:data.id};
}

export async function sendBookLiveReceipt({orderId,email,env=process.env,request=fetch}){
 if(env.VERCEL_ENV!=='production'||env.TUTTI_BOOK_LIVE_EMAIL_ENABLED!=='true')return {status:'disabled'};
 if(!env.TUTTI_LESSON_RESEND_API_KEY||!email)return {status:'not_configured'};
 if(!/^[0-9a-f-]{36}$/i.test(orderId))throw new Error('invalid_order');
 const response=await request('https://api.resend.com/emails',{
 method:'POST',headers:{Authorization:'Bearer '+env.TUTTI_LESSON_RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'tutti-book-live-'+orderId},
 body:JSON.stringify({from:'Tutti Escola de Música <naoresponda@tuttimusica.com.br>',to:[email],subject:'Tutti — compra de livro confirmada',text:'Seu pagamento de R$ 29,90 pelo Método de Saxofone Tutti — Volume 1 foi confirmado. Entre na sua conta Tutti e consulte Minha Biblioteca para ler ou baixar o livro. O acesso permanece disponível enquanto o direito de compra estiver ativo. Tutti: Cada som faz parte.'})
 });
 const data=await response.json();
 if(!response.ok||typeof data.id!=='string')throw new Error('receipt_send_failed');
 return {status:'accepted',id:data.id};
}
