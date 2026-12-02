// ================= almacenamiento =================
let db;
const open=()=>new Promise((res,rej)=>{const r=indexedDB.open('incidencias',2);r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains('inc'))d.createObjectStore('inc',{keyPath:'id',autoIncrement:true});if(!d.objectStoreNames.contains('meta'))d.createObjectStore('meta')};r.onsuccess=()=>{db=r.result;res()};r.onerror=()=>rej(r.error)});
const tx=(m,f,st='inc')=>new Promise((res,rej)=>{const t=db.transaction(st,m);const o=f(t.objectStore(st));t.oncomplete=()=>res(o&&o.result);t.onerror=()=>rej(t.error)});
const all=()=>tx('readonly',s=>s.getAll()),put=x=>tx('readwrite',s=>s.put(x)),del=id=>tx('readwrite',s=>s.delete(id)),clr=()=>tx('readwrite',s=>s.clear());
const metaGet=k=>tx('readonly',s=>s.get(k),'meta'),metaPut=(k,v)=>tx('readwrite',s=>s.put(v,k),'meta'),metaDel=k=>tx('readwrite',s=>s.delete(k),'meta');
const getDir=()=>metaGet('dir'),setDir=h=>h?metaPut('dir',h):metaDel('dir');
const DEF={categorias:['Calidad','Seguridad','Equipos','Proceso','Otro'],severidades:['Baja','Media','Alta','Crítica'],estados:['Abierta','En análisis','En resolución','Verificación','Cerrada'],
 avisoDias:2,backupDias:14,tema:'win11',sla:{Baja:30,Media:15,Alta:7,Crítica:2},campos:[],plantillas:[],tarifa:40,empresa:'',firma:'',logo:'',planos:[],lock:null,informe:{freq:'',dest:'',srv:false},miNombre:''};
const SHARED=['categorias','severidades','estados','sla','campos','plantillas','tarifa','empresa','firma','logo','planos','informe'];
let CFG=Object.assign({},DEF,JSON.parse(localStorage.getItem('inc_cfg')||'{}'));
CFG.informe=Object.assign({freq:'',dest:'',srv:false},CFG.informe);
const saveCfg=()=>localStorage.setItem('inc_cfg',JSON.stringify(CFG));
const CLOSED=()=>CFG.estados[CFG.estados.length-1];
const TIPOS=['Contención','Correctiva','Preventiva','Verificación'];
const SEIS_M=['Mano de obra','Método','Máquina','Material','Medio ambiente','Medición'];
// ================= utilidades =================
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const today=()=>new Date().toISOString().slice(0,10);
const addDays=n=>new Date(Date.now()+n*864e5).toISOString().slice(0,10);
const fmt=d=>d?new Date(d).toLocaleDateString('es-ES'):'—';
const days=(a,b)=>Math.round((new Date(b)-new Date(a))/864e5);
const uid=()=>Math.random().toString(36).slice(2,9);
const uuid=()=>crypto.randomUUID?crypto.randomUUID():'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==='x'?r:(r&3|8)).toString(16)});
const isOpen=i=>i.estado!==CLOSED();
const isLate=i=>isOpen(i)&&i.limite&&i.limite<today();
const accLate=(i,a)=>isOpen(i)&&!a.hecha&&a.limite&&a.limite<today();
const code=i=>'INC-'+String(i.num).padStart(4,'0');
const coste=i=>(+i.horas||0)*(+CFG.tarifa||0)+(+i.coste||0);
const eur=n=>(+n||0).toLocaleString('es-ES',{maximumFractionDigits:0})+' €';
const userName=()=>SYNC.user()?.nombre||SYNC.user()?.email||'';
const canEdit=()=>!SYNC.on()||SYNC.canEdit();
const toast=t=>{const e=document.createElement('div');e.className='toast';e.textContent=t;document.body.appendChild(e);setTimeout(()=>e.remove(),2600)};
const dl=(b,n)=>{const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=n;document.body.appendChild(a);a.click();a.remove()};
const readURL=f=>new Promise(r=>{const x=new FileReader();x.onload=()=>r(x.result);x.readAsDataURL(f)});
const toData=async s=>{if(!s||s.startsWith('data:'))return s;const u=await SYNC.mediaSrc(s);if(u.startsWith('data:'))return u;return readURL(await(await fetch(u)).blob())};
const shrink=(f,max=1280,q=.75)=>new Promise(r=>{const im=new Image();im.onload=()=>{const s=Math.min(1,max/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=im.width*s;c.height=im.height*s;c.getContext('2d').drawImage(im,0,0,c.width,c.height);r(c.toDataURL('image/jpeg',q))};im.src=URL.createObjectURL(f)});
let EQDOCS=[],DATA=[],view='lista',eqSel='',planoSel='',filt={q:'',estado:'',cat:'',abiertas:true,desde:'',hasta:'',modo:'lista',resp:'',venc:'',mis:false,vista:''};
function norm(i){
 i.acciones=i.acciones||[];i.tags=i.tags||[];i.extra=i.extra||{};i.adjuntos=i.adjuntos||[];i.fotos=i.fotos||[];i.log=i.log||[];i.coms=i.coms||[];i.porques=i.porques||['','','','',''];i.ishikawa=i.ishikawa||{};
 [['correctiva','Correctiva'],['preventiva','Preventiva'],['verificacion','Verificación']].forEach(([k,t])=>{if(i[k]){i.acciones.push({id:uid(),texto:i[k],tipo:t,resp:'',limite:'',hecha:false})}delete i[k]});
 return i}
async function loadDocs(){try{if(SYNC.on()){EQDOCS=await SYNC.docsPull();await metaPut('eqdocs',EQDOCS)}else EQDOCS=(await metaGet('eqdocs'))||[]}catch{EQDOCS=(await metaGet('eqdocs'))||[]}}
async function load(){await loadDocs();const raw=await all();DATA=raw.map(norm).sort((a,b)=>b.num-a.num);for(const i of DATA)if(!i.sid){i.sid=uuid();await put(i)}}
const TEMAS={auto:'Automático (según el sistema)',win11:'Windows 11',claro:'Claro',grisclaro:'Gris claro',grisoscuro:'Gris oscuro',oscuro:'Oscuro'};
const TCOL={win11:'#f3f3f3',claro:'#ffffff',grisclaro:'#e9eaec',grisoscuro:'#3b3f45',oscuro:'#202020'};
const temaCfg=()=>TEMAS[CFG.tema]?CFG.tema:'win11';
function applyTheme(){let t=temaCfg();if(t==='auto')t=matchMedia('(prefers-color-scheme: light)').matches?'win11':'oscuro';document.documentElement.dataset.theme=t;$('#tc').content=TCOL[t];
 const sl=$('#tema');if(sl){if(!sl.options.length)sl.innerHTML=Object.entries(TEMAS).map(([k,v])=>`<option value="${k}">${v}</option>`).join('');sl.value=temaCfg()}}
// ---- riesgo ----
const NIVELES=[[4,'Bajo','#16a34a'],[9,'Medio','#ca8a04'],[16,'Alto','#ea580c'],[25,'Crítico','#dc2626']];
const score=i=>(i.prob||0)*(i.grav||0);
const nivel=s=>s?NIVELES.find(r=>s<=r[0]):['','Sin evaluar','#64748b'];
const sevDeNivel=s=>{if(!s)return null;const k=NIVELES.findIndex(r=>s<=r[0]);return CFG.severidades[Math.round(k/3*(CFG.severidades.length-1))]};
// ---- hash encadenado (integridad del seguimiento) ----
const sha=async s=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(b=>b.toString(16).padStart(2,'0')).join('');
async function seal(inc){let prev='';for(const e of inc.log){if(!e.h)e.h=await sha(prev+'|'+e.f+'|'+e.t+'|'+(e.u||''));prev=e.h}}
async function verify(inc){let prev='';for(let k=0;k<inc.log.length;k++){const e=inc.log[k];if(!e.h)return{ok:false,k};if(e.h!==await sha(prev+'|'+e.f+'|'+e.t+'|'+(e.u||'')))return{ok:false,k};prev=e.h}return{ok:true}}
const note=(inc,t)=>inc.log.push({f:new Date().toLocaleString('es-ES'),t,u:userName()});
// ---- guardado central ----
async function saveInc(inc){await seal(inc);if(SYNC.on())inc.pend=true;inc.id=await put(inc)??inc.id;
 if(SYNC.on())SYNC.push(inc).then(async()=>{await load();if($('#ov').hidden)render()}).catch(()=>{});return inc}
async function mover(inc,estado){
 if(estado===inc.estado)return;
 if(estado===CLOSED()&&inc.acciones.some(a=>!a.hecha)&&!confirm('Hay acciones sin completar. ¿Cerrar igualmente?'))return;
 note(inc,'Estado: '+inc.estado+' → '+estado);inc.estado=estado;inc.cerrada=estado===CLOSED()?(inc.cerrada||today()):null;
 await saveInc(inc);await load();render()}
// ---- similares (lecciones aprendidas) ----
const STOP=new Set('de la el en y a los las del un una por con para que se es al lo su sus como mas pero sin sobre este esta esto entre ha han fue ser hay muy ya o u e le les mi me nos'.split(' '));
const tok=s=>(String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').match(/[a-z0-9]{3,}/g)||[]).filter(w=>!STOP.has(w)).map(w=>w.replace(/(.{4,})es$/,'$1').replace(/s$/,''));
const docText=i=>[i.titulo,i.titulo,i.descripcion,i.categoria,i.ubicacion,(i.tags||[]).join(' '),i.causa].join(' ');
function similares(d,n=3){
 const docs=DATA.filter(i=>i.id!==d.id).map(i=>({i,t:tok(docText(i))})),q=tok(docText(d));if(!docs.length||!q.length)return[];
 const df={};docs.forEach(x=>new Set(x.t).forEach(w=>df[w]=(df[w]||0)+1));const N=docs.length,idf=w=>Math.log(1+N/(1+(df[w]||0)));
 const vec=t=>{const m={};t.forEach(w=>m[w]=(m[w]||0)+1);for(const w in m)m[w]*=idf(w);return m},nr=v=>Math.sqrt(Object.values(v).reduce((s,x)=>s+x*x,0))||1,qv=vec(q),qn=nr(qv);
 return docs.map(x=>{const v=vec(x.t);let dot=0;for(const w in qv)if(v[w])dot+=qv[w]*v[w];return{i:x.i,s:dot/(qn*nr(v))}}).filter(x=>x.s>=.15).sort((a,b)=>b.s-a.s).slice(0,n)}
// ---- dictado por voz ----
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;let rec=null;
function dictar(btn,target){
 if(rec){rec.stop();rec=null;return}
 rec=new SR();rec.lang='es-ES';rec.continuous=true;rec.interimResults=false;btn.textContent='⏹';btn.classList.add('on');
 rec.onresult=e=>{let t='';for(let k=e.resultIndex;k<e.results.length;k++)if(e.results[k].isFinal)t+=e.results[k][0].transcript+' ';if(t){target.value=(target.value?target.value.trimEnd()+' ':'')+t.trim();target.dispatchEvent(new Event('input'))}};
 rec.onend=()=>{rec=null;btn.textContent='🎤';btn.classList.remove('on')};rec.onerror=()=>{};rec.start()}
const micBtn=id=>SR?`<button class="b mic" data-mic="${id}" type="button">🎤</button>`:'';
function bindMics(o){if(rec){rec.onend=null;rec.stop();rec=null}o.querySelectorAll('[data-mic]').forEach(b=>b.onclick=()=>dictar(b,o.querySelector('#'+b.dataset.mic)))}
// ================= filtros y vistas =================
const meNames=()=>[SYNC.user()?.nombre,SYNC.user()?.email,CFG.miNombre].filter(Boolean).map(x=>x.toLowerCase());
const esMio=i=>{const m=meNames();return m.includes((i.asignado||'').toLowerCase())||i.acciones.some(a=>!a.hecha&&m.includes((a.resp||'').toLowerCase()))};
function extraF(i){
 if(filt.resp&&(i.asignado||'')!==filt.resp)return false;
 if(filt.mis&&!esMio(i))return false;
 if(filt.venc==='vencidas')return isLate(i)||(isOpen(i)&&i.acciones.some(a=>accLate(i,a)));
 if(filt.venc==='semana'){const h=today(),f=addDays(7),en=d=>d&&d>=h&&d<=f;return isOpen(i)&&(en(i.limite)||i.acciones.some(a=>!a.hecha&&en(a.limite)))}
 return true}
const DEFF={q:'',estado:'',cat:'',abiertas:true,desde:'',hasta:'',resp:'',venc:'',mis:false};
const VBUILT={mis:['📌 Mis incidencias',{mis:true}],venc:['⏰ Vencidas',{venc:'vencidas'}],sem:['📅 Vencen esta semana',{venc:'semana'}],todas:['🔓 Abiertas (todas)',{}]};
const getViews=()=>{try{return JSON.parse(localStorage.getItem('inc_views')||'[]')}catch{return[]}};
function aplicaVista(v){
 if(!v){filt.vista='';return}
 const p=v.startsWith('b:')?VBUILT[v.slice(2)]?.[1]:getViews()[+v.slice(2)]?.f;if(!p)return;
 if(p.mis&&!meNames().length){const n=prompt('¿Con qué nombre apareces como responsable? (se guarda solo en este dispositivo)');if(!n||!n.trim())return;CFG.miNombre=n.trim();saveCfg()}
 Object.assign(filt,DEFF,p);filt.vista=v}
function guardaVista(){const n=(prompt('Nombre de la vista:')||'').trim();if(!n)return;
 const f={q:filt.q,estado:filt.estado,cat:filt.cat,abiertas:filt.abiertas,desde:filt.desde,hasta:filt.hasta,resp:filt.resp,venc:filt.venc,mis:filt.mis,modo:filt.modo},vs=getViews(),k=vs.findIndex(x=>x.n===n);
 if(k>=0)vs[k]={n,f};else vs.push({n,f});localStorage.setItem('inc_views',JSON.stringify(vs));filt.vista='u:'+(k>=0?k:vs.length-1)}
function borraVista(){const k=+filt.vista.slice(2),vs=getViews();if(!vs[k]||!confirm('¿Borrar la vista «'+vs[k].n+'»?'))return;vs.splice(k,1);localStorage.setItem('inc_views',JSON.stringify(vs));filt.vista=''}
function filtered(){return DATA.filter(i=>extraF(i)&&(filt.modo==='tablero'||((!filt.abiertas||isOpen(i))&&(!filt.estado||i.estado===filt.estado)))&&(!filt.cat||i.categoria===filt.cat)&&(!filt.desde||i.creada>=filt.desde)&&(!filt.hasta||i.creada<=filt.hasta)&&
 (!filt.q||(i.titulo+' '+i.descripcion+' '+code(i)+' '+(i.ubicacion||'')+' '+i.tags.join(' ')).toLowerCase().includes(filt.q.toLowerCase())))}
const diasBackup=()=>{const l=localStorage.getItem('inc_lastbk')||localStorage.getItem('inc_first');return l?days(l,today()):0};
function badge(){const men=SYNC.on()?nuevasMenc().length:0,nb=$('#nmen');nb.hidden=!SYNC.on();nb.textContent='💬 Menciones'+(men?' ('+men+')':'');$('#burger').textContent=men?'☰ '+men:'☰'}
function render(){
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.v===(view==='equipo'?'equipos':view)));
 $('#fab').style.display=view==='lista'&&canEdit()?'block':'none';
 const u=SYNC.user();$('#who').textContent=u?`${u.nombre||u.email} · ${u.rol}`:'';
 badge();
 ({lista:vLista,panel:vPanel,equipos:vEquipos,equipo:vEquipo,planos:vPlanos,menciones:vMenciones,ajustes:vAjustes})[view]();
}
const sevTag=i=>`<span class="tag s-${esc(i.severidad)}">${esc(i.severidad)}</span>`;
function card(i){const pend=i.acciones.filter(a=>!a.hecha).length,nv=nivel(score(i));return`<div class="card item" data-id="${i.id}"><h3>${code(i)} · ${esc(i.titulo)}</h3>
 <div class="meta">${sevTag(i)}<span class="tag">${esc(i.estado)}</span><span>${esc(i.categoria)}</span>${score(i)?`<span class="tag" style="background:${nv[2]};color:#fff">R${score(i)}</span>`:''}
 ${i.limite?`<span class="${isLate(i)?'late':''}">${isLate(i)?'⏰ vencida ':'límite '}${fmt(i.limite)}</span>`:''}
 ${i.acciones.length?`<span class="${i.acciones.some(a=>accLate(i,a))?'late':''}">✔ ${i.acciones.length-pend}/${i.acciones.length}</span>`:''}${i.fotos.length?`<span>📷${i.fotos.length}</span>`:''}${i.adjuntos.length?`<span>📎${i.adjuntos.length}</span>`:''}${i.pend?'<span title="Pendiente de sincronizar">☁↑</span>':''}
 ${i.tags.map(t=>`<span>#${esc(t)}</span>`).join('')}</div></div>`}
function vLista(){
 const l=filtered(),opt=(arr,v,all)=>`<option value="">${all}</option>`+arr.map(e=>`<option ${v===e?'selected':''}>${esc(e)}</option>`).join('');
 const bk=!SYNC.on()&&DATA.length&&diasBackup()>=CFG.backupDias?`<div class="warn">💾 Hace ${diasBackup()} días de la última copia de seguridad.<br><button class="b p" id="bkn">Hacer copia ahora</button></div>`:'';
 const tab=filt.modo==='tablero';
 $('#main').innerHTML=`${bk}<input id="q" placeholder="Buscar (título, equipo, etiqueta…)" value="${esc(filt.q)}">
 <div class="row" style="margin:8px 0"><select id="fc">${opt(CFG.categorias,filt.cat,'Todas las categorías')}</select>${tab?'':`<select id="fe">${opt(CFG.estados,filt.estado,'Todos los estados')}</select>`}</div>
 <div class="row seg" style="margin-bottom:8px"><button class="b ${tab?'':'on'}" data-m="lista">Lista</button><button class="b ${tab?'on':''}" data-m="tablero">Tablero</button>${tab?'':`<select id="fa" style="flex:1;border-radius:0 8px 8px 0"><option value="1" ${filt.abiertas?'selected':''}>Abiertas</option><option value="" ${!filt.abiertas?'selected':''}>Todas</option></select>`}</div>
 <div class="row" style="margin-bottom:8px"><select id="vw"><option value="">Vistas…</option><optgroup label="Predefinidas">${Object.entries(VBUILT).map(([k,v])=>`<option value="b:${k}" ${filt.vista==='b:'+k?'selected':''}>${v[0]}</option>`).join('')}</optgroup>${getViews().length?`<optgroup label="Mis vistas">${getViews().map((v,k)=>`<option value="u:${k}" ${filt.vista==='u:'+k?'selected':''}>⭐ ${esc(v.n)}</option>`).join('')}</optgroup>`:''}</select>\n <select id="fr">${opt([...new Set(DATA.map(i=>i.asignado).filter(Boolean))].sort(),filt.resp,'Todos los responsables')}</select></div>\n <div class="row wrap" style="margin-bottom:8px"><button class="b" id="vs" style="flex:0 0 auto">💾 Guardar vista actual</button>${filt.vista.startsWith('u:')?'<button class="b d" id="vd" style="flex:0 0 auto">🗑 Borrar vista</button>':''}</div>\n ${pendInforme()}\n <details><summary>Exportar, importar y fechas</summary><div class="row wrap" style="margin-top:8px"><button class="b" id="xl">Excel</button><button class="b" id="rp">Informe PDF</button><button class="b" id="ic">📅 Calendario</button><button class="b" id="im">✉ Importar email</button>${canEdit()?'<button class="b" id="ix">📥 Importar Excel/CSV</button>':''}</div>
 <input type="file" id="imf" accept=".eml,.msg,.pdf,.doc,.docx,.xlsx,.csv,.tsv" multiple hidden>
 <div class="row" style="margin-top:8px"><div><label>Creadas desde</label><input type="date" id="fd" value="${filt.desde}"></div><div><label>hasta</label><input type="date" id="fh" value="${filt.hasta}"></div></div></details>
 ${canEdit()?`<div class="dz" id="dzl" style="padding:14px 10px;margin:8px 0">📥 <b>Contenedor de documentos</b><br><small>Arrastra aquí emails, Excel/CSV, planos, fichas de equipos, PDF… Los clasifico por tipo y nombre y confirmas el destino</small><input type="file" id="dzf" multiple hidden></div>`:''}
 <div class="meta" style="margin:6px 0 10px">${l.length} incidencia(s)</div>
 ${tab?`<div class="kan">${CFG.estados.map(e=>`<div class="col" data-e="${esc(e)}"><h4>${esc(e)} (${l.filter(i=>i.estado===e).length})</h4>${l.filter(i=>i.estado===e).map(i=>`<div class="kc" draggable="true" data-id="${i.id}"><b>${code(i)}</b> ${esc(i.titulo)}<div class="meta">${sevTag(i)}${i.limite?`<span class="${isLate(i)?'late':''}">${fmt(i.limite)}</span>`:''}</div>${canEdit()?`<div class="mv"><button class="b" data-mv="-1">◀</button><button class="b" data-mv="1">▶</button></div>`:''}</div>`).join('')}</div>`).join('')}</div>`
  :(l.length?l.map(card).join(''):'<div class="empty">Sin incidencias</div>')}`;
 $('#q').oninput=e=>{filt.q=e.target.value;filt.vista='';const p=e.target.selectionStart;vLista();const q=$('#q');q.focus();q.setSelectionRange(p,p)};
 $('#fc').onchange=e=>{filt.cat=e.target.value;filt.vista='';vLista()};if($('#fe'))$('#fe').onchange=e=>{filt.estado=e.target.value;filt.vista='';vLista()};if($('#fa'))$('#fa').onchange=e=>{filt.abiertas=!!e.target.value;filt.vista='';vLista()};
 $('#fr').onchange=e=>{filt.resp=e.target.value;filt.vista='';vLista()};$('#vw').onchange=e=>{aplicaVista(e.target.value);vLista()};$('#vs').onclick=()=>{guardaVista();vLista()};if($('#vd'))$('#vd').onclick=()=>{borraVista();vLista()};
 if($('#ix'))$('#ix').onclick=()=>$('#imf').click();
 if($('#dzl')){const z=$('#dzl');z.onclick=()=>$('#dzf').click();$('#dzf').onclick=e=>e.stopPropagation();$('#dzf').onchange=e=>clasificar(e.target.files);
  z.ondragover=e=>{e.preventDefault();e.stopPropagation();z.classList.add('hot')};z.ondragleave=()=>z.classList.remove('hot');z.ondrop=e=>{e.preventDefault();e.stopPropagation();z.classList.remove('hot');clasificar(e.dataTransfer.files)}}if($('#ibk'))$('#ibk').onclick=()=>{prepararEmailInforme();vLista()};if($('#ibx'))$('#ibx').onclick=()=>{marcaInforme();vLista()};
 document.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>{filt.modo=b.dataset.m;vLista()});
 $('#fd').onchange=e=>{filt.desde=e.target.value;filt.vista='';vLista()};$('#fh').onchange=e=>{filt.hasta=e.target.value;filt.vista='';vLista()};
 $('#xl').onclick=()=>exportXlsx(l,'incidencias');$('#rp').onclick=()=>informe(l);$('#ic').onclick=()=>exportIcs(DATA);
 $('#im').onclick=()=>$('#imf').click();$('#imf').onchange=e=>importar(e.target.files);
 if($('#bkn'))$('#bkn').onclick=()=>{backup();vLista()};
 document.querySelectorAll('.item').forEach(c=>c.onclick=()=>form(DATA.find(x=>x.id==c.dataset.id)));
 document.querySelectorAll('.kc').forEach(c=>{const inc=DATA.find(x=>x.id==c.dataset.id);c.onclick=e=>{if(!e.target.closest('[data-mv]'))form(inc)};
  c.ondragstart=e=>e.dataTransfer.setData('text/plain',c.dataset.id);
  c.querySelectorAll('[data-mv]').forEach(b=>b.onclick=()=>{const k=CFG.estados.indexOf(inc.estado)+ +b.dataset.mv;if(k>=0&&k<CFG.estados.length)mover(inc,CFG.estados[k])})});
 document.querySelectorAll('.col').forEach(c=>{c.ondragover=e=>{if(!canEdit())return;e.preventDefault();c.classList.add('hot')};c.ondragleave=()=>c.classList.remove('hot');
  c.ondrop=e=>{e.preventDefault();c.classList.remove('hot');const inc=DATA.find(x=>x.id==e.dataTransfer.getData('text/plain'));if(inc&&canEdit())mover(inc,c.dataset.e)}});
}
function bars(title,map,f=v=>v){const m=Math.max(1,...Object.values(map));return`<h2>${title}</h2>`+(Object.entries(map).map(([k,v])=>`<div class="bar"><em>${esc(k)}</em><i style="width:${v/m*55}%"></i><b>${f(v)}</b></div>`).join('')||'<div class="meta">Sin datos</div>')}
function recurrentes(){const lim=addDays(-90),g={};DATA.filter(i=>i.creada>=lim&&i.ubicacion).forEach(i=>{const k=i.categoria+' · '+i.ubicacion.trim();(g[k]=g[k]||[]).push(i)});return Object.entries(g).filter(([,v])=>v.length>=2).sort((a,b)=>b[1].length-a[1].length).slice(0,6)}
const matrizHTML=(counts,sel)=>{let h='<div class="rm"><div class="h"></div>'+[1,2,3,4,5].map(p=>`<div class="h">P${p}</div>`).join('');
 for(let g=5;g>=1;g--){h+=`<div class="h">G${g}</div>`;for(let p=1;p<=5;p++){const s=p*g;h+=`<div data-p="${p}" data-g="${g}" class="${sel&&sel.p===p&&sel.g===g?'sel':''}" style="background:${nivel(s)[2]}">${counts?(counts[p+'-'+g]||''):''}</div>`}}return h+'</div>'};
