// Práctica de reconocimiento: temas, rondas y evaluación de respuestas (sin interfaz).
import {sideOf} from './content.js';
import {pairName} from './library.js';

const both=(...names)=>names.flatMap(n=>['right-'+n,'left-'+n]);
const muscles=(...pairs)=>pairs.flatMap(([r,l])=>['muscle-right-'+r,'muscle-left-'+l]);
export const topics={
  mixed:{label:'Mixto',detail:'Huesos y órganos',icon:'layers',preset:'general',pool:['heart','liver','stomach','large-intestine','brain','skull','sternum',...both('lung','femur','humerus','tibia','clavicle','hip-bone')]},
  bones:{label:'Huesos',detail:'Esqueleto',icon:'bone',preset:'skeleton',pool:['skull','mandible','sternum','sacrum',...both('clavicle','scapula','humerus','radius','ulna','hip-bone','femur','tibia','fibula','patella','hand-bones','foot-bones')]},
  muscles:{label:'Músculos',detail:'Capa superficial',icon:'muscle',preset:'muscle',pool:[...both('pectoralis'),...muscles([77,89],[78,90],[79,91],[80,92],[81,93],[83,95],[84,96],[85,97],[86,98],[88,100])]},
  organs:{label:'Órganos',detail:'Tórax, abdomen y encéfalo',icon:'heart',preset:'thorax',pool:['heart','aorta','trachea','esophagus','liver','stomach','small-intestine','large-intestine','bladder','brain','cerebellum',...both('lung','kidney')]}
};
// Elige estructuras al azar sin repetir el mismo hueso o músculo del otro lado.
export function pickRound(topic,structures,length=10,random=Math.random){
  const items=topics[topic].pool.map(id=>structures.find(s=>s.id===id)).filter(Boolean),deck=items.map(item=>[random(),item]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]),seen=new Set(),round=[];
  for(const item of deck){const name=pairName(item.name);if(seen.has(name))continue;seen.add(name);round.push(item.id);if(round.length===length)break;}
  return round;
}
// 'side' = es la estructura correcta, pero del lado contrario.
export function judge(target,picked){
  if(target.id===picked.id)return 'correct';
  return sideOf(target)&&sideOf(picked)&&pairName(target.name)===pairName(picked.name)?'side':'wrong';
}
