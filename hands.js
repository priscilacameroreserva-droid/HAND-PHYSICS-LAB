const loadScript=(src)=>new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.crossOrigin='anonymous';s.onload=resolve;s.onerror=reject;document.head.appendChild(s)});
export async function startHandTracking(video,onHands){
 await loadScript('https://cdn.jsdelivr.net/npm/@mediapipe/camera_utils/camera_utils.js');
 await loadScript('https://cdn.jsdelivr.net/npm/@mediapipe/drawing_utils/drawing_utils.js');
 await loadScript('https://cdn.jsdelivr.net/npm/@mediapipe/hands/hands.js');
 const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:640},height:{ideal:480}}});
 video.srcObject=stream;await video.play();
 const tracker=new window.Hands({locateFile:(file)=>'https://cdn.jsdelivr.net/npm/@mediapipe/hands/'+file});
 tracker.setOptions({maxNumHands:2,modelComplexity:1,minDetectionConfidence:.62,minTrackingConfidence:.58});
 tracker.onResults(results=>{
  const list=(results.multiHandLandmarks||[]).map(points=>{
   const thumb=points[4],index=points[8],distance=Math.hypot(thumb.x-index.x,thumb.y-index.y);
   const palm={x:(points[0].x+points[5].x+points[17].x)/3,y:(points[0].y+points[5].y+points[17].y)/3};
   return {palm,pinch:distance<.065,tips:[points[4],points[8],points[12],points[16],points[20]]};
  });
  onHands(list);
 });
 const camera=new window.Camera(video,{onFrame:async()=>{await tracker.send({image:video})},width:640,height:480});
 await camera.start();
 return {stream,tracker,camera};
}
