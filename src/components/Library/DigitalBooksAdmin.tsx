import React,{useCallback,useEffect,useState} from 'react';
import {supabase} from '../../lib/supabase';
import {BookOpen,Upload,Plus,ShieldCheck,FileText,RefreshCw} from 'lucide-react';
import { DigitalBooksOrdersAdmin } from './DigitalBooksOrdersAdmin';
type Book={id:string;titulo:string;autor:string;descricao:string;instrumento:string;nivel:string;preco:number;capa_url:string|null;status:string;ordem:number};
const opts=['Geral','Saxofone Alto','Saxofone Tenor','Teclado','Violão','Teoria Musical','Harmonia','Outros'];
export const DigitalBooksAdmin:React.FC=()=>{
 const [books,setBooks]=useState<Book[]>([]);
 const [title,setTitle]=useState(''),[author,setAuthor]=useState('Tutti Escola de Música'),[description,setDescription]=useState('');
 const [instrument,setInstrument]=useState('Geral'),[level,setLevel]=useState('Todos os níveis'),[price,setPrice]=useState('0');
 const [cover,setCover]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const [selected,setSelected]=useState<string|null>(null),[fileVersions,setFileVersions]=useState<Record<string,number>>({});
 const load=useCallback(async()=>{
   const {data,error}=await supabase.from('livros_digitais').select('id,titulo,autor,descricao,instrumento,nivel,preco,capa_url,status,ordem').order('criado_em',{ascending:false});
   if(error){setNotice('Não foi possível carregar os livros: '+error.message);return;}
   setBooks((data||[]) as Book[]);
 },[]);
 useEffect(()=>{void load();},[load]);
 const create=async(e:React.FormEvent)=>{
   e.preventDefault();setNotice('');
   const amount=Number(price.replace(',','.'));
   if(title.trim().length<3||!Number.isFinite(amount)||amount<0){setNotice('Informe título e preço válidos.');return;}
   setBusy(true);
   try{
     const {error}=await supabase.from('livros_digitais').insert({
       titulo:title.trim(),autor:author.trim()||'Tutti Escola de Música',descricao:description.trim(),
       instrumento:instrument,nivel:level,preco:amount,capa_url:cover.trim()||null,status:'rascunho'
     });
     if(error)throw error;
     setTitle('');setDescription('');setPrice('0');setCover('');
     await load();setNotice('Livro cadastrado como rascunho. Nenhuma venda foi liberada.');
   }catch(e){setNotice(e instanceof Error?e.message:'Falha ao salvar livro.');}
   finally{setBusy(false);}
 };
 const uploadPdf=async(book:Book,file:File|null)=>{
  if(!file)return;
  if(file.type!=='application/pdf'||file.size>50*1024*1024){setNotice('Envie PDF de até 50 MB.');return;}
  setBusy(true);setNotice('');
  try{
   const {data:versions,error:versionError}=await supabase.from('livros_arquivos').select('versao').eq('livro_id',book.id).order('versao',{ascending:false}).limit(1);
   if(versionError)throw versionError;
   const next=Number(versions?.[0]?.versao||0)+1;
   const path=`livros/${book.id}/v${next}/livro.pdf`;
   const {error:uploadError}=await supabase.storage.from('tutti-livros').upload(path,file,{contentType:'application/pdf',upsert:false});
   if(uploadError)throw uploadError;
   const {error:insertError}=await supabase.from('livros_arquivos').insert({
     livro_id:book.id,versao:next,storage_bucket:'tutti-livros',storage_path:path,bytes:file.size
   });
   if(insertError)throw insertError;
   setFileVersions(x=>({...x,[book.id]:next}));
   setNotice(`PDF da versão ${next} registrado em armazenamento privado. Livro permanece não comercializado.`);
  }catch(e){setNotice(e instanceof Error?e.message:'Falha no envio do PDF.');}
  finally{setBusy(false);}
 };
 const uploadCover=async(book:Book,file:File|null)=>{
  if(!file)return;
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024){
   setNotice('Envie uma capa JPEG, PNG ou WebP de até 5 MB.');return;
  }
  setBusy(true);setNotice('');
  try{
   const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';
   const path=`capas/${book.id}/${crypto.randomUUID()}.${ext}`;
   const {error:uploadError}=await supabase.storage.from('tutti-livros-capas').upload(path,file,{contentType:file.type,upsert:false});
   if(uploadError)throw uploadError;
   const {data}=supabase.storage.from('tutti-livros-capas').getPublicUrl(path);
   const {error}=await supabase.from('livros_digitais').update({capa_url:data.publicUrl,atualizado_em:new Date().toISOString()}).eq('id',book.id);
   if(error)throw error;
   await load();setNotice('Capa pública atualizada. O PDF completo permanece privado.');
  }catch(e){setNotice(e instanceof Error?e.message:'Falha no envio da capa.');}
  finally{setBusy(false);}
 };
 const changePrice=async(book:Book)=>{
  const input=window.prompt('Novo preço planejado (R$)',String(book.preco));
  if(input===null)return;
  const amount=Number(input.replace(',','.'));
  if(!Number.isFinite(amount)||amount<0||amount>100000){setNotice('Preço inválido.');return;}
  setBusy(true);setNotice('');
  const {error}=await supabase.from('livros_digitais').update({preco:amount,atualizado_em:new Date().toISOString()}).eq('id',book.id);
  if(error)setNotice(error.message);
  else{await load();setNotice('Preço de planejamento atualizado. Vendas continuam bloqueadas.');}
  setBusy(false);
 };
 const togglePreview=async(book:Book)=>{
  const next=book.status==='em_breve'?'rascunho':'em_breve';
  setBusy(true);setNotice('');
  const {error}=await supabase.from('livros_digitais').update({status:next,atualizado_em:new Date().toISOString()}).eq('id',book.id);
  if(error)setNotice(error.message);
  else{setNotice(next==='em_breve'?'Capa liberada como Em Breve. Compras bloqueadas.':'Livro voltou a rascunho.');await load();}
  setBusy(false);
 };
 return <div className="space-y-5 text-white">
  <div className="flex items-center gap-2"><BookOpen className="text-cyan-300" size={23}/><div><h2 className="text-xl font-bold">Biblioteca Digital — Gestão</h2><p className="text-xs text-slate-400">Painel oficial de cadastro · vendas de PDFs ainda bloqueadas</p></div></div>
  <div className="rounded-xl border border-amber-400/30 bg-amber-400/5 p-3 text-xs text-amber-200 flex gap-2"><ShieldCheck size={18} className="shrink-0"/> Livros pagos ficam privados. Apenas as capas em estado Em Breve podem aparecer publicamente. Este painel não libera vendas, pagamentos ou downloads de clientes.</div>
  <form onSubmit={create} className="bg-[#0b0d14] border border-white/10 p-4 rounded-2xl space-y-3">
    <h3 className="font-bold text-sm flex items-center gap-2"><Plus size={16}/> Novo livro (rascunho)</h3>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <label className="text-xs">Título *<input required minLength={3} value={title} onChange={e=>setTitle(e.target.value)} className="mt-1 w-full rounded-lg bg-[#171d2a] p-2 border border-white/20"/></label>
      <label className="text-xs">Autor<input value={author} onChange={e=>setAuthor(e.target.value)} className="mt-1 w-full rounded-lg bg-[#171d2a] p-2 border border-white/20"/></label>
      <label className="text-xs">Instrumento/Assunto<select value={instrument} onChange={e=>setInstrument(e.target.value)} className="mt-1 w-full rounded-lg bg-[#171d2a] p-2 border border-white/20">{opts.map(x=><option key={x}>{x}</option>)}</select></label>
      <label className="text-xs">Nível<select value={level} onChange={e=>setLevel(e.target.value)} className="mt-1 w-full rounded-lg bg-[#171d2a] p-2 border border-white/20">{['Todos os níveis','Iniciante','Intermediário','Avançado'].map(x=><option key={x}>{x}</option>)}</select></label>
      <label className="text-xs">Preço de planejamento (R$)<input type="text" inputMode="decimal" value={price} onChange={e=>setPrice(e.target.value)} className="mt-1 w-full rounded-lg bg-[#171d2a] p-2 border border-white/20"/></label>
      <label className="text-xs">URL pública da capa (não do PDF)<input type="url" placeholder="https://..." value={cover} onChange={e=>setCover(e.target.value)} className="mt-1 w-full rounded-lg bg-[#171d2a] p-2 border border-white/20"/></label>
    </div>
    <label className="block text-xs">Descrição<textarea rows={3} value={description} onChange={e=>setDescription(e.target.value)} className="mt-1 w-full rounded-lg bg-[#171d2a] p-2 border border-white/20"/></label>
    <button disabled={busy} type="submit" className="rounded-lg bg-cyan-400 text-black px-4 py-2 font-bold text-xs disabled:opacity-40">Salvar rascunho</button>
  </form>
  <div className="space-y-3">
   <div className="flex justify-between items-center"><h3 className="font-bold">Livros cadastrados ({books.length})</h3><button onClick={()=>void load()} type="button" aria-label="Atualizar livros"><RefreshCw size={17}/></button></div>
   {books.length===0&&<p className="text-sm text-slate-400">Nenhum livro cadastrado ainda.</p>}
   {books.map(b=><div key={b.id} className="rounded-xl border border-white/10 bg-[#0b0d14] p-4 space-y-3">
     <div className="flex flex-wrap gap-3 justify-between">
      <div><strong className="text-sm">{b.titulo}</strong><p className="text-xs text-slate-400">{b.autor} · {b.instrumento} · R$ {Number(b.preco).toFixed(2).replace('.',',')}</p></div>
      <span className="text-xs text-amber-200">{b.status==='em_breve'?'Em Breve':'Rascunho'}</span>
     </div>
     <div className="flex gap-2 flex-wrap items-center">
      <button type="button" disabled={busy} onClick={()=>void togglePreview(b)} className="border border-cyan-500/40 rounded-lg px-3 py-2 text-xs">{b.status==='em_breve'?'Ocultar da vitrine':'Exibir Em Breve'}</button>
      <button type="button" onClick={()=>setSelected(selected===b.id?null:b.id)} className="border border-white/20 rounded-lg px-3 py-2 text-xs"><FileText size={13} className="inline mr-1"/> PDF privado</button>
      <button type="button" disabled={busy} onClick={()=>void changePrice(b)} className="border border-white/20 rounded-lg px-3 py-2 text-xs">Alterar preço</button>
     </div>
     {selected===b.id&&<div className="border-t border-white/10 pt-3 space-y-3">
      <label className="block text-xs text-slate-300">Enviar capa pública (JPEG, PNG, WebP; até 5 MB)
        <input disabled={busy} type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{void uploadCover(b,e.target.files?.[0]||null);e.target.value='';}} className="block mt-2 text-xs w-full"/>
      </label>
      <label className="block text-xs text-slate-300">Enviar nova versão do livro (máximo 50 MB)<input disabled={busy} type="file" accept="application/pdf,.pdf" onChange={e=>{void uploadPdf(b,e.target.files?.[0]||null);e.target.value='';}} className="block mt-2 text-xs w-full"/></label><p className="text-xs text-slate-400">O arquivo é privado. Versão enviada nesta sessão: {fileVersions[b.id]||'—'}.</p></div>}
   </div>)}
  </div>
  <DigitalBooksOrdersAdmin />
  {notice&&<p role="status" className="border border-cyan-500/20 bg-cyan-500/10 text-cyan-100 rounded-lg p-3 text-xs">{notice}</p>}
 </div>;
};
