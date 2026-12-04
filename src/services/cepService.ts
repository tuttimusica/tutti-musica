/** Consulta opcional ao ViaCEP. O endereço sempre precisa ser confirmado pelo comprador. */
export type CepResult={cep:string;logradouro:string;bairro:string;cidade:string;uf:string};
export function cleanCep(raw:string):string {return raw.replace(/\D/g,'');}
export function parseCepResponse(raw:unknown):CepResult|null {
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
 const x=raw as Record<string,unknown>;
 if(x.erro===true||x.erro==='true')return null;
 const cep=cleanCep(String(x.cep??'')),uf=String(x.uf??'').trim().toUpperCase();
 if(!/^\d{8}$/.test(cep)||!/^[A-Z]{2}$/.test(uf)||typeof x.localidade!=='string'||!x.localidade.trim())return null;
 return {cep,logradouro:String(x.logradouro??'').trim(),bairro:String(x.bairro??'').trim(),cidade:x.localidade.trim(),uf};
}
export async function lookupCep(cepRaw:string,signal?:AbortSignal):Promise<CepResult|null>{
 const cep=cleanCep(cepRaw);
 if(!/^\d{8}$/.test(cep))return null;
 const response=await fetch(`https://viacep.com.br/ws/${cep}/json/`,{headers:{Accept:'application/json'},signal});
 if(!response.ok)throw Error('cep_service_unavailable');
 return parseCepResponse(await response.json());
}
