// Runs in the homepage before the chat module. The temporary field has no
// form, send handler, storage or network access. Only carry text to the SDK.
export function prepareDraft(){
 const by=id=>document.getElementById(id);
 const panel=by('investigator'),button=by('askDrop'),close=by('closeAsk');
 const box=by('earlyComposer'),note=by('draftState');
 const app=by('agent-app'),status=by('assistStatus');
 let field=by('earlyDraft'),city='ny',complete;
 const fields=new Map([[city,field]]),composing=new Map();
 const listeners=new AbortController(),opts={signal:listeners.signal};
 app.inert=true;
 panel.classList.add('preparing');
 function label(){
  by('draftCity').textContent=city==='ny'?'· New York':'· Hong Kong';
 }
 label();
 function toggle(open){
  panel.hidden=!open;
  button.setAttribute('aria-expanded',String(open));
  if(open){
   window.dropScene?.pause();
   if(!by('network')?.hidden)by('netClose')?.click();
   panel.scrollTop=0;
   field.focus({preventScroll:true});
  }else button.focus({preventScroll:true});
 }
 button.onclick=()=>toggle(panel.hidden);
 close.onclick=()=>toggle(false);
 button.addEventListener('click',()=>{
  if(!panel.hidden)field.focus({preventScroll:true});
 },opts);
 addEventListener('keydown',event=>{
  if(event.key==='Escape'&&event.isComposing&&event.target===field){event.stopImmediatePropagation();return}
  if(event.key==='Escape'&&!panel.hidden){
   event.stopImmediatePropagation();toggle(false);
  }
 },{...opts,capture:true});
 by('links')?.addEventListener('click',()=>{if(!panel.hidden)toggle(false)},opts);
 function settle(control,delay=0){
  const token=composing.get(control);
  if(!token)return;
  setTimeout(()=>{
   if(composing.get(control)!==token)return;
   composing.delete(control);
   if(!composing.size)complete?.();
  },delay);
 }
 function bind(control){
  control.addEventListener('keydown',event=>{
   if(event.key==='Enter'&&!event.isComposing)event.preventDefault();
   event.stopPropagation();
  });
  control.addEventListener('compositionstart',()=>composing.set(control,{}));
  // The final input can follow compositionend. A cancelled composition may
  // also end with blur alone, especially when the old field is detached.
  control.addEventListener('compositionend',()=>settle(control));
  control.addEventListener('blur',()=>settle(control,1000));
 }
 bind(field);
 addEventListener('drop:city',event=>{
  if(city===event.detail.city)return;
  city=event.detail.city;
  // Pending IME events must still target the previous city's own node.
  let next=fields.get(city);
  if(!next){
   next=field.cloneNode(false);
   next.value='';
   bind(next);
   fields.set(city,next);
  }
  settle(field,1000);
  field.replaceWith(next);
  field=next;
  label();
 },opts);
 const failure=new MutationObserver(()=>{
  status.hidden=true;
  // A configuration error can be retried in place before the SDK mounts.
  // Never boot a second engine on top of already installed controls.
  if(by('ns-input')||!box.retrySetup){
   note.textContent='Assistant unavailable. Copy your draft before reloading.';
   return;
  }
  note.textContent='Connection failed. Your draft is still here.';
  const retry=by('retryChat');
  retry.hidden=false;
  retry.onclick=()=>{
   retry.hidden=true;
   note.textContent='Reconnecting… Your draft stays on this page.';
   box.retrySetup();
  };
 });
 failure.observe(status,{childList:true});
 box.finish=(input,accept)=>{
  complete=()=>{
   complete=null;
   const focus=document.activeElement===field;
   const start=field.selectionStart,end=field.selectionEnd,direction=field.selectionDirection;
   const drafts=new Map(Array.from(fields,([id,control])=>[id,control.value]));
   failure.disconnect();
   listeners.abort();
   panel.classList.remove('preparing');
   app.inert=false;
   box.remove();
   accept(drafts);
   if(focus&&!panel.hidden){
    input.focus({preventScroll:true});
    input.setSelectionRange(start,end,direction);
    input.scrollIntoView({block:'nearest'});
   }
  };
  if(!composing.size)complete();
 };
}
