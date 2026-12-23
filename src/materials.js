import * as THREE from 'three';

// Colores naturalistas aproximados, al estilo de un atlas ilustrado.
// Ayudan a reconocer tejidos; no representan un escaneo de tejido real.
const base={skeletal:'#ecd5b1',muscular:'#93392f',cardio:'#a63a34',respiratory:'#d79f98',digestive:'#cc9580',nervous:'#e0bdab',urinary:'#8a4a40',skin:'#c9a58c'};
const byId={
  heart:'#93493c','pulmonary-trunk':'#55739f',svc:'#506d9c',ivc:'#506d9c',
  liver:'#74342a',gallbladder:'#5f7f3c',pancreas:'#dfae78',stomach:'#d29186',esophagus:'#c37e72','small-intestine':'#dba08d','large-intestine':'#c4846b',
  trachea:'#e6d3bf','right-bronchus':'#e6d3bf','left-bronchus':'#e6d3bf',
  brain:'#dfb9aa',cerebellum:'#d3a394','spinal-cord':'#ecdcb8',
  'right-kidney':'#853f36','left-kidney':'#853f36','right-ureter':'#dab590','left-ureter':'#dab590',bladder:'#d59c88',
  'skeletal-other':'#c3d2d8'
};
// Color con el que se pinta la pieza elegida: el naranja de la identidad, aclarado.
export const PICK='#ff6d2e';
// Carácter de cada tejido. cells: tamaño del grano respecto a la pieza; bump: relieve; mottle: variación de color;
// tint: color de las vetas; cavity: color de los huecos; cut: color de la superficie de corte.
const tissue={
  bone:{cells:46,bump:.10,mottle:.26,tint:'#c39a63',cavity:'#6e4a2c',cut:'#d9a98a',grain:1},
  cartilage:{cells:30,bump:.05,mottle:.1,tint:'#9fb6c1',cavity:'#53707f',cut:'#dfe9ec',grain:0},
  muscle:{cells:34,bump:.34,mottle:.34,tint:'#d58a78',cavity:'#3d0f0d',cut:'#b5534a',grain:0,fiber:1},
  heart:{cells:44,bump:.10,mottle:.34,tint:'#c08457',cavity:'#3a0d0c',cut:'#a8534a',grain:0},
  vessel:{cells:40,bump:.05,mottle:.1,tint:'#ffffff',cavity:'#2c1420',cut:'#7d2621',grain:0},
  lung:{cells:58,bump:.16,mottle:.3,tint:'#8f5f63',cavity:'#5a2a2c',cut:'#e2a9a2',grain:.4},
  gland:{cells:52,bump:.1,mottle:.18,tint:'#a65a49',cavity:'#2e0f0c',cut:'#8e473b',grain:.2},
  gut:{cells:44,bump:.08,mottle:.24,tint:'#b9594d',cavity:'#6a2c24',cut:'#d98f80',grain:0},
  brain:{cells:40,bump:.05,mottle:.22,tint:'#c98376',cavity:'#7d3f38',cut:'#ead2c4',grain:0},
  skin:{cells:90,bump:.06,mottle:.1,tint:'#a06a55',cavity:'#6d4434',cut:'#d99e86',grain:0},
  lobe:{cells:58,bump:.12,mottle:.08,tint:'#f2e4dc',cavity:'#43343a',cut:'#e2a9a2',grain:.3}
};
function tissueOf(item){
  if(item.specimen)return 'lobe';
  if(item.id==='skeletal-other')return 'cartilage';
  if(item.id==='heart')return 'heart';
  if(/lung$/.test(item.id))return 'lung';
  if(/^(liver|pancreas|gallbladder|right-kidney|left-kidney)$/.test(item.id))return 'gland';
  return {skeletal:'bone',muscular:'muscle',cardio:'vessel',respiratory:'cartilage',digestive:'gut',nervous:'brain',urinary:'gut',skin:'skin'}[item.system];
}
// Variación leve y estable para distinguir músculos y huesos vecinos.
function jitter(id){let h=0;for(const c of id)h=(h*31+c.charCodeAt(0))>>>0;return ((h%1000)/1000-.5);}

