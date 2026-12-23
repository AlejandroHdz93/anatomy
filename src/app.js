import {AnatomyViewer} from './viewer.js';
import {icon,hydrateIcons} from './icons.js';
import {searchCatalog,presets} from './core.js';
import {getContent,textbook} from './content.js';
import {groupSystem,idsOf,matchParts} from './library.js';
import {topics,pickRound,judge} from './study.js';
import {specimens,specimenParts,specimenFor} from './specimens.js';

const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const fmtCm=mm=>mm>=100?new Intl.NumberFormat('es-MX',{maximumFractionDigits:1}).format(mm/10)+' cm':new Intl.NumberFormat('es-MX',{maximumFractionDigits:0}).format(mm)+' mm';
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const lower=name=>name.charAt(0).toLowerCase()+name.slice(1);
const thumbViews={oblique:'Oblicua',front:'Anterior',side:'Lateral',back:'Posterior'},thumbIcons={oblique:'viewOblique',front:'viewFront',side:'viewSide',back:'viewBack'};
// Piezas que se proponen cuando todavía no hay ninguna elegida.
const starters=['heart','skull','liver','right-femur'];
const presetNames={general:'Vista general',skeleton:'Huesos',muscle:'Músculos',thorax:'Órganos'};
let viewer,catalog,selected=null,workspace='explore',labelsOn=true,ready=false,quiz=null,toastTimer,thumbView='oblique',shared=false;
let layers={...presets.general},labelNodes=[];
const lastOpacity={...layers,muscular:1,skin:.18},expanded=new Set(),thumbCache=new Map(),mapCache=new Map(),groups=new Map();
const figureRoot=new URL('../assets/figures/',import.meta.url);
const savedFigures=fetch(new URL('manifest.json',figureRoot)).then(r=>r.ok?r.json():null).then(m=>new Set(m?.structures.map(x=>x.id)||[])).catch(()=>new Set());
const itemOf=id=>viewer.items.get(id),systemOf=id=>catalog.systems.find(s=>s.id===id),colorOf=item=>item.color||systemOf(item.system).color,contentOf=item=>item.specimen?item:getContent(item,catalog.structures),compact=()=>innerWidth<=900,phone=()=>innerWidth<=600;
hydrateIcons();

// Preferencias de interfaz: tema claro/oscuro y paneles plegables (solo en este navegador).
const prefs={get:k=>{try{return localStorage.getItem('atlas-'+k);}catch{return null;}},set:(k,v)=>{try{localStorage.setItem('atlas-'+k,v);}catch{}}};
function applyTheme(theme){document.documentElement.dataset.theme=theme;const dark=theme==='dark',b=$('#theme-toggle');b.innerHTML=icon(dark?'sun':'moon');b.setAttribute('aria-label',dark?'Cambiar a modo claro':'Cambiar a modo oscuro');b.title=dark?'Modo claro':'Modo oscuro';$('meta[name=theme-color]').content=dark?'#13161C':'#FFFFFF';}
function setPanel(panel,collapsed){document.body.classList.toggle(panel+'-collapsed',collapsed);$('#expand-'+panel).hidden=!collapsed;prefs.set(panel,collapsed?'collapsed':'open');if(ready){syncCard();setTimeout(()=>{if(!viewer.touched)viewer.refit();},280);}}
applyTheme(document.documentElement.dataset.theme==='dark'?'dark':'light');
for(const panel of ['sidebar','inspector']){
  setPanel(panel,prefs.get(panel)==='collapsed');
  $('#collapse-'+panel).addEventListener('click',()=>compact()?closeMobile():setPanel(panel,true));$('#expand-'+panel).addEventListener('click',()=>setPanel(panel,false));
}
$('#theme-toggle').addEventListener('click',()=>{const next=document.documentElement.dataset.theme==='dark'?'light':'dark';applyTheme(next);prefs.set('theme',next);});

