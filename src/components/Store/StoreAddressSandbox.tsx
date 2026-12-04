import React,{useEffect,useRef,useState} from 'react';
import {cleanCep,lookupCep} from '../../services/cepService';
import {supabase} from '../../lib/supabase';
type Address={destinatario:string;telefone:string;cep:string;logradouro:string;numero:string;complemento:string;bairro:string;cidade:string;uf:string};
const empty:Address={destinatario:'',telefone:'',cep:'',logradouro:'',numero:'',complemento:'',bairro:'',cidade:'',uf:''};
const specs:[keyof Address,string,boolean][]=[
 ['destinatario','Nome do destinatário',true],['telefone','Telefone',true],['cep','CEP de entrega',true],
 ['logradouro','Rua ou avenida',true],['numero','Número',true],['complemento','Complemento',false],
 ['bairro','Bairro',true],['cidade','Cidade',true],['uf','UF (ex.: RJ)',true]
];
export const StoreAddressSandbox:React.FC<{onPostalCode:(cep:string)=>void;onSavedAddress?:(id:string,cep:string)=>void;onDirty?:()=>void}>=({onPostalCode,onSavedAddress,onDirty})=>{
 const [value,setValue]=useState<Address>(empty);
 const [message,setMessage]=useState('');
 const [saving,setSaving]=useState(false);
 const [loadingCep,setLoadingCep]=useState(false);
 const [cepMessage,setCepMessage]=useState('');
 const requestRef=useRef(0);
 useEffect(()=>{
   const cep=cleanCep(value.cep);
   const current=++requestRef.current;
   if(cep.length!==8){setCepMessage('');setLoadingCep(false);return;}
   const controller=new AbortController();
   setLoadingCep(true);
   const handle=setTimeout(async()=>{
     try{
       const found=await lookupCep(cep,controller.signal);
       if(current!==requestRef.current)return;
       if(!found){setCepMessage('CEP não encontrado. Confira e preencha o endereço manualmente.');return;}
       setValue(v=>cleanCep(v.cep)===cep?{...v,
         logradouro:found.logradouro||v.logradouro,
         bairro:found.bairro||v.bairro,
         cidade:found.cidade,uf:found.uf
       }:v);
       setCepMessage('CEP consultado. Confirme os dados e informe o número.');
     }catch(e){
       if(current===requestRef.current&&!controller.signal.aborted)
         setCepMessage('Não foi possível consultar automaticamente. Informe o endereço manualmente.');
     }finally{if(current===requestRef.current)setLoadingCep(false);}
   },400);
   return()=>{clearTimeout(handle);controller.abort();};
 },[value.cep]);

 const save=async()=>{
  setMessage('');
  const cep=value.cep.replace(/\D/g,''),uf=value.uf.trim().toUpperCase(),phone=value.telefone.replace(/\D/g,'');
  if(!/^\d{8}$/.test(cep)||!/^\d{2}$/.test(phone.slice(0,2))||phone.length<10||phone.length>11||! /^[A-Z]{2}$/.test(uf)||
    specs.some(([key,,required])=>required&&!value[key].trim())){setMessage('Preencha todos os campos obrigatórios, incluindo CEP, telefone e UF válidos.');return}
  setSaving(true);
  try{
    const {data:{user},error:authError}=await supabase.auth.getUser();
    if(authError||!user){setMessage('Entre com uma conta do Supabase de testes para salvar o endereço.');return}
    const {data:inserted,error}=await supabase.from('loja_enderecos')
      .insert({...value,cep,uf,telefone:phone,user_id:user.id}).select('id').single();
    if(error||!inserted?.id)throw error||Error('address_not_saved');
    onPostalCode(cep);
    onSavedAddress?.(String(inserted.id),cep);
    setMessage('Endereço salvo no Supabase de testes. Ainda não existe pedido nem cobrança.');
  }catch(e){setMessage(e instanceof Error?e.message:'Não foi possível salvar o endereço.')}finally{setSaving(false)}
 };
 return <section className="rounded-xl border border-white/10 bg-[#151a26] p-4 space-y-3">
  <h3 className="text-base font-bold text-white">Endereço para entrega · teste</h3>
  <p className="text-xs text-slate-400">Os dados são armazenados somente no banco isolado de testes, mediante login. Não gera pedido.</p>
  {loadingCep&&<p role="status" className="text-xs text-cyan-300">Consultando CEP...</p>}
  {cepMessage&&<p role="status" className="text-xs text-slate-300">{cepMessage}</p>}
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{specs.map(([field,label,required])=><label key={field} className="text-xs text-slate-300">
    {label}{required?' *':''}
    <input value={value[field]} maxLength={field==='uf'?2:field==='cep'?9:180}
       onChange={e=>{onDirty?.();setValue(v=>({...v,[field]:e.target.value}));}}
       className="mt-1 w-full bg-[#0b0d14] border border-white/20 rounded-lg text-white px-3 py-2"
       placeholder={field==='cep'?'26115-490':field==='uf'?'RJ':undefined}/>
  </label>)}</div>
  <button type="button" disabled={saving} onClick={save} className="rounded-lg bg-cyan-500 text-black px-4 py-2 font-bold disabled:opacity-50">
    {saving?'Salvando...':'Salvar endereço de teste'}
  </button>
  {message&&<p role="status" className="text-sm text-amber-200">{message}</p>}
 </section>;
};