export function colorFor(item){
  if(item.color||byId[item.id])return item.color||byId[item.id];
  if(item.system==='cardio')return /vein|vena/i.test(item.sourceName+item.name)?'#506d9c':'#a83b35';
  const color=new THREE.Color(base[item.system]||'#cccccc');
  if(item.system==='muscular'||item.system==='skeletal'){const hsl={};color.getHSL(hsl);color.setHSL(hsl.h,hsl.s,THREE.MathUtils.clamp(hsl.l+jitter(item.id)*(item.system==='muscular'?.08:.03),0,1));}
  return '#'+color.getHexString();
}

const vertexHead=`#include <common>
attribute float ao;varying float vAo;varying vec3 vP;
#ifdef PARTS
attribute vec4 part;varying vec4 vPart;
#endif`;
const vertexBody=`#include <begin_vertex>
vAo=ao;vP=position;
#ifdef PARTS
vPart=vec4(pow(part.rgb,vec3(2.2)),part.a);
#endif`;
const fragmentHead=`#include <common>
varying float vAo;varying vec3 vP;
#ifdef PARTS
varying vec4 vPart;
#else
const vec4 vPart=vec4(0.);
#endif
uniform vec3 uTint,uCavity,uCut,uAxis,uCenter,uGlow,uPick;uniform vec4 uGrain;uniform float uHalf,uFiber,uTendon,uGlowPower,uPicked,uSection,uVeil;
float hash3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
// Ruido de valor con derivada analítica: una sola evaluación da color y relieve.
vec4 noised(vec3 x){vec3 i=floor(x),w=x-i,u=w*w*(3.-2.*w),du=6.*w*(1.-w);
 float a=hash3(i),b=hash3(i+vec3(1,0,0)),c=hash3(i+vec3(0,1,0)),d=hash3(i+vec3(1,1,0)),e=hash3(i+vec3(0,0,1)),f=hash3(i+vec3(1,0,1)),g=hash3(i+vec3(0,1,1)),h=hash3(i+vec3(1,1,1));
 float k1=b-a,k2=c-a,k3=e-a,k4=a-b-c+d,k5=a-c-e+g,k6=a-b-e+f,k7=-a+b+c-d+e-f-g+h;
 return vec4(a+k1*u.x+k2*u.y+k3*u.z+k4*u.x*u.y+k5*u.y*u.z+k6*u.z*u.x+k7*u.x*u.y*u.z,
 du*vec3(k1+k4*u.y+k6*u.z+k7*u.y*u.z,k2+k5*u.z+k4*u.x+k7*u.z*u.x,k3+k6*u.x+k5*u.y+k7*u.x*u.y));}
vec4 fine;float fineFade;float hollow;`;
const fragmentColor=`#include <color_fragment>
{
 vec3 local=vP-uCenter;float along=dot(local,uAxis);
 vec3 q=(local-uAxis*along*uFiber)*uGrain.x;
 fineFade=1.-smoothstep(.45,1.3,length(fwidth(q)));
 fine=noised(q);
 float broad=noised(local*uGrain.x*.17+7.3).x;
 float veins=mix(smoothstep(.42,.75,broad),fine.x,.45*fineFade*(.4+uFiber*.6));
 diffuseColor.rgb=mix(diffuseColor.rgb,uTint,veins*uGrain.z);
 diffuseColor.rgb=mix(diffuseColor.rgb,vPart.rgb*(.94+.12*broad),vPart.a);
 diffuseColor.rgb*=1.-uGrain.w*.16*fineFade*smoothstep(.62,.9,fine.x);
 // Los músculos alargados terminan en tendón, más claro y nacarado.
 float ends=smoothstep(.76,.99,abs(along)/uHalf+(broad-.5)*.12+(fine.x-.5)*.10*fineFade);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.69,.57),ends*uTendon);
 // La pieza elegida se pinta de un solo color y conserva su relieve, sin brillos añadidos.
 diffuseColor.rgb=mix(diffuseColor.rgb,uPick*(.88+.24*broad),uPicked);
 hollow=smoothstep(.04,.80,vAo);
 diffuseColor.rgb*=mix(uCavity*1.15+.10,vec3(1.),hollow);
}`;
const fragmentNormal=`#include <normal_fragment_maps>
{
 vec3 g=fine.yzw;g-=uAxis*dot(g,uAxis)*uFiber;
 vec3 v=mat3(viewMatrix)*g*fineFade*uGrain.y;v-=normal*dot(v,normal);
 normal=normalize(normal-v);
}`;
const fragmentAo=`#include <aomap_fragment>
{
 float open=mix(.30,1.,hollow);
 reflectedLight.indirectDiffuse*=open;reflectedLight.indirectSpecular*=open*open;
 reflectedLight.directSpecular*=mix(.35,1.,hollow);
}`;
const fragmentOut=`
{
 float rim=1.-saturate(dot(normalize(vViewPosition),normal));
 outgoingLight+=uGlow*uGlowPower*(.05+1.25*rim*rim*rim);
 diffuseColor.a*=mix(1.,.16+1.5*rim*rim,uVeil);
 // Cara de corte: en lugar de ver el interior hueco de la malla se pinta una sección maciza ilustrativa.
 if(uSection>.5&&!gl_FrontFacing){vec4 s=noised(vP*uGrain.x*1.6);float pores=mix(1.,smoothstep(.16,.44,s.x)*.45+.60,min(1.,uGrain.w+.12)*(1.-smoothstep(.5,1.4,length(fwidth(vP))*uGrain.x*1.6)));outgoingLight=mix(mix(uCut,vPart.rgb*.8,vPart.a),uPick,uPicked*.6)*pores*.92;diffuseColor.a=max(diffuseColor.a,opacity);}
}
#include <opaque_fragment>`;

