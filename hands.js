const HANDS_CDN='https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240';
const loadScript=src=>new Promise((resolve,reject)=>{
 const found=[...document.scripts].find(s=>s.src===src);
 if(found){if(found.dataset.loaded==='1')resolve();else{found.addEventListener('load',resolve,{once:true});found.addEventListener('error',reject,{once:true});}return;}
 const script=document.createElement('script');script.src=src;script.crossOrigin='anonymous';
 script.onload=()=>{script.dataset.loaded='1';resolve();};script.onerror=()=>reject(new Error('Não foi possível carregar o rastreador de mãos.'));
 document.head.appendChild(script);
});
export async function startHandTracking(video,onHands){
 if(!navigator.mediaDevices?.getUserMedia)throw new Error('Este navegador não oferece acesso à câmera.');
 // Exige a câmera traseira. Não troca silenciosamente para a câmera frontal.
 let stream;
 try{
  stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{exact:'environment'},width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30,max:30}}});
 }catch(firstError){
  // Alguns aparelhos Android não aceitam "exact"; tenta ideal e confere se veio a câmera traseira.
  if(firstError.name!=='OverconstrainedError'&&firstError.name!=='NotFoundError')throw firstError;
  try{
   stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30,max:30}}});
   const track=stream.getVideoTracks()[0];
   const settings=track.getSettings?.()||{};
   const devices=await navigator.mediaDevices.enumerateDevices();
   const selected=devices.find(d=>d.kind==='videoinput'&&d.deviceId===settings.deviceId);
   const label=(selected?.label||track.label||'').toLowerCase();
   const rear=settings.facingMode==='environment'||/back|rear|traseir|environment|world/.test(label);
   if(!rear){stream.getTracks().forEach(t=>t.stop());stream=null;throw new Error('O navegador não confirmou a câmera traseira. Selecione a câmera principal nas permissões do Chrome.');}
  }catch(secondError){
   if(stream)stream.getTracks().forEach(t=>t.stop());
   throw secondError;
  }
 }
 video.srcObject=stream;video.muted=true;video.playsInline=true;video.autoplay=true;
 video.style.transform='scaleX(-1)';video.style.objectFit='cover';
 try{
  await video.play();
  await loadScript(HANDS_CDN+'/hands.js');
  const HandsCtor=window.Hands;
  if(!HandsCtor)throw new Error('O modelo de rastreamento não carregou.');
  const tracker=new HandsCtor({locateFile:file=>HANDS_CDN+'/'+file});
  tracker.setOptions({maxNumHands:2,modelComplexity:1,minDetectionConfidence:.72,minTrackingConfidence:.72});
  let lastHands=[];
  tracker.onResults(results=>{
   const raw=results.multiHandLandmarks||[];
   const list=raw.map((points,handIndex)=>{
    const previous=lastHands[handIndex];
    // Suavização temporal reduz tremor sem atrasar muito o movimento.
    const smooth=points.map((p,i)=>{
     const old=previous?.landmarks?.[i];
     return old?{x:old.x*.38+p.x*.62,y:old.y*.38+p.y*.62,z:old.z*.38+p.z*.62}:{x:p.x,y:p.y,z:p.z};
    });
    const thumb=smooth[4],index=smooth[8];
    const pinchDistance=Math.hypot(thumb.x-index.x,thumb.y-index.y, (thumb.z-index.z)*.65);
    const wasPinching=previous?.pinch||false;
    const pinch=wasPinching?pinchDistance<.095:pinchDistance<.068;
    const palm={x:(smooth[0].x+smooth[5].x+smooth[9].x+smooth[13].x+smooth[17].x)/5,y:(smooth[0].y+smooth[5].y+smooth[9].y+smooth[13].y+smooth[17].y)/5,z:(smooth[0].z+smooth[5].z+smooth[9].z+smooth[13].z+smooth[17].z)/5};
    return {landmarks:smooth,palm,indexTip:smooth[8],pinch,pinchDistance,fingerTips:[smooth[4],smooth[8],smooth[12],smooth[16],smooth[20]],roll:Math.atan2(smooth[5].y-smooth[17].y,smooth[5].x-smooth[17].x)};
   });
   lastHands=list;onHands(list);
  });
  let running=true, busy=false, raf=0,lastFrame=0;
  const process=async now=>{
   if(!running)return;
   raf=requestAnimationFrame(process);
   if(busy||now-lastFrame<30||video.readyState<2)return;
   busy=true;lastFrame=now;
   try{await tracker.send({image:video});}catch(error){console.warn('Falha em um quadro do rastreamento',error);}
   busy=false;
  };
  raf=requestAnimationFrame(process);
  return {stream,tracker,stop(){running=false;cancelAnimationFrame(raf);tracker.close();stream.getTracks().forEach(t=>t.stop());video.srcObject=null;}};
 }catch(error){stream.getTracks().forEach(t=>t.stop());video.srcObject=null;throw error;}
}