function vPanel(){
 const ab=DATA.filter(isOpen),ce=DATA.filter(i=>!isOpen(i)&&i.cerrada);
 const tm=ce.length?(ce.reduce((s,i)=>s+days(i.creada,i.cerrada),0)/ce.length).toFixed(1):'—';
 const accV=ab.reduce((n,i)=>n+i.acciones.filter(a=>accLate(i,a)).length,0);
 const cnt=(arr,f)=>arr.reduce((m,i)=>(m[f(i)]=(m[f(i)]||0)+1,m),{});
 const mes={};for(let k=5;k>=0;k--){const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-k);mes[d.toISOString().slice(0,7)]=0}
 const cierres={...mes};DATA.forEach(i=>{const a=i.creada?.slice(0,7),c=i.cerrada?.slice(0,7);if(a in mes)mes[a]++;if(c in cierres)cierres[c]++});
 const rec=recurrentes(),rc={};ab.filter(score).forEach(i=>{const k=i.prob+'-'+i.grav;rc[k]=(rc[k]||0)+1});
 const cc={};DATA.forEach(i=>{if(coste(i))cc[i.categoria]=(cc[i.categoria]||0)+coste(i)});
 $('#main').innerHTML=`<div class="kpis"><div class="kpi"><b>${ab.length}</b><span>Abiertas</span></div><div class="kpi"><b style="color:var(--bad)">${ab.filter(isLate).length}</b><span>Vencidas</span></div>
 <div class="kpi"><b>${ce.length}</b><span>Cerradas</span></div><div class="kpi"><b>${tm}</b><span>Días medios de cierre</span></div>
 <div class="kpi"><b style="color:${accV?'var(--bad)':'inherit'}">${accV}</b><span>Acciones vencidas</span></div><div class="kpi"><b>${eur(DATA.reduce((s,i)=>s+coste(i),0))}</b><span>Coste de no calidad</span></div></div>
 <h2>Matriz de riesgo (abiertas)</h2>${matrizHTML(rc)}
 ${bars('Por estado',cnt(DATA,i=>i.estado))}${bars('Abiertas por categoría',cnt(ab,i=>i.categoria))}${bars('Abiertas por severidad',cnt(ab,i=>i.severidad))}
 ${bars('Coste por categoría',cc,eur)}${bars('Creadas por mes',mes)}${bars('Cerradas por mes',cierres)}
 <h2>Recurrencias (últimos 90 días)</h2>${rec.length?rec.map(([k,v])=>`<div class="card"><b>${esc(k)}</b> — ${v.length} incidencias<div class="meta">${v.map(code).join(', ')}</div></div>`).join(''):'<div class="meta">Sin repeticiones categoría + equipo</div>'}`;
}
// ---- equipos ----
const equipos=()=>{const g={};DATA.forEach(i=>{const k=(i.ubicacion||'').trim();if(k)(g[k]=g[k]||[]).push(i)});EQDOCS.forEach(d=>{if(d.equipo&&!(d.equipo in g))g[d.equipo]=[]});return g};
function statsEq(l){const s=[...l].sort((a,b)=>a.creada<b.creada?-1:1),gaps=[];for(let k=1;k<s.length;k++)gaps.push(days(s[k-1].creada,s[k].creada));
 const ce=l.filter(i=>i.cerrada);return{total:l.length,ab:l.filter(isOpen).length,mtbf:gaps.length?(gaps.reduce((a,b)=>a+b,0)/gaps.length).toFixed(0):'—',mttr:ce.length?(ce.reduce((a,i)=>a+days(i.creada,i.cerrada),0)/ce.length).toFixed(1):'—',coste:l.reduce((a,i)=>a+coste(i),0)}}
function vEquipos(){const g=equipos(),names=Object.keys(g).sort((a,b)=>g[b].length-g[a].length);
 $('#main').innerHTML=`<div class="row wrap" style="margin-bottom:10px"><button class="b" id="qa">🏷 Etiquetas QR de todos</button></div>
 ${names.length?names.map(n=>{const s=statsEq(g[n]);return`<div class="card item" data-e="${esc(n)}"><h3>${esc(n)}</h3><div class="meta"><span>${s.total} incidencias</span><span class="${s.ab?'late':''}">${s.ab} abiertas</span><span>MTBF ${s.mtbf} d</span><span>MTTR ${s.mttr} d</span>${EQDOCS.filter(d=>d.equipo===n).length?`<span>📎 ${EQDOCS.filter(d=>d.equipo===n).length}</span>`:''}</div></div>`}).join(''):'<div class="empty">Los equipos salen del campo «Ubicación / equipo» de las incidencias.</div>'}`;
 document.querySelectorAll('[data-e]').forEach(c=>c.onclick=()=>{eqSel=c.dataset.e;view='equipo';render()});
 $('#qa').onclick=()=>etiquetas(names)}
