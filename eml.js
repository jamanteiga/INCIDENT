// Lector de emails .eml (MIME): asunto, remitente, cuerpo y adjuntos. Sin dependencias.
const EML=(()=>{
 const bin=u8=>{let s='';for(let i=0;i<u8.length;i+=8192)s+=String.fromCharCode.apply(null,u8.subarray(i,i+8192));return s};
 const toBytes=s=>{const u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i)&255;return u};
 const dec=(u8,cs)=>{try{return new TextDecoder(cs||'utf-8').decode(u8)}catch{return new TextDecoder('utf-8').decode(u8)}};
 function mime(s){return String(s||'').replace(/=\?([^?]+)\?([bBqQ])\?([^?]*)\?=/g,(_,cs,e,t)=>{try{if(/b/i.test(e))return dec(toBytes(atob(t)),cs);t=t.replace(/_/g,' ');const by=[];for(let i=0;i<t.length;i++){if(t[i]==='='){by.push(parseInt(t.substr(i+1,2),16));i+=2}else by.push(t.charCodeAt(i))}return dec(Uint8Array.from(by),cs)}catch{return t}}).replace(/(\S)\s+(?=\S)/g,'$1 ')}
 function headers(h){const o={};h.replace(/\r?\n[ \t]+/g,' ').split(/\r?\n/).forEach(l=>{const i=l.indexOf(':');if(i>0){const k=l.slice(0,i).toLowerCase();if(!(k in o))o[k]=l.slice(i+1).trim()}});return o}
 function params(v){const p={type:(v||'').split(';')[0].trim().toLowerCase()};(v||'').split(';').slice(1).forEach(x=>{const i=x.indexOf('=');if(i>0){let k=x.slice(0,i).trim().toLowerCase(),val=x.slice(i+1).trim().replace(/^"|"$/g,'');if(k.endsWith('*')){k=k.slice(0,-1);const m=val.match(/^([^']*)'[^']*'(.*)$/);if(m){try{val=decodeURIComponent(m[2])}catch{val=m[2]}}}p[k]=val}});return p}
 function body(s,enc,cs){enc=(enc||'').toLowerCase();let u;
  if(enc==='base64'){try{u=toBytes(atob(s.replace(/[^A-Za-z0-9+/=]/g,'')))}catch{u=toBytes(s)}}
  else if(enc==='quoted-printable'){const t=s.replace(/=\r?\n/g,'');const by=[];for(let i=0;i<t.length;i++){if(t[i]==='='&&/^[0-9A-Fa-f]{2}$/.test(t.substr(i+1,2))){by.push(parseInt(t.substr(i+1,2),16));i+=2}else by.push(t.charCodeAt(i)&255)}u=Uint8Array.from(by)}
  else u=toBytes(s);return{u,txt:()=>dec(u,cs)}}
 function walk(raw,out){const m=raw.match(/\r?\n\r?\n/);const head=m?raw.slice(0,m.index):raw,bd=m?raw.slice(m.index+m[0].length):'';
  const h=headers(head),ct=params(h['content-type']||'text/plain'),cd=params(h['content-disposition']||'');
  if(ct.type.startsWith('multipart/')&&ct.boundary){const parts=bd.split('--'+ct.boundary);parts.slice(1).forEach(p=>{if(p.startsWith('--'))return;walk(p.replace(/^\r?\n/,''),out)});return}
  const name=mime(cd.filename||ct.name||'');const b=body(bd,h['content-transfer-encoding'],ct.charset);
  out.push({type:ct.type,name,disp:cd.type||'',b})}
 function html2txt(h){return h.replace(/<style[\s\S]*?<\/style>/gi,'').replace(/<br\s*\/?>|<\/p>|<\/div>|<\/tr>/gi,'\n').replace(/<[^>]+>/g,'').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\n{3,}/g,'\n\n').trim()}
 function parse(buf){
  const raw=bin(new Uint8Array(buf)),m=raw.match(/\r?\n\r?\n/),h=headers(m?raw.slice(0,m.index):raw),parts=[];walk(raw,parts);
  let txt=parts.find(p=>p.type==='text/plain'&&!p.name&&p.disp!=='attachment'),cuerpo=txt?txt.b.txt():'';
  if(!cuerpo){const ht=parts.find(p=>p.type==='text/html'&&!p.name);if(ht)cuerpo=html2txt(ht.b.txt())}
  const adj=parts.filter(p=>p.name&&!(p.type.startsWith('text/')&&p.disp==='inline'&&!p.name)).map(p=>new File([p.b.u],p.name,{type:p.type}));
  const f=mime(h.date||''),d=new Date(f);
  return{asunto:mime(h.subject||'').replace(/^((re|rv|fw|fwd|enc|reenv)\s*:\s*)+/i,'').trim()||'(sin asunto)',de:mime(h.from||''),para:mime(h.to||''),fecha:isNaN(d)?f:d.toISOString().slice(0,10),cuerpo:cuerpo.replace(/\r/g,'').trim().slice(0,4000),adjuntos:adj}}
 return{parse,mime};
})();
if(typeof module!=='undefined')module.exports=EML;
