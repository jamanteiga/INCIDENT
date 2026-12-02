// Lectura de tablas para importación masiva: CSV/TSV y XLSX (sin librerías).
const IMP=(()=>{
 const nk=s=>String(s??'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
 const dec=s=>s.replace(/&#x([0-9a-f]+);/gi,(_,h)=>String.fromCodePoint(parseInt(h,16))).replace(/&#(\d+);/g,(_,d)=>String.fromCodePoint(+d)).replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&');

 function text(buf){let u=new Uint8Array(buf);if(u[0]===0xEF&&u[1]===0xBB&&u[2]===0xBF)u=u.slice(3);
  try{return new TextDecoder('utf-8',{fatal:true}).decode(u)}catch{return new TextDecoder('windows-1252').decode(u)}}

 function csv(t){
  const first=t.split(/\r?\n/,1)[0];let q=false,c={';':0,',':0,'\t':0};
  for(const ch of first){if(ch==='"')q=!q;else if(!q&&ch in c)c[ch]++}
  const d=Object.entries(c).sort((a,b)=>b[1]-a[1])[0][1]?Object.entries(c).sort((a,b)=>b[1]-a[1])[0][0]:',';
  const rows=[];let r=[],f='',inq=false;
  for(let i=0;i<t.length;i++){const ch=t[i];
   if(inq){if(ch==='"'){if(t[i+1]==='"'){f+='"';i++}else inq=false}else f+=ch}
   else if(ch==='"'&&f==='')inq=true;
   else if(ch===d){r.push(f);f=''}
   else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&t[i+1]==='\n')i++;r.push(f);f='';rows.push(r);r=[]}
   else f+=ch}
  if(f!==''||r.length){r.push(f);rows.push(r)}
  return rows.filter(x=>x.some(v=>String(v).trim()!==''))}

 // ---- zip (solo lectura) ----
 async function unzip(buf){
  const u=new Uint8Array(buf),v=new DataView(buf);let e=-1;
  for(let i=u.length-22;i>=Math.max(0,u.length-70000);i--)if(v.getUint32(i,true)===0x06054b50){e=i;break}
  if(e<0)throw new Error('El archivo no es un .xlsx válido');
  const n=v.getUint16(e+10,true);let p=v.getUint32(e+16,true);const files={},td=new TextDecoder();
  for(let k=0;k<n;k++){
   if(v.getUint32(p,true)!==0x02014b50)break;
   const m=v.getUint16(p+10,true),cs=v.getUint32(p+20,true),nl=v.getUint16(p+28,true),xl=v.getUint16(p+30,true),cl=v.getUint16(p+32,true),lo=v.getUint32(p+42,true);
   const name=td.decode(u.subarray(p+46,p+46+nl));p+=46+nl+xl+cl;
   const lnl=v.getUint16(lo+26,true),lxl=v.getUint16(lo+28,true),st=lo+30+lnl+lxl,raw=u.subarray(st,st+cs);
   files[name]={m,raw}}
  return{files,async get(name){const f=files[name];if(!f)return null;
   if(f.m===0)return td.decode(f.raw);
   if(f.m!==8)throw new Error('Compresión no soportada en el .xlsx');
   if(typeof DecompressionStream==='undefined')throw new Error('Este navegador no puede leer .xlsx: guarda el archivo como CSV');
   return td.decode(await new Response(new Blob([f.raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())}}}

 const colIdx=ref=>{let n=0;for(const ch of ref.replace(/\d+/g,''))n=n*26+ch.charCodeAt(0)-64;return n-1};
 async function xlsx(buf){
  const z=await unzip(buf);let sst=[];
  const ss=await z.get('xl/sharedStrings.xml');
  if(ss)sst=[...ss.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map(m=>dec([...m[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g,'').matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(x=>x[1]).join('')));
  let path='xl/worksheets/sheet1.xml';
  const wb=await z.get('xl/workbook.xml'),rl=await z.get('xl/_rels/workbook.xml.rels');
  if(wb&&rl){const rid=(wb.match(/<sheet\b[^>]*\br:id="([^"]+)"/)||[])[1];
   if(rid)for(const m of rl.matchAll(/<Relationship\b[^>]*>/g)){const t=m[0];if(new RegExp('Id="'+rid+'"').test(t)){const tg=(t.match(/Target="([^"]+)"/)||[])[1];if(tg)path=tg.startsWith('/')?tg.slice(1):'xl/'+tg}}}
  const sh=await z.get(path);if(!sh)throw new Error('No se encontró la hoja de datos en el .xlsx');
  const rows=[];
  for(const rm of sh.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)){
   const body=rm[2];if(!body)continue;const row=[];const rr=(rm[1].match(/\br="(\d+)"/)||[])[1];let ri=rr?+rr-1:rows.length,ci=0;
   for(const cm of body.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){
    const at=cm[1],ref=(at.match(/\br="([A-Z]+\d+)"/)||[])[1],t=(at.match(/\bt="(\w+)"/)||[])[1],inner=cm[2]||'';
    const k=ref?colIdx(ref):ci;ci=k+1;let val='';
    if(t==='s'){val=sst[+(inner.match(/<v>([\s\S]*?)<\/v>/)||[])[1]]??''}
    else if(t==='inlineStr')val=dec([...inner.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(x=>x[1]).join(''));
    else if(t==='b')val=(inner.match(/<v>(\d)<\/v>/)||[])[1]==='1'?'Sí':'No';
    else{const x=(inner.match(/<v>([\s\S]*?)<\/v>/)||[])[1];val=x==null?'':dec(x)}
    row[k]=val}
   for(let j=0;j<row.length;j++)if(row[j]==null)row[j]='';
   rows[ri]=row}
  return rows.map(r=>r||[]).filter(r=>r.some(v=>String(v).trim()!==''))}

 async function read(file){
  const buf=await file.arrayBuffer();
  if(/\.xlsx$/i.test(file.name))return xlsx(buf);
  if(/\.xls$/i.test(file.name))throw new Error('Formato .xls antiguo: guárdalo como .xlsx o CSV');
  return csv(text(buf))}

 // ---- columnas y valores ----
 const MAPA={codigo:['codigo','cod','n','num','numero','id','referencia','ref'],
  titulo:['titulo','asunto','incidencia','resumen','nombre','title','descripcion corta'],
  descripcion:['descripcion','detalle','detalles','observaciones','description'],
  categoria:['categoria','tipo','clase'],severidad:['severidad','prioridad','criticidad'],estado:['estado','status','situacion'],
  ubicacion:['equipo','ubicacion','equipo ubicacion','maquina','instalacion','zona'],
  asignado:['responsable','asignado','asignado a','resp'],reportado:['reportado','reportado por','solicitante','comunicado por','abierta por'],
  tags:['etiquetas','tags','palabras clave'],creada:['creada','fecha','fecha creacion','fecha alta','alta','apertura','fecha apertura','fecha de creacion'],
  limite:['limite','fecha limite','vencimiento','fecha vencimiento','plazo'],cerrada:['cerrada','fecha cierre','cierre','fecha de cierre'],
  causa:['causa raiz','causa'],horas:['horas','horas dedicadas'],coste:['coste','coste materiales','materiales','otros costes','coste otros']};
 function cabeceras(h,extras){const map={},ign=[],ext={},usados=new Set();
  h.forEach((x,i)=>{const k=nk(x);if(!k)return;
   const ex=extras.find(e=>nk(e)===k);if(ex){ext[ex]=i;return}
   const f=Object.keys(MAPA).find(f=>!(f in map)&&MAPA[f].includes(k));
   if(f){map[f]=i;usados.add(i)}else ign.push(String(x))});
  return{map,ext,ign}}

 const pad=n=>String(n).padStart(2,'0');
 function fecha(v){v=String(v??'').trim();if(!v)return'';
  if(/^\d{4,5}(\.\d+)?$/.test(v)&&+v>20000&&+v<80000)return new Date(Date.UTC(1899,11,30)+Math.floor(+v)*864e5).toISOString().slice(0,10);
  let m=v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);if(m)return`${m[1]}-${pad(m[2])}-${pad(m[3])}`;
  m=v.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/);if(m){const y=m[3].length===2?'20'+m[3]:m[3];return`${y}-${pad(m[2])}-${pad(m[1])}`}
  return''}
 const opcion=(v,list)=>{const k=nk(v);return list.find(x=>nk(x)===k)||''};
 const num=v=>{const n=parseFloat(String(v??'').replace(/\s/g,'').replace(',','.'));return isFinite(n)?n:''};

 return{nk,read,csv,xlsx,text,cabeceras,fecha,opcion,num,MAPA};
})();
if(typeof globalThis!=='undefined')globalThis.IMP=IMP;
