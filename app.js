(function(){
const M = window.__MODELO__;
const L = M.locales, V = M.vecinos, N = L.length;
const TIPO_NOMBRE = {R:"Restaurante", C:"Cafetería", B:"Bar"};
const ZONAS = [
  {id:"centro", n:"Center City", la:39.9526, lo:-75.1652},
  {id:"old", n:"Old City", la:39.9510, lo:-75.1440},
  {id:"ritt", n:"Rittenhouse", la:39.9496, lo:-75.1718},
  {id:"italian", n:"Italian Market", la:39.9380, lo:-75.1580},
  {id:"univ", n:"University City", la:39.9522, lo:-75.1932},
  {id:"fish", n:"Fishtown", la:39.9725, lo:-75.1340},
  {id:"nolibs", n:"Northern Liberties", la:39.9670, lo:-75.1420}
];
// popularidad normalizada (log del número de reseñas) y umbral del 20 % más popular
const logs = L.map(l => Math.log1p(l.r)); const lmin = Math.min(...logs), lmax = Math.max(...logs);
const POP = logs.map(v => (v - lmin) / (lmax - lmin));
const UMBRAL_CABEZA = [...L.map(l=>l.r)].sort((a,b)=>b-a)[Math.ceil(0.2*N)-1];
const esPequeno = i => L[i].r < UMBRAL_CABEZA;

const ICON = {
  R:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 3c-1.7 0-3 2.2-3 5s1.3 4 3 4v9"/></svg>',
  C:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9zM16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3c0 1.5 1 1.5 1 3M12 3c0 1.5 1 1.5 1 3"/></svg>',
  B:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h14l-7 8-7-8zM12 12v8M8 20h8"/></svg>',
  heart:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20.5s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.7a4.3 4.3 0 0 1 7.5 2.8c0 5.6-7.5 10-7.5 10z"/></svg>',
  heartO:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 20.5s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.7a4.3 4.3 0 0 1 7.5 2.8c0 5.6-7.5 10-7.5 10z"/></svg>',
  home:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-5h4v5"/></svg>',
  map:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14"/></svg>',
  user:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
  search:'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>'
};

// ---------- estado ----------
const EJEMPLO = {nombre:"Invitado", zona:"centro", tipo:"T", radio:3, alfa:0.2, gustos:{}, ejemplo:true};
["Beiler's Bakery","Paesano's Philly Style","Penang","Dutch Eating Place"].forEach((nm,k)=>{
  const i = L.findIndex(l=>l.n===nm); if(i>=0) EJEMPLO.gustos[i] = k===3?4:5; });
let S = Object.assign({}, EJEMPLO, {gustos:Object.assign({},EJEMPLO.gustos), guardados:[], vista:"inicio", detalle:null, q:"", qg:""});
try{ const g = JSON.parse(localStorage.getItem("cercadeti") || "null"); if(g && g.gustos){ Object.assign(S, g, {vista:"inicio", detalle:null, q:"", qg:""}); } }catch(e){}
function guardar(){ try{ localStorage.setItem("cercadeti", JSON.stringify({nombre:S.nombre,zona:S.zona,tipo:S.tipo,radio:S.radio,alfa:S.alfa,gustos:S.gustos,ejemplo:S.ejemplo,guardados:S.guardados})); }catch(e){} }

const zona = () => ZONAS.find(z=>z.id===S.zona) || ZONAS[0];
function km(la1,lo1,la2,lo2){const r=Math.PI/180,a=Math.sin((la2-la1)*r/2)**2+Math.cos(la1*r)*Math.cos(la2*r)*Math.sin((lo2-lo1)*r/2)**2;return 6371*2*Math.asin(Math.sqrt(a));}
const DIST = new Float32Array(N);
function calcDist(){const z=zona();for(let i=0;i<N;i++)DIST[i]=km(z.la,z.lo,L[i].la,L[i].lo);}

// ---------- modelo item-based (mismo cálculo que el notebook) ----------
let PRED = new Float32Array(N), MEJORES = new Array(N);
function predecir(){
  const ids = Object.keys(S.gustos).map(Number), n = ids.length;
  let bu = 0; ids.forEach(j=>{ bu += S.gustos[j] - M.mu - L[j].b; }); bu = n ? bu/(M.regU+n) : 0;
  const num = new Float32Array(N), den = new Float32Array(N); MEJORES = new Array(N);
  ids.forEach(j=>{
    const res = S.gustos[j] - (M.mu + bu + L[j].b);
    V[j].forEach(([i,s])=>{
      num[i] += s*res; den[i] += s;
      if(S.gustos[j] >= 4){ const m = MEJORES[i] || (MEJORES[i]=[]); m.push([s,j]); }
    });
  });
  for(let i=0;i<N;i++){
    let p = M.mu + bu + L[i].b + (den[i] > 0 ? num[i]/(den[i]+M.beta) : 0);
    PRED[i] = Math.min(5, Math.max(1, p));
    if(MEJORES[i]) MEJORES[i].sort((a,b)=>b[0]-a[0]);
  }
}
const cumpleTipo = i => S.tipo==="T" || L[i].f.includes(S.tipo);
function candidatos(){ const out=[]; for(let i=0;i<N;i++){ if(S.gustos[i]!==undefined) continue; if(DIST[i]>S.radio) continue; if(!cumpleTipo(i)) continue; out.push(i);} return out; }
function recomendar(cands, alfa, n){
  if(!cands.length) return [];
  const pre = cands.slice().sort((a,b)=>PRED[b]-PRED[a]).slice(0,100);
  const ps = pre.map(i=>PRED[i]), mx=Math.max(...ps), mn=Math.min(...ps);
  return pre.map(i=>({i, sc:(1-alfa)*(mx>mn?(PRED[i]-mn)/(mx-mn):1) + alfa*(1-POP[i])}))
            .sort((a,b)=>b.sc-a.sc).slice(0,n).map(o=>o.i);
}
function porQue(i){
  const m = MEJORES[i];
  if(m && m.length){ const a=m.slice(0,2).map(([s,j])=>L[j].n); return "Porque te gustó " + a.join(" y "); }
  if(!Object.keys(S.gustos).length) return "Muy bien valorado cerca de ti";
  return "Muy bien valorado en la zona";
}

// ---------- vistas ----------
const esc = s => String(s).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt = (x,d=1) => x.toFixed(d).replace(".",",");
const enGuardados = i => S.guardados.includes(i);
function tarjeta(i, k, conMotivo=true){
  const l=L[i];
  return `<div class="card" role="button" tabindex="0" data-act="ver" data-i="${i}">
    <div class="thumb ${l.t}">${ICON[l.t]}</div>
    <div class="c-body">
      ${k!=null?`<span class="rank">#${k+1}</span>`:""}
      <span class="c-name">${esc(l.n)}</span>
      <span class="c-meta">${TIPO_NOMBRE[l.t]}${l.c?" · "+esc(l.c):""}</span>
      <span class="c-nums"><span><b>★ ${fmt(PRED[i])}</b> para ti</span><span>${fmt(DIST[i])} km</span><span>${l.r} reseñas</span></span>
      ${conMotivo?`<span class="why">${esc(porQue(i))}</span>`:""}
      ${esPequeno(i)?`<span class="badge">Local pequeño</span>`:""}
    </div>
    <button class="heart" data-act="fav" data-i="${i}" aria-pressed="${enGuardados(i)}" aria-label="Guardar ${esc(l.n)}">${enGuardados(i)?ICON.heart:ICON.heartO}</button>
  </div>`;
}
function chipsTipo(){
  return `<div class="chips" role="group" aria-label="Tipo de local">${[["T","Todo"],["R","Restaurantes"],["C","Cafeterías"],["B","Bares"]].map(([v,t])=>`<button class="chip" data-act="tipo" data-v="${v}" aria-pressed="${S.tipo===v}">${t}</button>`).join("")}</div>`;
}
function vInicio(){
  const cands = candidatos();
  const q = S.q.trim().toLowerCase();
  let cuerpo;
  if(q){
    const r = cands.filter(i=>L[i].n.toLowerCase().includes(q) || L[i].c.toLowerCase().includes(q)).sort((a,b)=>PRED[b]-PRED[a]).slice(0,20);
    cuerpo = `<section class="list" aria-label="Resultados"><div class="sec-h"><h2>Resultados para “${esc(S.q)}”</h2></div>${r.length?r.map(i=>tarjeta(i,null,false)).join(""):`<div class="empty">No hay locales con ese nombre o tipo de comida a menos de ${S.radio} km. Prueba otra palabra o amplía la distancia en Tus gustos.</div>`}</section>`;
  } else {
    const top = recomendar(cands, S.alfa, 10);
    const joyas = recomendar(cands.filter(esPequeno), 0, 4);
    cuerpo = `<section class="list" aria-label="Recomendados"><div class="sec-h"><h2>Recomendados para ti</h2><button class="link" data-act="ir" data-v="explorar">Ver en el mapa</button></div>
      ${top.length?top.map((i,k)=>tarjeta(i,k)).join(""):`<div class="empty">No encontramos locales de este tipo a menos de ${S.radio} km. Amplía la distancia o cambia de zona en Tus gustos.</div>`}</section>
      <div class="banner"><div><small>Pequeños lugares, grandes hallazgos</small><p>Dale una oportunidad a los favoritos del barrio.</p></div><button data-act="joyas" aria-label="Ver locales pequeños">→</button></div>
      <section class="list" id="joyas" aria-label="Locales pequeños"><div class="sec-h"><h2>Joyas del barrio</h2></div>${joyas.map(i=>tarjeta(i,null)).join("") || `<div class="empty">No hay locales pequeños en este radio.</div>`}</section>`;
  }
  return `<main>
    <div class="top"><button class="logo" data-act="ir" data-v="bienvenida">cerca de ti</button><button class="avatar" data-act="ir" data-v="gustos" aria-label="Tus gustos">${esc((S.nombre||"I")[0].toUpperCase())}</button></div>
    ${S.ejemplo?`<div class="note"><span>Estás viendo un perfil de ejemplo.</span><button data-act="ir" data-v="bienvenida">Crear mi perfil</button></div>`:""}
    <div><h1>¿A dónde vamos hoy${S.nombre&&S.nombre!=="Invitado"?", "+esc(S.nombre):""}?</h1><p class="sub">${esc(zona().n)}, Philadelphia · a menos de ${S.radio} km · ${Object.keys(S.gustos).length?Object.keys(S.gustos).length+" lugares en tus gustos":"sin historial (usuario nuevo)"}</p></div>
    <label class="search">${ICON.search}<input id="q" type="text" placeholder="Café, pizza, brunch, nombre del lugar…" value="${esc(S.q)}" aria-label="Buscar"></label>
    ${chipsTipo()}
    ${cuerpo}
    <p class="foot">Recomendaciones calculadas con el modelo item-based entrenado con ${M.calificaciones.toLocaleString("es-PE")} reseñas reales de Yelp. Apoyo a locales pequeños: α = ${fmt(S.alfa,1)}.</p>
  </main>`;
}
function vExplorar(){
  const cands = candidatos(); const top = recomendar(cands, S.alfa, 10); const set = new Set(top);
  const z = zona(), R = S.radio, W=440, H=320;
  const dLa = R/111, dLo = R/(111*Math.cos(z.la*Math.PI/180));
  const sx = lo => (lo - (z.lo - dLo*1.15)) / (dLo*2.3) * W;
  const sy = la => H - (la - (z.la - dLa*1.15)) / (dLa*2.3) * H;
  const otros = cands.filter(i=>!set.has(i)).map(i=>`<circle cx="${sx(L[i].lo).toFixed(1)}" cy="${sy(L[i].la).toFixed(1)}" r="2.6" fill="var(--muted)" opacity=".35"/>`).join("");
  const recs = top.map((i,k)=>`<g data-act="ver" data-i="${i}" style="cursor:pointer"><circle cx="${sx(L[i].lo).toFixed(1)}" cy="${sy(L[i].la).toFixed(1)}" r="10" fill="var(--ink)"/><text x="${sx(L[i].lo).toFixed(1)}" y="${(sy(L[i].la)+3.5).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="800" fill="var(--on-ink)" font-family="Manrope,sans-serif">${k+1}</text></g>`).join("");
  const rx = (dLo/(dLo*2.3))*W, ry=(dLa/(dLa*2.3))*H;
  const cerca = cands.slice().sort((a,b)=>DIST[a]-DIST[b]).slice(0,25);
  return `<main>
    <div class="top"><span class="logo">cerca de ti</span></div>
    <div><h1>Explora lugares</h1><p class="sub">${cands.length.toLocaleString("es-PE")} locales a menos de ${R} km de ${esc(z.n)}</p></div>
    ${chipsTipo()}
    <div class="mapbox"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Mapa de locales cercanos">
      <rect width="${W}" height="${H}" fill="var(--sage)" opacity=".35"/>
      <ellipse cx="${W/2}" cy="${H/2}" rx="${rx}" ry="${ry}" fill="none" stroke="var(--ink)" stroke-dasharray="4 4" opacity=".5"/>
      ${otros}${recs}
      <circle cx="${W/2}" cy="${H/2}" r="7" fill="var(--coral)" stroke="var(--surface)" stroke-width="3"/>
    </svg>
    <div class="legend"><span><i class="dot" style="background:var(--coral)"></i>Tu zona</span><span><i class="dot" style="background:var(--ink)"></i>Tus 10 recomendados</span><span><i class="dot" style="background:var(--muted);opacity:.5"></i>Otros locales</span></div></div>
    <section class="list"><div class="sec-h"><h2>Cerca de ti</h2><span class="foot">ordenados por distancia</span></div>${cerca.map(i=>tarjeta(i,null,false)).join("")||`<div class="empty">No hay locales en este radio.</div>`}</section>
  </main>`;
}
function vDetalle(){
  const i = S.detalle, l = L[i];
  const parecidos = V[i].slice(0,8).map(([j])=>j).filter(j=>j!==i).slice(0,5);
  const motivos = (MEJORES[i]||[]).slice(0,3);
  const maps = `https://www.google.com/maps/search/?api=1&query=${l.la},${l.lo}`;
  return `<main>
    <div class="top"><button class="back" data-act="atras">← Volver</button><button class="heart" data-act="fav" data-i="${i}" aria-pressed="${enGuardados(i)}" aria-label="Guardar">${enGuardados(i)?ICON.heart:ICON.heartO}</button></div>
    <div class="hero ${l.t}">${ICON[l.t]}</div>
    <div><h1>${esc(l.n)}</h1><p class="sub">${TIPO_NOMBRE[l.t]}${l.c?" · "+esc(l.c):""}</p><p class="sub">${esc(l.d)}</p>${esPequeno(i)?`<span class="badge">Local pequeño</span>`:""}</div>
    <div class="facts">
      <div class="fact hi"><b>★ ${fmt(PRED[i])}</b><span>Estimado para ti</span></div>
      <div class="fact"><b>${fmt(l.s)}</b><span>Promedio en Yelp</span></div>
      <div class="fact"><b>${fmt(DIST[i])} km</b><span>${l.r} reseñas</span></div>
    </div>
    <div class="panel"><h2>Por qué te lo recomendamos</h2>
      ${motivos.length?`<ul>${motivos.map(([s,j])=>`<li>Te gustó <b>${esc(L[j].n)}</b> (${S.gustos[j]}★), y quienes lo disfrutaron también calificaron bien este lugar.</li>`).join("")}</ul>`:`<p class="hint">Todavía no tiene relación con los lugares de tus gustos. Se recomienda porque está muy bien valorado y cerca de tu zona.</p>`}
    </div>
    <div class="actions"><a class="btn primary" href="${maps}" target="_blank" rel="noopener">Cómo llegar</a><button class="btn ghost" data-act="fav" data-i="${i}">${enGuardados(i)?"Quitar de guardados":"Guardar"}</button></div>
    ${S.gustos[i]===undefined?`<button class="btn ghost" data-act="agregar" data-i="${i}">Ya lo conozco: agregarlo a mis gustos</button>`:""}
    <section class="list"><h2>Lugares parecidos</h2>${parecidos.map(j=>tarjeta(j,null,false)).join("")}</section>
  </main>`;
}
function vGuardados(){
  return `<main><div class="top"><span class="logo">cerca de ti</span></div>
    <div><h1>Tus lugares guardados</h1><p class="sub">Toca el corazón de cualquier local para guardarlo aquí.</p></div>
    <section class="list">${S.guardados.length?S.guardados.map(i=>tarjeta(i,null,false)).join(""):`<div class="empty">Aún no guardaste lugares. En Inicio, toca el corazón de una recomendación para tenerla a mano.</div>`}</section></main>`;
}
function vGustos(){
  const ids = Object.keys(S.gustos).map(Number);
  const qg = S.qg.trim().toLowerCase();
  const res = qg.length>=2 ? L.map((l,i)=>i).filter(i=>S.gustos[i]===undefined && L[i].n.toLowerCase().includes(qg)).sort((a,b)=>L[b].r-L[a].r).slice(0,8) : [];
  const sug = qg ? [] : L.map((l,i)=>i).filter(i=>S.gustos[i]===undefined && DIST[i]<=S.radio).sort((a,b)=>L[b].r-L[a].r).slice(0,6);
  return `<main><div class="top"><span class="logo">cerca de ti</span></div>
    <div><h1>Tus gustos, a tu manera</h1><p class="sub">Con esto el modelo calcula tus recomendaciones al instante.</p></div>
    <div class="field"><label for="nombre">Tu nombre</label><input id="nombre" type="text" value="${esc(S.nombre==="Invitado"?"":S.nombre)}" placeholder="Invitado"></div>
    <div class="field"><label for="zona">¿Dónde estás?</label><select id="zona">${ZONAS.map(z=>`<option value="${z.id}" ${z.id===S.zona?"selected":""}>${z.n}</option>`).join("")}</select></div>
    <div class="field"><label>¿Qué buscas?</label>${chipsTipo()}</div>
    <div class="field"><div class="range-row"><label for="radio">Distancia máxima</label><b id="radio-v">${S.radio} km</b></div><input id="radio" type="range" min="1" max="10" step="1" value="${S.radio}"></div>
    <div class="field"><div class="range-row"><label for="alfa">Apoyar locales pequeños (α)</label><b id="alfa-v">${fmt(S.alfa,1)}</b></div><input id="alfa" type="range" min="0" max="0.5" step="0.1" value="${S.alfa}">
      <p class="hint">0 = solo lo que más te gustaría. Valores altos dan más espacio a locales con pocas reseñas. En las pruebas, α = 0,2 casi duplicó su exposición perdiendo 15 % de precisión.</p></div>
    <div class="panel"><h2>Lugares que ya conoces (${ids.length})</h2>
      <p class="hint">Califícalos de 1 a 5. Sin lugares, te tratamos como usuario nuevo y recomendamos lo mejor valorado cerca.</p>
      ${ids.map(j=>`<div class="rated"><span class="c-name">${esc(L[j].n)}<br><span class="c-meta">${TIPO_NOMBRE[L[j].t]}</span></span>
        <span class="stars" role="group" aria-label="Calificación">${[1,2,3,4,5].map(v=>`<button class="${v<=S.gustos[j]?"on":""}" data-act="estrella" data-i="${j}" data-v="${v}" aria-label="${v} estrellas">★</button>`).join("")}</span>
        <button class="x" data-act="quitar" data-i="${j}" aria-label="Quitar">×</button></div>`).join("")}
      <label class="search">${ICON.search}<input id="qg" type="text" placeholder="Busca un lugar que conozcas" value="${esc(S.qg)}" aria-label="Buscar lugar"></label>
      <div class="results">${(res.length?res:sug).map(i=>`<button class="res" data-act="agregar" data-i="${i}"><b>${esc(L[i].n)}</b><span>${TIPO_NOMBRE[L[i].t]} · + agregar</span></button>`).join("")}</div>
      ${!qg&&sug.length?`<p class="hint">Sugerencias: los locales más conocidos de tu zona.</p>`:""}
      ${ids.length?`<button class="link" data-act="limpiar">Borrar todos mis lugares</button>`:""}
    </div>
    <button class="btn primary" data-act="ir" data-v="inicio">Ver mis recomendaciones</button>
    <div class="panel"><h2>Cómo funciona</h2>
      <p class="hint">Filtrado colaborativo basado en ítems con similitud coseno ajustada, shrinkage (λ = ${M.lam}) y modelo base de sesgos. Se entrenó con datos reales de Yelp de Philadelphia y se evaluó con RMSE = 1,149 y MAE = 0,925.</p>
      <div class="stat-grid">
        <div class="fact"><b>${M.locales.length.toLocaleString("es-PE")}</b><span>locales</span></div>
        <div class="fact"><b>${M.usuarios.toLocaleString("es-PE")}</b><span>usuarios</span></div>
        <div class="fact"><b>${M.calificaciones.toLocaleString("es-PE")}</b><span>calificaciones</span></div>
        <div class="fact"><b>99,73 %</b><span>sparsity</span></div>
      </div></div>
  </main>`;
}
function vBienvenida(){
  return `<div class="welcome">
    <span class="logo">cerca de ti</span>
    <div><h1>Tu próximo lugar favorito empieza aquí.</h1><p class="sub">Restaurantes, cafeterías y bares recomendados según tus gustos, con espacio para los negocios del barrio.</p></div>
    <div class="field"><label for="nombre0">¿Cómo te llamas?</label><input id="nombre0" type="text" placeholder="Tu nombre" value="${esc(S.ejemplo?"":S.nombre)}"></div>
    <button class="btn primary" data-act="empezar">Crear mi perfil</button>
    <button class="btn ghost" data-act="turista">Soy nuevo: recomiéndame sin historial</button>
    <button class="link" data-act="ejemplo">Ver el perfil de ejemplo</button>
  </div>`;
}
function nav(){
  const t=[["inicio","Inicio",ICON.home],["explorar","Explorar",ICON.map],["guardados","Guardados",ICON.heartO],["gustos","Tus gustos",ICON.user]];
  return `<nav class="tabs" aria-label="Secciones">${t.map(([v,n,ic])=>`<button data-act="ir" data-v="${v}" ${S.vista===v?'aria-current="page"':""}>${ic}${n}</button>`).join("")}</nav>`;
}
const app = document.getElementById("app");
function render(keepFocus){
  calcDist(); predecir();
  const f = document.activeElement && document.activeElement.id, pos = f && document.activeElement.selectionStart;
  let html;
  if(S.vista==="bienvenida") html = vBienvenida();
  else if(S.vista==="detalle") html = vDetalle()+nav();
  else html = ({inicio:vInicio,explorar:vExplorar,guardados:vGuardados,gustos:vGustos}[S.vista]||vInicio)() + nav();
  app.innerHTML = html;
  if(keepFocus && f){ const el=document.getElementById(f); if(el){ el.focus(); try{el.setSelectionRange(pos,pos);}catch(e){} } }
}
// ---------- eventos ----------
let previa = "inicio";
app.addEventListener("click", e=>{
  const b = e.target.closest("[data-act]"); if(!b) return;
  const act=b.dataset.act, i=+b.dataset.i, v=b.dataset.v;
  if(act==="fav"){ e.stopPropagation(); S.guardados = enGuardados(i)?S.guardados.filter(x=>x!==i):[...S.guardados,i]; guardar(); render(); return; }
  if(act==="ver"){ if(S.vista!=="detalle") previa=S.vista; S.detalle=i; S.vista="detalle"; render(); window.scrollTo(0,0); return; }
  if(act==="atras"){ S.vista=previa; render(); return; }
  if(act==="ir"){ S.vista=v; S.q=""; render(); window.scrollTo(0,0); return; }
  if(act==="tipo"){ S.tipo=v; guardar(); render(); return; }
  if(act==="joyas"){ const el=document.getElementById("joyas"); if(el) el.scrollIntoView({behavior:"smooth"}); return; }
  if(act==="agregar"){ S.gustos[i]=5; S.ejemplo=false; S.qg=""; guardar(); render(); return; }
  if(act==="estrella"){ S.gustos[i]=+v; S.ejemplo=false; guardar(); render(); return; }
  if(act==="quitar"){ delete S.gustos[i]; S.ejemplo=false; guardar(); render(); return; }
  if(act==="limpiar"){ S.gustos={}; S.ejemplo=false; guardar(); render(); return; }
  if(act==="empezar"){ const n=(document.getElementById("nombre0").value||"").trim(); S.nombre=n||"Invitado"; S.gustos={}; S.ejemplo=false; S.vista="gustos"; guardar(); render(); return; }
  if(act==="turista"){ const n=(document.getElementById("nombre0").value||"").trim(); S.nombre=n||"Invitado"; S.gustos={}; S.ejemplo=false; S.vista="inicio"; guardar(); render(); return; }
  if(act==="ejemplo"){ S=Object.assign(S, JSON.parse(JSON.stringify(EJEMPLO)), {vista:"inicio"}); guardar(); render(); return; }
});
app.addEventListener("keydown", e=>{ if((e.key==="Enter"||e.key===" ") && e.target.matches(".card[data-act]")){ e.preventDefault(); e.target.click(); } });
app.addEventListener("input", e=>{
  const t=e.target;
  if(t.id==="q"){ S.q=t.value; render(true); }
  else if(t.id==="qg"){ S.qg=t.value; render(true); }
  else if(t.id==="radio"){ S.radio=+t.value; document.getElementById("radio-v").textContent=S.radio+" km"; }
  else if(t.id==="alfa"){ S.alfa=+t.value; document.getElementById("alfa-v").textContent=fmt(S.alfa,1); }
  else if(t.id==="nombre"){ S.nombre=t.value.trim()||"Invitado"; guardar(); }
});
app.addEventListener("change", e=>{
  const t=e.target;
  if(t.id==="zona"){ S.zona=t.value; guardar(); render(); }
  if(t.id==="radio"||t.id==="alfa"){ guardar(); render(); }
});
render();
})();
