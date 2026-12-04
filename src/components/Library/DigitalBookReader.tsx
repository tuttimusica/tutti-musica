import React,{useEffect,useState} from 'react';
import {X,Download,BookOpen,ChevronLeft,ChevronRight,RefreshCw,ShieldCheck} from 'lucide-react';
import {getBookSignedUrl,getSavedBookPage,saveBookPage,type DigitalBook} from '../../services/digitalLibraryService';
import {useAuth} from '../../context/AuthContext';
export const DigitalBookReader:React.FC<{book:DigitalBook;onClose:()=>void}>=({book,onClose})=>{
 const {user}=useAuth();
 const [url,setUrl]=useState(''),[page,setPage]=useState(1),[loading,setLoading]=useState(true);
 const [notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const refresh=async()=>{
  setLoading(true);setNotice('');
  try{
   const signed=await getBookSignedUrl(book.id);
   setUrl(signed);
  }catch(e){setNotice(e instanceof Error?e.message:'O PDF não está disponível.');setUrl('');}
  finally{setLoading(false);}
 };
 useEffect(()=>{let disposed=false;(async()=>{
  if(!user){setNotice('Faça login para ler este livro.');setLoading(false);return;}
  const current=await getSavedBookPage(book.id,user.id);
  if(!disposed)setPage(current);
  if(!disposed)await refresh();
 })();return()=>{disposed=true;};},[book.id,user?.id]);
 const changePage=async(next:number)=>{
  if(!Number.isSafeInteger(next)||next<1||next>100000)return;
  setPage(next);
  if(user){
   try{await saveBookPage(book.id,user.id,next);}
   catch{setNotice('Não foi possível salvar a posição de leitura.');}
  }
 };
 const download=async()=>{
  setBusy(true);setNotice('');
  try{
   const signed=await getBookSignedUrl(book.id,true);
   const anchor=document.createElement('a');anchor.href=signed;
   anchor.target='_blank';anchor.rel='noopener noreferrer';anchor.download=`tutti-livro-${book.id}.pdf`;
   document.body.appendChild(anchor);anchor.click();anchor.remove();
  }catch(e){setNotice(e instanceof Error?e.message:'Falha ao preparar download.');}
  finally{setBusy(false);}
 };
 return <div className="fixed inset-0 z-[100] bg-[#070910]/95 text-white flex flex-col">
  <div className="border-b border-white/10 px-4 py-3 flex items-center justify-between flex-wrap gap-2 bg-[#131722]">
   <div><h2 className="font-bold text-sm sm:text-base flex items-center gap-2"><BookOpen size={18} className="text-cyan-300"/>{book.titulo}</h2>
    <p className="text-xs text-slate-400">{book.autor} · PDF privado</p></div>
   <div className="flex gap-2 flex-wrap items-center">
    <button type="button" onClick={()=>void refresh()} disabled={loading} className="border border-white/20 rounded-lg py-2 px-3 text-xs"><RefreshCw size={14} className="inline mr-1"/> Renovar leitura</button>
    <button type="button" onClick={()=>void download()} disabled={busy||loading} className="bg-cyan-400 text-black rounded-lg py-2 px-3 font-bold text-xs disabled:opacity-40"><Download size={14} className="inline mr-1"/> Baixar PDF</button>
    <button aria-label="Fechar leitor" type="button" onClick={onClose} className="border border-white/20 rounded-lg p-2"><X size={18}/></button>
   </div>
  </div>
  <div className="bg-[#0b0d14] px-4 py-2 flex items-center justify-center gap-3 text-xs">
   <button type="button" aria-label="Página anterior" onClick={()=>void changePage(Math.max(1,page-1))}><ChevronLeft size={18}/></button>
   <label>Última página <input aria-label="Número da página" value={page} type="number" min={1} max={100000} onChange={e=>{const n=Number(e.target.value);if(n>=1)void changePage(n);}} className="w-20 rounded bg-[#1e293b] border border-white/10 px-2 py-1 text-center"/></label>
   <button type="button" aria-label="Próxima página" onClick={()=>void changePage(page+1)}><ChevronRight size={18}/></button>
   <span className="text-slate-400 hidden sm:inline">Posição de leitura salva na conta</span>
  </div>
  {notice&&<p role="alert" className="text-amber-200 text-sm text-center py-2">{notice}</p>}
  <div className="flex-1 min-h-0 p-2 sm:p-4">
   {loading?<div className="h-full flex justify-center items-center text-slate-300">Preparando leitor seguro...</div>:
    url?<iframe key={`${book.id}-${page}-${url}`} title={`Leitura do livro ${book.titulo}`} src={`${url}#page=${page}&toolbar=1`} referrerPolicy="no-referrer" className="w-full h-full bg-white rounded-lg" />:
    <div className="h-full flex flex-col justify-center items-center text-slate-300 gap-2"><ShieldCheck size={30}/><p>PDF indisponível neste momento.</p></div>}
  </div>
  <div className="border-t border-white/10 px-4 py-2 bg-[#131722] text-xs text-slate-400 text-center">O link é temporário e expira em 60 segundos. Renove a leitura quando necessário. Downloads autorizados permanecem disponíveis na sua conta.</div>
 </div>;
};
