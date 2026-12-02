import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { startHandTracking } from './hands.js';

const $ = s => document.querySelector(s);
const mount = $('#stage');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x071421);
scene.fog = new THREE.Fog(0x071421, 10, 28);

const camera = new THREE.PerspectiveCamera(65, innerWidth/innerHeight, .05, 80);
const basePosition = new THREE.Vector3(0, 1.65, 6.3);
camera.position.copy(basePosition);
camera.lookAt(0, 1.15, 0);

const renderer = new THREE.WebGLRenderer({antialias:true, powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
mount.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xa8dfff, 0x172333, 2.1));
const key = new THREE.DirectionalLight(0xd5f2ff, 2.6);
key.position.set(-3, 7, 5); key.castShadow = true; key.shadow.mapSize.set(1024,1024); scene.add(key);
const cyan = new THREE.PointLight(0x00cfff, 24, 12); cyan.position.set(0,3,-3); scene.add(cyan);
const violet = new THREE.PointLight(0x7655ff, 12, 9); violet.position.set(3,2,2); scene.add(violet);

const floor = new THREE.Mesh(new THREE.PlaneGeometry(100,100), new THREE.MeshStandardMaterial({color:0x101e2b,roughness:.9}));
floor.rotation.x=-Math.PI/2; floor.position.y=-.1; floor.receiveShadow=true; scene.add(floor);
const grid = new THREE.GridHelper(30,60,0x17617a,0x173548); grid.position.y=-.09; scene.add(grid);

const table = new THREE.Group(); scene.add(table);
const top = new THREE.Mesh(new THREE.BoxGeometry(5.8,.22,3.8), new THREE.MeshStandardMaterial({color:0x183448,metalness:.28,roughness:.38}));
top.position.y=.82; top.castShadow=true; top.receiveShadow=true; table.add(top);
const trim = new THREE.Mesh(new THREE.BoxGeometry(5.88,.045,3.88), new THREE.MeshStandardMaterial({color:0x13c9e9,emissive:0x07506a,metalness:.5}));
trim.position.y=.94; table.add(trim);
for (const x of [-2.55,2.55]) for (const z of [-1.55,1.55]) {
 const leg = new THREE.Mesh(new THREE.BoxGeometry(.12,.82,.12),new THREE.MeshStandardMaterial({color:0x203a4a,metalness:.6,roughness:.3}));
 leg.position.set(x,.39,z); table.add(leg);
}

const objects=[];
let held=null, activePinch=false, previousPinch=false, handWorld=null, handVisible=false;
let tracking=null, vr=false, gyroEnabled=true, sensorActive=false;
let deviceQuaternion=new THREE.Quaternion(), calibration=new THREE.Quaternion();
const targetViewQuaternion=new THREE.Quaternion(), smoothedViewQuaternion=new THREE.Quaternion();
let latestOrientation=null, orientationEvents=0;
const baseQuaternion=new THREE.Quaternion();
camera.lookAt(0,1.15,0);
baseQuaternion.copy(camera.quaternion);
const zee=new THREE.Vector3(0,0,1), xAxis=new THREE.Vector3(1,0,0);
const qScreen=new THREE.Quaternion(), qCamera=new THREE.Quaternion();
let gyroMessage='Aguardando sensor';
const raycaster=new THREE.Raycaster();
const interactionPlane=new THREE.Plane(new THREE.Vector3(0,1,0),-1.07);
const ndc=new THREE.Vector2();
const tempV=new THREE.Vector3();