// shape: {axis,center,half,slender,size} describe la pieza en sus coordenadas locales.
export function materialFor(item,shape){
  const parts=shape.parts,kind=tissueOf(item),t=tissue[kind],color=colorFor(item),own=item.color||byId[item.id],common={color,metalness:0,side:THREE.DoubleSide,clippingPlanes:[]};
  let material;
  if(kind==='bone')material=new THREE.MeshStandardMaterial({...common,roughness:.62});
  else if(kind==='skin')material=new THREE.MeshStandardMaterial({...common,roughness:.7});
  else if(kind==='cartilage')material=new THREE.MeshStandardMaterial({...common,roughness:.38});
  else if(kind==='muscle')material=new THREE.MeshPhysicalMaterial({...common,roughness:.52,clearcoat:.16,clearcoatRoughness:.42});
  else if(kind==='brain')material=new THREE.MeshPhysicalMaterial({...common,roughness:.5,clearcoat:.28,clearcoatRoughness:.38});
  // Vísceras y vasos: superficie húmeda con brillo suave.
  else material=new THREE.MeshPhysicalMaterial({...common,roughness:.48,clearcoat:.42,clearcoatRoughness:.3});
  material.shadowSide=THREE.DoubleSide;if(parts)material.defines={...material.defines,PARTS:''};
  const slender=t.fiber?THREE.MathUtils.smoothstep(shape.slender,1.7,2.6):0;
  const uniforms={
    uTint:{value:new THREE.Color(t.tint)},uCavity:{value:new THREE.Color(t.cavity)},uCut:{value:new THREE.Color(own&&kind!=='heart'?new THREE.Color(own).lerp(new THREE.Color('#e7a08c'),.25):t.cut)},
    uGrain:{value:new THREE.Vector4(t.cells/shape.size,t.bump,t.mottle,t.grain)},
    uAxis:{value:new THREE.Vector3(...shape.axis)},uCenter:{value:new THREE.Vector3(...shape.center)},uHalf:{value:shape.half},
    uFiber:{value:t.fiber?.94:0},uTendon:{value:slender*.85},
    uGlow:{value:new THREE.Color(0xbfd6e6)},uGlowPower:{value:0},uPick:{value:new THREE.Color(PICK)},uPicked:{value:0},uSection:{value:0},uVeil:{value:kind==='skin'?1:0}
  };
  material.userData.uniforms=uniforms;
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=shader.vertexShader.replace('#include <common>',vertexHead).replace('#include <begin_vertex>',vertexBody);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',fragmentHead).replace('#include <color_fragment>',fragmentColor).replace('#include <normal_fragment_maps>',fragmentNormal).replace('#include <aomap_fragment>',fragmentAo).replace('#include <opaque_fragment>',fragmentOut);
  };
  material.customProgramCacheKey=()=>'tejido-3'+(parts?'-partes':'');
  return material;
}