function vEquipo(){const l=DATA.filter(i=>(i.ubicacion||'').trim()===eqSel),s=statsEq(l),cat={};l.forEach(i=>cat[i.categoria]=(cat[i.categoria]||0)+1);
 $('#main').innerHTML=`<button class="b" id="bk">← Equipos</button><h2 style="font-size:18px">${esc(eqSel)}</h2>
 <div class="kpis"><div class="kpi"><b>${s.total}</b><span>Incidencias</span></div><div class="kpi"><b>${s.ab}</b><span>Abiertas</span></div><div class="kpi"><b>${s.mtbf}</b><span>MTBF (días entre fallos)</span></div><div class="kpi"><b>${s.mttr}</b><span>MTTR (días de resolución)</span></div></div>
 <div class="row wrap">${canEdit()?'<button class="b p" id="nw">+ Nueva incidencia en este equipo</button>':''}<button class="b" id="qr">🏷 Etiqueta QR</button></div>
 <h2>📎 Documentación del equipo</h2>${docsEq(eqSel)}${canEdit()?`<div class="dz" id="dze" style="padding:12px;margin-top:6px">Arrastra aquí manuales, fichas, certificados… o pulsa<input type="file" id="dzef" multiple hidden></div>`:''}
 ${bars('Por categoría',cat)}${s.coste?`<div class="meta" style="margin-top:8px">Coste acumulado: ${eur(s.coste)}</div>`:''}<h2>Historial</h2>${l.length?l.map(card).join(''):'<div class="empty">Sin incidencias en este equipo</div>'}`;
 $('#bk').onclick=()=>{view='equipos';history.replaceState(null,'',location.pathname);render()};
 if($('#dze')){const z=$('#dze'),add=async fs=>{for(const f of fs){try{await addEqDoc(eqSel,f)}catch(e){alert(f.name+': '+e.message)}}render()};z.onclick=()=>$('#dzef').click();$('#dzef').onclick=e=>e.stopPropagation();$('#dzef').onchange=e=>add(e.target.files);
  z.ondragover=e=>{e.preventDefault();z.classList.add('hot')};z.ondragleave=()=>z.classList.remove('hot');z.ondrop=e=>{e.preventDefault();z.classList.remove('hot');add(e.dataTransfer.files)}}
 document.querySelectorAll('[data-eo]').forEach(b=>b.onclick=()=>openEqDoc(EQDOCS.find(d=>d.id===b.dataset.eo)));
 document.querySelectorAll('[data-ex]').forEach(b=>b.onclick=()=>delEqDoc(EQDOCS.find(d=>d.id===b.dataset.ex)));
 if($('#nw'))$('#nw').onclick=()=>form(Object.assign(blank(),{ubicacion:eqSel}),true);$('#qr').onclick=()=>etiquetas([eqSel]);
 document.querySelectorAll('.item').forEach(c=>c.onclick=()=>form(DATA.find(x=>x.id==c.dataset.id)))}
const baseUrl=()=>location.origin+location.pathname;
function etiquetas(names){if(!names.length)return alert('No hay equipos');if(location.protocol==='file:')alert('Aviso: la app no está alojada en una web; el QR apuntará a un archivo local. Súbela a GitHub Pages para que funcione al escanear.');
 printWin('Etiquetas QR',`<style>.g{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}.e{border:1px dashed #999;padding:10px;text-align:center;break-inside:avoid}.e b{display:block;font-size:14px;margin-top:4px;word-break:break-word}.e small{color:#555}</style><h1>Etiquetas QR de equipos</h1><div class="g">${names.map(n=>`<div class="e">${QR.svg(baseUrl()+'#eq='+encodeURIComponent(n),170)}<b>${esc(n)}</b><small>Escanea: historial y nueva incidencia</small></div>`).join('')}</div>`)}
