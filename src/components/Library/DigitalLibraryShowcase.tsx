import React,{useCallback,useEffect,useState} from 'react';
import {supabase} from '../../lib/supabase';
import {useAuth} from '../../context/AuthContext';
import {BookOpen,LibraryBig,LockKeyhole,RefreshCw,ShieldCheck} from 'lucide-react';
type Book={id:string;titulo:string;autor:string;descricao:string;instrumento:string;nivel:string;preco:number;capa_url:string|null;status:string};
type Access={livro_id:string;situacao:string};
export const DigitalLibraryShowcase:React.FC=()=>{
 const {user}=useAuth();
 const [tab,setTab]=useState<'catalog'|'mine'>('catalog');
 const [books,setBooks]=useState<Book[]>([]);
 const [access,setAccess]=useState<Access[]>([]);
 const [notice,setNotice]=useState('');
 const [loading,setLoading]=useState(true);
 const load=useCallback(async()=>{
  setLoading(true);setNotice('');
  const {data,error}=await supabase.from('livros_digitais')
   .select('id,titulo,autor,descricao,instrumento,nivel,preco,capa_url,status')
   .eq('status','em_breve').order('ordem').order('criado_em',{ascending:false});
  if(error){setNotice('O catálogo de livros ainda não está disponível neste ambiente.');setBooks([]);}
  else setBooks((data||[]) as Book[]);
  if(user){
   const {data:licenses,error:accessError}=await supabase.from('livros_acessos').select('livro_id,situacao').eq('user_id',user.id).eq('situacao','ativo');
   if(accessError){setNotice('Não foi possível consultar os livros da sua conta.');setAccess([]);}
   else setAccess((licenses||[]) as Access[]);
  }else setAccess([]);
  setLoading(false);
 },[user?.id]);
 useEffect(()=>{void load();},[load]);
 const owned=new Set(access.map(x=>x.livro_id));
 return <section className="space-y-4 border border-cyan-500/20 bg-[#0c111b] rounded-3xl p-5 sm:p-6">
  <div className="flex justify-between items-center flex-wrap gap-3">
   <div><h2 className="font-syne font-black text-xl text-white flex items-center gap-2"><LibraryBig className="text-cyan-300"/> Tutti Biblioteca Digital</h2>
    <p className="text-xs text-slate-400">Livros em PDF · Pré-lançamento · Sem compras habilitadas</p>
   </div>
   <button type="button" className="text-slate-300 hover:text-white" onClick={()=>void load()} aria-label="Atualizar biblioteca"><RefreshCw size={18}/></button>
  </div>
  <div className="flex gap-2 flex-wrap">
   <button type="button" onClick={()=>setTab('catalog')} className={`px-4 py-2 rounded-xl text-xs font-bold ${tab==='catalog'?'bg-cyan-400 text-black':'bg-white/10 text-slate-200'}`}>Livros Digitais</button>
   <button type="button" onClick={()=>setTab('mine')} className={`px-4 py-2 rounded-xl text-xs font-bold ${tab==='mine'?'bg-cyan-400 text-black':'bg-white/10 text-slate-200'}`}>Minha Biblioteca</button>
  </div>
  {notice&&<p role="status" className="text-amber-200 text-xs">{notice}</p>}
  {loading?<p className="text-xs text-slate-400">Carregando biblioteca...</p>:tab==='catalog'?(
   books.length?<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">{books.map(b=><article key={b.id} className="border border-white/10 rounded-xl overflow-hidden bg-[#131722]">
    <div className="relative h-44 flex justify-center items-center bg-[#080d15]">
     {b.capa_url?<img src={b.capa_url} alt={`Capa do livro ${b.titulo}`} className="w-full h-full object-contain"/>:<BookOpen size={45} className="text-slate-500"/>}
     <span className="absolute bottom-3 left-3 text-amber-200 bg-black/85 border border-amber-400/30 rounded-full px-3 py-1 font-bold text-xs">Em Breve</span>
    </div>
    <div className="p-4 space-y-2"><h3 className="font-bold text-sm text-white">{b.titulo}</h3><p className="text-xs text-slate-400">{b.autor} · {b.instrumento}</p>
     <p className="text-xs text-slate-400 line-clamp-2">{b.descricao}</p>
     <button type="button" onClick={()=>setNotice('Item Indisponível')} className="w-full py-2 rounded-xl border border-white/20 bg-white/5 text-amber-200 text-xs font-bold">Item Indisponível</button>
    </div>
   </article>)}</div>:<p className="rounded-xl bg-white/5 p-5 text-sm text-slate-300">Os livros da Tutti aparecerão aqui com o selo “Em Breve” assim que forem cadastrados.</p>
  ):!user?(
   <div className="text-sm text-slate-300 border border-white/10 rounded-xl p-5"><LockKeyhole className="inline mr-2" size={18}/>Faça login na Tutti para consultar a sua biblioteca pessoal.</div>
  ):(
   <div className="rounded-xl border border-white/10 p-5 space-y-2">
    <ShieldCheck className="text-cyan-300" size={22}/>
    <p className="font-bold text-white">Minha Biblioteca · {access.length} livro(s) vinculado(s)</p>
    <p className="text-sm text-slate-400">As compras e os links de leitura/download só serão liberados após a homologação dos pagamentos e da entrega protegida.</p>
    {access.length>0&&<p className="text-xs text-amber-200">O módulo de acesso está em preparação. Nenhum link privado será disponibilizado antecipadamente.</p>}
   </div>
  )}
 </section>;
};