// Radiografía: solo se dibujan los bordes, para situar una pieza sin taparla. Es mucho más ligero que el tejido completo.
export function ghostFor(item){
  return new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,clipping:true,clippingPlanes:[],
    uniforms:{tint:{value:new THREE.Color(colorFor(item)).lerp(new THREE.Color('#a9c0ce'),.5)},power:{value:1},lift:{value:0}},
    vertexShader:`varying vec3 vN,vE;
#include <clipping_planes_pars_vertex>
void main(){
#include <begin_vertex>
#include <project_vertex>
#include <clipping_planes_vertex>
vN=normalMatrix*normal;vE=-mvPosition.xyz;}`,
    fragmentShader:`uniform vec3 tint;uniform float power,lift;varying vec3 vN,vE;
#include <clipping_planes_pars_fragment>
void main(){
vec4 diffuseColor=vec4(1.);
#include <clipping_planes_fragment>
float rim=1.-abs(dot(normalize(vN),normalize(vE)));
gl_FragColor=vec4(tint*(.55+.45*rim),power*(.025+.12*lift+.42*rim*rim*rim));
#include <colorspace_fragment>
}`
  });
}

// Estudio fotográfico sencillo: paneles luminosos que dan reflejos suaves (sin texturas externas).
export function studioEnvironment(renderer){
  const scene=new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(12,12,12),new THREE.MeshBasicMaterial({color:0x26333d,side:THREE.BackSide})));
  const panel=(hex,power,position,size)=>{const mesh=new THREE.Mesh(new THREE.PlaneGeometry(...size),new THREE.MeshBasicMaterial({color:new THREE.Color(hex).multiplyScalar(power),side:THREE.DoubleSide}));mesh.position.set(...position);mesh.lookAt(0,0,0);scene.add(mesh);};
  panel('#fff3e3',7,[-3.5,3.5,4.5],[4,3]);   // luz principal cálida
  panel('#dde9f3',2.6,[4.5,1,2.5],[3,4]);    // relleno frío
  panel('#ffffff',5,[0,4,-4.5],[6,2]);       // contraluz superior
  panel('#ffe2d6',1.2,[0,-5,1],[6,4]);       // rebote del suelo
  const pmrem=new THREE.PMREMGenerator(renderer);const texture=pmrem.fromScene(scene,.04).texture;pmrem.dispose();
  scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
  return texture;
}

// Devuelve la luz principal, que es la que proyecta sombras.
export function addLights(scene){
  scene.add(new THREE.HemisphereLight(0xeef3f7,0x4a372d,.7));
  const key=new THREE.DirectionalLight(0xfff0dd,2.7);key.position.set(-2,3,4);scene.add(key,key.target);
  const fill=new THREE.DirectionalLight(0xc9dcec,.75);fill.position.set(3,.6,2);scene.add(fill);
  const rim=new THREE.DirectionalLight(0xf2f7ff,1.9);rim.position.set(1.5,2.2,-3.5);scene.add(rim);
  return key;
}
