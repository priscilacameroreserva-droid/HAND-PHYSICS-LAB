const loadScript = src => new Promise((resolve,reject)=>{
 const existing=[...document.scripts].find(s=>s.src===src);
 if(existing){if(existing.dataset.loaded==='1')resolve();else{existing.addEventListener('load',resolve,{once:true});existing.addEventListener('error',reject,{once:true});}return;}
 const script=document.createElement('script');script.src=src;script.crossOrigin='anonymous';
 script.onload=()=>{script.dataset.loaded='1';resolve();};script.onerror=()=>reject(new Error('Falha ao carregar '+src));document.head.appendChild(script);
});
export async function startHandTracking(video,onHands){
 if(!navigator.mediaDevices?.getUserMedia)throw new Error('Câmera não suportada neste navegador.');
 const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:640},height:{ideal:480}}});
 video.srcObject=stream;video.muted=true;video.playsInline=true;await video.play();
 try{
  await loadScript('https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/hands.js');
  await loadScript('https://cdn.jsdelivr.net/npm/@mediapipe/camera_utils@0.3.1675466862/camera_utils.js');
  const HandsCtor=window.Hands, CameraCtor=window.Camera;
  if(!HandsCtor||!CameraCtor)throw new Error('Biblioteca de rastreamento não carregou.');
  const tracker=new HandsCtor({locateFile:file=>'https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/'+file});
  tracker.setOptions({maxNumHands:2,modelComplexity:1,minDetectionConfidence:.65,minTrackingConfidence:.65});
  tracker.onResults(results=>{
   const list=(results.multiHandLandmarks||[]).map(points=>{
    const thumb=points[4],index=points[8];
    const pinch=Math.hypot(thumb.x-index.x,thumb.y-index.y)<.055;
    const palm={x:(points[0].x+points[5].x+points[9].x+points[13].x+points[17].x)/5,y:(points[0].y+points[5].y+points[9].y+points[13].y+points[17].y)/5};
    return {palm,indexTip:index,pinch,fingerTips:[points[4],points[8],points[12],points[16],points[20]],roll:Math.atan2(points[5].y-points[17].y,points[5].x-points[17].x)};
   });
   onHands(list);
  });
  const camera=new CameraCtor(video,{onFrame:async()=>{await tracker.send({image:video});},width:640,height:480});
  await camera.start();
  return {stream,tracker,camera,stop(){camera.stop();tracker.close();stream.getTracks().forEach(t=>t.stop());}};
 }catch(err){stream.getTracks().forEach(t=>t.stop());video.srcObject=null;throw err;}
}