function toast(message,action){
  const button=$('#toast-action');$('#toast-text').textContent=message;button.hidden=!action;button.onclick=null;if(action){button.textContent=action.label;button.onclick=()=>{action.run();$('#toast').classList.remove('show');};}
  $('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),action?6500:3300);
}
function dialog(html){$('#dialog-content').innerHTML=html;$('#dialog').showModal();}
function sources(){dialog(`<h2>Anatomía con <span class="keyword">contexto</span></h2><p>Este atlas utiliza geometría real de <a href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html" target="_blank" rel="noopener">BodyParts3D 4.0</a>, desarrollada por el Database Center for Life Science (DBCLS). Cada selección conserva sus identificadores FMA y los componentes de origen.</p><h3>Alcance del modelo</h3><p>Referencia corporal adulta masculina, con ${catalog?catalog.structures.length:'—'} selecciones de estudio en 8 sistemas. Incluye agrupaciones anatómicas y una selección de órganos y grandes vasos. No es un atlas exhaustivo: no representa toda la anatomía periférica, reproductiva, linfática ni endocrina.</p><h3>Qué es dato y qué es ilustración</h3><p>La forma proviene de la fuente, simplificada para uso web y suavizada en pantalla. Los colores, las fibras, los poros y las sombras son ilustrativos, como en un atlas dibujado; no reproducen tejido real. El plano de corte rellena la sección con un color plano, sin reconstrucción histológica. La separación desplaza las piezas de su posición anatómica.</p><p>En la fuente, los pulmones están representados por su árbol bronquial y sus vasos, sin la superficie de los lóbulos. Por eso los lóbulos se estudian en una pieza aparte, que proviene de otro cuerpo: el Hombre Visible. Probamos a colocarla dentro del tórax y no encaja sin deformarla, así que nunca se mezcla con el resto del modelo. Se omiten dos segmentos arteriales del pulmón derecho que aparecen fuera de lugar, así como los globos oculares y las glándulas lagrimales incluidos en el cráneo.</p><h3>Medición y uso</h3><p>El origen expresa coordenadas en milímetros; el visor conserva la escala convirtiéndolas a metros. La herramienta mide distancias en línea recta entre puntos de la superficie original, sin suavizar. Pertenecen a este modelo y no son mediciones clínicas de una persona.</p><h3>Créditos y licencias</h3><p>BodyParts3D, © The Database Center for Life Science. Se conserva el aviso original del archivo: <a href="https://creativecommons.org/licenses/by-sa/2.1/jp/" target="_blank" rel="noopener">CC BY-SA 2.1 Japan</a>, aplicado aquí a las mallas adaptadas. La <a href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html" target="_blank" rel="noopener">página oficial vigente</a> también indica CC BY 4.0 desde 2025.</p><p>Lóbulos pulmonares: Kristen Browne y Heidi Schlehlein, <a href="https://lod.humanatlas.io/ref-organ/lung-male/v1.4/" target="_blank" rel="noopener">3D Reference Organ for Lung, Male</a>, Human Reference Atlas, versión 1.4, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. A partir de datos del Visible Human Male, National Library of Medicine. Se adaptó uniendo los segmentos de cada lóbulo; los colores son del atlas.</p><p>Fichas educativas: síntesis basada en <a href="https://openstax.org/details/books/anatomy-and-physiology-2e" target="_blank" rel="noopener">OpenStax, Anatomy and Physiology 2e</a>. Motor: Three.js 0.180.0 (MIT). Tipografía: Poppins (SIL OFL), incluida localmente.</p><p>Geometría de referencia para aprendizaje; no validada para diagnóstico, planificación quirúrgica o simulación biomecánica.</p>`);}
function help(){dialog(`<h2>Tu laboratorio <span class="keyword">anatómico</span></h2><p>Arrastra el modelo para girarlo. Usa la rueda para acercarte y el botón derecho para desplazarlo. En una pantalla táctil, gira con un dedo y usa dos para acercar o desplazar.</p><h3>Explora las relaciones</h3><p>Pasa el cursor sobre el modelo para ver el nombre de cada pieza y haz clic para elegirla: se pinta de naranja en su lugar y abre su ficha. Desde la biblioteca o la búsqueda pasa lo mismo. Si la pieza está detrás, el modelo gira hasta ella; si está dentro del cuerpo, lo demás se vuelve transparente, como en una radiografía. Un clic fuera del modelo la suelta y un doble clic la acerca.</p><p>En la ficha, Aislar es lo único que esconde a las demás; Enfocar acerca la pieza sin sacarla de su lugar. En la biblioteca, el ojo muestra u oculta un sistema y la flecha abre sus regiones, su opacidad y la opción de verlo solo. Las piezas pares tienen un botón por lado: D, derecha; I, izquierda.</p><p>La ficha de cada pulmón abre los lóbulos pulmonares, una pieza de estudio aparte que puedes separar, cortar y medir. «Volver al atlas» te devuelve al cuerpo tal como lo dejaste.</p><h3>Atajos</h3><div class="shortcuts"><div><kbd>/</kbd> Buscar estructura</div><div><kbd>← →</kbd> Estructura anterior / siguiente</div><div><kbd>R</kbd> Encuadrar</div><div><kbd>L</kbd> Etiquetas</div><div><kbd>C</kbd> Plano de corte</div><div><kbd>M</kbd> Medir dos puntos</div><div><kbd>P</kbd> Modo presentación</div><div><kbd>Esc</kbd> Volver o salir</div></div><h3>Para tu clase</h3><p>El botón de enlace guarda la vista actual (estructura, capas, ángulo, corte y separación) en un enlace que puedes compartir. El modo presentación pasa a pantalla completa, oculta los paneles, agranda las etiquetas y muestra una ficha breve de la estructura; con las flechas recorres el sistema.</p><h3>Práctica</h3><p>Rondas de 10 preguntas por tema: encuentra cada estructura en el modelo, pide una pista si la necesitas y repasa tus errores al final. Capturar vista descarga un PNG con los créditos del modelo.</p>`);}
$('#help').addEventListener('click',help);$('#sources').addEventListener('click',sources);$('#about-footer').addEventListener('click',sources);$('#close-dialog').addEventListener('click',()=>$('#dialog').close());$('#dialog').addEventListener('click',e=>{if(e.target===$('#dialog')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();}});

// ── Biblioteca ───────────────────────────────────────────────────────────────
const rowClass=id=>`${selected===id?'selected':''} ${viewer?.hidden.has(id)?'is-hidden':''}`;
function structureRow(row){
  if(row.id)return `<button class="structure-option ${rowClass(row.id)}" data-select="${row.id}">${escape(row.label)}</button>`;
  const active=[row.right,row.left].includes(selected),side=(id,letter,word)=>`<button class="side ${rowClass(id)}" data-select="${id}" title="${word}" aria-label="${escape(row.label)}, lado ${word.toLowerCase()}" aria-pressed="${selected===id}">${letter}</button>`;
  return `<div class="structure-pair ${active?'selected':''}"><button class="structure-option" data-select="${selected===row.right?row.left:row.right}">${escape(row.label)}</button>${side(row.right,'D','Derecha')}${side(row.left,'I','Izquierda')}</div>`;
}
// Los sistemas con regiones las muestran cerradas; solo se abre una a la vez, así la lista cabe de un vistazo.
let region=null;
const regionKey=(system,index)=>system+':'+index;
function regionOf(id){const item=itemOf(id);if(!item||item.specimen)return null;const list=groups.get(item.system),index=list.length>1?list.findIndex(g=>idsOf(g).includes(id)):-1;return index<0?null:regionKey(item.system,index);}
function regionBlock(system,group,index){
  const rows=group.rows.map(structureRow).join('');if(!group.title)return rows;
  const key=regionKey(system,index),open=region===key,ids=idsOf(group);
  return `<div class="region ${open?'is-open':''} ${ids.includes(selected)?'has-selected':''}"><button class="region-title" data-region="${key}" aria-expanded="${open}" aria-controls="region-${system}-${index}"><span class="region-name">${group.title}</span><span class="region-count">${ids.length}</span><span class="chevron">${icon('chevronRight')}</span></button><div id="region-${system}-${index}" class="region-rows" ${open?'':'hidden'}>${open?rows:''}</div></div>`;
}
function renderSystems(){
  const current=viewer?.specimen?null:itemOf(selected)?.system,held=document.activeElement?.closest?.('#system-list button'),keep=held&&['expand','region','toggle','solo','select'].find(k=>held.dataset[k]),value=keep&&held.dataset[keep];
  $('#system-list').innerHTML=catalog.systems.map(s=>{
    if(!groups.has(s.id))groups.set(s.id,groupSystem(s.id,catalog.structures));
    const count=catalog.structures.filter(x=>x.system===s.id).length,level=layers[s.id]||0,on=level>0,open=expanded.has(s.id),percent=Math.round((level||lastOpacity[s.id]||1)*100);
    const status=!on?'Oculto':percent<100?`Opacidad ${percent}%`:`${count} ${count===1?'estructura':'estructuras'}`;
    return `<section class="system-card ${on?'is-on':''} ${open?'is-open':''} ${current===s.id?'has-selected':''}" style="--system:${s.color}" data-system="${s.id}"><div class="system-row"><button class="system-title" data-expand="${s.id}" aria-expanded="${open}" aria-controls="children-${s.id}"><span class="system-symbol">${icon(s.icon)}</span><span class="system-text"><strong>${s.name}</strong><small>${status}</small></span><span class="chevron">${icon('chevronRight')}</span></button><button class="system-toggle" data-toggle="${s.id}" aria-label="${on?'Ocultar':'Mostrar'} sistema ${s.name}" title="${on?'Ocultar':'Mostrar'}" aria-pressed="${on}">${icon(on?'eye':'eyeOff')}</button></div>
    <div class="system-detail" ${open?'':'hidden'}><div class="system-tools"><label class="system-opacity" title="Opacidad"><input aria-label="Opacidad del sistema ${s.name}" data-opacity="${s.id}" type="range" min="5" max="100" value="${percent}" ${on?'':'disabled'}><output>${percent}%</output></label><button class="solo" data-solo="${s.id}">Ver solo</button></div><div id="children-${s.id}" class="system-children">${open?groups.get(s.id).map((g,i)=>regionBlock(s.id,g,i)).join(''):''}</div></div></section>`;
  }).join('');
  // Al redibujar, quien usa el teclado sigue en el mismo botón.
  if(keep)$$(`#system-list [data-${keep}]`).find(b=>b.dataset[keep]===value)?.focus({preventScroll:true});
}
function toggleSystem(id){
  if(expanded.has(id))expanded.delete(id);else{expanded.clear();expanded.add(id);region=itemOf(selected)?.system===id?regionOf(selected):null;}renderSystems();
  if(expanded.has(id))showInList($(`[data-system="${id}"]`));
}
function toggleRegion(key){region=region===key?null:key;renderSystems();if(region)showInList($(`[data-region="${key}"]`).parentElement);}
// Deja a la vista lo que se acaba de abrir; si no cabe entero, muestra su principio.
function showInList(block){
  const panel=$('#sidebar'),view=panel.getBoundingClientRect(),box=block.getBoundingClientRect(),over=box.bottom-view.bottom+12,above=box.top-view.top-8;
  if(above<0||over>0)panel.scrollBy({top:above<0?above:Math.min(over,above),behavior:viewer.reduced?'auto':'smooth'});
}

let hits=[],hitIndex=-1;
function renderSearch(){
  const q=$('#search').value.trim(),box=$('#search-results');$('#search-clear').hidden=!q;$('.search-box kbd').hidden=!!q;box.hidden=!q;$('#library').hidden=!!q;$('#search').setAttribute('aria-expanded',String(!!q));$('#search').removeAttribute('aria-activedescendant');if(!q){hits=[];return;}
  hits=searchCatalog([...catalog.structures,...specimenParts.map(p=>({...p,sourceName:'pulmón pieza de estudio'}))],q);const shown=hits.slice(0,40);hitIndex=shown.length?0:-1;
  box.innerHTML=hits.length?`<p>${hits.length} ${hits.length===1?'resultado':'resultados'}${hits.length>40?' · se muestran 40':''}</p>`+shown.map((s,i)=>{const system=systemOf(s.system);return `<button id="hit-${i}" role="option" aria-selected="${i===0}" class="search-hit" data-select="${s.id}" style="--system:${colorOf(s)}"><span class="system-symbol">${icon(system.icon)}</span><span><strong>${matchParts(s.name,q).map(([t,on])=>on?`<mark>${escape(t)}</mark>`:escape(t)).join('')}</strong><small>${escape(s.latin||getContent(s,catalog.structures).latin||system.name)}</small></span></button>`;}).join('')
    :`<p class="empty">Sin resultados para «${escape(q)}». Prueba con «corazón», «fémur» o un identificador FMA.</p>`;
  if(hitIndex===0)$('#search').setAttribute('aria-activedescendant','hit-0');
}
function moveHit(delta){
  const options=$$('.search-hit');if(!options.length)return;hitIndex=(hitIndex+delta+options.length)%options.length;
  options.forEach((o,i)=>o.setAttribute('aria-selected',String(i===hitIndex)));options[hitIndex].scrollIntoView({block:'nearest'});$('#search').setAttribute('aria-activedescendant','hit-'+hitIndex);
}
function clearSearch(){$('#search').value='';renderSearch();}
$('#search').addEventListener('input',()=>{if(ready)renderSearch();});
$('#search').addEventListener('keydown',e=>{
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();moveHit(e.key==='ArrowDown'?1:-1);}
  else if(e.key==='Enter'){e.preventDefault();$$('.search-hit')[hitIndex]?.click();$('#search').blur();}
  else if(e.key==='Escape'){e.stopPropagation();if($('#search').value)clearSearch();else $('#search').blur();}
});
$('#search-clear').addEventListener('click',()=>{clearSearch();$('#search').focus();});

