import checkout from '../../lib/stripe/book-checkout-handler.js';
import webhook from '../../lib/stripe/book-webhook-handler.js';
export const config={api:{bodyParser:false}};
export default async function handler(req,res){
 const action=typeof req.query?.book_action==='string'?req.query.book_action:'';
 if(action==='webhook')return webhook(req,res);
 if(action==='checkout'){
  if(req.method==='POST'){
   try{
    if(!String(req.headers['content-type']||'').toLowerCase().startsWith('application/json'))throw Error('invalid_content_type');
    let size=0;const chunks=[];
    for await(const chunk of req){const b=Buffer.from(chunk);size+=b.length;if(size>16384)throw Error('too_large');chunks.push(b);}
    req.body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   }catch{return res.status(400).json({error:'invalid_body'});}
  }
  return checkout(req,res);
 }
 res.setHeader('Cache-Control','no-store');
 res.setHeader('Content-Type','application/json; charset=utf-8');
 return res.status(410).json({error:'individual_pdf_sales_closed',message:'A biblioteca exclusiva faz parte do Tutti Pro Vitalício.'});
}
