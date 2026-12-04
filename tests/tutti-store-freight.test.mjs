import test from 'node:test';
import assert from 'node:assert/strict';
import {validateQuoteInput,buildFreightPayload,normalizeCarrierQuotes} from '../lib/store/freight.js';
test('valid shipping request',()=>assert.deepEqual(validateQuoteInput({cep:'26115-490',varianteId:7,quantidade:1}),{cep:'26115490',varianteId:7,quantidade:1}));
test('reject invalid cep, quantity and identifier',()=>{for(const x of [{cep:'123',varianteId:7,quantidade:1},{cep:'26115490',varianteId:7,quantidade:0},{cep:'26115490',varianteId:7,quantidade:100},{cep:'26115490',varianteId:'bad',quantidade:1}])assert.equal(validateQuoteInput(x),null)});
test('uses DB dimensions and price',()=>{const p=buildFreightPayload({cep:'20010000',quantidade:2},{peso_gramas:600,largura_cm:25,altura_cm:5,comprimento_cm:30,preco:119.9},{id:11,preco:null});assert.equal(p.products[0].weight,0.6);assert.equal(p.products[0].insurance_value,119.9);assert.equal(p.products[0].quantity,2);});
test('blocks missing package data',()=>assert.throws(()=>buildFreightPayload({cep:'26115490',quantidade:1},{preco:90},{id:1}),/package_measurements_missing/));
test('does not return failed services or invent freight',()=>{const q=normalizeCarrierQuotes([{id:1,name:'PAC',company:{name:'Correios'},custom_price:'25.50',custom_delivery_time:5},{id:2,error:'unavailable'},{id:3,name:'Broken',price:null}]);assert.equal(q.length,1);assert.equal(q[0].price,25.5);});
