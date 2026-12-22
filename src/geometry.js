// Refinado de superficies, sin dependencias de Three.js (se usa también desde scripts y pruebas).
// La subdivisión es interpolante (triángulos PN): los vértices originales de BodyParts3D no se mueven,
// solo se añaden puntos intermedios que siguen la curvatura que indican las normales.

export const pointKey=(p,i)=>Math.round(p[i*3]*1e6)+'_'+Math.round(p[i*3+1]*1e6)+'_'+Math.round(p[i*3+2]*1e6);
// Une vértices duplicados en la misma posición para que no aparezcan costuras y descarta los que ningún triángulo usa.
// `part` (opcional) identifica el tejido: dos tejidos que se tocan no se mezclan.
export function weld(position,index,ao,part){
  const count=position.length/3,remap=new Int32Array(count).fill(-1),seen=new Map(),pos=[],occ=[],hits=[],kind=[];
  for(const i of index){
    if(remap[i]>=0)continue;const key=pointKey(position,i)+(part?'_'+part[i]:'');
    let id=seen.get(key);
    if(id===undefined){id=hits.length;seen.set(key,id);pos.push(position[i*3],position[i*3+1],position[i*3+2]);occ.push(0);hits.push(0);kind.push(part?part[i]:0);}
    occ[id]+=ao?ao[i]:255;hits[id]++;remap[i]=id;
  }
  const tri=[];
  for(let t=0;t<index.length;t+=3){const a=remap[index[t]],b=remap[index[t+1]],c=remap[index[t+2]];if(a!==b&&b!==c&&a!==c)tri.push(a,b,c);}
  return {position:Float32Array.from(pos),index:Uint32Array.from(tri),ao:Float32Array.from(occ,(v,i)=>v/hits[i]),part:part?Uint8Array.from(kind):null};
}

// Normales ponderadas por ángulo (los triángulos alargados de la simplificación pesan menos) con suavizado opcional.
export function smoothNormals(position,index,passes=0){
  const n=new Float32Array(position.length);
  const at=(i,k)=>position[i*3+k];
  for(let t=0;t<index.length;t+=3){
    const v=[index[t],index[t+1],index[t+2]];
    const e=[0,1,2].map(k=>{const a=v[k],b=v[(k+1)%3];const d=[at(b,0)-at(a,0),at(b,1)-at(a,1),at(b,2)-at(a,2)];const l=Math.hypot(...d)||1e-12;return [d[0]/l,d[1]/l,d[2]/l];});
    let fx=e[0][1]*e[1][2]-e[0][2]*e[1][1],fy=e[0][2]*e[1][0]-e[0][0]*e[1][2],fz=e[0][0]*e[1][1]-e[0][1]*e[1][0];
    const l=Math.hypot(fx,fy,fz);if(l<1e-9)continue;fx/=l;fy/=l;fz/=l;
    for(let k=0;k<3;k++){const p=e[(k+2)%3],q=e[k];const w=Math.acos(Math.max(-1,Math.min(1,-(p[0]*q[0]+p[1]*q[1]+p[2]*q[2]))));const i=v[k]*3;n[i]+=fx*w;n[i+1]+=fy*w;n[i+2]+=fz*w;}
  }
  normalizeAll(n);
  for(let s=0;s<passes;s++){
    const m=n.slice();
    for(let t=0;t<index.length;t+=3)for(let k=0;k<3;k++){
      const a=index[t+k]*3,b=index[t+(k+1)%3]*3;
      if(n[a]*n[b]+n[a+1]*n[b+1]+n[a+2]*n[b+2]<.35)continue; // respeta aristas marcadas
      for(let c=0;c<3;c++){m[a+c]+=n[b+c]*.16;m[b+c]+=n[a+c]*.16;}
    }
    normalizeAll(m);n.set(m);
  }
  return n;
}
function normalizeAll(n){for(let i=0;i<n.length;i+=3){const l=Math.hypot(n[i],n[i+1],n[i+2]);if(l>1e-9){n[i]/=l;n[i+1]/=l;n[i+2]/=l;}else n[i+1]=1;}}

