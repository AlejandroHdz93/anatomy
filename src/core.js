export const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
export const normalize=text=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function searchCatalog(structures,query){const words=normalize(query).trim().split(/\s+/);const rank=s=>{const name=normalize(s.name);return name.startsWith(words[0])?0:name.includes(' '+words[0])?1:2;};return structures.filter(s=>words.every(w=>normalize(`${s.name} ${s.latin} ${s.sourceName} ${s.fma.join(' ')}`).includes(w))).map((s,i)=>[rank(s),i,s]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).map(x=>x[2]);}
export function distanceMM(a,b){return Math.hypot(...a.map((x,i)=>x-b[i]))*1000;}
export function sectionPlane(axis,percent,flipped,bounds){const i={x:0,y:1,z:2}[axis];const position=bounds[0][i]+clamp(percent,0,100)/100*(bounds[1][i]-bounds[0][i]);const normal=[0,0,0];normal[i]=flipped?1:-1;return {normal,constant:-normal[i]*position,position};}
export const presets={general:{skeletal:1,muscular:0,cardio:1,respiratory:1,digestive:1,nervous:1,urinary:1,skin:0},skeleton:{skeletal:1},muscle:{skeletal:1,muscular:1},thorax:{cardio:1,respiratory:1,digestive:1,nervous:1,urinary:1}};
