import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clamp, distanceMM, sectionPlane} from './core.js';
import {materialFor, ghostFor, studioEnvironment, addLights, PICK} from './materials.js';
import {refine, subdivide, principalAxis} from './geometry.js';
import {separate, partColors} from './tissues.js';
import {specimens, specimenParts} from './specimens.js';

const V=(a)=>new THREE.Vector3(...a);
const MUTED='#4d5666';
const asset=name=>new URL(`../assets/models/${name}`,import.meta.url);

function toGeometry(mesh){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(mesh.position,3));
  g.setAttribute('normal',new THREE.BufferAttribute(mesh.normal,3));
  g.setAttribute('ao',new THREE.BufferAttribute(Uint8Array.from(mesh.ao),1,true));if(mesh.part)g.setAttribute('part',new THREE.BufferAttribute(partColors(mesh.part),4,true));
  g.setIndex(new THREE.BufferAttribute(mesh.index,1));g.computeBoundingBox();g.computeBoundingSphere();return g;
}
// La selección, el cursor y la medición usan la malla original: más ligera y fiel a los datos de origen.
function raycastSource(raycaster,hits){
  const shown=this.geometry;this.geometry=this.userData.source;
  THREE.Mesh.prototype.raycast.call(this,raycaster,hits);this.geometry=shown;
}
// Punto de la superficie donde apunta la etiqueta: cerca del centro y hacia el lado que mira la cámara.
function anchorOf(position,facing){
  let best=Infinity,anchor=[0,0,0];
  for(let i=0;i<position.length;i+=3){const d=Math.hypot(position[i],position[i+1])-position[i+2]*facing*.2;if(d<best){best=d;anchor=[position[i],position[i+1],position[i+2]];}}
  return V(anchor);
}
// Ajusta la cámara de sombras de la luz principal a una esfera.
function aimShadow(light,direction,center,radius,mapSize){
  const c=light.shadow.camera;light.target.position.copy(center);light.position.copy(center).addScaledVector(direction,radius*2.2);light.target.updateMatrixWorld();
  c.left=c.bottom=-radius;c.right=c.top=radius;c.near=radius*.8;c.far=radius*3.6;c.updateProjectionMatrix();
  light.shadow.normalBias=radius*2/mapSize*2.2;light.shadow.bias=-.0006;light.shadow.radius=2.2;
}
function configureRenderer(renderer){
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
}

