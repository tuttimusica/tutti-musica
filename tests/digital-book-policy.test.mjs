import test from 'node:test';
import assert from 'node:assert/strict';
import {validateBookPrice,validateBookPayment} from '../lib/stripe/digital-book-policy.js';
const price={id:'price_example',active:true,livemode:false,type:'one_time',currency:'brl',unit_amount:2990};
const order={id:'order',user_id:'buyer',livro_id:'book',stripe_session_id:'cs_test_example',status:'pendente',total_centavos:2990};
const session={id:order.stripe_session_id,livemode:false,mode:'payment',status:'complete',payment_status:'paid',currency:'brl',amount_total:2990,client_reference_id:'buyer',metadata:{tipo:'livro_digital',user_id:'buyer',pedido_id:'order',livro_id:'book'},payment_intent:'pi_example'};
const lines=[{quantity:1,price:{id:price.id},currency:'brl',amount_total:2990}];
test('only active matching one-time BRL prices',()=>{
 assert.equal(validateBookPrice(price,2990,false),true);
 for(const patch of [{active:false},{livemode:true},{type:'recurring'},{currency:'usd'},{unit_amount:1}])assert.equal(validateBookPrice({...price,...patch},2990,false),false);
});
test('valid paid session is accepted',()=>assert.equal(validateBookPayment(session,order,lines,price.id,false),true));
test('wrong session, status, buyer, amount, currency or mode rejected',()=>{
 for(const patch of [{id:'other'},{payment_status:'unpaid'},{status:'open'},{client_reference_id:'other'},{amount_total:1},{currency:'usd'},{mode:'subscription'},{livemode:true},{payment_intent:null},{metadata:{...session.metadata,tipo:'assinatura'}},{metadata:{...session.metadata,livro_id:'other'}}])assert.equal(validateBookPayment({...session,...patch},order,lines,price.id,false),false);
});
test('wrong item, quantity, reversed order and absent inputs rejected',()=>{
 for(const input of [[],[...lines,...lines],[{...lines[0],quantity:2}],[{...lines[0],price:{id:'other'}}]])assert.equal(validateBookPayment(session,order,input,price.id,false),false);
 assert.equal(validateBookPayment(session,{...order,status:'reembolsado'},lines,price.id,false),false);
 assert.equal(validateBookPayment(null,order,lines,price.id,false),false);
});
