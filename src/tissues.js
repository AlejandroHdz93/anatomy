// Tejidos distintos dentro de una misma malla.
// Los GLB conservan el orden de los componentes de BodyParts3D, así que cada rango de vértices corresponde
// a piezas con nombre en catalog.json (componentNames). Si se reconstruyen los GLB hay que revisar los rangos:
// `vertices` evita aplicarlos a una malla distinta.
const palette={
  coronary:'#c22a1f',cardiacVein:'#4f6d9e',
  airway:'#ead9c1',pulmonaryArtery:'#5674a6',pulmonaryVein:'#b4483e'
};
const names=Object.keys(palette);
export const tissues={
  // Ramas coronarias (arterias) y seno coronario con venas cardíacas.
  heart:{vertices:15363,parts:{coronary:[[9900,12030],[12234,14860],[15326,15362]],cardiacVein:[[12031,12233],[14861,15325]]}},
  // La fuente representa los pulmones por dentro: árbol bronquial, arterias y venas; no incluye la superficie de los lóbulos.
  // En el derecho, dos segmentos arteriales vienen fuera de lugar (unos 20 cm más abajo) y no se muestran.
  'right-lung':{vertices:12199,omit:[[0,57]],parts:{airway:[[58,6625]],pulmonaryArtery:[[6626,10210]],pulmonaryVein:[[10211,12198]]}},
  'left-lung':{vertices:6808,parts:{airway:[[0,1799]],pulmonaryArtery:[[1800,5270]],pulmonaryVein:[[5271,6807]]}},
  // La fuente incluye los globos oculares y las glándulas lagrimales dentro del cráneo: no son hueso y taparían las órbitas.
  skull:{vertices:29437,omit:[[0,15043]]}
};
const covers=(ranges,i)=>ranges.some(([a,b])=>i>=a&&i<=b);

// Devuelve el índice sin las piezas omitidas y, si la estructura tiene varios tejidos, su número por vértice (0 = tejido principal).
export function separate(id,count,index){
  const t=tissues[id];if(!t||t.vertices!==count)return {index,part:null,trimmed:false};
  const part=t.parts?new Uint8Array(count):null;for(const [name,ranges] of Object.entries(t.parts||{}))for(const [a,b] of ranges)part.fill(names.indexOf(name)+1,a,b+1);
  if(!t.omit)return {index,part,trimmed:false};
  const kept=[];for(let i=0;i<index.length;i+=3)if(!covers(t.omit,index[i])&&!covers(t.omit,index[i+1])&&!covers(t.omit,index[i+2]))kept.push(index[i],index[i+1],index[i+2]);
  return {index:Uint32Array.from(kept),part,trimmed:true};
}
// Color sRGB por vértice; el cuarto valor indica cuánto sustituye al color de la estructura.
export function partColors(part){
  const rgb=names.map(n=>[1,3,5].map(i=>parseInt(palette[n].slice(i,i+2),16))),out=new Uint8Array(part.length*4);
  for(let i=0;i<part.length;i++)if(part[i]){const c=rgb[part[i]-1];out[i*4]=c[0];out[i*4+1]=c[1];out[i*4+2]=c[2];out[i*4+3]=255;}
  return out;
}
