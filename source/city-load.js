import {experimentFormat} from './experiment-format.mjs';

// A requested city is not the active city until its data has arrived.
// A stale import may populate the browser cache, but cannot change the UI.
export function onDemandCity(select,enter,invalid){
 const note=document.createElement('div');
 note.id='cityLoad';
 note.hidden=true;
 note.innerHTML='<span role="status"></span><button type="button">Retry</button><button type="button">Cancel</button>';
 const [retry,cancel]=note.querySelectorAll('button');
 document.body.append(note);
 let loaded,task,version=0,attempt=0;
 function close(){
  ++version;
  select.removeAttribute('aria-busy');
  note.hidden=true;
 }
 function back(){
  close();select.value='ny';select.focus({preventScroll:true});
 }
 cancel.onclick=back;
 function request(hash){
  if(hash&&!experimentFormat.test(hash)){back();invalid();return}
  const ticket=++version;
  select.value='hk';
  select.setAttribute('aria-busy','true');
  note.hidden=false;
  note.firstChild.textContent='Loading Hong Kong… New York stays active.';
  retry.hidden=true;
  function accept(module){
   if(ticket!==version)return;
   loaded=module;
   const replay=hash?module.parseExperiment(hash):null;
   if(hash&&!replay){back();invalid();return}
   close();
   enter(module,replay);
  }
  if(loaded)return accept(loaded);
  const url=document.getElementById('sceneScript')?.dataset.hk;
  task??=(attempt&&url?import(url+'?retry='+attempt):import('./hong-kong.js')).catch(error=>{
   task=null;
   attempt++;
   throw error;
  });
  task.then(accept,()=>{
   if(ticket!==version)return;
   select.removeAttribute('aria-busy');
   note.firstChild.textContent='Hong Kong could not load. New York stays active.';
   retry.hidden=false;
   retry.onclick=()=>request(hash);
  });
 }
 return {request,close,get pending(){return !note.hidden}};
}