// ── Ficha anatómica ──────────────────────────────────────────────────────────
const sequenceOf=system=>groups.get(system).flatMap(idsOf);
const sequence=()=>{const item=itemOf(selected);return !item?[]:item.specimen?specimens[item.specimen].parts.map(p=>p.id):sequenceOf(item.system);};
// Nadie ha elegido una pieza: la ficha invita a hacerlo y propone por dónde empezar.
function renderWelcome(){
  $('#inspector').scrollTop=0;$('#presenter-caption').innerHTML='<h2>Anatomía humana</h2><p class="presenter-text">Toca una pieza para conocerla, o avanza con las flechas.</p>';$('#present-position').textContent='';
  $('#inspector-content').innerHTML=`<div class="welcome"><span class="welcome-symbol">${icon('touch')}</span><h2>Toca una pieza para <span class="keyword">conocerla</span></h2><p>Elígela en el modelo o búscala en la biblioteca. Aquí verás cómo es, dónde está y qué hace.</p><h3>Empieza por una de estas</h3><div class="starter-list">${starters.map(id=>`<button data-select="${id}"><img src="${new URL(id+'-oblique.webp',figureRoot).href}" alt="" width="640" height="440"><span>${escape(itemOf(id).name.replace(', sin mandíbula',''))}</span></button>`).join('')}</div></div>`;
}
function renderInspector(){
  const item=itemOf(selected);if(!item){renderWelcome();return;}const s=systemOf(item.system),c=contentOf(item),isolated=viewer.isolated===selected,piece=specimens[item.specimen],opens=specimenFor(item.id);$('#inspector').scrollTop=0;renderCaption(item,s,c);
  const related=(c.related||[]).filter(id=>viewer.items.has(id)),list=sequence(),position=list.indexOf(selected)+1;
  $('#inspector-content').innerHTML=`<div class="sheet-number"><button id="sheet-prev" aria-label="Estructura anterior" title="Anterior · ←">${icon('chevronLeft')}</button><span>${escape(piece?'Lóbulo':s.name)} <b>${position}</b> / ${list.length}</span><button id="sheet-next" aria-label="Estructura siguiente" title="Siguiente · →">${icon('chevronRight')}</button></div>
  ${badge(item,s)}<h2 class="organ-title">${escape(item.name)}</h2><p class="latin-name" lang="la">${escape(item.latin||c.latin||'')}</p>
  <figure class="organ-figure"><button class="organ-diagram" id="thumb-focus" title="Enfocar en el visor 3D" aria-label="Enfocar ${escape(item.name)} en el visor 3D"><img id="structure-thumbnail" class="is-loading" alt="Ilustración 3D de ${escape(item.name)}"></button><div class="thumb-views" role="group" aria-label="Vista de la ilustración">${Object.entries(thumbViews).map(([k,v])=>`<button data-thumb-view="${k}" aria-pressed="${k===thumbView}" title="Vista ${v.toLowerCase()}" aria-label="Vista ${v.toLowerCase()}">${icon(thumbIcons[k])}</button>`).join('')}</div><figcaption>${icon('ruler2')}Mayor dimensión: ${fmtCm(Math.max(...item.dimensionsMM))}</figcaption></figure>
  <div class="card-actions"><button id="isolate" class="${isolated?'':'is-primary'}">${icon(isolated?'layers':'scan')}${isolated?'Conjunto':'Aislar'}</button><button id="focus-structure">${icon('focus')}Enfocar</button><button id="hide-structure">${icon('eyeOff')}Ocultar</button></div>
  ${opens?`<button class="specimen-button" data-specimen="${opens.id}"><span class="system-symbol" style="--system:${s.color}">${icon(s.icon)}</span><span><strong>${escape(opens.button)}</strong><small>${escape(opens.detail)}</small></span><span class="go">${icon('arrowRight')}</span></button>`:''}
  ${c.note||piece?`<p class="model-note">${icon('info')}<span>${escape(piece?piece.note:c.note)}</span></p>`:''}
  <section class="card-section"><h3>${icon('text')}Descripción anatómica</h3><p>${escape(c.description||s.description)}</p></section>
  <section class="card-section"><h3>${icon('pin')}Localización</h3><div class="location ${piece?'is-wide':''}"><img id="locator" class="is-loading" width="90" height="${piece?83:210}" alt="Ubicación de ${escape(item.name)} en ${piece?'los pulmones':'el cuerpo'}, vista anterior"><div><strong>${escape(c.region||'Ver ubicación 3D')}</strong><small>Región</small><strong>${escape(c.kind||'Estructura anatómica')}</strong><small>Tipo de estructura</small></div></div></section>
  <section class="card-section"><h3>${icon('activity')}Función fisiológica</h3><p>${escape(c.function||s.description)}</p></section>
  ${piece?`<section class="card-section"><h3>${icon('layers')}Segmentos broncopulmonares</h3><ul class="segment-list">${item.segments.map(x=>`<li>${escape(x)}</li>`).join('')}</ul></section>`:''}
  ${related.length?`<section class="card-section"><h3>${icon('network')}Relaciones anatómicas</h3><div class="related-list">${related.map(id=>`<button data-select="${id}" style="--system:${colorOf(itemOf(id))}">${escape(itemOf(id).name)}</button>`).join('')}</div></section>`:''}
  <div class="card-footer">${c.source?`<a class="reference-link" href="${textbook+c.source}" target="_blank" rel="noopener">${icon('book')}Consultar referencia anatómica ↗</a>`:''}<p class="reference-ids">${escape(item.fma.join(' · '))} · ${piece?escape(piece.dataset):'BodyParts3D 4.0'}</p></div>`;
  paintFigures(selected);
}
const badge=(item,s)=>`<span class="structure-badge" style="--structure-color:${colorOf(item)}">${icon(s.icon)}${item.specimen?'Pieza de estudio':'Sistema '+escape(s.name.toLowerCase())}</span>`;
// Las ilustraciones se dibujan después de mostrar la ficha, para que el clic responda de inmediato.
async function paintFigures(id){
  const view=thumbView,key=id+':'+view,current=()=>selected===id&&thumbView===view;
  const saved=await savedFigures;if(!current())return;
  if(saved.has(id)){
    const image=$('#structure-thumbnail'),map=$('#locator');
    const load=(element,suffix,fallback)=>{
      if(!element)return;
      element.onload=()=>element.classList.remove('is-loading');
      element.onerror=()=>{element.onerror=null;element.src=fallback();};
      element.src=new URL(id+'-'+suffix+'.webp',figureRoot).href;
    };
    load(image,view,()=>viewer.thumbnail(id,view));load(map,'locator',()=>viewer.locator(id));return;
  }
  const show=()=>{const img=$('#structure-thumbnail'),map=$('#locator');if(!img||!current())return;if(thumbCache.has(key)){img.src=thumbCache.get(key);img.classList.remove('is-loading');}if(mapCache.has(id)){map.src=mapCache.get(id);map.classList.remove('is-loading');}};
  show();if(thumbCache.has(key)&&mapCache.has(id))return;
  setTimeout(()=>{if(!current())return;if(!thumbCache.has(key))thumbCache.set(key,viewer.thumbnail(id,view));if(!mapCache.has(id))mapCache.set(id,viewer.locator(id));show();},40);
}
function renderCaption(item,s,c){
  const list=sequence();
  $('#presenter-caption').innerHTML=`${badge(item,s)}<h2>${escape(item.name)}</h2><p class="presenter-latin" lang="la">${escape(item.latin||c.latin||'')}</p><p class="presenter-text">${escape(c.function||s.description)}</p><p class="presenter-meta">${escape(c.region||'')}${c.region&&c.kind?' · ':''}${escape(c.kind||'')}</p>`;
  $('#present-position').textContent=`${list.indexOf(item.id)+1} / ${list.length}`;
}

