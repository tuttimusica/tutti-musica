import React,{useCallback,useEffect,useState} from 'react';
import {supabase} from '../../lib/supabase';
type Row={id:number;produto_id:number;sku:string;cor:string;tamanho:string;estoque_disponivel:number;permite_encomenda:boolean;ativo:boolean};
const colors=['Preta','Branca'],sizes=['P','M','G','GG','G1'];
export const StoreVariantsAdmin:React.FC<{productId:number}>=({productId})=>{
 const [rows,setRows]=useState<Row[]>([]);
 const [message,setMessage]=useState('');
 const [busy,setBusy]=useState(false);
 const load=useCallback(async()=>{
   const {data,error}=await supabase.from('loja_variantes').select('id,produto_id,sku,cor,tamanho,estoque_disponivel,permite_encomenda,ativo').eq('produto_id',productId).order('id');
   if(error)setMessage('Não foi possível carregar as variações. Verifique suas permissões administrativas.');
   else setRows((data||[]) as Row[]);
 },[productId]);
 useEffect(()=>{void load()},[load]);
 const create=async()=>{
   setBusy(true);setMessage('');
   try{
     const payload=colors.flatMap(cor=>sizes.map(tamanho=>({produto_id:productId,sku:`TUTTI-${productId}-${cor==='Preta'?'PT':'BR'}-${tamanho}`,cor,tamanho,estoque_disponivel:0,permite_encomenda:false,ativo:true})));
     const {error}=await supabase.from('loja_variantes').upsert(payload,{onConflict:'produto_id,cor,tamanho'});
     if(error)throw error;await load();setMessage('Grade criada. Estoque inicial 0 em todas as variações.');
   }catch(e){setMessage(e instanceof Error?e.message:'Não foi possível criar a grade.')}finally{setBusy(false);}
 };
 const update=async(row:Row,patch:Partial<Row>)=>{
   setBusy(true);setMessage('');
   const {error}=await supabase.from('loja_variantes').update(patch).eq('id',row.id).select('id');
   if(error)setMessage('Falha ao atualizar a variante: '+error.message);
   else {setRows(prev=>prev.map(x=>x.id===row.id?{...x,...patch}:x));setMessage('Alteração salva no banco de testes.');}
   setBusy(false);
 };
 return <div className="border border-cyan-500/30 rounded-xl bg-[#0b0d14] p-4 space-y-3">
   <div className="flex flex-wrap justify-between gap-3"><div><h4 className="font-bold text-white">Grade de camisas · ambiente de testes</h4><p className="text-xs text-slate-400">P/M/G/GG/G1 · Preta/Branca · 0 unidades por padrão</p></div><button type="button" disabled={busy} onClick={create} className="bg-cyan-600 text-black px-3 py-2 rounded-lg font-bold disabled:opacity-40">Criar/completar 10 variantes</button></div>
   <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">{rows.map(r=><div key={r.id} className="rounded-lg border border-white/10 p-3 space-y-2 text-xs">
     <strong className="text-white">{r.cor} · {r.tamanho}</strong><p className="text-slate-400 font-mono">{r.sku}</p>
     <div className="flex gap-2 items-center"><label className="text-slate-300" htmlFor={`stock-${r.id}`}>Estoque</label><input id={`stock-${r.id}`} type="number" min={0} max={100000} value={r.estoque_disponivel} disabled={busy} onChange={e=>setRows(prev=>prev.map(v=>v.id===r.id?{...v,estoque_disponivel:Math.max(0,Number(e.target.value)||0)}:v))} className="w-20 p-2 bg-[#131722] border border-white/20 rounded text-white"/><button type="button" onClick={()=>void update(r,{estoque_disponivel:r.estoque_disponivel})} disabled={busy} className="bg-white/10 px-2 py-2 rounded">Salvar</button></div>
     <label className="flex items-center gap-2 text-slate-300"><input type="checkbox" checked={r.permite_encomenda} disabled={busy} onChange={e=>void update(r,{permite_encomenda:e.target.checked})}/> Permitir encomenda</label>
   </div>)}</div>
   <p className="text-xs text-amber-200">Não representa estoque físico verificado. Esta interface é somente para testes; a operação definitiva usará movimentações e reservas auditáveis.</p>
   {message&&<p role="status" className="text-cyan-300 text-xs">{message}</p>}
 </div>;
};
