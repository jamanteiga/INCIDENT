// Modo multiusuario opcional: Supabase (login email+contraseña, roles, sincronización). Sin dependencias.
const SYNC=(()=>{
 const J=(k,d=null)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}};
 let conf=J('inc_sb'),ses=J('inc_ses'),prof=J('inc_prof'),users=J('inc_users',[]);
 const on=()=>!!(conf&&conf.url&&conf.key),sv=()=>{localStorage.setItem('inc_ses',JSON.stringify(ses));localStorage.setItem('inc_prof',JSON.stringify(prof))};
 const rol=()=>prof?prof.rol:'VISOR';
 async function api(path,o={}){
  if(!o.anon&&!o.noRefresh&&ses&&ses.refresh_token&&ses.expires_at<Date.now()/1000+30)await refresh().catch(()=>{});
  const h={apikey:conf.key,Authorization:'Bearer '+(!o.anon&&ses?ses.access_token:conf.key),...(o.headers||{})};
  const blob=o.body instanceof Blob;if(o.body!==undefined&&!blob)h['Content-Type']='application/json';
  const r=await fetch(conf.url.replace(/\/$/,'')+path,{method:o.method||'GET',headers:h,body:o.body===undefined?undefined:(blob?o.body:JSON.stringify(o.body))});
  if(r.status===401&&!o.retried&&!o.anon&&ses&&ses.refresh_token){if(await refresh().then(()=>true,()=>false))return api(path,{...o,retried:true})}
  if(!r.ok){let j={};try{j=await r.json()}catch{}const e=new Error(j.message||j.msg||j.error_description||j.error||('HTTP '+r.status));e.status=r.status;e.code=j.code;throw e}
  if(o.raw)return r;const t=await r.text();return t?JSON.parse(t):null}
 async function setSes(t){ses={access_token:t.access_token,refresh_token:t.refresh_token,expires_at:t.expires_at||Math.floor(Date.now()/1000)+(t.expires_in||3600),user:{id:t.user.id,email:t.user.email}};}
 async function refresh(){const t=await api('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:ses.refresh_token},anon:true,noRefresh:true});await setSes(t);sv()}
 async function loadProfile(){const r=await api('/rest/v1/profiles?select=*&id=eq.'+ses.user.id);prof=r&&r[0]?{id:r[0].id,email:r[0].email||ses.user.email,nombre:r[0].nombre||'',rol:r[0].rol}:{id:ses.user.id,email:ses.user.email,nombre:'',rol:'VISOR'};sv()}
 async function loadUsers(){try{users=await api('/rest/v1/profiles?select=id,email,nombre,rol&order=nombre');localStorage.setItem('inc_users',JSON.stringify(users))}catch{}}
 async function login(email,pw){const t=await api('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password:pw},anon:true,noRefresh:true});await setSes(t);await loadProfile();await loadUsers()}
 function loginUI(msg){return new Promise(res=>{const o=document.createElement('div');o.className='ov';o.style.zIndex=60;
  o.innerHTML=`<h1>⚠ Gestión y control de incidencias</h1><div class="meta" style="margin-bottom:10px">Acceso multiusuario</div><label>Correo electrónico</label><input id="sl_u" type="email" autocomplete="username"><label>Contraseña</label><input id="sl_p" type="password" autocomplete="current-password">
   <div class="meta" id="sl_e" style="color:var(--bad);margin:8px 0">${msg||''}</div><button class="b p" id="sl_g" style="width:100%">Entrar</button>
   <button class="b" id="sl_off" style="width:100%;margin-top:30px">Desactivar multiusuario en este dispositivo</button>`;
  document.body.appendChild(o);const go=async()=>{$('#sl_e').textContent='';try{await login($('#sl_u').value.trim(),$('#sl_p').value);o.remove();res()}catch(e){$('#sl_e').textContent=e instanceof TypeError?'Sin conexión con el servidor':(e.message==='Invalid login credentials'?'Correo o contraseña incorrectos':e.message)}};
  o.querySelector('#sl_g').onclick=go;o.querySelector('#sl_p').onkeydown=e=>{if(e.key==='Enter')go()};
  o.querySelector('#sl_off').onclick=()=>{if(confirm('Se volverá al modo local en este dispositivo. Los datos descargados se conservan.')){localStorage.removeItem('inc_sb');localStorage.removeItem('inc_ses');localStorage.removeItem('inc_prof');location.reload()}}})}
 async function init(){
  if(ses){try{if(ses.expires_at<Date.now()/1000+30)await refresh();await loadProfile();await loadUsers();return}
   catch(e){if(e instanceof TypeError&&prof)return;ses=null;prof=null;sv()}}
  await loginUI()}
 const strip=i=>{const d=JSON.parse(JSON.stringify(i));['id','rev','pend','sid'].forEach(k=>delete d[k]);return d};
 const enc=p=>p.split('/').map(encodeURIComponent).join('/');
 const mcache=new Map();
 async function uploadBlob(path,blob){await api('/storage/v1/object/incidencias/'+enc(path),{method:'POST',body:blob,headers:{'Content-Type':blob.type||'application/octet-stream','x-upsert':'true'}});try{await metaPut('media:'+path,blob)}catch{}mcache.set(path,URL.createObjectURL(blob))}
 async function mediaSrc(s){if(!s||!s.startsWith('sb:'))return s;const p=s.slice(3);if(mcache.has(p))return mcache.get(p);let u='';
  try{const b=await(await api('/storage/v1/object/authenticated/incidencias/'+enc(p),{raw:true})).blob();try{await metaPut('media:'+p,b)}catch{}u=URL.createObjectURL(b)}catch{const b=await metaGet('media:'+p);if(b)u=URL.createObjectURL(b)}
  if(u)mcache.set(p,u);return u}
 async function uploadMedia(inc){
  for(let k=0;k<inc.fotos.length;k++){const f=inc.fotos[k];if(f.startsWith('data:')){const p=`${inc.sid}/foto-${Math.random().toString(36).slice(2,8)}.jpg`;await uploadBlob(p,await(await fetch(f)).blob());inc.fotos[k]='sb:'+p}}
  for(const a of inc.adjuntos){if(a.d){const p=`${inc.sid}/${Math.random().toString(36).slice(2,6)}-${a.n.replace(/[^\w.\-]+/g,'_')}`;await uploadBlob(p,await(await fetch(a.d)).blob());a.p=p;delete a.d}}}
 const nextNumServer=async()=>{const r=await api('/rest/v1/incidencias?select=num&order=num.desc&limit=1');return(r&&r[0]?r[0].num:0)+1};
 async function push(inc){
  if(!ses)throw new Error('Sin sesión');await uploadMedia(inc);let row;
  if(inc.rev==null){
   for(let t=0;t<6;t++){try{row=(await api('/rest/v1/incidencias',{method:'POST',body:{id:inc.sid,num:inc.num,data:strip(inc)},headers:{Prefer:'return=representation'}}))[0];break}
    catch(e){if(e.code==='23505'||e.status===409){if(/pkey/.test(e.message)){row=(await api('/rest/v1/incidencias?id=eq.'+inc.sid))[0];break}inc.num=await nextNumServer();continue}throw e}}
   if(!row)throw new Error('No se pudo asignar número de incidencia')}
  else{const r=await api(`/rest/v1/incidencias?id=eq.${inc.sid}&rev=eq.${inc.rev}`,{method:'PATCH',body:{data:strip(inc),num:inc.num},headers:{Prefer:'return=representation'}});row=r&&r[0];
   if(!row){const cur=(await api('/rest/v1/incidencias?id=eq.'+inc.sid))[0];
    if(!cur)throw new Error('La incidencia ya no existe en el servidor');
    if(confirm(`Otro usuario modificó ${code(inc)} mientras la editabas.\nAceptar = sobrescribir con tus cambios\nCancelar = descartar los tuyos y quedarte con la versión del servidor`)){row=(await api('/rest/v1/incidencias?id=eq.'+inc.sid,{method:'PATCH',body:{data:strip(inc),num:inc.num},headers:{Prefer:'return=representation'}}))[0]}
    else{await put(Object.assign(norm(cur.data),{id:inc.id,sid:cur.id,num:cur.num,rev:cur.rev,pend:false}));return}}}
  inc.rev=row.rev;inc.num=row.num;inc.pend=false;await put(inc)}
 async function pull(){
  if(!ses)return false;let ch=false;
  try{await loadProfile()}catch(e){if(!(e instanceof TypeError))throw e;return false}
  try{const c=await api('/rest/v1/config?select=data&id=eq.1');if(c&&c[0]){const d=c[0].data||{};let diff=false;SHARED.forEach(k=>{if(k in d&&JSON.stringify(CFG[k])!==JSON.stringify(d[k])){CFG[k]=d[k];diff=true}});if(diff){saveCfg();ch=true}}}catch{}
  const rows=await api('/rest/v1/incidencias?select=id,num,rev,data&order=num'),loc=await all(),by=new Map(loc.map(i=>[i.sid,i])),seen=new Set();
  for(const r of rows){seen.add(r.id);const l=by.get(r.id);
   if(!l){await put(Object.assign(r.data,{sid:r.id,num:r.num,rev:r.rev,pend:false}));ch=true}
   else if(l.rev!=null&&!l.pend&&l.rev!==r.rev){await put(Object.assign(r.data,{id:l.id,sid:r.id,num:r.num,rev:r.rev,pend:false}));ch=true}}
  for(const l of loc)if(l.rev!=null&&!l.pend&&!seen.has(l.sid)){await del(l.id);ch=true}
  for(const l of loc.filter(x=>x.pend&&canEdit())){try{await push(norm(l));ch=true}catch(e){if(!(e instanceof TypeError))console.warn('push',e.message)}}
  await loadUsers();return ch}
 async function remove(inc){if(inc.rev==null)return;await api('/rest/v1/incidencias?id=eq.'+inc.sid,{method:'DELETE'})}
 async function docsPull(){const r=await api('/rest/v1/docs_equipo?select=id,equipo,data&order=created_at');return(r||[]).map(x=>({...x.data,id:x.id,equipo:x.equipo}))}
 async function docsPush(e){const{id,equipo,...data}=e;await api('/rest/v1/docs_equipo',{method:'POST',body:{id,equipo,data},headers:{Prefer:'return=minimal'}})}
 async function docsDel(id){await api('/rest/v1/docs_equipo?id=eq.'+id,{method:'DELETE'})}
 async function pushConfig(){const d={};SHARED.forEach(k=>d[k]=CFG[k]);await api('/rest/v1/config?on_conflict=id',{method:'POST',body:{id:1,data:d},headers:{Prefer:'resolution=merge-duplicates,return=minimal'}})}
 function settingsCard(el){
  if(!on()){el.innerHTML=`<div class="card"><b>Modo multiusuario (Supabase)</b><div class="meta" style="margin:6px 0">Varios usuarios con correo y contraseña, roles y datos compartidos. Requiere un proyecto Supabase con el script <code>schema.sql</code> ejecutado.</div>
   <label>URL del proyecto</label><input id="sb_u" placeholder="https://xxxx.supabase.co"><label>Clave anon public</label><input id="sb_k" placeholder="eyJ..." autocomplete="off">
   <button class="b" id="sb_a" style="margin-top:8px">Activar multiusuario</button></div>`;
   el.querySelector('#sb_a').onclick=()=>{const u=el.querySelector('#sb_u').value.trim(),k=el.querySelector('#sb_k').value.trim();if(!/^(https:\/\/.+|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)/.test(u)||k.length<20)return alert('Indica la URL (https://…) y la clave anon public');
    if(!confirm('Se pedirá iniciar sesión. Tus datos locales NO se pierden: podrás subirlos al servidor después.'))return;localStorage.setItem('inc_sb',JSON.stringify({url:u,key:k}));location.reload()};return}
  const u=SYNC.user();all().then(loc=>{const unsynced=loc.filter(i=>i.rev==null).length;
   el.innerHTML=`<div class="card"><b>Multiusuario</b><div class="meta" style="margin:6px 0">Sesión: ${esc(u?u.email:'—')} · rol <b>${esc(rol())}</b> · ${esc(conf.url)}</div>
   <div class="row wrap"><button class="b" id="sb_s">Sincronizar ahora</button><button class="b" id="sb_o">Cerrar sesión</button><button class="b d" id="sb_d">Desactivar</button></div>
   ${unsynced&&canEdit()?`<div class="warn" style="margin-top:10px">Hay ${unsynced} incidencia(s) locales que no están en el servidor.<br><button class="b p" id="sb_up">Subir al servidor</button></div>`:''}
   ${rol()==='ADMIN'?`<h2>Usuarios</h2>${users.map(x=>`<div class="card" data-u="${x.id}"><div class="meta">${esc(x.email||'')}</div><div class="row" style="margin-top:6px"><input class="un" value="${esc(x.nombre||'')}" placeholder="Nombre"><select class="ur">${['ADMIN','USUARIO','VISOR'].map(r=>`<option ${x.rol===r?'selected':''}>${r}</option>`).join('')}</select><button class="b ug" style="flex:0 0 auto">Guardar</button></div></div>`).join('')}
    <div class="meta">Para crear un usuario: Supabase → Authentication → Users → Add user (correo y contraseña). Aparecerá aquí con rol USUARIO.</div>`:''}</div>`;
   el.querySelector('#sb_s').onclick=async()=>{try{await SYNC.pull();await load();render();toast('Sincronizado')}catch(e){alert('No se pudo sincronizar: '+e.message)}};
   el.querySelector('#sb_o').onclick=()=>{ses=null;prof=null;localStorage.removeItem('inc_ses');localStorage.removeItem('inc_prof');location.reload()};
   el.querySelector('#sb_d').onclick=()=>{if(confirm('Volver al modo local en este dispositivo? Los datos descargados se conservan.')){['inc_sb','inc_ses','inc_prof'].forEach(k=>localStorage.removeItem(k));location.reload()}};
   if(el.querySelector('#sb_up'))el.querySelector('#sb_up').onclick=async()=>{let n=0;try{for(const i of(await all()).filter(x=>x.rev==null)){await push(norm(i));n++}}catch(e){alert('Error subiendo: '+e.message)}await load();render();toast(n+' subida(s)')};
   el.querySelectorAll('.ug').forEach(b=>b.onclick=async()=>{const c=b.closest('[data-u]');try{await api('/rest/v1/profiles?id=eq.'+c.dataset.u,{method:'PATCH',body:{nombre:c.querySelector('.un').value.trim(),rol:c.querySelector('.ur').value}});await loadUsers();toast('Usuario actualizado')}catch(e){alert('No se pudo guardar: '+e.message)}})})}
 return{on,ready:()=>!!ses,user:()=>ses&&prof?{id:prof.id,email:prof.email,nombre:prof.nombre,rol:prof.rol}:null,canEdit:()=>['ADMIN','USUARIO'].includes(rol()),canDelete:()=>rol()==='ADMIN',isAdmin:()=>rol()==='ADMIN',
  init,pull,push,remove,pushConfig,docsPull,docsPush,docsDel,mediaSrc,uploadBlob,userNames:()=>users.map(u=>u.nombre||u.email).filter(Boolean),settingsCard};
})();