// ── Selección y estado del visor ─────────────────────────────────────────────
function select(id,from='library'){
  if(!ready)return;if(id===null){release();return;}if(!viewer.items.has(id))return;
  // En la práctica, un clic en el modelo responde la pregunta; nunca abre la ficha.
  if(workspace==='study'&&from==='model'){if(quiz?.target)answer(id);return;}
  if(workspace==='study')setWorkspace('explore');
  const item=itemOf(id);opening=null;
  if(item.specimen&&viewer.specimen!==item.specimen){openSpecimen(item.specimen,id);return;}
  if(!item.specimen)leaveSpecimen();
  // Los lóbulos se eligen sin sacarlos del conjunto: lo que importa es cómo encajan entre sí.
  // Elegir hace siempre lo mismo, venga de donde venga: señala la pieza en su lugar. Solo «Aislar» esconde a las demás.
  setSelected(id);viewer.hidden.delete(id);if(viewer.isolated)viewer.isolated=id;showLayerOf(item);
  viewer.setLayers(layers);viewer.select(id);
  if(from==='library'){clearSearch();if($('#sidebar').classList.contains('mobile-open'))closeMobile();}
  if(from==='library'||from==='step')place(item,from);refresh();
}
function setSelected(id){selected=id;$('#inspector').dataset.selected=id||'';if(id&&expanded.has(itemOf(id).system))region=regionOf(id);}
// Lleva la vista hasta la pieza cuando se eligió sin tocarla en el modelo.
function place(item,from){
  const {id}=item,guided=document.body.classList.contains('presenting')||from==='step'&&viewer.framed;
  if(viewer.cutAway(id)){viewer.setClip({enabled:false});toast('Se quitó el corte para mostrar la pieza.');}
  if(item.specimen){if(guided)viewer.focus(id);else if(from==='library')viewer.fit(viewer.framed);return;}
  if(guided){viewer.focus(id);return;}
  viewer.reveal(id);
}
// Un clic fuera del modelo suelta la pieza elegida.
function release(){
  if(!selected||workspace==='study'||viewer.framed||viewer.specimen||document.body.classList.contains('presenting'))return;
  setSelected(null);viewer.select(null);refresh();
}
function showLayerOf({system,specimen}){if(!specimen&&!layers[system])layers[system]=lastOpacity[system]||1;}

