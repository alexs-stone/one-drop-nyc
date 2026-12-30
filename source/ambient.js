// Synthesized environmental sound only. One optional AudioContext, with no external files.
export function createAmbience(){
 let ctx,bus,shower,water,timer,on=false;
 let state={rain:0,depth:0,motion:true,life:false},count=0,noise;
 function gain(to,n){const g=ctx.createGain();g.gain.value=n;g.connect(to);return g}
 function wind(to,hz,kind){
   const n=ctx.createBufferSource(),filter=ctx.createBiquadFilter();n.buffer=noise;n.loop=true;
   filter.type=kind;filter.frequency.value=hz;filter.Q.value=.46;
   n.connect(filter);filter.connect(to);n.start(0,Math.random()*1.3)
 }
 function drop(f,amp,secs,wet,delay=0){
   const a=ctx.currentTime+delay,env=gain(bus,0),n=ctx.createBufferSource(),filter=ctx.createBiquadFilter();
   n.buffer=noise;filter.type='bandpass';filter.frequency.setValueAtTime(f,a);filter.frequency.exponentialRampToValueAtTime(Math.max(90,f*.27),a+secs);
   filter.Q.value=wet?1.45:.62;n.connect(filter);filter.connect(env);
   env.gain.setValueAtTime(0,a);env.gain.linearRampToValueAtTime(amp,a+.013);env.gain.exponentialRampToValueAtTime(.0001,a+secs);
   n.start(a,Math.random()*1.1);n.stop(a+secs+.03);
   if(wet){
    const o=ctx.createOscillator(),g=gain(bus,.0001);
    o.frequency.setValueAtTime(f*.45,a);o.frequency.exponentialRampToValueAtTime(f*.83,a+.071);
    g.gain.setValueAtTime(.0001,a);g.gain.linearRampToValueAtTime(.041*amp,a+.009);g.gain.exponentialRampToValueAtTime(.0001,a+.092);
    o.connect(g);o.start(a);o.stop(a+.11)
   }
 }
 function pulse(){
  if(!on||!ctx||ctx.state!=='running'||document.hidden||!state.motion)return;
  const {rain,depth,life}=state;
  if(rain>.01&&Math.random()<rain*.75)drop(2400+Math.random()*1700,.038,.08,true);
  if(!life)return;
  if(count%4===0&&depth<.24)drop(340+Math.random()*92,.172,.127,false);
  if(depth>.022&&count%3===0){
    drop(869+Math.random()*356,.125,.189,true);
    drop(1462+Math.random()*479,.058,.116,true,.053)
  }
  if(depth>=.42&&Math.random()<.055)drop(1980+Math.random()*630,.064,.098,true);
  count++
 }
 function update(s){
   state=s;if(!ctx)return;
   const now=ctx.currentTime;
   shower.gain.setTargetAtTime(.157*state.rain,now,.12);
   water.gain.setTargetAtTime(.19*Math.min(1,state.depth*2.32),now,.15);
   bus.gain.setTargetAtTime(on&&!document.hidden?.41:0,now,.04);
 }
 function visibility(){
   if(!ctx)return;
   if(document.hidden)ctx.suspend().catch(()=>{});
   else if(on)ctx.resume().catch(()=>{});
   update(state)
 }
 function toggle(){
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio)return false;
  if(!ctx){
    ctx=new Audio();noise=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);
    const buf=noise.getChannelData(0);
    for(let i=0;i<buf.length;i++)buf[i]=Math.random()*2-1;
    const limiter=ctx.createDynamicsCompressor();limiter.connect(ctx.destination);
    bus=gain(limiter,0);shower=gain(bus,0);water=gain(bus,0);wind(shower,4600,'lowpass');wind(water,611,'lowpass');
    document.addEventListener('visibilitychange',visibility);
  }
  on=!on;
  if(on){ctx.resume().catch(()=>{});timer=setInterval(pulse,114)}
  else {clearInterval(timer);setTimeout(()=>{if(!on&&ctx)ctx.suspend().catch(()=>{})},241)}
  update(state);return on;
 }
 return {toggle,update,dispose(){clearInterval(timer);document.removeEventListener('visibilitychange',visibility);ctx?.close();ctx=null}}
}
