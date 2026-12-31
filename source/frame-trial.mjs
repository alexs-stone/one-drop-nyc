// Optional observer for an in-person walking trial. No network or storage.
// Count one completed scene draw per tick, including multi-pass cutaways only once.
export function frameTrial(){
 if(new URLSearchParams(location.search).get('trial')!=='1')return null;
 const button=document.createElement('button');
 button.id='frameTrial';button.type='button';
 const label='Measure FPS · 10 s';
 button.textContent=label;
 document.body.append(button);
 let timer,start,count;
 function finish(message){
  clearTimeout(timer);timer=null;
  button.disabled=false;button.textContent=message+' · Retry';
 }
 function interrupted(){
  if(timer)finish('Interrupted');
 }
 document.addEventListener('visibilitychange',interrupted);
 window.addEventListener('drop:city',interrupted);
 window.addEventListener('pagehide',interrupted);
 button.onclick=()=>{
  start=performance.now();count=0;
  button.disabled=true;button.textContent='Walk now · 10 s';
  timer=setTimeout(()=>{
   const elapsed=performance.now()-start;
   finish((1000*count/elapsed).toFixed(1)+' FPS · '+count+' frames');
  },10000);
 };
 return ()=>{
  if(!timer)return;
  count++;
  const seconds=Math.ceil((10000-performance.now()+start)/1000);
  const message='Walk now · '+Math.max(seconds,1)+' s';
  if(button.textContent!==message)button.textContent=message;
 };
}
