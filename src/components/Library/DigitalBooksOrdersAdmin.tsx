import React,{useCallback,useEffect,useState} from 'react';
import {supabase} from '../../lib/supabase';
import {CreditCard,RefreshCw,ShieldCheck,AlertCircle} from 'lucide-react';
type Order={id:string;user_id:string;status:string;total:number;moeda:string;criado_em:string;stripe_session_id:string|null};
export const DigitalBooksOrdersAdmin:React.FC=()=>{
 const [orders,setOrders]=useState<Order[]>([]);
 const [notice,setNotice]=useState('');
 const [busy,setBusy]=useState(false);
 const load=useCallback(async()=>{
  setBusy(true);setNotice('');
  try{
   const {data,error}=await supabase.from('livros_pedidos')
    .select('id,user_id,status,total,moeda,criado_em,stripe_session_id')
    .order('criado_em',{ascending:false}).limit(100);
   if(error)throw error;
   setOrders((data||[]) as Order[]);
  }catch(e){setNotice(e instanceof Error?e.message:'Erro ao consultar pedidos.');}
  finally{setBusy(false);}
 },[]);
 useEffect(()=>{void load();},[load]);
 const paid=orders.filter(o=>o.status==='pago');
 const money=(value:number)=>Number(value).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
 return <section className="rounded-2xl bg-[#0b0d14] border border-white/10 p-4 sm:p-5 space-y-4">
   <div className="flex gap-2 items-center justify-between">
    <div><h3 className="text-base font-bold text-white flex gap-2 items-center"><CreditCard size={18} className="text-cyan-300"/> Pedidos de livros digitais</h3>
     <p className="text-xs text-slate-400">Monitoramento em modo de leitura · sem cobranças nem concessões manuais</p></div>
    <button type="button" onClick={()=>void load()} disabled={busy} className="border border-white/20 rounded-lg p-2" aria-label="Recarregar pedidos"><RefreshCw size={17}/></button>
   </div>
   <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-sm">
    <div className="rounded-xl p-3 bg-white/5"><p className="text-xs text-slate-400">Pedidos</p><p className="font-bold text-xl">{orders.length}</p></div>
    <div className="rounded-xl p-3 bg-white/5"><p className="text-xs text-slate-400">Confirmados</p><p className="font-bold text-xl">{paid.length}</p></div>
    <div className="rounded-xl p-3 bg-white/5"><p className="text-xs text-slate-400">Receita confirmada</p><p className="font-bold text-xl">{money(paid.reduce((a,o)=>a+Number(o.total),0))}</p></div>
   </div>
   <p className="text-xs text-amber-200 flex gap-2"><ShieldCheck size={16}/> Apenas o webhook assinado pode confirmar pagamentos. Nenhum pedido comercial real será criado durante esta avaliação.</p>
   {notice&&<p role="alert" className="text-amber-200 text-xs flex items-center gap-2"><AlertCircle size={15}/>{notice}</p>}
   {busy?<p className="text-xs text-slate-400">Carregando pedidos...</p>:orders.length===0?
    <p className="rounded-lg border border-white/10 p-4 text-slate-400 text-xs">Ainda não existem pedidos digitais neste ambiente.</p>:
    <div className="overflow-x-auto"><table className="min-w-full text-xs text-left"><thead className="text-slate-400"><tr><th className="p-2">Pedido</th><th className="p-2">Data</th><th className="p-2">Situação</th><th className="p-2">Valor</th></tr></thead>
     <tbody>{orders.map(o=><tr className="border-t border-white/10" key={o.id}><td className="p-2 font-mono">{o.id.slice(0,8)}</td><td className="p-2">{new Date(o.criado_em).toLocaleDateString('pt-BR')}</td><td className="p-2">{o.status}</td><td className="p-2">{money(o.total)}</td></tr>)}</tbody>
    </table></div>}
  </section>;
};
