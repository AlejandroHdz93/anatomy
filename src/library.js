// Organización de la biblioteca: regiones del cuerpo, pares derecho/izquierdo y resaltado de búsqueda.
import {getContent,sideOf} from './content.js';
import {normalize} from './core.js';

const zones={
  skeletal:[
    ['Cabeza',['Cabeza','Cara']],
    ['Columna cervical',['Cuello']],
    ['Columna torácica',['Tórax posterior','Columna y tórax']],
    ['Columna lumbar y sacro',['Espalda baja','Pelvis posterior']],
    ['Costillas y esternón',['Tórax anterior','Tórax']],
    ['Hombro, brazo y mano',['Cintura escapular','Brazo','Antebrazo','Mano']],
    ['Pelvis, pierna y pie',['Pelvis','Muslo','Rodilla','Pierna','Pie']]
  ],
  muscular:[
    ['Cuello y tronco',['Cuello','Cuello y espalda alta','Tórax anterior','Pared abdominal','Tronco']],
    ['Hombro, brazo y mano',['Hombro','Brazo anterior','Brazo posterior','Brazo','Antebrazo','Mano']],
    ['Cadera, pierna y pie',['Región glútea','Muslo anterior','Muslo','Pierna anterior','Pierna posterior','Pierna','Pie']]
  ]
};
export const pairName=name=>name.replace(/\s+(derech[oa]|izquierd[oa])$/i,'');

// Une «Fémur derecho» y «Fémur izquierdo» en una sola fila con dos opciones.
export function pairRows(items){
  const rows=[],byName=new Map();
  for(const item of items){
    const side=sideOf(item),label=pairName(item.name);
    if(!side){rows.push({label,id:item.id});continue;}
    let row=byName.get(label);if(!row){row={label};byName.set(label,row);rows.push(row);}row[side]=item.id;
  }
  // Una pieza lateral sin pareja se muestra con su nombre completo.
  return rows.map(row=>row.id||(row.right&&row.left)?row:{label:items.find(x=>x.id===(row.right||row.left)).name,id:row.right||row.left});
}
export function groupSystem(system,structures){
  const items=structures.filter(x=>x.system===system),plan=zones[system];if(!plan)return [{title:'',rows:pairRows(items)}];
  const region=new Map(items.map(x=>[x.id,getContent(x,structures).region])),groups=plan.map(([title,regions])=>({title,rows:pairRows(regions.flatMap(r=>items.filter(x=>region.get(x.id)===r)))}));
  const known=new Set(plan.flatMap(([,regions])=>regions)),rest=items.filter(x=>!known.has(region.get(x.id)));
  if(rest.length)groups.push({title:'Otras',rows:pairRows(rest)});
  return groups.filter(g=>g.rows.length);
}

export const idsOf=group=>group.rows.flatMap(r=>r.id?[r.id]:[r.right,r.left]);

// Divide un nombre en partes [texto, coincide] sin importar tildes ni mayúsculas.
export function matchParts(name,query){
  const words=normalize(query).trim().split(/\s+/).filter(Boolean),plain=[...name].map(c=>normalize(c)[0]||' ').join(''),chars=[...name],hit=new Array(chars.length).fill(false);
  for(const word of words){const at=plain.indexOf(word);if(at>=0)hit.fill(true,at,at+word.length);}
  const parts=[];chars.forEach((c,i)=>{const last=parts.at(-1);if(last&&last[1]===hit[i])last[0]+=c;else parts.push([c,hit[i]]);});return parts;
}
