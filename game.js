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

function makeHand(){
 const group=new THREE.Group(), glow=new THREE.MeshStandardMaterial({color:0x9cefff,emissive:0x087caa,emissiveIntensity:.55,metalness:.25,roughness:.25});
 const palm=new THREE.Mesh(new THREE.SphereGeometry(1,20,16),glow);palm.scale.set(.13,.035,.17);group.add(palm);
 const fingers=[];
 for(let i=0;i<5;i++){
  const length=i===0?.105:.14, finger=new THREE.Group();
  const a=new THREE.Mesh(new THREE.CapsuleGeometry(.022,length,.7,8),glow);a.rotation.z=i===0?-.8:(i-2)*.12;a.position.y=length*.45;finger.add(a);
  finger.position.set((i-2)*.052,.005,-.13);group.add(finger);fingers.push(finger);
 }
 const halo=new THREE.Mesh(new THREE.TorusGeometry(.19,.006,8,40),new THREE.MeshBasicMaterial({color:0x4deaff}));
 halo.rotation.x=Math.PI/2;group.add(halo);
 scene.add(group);return {group,fingers};
}
const hands=[makeHand(),makeHand()];
hands.forEach(h=>h.group.visible=false);

function screenPointToTable(point){
 // MediaPipe camera coordinates are normalized. Convert the detected fingertip to a camera ray.
 ndc.set((point.x-.5)*2, -(point.y-.5)*2);
 raycaster.setFromCamera(ndc,camera);
 const target=new THREE.Vector3();
 if(raycaster.ray.intersectPlane(interactionPlane,target)) return target;
 return null;
}
window.onTrackedHands = list => {
 handVisible=!!list.length;
 $('#handStatus').textContent=handVisible?'MÃOS: '+list.length+(list.some(h=>h.pinch)?' · PINÇA':''):'MÃOS: NÃO DETECTADAS';
 if(!handVisible){handWorld=null;activePinch=false;hands.forEach(h=>h.group.visible=false);return;}
 const first=list[0];
 // Use index fingertip for precise pointing; palm is used only to place the visual hand.
 handWorld=screenPointToTable(first.indexTip || first.palm);
 activePinch=first.pinch;
 list.slice(0,2).forEach((data,i)=>{
  const visual=hands[i];visual.group.visible=$('#showHands').checked;
  const p=screenPointToTable(data.palm);
  if(p){visual.group.position.copy(p);visual.group.position.y=1.12;visual.group.rotation.y=(data.roll||0);}
  data.fingerTips?.forEach((tip,j)=>{const fp=screenPointToTable(tip);if(fp){visual.fingers[j].position.x=(fp.x-(p?.x||0))*.28;visual.fingers[j].position.z=(fp.z-(p?.z||0))*.28;}});
 });
};

function closestObject(point){
 let best=null, distance=.48;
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
 deviceQuaternion.multiply(qScreen.setFromAxisAngle(zee,-angle));
 deviceQuaternion.multiply(qCamera.setFromAxisAngle(xAxis,-Math.PI/2));
 if(!sensorActive){
  // Mantém a direção inicial da cena e passa a acompanhar os movimentos relativos.
  calibration.copy(baseQuaternion).multiply(deviceQuaternion.clone().invert());
  sensorActive=true;
  $('#gyroStatus').textContent='GIROSCÓPIO: ATIVO';
  $('#hint').textContent='Sensor ativo. Vire o celular devagar para olhar ao redor.';
 }
}
window.addEventListener('deviceorientation',orientationHandler,true);
window.addEventListener('deviceorientationabsolute',orientationHandler,true);
function applyView(){
 camera.position.copy(basePosition);
 if(sensorActive && gyroEnabled) camera.quaternion.copy(calibration).multiply(deviceQuaternion);
 else { camera.quaternion.copy(baseQuaternion); }
}
async function enableGyro(){
 gyroEnabled=true; sensorActive=false; orientationEvents=0;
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
$('#cameraBtn').addEventListener('click',startCamera);
$('#gyroBtn')?.addEventListener('click',enableGyro);
$('#vrBtn').addEventListener('click',async()=>{
 vr=!vr;document.body.classList.toggle('vr',vr);
 $('#vrBtn').textContent=vr?'SAIR DO VR':'◫ MODO VR';
 if(vr){await enableGyro();try{await screen.orientation?.lock?.('landscape');}catch{} $('#hint').textContent='VR ativo: duas lentes. O giroscópio deve acompanhar sua cabeça.';}
 else {try{screen.orientation?.unlock?.();}catch{}}
});
document.querySelectorAll('[data-spawn]').forEach(b=>b.addEventListener('click',()=>addObject(b.dataset.spawn)));
$('#resetBtn').addEventListener('click',clearObjects);
$('#settingsBtn').onclick=()=>$('#settings').classList.remove('hidden');
$('#closeSettings').onclick=()=>$('#settings').classList.add('hidden');
$('#gyroToggle').onchange=e=>{gyroEnabled=e.target.checked;if(!gyroEnabled){sensorActive=false;camera.quaternion.copy(baseQuaternion);$('#gyroStatus').textContent='GIROSCÓPIO: DESLIGADO';}else enableGyro();};
$('#showHands').onchange=e=>hands.forEach(h=>h.group.visible=handVisible&&e.target.checked);

function render(){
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
function loop(now){const dt=Math.min((now-previous)/1000,.033);previous=now;physics(dt);render();requestAnimationFrame(loop);}
requestAnimationFrame(loop);
addEventListener('resize',()=>{renderer.setSize(innerWidth,innerHeight);});