// ── Piezas de estudio: se abren desde la ficha o la búsqueda y ocupan el visor ellas solas ─
let opening=null,bodySelected=null,bodyShared=false;
async function openSpecimen(id,part){
  const button=$(`[data-specimen="${id}"]`),from=selected;opening=id;if(button)button.disabled=true;
  try{await viewer.loadSpecimen(id);}catch(error){console.error(error);if(button)button.disabled=false;if(opening===id)toast('No se pudo cargar la pieza de estudio. Inténtalo de nuevo.');return;}
  if(opening!==id){if(button)button.disabled=false;return;}opening=null;if(workspace==='study')setWorkspace('explore');
  rememberBody();const parts=specimens[id].parts,side=/^left/.test(from)?'left':'right';viewer.enterSpecimen(id);
  setSelected(part||parts.find(p=>p.id.includes(side)).id);viewer.select(selected);viewer.fit();clearSearch();refresh();if(compact())closeMobile();
}
// Vuelve al cuerpo tal como estaba, sin redibujar todavía los paneles.
function rememberBody(){if(!viewer.specimen){bodySelected=selected;bodyShared=shared;}}
function leaveSpecimen(){opening=null;if(!viewer.specimen)return false;viewer.leaveSpecimen(phone());setSelected(bodySelected);shared=bodyShared;viewer.select(selected);if(phone())updateInset();return true;}
function closeSpecimen(){if(leaveSpecimen())refresh();}
function refresh(){renderSystems();renderInspector();buildLabels();syncTools();}
function step(delta){
  // Sin una pieza elegida, se empieza por la primera del primer sistema visible.
  const list=sequence(),first=()=>sequenceOf((catalog.systems.find(s=>layers[s.id])||catalog.systems[0]).id)[0];
  select(list.length?list[(list.indexOf(selected)+delta+list.length)%list.length]:first(),'step');
}
function focusSelected(){viewer.hidden.delete(selected);showLayerOf(itemOf(selected));viewer.setLayers(layers);viewer.focus(selected);refresh();if(phone())closeMobile();}
function backToAll(){if(viewer.specimen&&!viewer.framed){closeSpecimen();return;}viewer.isolated=null;viewer.applyVisibility();viewer.fit();refresh();}
function currentPreset(){return Object.keys(presets).find(name=>catalog.systems.every(s=>Math.abs((presets[name][s.id]||0)-(layers[s.id]||0))<.01));}
function syncTools(){
  const isolated=viewer.isolated&&itemOf(viewer.isolated),framed=viewer.framed&&itemOf(viewer.framed),preset=currentPreset(),asking=!!quiz,piece=specimens[viewer.specimen];
  for(const [id,value] of [['labels-toggle',labelsOn],['clip-toggle',viewer.clip.enabled],['measure-toggle',viewer.measuring],['rotate-toggle',viewer.controls.autoRotate]])$('#'+id).setAttribute('aria-pressed',String(value));
  const clip=viewer.clip;$('#clip-panel').hidden=!clip.enabled;$('#clip-position').value=clip.percent;$('#clip-value').textContent=clip.percent+'%';$('#clip-flip').checked=clip.flipped;$$('[data-axis]').forEach(b=>b.classList.toggle('active',b.dataset.axis===clip.axis));
  $('#measure-info').hidden=!viewer.measuring;$('#explode').value=viewer.explode;$('#explode-value').textContent=viewer.explode+'%';
  // Cada control aparece solo cuando sirve para algo.
  $('#labels-toggle').hidden=!!isolated||asking;$('#view-presets').hidden=!!framed||asking||!!piece;$('#back-to-all').hidden=!framed&&!piece||asking;
  $('#back-label').textContent=!piece?'Volver al conjunto':framed?piece.all:'Volver al atlas';$('#explode-label').textContent=piece?piece.separate:'Separación de estructuras';$('#explode-hint').textContent=piece?piece.separateHint:'Separa las piezas para ver cómo se relacionan en el espacio.';
  $('#dataset-name').textContent=piece?piece.dataset:'BodyParts3D 4.0 · DBCLS';
  const hidden=framed||asking?0:viewer.hidden.size;$('#show-hidden').hidden=!hidden;$('#hidden-count').textContent=`Mostrar ${hidden} ${hidden===1?'oculta':'ocultas'}`;
  $$('[data-preset]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.preset===preset)));syncCard();
  $('#scene-title').textContent=asking?'Práctica':framed?framed.name:piece?piece.name:'Anatomía humana';
  $('#view-name').textContent=asking?topics[quiz.topic].label:piece&&!framed?`Pieza de estudio · ${piece.body}`:framed?`${piece?piece.name:systemOf(framed.system).name} · ${isolated?'Pieza aislada':'En su lugar'}`:shared?'Vista compartida':presetNames[preset]||'Vista personalizada';
}
// Tarjeta breve sobre el modelo: dice qué pieza se tocó cuando la ficha no está a la vista. Sin pieza elegida, explica los gestos.
function syncCard(){
  const card=$('#pick-card'),item=itemOf(selected),sheet=compact()?$('#inspector').classList.contains('mobile-open'):!document.body.classList.contains('inspector-collapsed');
  const show=!sheet&&workspace!=='study'&&!viewer.measuring&&(item||!viewer.clip.enabled)&&!document.body.classList.contains('presenting');card.hidden=!show;viewer.dock=show?70:0;$('#viewport').style.setProperty('--dock',viewer.dock+'px');if(!show)return;
  const state=(item?.id||'')+compact();if(card.dataset.state===state)return;card.dataset.state=state;
  if(!item){card.innerHTML=`<span class="pick-symbol">${icon('touch')}</span><span class="pick-text"><strong>Toca una pieza para conocerla</strong><small>${compact()?'Gira con un dedo, acerca con dos':'Arrastra para girar, usa la rueda para acercar'}</small></span>`;return;}
  const s=systemOf(item.system);card.innerHTML=`<span class="system-symbol" style="--system:${colorOf(item)}">${icon(s.icon)}</span><span class="pick-text" aria-live="polite"><strong>${escape(item.name)}</strong><small>${item.specimen?'Pieza de estudio':'Sistema '+escape(s.name.toLowerCase())}</small></span><button id="open-card">Ver ficha</button>`;
}
let cameraView='front';
function syncCameraView(){
  const d=viewer.camera.position.clone().sub(viewer.controls.target).normalize(),view=d.z>.985?'front':d.z<-.985?'back':(viewer.specimen?Math.abs(d.x):d.x)>.985?'side':'';
  if(view===cameraView)return;cameraView=view;$$('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));
}
function applyPreset(name){
  if(!ready)return;leaveSpecimen();shared=false;layers={};for(const s of catalog.systems)layers[s.id]=presets[name][s.id]||0;viewer.layers={...layers};viewer.restore();
  if(selected&&!layers[itemOf(selected).system]){setSelected(null);viewer.select(null);}refresh();
}
function reset(){
  if(workspace==='study')setWorkspace('explore');leaveSpecimen();labelsOn=true;setSelected(null);viewer.select(null);viewer.setMeasuring(false);applyPreset('general');clearSearch();toast('Atlas restablecido');
}
function hideSelected(){
  const id=selected,name=itemOf(id).name,wasIsolated=viewer.isolated===id;viewer.hide(id);if(wasIsolated)viewer.fit();refresh();
  toast(`${name}: oculta`,{label:'Deshacer',run:()=>{
    // Si entre tanto se abrió o cerró una pieza de estudio, se deshace en el cuerpo; una pieza cerrada ya no guarda nada oculto.
    const {specimen}=itemOf(id);if(specimen?viewer.specimen!==specimen:viewer.specimen){if(specimen)return;leaveSpecimen();}
    viewer.unhide(id);if(wasIsolated){viewer.isolated=id;viewer.applyVisibility();viewer.fit(id);}refresh();}});
}

// ── Etiquetas: columnas a los lados con línea guía, como en un atlas impreso ─
const labelSets={
  muscles:['muscle-left-89','muscle-right-78','left-pectoralis','muscle-right-79','muscle-left-95','muscle-right-85','muscle-left-98','muscular-FMA37371'],
  body:['brain','trachea','right-lung','heart','liver','stomach','large-intestine','right-femur','left-tibia'],
  skeleton:['skull','left-clavicle','sternum','right-humerus','left-hip-bone','right-radius','left-femur','right-tibia'],
  organs:['brain','trachea','right-lung','heart','liver','stomach','left-kidney','large-intestine','bladder']
};
function labelIds(){
  if(viewer.isolated)return [];if(viewer.specimen)return specimens[viewer.specimen].parts.map(p=>p.id).filter(id=>!viewer.hidden.has(id));const on=id=>(layers[id]||0)>0,inner=['cardio','digestive','respiratory','nervous','urinary'].some(on);
  const set=on('muscular')?'muscles':on('skeletal')?inner?'body':'skeleton':inner?'organs':null;if(!set)return [];
  return [...new Set([selected,...labelSets[set]])].filter(id=>viewer.items.has(id)&&on(itemOf(id).system)&&!viewer.hidden.has(id)).slice(0,tight()?5:9);
}
// En un visor angosto van menos etiquetas, para que no tapen el modelo.
const tight=()=>viewer.host.clientWidth<=600;
const shortName=({name,short})=>{const full=short||name.replace(', sin cerebelo','').replace(', sin mandíbula','');return tight()&&full.length>18?full.replace(/derech[oa]$/,'der.').replace(/izquierd[oa]$/,'izq.'):full;};
function buildLabels(){
  const box=$('#labels'),ids=labelIds();box.hidden=false;
  box.innerHTML=`<svg class="leaders" aria-hidden="true">${ids.map(id=>`<g class="${id===selected?'active':''}"><path/><circle r="3.5"/></g>`).join('')}</svg>`+ids.map(id=>`<button class="anatomy-label ${id===selected?'active':''}" data-select="${id}" data-label="${id}">${escape(shortName(itemOf(id)))}</button>`).join('');
  const lines=[...box.querySelectorAll('g')];labelNodes=[...box.querySelectorAll('[data-label]')].map((node,i)=>({node,id:node.dataset.label,width:node.offsetWidth||120,height:node.offsetHeight||28,line:lines[i],path:lines[i].firstChild,dot:lines[i].lastChild,side:null}));updateLabels();
}
function updateLabels(){
  if(!viewer)return;const box=$('#labels'),show=labelsOn&&!quiz&&labelNodes.length>0&&!viewer.isolated&&!viewer.extent.isEmpty();box.hidden=!show;if(!show)return;
  const W=viewer.host.clientWidth,H=viewer.host.clientHeight,extent=viewer.screenExtent(),middle=(extent.left+extent.right)/2,presenting=document.body.classList.contains('presenting');
  // Las etiquetas respetan el sitio de los controles que haya en ese momento.
  const head=$('.viewport-top'),rail=$('.tool-rail'),foot=$('.view-bottom'),panel=$('#clip-panel'),card=$('#pick-card'),bottom=panel.offsetHeight?panel.offsetTop-6:card.offsetHeight?card.offsetTop-6:foot.offsetHeight?foot.offsetTop-6:H-viewer.inset.bottom-14,railEdge=rail.offsetWidth?rail.offsetLeft-10:W-12;
  let topLeft=head.offsetTop+head.offsetHeight+14,topRight=head.offsetLeft+head.offsetWidth>(W-viewer.inset.left-viewer.inset.right)*.62+viewer.inset.left?topLeft:44;
  if(presenting){const cap=$('#presenter-caption').getBoundingClientRect(),view=viewer.host.getBoundingClientRect();topLeft=cap.bottom-view.top+26;topRight=cap.right-view.left>W*.55?topLeft:96;}
  const columns={left:[],right:[]};
  for(const l of labelNodes){
    const p=viewer.project(l.id);l.point=p?.visible&&p.y>40&&p.y<bottom+30?p:null;if(!l.point)continue;
    // Se conserva el lado mientras el punto siga cerca del centro, para que la etiqueta no salte al girar.
    if(!l.side||Math.abs(p.x-middle)>26)l.side=p.x<middle?'left':'right';columns[l.side].push(l);
  }
  for(const [side,list] of Object.entries(columns)){
    list.sort((a,b)=>a.point.y-b.point.y);const top=side==='left'?topLeft:topRight,gap=compact()?46:(list[0]?.height||28)+7;
    list.forEach((l,i)=>l.y=Math.max(l.point.y,i?list[i-1].y+gap:top+gap/2));for(let i=list.length-1;i>=0;i--)list[i].y=Math.min(list[i].y,i===list.length-1?bottom-gap/2:list[i+1].y-gap);
    for(const l of list){
      const x=side==='left'?Math.max(12,Math.min(extent.left-30,l.point.x-46)-l.width):Math.min(railEdge-l.width,Math.max(extent.right+30,l.point.x+46)),edge=side==='left'?x+l.width:x,elbow=edge+(side==='left'?14:-14);
      l.node.style.transform=`translate(${Math.round(x)}px,${Math.round(l.y-l.height/2)}px)`;l.path.setAttribute('d',`M${edge},${l.y}H${elbow}L${l.point.x},${l.point.y}`);l.dot.setAttribute('cx',l.point.x);l.dot.setAttribute('cy',l.point.y);
      l.fits=l.y>=top&&(side==='left'?edge<l.point.x+l.width*.4:edge>l.point.x-l.width*.4);
    }
  }
  for(const l of labelNodes){const visible=!!l.point&&l.fits;l.node.style.visibility=l.line.style.visibility=visible?'visible':'hidden';}
}
document.fonts?.ready.then(()=>{if(ready)buildLabels();});
function showHover(id,x,y){
  const tag=$('#hover-name');if(!id||quiz||viewer.isolated){tag.hidden=true;return;}const item=itemOf(id),box=viewer.host.getBoundingClientRect();
  if(tag.dataset.id!==id){tag.dataset.id=id;tag.textContent=item.name;tag.style.setProperty('--system',colorOf(item));}tag.hidden=false;
  const px=Math.min(x-box.left+16,box.width-tag.offsetWidth-10),py=y-box.top+20>box.height-50?y-box.top-40:y-box.top+20;tag.style.transform=`translate(${px}px,${py}px)`;
}

// ── Práctica: rondas de reconocimiento ───────────────────────────────────────
function setWorkspace(value){
  if(value==='study')closeSpecimen();workspace=value;document.body.dataset.workspace=value;$$('[data-workspace]').forEach(b=>{b.classList.toggle('active',b.dataset.workspace===value);b.setAttribute('aria-pressed',String(b.dataset.workspace===value));});
  const study=value==='study';$('#study-panel').hidden=!study;$('#inspector-content').hidden=study;$('#inspector-title').textContent=study?'Práctica':'Ficha anatómica';$('#mobile-inspector-label').textContent=study?'Práctica':'Ficha';syncExplode();
  if(study){document.body.classList.contains('inspector-collapsed')&&!compact()&&setPanel('inspector',false);renderStudy();if(compact())showMobile('inspector',true);}
  else if(quiz){quiz=null;viewer.select(selected);buildLabels();}
  if(ready)syncTools();
}
function startRound(topic){
  applyPreset(topics[topic].preset);quiz={topic,list:pickRound(topic,catalog.structures),index:-1,results:[],target:null};if(compact())showMobile('inspector',true);nextQuestion();
}
function nextQuestion(){
  quiz.index++;viewer.selected=null;viewer.hidden.clear();viewer.isolated=null;viewer.applyVisibility();
  if(quiz.index>=quiz.list.length){quiz.target=null;quiz.finished=true;viewer.fit();renderStudy();syncTools();return;}
  Object.assign(quiz,{target:quiz.list[quiz.index],missed:false,hint:false,feedback:null,solved:false});viewer.fit();renderStudy();updateLabels();syncTools();
}
function solve(ok,feedback){quiz.results.push({id:quiz.target,ok});quiz.solved=quiz.target;quiz.target=null;quiz.feedback=feedback;viewer.selected=quiz.solved;viewer.highlight();renderStudy();$('#quiz-next')?.focus({preventScroll:true});}
function answer(id){
  const target=itemOf(quiz.target),picked=itemOf(id),result=judge(target,picked);
  if(result==='correct'){const clean=!quiz.missed;solve(clean,{kind:'ok',text:clean?'¡Correcto!':'Correcto, al segundo intento o después.'});viewer.flash(id,'#35c774');return;}
  quiz.missed=true;viewer.flash(id,'#ffb020');
  quiz.feedback={kind:'warn',text:result==='side'?'Es la estructura, pero del otro lado. Derecha e izquierda son las de la persona, no las tuyas.':`Eso es ${lower(picked.name)}. Sigue buscando.`};renderStudy();
}
function reveal(){const id=quiz.target;quiz.missed=true;solve(false,{kind:'warn',text:'Aquí está. Observa su posición y sus vecinas.'});viewer.isolated=null;viewer.focus(id);viewer.flash(id,'#ffb020');}
function renderStudy(){
  const panel=$('#study-panel');
  if(!quiz){panel.innerHTML=`<h2>Reconoce la <span class="keyword">estructura</span></h2><p>Diez preguntas por ronda. Busca cada pieza en el modelo: gíralo, acércate y haz clic.</p><div class="topic-list">${Object.entries(topics).map(([k,t])=>`<button data-topic="${k}"><span class="system-symbol">${icon(t.icon)}</span><span class="go">${icon('arrowRight')}</span><span class="topic-text"><strong>${t.label}</strong><small>${t.detail}</small></span></button>`).join('')}</div>`;return;}
  const total=quiz.list.length,good=quiz.results.filter(r=>r.ok).length;
  const bar=`<div class="quiz-progress" role="img" aria-label="${good} aciertos de ${quiz.results.length} respondidas">${quiz.list.map((_,i)=>`<i class="${quiz.results[i]?quiz.results[i].ok?'ok':'miss':i===quiz.index?'now':''}"></i>`).join('')}</div>`;
  if(quiz.finished){
    const missed=quiz.results.filter(r=>!r.ok);
    panel.innerHTML=`${bar}<p class="quiz-score"><b>${good}</b> de ${total}</p><h2>${good===total?'Ronda perfecta':good>=total*.7?'Muy buen reconocimiento':'Buen comienzo, a repasar'}</h2><p>${missed.length?'Abre la ficha de las que se te resistieron:':'Identificaste todas al primer intento.'}</p>${missed.length?`<div class="related-list">${missed.map(r=>`<button data-select="${r.id}" style="--system:${systemOf(itemOf(r.id).system).color}">${escape(itemOf(r.id).name)}</button>`).join('')}</div>`:''}<button class="primary-button" data-topic="${quiz.topic}">Nueva ronda</button><button class="secondary-button wide" id="quiz-topics">Cambiar de tema</button>`;return;
  }
  const item=itemOf(quiz.solved||quiz.target),c=getContent(item,catalog.structures);
  panel.innerHTML=`${bar}<p class="quiz-count">Pregunta ${quiz.index+1} de ${total}</p><h2><small>${quiz.solved?'':'Encuentra'}</small>${escape(item.name)}</h2>${quiz.feedback?`<p class="quiz-feedback ${quiz.feedback.kind}">${escape(quiz.feedback.text)}</p>`:''}${quiz.solved?`<p>${escape(c.function)}</p><button id="quiz-next" class="primary-button">${quiz.index+1===total?'Ver resultado':'Siguiente'}<span class="go">${icon('arrowRight')}</span></button>`:`${quiz.hint?`<p class="model-note">${icon('pin')}<span>${escape(c.region)} · ${escape(lower(c.kind))}</span></p>`:''}<div class="card-actions">${quiz.hint?'':`<button id="quiz-hint">${icon('pin')}Pista</button>`}<button id="quiz-reveal">${icon('eye')}Mostrar</button></div>`}<button class="text-button" id="quiz-topics">Terminar ronda</button>`;
}

// ── Paneles en pantallas pequeñas ────────────────────────────────────────────
function updateInset(){
  if(!viewer)return;const sheet=$('#inspector').classList.contains('mobile-open'),drawer=$('#sidebar').classList.contains('mobile-open');let inset={};
  if(compact()&&sheet)inset=phone()?{bottom:$('#inspector').offsetHeight}:{right:$('#inspector').offsetWidth};else if(compact()&&drawer&&!phone())inset={left:$('#sidebar').offsetWidth};
  const view=$('#viewport').style;view.setProperty('--inset-bottom',(inset.bottom||0)+'px');view.setProperty('--inset-right',(inset.right||0)+'px');view.setProperty('--inset-left',(inset.left||0)+'px');
  // En presentación, el modelo se corre a la derecha para no quedar detrás de la ficha breve.
  if(document.body.classList.contains('presenting')&&innerWidth>=1000)inset={left:$('#presenter-caption').getBoundingClientRect().right*.55};
  // En el teléfono, los lóbulos se centran en el hueco que deja la barra de herramientas, para que quepan sus nombres.
  if(phone()&&viewer.specimen&&!inset.bottom)inset={right:$('.tool-rail').offsetWidth+10};
  if(ready)syncCard();viewer.setInset(inset);if(ready&&!viewer.touched)viewer.refit();
}
function closeMobile(){$$('#sidebar,#inspector').forEach(p=>p.classList.remove('mobile-open'));$$('[data-mobile]').forEach(b=>b.classList.toggle('active',b.dataset.mobile==='viewer'));updateInset();}
function showMobile(id,keep=false){
  const panel=id==='viewer'?null:$('#'+id),open=panel?.classList.contains('mobile-open');if(open&&keep)return;$$('#sidebar,#inspector').forEach(p=>p.classList.remove('mobile-open'));
  if(panel&&!open)panel.classList.add('mobile-open');const active=panel&&!open?id:'viewer';$$('[data-mobile]').forEach(b=>b.classList.toggle('active',b.dataset.mobile===active));updateInset();
}
// La separación solo tiene sentido con dos o más piezas visibles.
function syncExplode(){const count=Number($('#canvas-host').dataset.visible||0);$('.exploded-panel').hidden=workspace==='study'||count<2;}

// ── Herramientas para clase: enlaces que guardan la vista y modo presentación ─
const round=n=>Number(n.toFixed(3));
function viewState({present=false}={}){
  const p=new URLSearchParams();const cam=viewer.camera.position,t=viewer.controls.target;
  if(selected){p.set('s',selected);if(viewer.isolated===selected)p.set('i','1');else if(viewer.spotlight===selected)p.set('i','2');}
  p.set('l',catalog.systems.map(s=>Math.round((layers[s.id]||0)*100)).join('.'));
  p.set('c',[cam.x,cam.y,cam.z,t.x,t.y,t.z].map(round).join(','));
  if(viewer.hidden.size)p.set('h',[...viewer.hidden].join(','));
  if(viewer.explode)p.set('x',String(viewer.explode));
  if(viewer.clip.enabled)p.set('k',viewer.clip.axis+viewer.clip.percent+(viewer.clip.flipped?'f':''));
  if(!labelsOn)p.set('e','0');if(present)p.set('p','1');
  return p.toString();
}
function shareUrl(present){return location.href.split('#')[0]+'#'+viewState({present});}
async function applyViewState(hash){
  if(!hash)return false;
  if(!hash.includes('=')){const id=decodeURIComponent(hash);if(viewer.items.has(id)){select(id,'library');return true;}return false;}
  const p=new URLSearchParams(hash),id=p.get('s');if(id?!viewer.items.has(id):!p.get('l'))return false;
  if(workspace==='study')setWorkspace('explore');
  const specimen=itemOf(id)?.specimen;if(specimen){try{await viewer.loadSpecimen(specimen);}catch(error){console.error(error);toast('No se pudo cargar la pieza de estudio del enlace.');return false;}rememberBody();viewer.enterSpecimen(specimen);}else leaveSpecimen();
  const levels=(p.get('l')||'').split('.').map(Number);
  if(levels.length===catalog.systems.length&&levels.every(n=>n>=0&&n<=100)){layers={};catalog.systems.forEach((s,i)=>{layers[s.id]=levels[i]/100;if(levels[i])lastOpacity[s.id]=levels[i]/100;});}
  viewer.hidden=new Set((p.get('h')||'').split(',').filter(x=>viewer.items.has(x)));
  setSelected(id);viewer.hidden.delete(id);viewer.isolated=p.get('i')==='1'?id:null;viewer.spotlight=p.get('i')==='2'?id:null;
  if(id)showLayerOf(itemOf(id));viewer.setLayers(layers);viewer.select(id);
  viewer.setExplode(Math.max(0,Math.min(100,Number(p.get('x'))||0)));
  const k=/^([xyz])(\d{1,3})(f?)$/.exec(p.get('k')||'');
  viewer.setClip(k?{enabled:true,axis:k[1],percent:Math.min(100,Number(k[2])),flipped:!!k[3]}:{enabled:false});
  labelsOn=p.get('e')!=='0';viewer.setMeasuring(false);viewer.setAutoRotate(false);shared=true;
  const c=(p.get('c')||'').split(',').map(Number);
  if(c.length===6&&c.every(Number.isFinite)){viewer.cameraTo(viewer.camera.position.clone().set(c[0],c[1],c[2]),viewer.controls.target.clone().set(c[3],c[4],c[5]),0);viewer.touched=true;}else viewer.fit(viewer.framed);
  refresh();setPresenting(p.get('p')==='1');
  return true;
}
function share(){
  const local=/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)||location.protocol==='file:';
  dialog(`<h2>Comparte esta <span class="keyword">vista</span></h2><p>El enlace abre el atlas con la misma estructura, capas, ángulo de cámara, cortes y separación. Úsalo para preparar tu clase o para indicar a tus estudiantes exactamente qué observar.</p><input id="share-url" class="share-url" readonly aria-label="Enlace a esta vista" value="${escape(shareUrl(false))}"><label class="check-label share-check"><input type="checkbox" id="share-present"> Abrir directamente en modo presentación</label><button id="copy-link" class="primary-button">Copiar enlace <span class="go">${icon('link')}</span></button>${local?'<p class="share-note">Este enlace apunta a tu propio equipo. Para que otras personas lo abran, publica el atlas en un hosting (consulta el README) y comparte el enlace desde esa dirección.</p>':''}`);
  $('#share-url').addEventListener('focus',e=>e.target.select());
  $('#share-present').addEventListener('change',e=>{$('#share-url').value=shareUrl(e.target.checked);});
}
async function copyLink(){
  const field=$('#share-url');if(!field)return;
  try{await navigator.clipboard.writeText(field.value);}catch{field.focus();field.select();try{document.execCommand('copy');}catch{toast('Selecciona el enlace y cópialo con Ctrl+C.');return;}}
  $('#copy-link').firstChild.textContent='Enlace copiado ';toast('Enlace copiado al portapapeles');
}
async function capture(){
  const blob=await viewer.capture();if(!blob){toast('No se pudo crear la captura.');return;}const url=URL.createObjectURL(blob);
  dialog(`<h2>Tu vista, lista para <span class="keyword">guardar</span></h2><img id="capture-preview" src="${url}" alt="Captura PNG de la vista anatómica"><a class="primary-button" href="${url}" download="atlas-anatomico-3d-${selected||'cuerpo'}.png">Descargar PNG <span class="go">${icon('arrowDown')}</span></a><p class="dialog-note">La imagen incluye los créditos del modelo. Puedes guardarla para tu material de estudio.</p>`);
  $('#dialog').addEventListener('close',()=>setTimeout(()=>URL.revokeObjectURL(url),60000),{once:true});
}
// La presentación incluye la pantalla completa; al salir de ella (Esc del navegador) se cierra también la presentación.
let presentFullscreen=false;
async function setPresenting(on){
  if(on&&workspace==='study')setWorkspace('explore');document.body.classList.toggle('presenting',on);$('#presenter').hidden=!on;$('#present-toggle').setAttribute('aria-pressed',String(on));
  if(on){closeMobile();if(!document.fullscreenElement&&document.documentElement.requestFullscreen){try{await document.documentElement.requestFullscreen();presentFullscreen=true;}catch{}}}
  else{if(viewer?.controls.autoRotate){viewer.setAutoRotate(false);syncTools();}if(presentFullscreen&&document.fullscreenElement){presentFullscreen=false;try{await document.exitFullscreen();}catch{}}presentFullscreen=false;}
  requestAnimationFrame(()=>{updateInset();buildLabels();if(viewer)syncCard();});
}

const actions={
  restore:reset,'home-view':()=>{viewer.fit(viewer.isolated);syncTools();},'back-to-all':backToAll,'show-hidden':()=>{viewer.hidden.clear();viewer.applyVisibility();refresh();},
  'labels-toggle':()=>{labelsOn=!labelsOn;syncTools();updateLabels();},
  'clip-toggle':()=>{viewer.setClip({enabled:!viewer.clip.enabled});syncTools();},'close-clip':()=>{viewer.setClip({enabled:false});syncTools();},
  'rotate-toggle':()=>{viewer.setAutoRotate(!viewer.controls.autoRotate);syncTools();},
  'measure-toggle':()=>{if(!viewer.measuring&&viewer.explode){viewer.setExplode(0);toast('Se restauró la posición anatómica para medir.');}viewer.setMeasuring(!viewer.measuring);syncTools();},
  'measure-clear':()=>viewer.clearMeasure(),'share-view':share,'copy-link':copyLink,capture,
  'present-toggle':()=>setPresenting(!document.body.classList.contains('presenting')),'present-exit':()=>setPresenting(false),
  'present-prev':()=>step(-1),'present-next':()=>step(1),'sheet-prev':()=>step(-1),'sheet-next':()=>step(1),
  'zoom-in':()=>viewer.zoom(.8),'zoom-out':()=>viewer.zoom(1.25),
  isolate:()=>{if(viewer.isolated===selected){backToAll();return;}showLayerOf(itemOf(selected));viewer.hidden.delete(selected);viewer.isolated=null;viewer.setLayers(layers);viewer.isolate(selected);refresh();},
  'open-card':()=>{if(compact())showMobile('inspector',true);else setPanel('inspector',false);},
  'focus-structure':focusSelected,'thumb-focus':focusSelected,'hide-structure':hideSelected,
  'quiz-next':nextQuestion,'quiz-hint':()=>{quiz.hint=true;renderStudy();},'quiz-reveal':reveal,'quiz-topics':()=>{quiz=null;viewer.select(selected);renderStudy();buildLabels();syncTools();}
};
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.mobile)showMobile(d.mobile);
  if(!ready)return;
  if(d.select)select(d.select,b.closest('#labels')?'label':'library');
  if(d.specimen)openSpecimen(d.specimen);
  if(d.toggle||d.solo)leaveSpecimen();
  if(d.expand)toggleSystem(d.expand);
  if(d.region)toggleRegion(d.region);
  if(d.toggle){const id=d.toggle;if(layers[id]){lastOpacity[id]=layers[id];layers[id]=0;}else layers[id]=lastOpacity[id]||1;if(viewer.isolated)viewer.isolated=null;shared=false;viewer.setLayers(layers);refresh();}
  if(d.solo){for(const s of catalog.systems)layers[s.id]=s.id===d.solo?1:0;viewer.isolated=null;shared=false;viewer.setLayers(layers);if(selected&&itemOf(selected).system!==d.solo){setSelected(null);viewer.select(null);}viewer.fit();refresh();}
  if(d.preset)applyPreset(d.preset);
  if(d.topic)startRound(d.topic);
  if(d.thumbView){thumbView=d.thumbView;$$('[data-thumb-view]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));$('#structure-thumbnail').classList.add('is-loading');paintFigures(selected);}
  if(d.workspace&&d.workspace!==workspace)setWorkspace(d.workspace);
  if(d.view)viewer.setView(d.view);
  if(d.axis){viewer.setClip({axis:d.axis});$$('[data-axis]').forEach(x=>x.classList.toggle('active',x===b));}
  if(Object.hasOwn(actions,b.id))actions[b.id]();
});
document.addEventListener('input',e=>{
  if(!ready)return;const target=e.target;
  if(target.dataset.opacity){const id=target.dataset.opacity;if(leaveSpecimen()){renderInspector();buildLabels();}layers[id]=Number(target.value)/100;lastOpacity[id]=layers[id];target.nextElementSibling.textContent=target.value+'%';viewer.setLayers(layers);syncTools();}
  if(target.id==='explode'){viewer.setExplode(Number(target.value));$('#explode-value').textContent=target.value+'%';}
  if(target.id==='clip-position'){viewer.setClip({percent:Number(target.value)});$('#clip-value').textContent=target.value+'%';}
});
$('#clip-flip').addEventListener('change',e=>viewer?.setClip({flipped:e.target.checked}));
// Al separar, la cámara retrocede lo necesario, salvo que ya se haya elegido un encuadre a mano.
$('#explode').addEventListener('change',()=>{if(ready&&!viewer.touched)viewer.fit(viewer.framed);});
document.addEventListener('keydown',e=>{
  if($('#dialog').open||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key==='/'){e.preventDefault();if(compact())showMobile('sidebar',true);else setPanel('sidebar',false);$('#search').focus();return;}
  if(!ready)return;const keys={r:'home-view',l:'labels-toggle',c:'clip-toggle',m:'measure-toggle',p:'present-toggle'},key=e.key.toLowerCase();
  if(keys[key]&&!$('#'+keys[key]).hidden){e.preventDefault();$('#'+keys[key]).click();}
  if((e.key==='ArrowRight'||e.key==='ArrowLeft')&&!quiz){e.preventDefault();step(e.key==='ArrowRight'?1:-1);}
  if(e.key==='Escape'){
    // Un paso a la vez: primero la presentación, luego las herramientas, luego la pieza aislada.
    if(document.body.classList.contains('presenting')){setPresenting(false);return;}
    if(viewer.measuring||viewer.clip.enabled){viewer.setMeasuring(false);viewer.setClip({enabled:false});syncTools();return;}
    if(viewer.framed||viewer.specimen)backToAll();else closeMobile();
  }
});
window.addEventListener('resize',()=>{if(!compact())closeMobile();else updateInset();if(ready)buildLabels();});
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&presentFullscreen&&document.body.classList.contains('presenting')){presentFullscreen=false;setPresenting(false);}});