function material(color, metal=.12){return new THREE.MeshStandardMaterial({color,metalness:metal,roughness:.34});}
function addObject(type='cube', x=(Math.random()-.5)*2.2, z=(Math.random()-.5)*1.2){
 let mesh, radius=.25, height=.44;
 if(type==='sphere'){mesh=new THREE.Mesh(new THREE.SphereGeometry(.25,32,24),material(0x22c9ee,.24));radius=.25;height=.5;}
 else if(type==='cone'){mesh=new THREE.Mesh(new THREE.ConeGeometry(.26,.54,28),material(0xffa35c));radius=.26;height=.54;}
 else if(type==='crate'){mesh=new THREE.Mesh(new THREE.BoxGeometry(.52,.5,.52),material(0xe0a94e,.18));radius=.36;height=.5;}
 else {mesh=new THREE.Mesh(new THREE.BoxGeometry(.46,.46,.46),material([0x25c9ed,0x9b7cff,0x62d9a8,0xff718b][Math.floor(Math.random()*4)],.2));radius=.34;height=.46;}
 mesh.castShadow=true;mesh.receiveShadow=true;mesh.position.set(x,1.5,z);scene.add(mesh);
 objects.push({mesh,type,radius,height,velocity:new THREE.Vector3((Math.random()-.5)*.35,0,(Math.random()-.5)*.35), mass:1});
}
function clearObjects(){for(const o of objects)scene.remove(o.mesh);objects.length=0;held=null;addObject('cube',-.85);addObject('sphere',0);addObject('crate',.85);addObject('cone',1.5,-.35);}
clearObjects();