export class AnatomyViewer {
  constructor(host, catalog, callbacks={}) {
    this.host=host;this.catalog=catalog;this.callbacks=callbacks;this.meshes=new Map();this.groups=new Map();this.items=new Map([...catalog.structures,...specimenParts].map(x=>[x.id,x]));this.specimen=null;this.specimenLoads=new Map();
    this.layers={};this.hidden=new Set();this.selected=null;this.isolated=null;this.spotlight=null;this.explode=0;this.measuring=false;this.measurePoints=[];
    this.clip={enabled:false,axis:'x',percent:50,flipped:false};this.dirty=true;this.frameTimes=[];this.hover=null;
    this.sharp=this.draft=Math.min(devicePixelRatio,1.6);this.strain=[];this.strainBefore=0;this.restUntil=0;this.movedAt=0;
    this.inset={left:0,right:0,top:0,bottom:0};this.dock=0;this.extent=new THREE.Box3();this.reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
    this.scene=new THREE.Scene();
    this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance',preserveDrawingBuffer:true});
    this.renderer.setPixelRatio(this.sharp);configureRenderer(this.renderer);this.renderer.localClippingEnabled=true;
    // La escena casi siempre está quieta: las sombras se guardan y solo se recalculan cuando algo cambia.
    this.renderer.shadowMap.autoUpdate=false;
    host.append(this.renderer.domElement);this.renderer.domElement.setAttribute('aria-label','Modelo anatómico interactivo');
    this.camera=new THREE.PerspectiveCamera(32,1,.01,35);
    this.controls=new OrbitControls(this.camera,this.renderer.domElement);
    Object.assign(this.controls,{enableDamping:!this.reduced,dampingFactor:.085,minDistance:.1,maxDistance:8,rotateSpeed:.62,zoomSpeed:.9,panSpeed:.65,autoRotateSpeed:.65});
    this.controls.target.set(0,.0,0);this.camera.position.set(.10,.02,4.25);this.controls.update();
    // Tocar una pieza no es mover la cámara: solo cuenta como encuadre propio si la vista cambió de verdad.
    this.controls.addEventListener('change',()=>{this.dirty=true;if(this.gripping)this.touched=true;});this.controls.addEventListener('start',()=>{this.tween=null;this.gripping=true;this.callbacks.interact?.();});
    this.key=addLights(this.scene);this.key.castShadow=true;this.key.shadow.mapSize.set(2048,2048);this.keyDirection=this.key.position.clone().normalize();
    this.scene.environment=studioEnvironment(this.renderer);this.scene.environmentIntensity=.62;
    const grid=new THREE.GridHelper(3,30,0x5d7486,0x3e5262);grid.position.y=-.882;grid.material.transparent=true;grid.material.opacity=.10;
    const ground=new THREE.Mesh(new THREE.CircleGeometry(1.2,64),new THREE.ShadowMaterial({color:0x05090c,opacity:.42}));ground.rotation.x=-Math.PI/2;ground.position.y=-.8815;ground.receiveShadow=true;
    const ring=new THREE.Mesh(new THREE.RingGeometry(.30,.302,96),new THREE.MeshBasicMaterial({color:0xF24405,transparent:true,opacity:.28,side:THREE.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.y=-.881;
    this.floor=[grid,ground,ring];this.scene.add(...this.floor);this.measureGroup=new THREE.Group();this.scene.add(this.measureGroup);
    this.clipPlane=new THREE.Plane();this.raycaster=new THREE.Raycaster();this.pointer=new THREE.Vector2();this.bounds=[[-.35,-.89,-.18],[.35,.85,.18]];
    this.bindPointer();this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(host);this.resize();
    this.visibilityHandler=()=>{if(!document.hidden){this.dirty=true;this.lastFrame=performance.now();}};document.addEventListener('visibilitychange',this.visibilityHandler);
    this.renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();this.contextLost=true;callbacks.error?.('Se perdió el contexto gráfico. Recarga la página para recuperar el visor.');});
    this.lastMetric=performance.now();this.lastFrame=performance.now();this.frame=this.frame.bind(this);this.raf=requestAnimationFrame(this.frame);
  }

  async load() {
    const loader=new GLTFLoader(),total=this.catalog.systems.length;let completed=0;
    // La oclusión precalculada es un complemento visual: si falta, el atlas funciona igual.
    const occlusion=this.occlusion=Promise.all([fetch(asset('occlusion.json')).then(r=>r.ok?r.json():null),fetch(asset('occlusion.bin')).then(r=>r.ok?r.arrayBuffer():null)]).catch(()=>[null,null]);
    // Tres tareas en paralelo limitan los picos de red, lectura y memoria gráfica en equipos modestos.
    const queue=[...this.catalog.systems];
    const worker=async()=>{while(queue.length){
      const system=queue.shift();this.callbacks.progress?.(completed,total,system.name);
      const response=await fetch(asset(system.file));if(!response.ok)throw new Error(`No se pudo cargar ${system.name} (HTTP ${response.status}).`);
      const gltf=await loader.parseAsync(await response.arrayBuffer(),''),[table,bytes]=await occlusion;
      const group=new THREE.Group();group.name=system.id;this.scene.add(group);this.groups.set(system.id,group);
      const found=[];gltf.scene.traverse(o=>{if(o.isMesh)found.push(o);});let pause=performance.now();
      for(const mesh of found){
        this.prepare(mesh,table,bytes);group.add(mesh);
        if(performance.now()-pause>40){await new Promise(r=>setTimeout(r));pause=performance.now();}
      }
      completed++;this.callbacks.progress?.(completed,total,system.name);this.applyVisibility();
    }};
    await Promise.all([worker(),worker(),worker()]);
    const box=new THREE.Box3().setFromObject(this.groups.get('skin'));if(!box.isEmpty())this.bounds=[box.min.toArray(),box.max.toArray()];
    this.applyVisibility();this.host.dataset.loaded='true';this.host.dataset.structures=String(this.meshes.size);this.callbacks.ready?.();
  }
  prepare(mesh,table,bytes){
    const id=mesh.userData.structureId||mesh.name,item=this.items.get(id);if(!item)throw new Error(`Estructura sin metadatos: ${id}`);
    const source=mesh.geometry;
    if(!item.center){source.computeBoundingBox();item.center=source.boundingBox.getCenter(new THREE.Vector3()).toArray();item.dimensionsMM=source.boundingBox.getSize(new THREE.Vector3()).toArray().map(x=>Math.round(x*10000)/10);}
    source.translate(...item.center.map(x=>-x));source.computeBoundingSphere();source.computeBoundingBox();
    const position=source.attributes.position.array,entry=table?.[id],{index,part,trimmed}=separate(id,position.length/3,source.index.array);
    const ao=bytes&&entry&&entry[1]===position.length/3?new Uint8Array(bytes,entry[0],entry[1]):null;
    const refined=refine({position,index,ao,part});mesh.geometry=toGeometry(refined);
    // Sin los fragmentos fuera de lugar, la pieza mide lo que corresponde.
    if(trimmed){source.setIndex(new THREE.BufferAttribute(index,1));item.dimensionsMM=mesh.geometry.boundingBox.getSize(new THREE.Vector3()).toArray().map(x=>Math.round(x*10000)/10);}
    const shape={...principalAxis(refined.position),size:Math.max(...item.dimensionsMM)/1000,parts:!!part};mesh.material.dispose();mesh.material=mesh.userData.tissue=materialFor(item,shape);mesh.position.fromArray(item.center);mesh.receiveShadow=true;mesh.raycast=raycastSource;
    mesh.userData={...mesh.userData,structureId:id,baseCenter:V(item.center),source,shape,refined,front:anchorOf(refined.position,1),back:anchorOf(refined.position,-1)};
    if(mesh.userData.anchors)for(const [side,point] of Object.entries(mesh.userData.anchors))mesh.userData.anchors[side]=point&&V(point);
    this.meshes.set(id,mesh);
  }

  // ── Piezas de estudio: modelos de otro cuerpo, que se muestran solos ──
  // Se descargan la primera vez que se abren.
  loadSpecimen(id){
    if(!this.specimenLoads.has(id))this.specimenLoads.set(id,(async()=>{
      const response=await fetch(asset(specimens[id].file));if(!response.ok)throw new Error(`HTTP ${response.status}`);
      const gltf=await new GLTFLoader().parseAsync(await response.arrayBuffer(),''),[table,bytes]=await this.occlusion,found=[];
      gltf.scene.traverse(o=>{if(o.isMesh)found.push(o);});const group=new THREE.Group();group.name=id;for(const mesh of found){this.prepare(mesh,table,bytes);mesh.visible=false;group.add(mesh);}this.scene.add(group);
    })().catch(error=>{this.specimenLoads.delete(id);throw error;}));
    return this.specimenLoads.get(id);
  }
  // Guarda cómo estaba el cuerpo para devolverlo igual al cerrar la pieza.
  enterSpecimen(id){
    if(!this.specimen)this.saved={hidden:this.hidden,isolated:this.isolated,spotlight:this.spotlight,explode:this.explode,clip:this.clip,touched:this.touched,position:this.camera.position.clone(),target:this.controls.target.clone()};
    this.specimen=id;this.hidden=new Set();this.isolated=this.spotlight=this.hover=null;this.clip={enabled:false,axis:'x',percent:50,flipped:false};this.host.dataset.piece=id;this.setMeasuring(false);this.setExplode(0);
  }
  leaveSpecimen(snap=false){
    if(!this.specimen)return;const s=this.saved;this.setMeasuring(false);this.setExplode(0);this.specimen=this.saved=this.hover=null;this.host.dataset.piece='';
    Object.assign(this,{hidden:s.hidden,isolated:s.isolated,spotlight:s.spotlight,clip:s.clip});this.setExplode(s.explode);this.setAutoRotate(false);
    if(snap){this.tween=null;this.camera.position.copy(s.position);this.controls.target.copy(s.target);this.dirty=true;}else this.cameraTo(s.position,s.target);this.touched=s.touched;
  }
  // Visibilidad de una estructura en el contexto actual: el cuerpo o la pieza de estudio, nunca los dos.
  levelOf(id){const item=this.items.get(id);return (item.specimen||null)!==this.specimen?0:item.specimen?1:this.layers[item.system]||0;}
  shown(){return [...this.meshes.values()].filter(m=>(this.items.get(m.userData.structureId).specimen||null)===this.specimen);}

  resize(){const {width,height}=this.host.getBoundingClientRect();if(!width||!height)return;this.renderer.setSize(width,height);this.applyInset();}
  // Reserva el espacio que cubre un panel flotante para que el modelo quede centrado en lo que sí se ve.
  setInset(inset){this.inset={left:0,right:0,top:0,bottom:0,...inset};this.applyInset();}
  applyInset(){const w=this.host.clientWidth,h=this.host.clientHeight,i=this.inset;if(!w||!h)return;this.camera.setViewOffset(w,h,(i.right-i.left)/2,(i.bottom-i.top)/2,w,h);this.dirty=true;}

  setLayers(layers){this.layers={...layers};this.applyVisibility();}
  boxOf(mesh){return new THREE.Box3().copy(mesh.geometry.boundingBox).translate(mesh.position);}
  // Pieza que se está encuadrando, aislada o entre las demás en transparencia.
  get framed(){return this.isolated||this.spotlight;}
  applyVisibility(){
    const lit=!this.isolated&&this.spotlight&&!this.hidden.has(this.spotlight)&&this.levelOf(this.spotlight)>.005?this.spotlight:null;
    let count=0;this.extent.makeEmpty();if(this.isolated)this.sharpen(this.isolated);this.aimClip();const cutting=this.clip.enabled;
    for(const [id,mesh] of this.meshes){
      const {system,specimen=null}=this.items.get(id);if(specimen!==this.specimen){mesh.visible=false;continue;}
      const opacity=this.levelOf(id),data=mesh.userData,m=data.tissue,alone=this.isolated===id||lit===id,ghost=!!lit&&!alone,opaque=alone||opacity>=.995;
      mesh.visible=opacity>.005&&!this.hidden.has(id)&&(!this.isolated||alone);
      const changed=m.transparent===opaque;m.opacity=opaque?1:opacity;m.transparent=!opaque;m.depthWrite=opaque||system!=='skin';m.clippingPlanes=cutting?[this.clipPlane]:[];m.clipShadows=cutting;
      // Las capas translúcidas muestran solo su cara cercana, como vidrio, sin el revoltijo del interior.
      const side=opaque||cutting?THREE.DoubleSide:THREE.FrontSide;if(changed||m.side!==side){m.side=side;m.needsUpdate=true;}
      m.userData.uniforms.uSection.value=cutting?1:0;m.userData.uniforms.uVeil.value=system==='skin'&&!opaque?1:0;
      if(ghost){data.ghost||=ghostFor(this.items.get(id));data.ghost.clippingPlanes=m.clippingPlanes;data.ghost.uniforms.power.value=Math.min(1,opacity*1.2);}
      mesh.material=ghost?data.ghost:m;mesh.castShadow=opaque&&!ghost;mesh.renderOrder=opaque||ghost?0:system==='skin'?3:1;
      if(mesh.visible){count++;if(system!=='skin'||alone)this.extent.union(this.boxOf(mesh));}
    }
    for(const part of this.floor)part.visible=!this.isolated&&(this.extent.isEmpty()||this.extent.min.y<-.8);
    this.host.dataset.visible=String(count);this.host.dataset.isolated=this.isolated||'';this.highlight();this.updateShadow();this.callbacks.visibility?.(count);this.dirty=true;
  }
  // Al aislar una pieza se añade un nivel más de curvatura; solo se calcula la primera vez.
  sharpen(id){
    const mesh=this.meshes.get(id),data=mesh?.userData;if(!data?.refined)return;const {refined}=data;data.refined=null;
    if(refined.index.length/3*4>110000)return;const old=mesh.geometry;mesh.geometry=toGeometry(subdivide(refined));old.dispose();
  }
  updateShadow(){
    if(this.extent.isEmpty())return;const radius=Math.max(.01,this.extent.getSize(new THREE.Vector3()).length()/2)*1.04;
    aimShadow(this.key,this.keyDirection,this.extent.getCenter(new THREE.Vector3()),radius,this.key.shadow.mapSize.x);this.renderer.shadowMap.needsUpdate=true;this.dirty=true;
  }

  // Con null no queda ninguna pieza elegida.
  select(id){if(id!==null&&!this.meshes.has(id))return;this.selected=id;if(this.spotlight&&this.spotlight!==id){this.spotlight=id;this.applyVisibility();}this.highlight();this.dirty=true;}
  // La pieza elegida se pinta de naranja claro entre las demás. Aislada o enfocada ya destaca sola: ahí conserva su color natural.
  // En los lóbulos el color identifica a cada uno: el elegido conserva el suyo y los demás se apagan. El cursor deja un contorno de luz.
  highlight(){
    for(const [id,mesh] of this.meshes){const u=mesh.userData.tissue.userData.uniforms,on=id===this.selected&&this.framed!==id,over=id===this.hover&&!on&&!this.isolated,lobe=!!this.items.get(id).specimen;u.uPick.value.set(lobe?MUTED:PICK);u.uPicked.value=lobe?this.selected&&id!==this.selected&&!this.framed?.62:0:on?.82:0;u.uGlowPower.value=over?.5:0;if(mesh.userData.ghost)mesh.userData.ghost.uniforms.lift.value=over?1:0;}
  }
  flash(id,color){
    const mesh=this.meshes.get(id);if(!mesh)return;const u=mesh.userData.tissue.userData.uniforms;u.uPick.value.set(color);u.uPicked.value=.9;u.uGlowPower.value=0;this.dirty=true;
    clearTimeout(this.flashTimer);this.flashTimer=setTimeout(()=>{this.highlight();this.dirty=true;},1100);
  }
  setExplode(percent){
    this.explode=percent;this.clearMeasure();
    for(const mesh of this.shown()){
      const c=mesh.userData.baseCenter,apart=this.items.get(mesh.userData.structureId).apart;if(apart){mesh.position.copy(c).addScaledVector(V(apart),percent/100);continue;}
      const dir=c.clone();dir.x*=2.5;dir.z*=2;dir.y*=.65;if(dir.length()<.01)dir.z=1;dir.normalize();mesh.position.copy(c).addScaledVector(dir,percent/100*.34);
    }
    this.host.dataset.explode=String(percent);this.applyVisibility();
  }
  setClip(next){this.clip={...this.clip,...next};this.applyVisibility();this.host.dataset.clip=this.clip.enabled?this.clip.axis:'off';}
  // El corte recorre el cuerpo completo o, si hay una pieza aislada, solo esa pieza.
  aimClip(){
    const mesh=this.isolated&&this.meshes.get(this.isolated);let bounds=this.bounds;if(this.specimen){const box=new THREE.Box3();for(const m of this.shown())box.union(this.boxOf(m));bounds=[box.min.toArray(),box.max.toArray()];}if(mesh){const box=this.boxOf(mesh);bounds=[box.min.toArray(),box.max.toArray()];}
    const p=sectionPlane(this.clip.axis,this.clip.percent,this.clip.flipped,bounds);this.clipPlane.set(V(p.normal),p.constant);
  }

  // La cámara rodea el modelo en vez de atravesarlo.
  cameraTo(position,target,duration=750){this.gripping=false;
    const from=new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target)),to=new THREE.Spherical().setFromVector3(position.clone().sub(target));
    let turn=to.theta-from.theta;turn-=Math.round(turn/(2*Math.PI))*2*Math.PI;
    this.tween={start:performance.now(),duration:this.reduced?0:duration,from,to,turn,fromTarget:this.controls.target.clone(),toTarget:target.clone()};this.dirty=true;
  }
  // Encuadra una pieza, o todo lo visible, dentro del área que dejan libre los controles.
  fit(id=null,facing=null){
    if(!id&&this.spotlight){this.spotlight=null;this.applyVisibility();}
    this.controls.autoRotate=false;this.touched=false;const mesh=id&&this.meshes.get(id),w=this.host.clientWidth||1,h=this.host.clientHeight||1,i=this.inset,narrow=w-i.left-i.right<720;
    const top=i.bottom?66:narrow?(w<600?124:142):mesh?96:46,bottom=i.bottom?36:(narrow?70:mesh?84:70)+this.dock;
    const freeW=Math.max(.25,(w-i.left-i.right-(mesh?200:this.specimen?w<600?w*.34:330:110))/w),freeH=Math.max(.2,(h-i.top-i.bottom-top-bottom)/h);
    const box=mesh?this.boxOf(mesh):this.extent.isEmpty()?new THREE.Box3(V(this.bounds[0]),V(this.bounds[1])):this.extent.clone(),center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3());
    const dir=facing?facing.clone().normalize():mesh?this.camera.position.clone().sub(this.controls.target).normalize():new THREE.Vector3(.1,.02,4.25).normalize();
    const right=new THREE.Vector3(dir.z,0,-dir.x).normalize(),up=new THREE.Vector3().crossVectors(dir,right).normalize();
    const span=a=>Math.abs(a.x)*size.x+Math.abs(a.y)*size.y+Math.abs(a.z)*size.z;
    const t=Math.tan(THREE.MathUtils.degToRad(this.camera.fov/2)),distance=clamp(Math.max(span(up)/(2*t*freeH),span(right)/(2*t*this.camera.aspect*freeW))+span(dir)*.35,.12,7.5)*(mesh&&!this.isolated&&this.spotlight===id?1.45:1);
    // El centro se corre un poco para compensar que arriba y abajo no hay los mismos controles.
    center.addScaledVector(up,(top-bottom)/h*t*distance);
    this.cameraTo(center.clone().addScaledVector(dir,distance),center);this.host.dataset.focus=id||'body';
  }
  // Vuelve a encuadrar lo mismo, desde el mismo ángulo, cuando cambia el espacio libre.
  refit(){const {position,target}=this.destination();this.fit(this.framed,position.sub(target));}
  setView(view){const target=this.controls.target.clone(),d=this.camera.position.distanceTo(target),dir={front:[0,0,1],back:[0,0,-1],side:[this.specimen&&/derech[oa]$/i.test(this.items.get(this.selected)?.name)?-1:1,0,0]}[view];this.cameraTo(target.clone().addScaledVector(V(dir),d),target);this.host.dataset.view=view;}
  zoom(factor){const direction=this.camera.position.clone().sub(this.controls.target),distance=clamp(direction.length()*factor,.1,8);this.cameraTo(this.controls.target.clone().add(direction.setLength(distance)),this.controls.target,260);}
  setAutoRotate(on){this.controls.autoRotate=on;this.dirty=true;}
  // Dónde va a quedar la cámara: si todavía se está moviendo, cuenta el final del recorrido.
  destination(){
    const t=this.tween;if(!t)return {position:this.camera.position.clone(),target:this.controls.target.clone()};
    return {position:new THREE.Vector3().setFromSpherical(t.to).add(t.toTarget),target:t.toTarget.clone()};
  }
  // ¿La pieza cae dentro de lo que dejan libre los controles, y a un tamaño que se distinga?
  inFrame(id,{position,target}){
    const mesh=this.meshes.get(id),cam=this.camera.clone(),w=this.host.clientWidth,h=this.host.clientHeight,i=this.inset;cam.position.copy(position);cam.lookAt(target);cam.updateMatrixWorld();
    const box=this.boxOf(mesh),center=box.getCenter(new THREE.Vector3()),radius=box.getSize(new THREE.Vector3()).length()/2,p=center.clone().project(cam);if(p.z>1)return false;
    const x=(p.x*.5+.5)*w,y=(-p.y*.5+.5)*h,size=radius/center.distanceTo(position)/Math.tan(THREE.MathUtils.degToRad(cam.fov/2))*h/2;
    return x>i.left+20&&x<w-i.right-20&&y>i.top+40&&y<h-i.bottom-40&&size>4&&size<h*.42;
  }
  // Qué parte de una pieza se ve desde un punto, de 0 a 1. La tarjeta gráfica la dibuja en pequeño dos veces,
  // sola y con las demás delante, y se comparan los puntos que quedan a la vista.
  sight(id,from){
    const mesh=this.meshes.get(id);if(!mesh?.visible)return 0;const size=128,r=this.renderer;
    const probe=this.probe||={target:new THREE.WebGLRenderTarget(size,size),camera:new THREE.PerspectiveCamera(20,1,.01,40),flat:new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide}),pixels:new Uint8Array(size*size*4)};
    const box=this.boxOf(mesh),center=box.getCenter(new THREE.Vector3()),radius=Math.max(.004,box.getSize(new THREE.Vector3()).length()/2),distance=Math.max(from.distanceTo(center),radius*1.05);
    probe.camera.position.copy(from);probe.camera.fov=THREE.MathUtils.radToDeg(2*Math.asin(Math.min(.95,radius/distance)));probe.camera.up.set(0,1,0);probe.camera.lookAt(center);probe.camera.updateProjectionMatrix();probe.camera.updateMatrixWorld();
    // Las capas translúcidas no tapan. Se guarda la visibilidad de todo para dejar la escena como estaba.
    const shown=[...this.meshes.values()].filter(m=>m.visible),state=this.scene.children.map(o=>[o,o.visible]),shadows=r.shadowMap.needsUpdate,clear=r.getClearAlpha();
    for(const o of [...this.floor,this.measureGroup])o.visible=false;for(const m of shown)m.visible=false;
    probe.flat.clippingPlanes=this.clip.enabled?[this.clipPlane]:[];r.shadowMap.needsUpdate=false;r.setClearAlpha(0);this.scene.overrideMaterial=probe.flat;r.setRenderTarget(probe.target);
    const count=()=>{r.readRenderTargetPixels(probe.target,0,0,size,size,probe.pixels);let n=0;for(let k=0;k<probe.pixels.length;k+=4)if(probe.pixels[k]>127)n++;return n;};
    probe.flat.color.set(0xffffff);mesh.visible=true;r.render(this.scene,probe.camera);const whole=count();let seen=0;
    if(whole){
      mesh.visible=false;for(const m of shown)m.visible=m!==mesh&&m.userData.tissue.opacity>.5;probe.flat.color.set(0);r.render(this.scene,probe.camera);
      for(const m of shown)m.visible=m===mesh;probe.flat.color.set(0xffffff);r.autoClear=false;r.render(this.scene,probe.camera);r.autoClear=true;seen=count();
    }
    r.setRenderTarget(null);r.setClearAlpha(clear);this.scene.overrideMaterial=null;r.shadowMap.needsUpdate=shadows;for(const m of shown)m.visible=true;for(const [o,visible] of state)o.visible=visible;this.dirty=true;
    return whole?seen/whole:0;
  }
  // ¿El plano de corte se llevó la pieza entera?
  cutAway(id){
    if(!this.clip.enabled||this.isolated)return false;const {min,max}=this.boxOf(this.meshes.get(id));
    for(let i=0;i<8;i++)if(this.clipPlane.distanceToPoint(new THREE.Vector3(i&1?max.x:min.x,i&2?max.y:min.y,i&4?max.z:min.z))>0)return false;return true;
  }
  // Señala una pieza en su lugar. Si ya se ve, la cámara no se mueve; si asoma por otro lado, el modelo gira hasta ahí;
  // si está dentro del cuerpo y desde ningún lado se ve al menos la mitad, aparece como en una radiografía. Nunca esconde a las demás.
  reveal(id){
    if(!this.meshes.has(id))return;if(this.isolated){this.fit(id);return;}
    // Al dejar el acercamiento de otra pieza se vuelve al cuerpo completo, para no perder el lugar.
    const close=!!this.spotlight;if(close){this.spotlight=null;this.applyVisibility();}
    if(this.items.get(id).system==='skin'){this.fit();return;}
    const place=this.destination(),framed=!close&&this.inFrame(id,place),now=place.position.clone().sub(place.target),seen=framed?this.sight(id,place.position):0;if(seen>=.45)return;
    const center=this.boxOf(this.meshes.get(id)).getCenter(new THREE.Vector3());
    // De frente y de espaldas primero: son las vistas de un atlas. Los lados solo cuando muestran bastante más.
    const views=[[0,0,1],[0,0,-1],[1,0,0],[-1,0,0]].map((d,k)=>{const facing=V(d),value=this.sight(id,center.clone().addScaledVector(facing,3));return {facing,value,score:value-(k>1?.2:k?.05:0)};}).sort((a,b)=>b.score-a.score),best=views[0];
    if(best.value<.5){this.focus(id);return;}
    if(framed)this.cameraTo(place.target.clone().addScaledVector(best.facing,now.length()),place.target);else this.fit(null,best.facing);
  }
  // Encuadra una pieza sin sacarla de su sitio: lo que la rodea se ve como en una radiografía.
  focus(id){if(!this.isolated)this.spotlight=id;this.applyVisibility();this.fit(id);}
  isolate(id){this.isolated=this.isolated===id?null:id;this.applyVisibility();this.fit(this.isolated);}
  hide(id){this.hidden.add(id);if(this.isolated===id)this.isolated=null;if(this.spotlight===id)this.spotlight=null;this.applyVisibility();}
  unhide(id){this.hidden.delete(id);this.applyVisibility();}
  restore(){this.hidden.clear();this.isolated=this.spotlight=null;this.clip={enabled:false,percent:50,axis:'x',flipped:false};this.host.dataset.clip='off';this.setExplode(0);this.controls.autoRotate=false;this.fit();}

  hit(event){
    const rect=this.renderer.domElement.getBoundingClientRect();this.pointer.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);this.raycaster.setFromCamera(this.pointer,this.camera);
    // La piel translúcida deja pasar el clic hacia lo que hay debajo.
    const candidates=[...this.meshes.values()].filter(m=>m.visible&&m.userData.tissue.opacity>.10&&(this.items.get(m.userData.structureId).system!=='skin'||m.userData.tissue.opacity===1));
    const hits=this.raycaster.intersectObjects(candidates,false).filter(h=>!this.clip.enabled||this.clipPlane.distanceToPoint(h.point)>=0);
    return hits.find(h=>h.object.userData.structureId===this.spotlight)||hits[0];
  }
  // Un dedo es menos preciso que el cursor: si el toque cae junto a una pieza delgada, cuenta la más cercana.
  hitNear(event){
    const direct=this.hit(event);if(direct)return direct;
    for(const reach of event.pointerType==='touch'?[8,16]:[4])for(let i=0;i<8;i++){const a=i*Math.PI/4,near=this.hit({clientX:event.clientX+Math.cos(a)*reach,clientY:event.clientY+Math.sin(a)*reach});if(near)return near;}
    return null;
  }
  bindPointer(){
    let down=null,lastHover=0;const active=new Set(),canvas=this.renderer.domElement;
    const leave=()=>{this.callbacks.hover?.(null);if(this.hover){this.hover=null;this.highlight();this.dirty=true;}};
    canvas.addEventListener('pointerdown',e=>{active.add(e.pointerId);down=active.size===1?{x:e.clientX,y:e.clientY,id:e.pointerId}:null;});
    canvas.addEventListener('pointercancel',e=>{active.delete(e.pointerId);down=null;});
    canvas.addEventListener('pointerup',e=>{
      active.delete(e.pointerId);if(!down||e.button!==0)return;const clicked=down.id===e.pointerId&&Math.hypot(e.clientX-down.x,e.clientY-down.y)<(e.pointerType==='touch'?9:5);down=null;if(!clicked)return;
      const hit=this.measuring?this.hit(e):this.hitNear(e);if(this.measuring){if(hit)this.addMeasure(hit);}else this.callbacks.select?.(hit?.object.userData.structureId||null,'model');
    });
    canvas.addEventListener('dblclick',e=>{if(this.measuring)return;const hit=this.hit(e);if(hit){this.callbacks.select?.(hit.object.userData.structureId,'model');this.fit(hit.object.userData.structureId);}});
    canvas.addEventListener('pointermove',e=>{
      if(e.pointerType==='touch')return;if(e.buttons){this.callbacks.hover?.(null);return;}if(performance.now()-lastHover<60)return;lastHover=performance.now();
      const hit=this.hit(e),next=hit?.object.userData.structureId||null;this.callbacks.hover?.(next,e.clientX,e.clientY);
      if(next!==this.hover){this.hover=next;this.highlight();canvas.style.cursor=this.measuring?'crosshair':hit?'pointer':'grab';this.dirty=true;}
    });
    canvas.addEventListener('pointerleave',leave);
  }

  setMeasuring(on){this.measuring=on;this.clearMeasure();this.renderer.domElement.style.cursor=on?'crosshair':'grab';}
  clearMeasure(){this.measurePoints=[];for(const m of [...this.measureGroup.children]){m.geometry?.dispose();m.material?.dispose();this.measureGroup.remove(m);}this.callbacks.measure?.(null);this.dirty=true;}
  addMeasure(hit){
    if(this.measurePoints.length===2)this.clearMeasure();const mesh=hit.object,original=mesh.worldToLocal(hit.point.clone()).add(mesh.userData.baseCenter);this.measurePoints.push({point:hit.point.clone(),original});
    const size=clamp(this.camera.position.distanceTo(hit.point)*.0032,.0006,.009),dot=new THREE.Mesh(new THREE.SphereGeometry(size,16,12),new THREE.MeshBasicMaterial({color:0xFFB08F,depthTest:false}));dot.position.copy(hit.point);dot.renderOrder=15;this.measureGroup.add(dot);
    if(this.measurePoints.length===2){
      const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(this.measurePoints.map(x=>x.point)),new THREE.LineBasicMaterial({color:0xFFB08F,depthTest:false}));line.renderOrder=15;this.measureGroup.add(line);
      const value=distanceMM(this.measurePoints[0].original.toArray(),this.measurePoints[1].original.toArray());this.callbacks.measure?.(value);this.host.dataset.measure=value.toFixed(2);
    }else this.callbacks.measure?.('first');
    this.dirty=true;
  }

  project(id){
    const mesh=this.meshes.get(id);if(!mesh?.visible)return null;const pos=mesh.userData.anchors?this.sightedPoint(mesh):mesh.position.clone().add(this.camera.position.z>=this.controls.target.z?mesh.userData.front:mesh.userData.back);if(!pos)return null;
    if(this.clip.enabled&&this.clipPlane.distanceToPoint(pos)<0)return null;const p=pos.project(this.camera);if(p.z>1||p.z< -1)return null;
    return {x:(p.x*.5+.5)*this.host.clientWidth,y:(-p.y*.5+.5)*this.host.clientHeight,visible:Math.abs(p.x)<.98&&Math.abs(p.y)<.98};
  }
  // Las piezas de estudio traen un punto para la etiqueta por cada lado. Se usa el que mejor mira a la cámara
  // y que nada tape: una etiqueta nunca debe señalar a la parte vecina.
  sightedPoint(mesh){
    const from=this.camera.position,d=from.clone().sub(this.controls.target),facing={front:d.z,back:-d.z,left:d.x,right:-d.x},solid=this.shown().filter(m=>m.visible&&m.material===m.userData.tissue);
    for(const [side,point] of Object.entries(mesh.userData.anchors).filter(([side,point])=>point&&facing[side]>0).sort((a,b)=>facing[b[0]]-facing[a[0]])){
      const pos=mesh.position.clone().add(point),ray=pos.clone().sub(from),distance=ray.length();this.raycaster.set(from,ray.normalize());
      const first=this.raycaster.intersectObjects(solid,false).find(h=>!this.clip.enabled||this.clipPlane.distanceToPoint(h.point)>=0);if(!first||first.object===mesh||first.distance>distance-.002)return pos;
    }
    return null;
  }
  // Rectángulo que ocupa en pantalla lo visible; las etiquetas se acomodan a sus lados.
  screenExtent(){
    const b=this.extent;if(b.isEmpty())return null;const w=this.host.clientWidth,p=new THREE.Vector3();let left=Infinity,right=-Infinity;
    for(let i=0;i<8;i++){p.set(i&1?b.max.x:b.min.x,i&2?b.max.y:b.min.y,i&4?b.max.z:b.min.z).project(this.camera);const x=(p.x*.5+.5)*w;left=Math.min(left,x);right=Math.max(right,x);}
    return {left,right};
  }

  // Ilustración de la ficha: render aislado, nítido (antialias y doble resolución), con la misma iluminación de estudio.
  studio(){
    if(this.thumb)return this.thumb;
    const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});renderer.setPixelRatio(1);configureRenderer(renderer);
    const scene=new THREE.Scene(),key=addLights(scene);key.castShadow=true;key.shadow.mapSize.set(1024,1024);scene.environment=studioEnvironment(renderer);scene.environmentIntensity=.62;
    return this.thumb={renderer,scene,key,camera:new THREE.PerspectiveCamera(24,1,.001,100),materials:new Map()};
  }
  thumbnail(id,view='oblique'){
    const original=this.meshes.get(id);if(!original)return '';const W=640,H=440,{renderer,scene,camera,key,materials}=this.studio();this.sharpen(id);
    // Los materiales se conservan: volver a compilarlos en cada vista sería lento.
    if(!materials.has(id))materials.set(id,materialFor(this.items.get(id),original.userData.shape));const material=materials.get(id);
    const mesh=new THREE.Mesh(original.geometry,material);mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);
    const sphere=mesh.geometry.boundingSphere;aimShadow(key,this.keyDirection,sphere.center,sphere.radius*1.05,1024);
    const s=/derech[oa]$/i.test(this.items.get(id).name)?-1:1;
    const dir=new THREE.Vector3(...({oblique:[.5*s,.18,1],front:[0,.04,1],side:[s,.04,0],back:[0,.04,-1]}[view]||[.5*s,.18,1])).normalize();
    const box=mesh.geometry.boundingBox,center=box.getCenter(new THREE.Vector3());camera.aspect=W/H;
    camera.up.set(0,1,0);camera.position.copy(center).addScaledVector(dir,10);camera.lookAt(center);camera.updateMatrixWorld();
    let hx=0,hy=0,zmin=Infinity,zmax=-Infinity;const p=new THREE.Vector3();
    for(let i=0;i<8;i++){p.set(i&1?box.max.x:box.min.x,i&2?box.max.y:box.min.y,i&4?box.max.z:box.min.z).applyMatrix4(camera.matrixWorldInverse);hx=Math.max(hx,Math.abs(p.x));hy=Math.max(hy,Math.abs(p.y));zmin=Math.min(zmin,p.z);zmax=Math.max(zmax,p.z);}
    // Estructuras largas y verticales (fémur, húmero) se recuestan para aprovechar el recuadro horizontal.
    if(hy>hx*1.8){const right=new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld,0);camera.up.copy(right).negate();camera.lookAt(center);camera.updateMatrixWorld();[hx,hy]=[hy,hx];}
    // Reserva también la profundidad: las caras cercanas no deben salir del marco por perspectiva.
    const t=Math.tan(THREE.MathUtils.degToRad(camera.fov/2)),distance=Math.max(hy/t,hx/(t*camera.aspect))*1.18+(zmax-zmin)*.65;
    camera.position.copy(center).addScaledVector(dir,distance);camera.near=distance/200;camera.far=distance*4;camera.lookAt(center);camera.updateProjectionMatrix();
    renderer.setSize(W,H,false);renderer.render(scene,camera);const url=renderer.domElement.toDataURL('image/png');scene.remove(mesh);return url;
  }
  // Mapa de ubicación: silueta del cuerpo con la pieza marcada en naranja.
  locator(id){
    if(this.items.get(id).specimen)return this.specimenMap(id);
    const skin=this.meshes.get('skin'),mesh=this.meshes.get(id);if(!skin||!mesh)return '';const {renderer}=this.studio(),W=180,H=420;
    const place=(m,material,order)=>{const copy=new THREE.Mesh(m.userData.source,material);copy.position.copy(m.userData.baseCenter);copy.renderOrder=order;return copy;};
    if(!this.map){
      const flat=(color,opacity)=>new THREE.MeshBasicMaterial({color,transparent:true,opacity,toneMapped:false}),scene=new THREE.Scene(),bones=flat(0x8b9aa5,.55),mark=flat(0xF24405,1);mark.depthTest=false;
      scene.add(place(skin,flat(0x8b9aa5,.30),0));for(const [key,m] of this.meshes)if(this.items.get(key).system==='skeletal')scene.add(place(m,bones,1));
      const half=.93,camera=new THREE.OrthographicCamera(-half*W/H,half*W/H,half,-half,.1,10);camera.position.set(0,-.02,4);camera.lookAt(0,-.02,0);this.map={scene,camera,mark};
    }
    const {scene,camera,mark}=this.map,piece=id==='skin'?null:place(mesh,mark,9);if(piece)scene.add(piece);
    renderer.setSize(W,H,false);renderer.render(scene,camera);const url=renderer.domElement.toDataURL('image/png');if(piece)scene.remove(piece);return url;
  }

  // En una pieza de estudio, el mapa muestra el conjunto con la parte elegida en naranja.
  specimenMap(id){
    const kind=this.items.get(id).specimen,{renderer}=this.studio(),scene=new THREE.Scene(),box=new THREE.Box3(),W=260,H=240,made=[];
    for(const mesh of this.meshes.values()){
      const key=mesh.userData.structureId;if(this.items.get(key).specimen!==kind)continue;const on=key===id,material=new THREE.MeshBasicMaterial({color:on?0xF24405:0x8b9aa5,transparent:true,opacity:on?1:.4,depthTest:false,toneMapped:false});made.push(material);
      const copy=new THREE.Mesh(mesh.userData.source,material);copy.position.copy(mesh.userData.baseCenter);copy.renderOrder=on?2:1;scene.add(copy);box.union(new THREE.Box3().setFromObject(copy));
    }
    const c=box.getCenter(new THREE.Vector3()),s=box.getSize(new THREE.Vector3()),half=Math.max(s.y/2,s.x/2*H/W)*1.06,camera=new THREE.OrthographicCamera(-half*W/H,half*W/H,half,-half,.1,10);camera.position.set(c.x,c.y,c.z+4);camera.lookAt(c);
    renderer.setSize(W,H,false);renderer.render(scene,camera);const url=renderer.domElement.toDataURL('image/png');for(const m of made)m.dispose();return url;
  }

  capture(){
    this.renderer.setPixelRatio(this.sharp);this.renderer.render(this.scene,this.camera);const raw=this.renderer.domElement,c=document.createElement('canvas');c.width=raw.width;c.height=raw.height+110;const ctx=c.getContext('2d');
    ctx.fillStyle='#1A1F27';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(raw,0,0);
    ctx.fillStyle='#FFFFFF';ctx.font='500 20px Poppins, Arial';ctx.fillText('Atlas Anatómico 3D',218,c.height-82,c.width-242);ctx.font='12px Poppins, Arial';ctx.fillStyle='#A9B6C8';
    const [source,licence]=this.specimen?specimens[this.specimen].credit:['BodyParts3D · © DBCLS','CC BY-SA 2.1 Japan · Geometría adaptada'];ctx.fillText(source,24,c.height-53,c.width-48);ctx.fillText(licence,24,c.height-34,c.width-48);ctx.fillText('Modelo educativo · '+(this.items.get(this.selected)?.name||'Vista general'),24,c.height-14,c.width-48);
    const logo=new Image();logo.src=new URL('../assets/logo-iest-anahuac.svg',import.meta.url).href;
    return logo.decode().then(()=>ctx.drawImage(logo,24,c.height-100,176,22),()=>{ctx.fillStyle='#FF5900';ctx.font='500 20px Poppins, Arial';ctx.fillText('IEST Anáhuac',24,c.height-82,176);}).then(()=>new Promise(resolve=>c.toBlob(resolve,'image/png')));
  }
  // En equipos lentos se dibuja con menos resolución solo mientras algo se mueve; al detenerse vuelve la nitidez completa.
  pace(now,moving,delta){
    if(!moving){this.strain.length=0;if(this.renderer.getPixelRatio()!==this.sharp&&now-this.movedAt>140){this.renderer.setPixelRatio(this.sharp);this.dirty=true;}return;}
    this.movedAt=now;if(this.renderer.getPixelRatio()!==this.draft)this.renderer.setPixelRatio(this.draft);
    if(delta<200)this.strain.push(delta);if(this.strain.length<12||now<this.restUntil)return;
    const sample=this.strain.slice(2),average=sample.reduce((a,b)=>a+b,0)/sample.length,before=this.strainBefore;this.strain.length=0;this.strainBefore=0;
    // Si bajar la resolución no ayudó, el límite no es la tarjeta gráfica: se conserva la nitidez.
    if(before&&average>before*.93){this.draft=this.sharp;this.restUntil=now+10000;return;}
    if(average>26&&this.draft>this.sharp*.6){this.strainBefore=average;this.draft=Math.max(this.sharp*.6,this.draft*.82);}
  }
  frame(now){
    this.raf=requestAnimationFrame(this.frame);if(document.hidden||this.contextLost)return;let moved=false;
    if(this.tween){
      const t=this.tween,p=t.duration?clamp((now-t.start)/t.duration,0,1):1,e=p<.5?4*p*p*p:1-Math.pow(-2*p+2,3)/2;this.controls.target.lerpVectors(t.fromTarget,t.toTarget,e);
      const s=new THREE.Spherical(t.from.radius*Math.pow(t.to.radius/t.from.radius,e),t.from.phi+(t.to.phi-t.from.phi)*e,t.from.theta+t.turn*e).makeSafe();
      this.camera.position.setFromSpherical(s).add(this.controls.target);if(p===1)this.tween=null;moved=true;
    }
    moved=this.controls.update()||moved;const delta=now-this.lastFrame;this.lastFrame=now;this.pace(now,moved||this.controls.autoRotate,delta);
    if(this.dirty||moved||this.controls.autoRotate){this.dirty=false;this.renderer.render(this.scene,this.camera);this.callbacks.render?.();this.lastRendered=now;if(delta<200)this.frameTimes.push(delta);if(this.frameTimes.length>90)this.frameTimes.shift();}
    if(now-this.lastMetric>1200){
      this.lastMetric=now;const average=this.frameTimes.length>10?this.frameTimes.reduce((a,b)=>a+b,0)/this.frameTimes.length:null,info=this.renderer.info.render;
      Object.assign(this.host.dataset,{fps:now-(this.lastRendered||0)<250&&average?Math.round(1000/average):'idle',triangles:info.triangles,calls:info.calls});
    }
  }
  dispose(){
    cancelAnimationFrame(this.raf);clearTimeout(this.flashTimer);this.resizeObserver.disconnect();document.removeEventListener('visibilitychange',this.visibilityHandler);this.controls.dispose();
    for(const {userData} of this.meshes.values()){userData.tissue.dispose();userData.ghost?.dispose();}
    this.scene.traverse(m=>{m.geometry?.dispose();if(m.material)for(const mat of [m.material].flat())mat.dispose();});this.thumb?.renderer.dispose();this.probe?.target.dispose();this.probe?.flat.dispose();this.renderer.dispose();
  }
}
