import React,{useCallback,useEffect,useMemo,useState} from 'react';
import {supabase} from '../../lib/supabase';
import {Package,Truck,RefreshCw,ClipboardList,ShieldCheck,AlertTriangle} from 'lucide-react';

type Item={id:string;nome_snapshot:string;cor_snapshot:string;tamanho_snapshot:string;quantidade:number;preco_unitario:number;sku_snapshot:string};
type Shipment={id:string;transportadora:string|null;modalidade:string|null;status:string;rastreio:string|null;etiqueta_ref:string|null;observacoes_internas:string|null;fonte_rastreio:string|null};
type Order={id:string;numero:number;user_id:string;status:string;total:number;subtotal:number;desconto:number;frete:number;created_at:string;endereco_snapshot:Record<string,unknown>;frete_snapshot:Record<string,unknown>;loja_pedido_itens:Item[];loja_envios:Shipment[]};
type Variant={id:number;sku:string;cor:string;tamanho:string;estoque_disponivel:number;estoque_reservado:number;permite_encomenda:boolean;produtos_loja:{nome:string;categoria:string}|null};
const brl=(n:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(n||0);
const date=(v:string)=>new Date(v).toLocaleString('pt-BR');
const statusName:Record<string,string>={aguardando_pagamento:'Aguardando pagamento',pago:'Pago',em_preparacao:'Em preparação',em_producao:'Em produção',enviado:'Enviado',entregue:'Entregue',cancelado:'Cancelado',reembolsado:'Reembolsado',pendente:'Pendente',etiqueta_gerada:'Etiqueta registrada',postado:'Postado',em_transito:'Em trânsito'};
const status=(s:string)=>statusName[s]||s;
const shipOptions=['pendente','etiqueta_gerada','postado','em_transito','entregue'];
const shownAddress=(p:Order)=>{const a=p.endereco_snapshot||{};return [a.logradouro,a.numero,a.complemento,a.bairro,a.cidade,a.uf,a.cep].filter(Boolean).map(String).join(', ');};

export const StoreOperationsAdmin:React.FC=()=>{
 const [tab,setTab]=useState<'pedidos'|'estoque'>('pedidos');
 const [orders,setOrders]=useState<Order[]>([]);
 const [variants,setVariants]=useState<Variant[]>([]);
 const [chosen,setChosen]=useState<string>('');
 const [filter,setFilter]=useState('todos');
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const [carrierResult,setCarrierResult]=useState('');
 const [trackingBusy,setTrackingBusy]=useState(false);
 const [stockDraft,setStockDraft]=useState<Record<number,string>>({});
 const [reason,setReason]=useState<Record<number,string>>({});
 const [shipping,setShipping]=useState({carrier:'',service:'',tracking:'',reference:'',state:'pendente',notes:''});
 const load=useCallback(async()=>{
   setLoading(true);setMessage('');
   const [a,b]=await Promise.all([
     supabase.from('loja_pedidos').select('id,numero,user_id,status,total,subtotal,desconto,frete,created_at,endereco_snapshot,frete_snapshot,loja_pedido_itens(id,nome_snapshot,cor_snapshot,tamanho_snapshot,quantidade,preco_unitario,sku_snapshot),loja_envios(id,transportadora,modalidade,status,rastreio,etiqueta_ref,observacoes_internas,fonte_rastreio)').order('created_at',{ascending:false}).limit(200),
     supabase.from('loja_variantes').select('id,sku,cor,tamanho,estoque_disponivel,estoque_reservado,permite_encomenda,produtos_loja(nome,categoria)').order('id',{ascending:true}).limit(250)
   ]);
   if(a.error||b.error)setMessage('Não foi possível carregar a operação da loja. Confira sua autorização administrativa e o banco de testes.');
   else {setOrders((a.data||[]) as unknown as Order[]);setVariants((b.data||[]) as unknown as Variant[]);}
   setLoading(false);
 },[]);
 useEffect(()=>{void load();},[load]);
 const visible=useMemo(()=>orders.filter(o=>filter==='todos'||o.status===filter),[orders,filter]);
 const current=orders.find(o=>o.id===chosen)||null;
 const currentShipment=current?.loja_envios?.[0]||null;
 useEffect(()=>{if(!current)return;
   const x=currentShipment;const f=current.frete_snapshot||{};
   setShipping({carrier:x?.transportadora||String(f.carrier||''),
     service:x?.modalidade||String(f.name||''),tracking:x?.rastreio||'',
     reference:x?.etiqueta_ref||'',state:x?.status||'pendente',
     notes:x?.observacoes_internas||''});
 },[chosen,orders]);
 const run=async(fn:()=>PromiseLike<{error:any}>,ok:string)=>{
   if(busy)return;setBusy(true);setMessage('');
   try{const response=await fn();if(response.error)throw response.error;setMessage(ok);await load();}
   catch(e){setMessage(e instanceof Error?e.message:'Operação recusada pelo servidor.');}
   finally{setBusy(false);}
 };
 const adjust=async(v:Variant)=>{
   const next=Number(stockDraft[v.id]??v.estoque_disponivel),why=(reason[v.id]||'').trim();
   if(!Number.isSafeInteger(next)||next<0||next>100000){setMessage('Informe um estoque inteiro e não negativo.');return;}
   if(why.length<6){setMessage('Justifique o ajuste com pelo menos seis caracteres.');return;}
   await run(()=>supabase.rpc('loja_ajustar_estoque_admin',{p_variante_id:v.id,p_novo_estoque:next,p_motivo:why}),`Estoque atualizado para ${next} unidades com auditoria.`);
 };
 const prepare=async(orderId:string,newStatus:'em_preparacao'|'em_producao')=>
   run(()=>supabase.rpc('loja_alterar_preparacao_admin',{p_pedido_id:orderId,p_novo_status:newStatus}),`Pedido atualizado: ${status(newStatus)}.`);
 const queryCarrier=async()=>{
   if(!current||!currentShipment?.etiqueta_ref){setMessage('Cadastre a referência de etiqueta válida do Melhor Envio primeiro.');return;}
   setTrackingBusy(true);setCarrierResult('');setMessage('');
   try{
     const {data,error}=await supabase.functions.invoke('store-shipping-tracking',{body:{orderId:current.id}});
     if(error||data?.error)throw Error(data?.error||error?.message||'Falha de rastreamento.');
     setCarrierResult(JSON.stringify(data.tracking,null,2));
   }catch(e){setMessage(e instanceof Error?e.message:'Não foi possível consultar rastreio.');}
   finally{setTrackingBusy(false);}
 };
  const saveShipping=async()=>{
   if(!current)return;
   if(!shipping.carrier.trim()||!shipping.service.trim()){setMessage('Informe transportadora e modalidade.');return;}
   if(['postado','em_transito','entregue'].includes(shipping.state)&&!shipping.tracking.trim()){
      setMessage('Código de rastreio obrigatório para confirmar postagem ou entrega.');return;
   }
   await run(()=>supabase.rpc('loja_atualizar_envio_admin',{
     p_pedido_id:current.id,p_transportadora:shipping.carrier.trim(),
     p_modalidade:shipping.service.trim(),p_rastreio:shipping.tracking.trim(),
     p_etiqueta_ref:shipping.reference.trim(),p_estado:shipping.state,
     p_observacoes:shipping.notes.trim()
   }),'Dados logísticos salvos. Registro manual, ainda não confirmado pela transportadora.');
 };
 const paid=orders.filter(o=>['pago','em_preparacao','em_producao','enviado','entregue'].includes(o.status));
 const revenue=paid.reduce((s,o)=>s+Number(o.total),0);
 return <section className="mt-7 rounded-2xl border border-cyan-500/20 bg-[#101522] p-4 sm:p-6 space-y-5 text-white">
   <div className="flex flex-wrap justify-between gap-2">
    <div><h3 className="font-black text-xl flex items-center gap-2"><ClipboardList size={21} className="text-cyan-300"/> Operação de pedidos e estoque</h3>
      <p className="text-xs text-amber-200 mt-1">Apenas testes · Sem compra de etiquetas · Sem cobranças reais</p></div>
    <button type="button" disabled={loading||busy} onClick={()=>void load()} className="px-3 py-2 rounded-lg border border-white/20 flex items-center gap-2 text-sm"><RefreshCw size={14}/> Atualizar</button>
   </div>
   <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
     {[
       ['Pedidos',String(orders.length)],
       ['Pagos/produção',String(paid.length)],
       ['Valor dos pedidos pagos',brl(revenue)],
       ['Unidades reservadas',String(variants.reduce((sum,v)=>sum+v.estoque_reservado,0))]
     ].map(([label,value])=><div key={label} className="rounded-xl border border-white/10 p-3"><p className="text-xs text-slate-400">{label}</p><p className="text-lg font-bold">{value}</p></div>)}
   </div>
   <div className="flex gap-2">
     <button onClick={()=>setTab('pedidos')} className={`px-4 py-2 rounded-lg border text-sm ${tab==='pedidos'?'bg-cyan-500/20 border-cyan-400':'border-white/20'}`}>Pedidos e envios</button>
     <button onClick={()=>setTab('estoque')} className={`px-4 py-2 rounded-lg border text-sm ${tab==='estoque'?'bg-cyan-500/20 border-cyan-400':'border-white/20'}`}>Estoque por tamanho/cor</button>
   </div>
   {message&&<p role="status" className="rounded-lg bg-amber-500/10 p-3 text-sm text-amber-200">{message}</p>}
   {loading?<p className="text-slate-400 text-sm">Carregando banco de testes...</p>:
    tab==='estoque'?<div className="space-y-3">
      <p className="text-xs text-slate-400">Alterações ficam registradas em movimentos de estoque. Não é permitido diminuir abaixo do reservado.</p>
      {!variants.length&&<p className="text-slate-400 text-sm">Ainda não existem variantes.</p>}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
       {variants.map(v=><div key={v.id} className="rounded-xl border border-white/10 p-3 space-y-2">
         <p className="text-sm font-bold">{v.produtos_loja?.nome||'Produto'} · {v.cor} / {v.tamanho}</p>
         <p className="text-xs text-slate-400">{v.sku} · Estoque: {v.estoque_disponivel} · Reservadas: {v.estoque_reservado} · Livres: {Math.max(0,v.estoque_disponivel-v.estoque_reservado)}</p>
         <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
           <label className="text-xs">Novo estoque <input type="number" min={0} max={100000} value={stockDraft[v.id]??String(v.estoque_disponivel)} onChange={e=>setStockDraft(a=>({...a,[v.id]:e.target.value}))} className="block mt-1 w-full p-2 bg-[#1b2231] border border-white/20 rounded-lg"/></label>
           <label className="text-xs">Motivo do ajuste <input value={reason[v.id]||''} onChange={e=>setReason(a=>({...a,[v.id]:e.target.value}))} placeholder="Entrada física conferida" className="block mt-1 w-full p-2 bg-[#1b2231] border border-white/20 rounded-lg"/></label>
         </div>
         <button disabled={busy} onClick={()=>void adjust(v)} className="rounded-lg bg-cyan-600 text-black px-4 py-2 text-xs font-bold disabled:opacity-50">Salvar ajuste auditável</button>
       </div>)}
      </div>
    </div>:<div className="space-y-4">
      <div className="flex gap-3 items-center"><label htmlFor="orders-filter" className="text-xs">Situação:</label>
        <select id="orders-filter" value={filter} onChange={e=>setFilter(e.target.value)} className="bg-[#1b2231] text-white border border-white/20 rounded-lg p-2 text-sm">
        <option value="todos">Todos</option>{Object.entries(statusName).filter(([key])=>['aguardando_pagamento','pago','em_preparacao','em_producao','enviado','entregue','cancelado','reembolsado'].includes(key)).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select>
      </div>
      {!visible.length&&<div className="rounded-xl border border-white/10 p-8 text-center text-sm text-slate-400"><Package className="mx-auto mb-2"/> Nenhum pedido registrado nesta situação. Não serão gerados pedidos fictícios.</div>}
      <div className="space-y-2">{visible.map(o=><button type="button" key={o.id} onClick={()=>setChosen(o.id)} className={`w-full text-left rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 ${chosen===o.id?'border-cyan-400':'border-white/10'}`}>
        <span><strong className="text-sm">Pedido #{o.numero}</strong><small className="block text-slate-400">{date(o.created_at)} · {status(o.status)}</small></span>
        <span className="font-bold">{brl(Number(o.total))}</span></button>)}</div>
      {current&&<div className="rounded-xl border border-cyan-500/20 p-4 space-y-3">
       <h4 className="font-bold text-lg">Pedido #{current.numero} · {status(current.status)}</h4>
       <div className="text-xs text-slate-300 space-y-1">{current.loja_pedido_itens.map(it=><p key={it.id}>{it.quantidade}× {it.nome_snapshot} · {it.cor_snapshot} · {it.tamanho_snapshot} · {brl(Number(it.preco_unitario))}/un.</p>)}</div>
       <p className="text-sm">Produtos {brl(Number(current.subtotal))} · Desconto {brl(Number(current.desconto))} · Frete {brl(Number(current.frete))}</p>
       <p className="text-xs text-slate-300"><strong>Destinatário:</strong> {String(current.endereco_snapshot?.destinatario||'—')}</p>
       <p className="text-xs text-slate-300"><strong>Entrega:</strong> {shownAddress(current)}</p>
       <p className="text-xs text-slate-300"><strong>Telefone:</strong> {String(current.endereco_snapshot?.telefone||'—')}</p>
       <div className="flex flex-wrap gap-2">
         {current.status==='pago'&&<><button disabled={busy} onClick={()=>void prepare(current.id,'em_preparacao')} className="px-3 py-2 border border-white/20 rounded-lg text-xs">Iniciar preparação</button><button disabled={busy} onClick={()=>void prepare(current.id,'em_producao')} className="px-3 py-2 border border-white/20 rounded-lg text-xs">Enviar para produção</button></>}
         {current.status==='em_producao'&&<button disabled={busy} onClick={()=>void prepare(current.id,'em_preparacao')} className="px-3 py-2 border border-white/20 rounded-lg text-xs">Produção concluída</button>}
       </div>
       <div className="border-t border-white/10 pt-4 space-y-3">
        <h5 className="font-bold flex items-center gap-2"><Truck size={17}/> Controle do envio</h5>
        <p className="text-xs text-amber-200"><AlertTriangle size={13} className="inline"/> Registro manual; não compra etiqueta, não consulta rastreio e não confirma entrega pela transportadora.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {([['carrier','Transportadora'],['service','Modalidade'],['tracking','Código de rastreio'],['reference','Referência da etiqueta']] as const).map(([field,label])=><label key={field} className="text-xs">{label}<input value={shipping[field]} maxLength={field==='reference'?250:130} onChange={e=>setShipping(x=>({...x,[field]:e.target.value}))} className="mt-1 block w-full p-2 bg-[#1b2231] rounded-lg border border-white/20 text-white"/></label>)}
          <label className="text-xs">Status logístico<select value={shipping.state} onChange={e=>setShipping(x=>({...x,state:e.target.value}))} className="mt-1 block w-full p-2 bg-[#1b2231] rounded-lg border border-white/20 text-white">{shipOptions.map(v=><option value={v} key={v}>{status(v)}</option>)}</select></label>
          <label className="text-xs">Observação interna<input value={shipping.notes} onChange={e=>setShipping(x=>({...x,notes:e.target.value}))} className="mt-1 block w-full p-2 bg-[#1b2231] rounded-lg border border-white/20 text-white"/></label>
        </div>
        <button disabled={busy||!['pago','em_preparacao','em_producao','enviado','entregue'].includes(current.status)} onClick={()=>void saveShipping()} className="bg-cyan-500 text-black rounded-lg px-4 py-2 text-xs font-bold disabled:opacity-50">Salvar dados do envio</button>
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
          <button type="button" disabled={trackingBusy||!currentShipment?.etiqueta_ref}
            onClick={()=>void queryCarrier()} className="px-3 py-2 border border-white/20 rounded-lg text-xs disabled:opacity-40">
            {trackingBusy?'Consultando Melhor Envio...':'Consultar rastreamento (somente leitura)'}
          </button>
          <p className="text-xs text-slate-400">Exige referência de etiqueta já existente no Melhor Envio Sandbox.</p>
        </div>
        {carrierResult&&<pre className="rounded-xl p-3 border border-white/10 bg-[#090d14] text-xs whitespace-pre-wrap break-all max-h-44 overflow-auto" aria-label="Resposta de rastreamento da transportadora">{carrierResult}</pre>}
        <p className="text-xs text-slate-400 flex gap-1"><ShieldCheck size={13}/> Apenas pedidos pagos podem ser preparados e enviados.</p>
       </div>
      </div>}
    </div>}
 </section>;
};