const HAND_BONES=[[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
function makeHand(){
 const group=new THREE.Group();
 const boneMaterial=new THREE.MeshStandardMaterial({color:0x69e8ff,emissive:0x087fbd,emissiveIntensity:1.15,metalness:.18,roughness:.24});
 const jointMaterial=new THREE.MeshStandardMaterial({color:0xd9fbff,emissive:0x28b9ed,emissiveIntensity:.8,metalness:.12,roughness:.2});
 const joints=Array.from({length:21},(_,i)=>{
  const radius=(i===0||[4,8,12,16,20].includes(i))?.027:.021;
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(radius,12,10),jointMaterial);
  mesh.visible=false;group.add(mesh);return mesh;
 });
 const bones=HAND_BONES.map(([a,b])=>{
  const mesh=new THREE.Mesh(new THREE.CylinderGeometry(.012,.017,1,8,1),boneMaterial);
  mesh.visible=false;group.add(mesh);return {mesh,a,b};
 });
 const palm=new THREE.Mesh(new THREE.SphereGeometry(1,20,14),new THREE.MeshBasicMaterial({color:0x19bce9,transparent:true,opacity:.11,side:THREE.DoubleSide}));
 palm.scale.set(.12,.018,.15);palm.visible=false;group.add(palm);
 scene.add(group);return {group,joints,bones,palm};
}
const hands=[makeHand(),makeHand()];
hands.forEach(h=>h.group.visible=false);
function screenPointToTable(point){
 // O preview e as coordenadas são espelhados juntos, como num espelho.
 ndc.set(point.x*2-1,1-point.y*2); // imagem da câmera traseira sem espelhamento
 raycaster.setFromCamera(ndc,camera);
 const target=new THREE.Vector3();
 if(raycaster.ray.intersectPlane(interactionPlane,target))return target;
 return null;
}
function updateHandSkeleton(visual,data){
 const positions=[];
 data.landmarks.forEach((landmark,i)=>{
  const p=screenPointToTable(landmark);
  if(!p){visual.joints[i].visible=false;positions[i]=null;return;}
  p.y=1.14-THREE.MathUtils.clamp(landmark.z*1.5,-.18,.18);
  positions[i]=p;visual.joints[i].position.copy(p);visual.joints[i].visible=true;
 });
 visual.bones.forEach(({mesh,a,b})=>{
  const pa=positions[a],pb=positions[b];
  if(!pa||!pb){mesh.visible=false;return;}
  const delta=new THREE.Vector3().subVectors(pb,pa),length=delta.length();
  mesh.position.copy(pa).add(pb).multiplyScalar(.5);
  mesh.scale.set(1,Math.max(length,.001),1);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
  mesh.visible=true;
 });
 const palmPoints=[positions[0],positions[5],positions[9],positions[13],positions[17]].filter(Boolean);
 if(palmPoints.length===5){
  const center=palmPoints.reduce((sum,p)=>sum.add(p.clone()),new THREE.Vector3()).multiplyScalar(.2);
  visual.palm.position.copy(center);visual.palm.visible=true;
 }else visual.palm.visible=false;
}
window.onTrackedHands=list=>{
 handVisible=!!list.length;
 $('#handStatus').textContent=handVisible?'MÃOS: '+list.length+(list.some(h=>h.pinch)?' · PINÇA':''):'MÃOS: NÃO DETECTADAS';
 if(!handVisible){handWorld=null;activePinch=false;hands.forEach(h=>h.group.visible=false);return;}
 const first=list[0];
 handWorld=screenPointToTable(first.indexTip||first.palm);
 activePinch=first.pinch;
 list.slice(0,2).forEach((data,i)=>{
  const visual=hands[i];visual.group.visible=$('#showHands').checked;
  if(visual.group.visible)updateHandSkeleton(visual,data);
 });
};
function closestObject(point){
 let best=null, distance=.82;
 for(const o of objects){const d=o.mesh.position.distanceTo(point);if(d<distance){distance=d;best=o;}}
 return best;
}
function updateGrab(){
 if(handWorld && activePinch && !previousPinch && !held) held=closestObject(handWorld);
 if(held && handWorld && activePinch){
  const target=handWorld.clone();target.y=Math.max(1.12,handWorld.y);
  held.mesh.position.lerp(target,.42);held.velocity.set(0,0,0);
 }
 if(previousPinch && !activePinch && held){
  held.velocity.set(0,1.1,0);held=null;
 }
 previousPinch=activePinch;
}
function physics(dt){
 updateGrab();
 for(const o of objects){
  if(o===held)continue;
  o.velocity.y-=4.6*dt;
  o.mesh.position.addScaledVector(o.velocity,dt);
  o.mesh.rotation.x+=o.velocity.z*dt*.45;
  o.mesh.rotation.z-=o.velocity.x*dt*.45;
  const floorY=1.07+o.height/2;
  if(o.mesh.position.y<floorY){o.mesh.position.y=floorY;if(o.velocity.y<0)o.velocity.y*=-.38;o.velocity.x*=.985;o.velocity.z*=.985;}
  if(o.mesh.position.x < -2.62 || o.mesh.position.x > 2.62){o.mesh.position.x=THREE.MathUtils.clamp(o.mesh.position.x,-2.62,2.62);o.velocity.x*=-.55;}
  if(o.mesh.position.z < -1.62 || o.mesh.position.z > 1.62){o.mesh.position.z=THREE.MathUtils.clamp(o.mesh.position.z,-1.62,1.62);o.velocity.z*=-.55;}
 }
}

function orientationHandler(e){
 if(!gyroEnabled || e.alpha==null || e.beta==null || e.gamma==null)return;
 latestOrientation=e; orientationEvents++;
 const alpha=THREE.MathUtils.degToRad(e.alpha);
 const beta=THREE.MathUtils.degToRad(e.beta);
 const gamma=THREE.MathUtils.degToRad(e.gamma);
 const angle=THREE.MathUtils.degToRad(screen.orientation?.angle ?? window.orientation ?? 0);
 const euler=new THREE.Euler(beta,alpha,-gamma,'YXZ');
 deviceQuaternion.setFromEuler(euler);
 // Ordem correta do DeviceOrientationControls: câmera primeiro, rotação da tela depois.
 deviceQuaternion.multiply(qCamera.setFromAxisAngle(xAxis,-Math.PI/2));
 deviceQuaternion.multiply(qScreen.setFromAxisAngle(zee,-angle));
 if(!sensorActive){
  // Mantém a direção inicial da cena e passa a acompanhar os movimentos relativos.
  calibration.copy(baseQuaternion).multiply(deviceQuaternion.clone().invert());
  targetViewQuaternion.copy(baseQuaternion);
  smoothedViewQuaternion.copy(baseQuaternion);
  sensorActive=true;
  $('#gyroStatus').textContent='GIROSCÓPIO: ATIVO';
  $('#hint').textContent='Sensor ativo. Vire o celular devagar para olhar ao redor.';
 }
}
window.addEventListener('deviceorientation',orientationHandler,true);
window.addEventListener('deviceorientationabsolute',orientationHandler,true);
function applyView(){
 camera.position.copy(basePosition);
 if(sensorActive && gyroEnabled){
  targetViewQuaternion.copy(calibration).multiply(deviceQuaternion);
  // Suavização por slerp: reduz tremedeira sem criar atraso perceptível.
  smoothedViewQuaternion.slerp(targetViewQuaternion,.22);
  camera.quaternion.copy(smoothedViewQuaternion);
 }else{
  smoothedViewQuaternion.copy(baseQuaternion);
  camera.quaternion.copy(baseQuaternion);
 }
}
async function enableGyro(){
 gyroEnabled=true; sensorActive=false; orientationEvents=0;
 targetViewQuaternion.copy(baseQuaternion);smoothedViewQuaternion.copy(baseQuaternion);
 try{
  if(typeof DeviceOrientationEvent!=='undefined' && typeof DeviceOrientationEvent.requestPermission==='function'){
   const result=await DeviceOrientationEvent.requestPermission();
   if(result!=='granted')throw new Error('Permissão de movimento negada');
  }
  window.addEventListener('deviceorientation',orientationHandler,true);
  window.addEventListener('deviceorientationabsolute',orientationHandler,true);
  $('#gyroStatus').textContent='GIROSCÓPIO: PROCURANDO SENSOR';
  $('#gyroBtn').textContent='GIROSCÓPIO LIGADO';
  $('#hint').textContent='Segure o celular na posição em que vai usar e mova suavemente.';
  setTimeout(()=>{if(!sensorActive){$('#gyroStatus').textContent='GIROSCÓPIO: SEM SINAL';$('#hint').textContent='O navegador não entregou dados do sensor. Abra o GitHub Pages no Chrome e permita movimento/sensores.';}},2500);
 }catch(err){
  $('#gyroStatus').textContent='GIROSCÓPIO: PERMISSÃO NEGADA';
  $('#hint').textContent='Permita acesso a movimento e sensores nas configurações do navegador.';
  console.warn(err);
 }
}
async function startCamera(){
 const btn=$('#cameraBtn');btn.disabled=true;btn.textContent='ABRINDO CÂMERA…';
 try{
  tracking=await startHandTracking($('#camera'),window.onTrackedHands);
  $('#cameraStatus').textContent='CÂMERA TRASEIRA ATIVA';btn.textContent='CÂMERA ATIVA';$('#hint').textContent='Aponte o indicador e faça pinça para pegar os objetos.';
 }catch(err){console.error(err);$('#cameraStatus').textContent='CÂMERA INDISPONÍVEL';$('#hint').textContent='Não abriu a câmera. Confira a permissão e abra pelo link HTTPS do GitHub Pages.';btn.disabled=false;btn.textContent='TENTAR CÂMERA';}
}

async function activate6DOF(){
 const btn=$('#sixDofBtn');
 if(!navigator.xr || !navigator.xr.isSessionSupported){
  $('#dofStatus').textContent='6DOF: INDISPONÍVEL';
  $('#hint').textContent='Este navegador não oferece WebXR imersivo. No VR Box, use o giroscópio para rotação da cabeça.';
  return;
 }
 btn.disabled=true;btn.textContent='VERIFICANDO…';
 try{
  const supported=await navigator.xr.isSessionSupported('immersive-vr');
  if(!supported)throw new Error('Este aparelho/navegador não oferece sessão WebXR imersiva.');
  renderer.xr.enabled=true;
  const session=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor','bounded-floor','hand-tracking']});
  await renderer.xr.setSession(session);
  $('#dofStatus').textContent='6DOF: WEBXR ATIVO';
  $('#hint').textContent='WebXR ativo. A posição depende do rastreador espacial compatível do aparelho.';
  btn.textContent='6DOF ATIVO';
  session.addEventListener('end',()=>{
   $('#dofStatus').textContent='6DOF: ENCERRADO';
   btn.disabled=false;btn.textContent='ATIVAR 6DOF';
   renderer.xr.enabled=false;
   $('#hint').textContent='Sessão WebXR encerrada. Você pode continuar no modo VR Box com giroscópio.';
  },{once:true});
 }catch(err){
  console.warn('WebXR/6DOF indisponível:',err);
  $('#dofStatus').textContent='6DOF: NÃO SUPORTADO';
  $('#hint').textContent='6DOF real não está disponível neste navegador/aparelho. O giroscópio continua funcionando para rotação.';
  btn.disabled=false;btn.textContent='ATIVAR 6DOF';
 }
}
$('#sixDofBtn').addEventListener('click',activate6DOF);

$('#cameraBtn').addEventListener('click',startCamera);
$('#gyroBtn')?.addEventListener('click',enableGyro);
$('#vrBtn').addEventListener('click',async()=>{
 vr=!vr;document.body.classList.toggle('vr',vr);
 $('#vrBtn').textContent=vr?'SAIR DO VR':'◫ MODO VR';
 if(vr){
  await enableGyro();
  try{if(!document.fullscreenElement)await document.documentElement.requestFullscreen?.();}catch{}
  try{await screen.orientation?.lock?.('landscape');}catch{}
  $('#hint').textContent='VR ativo: duas lentes lado a lado. Coloque o celular na horizontal e mova a cabeça devagar.';
 }else{
  try{screen.orientation?.unlock?.();}catch{}
  try{if(document.fullscreenElement)await document.exitFullscreen?.();}catch{}
 }
});
document.querySelectorAll('[data-spawn]').forEach(b=>b.addEventListener('click',()=>addObject(b.dataset.spawn)));
$('#resetBtn').addEventListener('click',clearObjects);
$('#settingsBtn').onclick=()=>$('#settings').classList.remove('hidden');
$('#closeSettings').onclick=()=>$('#settings').classList.add('hidden');
$('#gyroToggle').onchange=e=>{gyroEnabled=e.target.checked;if(!gyroEnabled){sensorActive=false;targetViewQuaternion.copy(baseQuaternion);smoothedViewQuaternion.copy(baseQuaternion);camera.quaternion.copy(baseQuaternion);$('#gyroStatus').textContent='GIROSCÓPIO: DESLIGADO';}else enableGyro();};
$('#showHands').onchange=e=>hands.forEach(h=>h.group.visible=handVisible&&e.target.checked);

function render(){
 if(renderer.xr.isPresenting){ renderer.render(scene,camera); return; }
 applyView();
 const w=innerWidth,h=innerHeight;
 renderer.setScissorTest(false);
 if(vr){
  const half=Math.floor(w/2), ipd=.032;
  const basePos=basePosition.clone();
  const right=new THREE.Vector3(1,0,0).applyQuaternion(camera.quaternion).multiplyScalar(ipd/2);
  camera.aspect=half/h;camera.updateProjectionMatrix();
  renderer.setScissorTest(true);
  renderer.setViewport(0,0,half,h);renderer.setScissor(0,0,half,h);
  camera.position.copy(basePos).sub(right);renderer.render(scene,camera);
  renderer.setViewport(half,0,w-half,h);renderer.setScissor(half,0,w-half,h);
  camera.position.copy(basePos).add(right);renderer.render(scene,camera);
  renderer.setScissorTest(false);
 }else{
  camera.aspect=w/h;camera.updateProjectionMatrix();camera.position.copy(basePosition);
  renderer.setViewport(0,0,w,h);renderer.render(scene,camera);
 }
}
let previous=performance.now();
renderer.setAnimationLoop((now)=>{
 const dt=Math.min((now-previous)/1000,.033);previous=now;
 physics(dt);render();
});
addEventListener('resize',()=>{renderer.setSize(innerWidth,innerHeight);});
