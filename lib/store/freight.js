export const VALID_CEP=/^\d{8}$/;
export function validateQuoteInput(data){
  if (!data || typeof data!=='object' || Array.isArray(data)) return null;
  const postal=String(data.cep||'').replace(/\D/g,'');
  const variantId=Number(data.varianteId);
  const quantity=Number(data.quantidade);
  if(!VALID_CEP.test(postal)||!Number.isSafeInteger(variantId)||variantId<1||!Number.isSafeInteger(quantity)||quantity<1||quantity>10)return null;
  return {cep:postal,varianteId:variantId,quantidade:quantity};
}
export function buildFreightPayload(input,product,variant){
  const width=Number(product.largura_cm),height=Number(product.altura_cm),length=Number(product.comprimento_cm),grams=Number(product.peso_gramas);
  const price=Number(variant.preco??product.preco);
  if([width,height,length,grams,price].some(x=>!Number.isFinite(x)||x<=0))throw Error('package_measurements_missing');
  return {from:{postal_code:'26115490'},to:{postal_code:input.cep},
    products:[{id:String(variant.id),width,height,length,weight:grams/1000,insurance_value:price,quantity:input.quantidade}],
    options:{receipt:false,own_hand:false}};
}
export function normalizeCarrierQuotes(result){
  if(!Array.isArray(result))return [];
  return result.filter(x=>x&&!x.error&&(x.custom_price??x.price)!==null&&(x.custom_price??x.price)!==undefined&&Number.isFinite(Number(x.custom_price??x.price))&&Number(x.custom_price??x.price)>=0)
    .map(x=>({serviceId:String(x.id),carrier:String(x.company?.name??'Transportadora'),service:String(x.name??'Entrega'),price:Number(x.custom_price??x.price),days:Number(x.custom_delivery_time??x.delivery_time)||null}))
    .filter(x=>x.serviceId&&x.price>=0);
}
