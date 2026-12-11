import React,{useCallback,useEffect,useState} from 'react';
import {useAuth} from '../../context/AuthContext';
import {BookOpen,LibraryBig,LockKeyhole,RefreshCw,ShieldCheck,BookMarked,Download,Search,BookCheck} from 'lucide-react';
import {listOwnedDigitalBooks,listPublicDigitalBooks,bookTestCheckoutEnabled,bookLiveCheckoutEnabled,startBookCheckout,type DigitalBook} from '../../services/digitalLibraryService';
import {DigitalBookReader} from './DigitalBookReader';

const SAMPLE_LAYOUTS=[
 {title:'Método de Saxofone',tag:'Saxofone',level:'Iniciante',color:'from-cyan-900 via-slate-800 to-slate-950'},
 {title:'Harmonia para Teclado',tag:'Teclado',level:'Intermediário',color:'from-indigo-900 via-slate-800 to-slate-950'},
 {title:'Fundamentos da Música',tag:'Teoria Musical',level:'Todos os níveis',color:'from-amber-900 via-slate-800 to-slate-950'}
] as const;

// Amostras apenas visuais: não representam títulos, produtos ou PDFs cadastrados.
export const DigitalLibraryShowcase:React.FC=()=>{
 const {user}=useAuth();
 const [tab,setTab]=useState<'catalog'|'mine'>('catalog');
 const [books,setBooks]=useState<DigitalBook[]>([]);
 const [owned,setOwned]=useState<DigitalBook[]>([]);
 const [reader,setReader]=useState<DigitalBook|null>(null);
 const [notice,setNotice]=useState('');
 const [query,setQuery]=useState('');
 const [loading,setLoading]=useState(true);
 const [buying,setBuying]=useState(false);
 const purchase=async(book:DigitalBook)=>{
  if(buying)return;
  if(!user){setNotice('Entre na sua conta para continuar a compra.');return;}
  setBuying(true);setNotice('');
  try{await startBookCheckout(book);}catch(e){setNotice(e instanceof Error?e.message:'Checkout indisponível.');}finally{setBuying(false);}
 };
 const load=useCallback(async()=>{
  setLoading(true);setNotice('');
  try{
   const catalog=await listPublicDigitalBooks();setBooks(catalog);
   if(user){setOwned(await listOwnedDigitalBooks(user.id));}else setOwned([]);
  }catch(e){setNotice(e instanceof Error?e.message:'Não foi possível carregar a biblioteca.');}
  finally{setLoading(false);}
 },[user?.id]);
 useEffect(()=>{void load();},[load]);
 const visible=(tab==='catalog'?books:owned).filter(b=>[b.titulo,b.autor,b.instrumento].some(v=>v.toLowerCase().includes(query.trim().toLowerCase())));
 return <section className="space-y-5 border border-cyan-500/20 bg-[#0c111b] rounded-3xl p-5 sm:p-7">
  <div className="flex justify-between items-center flex-wrap gap-3">
   <div><p className="text-xs text-cyan-300 font-bold tracking-widest uppercase">Coleção de estudos</p>
    <h2 className="font-syne font-black text-2xl text-white flex items-center gap-2"><LibraryBig className="text-cyan-300"/> Tutti Biblioteca Digital</h2>
    <p className="text-xs text-slate-400">Livros em PDF · Leitura online · Downloads seguros</p>
   </div>
   <button type="button" className="border border-white/15 p-2 rounded-xl text-slate-300 hover:text-white" onClick={()=>void load()} aria-label="Atualizar biblioteca"><RefreshCw size={18}/></button>
  </div>
  <div className="flex flex-wrap gap-2">
   <button type="button" onClick={()=>{setTab('catalog');setQuery('');}} className={`px-4 py-2 rounded-xl text-xs font-bold ${tab==='catalog'?'bg-cyan-400 text-black':'bg-white/10 text-slate-200'}`}><BookOpen size={15} className="inline mr-2"/>Livros Digitais</button>
   <button type="button" onClick={()=>{setTab('mine');setQuery('');}} className={`px-4 py-2 rounded-xl text-xs font-bold ${tab==='mine'?'bg-cyan-400 text-black':'bg-white/10 text-slate-200'}`}><BookMarked size={15} className="inline mr-2"/>Minha Biblioteca ({owned.length})</button>
  </div>
  <div className="flex items-center gap-2 rounded-xl bg-[#171d2a] border border-white/10 px-3 py-2">
   <Search size={16} className="text-slate-500"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Pesquisar título, autor ou instrumento" className="bg-transparent text-sm text-white placeholder:text-slate-500 outline-none flex-1 min-w-0"/>
  </div>
  {notice&&<p role="alert" className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 text-amber-200 text-xs">{notice}</p>}
  {tab==='mine'&&!user?<p className="text-sm text-slate-300 border border-white/10 rounded-xl p-5"><LockKeyhole size={18} className="inline mr-2"/>Faça login na Tutti para consultar os livros adquiridos.</p>:
   loading?<p className="text-xs text-slate-400">Carregando biblioteca...</p>:
   visible.length>0?<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">{visible.map(b=><article key={b.id} className="border border-white/10 rounded-xl overflow-hidden bg-[#131722]">
    <div className="relative h-52 flex justify-center items-center bg-[#080d15]">
     {b.capa_url?<img src={b.capa_url} alt={`Capa do livro ${b.titulo}`} className="w-full h-full object-contain"/>:<BookOpen size={45} className="text-slate-500"/>}
     <span className={`absolute bottom-3 left-3 rounded-full px-3 py-1 font-bold text-xs border ${tab==='mine'?'text-cyan-200 bg-cyan-900/80 border-cyan-500/40':'text-amber-200 bg-black/85 border-amber-400/30'}`}>{tab==='mine'?'Na sua biblioteca':bookLiveCheckoutEnabled(b)?'Disponível':bookTestCheckoutEnabled(b.id)?'Homologação · sem cobrança real':'Em Breve'}</span>
    </div>
    <div className="p-4 space-y-2"><h3 className="font-bold text-sm text-white">{b.titulo}</h3><p className="text-xs text-slate-400">{b.autor} · {b.instrumento} · {b.nivel}</p>
     <p className="text-xs text-slate-400 line-clamp-2">{b.descricao}</p>
     {tab==='mine'?<button type="button" onClick={()=>setReader(b)} className="w-full py-2.5 rounded-xl bg-cyan-400 text-black text-xs font-bold"><BookCheck size={15} className="inline mr-1"/> Ler / Baixar PDF</button>:
      (bookLiveCheckoutEnabled(b)||bookTestCheckoutEnabled(b.id))?<button type="button" disabled={buying} onClick={()=>void purchase(b)} className="w-full py-2.5 rounded-xl bg-cyan-400 text-black text-xs font-bold disabled:opacity-50">{buying?'Abrindo checkout...':bookLiveCheckoutEnabled(b)?'Comprar · R$ 29,90':'Testar compra · R$ 29,90'}</button>:
      <button type="button" onClick={()=>setNotice('Item Indisponível — lançamento em preparação.')} className="w-full py-2.5 rounded-xl border border-white/20 bg-white/5 text-amber-200 text-xs font-bold">Em Breve · Item Indisponível</button>}
    </div>
   </article>)}</div>:tab==='catalog' && !query.trim()?<div className="space-y-3">
    <p className="text-xs text-amber-200 border border-amber-500/20 rounded-lg p-3">Demonstração visual da futura coleção. Estes exemplos não são livros cadastrados, não possuem PDFs e não podem ser comprados.</p>
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">{SAMPLE_LAYOUTS.map(sample=><article key={sample.title} className="border border-white/10 rounded-2xl overflow-hidden bg-[#131722]">
      <div className={`h-56 relative flex flex-col items-center justify-between text-center p-5 bg-gradient-to-br ${sample.color}`}>
        <span className="text-white/70 text-[10px] font-black tracking-[0.25em]">TUTTI · CONCEITO</span>
        <BookOpen size={46} className="text-white/80"/>
        <h3 className="text-white font-syne font-black text-base">{sample.title}</h3>
        <span className="absolute bottom-2 right-2 rounded-full border border-white/30 bg-black/50 px-2 py-1 text-[10px] text-white">Exemplo visual</span>
      </div>
      <div className="p-4 space-y-2">
        <p className="text-white font-bold text-sm">{sample.title}</p>
        <p className="text-xs text-slate-400">{sample.tag} · {sample.level}</p>
        <p className="text-xs text-slate-400">Material em planejamento · Preço a definir</p>
        <button type="button" onClick={()=>setNotice('Item Indisponível — exemplo de layout sem produto cadastrado.')} className="w-full py-2.5 rounded-xl border border-white/20 bg-white/5 text-amber-200 text-xs font-bold">Em Breve · Item Indisponível</button>
      </div>
    </article>)}</div>
   </div>:<div className="rounded-xl bg-white/5 p-6 text-sm text-slate-300 space-y-2">
    <ShieldCheck className="text-cyan-300" size={25}/>
    <p className="font-semibold">{tab==='mine'?'Você ainda não possui livros liberados na sua conta.':'Os primeiros livros da Tutti aparecerão aqui quando suas capas estiverem prontas.'}</p>
    <p className="text-xs text-slate-400">{tab==='mine'?'Os downloads serão disponibilizados somente após uma compra confirmada ou concessão autorizada.':'Enquanto estão em preparação, os livros são exibidos como Em Breve, sem pagamentos.'}</p>
   </div>}
  <div className="flex items-center gap-2 text-xs text-slate-400 border-t border-white/10 pt-3"><Download size={15}/> Os links de livros adquiridos são privados e temporários; você pode solicitar um novo download quando precisar.</div>
  {reader&&<DigitalBookReader book={reader} onClose={()=>setReader(null)}/>}
 </section>;
};