function applyHash(){const m=location.hash.match(/^#eq=(.+)$/);if(m){view='equipo';eqSel=decodeURIComponent(m[1])}}
// ---- planos ----
const planoSrc=async id=>SYNC.on()?SYNC.mediaSrc('sb:planos/'+id+'.jpg'):((await metaGet('plano:'+id))||'');
const savePlano=async(id,data)=>SYNC.on()?SYNC.uploadBlob('planos/'+id+'.jpg',await(await fetch(data)).blob()):metaPut('plano:'+id,data);
async function vPlanos(){
 if(!CFG.planos.length){$('#main').innerHTML='<div class="empty">Sube un plano en Ajustes → Planos y marca las incidencias sobre él.</div>';return}
 if(!CFG.planos.find(p=>p.id===planoSel))planoSel=CFG.planos[0].id;
 $('#main').innerHTML=`<select id="ps">${CFG.planos.map(p=>`<option value="${p.id}" ${p.id===planoSel?'selected':''}>${esc(p.nombre)}</option>`).join('')}</select><div class="meta" id="pm" style="margin:6px 0"></div><div class="pinmap" id="pmap"><img id="pimg"></div>`;
 $('#ps').onchange=e=>{planoSel=e.target.value;vPlanos()};
 const src=await planoSrc(planoSel),im=$('#pimg');if(!im)return;im.src=src;
 const pins=DATA.filter(i=>isOpen(i)&&i.pin&&i.pin.plano===planoSel&&i.pin.x!=null);$('#pm').textContent=pins.length+' incidencia(s) abierta(s) en este plano';
 pins.forEach(i=>{const d=document.createElement('div');d.className='pin';d.style.left=i.pin.x*100+'%';d.style.top=i.pin.y*100+'%';d.style.background=nivel(score(i)||5)[2];d.title=code(i)+' '+i.titulo;d.textContent=String(i.num).slice(-3);d.onclick=()=>form(i);$('#pmap').appendChild(d)})}
function colocarPin(pid,cur){return new Promise(async res=>{
 const o=document.createElement('div');o.className='ov';o.style.zIndex=30;
 o.innerHTML='<div class="meta" style="margin-bottom:8px">Toca en el plano donde está la incidencia</div><div class="pinmap" id="pm2"><img id="pi2"></div><div class="row" style="margin-top:10px"><button class="b p" id="ok">Aplicar</button><button class="b" id="no">Cancelar</button></div>';
 document.body.appendChild(o);const pm=o.querySelector('#pm2'),im=o.querySelector('#pi2');im.src=await planoSrc(pid);
 let p=cur&&cur.plano===pid&&cur.x!=null?{x:cur.x,y:cur.y}:null;
 const draw=()=>{pm.querySelectorAll('.pin').forEach(e=>e.remove());if(p){const d=document.createElement('div');d.className='pin';d.style.left=p.x*100+'%';d.style.top=p.y*100+'%';d.textContent='●';pm.appendChild(d)}};draw();
 im.onclick=e=>{const r=im.getBoundingClientRect();p={x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height};draw()};
 o.querySelector('#ok').onclick=()=>{o.remove();res(p?{plano:pid,x:p.x,y:p.y}:null)};o.querySelector('#no').onclick=()=>{o.remove();res(null)}})}
// ================= comentarios y menciones =================
const candNames=()=>SYNC.on()?SYNC.userNames():[...new Set(DATA.flatMap(i=>[i.asignado,i.reportado]).filter(Boolean))];
function mencionesDe(t){let rest=String(t).toLowerCase();const out=[];
 candNames().sort((a,b)=>b.length-a.length).forEach(n=>{const k='@'+n.toLowerCase();let p=rest.indexOf(k);
  while(p>=0){const nx=rest[p+k.length];if(!nx||!/[\p{L}\p{N}]/u.test(nx)){out.push(n);rest=rest.slice(0,p)+' '.repeat(k.length)+rest.slice(p+k.length);break}p=rest.indexOf(k,p+1)}});
 return out}
const reEsc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const comHtml=c=>{let h=esc(c.t);(c.m||[]).forEach(n=>{h=h.replace(new RegExp('@'+reEsc(esc(n)),'gi'),m=>`<b style="color:var(--acc)">${m}</b>`)});return h.replace(/\n/g,'<br>')};
const seenKey=()=>'inc_seen_'+(SYNC.user()?.email||'local');
const seen=()=>{try{return new Set(JSON.parse(localStorage.getItem(seenKey())||'[]'))}catch{return new Set()}};
const markSeen=ids=>{const s=seen();ids.forEach(x=>s.add(x));localStorage.setItem(seenKey(),JSON.stringify([...s].slice(-800)))};
function misMenciones(){const m=meNames(),out=[];DATA.forEach(i=>(i.coms||[]).forEach(c=>{if(m.includes(String(c.u||'').toLowerCase()))return;if((c.m||[]).some(n=>m.includes(String(n).toLowerCase())))out.push({i,c})}));return out.sort((a,b)=>(b.c.ts||0)-(a.c.ts||0))}
const nuevasMenc=()=>{const s=seen();return misMenciones().filter(x=>!s.has(x.c.id))};
function vMenciones(){const l=misMenciones(),s=seen();
 $('#main').innerHTML=`<div class="row" style="align-items:center;margin-bottom:10px"><b style="flex:1">Comentarios donde te mencionan</b>${l.some(x=>!s.has(x.c.id))?'<button class="b" id="mk" style="flex:0 0 auto">Marcar todo como leído</button>':''}</div>
 ${l.length?l.map(({i,c})=>`<div class="card item" data-id="${i.id}" data-c="${esc(c.id)}"><h3>${code(i)} · ${esc(i.titulo)} ${s.has(c.id)?'':'<span class="tag" style="background:var(--acc);color:var(--onacc)">nuevo</span>'}</h3><div class="meta"><span>${esc(c.f)}</span><span>${esc(c.u)}</span></div><div style="margin-top:6px">${comHtml(c)}</div></div>`).join(''):'<div class="empty">Nadie te ha mencionado todavía. Escribe @nombre en un comentario para mencionar a un compañero.</div>'}`;
 if($('#mk'))$('#mk').onclick=()=>{markSeen(l.map(x=>x.c.id));render()};
 document.querySelectorAll('.item').forEach(c=>c.onclick=()=>{markSeen([c.dataset.c]);form(DATA.find(x=>x.id==c.dataset.id))})}
function avisoMenciones(){if(!SYNC.on()||!('Notification' in window)||Notification.permission!=='granted')return;const n=nuevasMenc();if(!n.length)return;
 const k='inc_men_'+n[0].c.id+'_'+n.length;if(localStorage.getItem(k))return;localStorage.setItem(k,1);
 new Notification('Te han mencionado',{body:n.length+' comentario(s) nuevo(s): '+n[0].c.u+' en '+code(n[0].i),icon:'icon.svg'})}
// ================= importación masiva Excel / CSV =================
const normT=s=>IMP.nk(s);
function prepararImport(rows,fname){
 const extras=CFG.campos.map(c=>c.n),{map,ext,ign}=IMP.cabeceras(rows[0],extras),body=rows.slice(1),g=(r,f)=>f in map?String(r[map[f]]??'').trim():'';
 const adm=!SYNC.on()||SYNC.isAdmin(),usados=new Set(DATA.map(i=>i.num)),nuevasCat=new Set(),avisos=[],items=[];let sinTitulo=0;
 const existentes=new Set(DATA.map(i=>i.num));
 body.forEach((r,ix)=>{
  const titulo=g(r,'titulo');if(!titulo){if(r.some(v=>String(v).trim()))sinTitulo++;return}
  const inc=blank(),w=[],ln=ix+2;inc.titulo=titulo;inc.reportado=g(r,'reportado');inc.descripcion=g(r,'descripcion');
  inc.ubicacion=g(r,'ubicacion');inc.asignado=g(r,'asignado');inc.causa=g(r,'causa');
  inc.tags=g(r,'tags').split(/[,;]/).map(s=>s.trim().replace(/^#/,'')).filter(Boolean);
  const cat=g(r,'categoria');if(cat){const m=IMP.opcion(cat,CFG.categorias);if(m)inc.categoria=m;else if(adm){inc.categoria=cat;nuevasCat.add(cat)}else{inc.categoria=CFG.categorias[0];w.push(`fila ${ln}: categoría «${cat}» no existe`)}}
  const sv=g(r,'severidad');if(sv){const m=IMP.opcion(sv,CFG.severidades);if(m)inc.severidad=m;else w.push(`fila ${ln}: severidad «${sv}» desconocida`)}
  const es=g(r,'estado');if(es){let m=IMP.opcion(es,CFG.estados);if(!m&&/cerr|resuel|closed|finaliz|complet/.test(normT(es)))m=CLOSED();if(m)inc.estado=m;else w.push(`fila ${ln}: estado «${es}» desconocido`)}
  for(const f of['creada','limite','cerrada']){const raw=g(r,f);if(!raw)continue;const d=IMP.fecha(raw);if(d)inc[f]=d;else w.push(`fila ${ln}: fecha «${raw}» no válida (${f})`)}
  if(!g(r,'creada'))inc.creada=today();
  if(!g(r,'limite'))inc.limite='';
  if(inc.estado===CLOSED()){if(!inc.cerrada)inc.cerrada=inc.creada}else inc.cerrada=null;
  for(const[f,k]of[['horas','horas'],['coste','coste']]){const raw=g(r,f);if(raw){const n=IMP.num(raw);if(n==='')w.push(`fila ${ln}: ${k} «${raw}» no es un número`);else inc[k]=n}}
  for(const[n,c]of Object.entries(ext)){const v=String(r[c]??'').trim();if(v)inc.extra[n]=v}
  const cd=g(r,'codigo'),cn=cd?parseInt((cd.match(/\d+/)||[])[0],10):NaN;
  inc._cod=isFinite(cn)?cn:null;inc._dup=isFinite(cn)&&existentes.has(cn);
  items.push({inc,w});avisos.push(...w)});
 void usados;return{items,sinTitulo,nuevasCat:[...nuevasCat],avisos,map,ext,ign,fname,headers:rows[0]}}
async function importarTabla(f){
 if(!canEdit())return alert('Tu rol no permite importar');
 let rows;try{rows=await IMP.read(f)}catch(e){return alert('No se pudo leer '+f.name+': '+e.message)}
 if(rows.length<2)return alert('El archivo no tiene filas de datos (la primera fila debe ser la cabecera)');
 if(IMP.cabeceras(rows[0],[]).map.titulo==null)return alert('No encuentro la columna del título. La primera fila debe tener una cabecera como «Título», «Asunto» o «Incidencia».');
 const P=prepararImport(rows,f.name);
 await new Promise(res=>{const o=$('#ov');o.hidden=false;
  const colLine=P.headers.map(h=>{const k=IMP.nk(h);return k}).length;void colLine;
  const mapped=Object.entries(P.map).map(([k,i])=>`${esc(P.headers[i])} → <b>${k}</b>`).concat(Object.entries(P.ext).map(([n,i])=>`${esc(P.headers[i])} → campo «${esc(n)}»`));
  const hayCod='codigo' in P.map,dups=P.items.filter(x=>x.inc._dup).length;
  o.innerHTML=`<h1>📥 Importar ${esc(P.fname)}</h1>
  <div class="card"><b>${P.items.length} incidencia(s) detectada(s)</b>${P.sinTitulo?`<div class="meta">${P.sinTitulo} fila(s) sin título se omitirán</div>`:''}
  ${P.nuevasCat.length?`<div class="meta">Categorías nuevas que se añadirán: ${P.nuevasCat.map(esc).join(', ')}</div>`:''}</div>
  <h2>Columnas reconocidas</h2><div class="meta" style="line-height:1.8">${mapped.join('<br>')||'—'}</div>
  ${P.ign.length?`<div class="meta" style="margin-top:6px">Se ignoran: ${P.ign.map(esc).join(', ')}</div>`:''}
  ${P.avisos.length?`<h2>Avisos (${P.avisos.length})</h2><div class="meta">${P.avisos.slice(0,8).map(esc).join('<br>')}${P.avisos.length>8?'<br>…':''}</div>`:''}
  ${hayCod?`<label class="chk" style="margin-top:12px"><input type="checkbox" id="i_om" ${dups?'checked':''}> Omitir las que ya existen por código (${dups})</label>`:''}
  <div class="meta" style="margin-top:8px">Los valores no reconocidos usan los valores por defecto. Se añadirá una nota «Importada» en el seguimiento.</div>
  <div class="row" style="margin-top:14px"><button class="b p" id="i_ok">Importar</button><button class="b" id="i_no">Cancelar</button></div>
  <button class="b" id="i_pl" style="margin-top:10px;width:100%">⬇ Descargar plantilla CSV</button>`;
  $('#i_no').onclick=()=>{o.hidden=true;res()};
  $('#i_pl').onclick=()=>dl(new Blob(['﻿'+['Título','Descripción','Categoría','Severidad','Estado','Equipo / ubicación','Responsable','Reportado por','Etiquetas','Creada','Límite','Cerrada','Causa raíz','Horas','Coste (materiales €)'].join(';')+'\r\n'+['Fuga en bomba B-2','Gotea por el sello','Equipos','Alta','Abierta','B-2','Ana','Luis','agua, sello','2026-12-01','2026-12-08','','','2','35'].join(';')+'\r\n'],{type:'text/csv'}),'plantilla-incidencias.csv');
  $('#i_ok').onclick=async()=>{const om=$('#i_om')&&$('#i_om').checked;let list=P.items.filter(x=>!(om&&x.inc._dup));
   if(!list.length){o.hidden=true;res();return alert('No hay nada que importar')}
   if(list.length>1500&&!confirm('Vas a importar '+list.length+' incidencias. ¿Continuar?'))return;
   $('#i_ok').disabled=true;$('#i_ok').textContent='Importando…';
   try{
    if(P.nuevasCat.length){P.nuevasCat.forEach(c=>{if(!CFG.categorias.includes(c))CFG.categorias.push(c)});saveCfg();if(SYNC.on())await SYNC.pushConfig().catch(()=>{})}
    const used=new Set(DATA.map(i=>i.num));let next=nextNum();
    for(const{inc}of list){const c=inc._cod;delete inc._cod;delete inc._dup;
     if(c!=null&&!used.has(c))inc.num=c;else{while(used.has(next))next++;inc.num=next}
     used.add(inc.num);next=Math.max(next,inc.num+1);
     note(inc,'Importada desde '+P.fname);await saveInc(inc)}
    await load();o.hidden=true;render();toast(list.length+' incidencias importadas');res()
   }catch(e){alert('Error al importar: '+e.message);await load();o.hidden=true;render();res()}}})}
// ================= informe periódico =================
const informeActual=()=>INFORME.build(DATA,CFG,{freq:CFG.informe.freq||'semanal',hoy:today()});
const lastInf=()=>localStorage.getItem('inc_inf_last')||localStorage.getItem('inc_first')||today();
function pendInforme(){const f=CFG.informe.freq;if(!f||CFG.informe.srv||!canEdit())return'';const l=lastInf();
 const toca=f==='mensual'?l.slice(0,7)!==today().slice(0,7):days(l,today())>=7;if(!toca)return'';
 return`<div class="warn">📧 Toca enviar el informe ${f}.<div class="row" style="margin-top:6px"><button class="b p" id="ibk">Preparar email</button><button class="b" id="ibx">Ya enviado / descartar</button></div></div>`}
const marcaInforme=()=>localStorage.setItem('inc_inf_last',today());
function prepararEmailInforme(){const r=informeActual(),d=CFG.informe.dest||'';exportXlsx(DATA,'incidencias');marcaInforme();
 const body=r.text.slice(0,1500)+'\n\n(Adjunta el Excel que se acaba de descargar)';
 location.href='mailto:'+encodeURIComponent(d).replace(/%2C/g,',').replace(/%40/g,'@')+'?subject='+encodeURIComponent(r.asunto)+'&body='+encodeURIComponent(body)}
// ================= contenedor de documentos: clasificación por tipo =================
const EXT=f=>((f.name.match(/\.([^.]+)$/)||[])[1]||'').toLowerCase();
const IMG=new Set(['jpg','jpeg','png','webp','gif','bmp']);
const DEST={inc_new:'➕ Nueva incidencia',inc_add:'📋 Adjuntar a una incidencia',foto:'📷 Foto de una incidencia',eq:'🏭 Documentación de un equipo',plano:'🗺 Plano nuevo',tabla:'📊 Importar incidencias (tabla)',skip:'✖ Omitir'};
function detectar(f){
 const e=EXT(f),nm=normT(f.name.replace(/\.[^.]+$/,'')),img=IMG.has(e);
 if(/^(eml|msg)$/.test(e))return{d:'inc_new',why:'es un correo'};
 if(/^(xlsx|csv|tsv)$/.test(e))return{d:'tabla',why:'tabla de datos'};
 const m=f.name.match(/INC[-_ ]?0*(\d+)/i);
 if(m){const i=DATA.find(x=>x.num===+m[1]);if(i)return{d:img?'foto':'inc_add',t:String(i.id),why:'el nombre cita '+code(i)}}
 const eqs=Object.keys(equipos()).sort((a,b)=>b.length-a.length),hit=eqs.find(n=>normT(n).length>=2&&(' '+nm+' ').includes(' '+normT(n)+' '));
 if(hit&&!(img&&/plano|layout|planta/.test(nm)))return{d:'eq',t:hit,why:'el nombre cita el equipo «'+hit+'»'};
 if(img&&/plano|layout|planta|croquis|implantacion|distribucion/.test(nm))return{d:'plano',t:f.name.replace(/\.[^.]+$/,''),why:'parece un plano'};
 if(/^(dwg|dxf|step|stp|iges|igs|sldprt|sldasm|ipt|iam)$/.test(e)||/manual|ficha|datasheet|certific|esquema|mantenim|catalogo|garantia|instruc|despiece/.test(nm))return{d:'eq',t:'',why:'parece documentación técnica'};
 return{d:'inc_new',why:img?'imagen':'documento'}}
function clasificar(files){
 files=[...files].filter(f=>f.size>0||f.type);if(!files.length||!canEdit())return Promise.resolve();
 return new Promise(res=>{const o=$('#ov');o.hidden=false;const rows=files.map(f=>({f,...detectar(f)}));
  const inc=()=>DATA.slice().sort((a,b)=>b.num-a.num).map(i=>`<option value="${i.id}">${code(i)} · ${esc(String(i.titulo).slice(0,40))}</option>`).join('');
  const ok=(r,d)=>d!=='plano'&&d!=='foto'||IMG.has(EXT(r.f))?d!=='tabla'||/^(xlsx|csv|tsv)$/.test(EXT(r.f)):false;
  const draw=()=>{o.innerHTML=`<h1>📥 Clasificar documentos</h1><div class="meta" style="margin-bottom:8px">Destino propuesto según el tipo y el nombre. Cámbialo si no es el correcto.</div>${datalistEq()}
   ${rows.map((r,k)=>`<div class="card"><b style="word-break:break-all">${esc(r.f.name)}</b> <span class="meta">${Math.max(1,r.f.size/1024|0)} KB</span><div class="meta" style="margin-bottom:6px">Sugerido: ${esc(r.why||'')}</div>
   <select class="cd" data-k="${k}">${Object.entries(DEST).filter(([d])=>ok(r,d)).map(([d,l])=>`<option value="${d}" ${r.d===d?'selected':''}>${l}</option>`).join('')}</select>
   ${r.d==='inc_add'||r.d==='foto'?`<select class="ct" data-k="${k}" style="margin-top:6px"><option value="">— elige incidencia —</option>${inc()}</select>`:''}
   ${r.d==='eq'?`<input class="ct" data-k="${k}" list="dl_eq" placeholder="Equipo (elige o escribe uno nuevo)" value="${esc(r.t||'')}" style="margin-top:6px">`:''}
   ${r.d==='plano'?`<input class="ct" data-k="${k}" placeholder="Nombre del plano" value="${esc(r.t||'')}" style="margin-top:6px">`:''}</div>`).join('')}
   <div class="row" style="margin-top:10px"><button class="b p" id="cl_ok">Aplicar</button><button class="b" id="cl_no">Cancelar</button></div>`;
   o.querySelectorAll('select.ct').forEach(e=>{const r=rows[+e.dataset.k];if(r.t)e.value=r.t;e.onchange=()=>{r.t=e.value}});
   o.querySelectorAll('input.ct').forEach(e=>e.oninput=()=>{rows[+e.dataset.k].t=e.value});
   o.querySelectorAll('select.cd').forEach(e=>e.onchange=()=>{const r=rows[+e.dataset.k],incs=['inc_add','foto'],nw=e.value;
    if(!(incs.includes(r.d)&&incs.includes(nw)))r.t=nw==='plano'?r.f.name.replace(/\.[^.]+$/,''):'';r.d=nw;draw()});
   $('#cl_no').onclick=()=>{o.hidden=true;res()};
   $('#cl_ok').onclick=async()=>{
    const bad=rows.filter(r=>['inc_add','foto','eq','plano'].includes(r.d)&&!String(r.t||'').trim());
    if(bad.length)return alert('Falta indicar el destino de: '+bad.map(r=>r.f.name).join(', '));
    if(rows.some(r=>r.d==='plano')&&SYNC.on()&&!SYNC.isAdmin())return alert('Solo un administrador puede añadir planos');
    o.hidden=true;await aplicaClasificacion(rows);res()}};
  draw()})}
async function aplicaClasificacion(rows){
 const err=[],grp=new Map();let n=0;
 for(const r of rows){try{
  if(r.d==='eq'){await addEqDoc(r.t.trim(),r.f);n++}
  else if(r.d==='plano'){const id=uid();await savePlano(id,await shrink(r.f,1800,.8));CFG.planos.push({id,nombre:r.t.trim()});saveCfg();if(SYNC.on())await SYNC.pushConfig();n++}
  else if(r.d==='inc_add'||r.d==='foto'){const g=grp.get(r.t)||{docs:[],fotos:[]};(r.d==='foto'?g.fotos:g.docs).push(r.f);grp.set(r.t,g)}
 }catch(e){err.push(r.f.name+': '+e.message)}}
 for(const[id,g]of grp){try{const inc=DATA.find(x=>String(x.id)===String(id));if(!inc)throw new Error('incidencia no encontrada');
  if(g.docs.length)await storeFiles(inc,g.docs);for(const f of g.fotos)inc.fotos.push(await shrink(f));
  note(inc,'Archivos añadidos: '+[...g.docs,...g.fotos].map(f=>f.name).join(', '));await saveInc(inc);n+=g.docs.length+g.fotos.length}
  catch(e){err.push(code(DATA.find(x=>String(x.id)===String(id))||{num:0})+': '+e.message)}}
 await load();render();
 if(n)toast(n+' archivo(s) clasificados');
 if(err.length)alert('No se pudo procesar:\n'+err.join('\n'));
 for(const r of rows.filter(x=>x.d==='tabla'))await importarTabla(r.f);
 for(const r of rows.filter(x=>x.d==='inc_new')){
  if(/^(eml|msg)$/.test(EXT(r.f))){await importar([r.f]);continue}
  const inc=blank();inc.titulo=r.f.name.replace(/\.[^.]+$/,'');
  if(IMG.has(EXT(r.f))){inc.fotos=[await shrink(r.f)];await form(inc,true)}else await form(inc,true,[r.f])}}
// ---- documentación de equipos ----
async function addEqDoc(equipo,f){
 const e={id:uuid(),equipo,n:f.name,sz:f.size,f:today(),by:userName()},h=await dirReady(true);
 if(h){const d=await(await h.getDirectoryHandle('EQUIPOS',{create:true})).getDirectoryHandle(safe(equipo),{create:true});
  const base=safe(f.name);let name=base,k=1;while(await exists(d,name))name=base.replace(/(\.[^.]*)?$/,' ('+(++k)+')$1');
  const w=await(await d.getFileHandle(name,{create:true})).createWritable();await w.write(f);await w.close();e.n=name;e.ruta=['EQUIPOS',safe(equipo),name].join('/')}
 else if(SYNC.on()){e.p='equipos/'+e.id+'/'+safe(f.name);await SYNC.uploadBlob(e.p,f)}
 else{if(f.size>30e6)throw new Error('supera 30 MB: configura una carpeta en Ajustes');await metaPut('eqfile:'+e.id,f);e.local=true}
 if(SYNC.on())await SYNC.docsPush(e).catch(er=>{throw new Error(/docs_equipo|relation|404/.test(er.message)?'Falta la tabla docs_equipo: vuelve a ejecutar schema.sql en Supabase':er.message)});
 EQDOCS.push(e);if(!SYNC.on())await metaPut('eqdocs',EQDOCS)}
function docsEq(n){const l=EQDOCS.filter(d=>d.equipo===n);return l.length?l.map(d=>`<div class="row" style="align-items:center;margin:4px 0"><button class="b" data-eo="${esc(d.id)}" style="text-align:left;flex:1">📎 ${esc(d.n)}<div class="meta">${fmt(d.f)}${d.by?' · '+esc(d.by):''} · ${d.ruta?'📁 '+esc(d.ruta):(d.p?'☁ en la nube':'dentro de la app')}</div></button>${(!SYNC.on()||SYNC.canEdit())?`<button class="b d" data-ex="${esc(d.id)}" style="flex:0 0 auto">×</button>`:''}</div>`).join(''):'<div class="meta">Sin documentos. Añade manuales, fichas técnicas, certificados…</div>'}
async function openEqDoc(d){try{let url;
 if(d.ruta){const h=await dirReady(true);if(!h)return alert('Carpeta no disponible. Concede el permiso o vuelve a elegirla en Ajustes.');let x=h;const ps=d.ruta.split('/');for(const p of ps.slice(0,-1))x=await x.getDirectoryHandle(p);url=URL.createObjectURL(await(await x.getFileHandle(ps[ps.length-1])).getFile())}
 else if(d.p)url=await SYNC.mediaSrc('sb:'+d.p);
 else{const b=await metaGet('eqfile:'+d.id);if(!b)return alert('El archivo no está en este dispositivo');url=URL.createObjectURL(b)}
 if(/\.(pdf|png|jpe?g|gif|webp|txt)$/i.test(d.n))window.open(url);else dl(await(await fetch(url)).blob(),d.n)}catch(e){alert('No se pudo abrir: '+e.message)}}
async function delEqDoc(d){if(!d||!confirm('¿Quitar «'+d.n+'» de la documentación del equipo?'))return;
 try{if(d.ruta&&confirm('¿Borrar también el archivo de la carpeta?\n'+d.ruta)){const h=await dirReady(true);let x=h;const ps=d.ruta.split('/');for(const p of ps.slice(0,-1))x=await x.getDirectoryHandle(p);await x.removeEntry(ps[ps.length-1])}}catch(e){alert('No se pudo borrar el archivo: '+e.message)}
 try{if(SYNC.on())await SYNC.docsDel(d.id);if(d.local)await metaDel('eqfile:'+d.id);EQDOCS=EQDOCS.filter(x=>x.id!==d.id);if(!SYNC.on())await metaPut('eqdocs',EQDOCS);render()}catch(e){alert('No se pudo quitar: '+e.message)}}
// ================= ajustes =================
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
async function hashPw(pw,salt){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveBits']);return hex(await crypto.subtle.deriveBits({name:'PBKDF2',salt:new TextEncoder().encode(salt),iterations:100000,hash:'SHA-256'},k,256))}
function lockGate(){if(!CFG.lock||sessionStorage.getItem('inc_unlocked'))return Promise.resolve();
 return new Promise(res=>{const o=document.createElement('div');o.className='ov';o.style.zIndex=60;
  o.innerHTML=`<h1>🔒 Gestión y control de incidencias</h1><label>Usuario</label><input id="lu" autocomplete="username"><label>Contraseña</label><input id="lp" type="password" autocomplete="current-password"><div class="meta" id="le" style="color:var(--bad);margin:8px 0"></div><button class="b p" id="lg" style="width:100%">Entrar</button>`;
  document.body.appendChild(o);const go=async()=>{if($('#lu').value.trim()===CFG.lock.u&&await hashPw($('#lp').value,CFG.lock.s)===CFG.lock.h){sessionStorage.setItem('inc_unlocked','1');o.remove();res()}else $('#le').textContent='Usuario o contraseña incorrectos'};
  o.querySelector('#lg').onclick=go;o.querySelector('#lp').onkeydown=e=>{if(e.key==='Enter')go()}})}
async function backup(){const pl={};if(!SYNC.on())for(const p of CFG.planos)pl[p.id]=await metaGet('plano:'+p.id);
 dl(new Blob([JSON.stringify({cfg:CFG,data:DATA,planos:pl})],{type:'application/json'}),'incidencias-backup-'+today()+'.json');localStorage.setItem('inc_lastbk',today())}
function vAjustes(){
 const ro=SYNC.on()&&!SYNC.isAdmin(),dis=ro?'disabled':'';
 const lst=(k,t)=>`<label>${t} (una por línea)</label><textarea id="c_${k}" ${dis}>${esc(CFG[k].join('\n'))}</textarea>`;
 $('#main').innerHTML=`<div id="sync"></div>
 <div class="card">${ro?'<div class="meta">Solo un administrador puede cambiar la configuración compartida.</div>':''}${lst('categorias','Categorías')}${lst('severidades','Severidades (de menor a mayor)')}${lst('estados','Estados (el último = cerrada)')}
 <label>Plazo por severidad (Severidad=días)</label><textarea id="c_sla" ${dis}>${esc(Object.entries(CFG.sla).map(([k,v])=>k+'='+v).join('\n'))}</textarea>
 <label>Campos personalizados (Nombre|tipo|opciones; tipos: texto, numero, fecha, lista)</label><textarea id="c_campos" ${dis} placeholder="Nº de pedido|texto&#10;Turno|lista|Mañana,Tarde,Noche">${esc(CFG.campos.map(c=>[c.n,c.t,(c.o||[]).join(',')].filter((x,k)=>k<2||x).join('|')).join('\n'))}</textarea>
 <div class="row"><div><label>Tarifa horaria (€/h)</label><input id="c_tar" type="number" min="0" value="${CFG.tarifa}" ${dis}></div><div><label>Empresa (informes)</label><input id="c_emp" value="${esc(CFG.empresa)}" ${dis}></div></div>
 <label>Responsable / firma en informes</label><input id="c_fir" value="${esc(CFG.firma)}" ${dis}>
 <label>Logo para informes ${CFG.logo?'(cargado)':''}</label><div class="row"><input type="file" id="c_logo" accept="image/*" ${dis}>${CFG.logo?'<button class="b d" id="c_logoq" style="flex:0 0 auto">Quitar</button>':''}</div>
 <div class="row"><div><label>Avisar con X días de antelación</label><input id="c_dias" type="number" min="0" value="${CFG.avisoDias}"></div><div><label>Recordar copia cada X días</label><input id="c_bk" type="number" min="1" value="${CFG.backupDias}"></div></div>
 <label>Tema</label><select id="c_tema">${Object.entries(TEMAS).map(([k,v])=>`<option value="${k}" ${temaCfg()===k?'selected':''}>${v}</option>`).join('')}</select>
 <div class="row" style="margin-top:12px"><button class="b p" id="gc">Guardar</button><button class="b" id="nt">Activar avisos</button></div></div>
 <div class="card"><b>📧 Informe periódico</b><div class="meta" style="margin:6px 0">Resumen de KPIs, vencidas y carga por responsable. Semanal = últimos 7 días; mensual = mes anterior.</div>
 <div class="row"><div><label>Frecuencia</label><select id="i_f" ${dis}>${[['','Desactivado'],['semanal','Semanal'],['mensual','Mensual']].map(([k,v])=>`<option value="${k}" ${CFG.informe.freq===k?'selected':''}>${v}</option>`).join('')}</select></div></div>
 <label>Destinatarios (correos separados por comas)</label><input id="i_d" value="${esc(CFG.informe.dest)}" ${dis} placeholder="jefe@empresa.com, calidad@empresa.com">
 <label class="chk" style="margin-top:8px"><input type="checkbox" id="i_s" ${CFG.informe.srv?'checked':''} ${dis}> Envío automático desde el servidor activado (oculta el recordatorio)</label>
 <div class="row wrap" style="margin-top:8px"><button class="b" id="i_v">👁 Vista previa / PDF</button><button class="b" id="i_m">✉ Preparar email</button></div>
 <div class="meta" style="margin-top:6px">El envío realmente automático necesita la función de servidor (ver LEEME.md). Sin ella, la app te recuerda prepararlo cuando toca. Pulsa Guardar arriba para aplicar.</div></div>
 <div class="card"><b>Planos</b>${CFG.planos.map((p,k)=>`<div class="row" style="align-items:center;margin-top:6px"><span>${esc(p.nombre)}</span>${ro?'':`<button class="b d" data-pl="${k}" style="flex:0 0 auto">Borrar</button>`}</div>`).join('')||'<div class="meta">Aún no hay planos.</div>'}
 ${ro?'':'<label>Añadir plano (imagen)</label><input id="pl_n" placeholder="Nombre del plano"><input type="file" id="pl_f" accept="image/*" style="margin-top:6px">'}</div>
 <div class="card"><b>Plantillas</b>${CFG.plantillas.length?CFG.plantillas.map((p,k)=>`<div class="row" style="align-items:center;margin-top:6px"><span>${esc(p.nombre)}</span>${ro?'':`<button class="b d" data-pd="${k}" style="flex:0 0 auto">Borrar</button>`}</div>`).join(''):'<div class="meta">Se crean desde una incidencia con «Plantilla».</div>'}</div>
 <div class="card"><b>Carpeta de documentación</b><div class="meta" id="dirst" style="margin:6px 0">…</div><div class="row"><button class="b" id="dp">Elegir carpeta</button><button class="b d" id="dq">Quitar</button></div><div class="meta" style="margin-top:6px">Cada incidencia guarda sus archivos en una subcarpeta INC-0001… Solo Chrome/Edge de escritorio. Funciona con carpetas de OneDrive.</div></div>
 ${SYNC.on()?'':`<div class="card"><b>Acceso con usuario y contraseña (este dispositivo)</b>${CFG.lock?`<div class="meta" style="margin:6px 0">Activo para el usuario «${esc(CFG.lock.u)}».</div><button class="b d" id="lk_q">Quitar bloqueo</button>`:`<div class="row"><input id="lk_u" placeholder="Usuario" autocomplete="off"><input id="lk_p" type="password" placeholder="Contraseña" autocomplete="new-password"></div><button class="b" id="lk_a" style="margin-top:8px">Activar bloqueo</button><div class="meta" style="margin-top:6px">Es una puerta de acceso a la app, no cifra los datos. Para varios usuarios usa el modo multiusuario.</div>`}</div>`}
 <div class="card"><b>Datos</b><div class="row" style="margin-top:8px"><button class="b" id="xl">Excel (todas)</button><button class="b" id="bk">Copia JSON</button></div>
 <div class="meta" style="margin-top:6px">Última copia: ${localStorage.getItem('inc_lastbk')?fmt(localStorage.getItem('inc_lastbk')):'nunca'}</div>
 <label>Restaurar copia JSON (sustituye todo)</label><input type="file" id="rs" accept=".json"></div>
 <div class="meta">Los avisos se generan al abrir la app. Para avisos con la app cerrada usa 📅 Calendario en la Lista.</div>`;
 SYNC.settingsCard($('#sync'));
 $('#gc').onclick=async()=>{
  if(!ro){for(const k of['categorias','severidades','estados'])CFG[k]=$('#c_'+k).value.split('\n').map(s=>s.trim()).filter(Boolean);
   CFG.sla={};$('#c_sla').value.split('\n').forEach(l=>{const[k,v]=l.split('=');if(k&&+v>0)CFG.sla[k.trim()]=+v});
   CFG.campos=$('#c_campos').value.split('\n').map(l=>l.split('|').map(s=>s.trim())).filter(a=>a[0]).map(a=>({n:a[0],t:['texto','numero','fecha','lista'].includes(a[1])?a[1]:'texto',o:(a[2]||'').split(',').map(s=>s.trim()).filter(Boolean)}));
   CFG.tarifa=+$('#c_tar').value||0;CFG.empresa=$('#c_emp').value.trim();CFG.firma=$('#c_fir').value.trim();CFG.informe={freq:$('#i_f').value,dest:$('#i_d').value.trim(),srv:$('#i_s').checked}}
  CFG.avisoDias=+$('#c_dias').value||0;CFG.backupDias=+$('#c_bk').value||14;CFG.tema=$('#c_tema').value;saveCfg();applyTheme();
  if(!ro&&SYNC.on())try{await SYNC.pushConfig()}catch(e){return alert('Guardado en este dispositivo, pero no se pudo compartir: '+e.message)}alert('Guardado')};
 $('#c_logo').onchange=async e=>{const f=e.target.files[0];if(!f)return;CFG.logo=await shrink(f,320,.9);saveCfg();if(SYNC.on())SYNC.pushConfig().catch(()=>{});vAjustes()};
 if($('#c_logoq'))$('#c_logoq').onclick=()=>{CFG.logo='';saveCfg();if(SYNC.on())SYNC.pushConfig().catch(()=>{});vAjustes()};
 $('#i_v').onclick=()=>{const r=informeActual();printWin(r.asunto,r.html)};$('#i_m').onclick=()=>{CFG.informe.freq||(CFG.informe.freq='semanal');prepararEmailInforme()};
 $('#nt').onclick=async()=>{if(!('Notification' in window))return alert('Este navegador no admite avisos');const r=await Notification.requestPermission();alert('Permiso: '+r);avisos()};
 if($('#pl_f'))$('#pl_f').onchange=async e=>{const f=e.target.files[0],nm=$('#pl_n').value.trim()||f.name.replace(/\.[^.]+$/,'');if(!f)return;const id=uid();try{await savePlano(id,await shrink(f,1800,.8))}catch(er){return alert('No se pudo guardar el plano: '+er.message)}CFG.planos.push({id,nombre:nm});saveCfg();if(SYNC.on())SYNC.pushConfig().catch(()=>{});vAjustes()};
 document.querySelectorAll('[data-pl]').forEach(b=>b.onclick=async()=>{if(!confirm('¿Borrar el plano? Las incidencias marcadas en él perderán su ubicación visual.'))return;const p=CFG.planos.splice(+b.dataset.pl,1)[0];if(!SYNC.on())await metaDel('plano:'+p.id);saveCfg();if(SYNC.on())SYNC.pushConfig().catch(()=>{});vAjustes()});
 document.querySelectorAll('[data-pd]').forEach(b=>b.onclick=()=>{CFG.plantillas.splice(+b.dataset.pd,1);saveCfg();if(SYNC.on())SYNC.pushConfig().catch(()=>{});vAjustes()});
 const dst=async()=>{const h=await getDir();$('#dirst').textContent=h?'📁 '+(h.name||'(carpeta elegida)'):(window.showDirectoryPicker?'Sin carpeta: los documentos se guardan dentro de la app (máx. 4 MB)':'Este navegador no permite elegir carpetas: los documentos se guardan dentro de la app (máx. 4 MB)')};dst();
 $('#dp').onclick=async()=>{if(!window.showDirectoryPicker)return alert('Este navegador no permite elegir carpetas. Usa Chrome o Edge en el ordenador.');try{await setDir(await showDirectoryPicker({mode:'readwrite',id:'incidencias'}));dst()}catch(e){if(e.name!=='AbortError')alert(e.message)}};
 $('#dq').onclick=async()=>{await setDir(null);dst()};
 if($('#lk_a'))$('#lk_a').onclick=async()=>{const u=$('#lk_u').value.trim(),p=$('#lk_p').value;if(!u||p.length<4)return alert('Indica usuario y una contraseña de al menos 4 caracteres');const s=uid()+uid();CFG.lock={u,s,h:await hashPw(p,s)};saveCfg();sessionStorage.setItem('inc_unlocked','1');vAjustes()};
 if($('#lk_q'))$('#lk_q').onclick=async()=>{const p=prompt('Contraseña actual:');if(p!==null&&await hashPw(p,CFG.lock.s)===CFG.lock.h){CFG.lock=null;saveCfg();vAjustes()}else if(p!==null)alert('Contraseña incorrecta')};
 $('#xl').onclick=()=>exportXlsx(DATA,'incidencias');
 $('#bk').onclick=async()=>{await backup();vAjustes()};
 $('#rs').onchange=async e=>{const f=e.target.files[0];if(!f||!confirm('Se sustituirán todos los datos actuales. ¿Continuar?'))return;const j=JSON.parse(await f.text());await clr();for(const i of j.data){delete i.pend;await put(i)}CFG=Object.assign({},DEF,j.cfg,{lock:CFG.lock});saveCfg();
  for(const[id,d]of Object.entries(j.planos||{}))if(d)await metaPut('plano:'+id,d);applyTheme();await load();render()};
}
// ================= documentos =================
const exists=async(d,n)=>{try{await d.getFileHandle(n);return true}catch{return false}};
async function dirReady(ask){const h=await getDir();if(!h)return null;try{let p=await h.queryPermission({mode:'readwrite'});if(p!=='granted'&&ask)p=await h.requestPermission({mode:'readwrite'});return p==='granted'?h:null}catch{return null}}
const safe=n=>{n=n.replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').replace(/[. ]+$/,'').trim()||'archivo';if(n.length>120){const m=n.match(/\.[^.]{1,10}$/);n=n.slice(0,110)+(m?m[0]:'')}return n};
async function storeFiles(inc,files){
 const h=await dirReady(true);const dir=h?await h.getDirectoryHandle(code(inc),{create:true}):null;
 for(const f of files){
  const e={n:f.name,sz:f.size,f:today()};
  if(/\.eml$/i.test(f.name)){try{const r=EML.parse(await f.arrayBuffer());e.email={asunto:r.asunto,de:r.de,fecha:r.fecha?fmt(r.fecha):''};note(inc,'Email adjuntado: '+r.asunto)}catch{}}
  if(dir){const base=safe(f.name);let name=base,k=1;while(await exists(dir,name))name=base.replace(/(\.[^.]*)?$/,' ('+(++k)+')$1');
   const w=await(await dir.getFileHandle(name,{create:true})).createWritable();await w.write(f);await w.close();e.n=name;e.ruta=code(inc)+'/'+name}
  else{if(f.size>4e6){alert(f.name+' supera 4 MB: configura una carpeta en Ajustes para guardarlo');continue}e.d=await readURL(f)}
  inc.adjuntos.push(e)}
}
async function openDoc(a){try{let url;
 if(a.d)url=URL.createObjectURL(await(await fetch(a.d)).blob());
 else if(a.p)url=await SYNC.mediaSrc('sb:'+a.p);
 else{const h=await dirReady(true);if(!h)return alert('Carpeta no disponible. Concede el permiso o vuelve a elegirla en Ajustes.');const[d,f]=a.ruta.split('/');url=URL.createObjectURL(await(await(await h.getDirectoryHandle(d)).getFileHandle(f)).getFile())}
 if(/\.(pdf|png|jpe?g|gif|webp|txt)$/i.test(a.n))window.open(url);else dl(await(await fetch(url)).blob(),a.n)}catch(e){alert('No se pudo abrir: '+e.message)}}
addEventListener('dragover',e=>e.preventDefault());addEventListener('drop',e=>e.preventDefault());
async function importar(files){
 files=[...files];for(const f of files.filter(x=>/\.(xlsx|csv|tsv)$/i.test(x.name)))await importarTabla(f);
 files=files.filter(x=>!/\.(xlsx|csv|tsv)$/i.test(x.name));
 for(const f of files){let inc=blank(),pf=[f];
  if(/\.eml$/i.test(f.name)){try{const r=EML.parse(await f.arrayBuffer());
   Object.assign(inc,{titulo:r.asunto,descripcion:(r.cuerpo?r.cuerpo+'\n\n':'')+'— Email de '+r.de+(r.fecha?' ('+fmt(r.fecha)+')':''),reportado:r.de.replace(/<.*>/,'').replace(/"/g,'').trim()||r.de});pf=[f,...r.adjuntos]}catch(e){alert('No se pudo leer '+f.name+': '+e.message)}}
  else inc.titulo=f.name.replace(/\.[^.]+$/,'');
  await form(inc,true,pf)}}
// ================= anotar foto =================
function annotate(src){return new Promise(res=>{
 const o=document.createElement('div');o.className='ov';o.style.zIndex=30;
 o.innerHTML='<canvas id="cv" style="width:100%;touch-action:none;border-radius:8px;background:#000"></canvas><div class="row" style="margin-top:10px"><button class="b" id="un">Deshacer</button><button class="b" id="cl">Color ●</button><button class="b p" id="ok">Aplicar</button><button class="b" id="no">Cancelar</button></div>';
 document.body.appendChild(o);
 const cv=o.querySelector('#cv'),ctx=cv.getContext('2d'),im=new Image(),hist=[],cols=['#ef4444','#facc15','#22c55e','#ffffff','#000000'];let col=cols[0],dr=false;
 const snap=()=>hist.push(ctx.getImageData(0,0,cv.width,cv.height)),paint=()=>{o.querySelector('#cl').style.color=col};
 im.onload=()=>{cv.width=im.width;cv.height=im.height;ctx.drawImage(im,0,0);snap();paint()};im.src=src;
 const pt=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)*cv.width/r.width,(e.clientY-r.top)*cv.height/r.height]};
 cv.onpointerdown=e=>{dr=true;cv.setPointerCapture(e.pointerId);ctx.strokeStyle=col;ctx.lineWidth=Math.max(4,cv.width/180);ctx.lineCap=ctx.lineJoin='round';ctx.beginPath();const[x,y]=pt(e);ctx.moveTo(x,y);ctx.lineTo(x+.1,y+.1);ctx.stroke()};
 cv.onpointermove=e=>{if(!dr)return;const[x,y]=pt(e);ctx.lineTo(x,y);ctx.stroke()};cv.onpointerup=()=>{if(dr){dr=false;snap()}};
 o.querySelector('#un').onclick=()=>{if(hist.length>1){hist.pop();ctx.putImageData(hist[hist.length-1],0,0)}};
 o.querySelector('#cl').onclick=()=>{col=cols[(cols.indexOf(col)+1)%cols.length];paint()};
 o.querySelector('#ok').onclick=()=>{const d=cv.toDataURL('image/jpeg',.8);o.remove();res(d)};o.querySelector('#no').onclick=()=>{o.remove();res(null)}})}
// ================= nueva incidencia =================
const blank=()=>({sid:uuid(),titulo:'',descripcion:'',categoria:CFG.categorias[0],severidad:CFG.severidades[1]||CFG.severidades[0],estado:CFG.estados[0],ubicacion:'',reportado:userName(),asignado:'',creada:today(),limite:'',causa:'',porques:['','','','',''],ishikawa:{},prob:0,grav:0,horas:'',coste:'',pin:null,acciones:[],tags:[],extra:{},fotos:[],adjuntos:[],log:[],coms:[]});
const datalistEq=()=>`<datalist id="dl_eq">${Object.keys(equipos()).map(n=>`<option value="${esc(n)}">`).join('')}</datalist>`;
const nextNum=()=>Math.max(0,...DATA.map(i=>i.num||0))+1;
function menuNueva(){
 const o=$('#ov');o.hidden=false;
 o.innerHTML=`<h1>Nueva incidencia</h1><button class="b p" id="nb" style="width:100%;margin:8px 0">En blanco</button><button class="b" id="nq" style="width:100%;margin:4px 0">⚡ Captura rápida (foto + voz)</button><button class="b" id="ne" style="width:100%;margin:4px 0">✉ Desde un email (.eml)</button>
 ${CFG.plantillas.length?'<h2>Desde plantilla</h2>':''}${CFG.plantillas.map((p,k)=>`<button class="b" data-pt="${k}" style="width:100%;margin:4px 0;text-align:left">${esc(p.nombre)}</button>`).join('')}<button class="b" id="nx" style="width:100%;margin-top:16px">Cancelar</button><input type="file" id="nef" accept=".eml,.msg" hidden>`;
 $('#nb').onclick=()=>form();$('#nq').onclick=capturaRapida;$('#nx').onclick=()=>{o.hidden=true};$('#ne').onclick=()=>$('#nef').click();$('#nef').onchange=e=>importar(e.target.files);
 o.querySelectorAll('[data-pt]').forEach(b=>b.onclick=()=>{const p=CFG.plantillas[+b.dataset.pt];form(Object.assign(blank(),JSON.parse(JSON.stringify(p.datos)),{sid:uuid(),acciones:(p.datos.acciones||[]).map(a=>({...a,id:uid(),hecha:false,limite:''}))}),true)})}
function capturaRapida(){
 const o=$('#ov');o.hidden=false;let foto=null;
 const d=(u='',t='')=>{o.innerHTML=`<h1>⚡ Captura rápida</h1><label>Equipo / ubicación</label><input id="c_u" list="dl_eq" value="${esc(u)}">${datalistEq()}
  <label>Qué ha pasado</label><div class="row" style="align-items:flex-start"><textarea id="c_t" style="min-height:120px">${esc(t)}</textarea>${micBtn('c_t')}</div>
  <label>Foto</label><input type="file" id="c_f" accept="image/*" capture="environment">${foto?`<div class="ph"><div><img src="${foto}"></div></div>`:''}
  <div class="row" style="margin-top:16px"><button class="b p" id="c_g">Guardar</button><button class="b" id="c_x">Cancelar</button></div>`;bindMics(o);
  $('#c_f').onchange=async e=>{const u2=$('#c_u').value,t2=$('#c_t').value;if(e.target.files[0])foto=await shrink(e.target.files[0]);d(u2,t2)};
  $('#c_x').onclick=()=>{o.hidden=true};
  $('#c_g').onclick=async()=>{const t=$('#c_t').value.trim();if(!t&&!foto)return alert('Añade texto o una foto');const inc=blank();
   Object.assign(inc,{ubicacion:$('#c_u').value.trim(),descripcion:t,titulo:(t.split(/[.\n]/)[0]||'').slice(0,70)||'Captura rápida '+new Date().toLocaleString('es-ES'),fotos:foto?[foto]:[],num:nextNum()});
   if(CFG.sla[inc.severidad])inc.limite=addDays(CFG.sla[inc.severidad]);note(inc,'Incidencia registrada (captura rápida)');await saveInc(inc);await load();o.hidden=true;render();toast('Guardada '+code(inc))}};
 d()}
// ================= formulario =================
let formRes=null;
async function form(inc,isNew,pendInit){
 if(formRes){formRes();formRes=null}
 const done=new Promise(r=>formRes=r);
 const dh=await getDir(),dirName=dh?dh.name:'';let pend=pendInit?[...pendInit]:[];
 const n=!inc||isNew;inc=inc?norm(JSON.parse(JSON.stringify(inc))):blank();if(n)delete inc.id;
 const prev=inc.estado,RO=!canEdit();let plSel=(inc.pin&&inc.pin.plano)||(CFG.planos[0]||{}).id||'';
 let auto=n&&!inc.limite;if(auto&&CFG.sla[inc.severidad])inc.limite=addDays(CFG.sla[inc.severidad]);
 const o=$('#ov');o.hidden=false;
 const fin=()=>{o.hidden=true;badge();if(formRes){formRes();formRes=null}};
 const sel=(id,arr,v)=>`<select id="${id}">${arr.map(x=>`<option ${x===v?'selected':''}>${esc(x)}</option>`).join('')}</select>`;
 const cf=c=>{const v=inc.extra[c.n]??'';const a=`data-cf="${esc(c.n)}"`;return`<label>${esc(c.n)}</label>`+(c.t==='lista'?`<select ${a}><option value=""></option>${(c.o||[]).map(x=>`<option ${x===v?'selected':''}>${esc(x)}</option>`).join('')}</select>`:`<input ${a} type="${c.t==='numero'?'number':c.t==='fecha'?'date':'text'}" value="${esc(v)}">`)};
 const accRow=(a,k)=>`<div class="card ${a.hecha?'done':''}" data-a="${k}"><input class="a_t" placeholder="Acción…" value="${esc(a.texto)}">
  <div class="row" style="margin-top:6px"><select class="a_k">${TIPOS.map(t=>`<option ${t===a.tipo?'selected':''}>${t}</option>`).join('')}</select><input class="a_r" placeholder="Responsable" list="dl_us" value="${esc(a.resp)}"></div>
  <div class="row" style="margin-top:6px;align-items:center"><input type="date" class="a_l" value="${a.limite||''}"><label class="chk"><input type="checkbox" class="a_h" ${a.hecha?'checked':''}>Hecha</label><button class="b d" data-ax="${k}" style="flex:0 0 auto">×</button></div></div>`;
 const fotoImg=(f,k)=>f.startsWith('data:')?`<img src="${f}" data-k="${k}">`:`<img data-s="${esc(f)}" data-k="${k}">`;
 const draw=()=>{const st=o.scrollTop,nv=nivel(score(inc)),pl=CFG.planos.find(p=>p.id===(inc.pin||{}).plano);
 o.innerHTML=`<h1>${n?'Nueva incidencia':code(inc)}</h1>${RO?'<div class="warn">Solo lectura (tu rol no permite editar).</div>':''}
 <label>Título *</label><input id="f_t" value="${esc(inc.titulo)}">
 <label>Descripción</label><div class="row" style="align-items:flex-start"><textarea id="f_d">${esc(inc.descripcion)}</textarea>${micBtn('f_d')}</div>
 <div id="sim"></div>
 <div class="row"><div><label>Categoría</label>${sel('f_c',CFG.categorias,inc.categoria)}</div><div><label>Severidad</label>${sel('f_s',CFG.severidades,inc.severidad)}</div></div>
 <div class="row"><div><label>Estado</label>${sel('f_e',CFG.estados,inc.estado)}</div><div><label>Fecha límite</label><input type="date" id="f_l" value="${inc.limite||''}"></div></div>
 <div class="row"><div><label>Ubicación / equipo</label><input id="f_u" list="dl_eq" value="${esc(inc.ubicacion)}"></div><div><label>Responsable</label><input id="f_a" list="dl_us" value="${esc(inc.asignado)}"></div></div>
 ${datalistEq()}<datalist id="dl_us">${SYNC.userNames().map(x=>`<option value="${esc(x)}">`).join('')}</datalist>
 <label>Reportado por</label><input id="f_r" value="${esc(inc.reportado)}">
 <label>Etiquetas (separadas por comas)</label><input id="f_tg" value="${esc(inc.tags.join(', '))}">
 ${CFG.campos.map(cf).join('')}
 <h2>Riesgo <span class="tag" style="background:${nv[2]};color:#fff">${nv[1]}${score(inc)?' · '+score(inc):''}</span></h2>
 <div class="meta" style="margin-bottom:6px">Toca la celda: Probabilidad (P) × Gravedad (G)${score(inc)?` — P${inc.prob} · G${inc.grav}`:''}</div>${matrizHTML(null,score(inc)?{p:inc.prob,g:inc.grav}:null)}
 <h2>Horas y costes</h2><div class="row"><div><label>Horas dedicadas</label><input id="f_h" type="number" step="0.5" min="0" value="${esc(inc.horas)}"></div><div><label>Materiales / otros (€)</label><input id="f_co" type="number" step="1" min="0" value="${esc(inc.coste)}"></div></div>
 <div class="meta" style="margin-top:4px">Coste total: <b id="f_tot">${eur(coste(inc))}</b> (tarifa ${CFG.tarifa} €/h)</div>
 ${CFG.planos.length?`<h2>Ubicación en plano</h2><div class="row"><select id="f_pl">${CFG.planos.map(p=>`<option value="${p.id}" ${p.id===plSel?'selected':''}>${esc(p.nombre)}</option>`).join('')}</select><button class="b" id="f_pin" style="flex:0 0 auto">📍 Marcar</button>${inc.pin?'<button class="b d" id="f_pinq" style="flex:0 0 auto">×</button>':''}</div><div class="meta" style="margin-top:4px">${inc.pin&&pl?`📍 ${esc(pl.nombre)} (${Math.round(inc.pin.x*100)}%, ${Math.round(inc.pin.y*100)}%)`:'Sin ubicar'}</div>`:''}
 <h2>Fotos</h2><div class="ph">${inc.fotos.map((f,k)=>`<div>${fotoImg(f,k)}<button class="x" data-x="${k}">×</button><button class="an" data-an="${k}">✎</button></div>`).join('')}</div>
 <input type="file" id="f_p" accept="image/*" multiple style="margin-top:8px">
 <h2>Documentación y emails</h2>
 <div class="dz" id="dz">Arrastra aquí documentos o emails (.eml, .msg, PDF…)<br><small>o pulsa para elegirlos</small><input type="file" id="f_ad" multiple hidden></div>
 <div class="meta" style="margin:6px 0">${dirName?`Destino: 📁 ${esc(dirName)}/${n?'INC-xxxx':code(inc)}`:'Sin carpeta configurada: se guardan dentro de la app (máx. 4 MB). Configúrala en Ajustes.'}</div>
 ${pend.map((f,k)=>`<div class="row" style="align-items:center;margin:4px 0"><span class="meta" style="flex:1">⏳ ${esc(f.name)} (se guarda al pulsar Guardar)</span><button class="b d" data-px="${k}" style="flex:0 0 auto">×</button></div>`).join('')}
 ${inc.adjuntos.map((a,k)=>`<div class="row" style="align-items:center;margin:4px 0"><button class="b" data-do="${k}" style="text-align:left;flex:1">${a.email?'✉':'📎'} ${esc(a.n)}${a.email?`<div class="meta">${esc(a.email.asunto)} · ${esc(a.email.de)} · ${esc(a.email.fecha)}</div>`:''}<div class="meta">${a.ruta?'📁 '+esc(a.ruta):(a.p?'☁ en la nube':'dentro de la app')}</div></button><button class="b d" data-dx="${k}" style="flex:0 0 auto">×</button></div>`).join('')}
 <h2>Análisis de causa raíz</h2>
 <details ${inc.porques.some(Boolean)||Object.keys(inc.ishikawa).length?'open':''}><summary>5 porqués · Diagrama de Ishikawa (6M)</summary>
  ${inc.porques.map((p,k)=>`<label>¿Por qué? ${k+1}</label><input data-pq="${k}" value="${esc(p)}">`).join('')}
  <div class="meta" style="margin-top:10px">Causas posibles por categoría (una por línea):</div>${SEIS_M.map(m=>`<label>${m}</label><textarea data-ish="${m}" style="min-height:50px">${esc((inc.ishikawa[m]||[]).join('\n'))}</textarea>`).join('')}</details>
 <label>Causa raíz (conclusión)</label><div class="row" style="align-items:flex-start"><textarea id="f_cr">${esc(inc.causa)}</textarea>${micBtn('f_cr')}</div>
 <h2>Acciones</h2>${inc.acciones.map(accRow).join('')}<button class="b" id="f_aa" style="width:100%">+ Añadir acción</button>
 <h2>💬 Comentarios (${inc.coms.length})</h2>${inc.coms.map(c=>`<div class="log"><small>${esc(c.f)} · ${esc(c.u)}</small><br>${comHtml(c)}</div>`).join('')}
 <div id="sug" class="row wrap" style="gap:4px;margin:4px 0"></div><div class="row" style="align-items:flex-start"><textarea id="f_cm" placeholder="Escribe un comentario… usa @ para mencionar a alguien" style="min-height:54px">${esc(cmDraft)}</textarea><button class="b" id="f_cma" style="flex:0 0 auto">Comentar</button>${micBtn('f_cm')}</div>
 <h2>Seguimiento</h2>${inc.log.slice().reverse().map(l=>`<div class="log"><small>${esc(l.f)}${l.u?' · '+esc(l.u):''}${l.h?' · 🔒':''}</small><br>${esc(l.t)}</div>`).join('')}
 <div class="row"><input id="f_n" placeholder="Añadir nota…"><button class="b" id="f_na" style="flex:0 0 auto">Añadir</button>${micBtn('f_n')}</div>
 ${n?'':'<button class="b" id="f_ver" style="margin-top:8px">🔒 Verificar integridad del seguimiento</button>'}
 <div class="row" style="margin:18px 0 8px"><button class="b p" id="f_g">Guardar</button><button class="b" id="f_x">${RO?'Cerrar':'Cancelar'}</button></div>
 <div class="row wrap" style="margin-bottom:40px">${n?'':'<button class="b" id="f_pdf">PDF</button><button class="b" id="f_8d">Informe 8D</button><button class="b" id="f_sh">Compartir</button><button class="b" id="f_dup">Duplicar</button>'}<button class="b" id="f_tpl">Plantilla</button>${n||!(!SYNC.on()||SYNC.canDelete())?'':'<button class="b d" id="f_del">Borrar</button>'}</div>`;
  o.scrollTop=st;bind()};
 const val=id=>{const e=o.querySelector(id);return e?e.value:''};
 const read=()=>{cmDraft=val('#f_cm');Object.assign(inc,{titulo:val('#f_t').trim(),descripcion:val('#f_d'),categoria:val('#f_c'),severidad:val('#f_s'),estado:val('#f_e'),limite:val('#f_l'),ubicacion:val('#f_u').trim(),asignado:val('#f_a'),reportado:val('#f_r'),causa:val('#f_cr'),horas:val('#f_h'),coste:val('#f_co'),
  tags:val('#f_tg').split(',').map(s=>s.trim().replace(/^#/,'')).filter(Boolean)});
  if(o.querySelector('#f_pl'))plSel=val('#f_pl');
  inc.extra={};o.querySelectorAll('[data-cf]').forEach(e=>{if(e.value)inc.extra[e.dataset.cf]=e.value});
  inc.porques=[...o.querySelectorAll('[data-pq]')].map(e=>e.value);inc.ishikawa={};o.querySelectorAll('[data-ish]').forEach(e=>{const v=e.value.split('\n').map(s=>s.trim()).filter(Boolean);if(v.length)inc.ishikawa[e.dataset.ish]=v});
  inc.acciones=[...o.querySelectorAll('[data-a]')].map(r=>{const old=inc.acciones[+r.dataset.a]||{};const h=r.querySelector('.a_h').checked;return{id:old.id||uid(),texto:r.querySelector('.a_t').value,tipo:r.querySelector('.a_k').value,resp:r.querySelector('.a_r').value,limite:r.querySelector('.a_l').value,hecha:h,fechaHecha:h?(old.fechaHecha||today()):''}})};
 const rd=fn=>async e=>{read();await fn(e);draw()};
 let simT,simList=[],cmDraft='';
 const showSim=()=>{const box=o.querySelector('#sim');if(!box)return;const d={id:inc.id,titulo:val('#f_t'),descripcion:val('#f_d'),categoria:val('#f_c'),ubicacion:val('#f_u'),tags:val('#f_tg').split(',').filter(Boolean),causa:''};
  simList=similares(d);box.innerHTML=simList.length?`<div class="sim"><h4>💡 Incidencias parecidas</h4>${simList.map((x,k)=>`<div style="margin:6px 0"><b>${code(x.i)}</b> ${esc(x.i.titulo)} <span class="meta" style="display:inline">· ${Math.round(x.s*100)}% · ${esc(x.i.estado)}</span>${x.i.causa?`<div class="meta">Causa: ${esc(x.i.causa)}</div>`:''}${x.i.acciones.length?`<div class="meta">Acciones: ${x.i.acciones.slice(0,3).map(a=>esc(a.texto)).join(' · ')}</div>`:''}${RO?'':`<button class="b" data-us="${k}" style="padding:3px 10px;margin-top:4px">Reutilizar causa y acciones</button>`}</div>`).join('')}</div>`:'';
  box.querySelectorAll('[data-us]').forEach(b=>b.onclick=()=>{read();const s=simList[+b.dataset.us].i;if(!inc.causa)inc.causa=s.causa;s.acciones.forEach(a=>inc.acciones.push({id:uid(),texto:a.texto,tipo:a.tipo,resp:'',limite:'',hecha:false}));draw();toast('Acciones copiadas')})};
 const onSev=()=>{const s=val('#f_s');if((auto||!val('#f_l'))&&CFG.sla[s]){o.querySelector('#f_l').value=addDays(CFG.sla[s]);auto=true}};
 const bind=()=>{
  o.querySelectorAll('img[data-s]').forEach(async im=>{im.src=await SYNC.mediaSrc(im.dataset.s)});
  bindMics(o);showSim();
  ['#f_t','#f_d','#f_u'].forEach(id=>{const e=o.querySelector(id);if(e)e.addEventListener('input',()=>{clearTimeout(simT);simT=setTimeout(showSim,400)})});
  $('#f_s').onchange=onSev;$('#f_l').oninput=()=>{auto=false};
  o.querySelectorAll('.rm [data-p]').forEach(c=>c.onclick=()=>{if(RO)return;read();inc.prob=+c.dataset.p;inc.grav=+c.dataset.g;const sv=sevDeNivel(score(inc));if(sv){inc.severidad=sv;if(auto||!inc.limite){if(CFG.sla[sv]){inc.limite=addDays(CFG.sla[sv]);auto=true}}}draw()});
  o.querySelectorAll('#f_h,#f_co').forEach(e=>e.oninput=()=>{o.querySelector('#f_tot').textContent=eur(coste({horas:val('#f_h'),coste:val('#f_co')}))});
  $('#f_p').onchange=rd(async e=>{for(const f of e.target.files)inc.fotos.push(await shrink(f))});
  const dz=$('#dz'),add=fs=>{for(const f of fs)if(f.size>0||f.type)pend.push(f)};
  dz.onclick=()=>$('#f_ad').click();$('#f_ad').onclick=e=>e.stopPropagation();
  $('#f_ad').onchange=rd(async e=>{add(e.target.files)});
  dz.ondragover=e=>{e.preventDefault();dz.classList.add('hot')};dz.ondragleave=()=>dz.classList.remove('hot');
  dz.ondrop=rd(async e=>{e.preventDefault();add(e.dataTransfer.files)});
  o.querySelectorAll('[data-px]').forEach(b=>b.onclick=()=>{read();pend.splice(+b.dataset.px,1);draw()});
  o.querySelectorAll('[data-do]').forEach(b=>b.onclick=()=>openDoc(inc.adjuntos[+b.dataset.do]));
  o.querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>{read();inc.fotos.splice(+b.dataset.x,1);draw()});
  o.querySelectorAll('[data-dx]').forEach(b=>b.onclick=async()=>{read();const a=inc.adjuntos[+b.dataset.dx];
   if(a.ruta&&confirm('¿Borrar también el archivo de la carpeta?\n'+a.ruta)){try{const h=await dirReady(true),[d,f]=a.ruta.split('/');await(await h.getDirectoryHandle(d)).removeEntry(f)}catch(e){alert('No se pudo borrar el archivo: '+e.message)}}
   inc.adjuntos.splice(+b.dataset.dx,1);draw()});
  o.querySelectorAll('[data-an]').forEach(b=>b.onclick=async()=>{read();const r=await annotate(await toData(inc.fotos[+b.dataset.an]));if(r)inc.fotos[+b.dataset.an]=r;draw()});
  o.querySelectorAll('.ph img').forEach(im=>im.onclick=()=>{const w=window.open();if(w)w.document.write(`<img src="${im.src}" style="width:100%">`)});
  if($('#f_pin'))$('#f_pin').onclick=async()=>{read();const r=await colocarPin(plSel,inc.pin);if(r)inc.pin=r;draw()};
  if($('#f_pinq'))$('#f_pinq').onclick=()=>{read();inc.pin=null;draw()};
  $('#f_aa').onclick=()=>{read();inc.acciones.push({id:uid(),texto:'',tipo:'Correctiva',resp:inc.asignado||'',limite:'',hecha:false});draw()};
  o.querySelectorAll('[data-ax]').forEach(b=>b.onclick=()=>{read();inc.acciones.splice(+b.dataset.ax,1);draw()});
  o.querySelectorAll('.a_h').forEach(c=>c.onchange=()=>{read();draw()});
  const addCom=()=>{const t=cmDraft.trim();if(!t)return false;const m=mencionesDe(t);inc.coms.push({id:uid(),f:new Date().toLocaleString('es-ES'),ts:Date.now(),u:userName()||'Yo',t,m});cmDraft='';return m};
  $('#f_cma').onclick=()=>{read();const m=addCom();draw();if(m)toast(m.length?'Se avisará a '+m.join(', ')+' al guardar':'Comentario añadido')};
  $('#f_cm').oninput=e=>{const el=e.target,before=el.value.slice(0,el.selectionStart),mm=before.match(/@([\p{L}\p{N}._ -]{0,30})$/u),box=$('#sug');box.innerHTML='';if(!mm)return;
   const q=mm[1].toLowerCase(),c=candNames().filter(n=>n.toLowerCase().startsWith(q)&&n.toLowerCase()!==q).slice(0,6);
   c.forEach(n=>{const b=document.createElement('button');b.className='b';b.type='button';b.textContent='@'+n;b.onclick=()=>{const pos=el.selectionStart-mm[0].length;el.value=el.value.slice(0,pos)+'@'+n+' '+el.value.slice(el.selectionStart);box.innerHTML='';el.focus()};box.appendChild(b)})};
  $('#f_na').onclick=()=>{const t=val('#f_n').trim();if(!t)return;read();note(inc,t);draw()};
  $('#f_x').onclick=fin;
  $('#f_tpl').onclick=()=>{read();const nombre=prompt('Nombre de la plantilla:',inc.titulo);if(!nombre)return;const d=JSON.parse(JSON.stringify(inc));['id','sid','num','creada','cerrada','fotos','adjuntos','log','estado','limite','causa','porques','ishikawa','horas','coste','pin','rev','pend'].forEach(k=>delete d[k]);d.acciones=d.acciones.map(a=>({texto:a.texto,tipo:a.tipo,resp:a.resp}));CFG.plantillas.push({nombre,datos:d});saveCfg();if(SYNC.on())SYNC.pushConfig().catch(()=>{});toast('Plantilla guardada')};
  if($('#f_ver'))$('#f_ver').onclick=async()=>{const r=await verify(inc);alert(r.ok?'✓ El seguimiento está íntegro: ninguna entrada ha sido alterada.':'✗ La entrada nº '+(r.k+1)+' del seguimiento no coincide con su huella (modificada o sin sellar).')};
  $('#f_g').onclick=async()=>{if(RO)return;read();if(!inc.titulo)return alert('Falta el título');
   addCom();
   if(n){const sim=DATA.filter(i=>inc.ubicacion&&i.ubicacion===inc.ubicacion&&i.categoria===inc.categoria&&i.creada>=addDays(-90));
    if(sim.length&&!confirm(`Hay ${sim.length} incidencia(s) similares (misma categoría y equipo) en 90 días:\n${sim.slice(0,5).map(code).join(', ')}\n\n¿Guardar igualmente?`))return;
    inc.num=nextNum();inc.creada=today();note(inc,'Incidencia registrada')}
   else if(inc.estado!==prev)note(inc,'Estado: '+prev+' → '+inc.estado);
   if(inc.estado===CLOSED()&&inc.acciones.some(a=>!a.hecha)&&!confirm('Hay acciones sin completar. ¿Cerrar igualmente?'))return;
   if(pend.length){try{await storeFiles(inc,pend)}catch(e){return alert('No se pudieron guardar los documentos: '+e.message+'\nLa incidencia no se ha guardado.')}}
   if(inc.estado===CLOSED()&&!inc.cerrada)inc.cerrada=today();if(inc.estado!==CLOSED())inc.cerrada=null;
   await saveInc(inc);await load();fin();render();toast('Guardada '+code(inc))};
  if(!n){
   if($('#f_del'))$('#f_del').onclick=async()=>{if(!confirm('¿Borrar definitivamente?'))return;try{if(SYNC.on())await SYNC.remove(inc);await del(inc.id);await load();fin();render()}catch(e){alert('No se pudo borrar: '+e.message)}};
   $('#f_pdf').onclick=()=>{read();pdf(inc)};$('#f_8d').onclick=()=>{read();pdf8d(inc)};$('#f_sh').onclick=()=>{read();compartir(inc)};
   $('#f_dup').onclick=()=>{read();const c=JSON.parse(JSON.stringify(inc));['id','sid','num','cerrada','rev','pend'].forEach(k=>delete c[k]);Object.assign(c,{sid:uuid(),estado:CFG.estados[0],creada:today(),fotos:[],adjuntos:[],log:[],limite:CFG.sla[c.severidad]?addDays(CFG.sla[c.severidad]):'',titulo:c.titulo+' (copia)',causa:'',porques:['','','','',''],ishikawa:{},horas:'',coste:'',pin:null,acciones:c.acciones.map(a=>({...a,id:uid(),hecha:false,fechaHecha:'',limite:''}))});form(c,true)};
  }
  if(RO)o.querySelectorAll('input,select,textarea,button').forEach(e=>{if(!['f_x','f_pdf','f_8d','f_sh','f_ver'].includes(e.id)&&!e.dataset.do)e.disabled=true});
 };
 draw();return done;
}
// ================= exportar =================
const crcT=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
const crc=b=>{let c=~0;for(let i=0;i<b.length;i++)c=crcT[(c^b[i])&255]^(c>>>8);return(~c)>>>0};
function zip(files){const E=new TextEncoder(),parts=[],cen=[];let off=0;
 for(const[name,txt]of files){const nb=E.encode(name),d=E.encode(txt),c=crc(d);
  const h=new DataView(new ArrayBuffer(30));h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint32(14,c,true);h.setUint32(18,d.length,true);h.setUint32(22,d.length,true);h.setUint16(26,nb.length,true);parts.push(new Uint8Array(h.buffer),nb,d);
  const g=new DataView(new ArrayBuffer(46));g.setUint32(0,0x02014b50,true);g.setUint16(4,20,true);g.setUint16(6,20,true);g.setUint16(8,0x0800,true);g.setUint32(16,c,true);g.setUint32(20,d.length,true);g.setUint32(24,d.length,true);g.setUint16(28,nb.length,true);g.setUint32(42,off,true);cen.push(new Uint8Array(g.buffer),nb);off+=30+nb.length+d.length}
 const cs=cen.reduce((s,x)=>s+x.length,0),e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cs,true);e.setUint32(16,off,true);
 return new Blob([...parts,...cen,new Uint8Array(e.buffer)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})}
const xe=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const colL=k=>{let s='';k++;while(k){s=String.fromCharCode(65+(k-1)%26)+s;k=Math.floor((k-1)/26)}return s};
function sheetXml(rows){const w=rows[0].map((_,c)=>Math.min(60,Math.max(10,...rows.map(r=>Math.min(60,String(r[c]??'').length+2)))));
 return'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+w.map((x,c)=>`<col min="${c+1}" max="${c+1}" width="${x}" customWidth="1"/>`).join('')+'</cols><sheetData>'+
 rows.map((r,i)=>`<row r="${i+1}">`+r.map((v,c)=>`<c r="${colL(c)}${i+1}" t="inlineStr" s="${i?2:1}"><is><t xml:space="preserve">${xe(v)}</t></is></c>`).join('')+'</row>').join('')+'</sheetData></worksheet>'}
function exportXlsx(list,name){
 const cp=CFG.campos.map(c=>c.n);
 const inc=[['Código','Título','Descripción','Categoría','Severidad','Estado','Equipo / ubicación','Responsable','Reportado por','Etiquetas','Creada','Límite','Cerrada','Riesgo (PxG)','Causa raíz','Acciones pend.','Horas','Coste total €',...cp],
  ...list.map(i=>[code(i),i.titulo,i.descripcion,i.categoria,i.severidad,i.estado,i.ubicacion,i.asignado,i.reportado,i.tags.join(', '),i.creada,i.limite,i.cerrada||'',score(i)||'',i.causa,i.acciones.filter(a=>!a.hecha).length,i.horas||'',coste(i)||'',...cp.map(k=>i.extra[k]||'')])];
 const ac=[['Código','Incidencia','Acción','Tipo','Responsable','Límite','Hecha','Fecha hecha'],...list.flatMap(i=>i.acciones.map(a=>[code(i),i.titulo,a.texto,a.tipo,a.resp,a.limite,a.hecha?'Sí':'No',a.fechaHecha||'']))];
 if(ac.length===1)ac.push(['','','','','','','','']);
 const sh=[['Incidencias',inc],['Acciones',ac]],H='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
 dl(zip([['[Content_Types].xml',H+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+sh.map((_,k)=>`<Override PartName="/xl/worksheets/sheet${k+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')+'</Types>'],
  ['_rels/.rels',H+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
  ['xl/workbook.xml',H+'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'+sh.map(([n],k)=>`<sheet name="${n}" sheetId="${k+1}" r:id="rId${k+1}"/>`).join('')+'</sheets></workbook>'],
  ['xl/_rels/workbook.xml.rels',H+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+sh.map((_,k)=>`<Relationship Id="rId${k+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${k+1}.xml"/>`).join('')+`<Relationship Id="rId${sh.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
  ['xl/styles.xml',H+'<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFDE68A"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
  ...sh.map(([,r],k)=>[`xl/worksheets/sheet${k+1}.xml`,sheetXml(r)])]),name+'-'+today()+'.xlsx')}
// ---- calendario .ics (avisos reales en el móvil) ----
function exportIcs(list){
 const E=s=>String(s||'').replace(/\\/g,'\\\\').replace(/;/g,'\;').replace(/,/g,'\\,').replace(/\r?\n/g,'\\n'),F=l=>{let o='';while(l.length>60){o+=l.slice(0,60)+'\r\n ';l=l.slice(60)}return o+l};
 const st=new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z',ev=[];
 const add=(id,f,t,d)=>{const nx=new Date(new Date(f).getTime()+864e5).toISOString().slice(0,10).replace(/-/g,'');ev.push(['BEGIN:VEVENT','UID:'+id+'@incidencias','DTSTAMP:'+st,'DTSTART;VALUE=DATE:'+f.replace(/-/g,''),'DTEND;VALUE=DATE:'+nx,'SUMMARY:'+E(t),'DESCRIPTION:'+E(d),
  'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+E(t),'TRIGGER:-PT15H','END:VALARM','BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+E(t),'TRIGGER:PT9H','END:VALARM','END:VEVENT'])};
 list.filter(isOpen).forEach(i=>{if(i.limite)add((i.sid||i.id)+'-inc',i.limite,`⏰ ${code(i)} ${i.titulo}`,`Fecha límite de la incidencia. Equipo: ${i.ubicacion||'—'}. Responsable: ${i.asignado||'—'}`);
  i.acciones.filter(a=>!a.hecha&&a.limite).forEach(a=>add(a.id,a.limite,`🔧 ${code(i)}: ${a.texto||'acción'}`,`${a.tipo}. Responsable: ${a.resp||'—'}. Incidencia: ${i.titulo}`))});
 if(!ev.length)return alert('No hay fechas límite pendientes que exportar');
 const txt=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Incidencias//ES','CALSCALE:GREGORIAN','METHOD:PUBLISH',...ev.flat(),'END:VCALENDAR'].map(F).join('\r\n')+'\r\n';
 dl(new Blob([txt],{type:'text/calendar'}),'incidencias-fechas.ics');toast(ev.length+' avisos en el calendario')}
// ---- informes PDF ----
const PCSS='body{font:13px Arial;margin:24px;color:#111}h1{font-size:20px;border-bottom:2px solid #f59e0b}h2{font-size:14px;margin:16px 0 4px;background:#eee;padding:3px 6px}td,th{padding:3px 8px;vertical-align:top;text-align:left}table.l{border-collapse:collapse;width:100%}table.l td,table.l th{border:1px solid #bbb}.ft img{width:46%;margin:2px;border:1px solid #ccc}pre{white-space:pre-wrap;font:inherit;margin:0}.sg{display:inline-block;width:30%;margin:30px 1% 0;border-top:1px solid #333;text-align:center;font-size:11px;padding-top:3px}';
function printWin(title,body){const w=window.open('','_blank');if(!w)return alert('El navegador bloqueó la ventana. Permite ventanas emergentes.');w.document.write('<p style="font:14px Arial">Generando informe…</p>');
 Promise.resolve(body).then(h=>{w.document.open();w.document.write(`<html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${PCSS}</style></head><body>${h}<script>setTimeout(()=>print(),600)<\/script></body></html>`);w.document.close()}).catch(e=>{w.document.body.textContent='Error: '+e.message})}
const hdr=()=>`<div style="display:flex;align-items:center;gap:12px;margin-bottom:8px">${CFG.logo?`<img src="${CFG.logo}" style="height:46px;width:auto">`:''}<b style="font-size:16px">${esc(CFG.empresa)}</b></div>`;
function fishbone(ish,efecto){
 const wrap=(t,n)=>{const w=[];let l='';String(t).split(' ').forEach(p=>{if((l+' '+p).trim().length>n){w.push(l);l=p}else l=(l+' '+p).trim()});if(l)w.push(l);return w.slice(0,4)};
 let s=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 820 400" width="100%" font-family="Arial" font-size="11"><line x1="20" y1="200" x2="650" y2="200" stroke="#333" stroke-width="3"/><polygon points="652,200 640,193 640,207" fill="#333"/><rect x="655" y="150" width="155" height="100" fill="#fef3c7" stroke="#f59e0b" stroke-width="2" rx="6"/>`;
 wrap(efecto||'Problema',22).forEach((l,k)=>s+=`<text x="662" y="${176+k*16}" font-weight="bold">${esc(l)}</text>`);
 SEIS_M.forEach((c,k)=>{const top=k<3,x=20+(k%3)*210;
  s+=`<text x="${x}" y="${top?18:392}" font-weight="bold" fill="#b45309" font-size="12">${c}</text><line x1="${x+85}" y1="${top?108:292}" x2="${x+135}" y2="200" stroke="#555" stroke-width="2"/>`;
  (ish[c]||[]).slice(0,5).forEach((t,j)=>s+=`<text x="${x}" y="${top?36+j*14:306+j*14}">• ${esc(t.slice(0,30))}</text>`)});
 return s+'</svg>'}
const accTable=a=>a.length?`<table class="l"><tr><th>Acción</th><th>Responsable</th><th>Límite</th><th>Hecha</th></tr>${a.map(x=>`<tr><td>${esc(x.texto)}</td><td>${esc(x.resp)}</td><td>${fmt(x.limite)}</td><td>${x.hecha?'Sí '+fmt(x.fechaHecha):'No'}</td></tr>`).join('')}</table>`:'<div>—</div>';
const rootHtml=i=>`${i.porques.some(Boolean)?'<b>5 porqués</b><ol>'+i.porques.filter(Boolean).map(p=>`<li>${esc(p)}</li>`).join('')+'</ol>':''}${Object.keys(i.ishikawa).length?fishbone(i.ishikawa,i.titulo):''}<pre>${esc(i.causa)}</pre>`;
const riesgoTxt=i=>score(i)?`${nivel(score(i))[1]} (P${i.prob} × G${i.grav} = ${score(i)})`:'Sin evaluar';
const pinTxt=i=>{const p=CFG.planos.find(x=>x.id===(i.pin||{}).plano);return p?`${p.nombre} (${Math.round(i.pin.x*100)}%, ${Math.round(i.pin.y*100)}%)`:'—'};
function pdf(i){printWin(code(i),(async()=>{const ft=await Promise.all(i.fotos.map(toData));
 return hdr()+`<h1>${code(i)} · ${esc(i.titulo)}</h1><table><tr><td><b>Categoría</b></td><td>${esc(i.categoria)}</td><td><b>Severidad</b></td><td>${esc(i.severidad)}</td></tr>
 <tr><td><b>Estado</b></td><td>${esc(i.estado)}</td><td><b>Equipo / ubicación</b></td><td>${esc(i.ubicacion)}</td></tr>
 <tr><td><b>Reportado</b></td><td>${esc(i.reportado)} (${fmt(i.creada)})</td><td><b>Responsable</b></td><td>${esc(i.asignado)}</td></tr>
 <tr><td><b>Límite</b></td><td>${fmt(i.limite)}</td><td><b>Cierre</b></td><td>${fmt(i.cerrada)}</td></tr>
 <tr><td><b>Riesgo</b></td><td>${riesgoTxt(i)}</td><td><b>Coste</b></td><td>${coste(i)?eur(coste(i))+' ('+(i.horas||0)+' h)':'—'}</td></tr>
 ${i.pin?`<tr><td><b>Plano</b></td><td colspan="3">${esc(pinTxt(i))}</td></tr>`:''}${i.tags.length?`<tr><td><b>Etiquetas</b></td><td colspan="3">${esc(i.tags.join(', '))}</td></tr>`:''}
 ${CFG.campos.filter(c=>i.extra[c.n]).map(c=>`<tr><td><b>${esc(c.n)}</b></td><td colspan="3">${esc(i.extra[c.n])}</td></tr>`).join('')}</table>
 <h2>Descripción</h2><pre>${esc(i.descripcion)}</pre><h2>Análisis de causa raíz</h2>${rootHtml(i)}<h2>Acciones</h2>${accTable(i.acciones)}
 ${i.adjuntos.length?'<h2>Documentación</h2>'+i.adjuntos.map(a=>esc(a.n)).join(', '):''}${ft.length?'<h2>Fotos</h2><div class="ft">'+ft.map(f=>`<img src="${f}">`).join('')+'</div>':''}
 <h2>Seguimiento</h2>${i.log.map(l=>`<div><b>${esc(l.f)}</b>${l.u?' ('+esc(l.u)+')':''} ${esc(l.t)}</div>`).join('')}${i.coms.length?'<h2>Comentarios</h2>'+i.coms.map(c=>`<div><b>${esc(c.f)}</b> (${esc(c.u)}) ${esc(c.t)}</div>`).join(''):''}`})())}
function pdf8d(i){printWin('8D '+code(i),(async()=>{const ft=await Promise.all(i.fotos.map(toData)),by=t=>i.acciones.filter(a=>a.tipo===t);
 const D=(k,t,b)=>`<h2>D${k} · ${t}</h2>${b}`;
 return hdr()+`<h1>Informe 8D · ${code(i)} · ${esc(i.titulo)}</h1><div>Fecha: ${fmt(i.creada)} · Estado: ${esc(i.estado)} · Riesgo: ${riesgoTxt(i)}</div>`+
 D(1,'Equipo de trabajo',`<div>Reportado por: ${esc(i.reportado)||'—'} · Responsable: ${esc(i.asignado)||'—'}</div>`)+
 D(2,'Descripción del problema',`<pre>${esc(i.descripcion)}</pre><div>Equipo / ubicación: ${esc(i.ubicacion)||'—'}${i.pin?' · Plano: '+esc(pinTxt(i)):''}</div>${ft.length?'<div class="ft">'+ft.map(f=>`<img src="${f}">`).join('')+'</div>':''}`)+
 D(3,'Acciones de contención',accTable(by('Contención')))+D(4,'Análisis de causa raíz',rootHtml(i))+
 D(5,'Acciones correctivas',accTable(by('Correctiva')))+D(6,'Implementación y verificación de eficacia',accTable(by('Verificación')))+
 D(7,'Prevención de la recurrencia',accTable(by('Preventiva')))+
 D(8,'Cierre y reconocimiento',`<div>Fecha de cierre: ${fmt(i.cerrada)} · Coste total: ${coste(i)?eur(coste(i)):'—'}</div><div><span class="sg">${esc(CFG.firma)||'Responsable'}</span><span class="sg">Calidad</span><span class="sg">Cliente / Dirección</span></div>`)})())}
function informe(list){
 const ab=list.filter(isOpen),f=[filt.cat,filt.modo==='lista'&&filt.estado,filt.desde&&'desde '+fmt(filt.desde),filt.hasta&&'hasta '+fmt(filt.hasta),filt.modo==='lista'&&filt.abiertas&&'solo abiertas',filt.resp&&'resp. '+filt.resp,filt.venc&&filt.venc,filt.mis&&'mis incidencias'].filter(Boolean).join(' · ')||'sin filtros';
 printWin('Informe de incidencias',hdr()+`<h1>Informe de incidencias</h1><div>${new Date().toLocaleDateString('es-ES')} · ${esc(f)}</div>
 <h2>Resumen</h2><table><tr><td><b>Total</b></td><td>${list.length}</td><td><b>Abiertas</b></td><td>${ab.length}</td><td><b>Vencidas</b></td><td>${ab.filter(isLate).length}</td><td><b>Cerradas</b></td><td>${list.length-ab.length}</td><td><b>Coste</b></td><td>${eur(list.reduce((s,i)=>s+coste(i),0))}</td></tr></table>
 <h2>Detalle</h2><table class="l"><tr><th>Código</th><th>Título</th><th>Equipo</th><th>Categoría</th><th>Sev.</th><th>Estado</th><th>Responsable</th><th>Creada</th><th>Límite</th><th>Coste</th></tr>
 ${list.map(i=>`<tr><td>${code(i)}</td><td>${esc(i.titulo)}</td><td>${esc(i.ubicacion)}</td><td>${esc(i.categoria)}</td><td>${esc(i.severidad)}</td><td>${esc(i.estado)}</td><td>${esc(i.asignado)}</td><td>${fmt(i.creada)}</td><td${isLate(i)?' style="color:#c00;font-weight:bold"':''}>${fmt(i.limite)}</td><td>${coste(i)?eur(coste(i)):''}</td></tr>`).join('')}</table>`)}
async function compartir(i){
 const txt=`${code(i)} · ${i.titulo}\nEstado: ${i.estado} · Severidad: ${i.severidad} · Riesgo: ${riesgoTxt(i)}\nEquipo: ${i.ubicacion||'—'} · Responsable: ${i.asignado||'—'}\nLímite: ${fmt(i.limite)}\n\n${i.descripcion}\n\nCausa raíz: ${i.causa||'—'}\nAcciones:\n${i.acciones.map(a=>`- [${a.hecha?'x':' '}] ${a.texto} (${a.tipo}${a.resp?', '+a.resp:''}${a.limite?', '+fmt(a.limite):''})`).join('\n')||'—'}`;
 try{const files=await Promise.all(i.fotos.slice(0,5).map(async(f,k)=>new File([await(await fetch(await toData(f))).blob()],`${code(i)}-${k+1}.jpg`,{type:'image/jpeg'})));
  const d={title:code(i),text:txt};if(files.length&&navigator.canShare&&navigator.canShare({files}))d.files=files;
  if(navigator.share)return await navigator.share(d);await navigator.clipboard.writeText(txt);alert('Resumen copiado al portapapeles')}catch(e){if(e.name!=='AbortError')alert('No se pudo compartir: '+e.message)}}
// ================= avisos y arranque =================
function avisos(){avisoMenciones();if(!('Notification' in window)||Notification.permission!=='granted')return;
 const lim=addDays(CFG.avisoDias);let v=0,p=0;
 DATA.filter(isOpen).forEach(i=>{if(i.limite&&i.limite<=lim){i.limite<today()?v++:p++}i.acciones.forEach(a=>{if(!a.hecha&&a.limite&&a.limite<=lim){a.limite<today()?v++:p++}})});
 const k='inc_aviso_'+today()+'_'+v+'_'+p;if(!(v+p)||localStorage.getItem(k))return;localStorage.setItem(k,1);
 new Notification('Gestión y control de incidencias',{body:`${v} vencidas, ${p} próximas a vencer (incidencias y acciones)`,icon:'icon.svg'})}
async function boot(){
 await open();if(!localStorage.getItem('inc_first'))localStorage.setItem('inc_first',today());
 applyTheme();matchMedia('(prefers-color-scheme: light)').addEventListener?.('change',applyTheme);
 document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{view=b.dataset.v;if(view!=='equipo')history.replaceState(null,'',location.pathname);document.body.classList.remove('menu');render();scrollTo(0,0)});
 $('#tema').onchange=e=>{CFG.tema=e.target.value;saveCfg();applyTheme();if(view==='ajustes'&&$('#c_tema'))$('#c_tema').value=CFG.tema};
 $('#burger').onclick=()=>document.body.classList.toggle('menu');$('#scrim').onclick=()=>document.body.classList.remove('menu');
 document.documentElement.style.setProperty('--hh',document.querySelector('header').offsetHeight+'px');
 $('#fab').onclick=menuNueva;
 const mn=$('#main'),isF=e=>[...(e.dataTransfer?.types||[])].includes('Files');
 mn.addEventListener('dragover',e=>{if(view==='lista'&&canEdit()&&isF(e)){e.preventDefault();mn.classList.add('hot')}});mn.addEventListener('dragleave',()=>mn.classList.remove('hot'));
 mn.addEventListener('drop',e=>{mn.classList.remove('hot');if(view==='lista'&&canEdit()&&e.dataTransfer.files.length){e.preventDefault();clasificar(e.dataTransfer.files)}});
 addEventListener('hashchange',()=>{applyHash();render()});
 if(SYNC.on())await SYNC.init();else await lockGate();
 await load();applyHash();render();avisos();setInterval(avisos,6e5);
 if(SYNC.on()){const pull=()=>SYNC.pull().then(ch=>ch&&load().then(()=>{if($('#ov').hidden)render()})).catch(()=>{});pull();setInterval(()=>{if(!document.hidden)pull()},60000);addEventListener('online',pull)}
}
boot();
if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js');
