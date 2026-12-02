// Generador del informe periódico. Sin dependencias: lo usan la app (script clásico)
// y la función de servidor supabase/functions/informe (import "./informe.js").
const INFORME=(()=>{
 const E=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 const D=iso=>new Date(iso+'T00:00:00Z');
 const addD=(iso,n)=>new Date(D(iso).getTime()+n*864e5).toISOString().slice(0,10);
 const diff=(a,b)=>Math.round((D(b)-D(a))/864e5);
 const fmtD=d=>d?d.split('-').reverse().join('/'):'—';
 const eur=n=>(+n||0).toLocaleString('es-ES',{maximumFractionDigits:0})+' €';
 const p2=n=>String(n).padStart(2,'0');

 function periodo(freq,hoy){
  if(freq==='mensual'){const[y,m]=hoy.split('-').map(Number),py=m===1?y-1:y,pm=m===1?12:m-1;
   return{desde:`${py}-${p2(pm)}-01`,hasta:addD(`${y}-${p2(m)}-01`,-1),etiqueta:'mensual'}}
  return{desde:addD(hoy,-7),hasta:addD(hoy,-1),etiqueta:'semanal'}}

 function build(data,cfg,o){
  cfg=cfg||{};const hoy=o.hoy,{desde,hasta,etiqueta}=periodo(o.freq||'semanal',hoy);
  const est=cfg.estados&&cfg.estados.length?cfg.estados:['Abierta','En análisis','En resolución','Verificación','Cerrada'],CL=est[est.length-1];
  const sev=cfg.severidades&&cfg.severidades.length?cfg.severidades:['Baja','Media','Alta','Crítica'],crit=sev[sev.length-1],tar=+cfg.tarifa||0;
  const code=i=>'INC-'+String(i.num||0).padStart(4,'0'),open=i=>i.estado!==CL,late=i=>open(i)&&i.limite&&i.limite<hoy;
  const cost=i=>(+i.horas||0)*tar+(+i.coste||0),inP=(d,a,b)=>!!d&&d>=a&&d<=b,acc=i=>i.acciones||[];
  const len=diff(desde,hasta)+1,pd=addD(desde,-len),ph=addD(desde,-1);
  const cre=data.filter(i=>inP(i.creada,desde,hasta)),cer=data.filter(i=>inP(i.cerrada,desde,hasta)),
   creP=data.filter(i=>inP(i.creada,pd,ph)).length,cerP=data.filter(i=>inP(i.cerrada,pd,ph)).length,
   ab=data.filter(open),ven=ab.filter(late),prox=ab.filter(i=>i.limite&&i.limite>=hoy&&i.limite<=addD(hoy,7)),
   accV=ab.reduce((n,i)=>n+acc(i).filter(a=>!a.hecha&&a.limite&&a.limite<hoy).length,0),
   tm=cer.length?(cer.reduce((s,i)=>s+Math.max(0,diff(i.creada,i.cerrada)),0)/cer.length).toFixed(1):'—',
   coste=cre.reduce((s,i)=>s+cost(i),0),crits=ab.filter(i=>i.severidad===crit);
  const top=(arr,f,n=5)=>Object.entries(arr.reduce((m,i)=>{const k=f(i);if(k)m[k]=(m[k]||0)+1;return m},{})).sort((a,b)=>b[1]-a[1]).slice(0,n);
  const eq=top(cre,i=>(i.ubicacion||'').trim()),ct=top(cre,i=>i.categoria),rs=top(ab,i=>i.asignado||'(sin asignar)');
  const fl=(n,p)=>n===p?'=':(n>p?'▲ ':'▼ ')+Math.abs(n-p)+' vs periodo anterior';
  const emp=cfg.empresa?' · '+cfg.empresa:'';
  const asunto=`Informe ${etiqueta} de incidencias · ${fmtD(desde)} – ${fmtD(hasta)}${emp}`;
  const venL=ven.sort((a,b)=>a.limite<b.limite?-1:1).slice(0,15);
  const kp=[['Creadas',cre.length,fl(cre.length,creP)],['Cerradas',cer.length,fl(cer.length,cerP)],['Abiertas',ab.length,''],['Vencidas',ven.length,''],['Vencen en 7 días',prox.length,''],['Acciones vencidas',accV,'']];
  const T=(h,rows)=>rows.length?`<table style="border-collapse:collapse;width:100%;font-size:13px"><tr>${h.map(x=>`<th style="text-align:left;border-bottom:2px solid #f59e0b;padding:4px 6px">${x}</th>`).join('')}</tr>${rows.map(r=>`<tr>${r.map(x=>`<td style="border-bottom:1px solid #ddd;padding:4px 6px">${x}</td>`).join('')}</tr>`).join('')}</table>`:'<div style="color:#666;font-size:13px">Sin datos</div>';
  const H=t=>`<h3 style="margin:18px 0 6px;font-size:15px;color:#b45309">${t}</h3>`;
  const html=`<div style="font-family:Arial,sans-serif;max-width:680px;margin:auto;color:#111"><h2 style="margin:0 0 4px">${E(asunto)}</h2><div style="color:#666;font-size:12px">Generado el ${fmtD(hoy)}</div>
<table style="width:100%;border-collapse:separate;border-spacing:6px;margin-top:10px"><tr>${kp.slice(0,3).map(k=>`<td style="background:#f1f5f9;border-radius:8px;padding:10px;text-align:center"><div style="font-size:24px;font-weight:bold">${k[1]}</div><div style="font-size:12px">${k[0]}</div><div style="font-size:11px;color:#666">${E(k[2])}</div></td>`).join('')}</tr><tr>${kp.slice(3).map(k=>`<td style="background:${k[1]?'#fee2e2':'#f1f5f9'};border-radius:8px;padding:10px;text-align:center"><div style="font-size:24px;font-weight:bold">${k[1]}</div><div style="font-size:12px">${k[0]}</div></td>`).join('')}</tr></table>
<div style="font-size:13px;margin-top:6px">Días medios de cierre (cerradas del periodo): <b>${tm}</b> · Coste de las incidencias creadas en el periodo: <b>${eur(coste)}</b></div>
${H('Incidencias vencidas')}${T(['Código','Título','Responsable','Límite','Retraso'],venL.map(i=>[code(i),E(i.titulo),E(i.asignado||'—'),fmtD(i.limite),diff(i.limite,hoy)+' d']))}${ven.length>venL.length?`<div style="font-size:12px;color:#666">… y ${ven.length-venL.length} más</div>`:''}
${H('Abiertas de severidad '+E(crit))}${T(['Código','Título','Equipo','Estado'],crits.slice(0,10).map(i=>[code(i),E(i.titulo),E(i.ubicacion||'—'),E(i.estado)]))}
${H('Equipos con más incidencias (periodo)')}${T(['Equipo','Incidencias'],eq.map(x=>[E(x[0]),x[1]]))}
${H('Por categoría (periodo)')}${T(['Categoría','Incidencias'],ct.map(x=>[E(x[0]),x[1]]))}
${H('Carga abierta por responsable')}${T(['Responsable','Abiertas'],rs.map(x=>[E(x[0]),x[1]]))}</div>`;
  const text=[asunto,'',...kp.map(k=>`${k[0]}: ${k[1]}${k[2]?' ('+k[2]+')':''}`),`Días medios de cierre: ${tm}`,`Coste del periodo: ${eur(coste)}`,'','Vencidas:',...(venL.length?venL.map(i=>`- ${code(i)} ${i.titulo} (${i.asignado||'—'}, límite ${fmtD(i.limite)})`):['- ninguna']),'','Equipos con más incidencias: '+(eq.map(x=>x[0]+' ('+x[1]+')').join(', ')||'—')].join('\n');
  return{asunto,html,text,desde,hasta};}

 // Uso en servidor: decide si toca enviar y a quién
 function run({data,cfg,hoy,forzar}){
  const f=cfg&&cfg.informe&&cfg.informe.freq;if(!f)return{skip:'informe desactivado en Ajustes'};
  if(f==='mensual'&&!forzar&&+hoy.slice(8)>7)return{skip:'mensual: aún no toca (se envía la primera semana del mes)'};
  const dest=String(cfg.informe.dest||'').split(/[,;\s]+/).filter(x=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
  if(!dest.length)return{skip:'sin destinatarios válidos'};
  return Object.assign(build(data,cfg,{freq:f,hoy}),{dest});}

 return{periodo,build,run};
})();
if(typeof globalThis!=='undefined')globalThis.INFORME=INFORME;
