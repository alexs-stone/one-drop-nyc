// This test drives the real browser runtime. Only the LLM's HTTP responses are scripted.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const {origins,sites,reader}=await import('../agent/origins.mjs');
 const app=process.env.EXISTING_LOCAL?null:await (await import('../serve.mjs')).serve();
 let b;
 try{
 b=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--disable-background-networking','--renderer-process-limit=2']});
 const p=await b.newPage({viewport:{width:1440,height:930},reducedMotion:'reduce'});
 const errors=[],requests=[],model=[],script=[],unexpected=[],key='AIza'+'test-only-placeholder'.padEnd(35,'_');
 p.setDefaultTimeout(9500);
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,120))});
 await p.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(Object.values(origins).includes(u.origin)){
   requests.push(u.href);if(u.origin!==reader&&(req.headers().authorization||JSON.stringify(await req.allHeaders()).includes(key)))errors.push('Credential on peer request');
   return route.continue();
  }
  if(!/^https?:$/.test(u.protocol))return route.continue();
  if(u.origin==='https://generativelanguage.googleapis.com'&&u.pathname==='/v1beta/openai/models'&&req.method()==='GET'){
    return route.fulfill({json:{data:[{id:'models/gemini-3.8-flash'}]},headers:{'access-control-allow-origin':'*'}});
  }
  if(u.origin!=='https://generativelanguage.googleapis.com'||u.pathname!=='/v1beta/openai/chat/completions'){unexpected.push(u.origin+u.pathname);return route.abort()}
  const json=req.postDataJSON();if(json.model!=='models/gemini-3.8-flash')errors.push('Wrong model');model.push(json);const next=script.shift();
  const tools=json.tools?.map(x=>x.function.name)||[];
  if(!next||next.name&&!tools.includes(next.name))errors.push('Unexpected step '+next?.name+' '+tools.join(','));
  const call=next?.name?{tool_calls:[{index:null,id:'turn'+model.length,extra_content:{google:{thought_signature:'fixture-'+model.length}},type:'function',function:{name:next.name,arguments:JSON.stringify(next.args)}}]}:{content:next?.answer||'Unexpected turn'};
  const line=(delta,finish_reason)=>'data: '+JSON.stringify({model:'neuro-san-mock-test-only',choices:[{index:0,delta,finish_reason}]})+'\n\n';
  return route.fulfill({status:200,contentType:'text/event-stream',headers:{'access-control-allow-origin':'*'},body:line(call,null)+line({},next?.name?'tool_calls':'stop')+'data: [DONE]\n\n'});
 });
 const shot=name=>p.screenshot({path:path.join(__dirname,'../screens/'+name+'.png')});
 const call=(name,args={})=>script.push({name,args});
 const answer=text=>script.push({answer:text});
 const send=async text=>{await p.fill('#ns-input',text);await p.click('#ns-send')};
 const finish=async text=>{await p.locator('#ns-msgs').getByText(text,{exact:true}).last().waitFor();await p.waitForFunction(()=>!document.querySelector('#ns-newchat').disabled)};
 const peerTraffic=k=>requests.filter(x=>x.startsWith(sites[k]+'/'));
 const state=()=>p.evaluate(()=>window.dropScene.read());
 try{
 await p.goto(reader);await p.click('#askDrop');await p.waitForSelector('#ns-key');
 assert.equal(await p.locator('#agent-app .ns-action-status summary').innerText(),'4 website actions connected');
 assert.equal(await p.isVisible('#highlights'),false);
 assert(Object.keys(sites).every(k=>!peerTraffic(k).length));
 let ref=await state();assert.equal(ref.time,'10:54');
 await p.click('#localTools summary');await p.fill('#sceneCommand','10:54 rain 85 tide 25 雨峰推迟60分钟 86街 剖面');if(!await p.isVisible('#sceneCommand'))await p.click('#localTools summary');await p.click('#sceneForm button');
 const moved=await state();assert.deepEqual(moved.largest,['86th St']);assert.equal(moved.rows[2].deltaCm,-35.7);
 assert.equal(moved.view,'slice');assert.equal(moved.depthCm,1.3);assert.equal(await p.innerText('#time'),'10:54');
 await shot('scene-command');await p.click('#undoDrop');assert.deepEqual(await state(),ref);
 console.log('PASS local Chinese command, four street changes, cutaway and undo');
 await p.fill('#ns-key',key);
 assert.equal(await p.inputValue('#ns-router'),'https://generativelanguage.googleapis.com/v1beta/openai');
 assert.equal(await p.inputValue('#ns-model'),'models/gemini-3.8-flash');
 await Promise.all([p.waitForEvent('load'),p.click('#ns-apply')]);await p.waitForSelector('#ns-input:enabled');
 await p.click('#jointQuestion');const draft=await p.inputValue('#ns-input');
 for(const name of ['City Records','Water','Atmosphere','Infrastructure'])assert(draft.includes(name));
 assert.equal(model.length,0);assert(!Object.keys(sites).some(k=>peerTraffic(k).length));
 await p.fill('#ns-input','draft to keep');await p.click('#jointQuestion');assert.equal(await p.inputValue('#ns-input'),'draft to keep');
 console.log('PASS investigation shortcut only fills a blank draft, no unsolicited send or consent');
 ref=await state();call('website_read_scene');call('website_compare_scene',{time:'10:54',rain:85,tide:25,shift:60});answer('Read without moving.');
 await send('Compare a later peak without changing the simulation.');await finish('Read without moving.');
 assert.deepEqual(await state(),ref);assert(JSON.stringify(model.at(-1).messages).includes('-35.7'));
 const turns=model.at(-1).messages.flatMap(row=>row.tool_calls||[]);
 assert.deepEqual(turns.map(tool=>tool.extra_content?.google?.thought_signature),['fixture-1','fixture-2']);
 console.log('PASS Gemini profile, Google-only model routing and multi-turn tool metadata (fixtures)');
 call('website_set_scene',{time:'11:05',view:'stack',site:'85th',rain:90,tide:-5,soak:20,drain:55,shift:10,gate:false});answer('Scene updated.');
 await send('Show 85th at 11:05, four layers.');await finish('Scene updated.');
 assert.equal(await p.innerText('#time'),'11:05');assert.equal((await state()).view,'stack');
 assert.equal((await state()).site,'85th');assert.equal(await p.inputValue('#tide'),'-5');assert.equal(await p.isChecked('#gate'),false);
 call('website_undo_scene');answer('Scene restored.');await send('Undo');await finish('Scene restored.');assert.deepEqual(await state(),ref);
 console.log('PASS scripted model through official chat, read, dry run, live 3D write, undo');
 const life=await state();
 const card=async label=>{const item=p.locator('.ns-consent').filter({has:p.locator('[data-d="allow"]')}).last();await item.waitFor();assert((await item.innerText()).includes(label));return item};
 call('water',{request:'Check the bay.'});answer('Water declined.');
 await send('Ask Water.');let c=await card('Water');assert.equal(peerTraffic('bay').length,0);
 await c.locator('[data-d=decline]').click();await finish('The Water archive was unavailable for this question. I cannot verify the bay peak or the gap between the samples.');assert.equal(peerTraffic('bay').length,0);
 assert(JSON.stringify(model.at(-1).messages).includes('declined'));
 console.log('PASS declined access sends zero requests to the archive');
 const runs=[['street','city_records','City Records','56.01'],['bay','water','Water','NAVD88'],['rain','atmosphere','Atmosphere','trace'],['drain','infrastructure','Infrastructure','CB405780']];
 for(const [k,name,label] of runs){call(name,{request:'Read the case at 10:54.'});call('website_read_record',{time:'10:54'});answer(label+' returned.')}
 answer('All records checked.');
 await send('Ask all four archives for the case.');
 for(const [k,,label] of runs){
  const c=await card(label);assert.equal(peerTraffic(k).length,0);
  if(k==='street')await shot('permission');
  await c.locator(k==='bay'?'[data-d=always]':'[data-d=allow]').click();
 }
 await finish('All records checked.');
 for(const [k,,,fact] of runs){
  for(const file of ['agent-manifest.json','links.json','bridge/action-bridge.html','record.json'])assert(peerTraffic(k).some(url=>url.endsWith('/'+file)),file+' not requested at '+k);
  assert(model.some(m=>m.messages.some(row=>row.role==='tool'&&row.content.includes(fact))),fact);
 }
 assert.deepEqual(await state(),life);
 await p.waitForFunction(()=>document.querySelector('#siteCount').textContent==='4/4');
 assert.equal(await p.evaluate(()=>document.querySelector('#turnProgress')?.open),false);
 assert.match(await p.textContent('#finding'),/1 min 16 s/);
 assert.match(await p.textContent('#caseTitle'),/1 min 16 s/);
 assert.match(await p.textContent('#liveSamples'),/52.10 cm at 10:59:12/);await shot('four-agent-reads');
 const priorLinks=await p.locator('#ns-msgs .verifiedSources a').count();
 call('city_records',{request:'Read the street only.'});call('website_read_record',{});answer('Street returned.');
 answer('Street only. [Water]('+sites.bay+'/)');
 await send('Ask only City Records.');await (await card('City Records')).locator('[data-d=allow]').click();
 await p.waitForFunction(()=>!document.querySelector('#ns-newchat').disabled);
 const latest=p.locator('#ns-msgs .bot:not(.ns-consent)').last();
 assert.match(await latest.innerText(),/Street only/);
 assert.deepEqual(await latest.locator('a').evaluateAll(nodes=>nodes.map(n=>n.href)),[sites.street+'/']);
 assert.equal(await p.locator('#ns-msgs .verifiedSources a').count(),priorLinks+1);
 assert.equal(await p.isVisible('#proofStep'),false);
 await p.getByRole('button',{name:'Withdraw Bay'}).click();assert.equal(await p.textContent('#siteCount'),'3/4');
 assert(!/apart/.test(await p.textContent('#finding')));assert(!/NAVD88/.test(await p.textContent('#liveSamples')));assert(!/All records checked/.test(await p.innerText('#ns-msgs')));
 const earlier=peerTraffic('bay').length;
 call('water',{request:'Read the bay again.'});answer('The gap was 76 seconds.');
 await send('Ask the bay again.');c=await card('Water');await c.locator('[data-d=decline]').click();await finish('The Water archive was unavailable for this question. I cannot verify the bay peak or the gap between the samples.');
 assert.equal(earlier,peerTraffic('bay').length);
 assert(!JSON.stringify(model.at(-1).messages).includes('All records checked'));
 assert.deepEqual(script,[]);assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
 console.log('PASS four independent bridge reads, 76-second comparison, withdrawal, history reset, renewed consent, no credentials forwarded');
 await p.click('#closeAsk');await p.setViewportSize({width:390,height:844});await p.click('#askDrop');if(!await p.isVisible('#sceneCommand'))await p.click('#localTools summary');await p.click('#sceneForm button');await shot('mobile');
 assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth&&document.querySelector('#investigator').scrollWidth<=document.querySelector('#investigator').clientWidth+1));
 console.log('PASS phone controls fit');
 answer('A blocked drain definitely caused this flood. Timing alone cannot prove backflow.');
 await send('Can we identify the cause?');
 await p.locator('#ns-msgs .bot').filter({hasText:'A causal claim was withheld'}).last().waitFor();
 assert.doesNotMatch(await p.innerText('#ns-msgs'),/definitely caused|56.01 cm/);
 answer('Depth 0 cm (beforeCm). Use Undo (website_undo_scene).');
 await send('What controls do I use?');await finish('Depth 0 cm. Use Undo.');
 assert.doesNotMatch(JSON.stringify(model.at(-1).messages),/definitely caused/);
 assert(JSON.stringify(model.at(-1).messages).includes('A causal claim was withheld'));
 console.log('PASS contradiction quarantined in UI and history. No previous evidence or internal fields leaked.');
 await p.setViewportSize({width:1440,height:930});
 const n=model.length;
 await p.click('#readAll');await p.waitForFunction(()=>document.querySelector('#siteCount').textContent==='4/4');
 assert.equal(n,model.length);assert.equal(await p.locator('[aria-label="Withdraw Bay"]').count(),0);
 await p.evaluate(()=>{const t=document.querySelector('#seek');t.value='0';t.dispatchEvent(new Event('input',{bubbles:true}))});
 assert.match(await p.textContent('#sceneResult'),/08:30/);
 assert.match(await p.textContent('#liveSamples'),/08:33:17/);
 console.log('PASS local records command does not grant AI permissions, samples follow the manual clock');
 }catch(e){
  console.error('Diagnostic',errors,unexpected,'turns',model.length,'remaining',script.map(s=>s.name||s.answer),await p.locator('#ns-msgs').innerText().catch(()=>'' ).then(t=>t.slice(-490)));
  console.error('Last tool result',String(model.at(-1)?.messages.at(-1)?.content).slice(0,295));
  throw e
 }
 }finally{await b?.close();app?.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
