import React, {useEffect,useState} from 'react';
import {supabase} from '../../lib/supabase';
import {StoreAddressSandbox} from './StoreAddressSandbox';
import {Loader2, Package, MapPin, ShoppingBag, Truck, ShieldCheck} from 'lucide-react';

type ProductRow={id:number;nome:string;descricao:string;preco:number;categoria:string;imagem_principal:string|null;imagens:string[];em_estoque:boolean;publicado:boolean};
type VariantRow={id:number;produto_id:number;sku:string;cor:string;tamanho:string;estoque_disponivel:number;permite_encomenda:boolean;ativo:boolean;preco:number|null};
type Quote={serviceId:string;carrier:string;service:string;price:number;days:number|null};
const money=(n:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(n);

export const StorefrontSandbox:React.FC=()=>{
 const [products,setProducts]=useState<ProductRow[]>([]);
 const [variants,setVariants]=useState<VariantRow[]>([]);
 const [selected,setSelected]=useState<number|null>(null);
 const [color,setColor]=useState('Preta');
 const [size,setSize]=useState('G');
 const [quantity,setQuantity]=useState(1);
 const [cep,setCep]=useState('');
 const [loading,setLoading]=useState(true);
 const [quoting,setQuoting]=useState(false);
 const [error,setError]=useState('');
 const [quotes,setQuotes]=useState<Quote[]>([]);
 const [selectedService,setSelectedService]=useState<string>('');
 const [quoteNote,setQuoteNote]=useState<string>('');
 const [checkingOrder,setCheckingOrder]=useState(false);
 const [orderPreview,setOrderPreview]=useState<{total_without_shipping:number;stock_available:number;can_fulfill:boolean;mode:string;promotion_percent:number}|null>(null);
 const [orderMessage,setOrderMessage]=useState('');
 const [savedAddressId,setSavedAddressId]=useState('');
 const [stripeStarting,setStripeStarting]=useState(false);
 const [stripeMessage,setStripeMessage]=useState('');

 useEffect(()=>{let active=true; (async()=>{
   const [p,v]=await Promise.all([
     supabase.from('produtos_loja').select('id,nome,descricao,preco,categoria,imagem_principal,imagens,em_estoque,publicado').eq('publicado',true).order('id',{ascending:false}),
     supabase.from('loja_variantes').select('id,produto_id,sku,cor,tamanho,estoque_disponivel,permite_encomenda,ativo,preco').eq('ativo',true)
   ]);
   if(!active)return;
   if(p.error||v.error){setError('Não foi possível carregar o catálogo de testes. Confira o projeto Supabase de testes.');}
   else {setProducts((p.data||[]) as ProductRow[]);setVariants((v.data||[]) as VariantRow[]);setSelected(Number(p.data?.[0]?.id)||null);}
   setLoading(false);
 })();return()=>{active=false;};},[]);
 const product=products.find(p=>p.id===selected);
 const available=variants.filter(v=>v.produto_id===selected);
 const current=available.find(v=>v.cor===color&&v.tamanho===size);
 const price=Number(current?.preco??product?.preco??0);
 const subtotal=price*quantity;
 const discount=quantity>=4?Math.round(subtotal*10)/100:0;
 const total=subtotal-discount;
 const colors=[...new Set(available.map(v=>v.cor))];
 const sizes=['P','M','G','GG','G1'];
 const image=product?.imagem_principal||product?.imagens?.[0]||'';
 const startTestCheckout=async()=>{
   setStripeMessage('');
   if(!current||!savedAddressId||!selectedService){
     setStripeMessage('Salve o endereço e selecione uma modalidade de frete antes do checkout de testes.');return;
   }
   if(current.estoque_disponivel<quantity){setStripeMessage('Sem estoque demonstrativo suficiente.');return;}
   setStripeStarting(true);
   try{
     const {data:{session}}=await supabase.auth.getSession();
     if(!session?.access_token)throw Error('Entre com uma conta do Supabase de testes.');
     const {data,error}=await supabase.functions.invoke('store-stripe-checkout',{
       body:{variantId:current.id,quantity,addressId:savedAddressId,serviceId:selectedService}
     });
     if(error||data?.error){
       if(data?.error==='stripe_test_checkout_not_configured')throw Error('Checkout de teste ainda bloqueado. Credenciais Stripe e webhook precisam ser configurados.');
       throw Error(data?.error||error?.message||'Falha ao criar checkout de teste.');
     }
     if(data?.sandbox!==true||typeof data.url!=='string')throw Error('Resposta inválida do checkout.');
     const target=new URL(data.url);
     if(target.protocol!=='https:'||!target.hostname.endsWith('.stripe.com'))
       throw Error('URL não pertence à Stripe.');
     window.location.assign(target.href);
   }catch(e){setStripeMessage(e instanceof Error?e.message:'Falha no checkout.');}
   finally{setStripeStarting(false)}
 };
  const reviewOrder=async()=>{
   setOrderMessage('');setOrderPreview(null);
   if(!current){setOrderMessage('Selecione uma cor e tamanho disponíveis.');return;}
   setCheckingOrder(true);
   try{
     const {data:{session}}=await supabase.auth.getSession();
     if(!session?.access_token){setOrderMessage('Para validar o pedido no banco de testes, é necessário entrar com uma conta de teste.');return;}
     const {data,error}=await supabase.rpc('loja_checkout_preflight',{p_variante_id:current.id,p_quantidade:quantity});
     if(error)throw error;
     if(data&&typeof data==='object')setOrderPreview(data as {total_without_shipping:number;stock_available:number;can_fulfill:boolean;mode:string;promotion_percent:number});
   }catch(e){setOrderMessage(e instanceof Error?e.message:'Não foi possível validar a disponibilidade.');}
   finally{setCheckingOrder(false);}
 };
  const quoteShipping=async()=>{
   setError('');setQuotes([]);setSelectedService('');setQuoteNote('');
   const clean=cep.replace(/\D/g,'');
   if(!current||clean.length!==8){setError('Selecione cor, tamanho e CEP válido.');return;}
   const {data:{session}}=await supabase.auth.getSession();
   if(!session?.access_token){setError('Para cotar no ambiente de testes, faça login com uma conta do Supabase de testes.');return;}
   setQuoting(true);
   try{
     const {data:json,error:edgeError}=await supabase.functions.invoke('store-shipping-quote',{body:{cep:clean,varianteId:current.id,quantidade:quantity}});
     if(edgeError||json?.error){
       const translations:Record<string,string>={
         shipping_provider_not_connected:'Melhor Envio Sandbox não conectado. É necessário autorizar o aplicativo no ambiente de testes.',
         carrier_authorization_required:'A autorização do Melhor Envio Sandbox expirou ou não tem permissão de cotação.',
         carrier_rate_limited:'Limite temporário de consultas do Melhor Envio atingido. Tente novamente mais tarde.',
         carrier_quote_failed:'O Melhor Envio não conseguiu calcular fretes para este pacote/CEP.',
         shipping_service_unavailable:'O Melhor Envio Sandbox está temporariamente indisponível.',
         variant_not_available:'Esta variação não está mais disponível para cotação.',
         package_measurements_missing:'Faltam peso e dimensões de embalagem para cotação.',
       };
       throw Error(translations[json?.error]||json?.error||edgeError?.message||'Falha na consulta de frete.');
     }
     const received=(Array.isArray(json?.quotes)?json.quotes:[]) as Quote[];
     setQuotes(received);
     setQuoteNote(received.length?'Resultado simulado do Sandbox — nenhum frete foi contratado.':'Nenhum serviço disponível para o CEP e pacote informados no Sandbox.');
   }catch(e){setError(e instanceof Error?e.message:'Falha ao consultar cotação.');}finally{setQuoting(false);}
 };
 return <div className="min-h-screen bg-[#0b0d14] text-white py-10 px-4 sm:px-8">
   <div className="max-w-6xl mx-auto space-y-7">
     <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-amber-200 text-sm">
       <strong>LOJA TUTTI — AMBIENTE DE TESTES.</strong> Produtos, valores e medidas provisórios. Compras, Pix, cartão e etiquetas reais estão desativados.
     </div>
     <div className="flex items-center gap-3"><ShoppingBag className="text-cyan-400"/><h1 className="text-3xl font-black">Loja Tutti · Camisas</h1></div>
     {typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('store_checkout')==='success'&&
       <div role="status" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
         Você retornou da Stripe de testes. Isso NÃO confirma o pagamento. O status final depende do webhook autenticado no Supabase.
       </div>}
     {typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('store_checkout')==='cancel'&&
       <div role="status" className="rounded-xl border border-slate-500/30 p-4 text-sm text-slate-200">
         Checkout de testes cancelado. Se uma reserva foi criada, será liberada após confirmação do evento de cancelamento ou expiração da Stripe.
       </div>}
     {loading?<div className="flex items-center gap-2"><Loader2 className="animate-spin"/> Carregando produtos...</div>:
      !products.length?<div className="rounded-2xl border border-white/10 p-8 text-slate-300">Nenhum produto publicado no banco de testes. O cadastro administrativo poderá publicar produtos após validação.</div>:
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="rounded-2xl border border-white/10 bg-[#151a26] p-5 flex flex-col items-center justify-center min-h-[360px]">
          {image?<img src={image} alt={product?.nome} className="max-h-[480px] w-full object-contain"/>:<span className="text-8xl" role="img" aria-label="Camisa">👕</span>}
          <p className="text-xs text-slate-400 mt-4">Prévia do produto · fotografias ainda não cadastradas</p>
        </div>
        <div className="space-y-5">
          <h2 className="text-2xl font-bold">{product?.nome}</h2>
          <p className="text-sm text-slate-300">{product?.descricao}</p>
          <p className="text-3xl font-black text-cyan-300">{money(price)}</p>
          <fieldset className="space-y-2"><legend className="text-xs uppercase tracking-wider text-slate-400">Cor</legend>
          <div className="flex flex-wrap gap-2">{colors.map(c=><button type="button" key={c} onClick={()=>{setColor(c);setQuotes([]);setSelectedService('');setQuoteNote('');setOrderPreview(null);setOrderMessage('');}} className={`px-4 py-2 rounded-lg border ${color===c?'border-cyan-400 bg-cyan-500/20':'border-white/20'}`}>{c}</button>)}</div></fieldset>
          <fieldset className="space-y-2"><legend className="text-xs uppercase tracking-wider text-slate-400">Tamanho</legend>
          <div className="flex flex-wrap gap-2">{sizes.map(t=><button type="button" key={t} onClick={()=>{setSize(t);setQuotes([]);setSelectedService('');setQuoteNote('');setOrderPreview(null);setOrderMessage('');}} disabled={!available.some(v=>v.cor===color&&v.tamanho===t)} className={`px-3 py-2 rounded-lg border disabled:opacity-30 ${size===t?'border-cyan-400 bg-cyan-500/20':'border-white/20'}`}>{t}</button>)}</div></fieldset>
          <div className="flex items-center gap-3"><label htmlFor="store-qty" className="text-sm text-slate-300">Quantidade</label><input id="store-qty" type="number" min={1} max={10} value={quantity} onChange={e=>{setQuantity(Math.max(1,Math.min(10,Number(e.target.value)||1)));setQuotes([]);setOrderPreview(null);setOrderMessage('');setSelectedService('');setQuoteNote('');}} className="w-20 bg-[#202635] p-2 rounded-lg border border-white/20"/></div>
          <div className="flex items-center gap-2 text-sm text-slate-300"><Package size={16}/>{current?current.estoque_disponivel>0?`${current.estoque_disponivel} unidade(s) em estoque`:current.permite_encomenda?'Disponível sob encomenda':'Sem estoque — não disponível':'Selecione uma variante válida'}</div>
          <div className="rounded-xl bg-[#151a26] border border-white/10 p-4 space-y-2">
            <div className="flex justify-between"><span>Produtos</span><strong>{money(subtotal)}</strong></div>
            {discount>0&&<div className="flex justify-between text-emerald-300"><span>Desconto a partir de quatro camisas (simulação)</span><strong>-{money(discount)}</strong></div>}
            <div className="flex justify-between border-t border-white/10 pt-2"><strong>Total sem frete</strong><strong>{money(total)}</strong></div>
          </div>
          <div className="space-y-2"><label htmlFor="store-cep" className="text-sm font-bold flex items-center gap-2"><MapPin size={16}/> Calcular entrega</label>
           <div className="flex flex-wrap gap-2"><input id="store-cep" value={cep} onChange={e=>{setCep(e.target.value);setQuotes([]);setSelectedService('');setQuoteNote('');}} placeholder="CEP de destino" inputMode="numeric" maxLength={9} className="flex-1 min-w-36 bg-[#202635] p-3 rounded-xl border border-white/20"/><button type="button" onClick={quoteShipping} disabled={quoting||!current} className="bg-cyan-500 text-black px-5 rounded-xl font-bold disabled:opacity-50">{quoting?'Consultando...':'Calcular frete'}</button></div>
           {quotes.map(q=><label key={q.serviceId} className={`flex items-center justify-between gap-3 text-sm border rounded-lg p-3 cursor-pointer ${selectedService===q.serviceId?'border-cyan-400':'border-white/10'}`}>
             <span className="flex items-start gap-2"><input type="radio" name="frete-sandbox" checked={selectedService===q.serviceId} onChange={()=>setSelectedService(q.serviceId)}/><span><Truck size={14} className="inline"/> {q.carrier} · {q.service}<span className="block text-xs text-slate-400">Transporte: {q.days===null?'prazo indisponível':`${q.days} dias úteis`}; mais 3–5 dias úteis de preparação</span></span></span>
             <strong className="whitespace-nowrap">{money(q.price)}</strong>
           </label>)}
           {selectedService&&quotes.some(q=>q.serviceId===selectedService)&&<div className="rounded-lg border border-cyan-500/30 p-3 flex justify-between text-sm"><strong>Produtos + frete (simulação)</strong><strong>{money(total+(quotes.find(q=>q.serviceId===selectedService)?.price||0))}</strong></div>}
           {quoteNote&&<p role="status" className="text-xs text-amber-200">{quoteNote}</p>}
           <p className="text-xs text-slate-400">Origem: 26115-490 · A cotação exige conta de teste, autorização Sandbox e medidas de embalagem. Não gera cobrança.</p>
          </div>
          {error&&<div role="alert" className="text-rose-300 text-sm bg-rose-500/10 rounded-lg p-3">{error}</div>}
          <StoreAddressSandbox
             onPostalCode={(postal)=>{setCep(postal);setQuotes([]);setSelectedService('');}}
             onSavedAddress={(id,postal)=>{setSavedAddressId(id);setCep(postal);setQuotes([]);setSelectedService('');}}
             onDirty={()=>setSavedAddressId('')}
          />
          <button onClick={reviewOrder} disabled={!current||checkingOrder} className="w-full border border-cyan-500/50 bg-cyan-500/10 text-cyan-200 p-4 rounded-xl font-bold disabled:opacity-50">
            {checkingOrder?'Verificando...':'Conferir preço e estoque no servidor (sem pagar)'}
          </button>
          {orderPreview&&<div className="rounded-xl border border-white/10 p-4 text-sm space-y-1">
            <p className="font-bold">Resultado do backend de testes</p>
            <p>Estoque disponível: {orderPreview.stock_available}</p>
            <p>Atendimento: {orderPreview.can_fulfill?orderPreview.mode:'indisponível'}</p>
            <p>Promoção ativa: {orderPreview.promotion_percent}%</p>
            <p>Total validado sem frete: {money(orderPreview.total_without_shipping)}</p>
            <p className="text-xs text-amber-300">Nenhum pedido, reserva ou pagamento foi realizado.</p>
          </div>}
          {orderMessage&&<p role="status" className="text-xs text-amber-200">{orderMessage}</p>}
          <button type="button" disabled={stripeStarting||!current||!savedAddressId||!selectedService||current.estoque_disponivel<quantity}
             onClick={startTestCheckout} className="w-full bg-emerald-600 text-black p-4 rounded-xl font-bold disabled:opacity-40">
            {stripeStarting?'Iniciando Stripe de testes...':'Abrir Stripe em modo de teste'}
          </button>
          {stripeMessage&&<p role="status" className="text-xs text-amber-300">{stripeMessage}</p>}
          <button disabled className="w-full bg-slate-700 text-slate-300 p-4 rounded-xl font-bold cursor-not-allowed flex justify-center items-center gap-2"><ShieldCheck size={18}/> Checkout real bloqueado durante os testes</button>
          <p className="text-xs text-slate-400">Pagamento por cartão/Pix, endereçamento completo, estoque e etiqueta de envio serão conectados após aprovação dos testes e regularização necessária.</p>
        </div>
      </div>}
   </div>
 </div>;
};
