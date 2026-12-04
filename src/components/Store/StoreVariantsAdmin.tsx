import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {supabase} from '../../lib/supabase';
import {ChevronDown, ChevronUp, Boxes, Image as ImageIcon, ShieldCheck} from 'lucide-react';

type Variant = {
 id:number; produto_id:number; sku:string; cor:string; tamanho:string;
 estoque_disponivel:number; estoque_reservado:number;
 permite_encomenda:boolean; ativo:boolean; preco:number|null; imagem_url:string|null;
};
const colors=['Preta','Branca'] as const;
const sizes=['P','M','G','GG','G1'] as const;

export const StoreVariantsAdmin:React.FC<{productId:number; images:string[];onAvailabilityChange?:(available:boolean)=>void}>=({productId,images,onAvailabilityChange})=>{
 const [expanded,setExpanded]=useState(false);
 const [rows,setRows]=useState<Variant[]>([]);
 const [draft,setDraft]=useState<Record<number,string>>({});
 const [reason,setReason]=useState<Record<number,string>>({});
 const [selectedImages,setSelectedImages]=useState<Record<number,string>>({});
 const [loading,setLoading]=useState(false);
 const [saving,setSaving]=useState<number|null>(null);
 const [notice,setNotice]=useState('');
 const load=useCallback(async()=>{
   setLoading(true);
   try {
     const {data,error}=await supabase.from('loja_variantes')
       .select('id,produto_id,sku,cor,tamanho,estoque_disponivel,estoque_reservado,permite_encomenda,ativo,preco,imagem_url')
       .eq('produto_id',productId).order('id');
     if(error)throw error;
     const values=(data||[]) as Variant[];
     setRows(values);
     setDraft(Object.fromEntries(values.map(v=>[v.id,String(v.estoque_disponivel)])));
     setSelectedImages(Object.fromEntries(values.map(v=>[v.id,v.imagem_url||''])));
   } catch(e) {setNotice(e instanceof Error?e.message:'Não foi possível carregar as variações.');}
   finally{setLoading(false);}
 },[productId]);
 useEffect(()=>{if(expanded)void load();},[expanded,load]);
 const available=useMemo(()=>Math.max(0,rows.reduce((sum,v)=>sum+v.estoque_disponivel-v.estoque_reservado,0)),[rows]);
 const validGallery=useMemo(()=>Array.from(new Set(images.filter(x=>typeof x==='string'&&x.startsWith('https://')))),[images]);
 const saveStock=async(v:Variant)=>{
   const raw=draft[v.id]??'';
   const amount=Number(raw),justification=(reason[v.id]||'').trim();
   if(!/^\d+$/.test(raw)||!Number.isSafeInteger(amount)||amount>100000){
     setNotice('Informe uma quantidade inteira entre 0 e 100.000.');return;
   }
   if(amount<v.estoque_reservado){
     setNotice('O estoque não pode ficar abaixo das unidades reservadas.');return;
   }
   if(justification.length<6||justification.length>500){
     setNotice('Descreva o motivo do ajuste com pelo menos seis caracteres.');return;
   }
   setSaving(v.id);setNotice('');
   try{
     const {error}=await supabase.rpc('loja_atualizar_estoque_variante',{
       p_variante_id:v.id,p_novo_estoque:amount,p_motivo:justification
     });
     if(error)throw error;
     await load();
     const {data:productStatus}=await supabase.from('produtos_loja')
       .select('em_estoque').eq('id',productId).single();
     if(productStatus)onAvailabilityChange?.(Boolean(productStatus.em_estoque));
     setReason(x=>({...x,[v.id]:''}));
     setNotice('Estoque salvo com registro de auditoria. A coleção permanece oculta.');
   }catch(e){setNotice(e instanceof Error?e.message:'O estoque não foi alterado.');}
   finally{setSaving(null);}
 };
 const savePhoto=async(v:Variant)=>{
   const chosen=selectedImages[v.id]||'';
   if(chosen&&!validGallery.includes(chosen)){setNotice('A foto precisa pertencer à galeria do produto.');return;}
   setSaving(v.id);setNotice('');
   try{
     const {error}=await supabase.rpc('loja_atualizar_foto_variante',{
       p_variante_id:v.id,p_imagem_url:chosen
     });
     if(error)throw error;
     await load();
     setNotice('Foto da variação atualizada. Nenhum produto foi publicado.');
   }catch(e){setNotice(e instanceof Error?e.message:'Não foi possível atribuir a imagem.');}
   finally{setSaving(null);}
 };
 return <div className="mt-3 rounded-xl border border-cyan-500/20 bg-[#0e131d] overflow-hidden text-white">
  <button type="button" onClick={()=>setExpanded(x=>!x)}
    className="w-full flex items-center justify-between gap-3 p-3 text-left hover:bg-white/5">
    <span className="flex items-center gap-2 text-xs font-bold"><Boxes size={16} className="text-cyan-300"/> Cores, tamanhos e estoque
      {rows.length>0&&<span className="text-cyan-200 font-normal">({rows.length} variantes; {available} unidades livres)</span>}
    </span>
    {expanded?<ChevronUp size={17}/>:<ChevronDown size={17}/>}
  </button>
  {expanded&&<div className="border-t border-white/10 p-3 space-y-4">
    <div className="flex items-start gap-2 text-xs text-amber-200"><ShieldCheck size={16} className="shrink-0"/>
      <p>O produto está em rascunho. Informe apenas o estoque físico conferido. Não serão criadas quantidades fictícias; encomendas e vendas continuam bloqueadas.</p>
    </div>
    {loading&&<p className="text-slate-300 text-xs" role="status">Carregando as 10 variantes...</p>}
    {notice&&<p className="rounded-lg bg-cyan-500/10 border border-cyan-500/20 p-3 text-xs text-cyan-200" role="status">{notice}</p>}
    {!loading&&rows.length===0&&<p className="text-xs text-amber-200">Nenhuma variante encontrada. Confira o banco conectado e suas permissões de desenvolvedor.</p>}
    <div className="grid grid-cols-1 2xl:grid-cols-2 gap-4">
    {colors.map(color=><div key={color} className="space-y-2 rounded-xl border border-white/10 p-3">
      <h5 className="text-sm font-bold">{color==='Preta'?'Camisa preta':'Camisa branca'}</h5>
      {sizes.map(size=>{
       const v=rows.find(x=>x.cor===color&&x.tamanho===size);
       if(!v)return <p key={size} className="text-xs text-amber-200">Tamanho {size}: não cadastrado</p>;
       const currentImage=selectedImages[v.id]||'';
       return <div key={v.id} className="p-3 rounded-xl border border-white/10 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
         <strong className="text-sm">Tamanho {v.tamanho}</strong>
         <span className="text-[11px] text-slate-400 font-mono">{v.sku}</span>
        </div>
        <p className="text-xs text-slate-400">Cadastrado: {v.estoque_disponivel} · Reservado: {v.estoque_reservado} · Disponível: {Math.max(0,v.estoque_disponivel-v.estoque_reservado)}</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
         <label className="text-xs text-slate-300">Unidades físicas
           <input type="number" min={0} step={1} max={100000} disabled={saving!==null}
            value={draft[v.id]??String(v.estoque_disponivel)}
            onChange={e=>setDraft(x=>({...x,[v.id]:e.target.value}))}
            className="mt-1 w-full bg-[#171d2a] border border-white/15 rounded-lg p-2 text-white"/>
         </label>
         <label className="text-xs text-slate-300">Motivo do ajuste
          <input type="text" maxLength={500} placeholder="Estoque físico conferido" disabled={saving!==null}
           value={reason[v.id]||''} onChange={e=>setReason(x=>({...x,[v.id]:e.target.value}))}
           className="mt-1 w-full bg-[#171d2a] border border-white/15 rounded-lg p-2 text-white"/>
         </label>
        </div>
        <button type="button" disabled={saving!==null} onClick={()=>void saveStock(v)}
          className="bg-cyan-500 text-black disabled:opacity-50 px-3 py-2 rounded-lg text-xs font-bold">
          {saving===v.id?'Salvando...':'Salvar quantidade'}
        </button>
        <div className="pt-2 border-t border-white/10 space-y-2">
         <label className="block text-xs text-slate-300">Fotografia para {color.toLowerCase()} / {size}
           <select value={currentImage} disabled={saving!==null}
             onChange={e=>setSelectedImages(x=>({...x,[v.id]:e.target.value}))}
             className="mt-1 w-full bg-[#171d2a] border border-white/15 rounded-lg p-2 text-white">
              <option value="">Sem foto individual</option>
              {validGallery.map((photo,index)=><option key={photo} value={photo}>Foto {index+1} da galeria</option>)}
           </select>
         </label>
         <div className="flex items-center gap-2">
          {currentImage?<img src={currentImage} alt={'Foto atribuída à camisa '+color+' tamanho '+size} className="w-12 h-12 rounded-lg object-cover border border-white/10"/>:<ImageIcon size={20} className="text-slate-500"/>}
          <button type="button" onClick={()=>void savePhoto(v)} disabled={saving!==null}
           className="px-3 py-2 rounded-lg border border-white/20 disabled:opacity-50 text-xs">Salvar foto da variante</button>
         </div>
        </div>
       </div>;
      })}
    </div>)}
    </div>
    <p className="text-xs text-slate-400">O preço de cada variante utiliza o valor do produto principal enquanto não houver preço individual. As fotos brancas podem ser associadas depois de adicionadas à galeria do produto.</p>
  </div>}
 </div>;
};