async function init(){
  try{
    const response=await fetch(new URL('../assets/models/catalog.json',import.meta.url));if(!response.ok)throw new Error('No se encontró el catálogo anatómico.');catalog=await response.json();
    viewer=new AnatomyViewer($('#canvas-host'),catalog,{
      progress:(n,total,name)=>{$('#load-progress').value=n/total*100;$('#loading-detail').textContent=`${name} · ${n} de ${total} sistemas`;},
      select,hover:showHover,
      interact:()=>{$('#navigation-hint').classList.add('is-done');$('#hover-name').hidden=true;},
      render:()=>{updateLabels();syncCameraView();},
      visibility:count=>{$('#visible-count').textContent=count+(count===1?' visible':' visibles');syncExplode();if(count<2&&viewer?.explode){viewer.setExplode(0);$('#explode').value=0;$('#explode-value').textContent='0%';}},
      measure:value=>{$('#measure-text').textContent=value===null?'Selecciona dos puntos sobre el modelo.':value==='first'?'Primer punto marcado. Selecciona el segundo.':`${value.toFixed(1)} mm · distancia en este modelo`;$('#measure-clear').hidden=value===null;},
      error:message=>dialog(`<h2>El visor necesita recuperarse</h2><p>${escape(message)}</p><button class="primary-button" onclick="location.reload()">Recargar visor</button>`)
    });
    viewer.setLayers(layers);renderSystems();await viewer.load();ready=true;$('#structure-count').textContent=catalog.structures.length+' estructuras';refresh();viewer.fit();
    await applyViewState(location.hash.slice(1));window.addEventListener('hashchange',()=>applyViewState(location.hash.slice(1)));$('#loading').hidden=true;
  }catch(error){console.error(error);$('#loading-title').textContent='No se pudo abrir el atlas';$('#loading-detail').textContent=error.message||'Verifica que WebGL 2 esté disponible en tu navegador.';$('#loading-detail').style.maxWidth='80%';$('#loading-detail').style.textAlign='center';$('#load-progress').hidden=true;const retry=document.createElement('button');retry.className='primary-button';retry.textContent='Reintentar';retry.onclick=()=>location.reload();$('#loading').append(retry);}
}
init();