// Un nivel divide cada triángulo en cuatro.
export function subdivide({position,normal,index,ao,part}){
  const base=position.length/3,maxEdges=index.length;
  const pos=new Float32Array((base+maxEdges)*3),nor=new Float32Array((base+maxEdges)*3),occ=new Float32Array(base+maxEdges),kind=part?new Uint8Array(base+maxEdges):null;
  pos.set(position);nor.set(normal);occ.set(ao);kind?.set(part);
  let next=base;const mids=new Map(),out=new Uint32Array(index.length*4);
  const mid=(i,j)=>{
    const a=i<j?i:j,b=i<j?j:i,key=a*4194304+b;const found=mids.get(key);if(found!==undefined)return found;
    const A=a*3,B=b*3,M=next*3;
    const dx=position[B]-position[A],dy=position[B+1]-position[A+1],dz=position[B+2]-position[A+2],len2=dx*dx+dy*dy+dz*dz||1e-18;
    const ax=normal[A],ay=normal[A+1],az=normal[A+2],bx=normal[B],by=normal[B+1],bz=normal[B+2];
    const wa=dx*ax+dy*ay+dz*az,wb=-(dx*bx+dy*by+dz*bz),same=ax*bx+ay*by+az*bz>.1;
    let ox=0,oy=0,oz=0;
    if(same){ox=-(wa*ax+wb*bx)/8;oy=-(wa*ay+wb*by)/8;oz=-(wa*az+wb*bz)/8;const o=Math.hypot(ox,oy,oz),cap=Math.sqrt(len2)*.16;if(o>cap){ox*=cap/o;oy*=cap/o;oz*=cap/o;}}
    pos[M]=(position[A]+position[B])/2+ox;pos[M+1]=(position[A+1]+position[B+1])/2+oy;pos[M+2]=(position[A+2]+position[B+2])/2+oz;
    const sx=ax+bx,sy=ay+by,sz=az+bz,v=2*(dx*sx+dy*sy+dz*sz)/len2;
    let nx=sx-v*dx,ny=sy-v*dy,nz=sz-v*dz;const hl=Math.hypot(nx,ny,nz)||1;nx=sx+2*nx/hl;ny=sy+2*ny/hl;nz=sz+2*nz/hl;const nl=Math.hypot(nx,ny,nz)||1;
    nor[M]=nx/nl;nor[M+1]=ny/nl;nor[M+2]=nz/nl;occ[next]=(ao[a]+ao[b])/2;if(kind)kind[next]=part[a];
    mids.set(key,next);return next++;
  };
  for(let t=0,o=0;t<index.length;t+=3){
    const a=index[t],b=index[t+1],c=index[t+2],ab=mid(a,b),bc=mid(b,c),ca=mid(c,a);
    out[o++]=a;out[o++]=ab;out[o++]=ca;out[o++]=ab;out[o++]=b;out[o++]=bc;out[o++]=ca;out[o++]=bc;out[o++]=c;out[o++]=ab;out[o++]=bc;out[o++]=ca;
  }
  return {position:pos.slice(0,next*3),normal:nor.slice(0,next*3),index:out,ao:occ.slice(0,next),part:kind?.slice(0,next)||null};
}

// Refina hasta el número de triángulos indicado. Las mallas densas conservan su detalle original.
export function refine({position,index,ao,part},{maxTriangles=24000,levels=1}={}){
  const mesh=weld(position,index,ao,part),tris=mesh.index.length/3;
  mesh.normal=smoothNormals(mesh.position,mesh.index,tris<9000?2:tris<30000?1:0);
  let result=mesh;
  for(let i=0;i<levels&&result.index.length/3*4<=maxTriangles;i++)result=subdivide(result);
  return result;
}

// Eje principal (potencia sobre la covarianza): orienta las fibras musculares.
export function principalAxis(position){
  const n=position.length/3,m=[0,0,0];for(let i=0;i<position.length;i+=3){m[0]+=position[i]/n;m[1]+=position[i+1]/n;m[2]+=position[i+2]/n;}
  const c=[0,0,0,0,0,0];
  for(let i=0;i<position.length;i+=3){const x=position[i]-m[0],y=position[i+1]-m[1],z=position[i+2]-m[2];c[0]+=x*x;c[1]+=x*y;c[2]+=x*z;c[3]+=y*y;c[4]+=y*z;c[5]+=z*z;}
  let v=[.3,.9,.2];
  for(let k=0;k<40;k++){const w=[c[0]*v[0]+c[1]*v[1]+c[2]*v[2],c[1]*v[0]+c[3]*v[1]+c[4]*v[2],c[2]*v[0]+c[4]*v[1]+c[5]*v[2]];const l=Math.hypot(...w)||1;v=w.map(x=>x/l);}
  let min=Infinity,max=-Infinity,side=0;
  for(let i=0;i<position.length;i+=3){const x=position[i]-m[0],y=position[i+1]-m[1],z=position[i+2]-m[2],d=x*v[0]+y*v[1]+z*v[2];min=Math.min(min,d);max=Math.max(max,d);side+=Math.max(0,x*x+y*y+z*z-d*d);}
  const width=Math.sqrt(side/n)*2;
  return {axis:v,center:m.map((x,i)=>x+v[i]*(min+max)/2),half:(max-min)/2||1e-6,slender:(max-min)/(width||1e-6)};
}
