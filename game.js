import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { startHandTracking } from './hands.js';

const mount=document.querySelector('#stage');
const scene=new THREE.Scene();scene.background=new THREE.Color(0x071421);scene.fog=new THREE.Fog(0x071421,8,24);
const camera=new THREE.PerspectiveCamera(68,innerWidth/innerHeight,.05,100);camera.position.set(0,2.1,6.2);camera.lookAt(0,1,0);
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;mount.appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0x9bdcff,0x172333,2));
const key=new THREE.DirectionalLight(0xc5edff,2.5);key.position.set(-3,7,5);key.castShadow=true;scene.add(key);
const rim=new THREE.PointLight(0x00cfff,22,12);rim.position.set(0,3,-3);scene.add(rim);
const floor=new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.MeshStandardMaterial({color:0x101f2b,roughness:.85}));floor.rotation.x=-Math.PI/2;floor.position.y=-.08;floor.receiveShadow=true;scene.add(floor);
const grid=new THREE.GridHelper(30,60,0x17617a,0x173548);grid.position.y=-.065;scene.add(grid);
const tableMat=new THREE.MeshStandardMaterial({color:0x1a3445,metalness:.35,roughness:.42});
const table=new THREE.Mesh(new THREE.BoxGeometry(5.8,.22,3.8),tableMat);table.position.set(0,.78,0);table.receiveShadow=true;table.castShadow=true;scene.add(table);
const edge=new THREE.Mesh(new THREE.BoxGeometry(5.9,.04,3.9),new THREE.MeshStandardMaterial({color:0x12bfe6,metalness:.6,emissive:0x06394b}));edge.position.set(0,.9,0);scene.add(edge);
for(let x=-2.7;x<=2.7;x+=.45){const dot=new THREE.Mesh(new THREE.SphereGeometry(.018,8,8),new THREE.MeshBasicMaterial({color:0x39d9f4}));dot.position.set(x,.91,-1.8);scene.add(dot)}
const objects=[];let grabbed=null;let vr=false;let handPoint=null;let pinch=false;let lastPinch=false;let gyroOn=true;let yaw=0,pitch=0;
const mat=(color,metal=.12)=>new THREE.MeshStandardMaterial({color,metalness:metal,roughness:.35});
function spawn(type='box',x=(Math.random()-.5)*2.4,z=(Math.random()-.5)*1.3){
 let mesh,rad=.25;
 if(type==='ball'){mesh=new THREE.Mesh(new THREE.SphereGeometry(.24,28,20),mat(0x18c6ec,.25));rad=.24}
 else if(type==='cone'){mesh=new THREE.Mesh(new THREE.ConeGeometry(.25,.52,24),mat(0xff9d52));rad=.26}
 else if(type==='crate'){mesh=new THREE.Mesh(new THREE.BoxGeometry(.52,.48,.52),mat(0xe0a94e));rad=.3}
 else {mesh=new THREE.Mesh(new THREE.BoxGeometry(.43,.43,.43),mat([0x23c7ed,0x9b78ff,0x61d6a5,0xff718b][Math.floor(Math.random()*4)],.2));rad=.27}
 mesh.castShadow=true;mesh.receiveShadow=true;mesh.position.set(x,1.45,z);scene.add(mesh);objects.push({mesh,vel:new THREE.Vector3((Math.random()-.5)*.5,0,(Math.random()-.5)*.5),rad,type});
}
spawn('box',-.8);spawn('ball',0);spawn('crate',.8);spawn('cone',1.45,-.3);
function handMesh(){
 const group=new THREE.Group();const skin=new THREE.MeshStandardMaterial({color:0x55dfff,emissive:0x087b9d,emissiveIntensity:.65,metalness:.35,roughness:.25});
 const palm=new THREE.Mesh(new THREE.SphereGeometry(.16,16,12),skin);palm.scale.set(1.35,.48,1);group.add(palm);
 const tips=[];for(let i=0;i<5;i++){const f=new THREE.Mesh(new THREE.SphereGeometry(.052,12,10),skin);group.add(f);tips.push(f)}
 const ring=new THREE.Mesh(new THREE.TorusGeometry(.19,.009,6,32),new THREE.MeshBasicMaterial({color:0x52eaff}));ring.rotation.x=Math.PI/2;group.add(ring);
 scene.add(group);return {group,palm,tips};
}
const virtualHands=[handMesh(),handMesh()];
window.updateTrackedHands=(hands)=>{if(!hands?.length){handPoint=null;document.querySelector('#handStatus').textContent='MÃOS: —';return}
 const h=hands[0];handPoint=new THREE.Vector3((.5-h.palm.x)*5.2,1.05+(0.5-h.palm.y)*3.1,1.0);
 pinch=h.pinch;document.querySelector('#handStatus').textContent='MÃOS: '+hands.length+(pinch?' · PINÇA':'');
 virtualHands.forEach((v,i)=>{const data=hands[i];v.group.visible=!!data&&document.querySelector('#showHands').checked;if(!data)return;const p=new THREE.Vector3((.5-data.palm.x)*5.2,1.05+(0.5-data.palm.y)*3.1,1.0);v.group.position.copy(p);data.tips.forEach((t,j)=>v.tips[j].position.set((.5-t.x)*5.2-p.x,(.5-t.y)*3.1-.03,t.z*1.5));});
};
function nearest(p){let best=null,d=.8;for(const o of objects){const n=o.mesh.position.distanceTo(p);if(n<d){d=n;best=o}}return best}
async function cameraStart(){const btn=document.querySelector('#cameraBtn');btn.disabled=true;try{await startHandTracking(document.querySelector('#camera'),window.updateTrackedHands);document.querySelector('#cameraStatus').textContent='CÂMERA ATIVA';document.querySelector('#hint').textContent='Faça pinça com polegar e indicador para agarrar';btn.textContent='CÂMERA ATIVA'}catch(e){document.querySelector('#hint').textContent='Não foi possível abrir a câmera. Verifique a permissão e use HTTPS.';btn.disabled=false;btn.textContent='TENTAR NOVAMENTE';console.error(e)}}
document.querySelector('#cameraBtn').addEventListener('click',cameraStart);
document.querySelectorAll('[data-spawn]').forEach(b=>b.addEventListener('click',()=>spawn(b.dataset.spawn)));
document.querySelector('#resetBtn').addEventListener('click',()=>{objects.forEach(o=>scene.remove(o.mesh));objects.length=0;spawn('box',-.8);spawn('ball',0);spawn('crate',.8);spawn('cone',1.45,-.3);});
document.querySelector('#settingsBtn').onclick=()=>document.querySelector('#settings').classList.remove('hidden');
document.querySelector('#closeSettings').onclick=()=>document.querySelector('#settings').classList.add('hidden');
document.querySelector('#gyroToggle').onchange=e=>gyroOn=e.target.checked;
document.querySelector('#vrBtn').onclick=async()=>{vr=!vr;document.body.classList.toggle('vr',vr);document.querySelector('#vrBtn').textContent=vr?'SAIR DO VR':'◫ MODO VR';if(vr&&screen.orientation?.lock){try{await screen.orientation.lock('landscape')}catch{}}};
window.addEventListener('deviceorientation',e=>{if(!gyroOn||!e.alpha)return;yaw=THREE.MathUtils.degToRad(e.gamma||0)*.45;pitch=THREE.MathUtils.degToRad(e.beta||0)*.35;});
function update(dt){
 if(handPoint&&pinch&&!lastPinch&&!grabbed)grabbed=nearest(handPoint);
 if(!pinch&&lastPinch&&grabbed){grabbed.vel.set((Math.random()-.5)*1.8,1.6,(Math.random()-.5)*1.4);grabbed=null}
 if(grabbed&&handPoint){grabbed.mesh.position.lerp(handPoint,.48);grabbed.vel.set(0,0,0)}
 lastPinch=pinch;
 for(const o of objects){if(o===grabbed)continue;o.vel.y-=3.2*dt;o.mesh.position.addScaledVector(o.vel,dt);o.mesh.rotation.x+=o.vel.z*dt*.5;o.mesh.rotation.z-=o.vel.x*dt*.5;
  const bottom=o.type==='ball'?.24:o.type==='cone'?.24:.22;if(o.mesh.position.y<1.03+bottom){o.mesh.position.y=1.03+bottom;if(o.vel.y<0)o.vel.y*=-.32;o.vel.x*=.985;o.vel.z*=.985}
  o.mesh.position.x=THREE.MathUtils.clamp(o.mesh.position.x,-2.65,2.65);o.mesh.position.z=THREE.MathUtils.clamp(o.mesh.position.z,-1.55,1.55);
 }
}
function render(){
 const w=innerWidth,h=innerHeight;renderer.setScissorTest(false);renderer.setViewport(0,0,w,h);
 if(vr){renderer.setScissorTest(true);const half=Math.floor(w/2);camera.aspect=half/h;camera.updateProjectionMatrix();camera.position.set(-.032,2.1,6.2);camera.rotation.set(pitch,yaw,0,'YXZ');renderer.setViewport(0,0,half,h);renderer.setScissor(0,0,half,h);renderer.render(scene,camera);camera.position.x=.032;renderer.setViewport(half,0,w-half,h);renderer.setScissor(half,0,w-half,h);renderer.render(scene,camera);renderer.setScissorTest(false)}
 else{camera.aspect=w/h;camera.position.set(yaw*1.2,2.1+pitch*.5,6.2);camera.rotation.set(pitch,yaw,0,'YXZ');camera.updateProjectionMatrix();renderer.render(scene,camera)}
}
let prev=performance.now();function loop(now){const dt=Math.min((now-prev)/1000,.04);prev=now;update(dt);render();requestAnimationFrame(loop)}requestAnimationFrame(loop);
addEventListener('resize',()=>{renderer.setSize(innerWidth,innerHeight)});
