import {supabase} from '../lib/supabase';

export type DigitalBook = {
 id:string;titulo:string;autor:string;descricao:string;instrumento:string;nivel:string;
 preco:number;capa_url:string|null;status:string;ordem?:number;
};
export type DigitalBookAccess={livro_id:string;situacao:string;criado_em:string};
export type DigitalBookFile={livro_id:string;versao:number;storage_path:string;storage_bucket:string};

const ALLOWED_LIBRARY_PROJECTS = ['viwxalwpvuvgcyxsdjbi','vscuqfoyrycfzthexvjy'];
export function isDigitalLibraryStaging():boolean {
 return ALLOWED_LIBRARY_PROJECTS.includes(new URL(import.meta.env.VITE_SUPABASE_URL).hostname.split('.')[0]);
}
export async function listPublicDigitalBooks():Promise<DigitalBook[]>{
 const {data,error}=await supabase.from('livros_digitais').select('id,titulo,autor,descricao,instrumento,nivel,preco,capa_url,status,ordem')
  .in('status',['em_breve','disponivel']).order('ordem').order('criado_em',{ascending:false});
 if(error)throw error;
 return (data||[]) as DigitalBook[];
}
export async function listOwnedDigitalBooks(userId:string):Promise<DigitalBook[]>{
 // The backend's RLS policy only allows rows for auth.uid(), never arbitrary account IDs.
 const {data:accesses,error}=await supabase.from('livros_acessos').select('livro_id').eq('user_id',userId).eq('situacao','ativo');
 if(error)throw error;
 const ids=(accesses||[]).map(x=>x.livro_id);
 if(!ids.length)return [];
 const {data:books,error:booksError}=await supabase.from('livros_digitais')
  .select('id,titulo,autor,descricao,instrumento,nivel,preco,capa_url,status,ordem').in('id',ids);
 if(booksError)throw booksError;
 return (books||[]) as DigitalBook[];
}
export async function getBookSignedUrl(bookId:string,download=false):Promise<string>{
 if(!isDigitalLibraryStaging())throw new Error('Entrega de PDFs ainda não habilitada neste ambiente.');
 const {data:auth}=await supabase.auth.getUser();
 if(!auth.user)throw new Error('Entre na sua conta para acessar o livro.');
 const {data:access,error:accessError}=await supabase.from('livros_acessos')
  .select('livro_id').eq('livro_id',bookId).eq('user_id',auth.user.id).eq('situacao','ativo').maybeSingle();
 if(accessError||!access)throw new Error('Você não possui acesso ativo a este livro.');
 const {data:files,error}=await supabase.from('livros_arquivos')
  .select('storage_path,storage_bucket,versao').eq('livro_id',bookId).order('versao',{ascending:false}).limit(1);
 if(error||!files?.length)throw new Error('O arquivo PDF não está disponível.');
 const file=files[0] as DigitalBookFile;
 const legacyV4 = bookId==='b3f2631c-6ac8-42f5-a014-4ae01a090442' && file.versao===4 && file.storage_path==='Tutti_Metodo_de_Saxofone_V4_Alto_Contraste.pdf';
 if(file.storage_bucket!=='tutti-livros'||(!legacyV4 && !file.storage_path.startsWith(`livros/${bookId}/`)))
  throw new Error('Caminho privado inválido.');
 const {data:signed,error:signedError}=await supabase.storage.from('tutti-livros')
  .createSignedUrl(file.storage_path,60,download?{download:`tutti-livro-${bookId}.pdf`}:undefined);
 if(signedError||!signed?.signedUrl)throw new Error('Não foi possível gerar o acesso temporário ao PDF.');
 return signed.signedUrl;
}
export async function getSavedBookPage(bookId:string,userId:string):Promise<number>{
 const {data}=await supabase.from('livros_progresso').select('pagina')
  .eq('livro_id',bookId).eq('user_id',userId).maybeSingle();
 return Math.max(1,Number(data?.pagina)||1);
}
export async function saveBookPage(bookId:string,userId:string,page:number):Promise<void>{
 if(!Number.isSafeInteger(page)||page<1||page>100000)throw new Error('Página inválida.');
 const {error}=await supabase.from('livros_progresso').upsert({
  livro_id:bookId,user_id:userId,pagina:page,atualizado_em:new Date().toISOString()
 },{onConflict:'user_id,livro_id'});
 if(error)throw error;
}

 // This flag is only a UI affordance; the API independently enforces preview and test keys.
export function bookTestCheckoutEnabled(bookId:string):boolean {
 return import.meta.env.VITE_TUTTI_BOOK_TEST_CHECKOUT==='true' &&
  import.meta.env.VITE_SUPABASE_URL==='https://vscuqfoyrycfzthexvjy.supabase.co' &&
  bookId===import.meta.env.VITE_TUTTI_BOOK_TEST_BOOK_ID;
}
export function bookLiveCheckoutEnabled(book:DigitalBook):boolean {
 return import.meta.env.VITE_TUTTI_BOOK_LIVE_CHECKOUT_ENABLED==='true' &&
 import.meta.env.VITE_SUPABASE_URL==='https://viwxalwpvuvgcyxsdjbi.supabase.co' &&
 book.id==='b3f2631c-6ac8-42f5-a014-4ae01a090442' && book.status==='disponivel' && Number(book.preco)===29.9;
}
export async function startBookCheckout(book:DigitalBook):Promise<void>{
 const bookId=book.id;
 if(!bookLiveCheckoutEnabled(book)&&!bookTestCheckoutEnabled(bookId))throw new Error('Compra indisponível neste ambiente.');
 const {data:{session},error}=await supabase.auth.getSession();
 if(error||!session?.access_token)throw new Error('Entre na sua conta para continuar.');
 const response=await fetch('/api/stripe/create-book-checkout',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify({bookId})});
 const result=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(result.error==='already_owned'?'Este livro já está na sua biblioteca.':result.error==='order_reconciliation_required'?'Existe um pedido pendente. Aguarde a conferência financeira ou contate o suporte antes de tentar pagar novamente.':'Não foi possível iniciar o checkout.');
 if(typeof result.url!=='string')throw new Error('Checkout indisponível.');
 const target=new URL(result.url);
 if(target.protocol!=='https:'||target.hostname!=='checkout.stripe.com')throw new Error('Endereço de pagamento inválido.');
 window.location.assign(target.href);
}

// Compatibility for existing test callers only.
export async function startBookTestCheckout(bookId:string):Promise<void>{
 if(!bookTestCheckoutEnabled(bookId))throw new Error('Homologação indisponível.');
 return startBookCheckout({id:bookId} as DigitalBook);
}
