import {createClient} from '@supabase/supabase-js';
import {validateQuoteInput,buildFreightPayload,normalizeCarrierQuotes} from '../../lib/store/freight.js';
const send=(res,status,data)=>res.status(status).json(data);
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST'){res.setHeader('Allow','POST');return send(res,405,{error:'method_not_allowed'});}
  // Physical items are explicitly blocked outside test previews until launch approval.
  if(process.env.VERCEL_ENV==='production'||process.env.TUTTI_STORE_SANDBOX_ENABLED!=='true')
    return send(res,503,{error:'store_not_enabled'});
  const body=typeof req.body==='string'?(()=>{try{return JSON.parse(req.body)}catch{return null}})():req.body;
  const input=validateQuoteInput(body);
  if(!input)return send(res,400,{error:'invalid_quote_input'});
  const url=process.env.VITE_SUPABASE_URL;
  const key=process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if(!url||!key||new URL(url).hostname!=='vscuqfoyrycfzthexvjy.supabase.co')
    return send(res,503,{error:'staging_database_not_configured'});
  const token=/^Bearer\s+(.+)$/i.exec(req.headers.authorization||'')?.[1];
  if(!token)return send(res,401,{error:'login_required'});
  const sb=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:'Bearer '+token}}});
  const {data:userData,error:authErr}=await sb.auth.getUser(token);
  if(authErr||!userData?.user)return send(res,401,{error:'invalid_session'});
  const {data:variant,error:vErr}=await sb.from('loja_variantes')
    .select('id,produto_id,preco,ativo,produtos_loja(id,preco,publicado,largura_cm,altura_cm,comprimento_cm,peso_gramas)')
    .eq('id',input.varianteId).maybeSingle();
  if(vErr||!variant||!variant.ativo||!variant.produtos_loja?.publicado)
    return send(res,404,{error:'variant_not_available'});
  let freightPayload;
  try{freightPayload=buildFreightPayload(input,variant.produtos_loja,variant)}
  catch{return send(res,409,{error:'package_measurements_missing'});}
  const meToken=process.env.TUTTI_MELHOR_ENVIO_SANDBOX_TOKEN;
  if(!meToken)return send(res,503,{error:'shipping_provider_not_connected',sandbox:true});
  try {
    const response=await fetch('https://sandbox.melhorenvio.com.br/api/v2/me/shipment/calculate',{
      method:'POST',headers:{Authorization:'Bearer '+meToken,'Content-Type':'application/json','Accept':'application/json','User-Agent':'TuttiMusica (tuttimusica.tm@gmail.com)'},
      body:JSON.stringify(freightPayload),signal:AbortSignal.timeout(15000)
    });
    if(!response.ok)return send(res,502,{error:'carrier_quote_failed'});
    const quotes=normalizeCarrierQuotes(await response.json());
    return send(res,200,{quotes,sandbox:true,estimatedPackage:true,note:'Valores do sandbox para testes; não habilitados para pagamento real.'});
  }catch{return send(res,502,{error:'shipping_service_unavailable'});}
}
