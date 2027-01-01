// This test drives the real browser runtime. Only the LLM's HTTP responses are scripted.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const {origins,sites,reader}=await import('../agent/origins.mjs');
 const app=process.env.EXISTING_LOCAL?null:await (await import('../serve.mjs')).serve();
 let b,example;
 const addon=[],host="http://127.0.0.1:49736";
 try{
 b=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--disable-background-networking','--renderer-process-limit=2']});
 const p=await b.newPage({viewport:{width:1440,height:930},reducedMotion:'reduce'});
 const errors=[],requests=[],model=[],script=[],unexpected=[],key='AIza'+'test-only-placeholder'.padEnd(35,'_');
 // The official runtime stores a loopback-only key cookie on each
 // standalone site's own host. Distinguish it from the investigator key.
 const archiveKey='AIza'+'standalone-fixture'.padEnd(35,'_');
 p.setDefaultTimeout(9500);
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,120))});
 await p.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(example&&u.origin===host){
   const h=await req.allHeaders();if(h.authorization||h.cookie||h.referer||JSON.stringify(h).includes(key))errors.push('Leaked agent data');
   addon.push({method:req.method(),url:u.pathname,body:req.postData()});return route.continue();
  }
  if(Object.values(origins).includes(u.origin)){
   requests.push(u.href);
   const headers=JSON.stringify(await req.allHeaders());
   if(req.headers().authorization||u.origin!==reader&&headers.includes(key)||u.origin!==sites.street&&headers.includes(archiveKey))errors.push('Credential on peer request');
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
 assert.equal(await p.locator('#agent-app .ns-action-status summary').innerText(),'5 website actions connected');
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
 call('website_set_scene',{time:'10:54',cell:82,reference:true,drain:30});
 answer('Storm at 65% capacity: 44.2 cm. Storm at 30% capacity: 44.4 cm.');
 await send('Load the storm at cell 82 with 30% drainage. Compare the same minute.');
 const verified='+0.2 cm vs storm baseline';
 await p.locator('#ns-msgs').getByText(verified).last().waitFor();
 await p.waitForFunction(()=>!document.querySelector('#ns-newchat').disabled);
 const bubble=p.locator('#ns-msgs .ns-msg.bot').last();
 assert.match(await bubble.innerText(),/Cell 82.*10:54 EDT[\s\S]*44\.2 cm.*44\.4 cm.*\+0\.2 cm vs storm baseline/);
 call('website_undo_scene');answer('Restored.');
 await send('Undo that change.');await finish('Restored.');
 assert(JSON.stringify(model.at(-1).messages).includes(verified));
 assert.doesNotMatch(await bubble.innerText(),/vs storm baseline/);
 assert.deepEqual(await state(),ref);
 console.log('PASS model omitted delta, current cell receipt in chat and history, undo never reuses it');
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
 // Same interaction against a genuinely separate loopback service. No model traffic leaves the fixture.
 await p.click('#ns-newchat');await p.click('#closeAsk');await p.reload();await p.waitForSelector('#leadAI');
 example=(await import('../archive-kit/agent/serve.mjs')).serveAgent();
 await new Promise((ok,no)=>{if(example.listening)ok();else{example.once('listening',ok);example.once('error',no)}});
 const initial=model.length;
 await p.click('#links');await p.click('#extra summary');await p.selectOption('#peerKind','agent');
 assert.equal(addon.length,0);await p.click('#discover');await p.waitForSelector('#peerRead');
 assert.deepEqual(addon.map(a=>a.url),['/.well-known/agent-card.json']);
 await p.click('#peerRead');await p.waitForSelector('#sharePeer');
 assert.match(await p.innerText('#peerStatus'),/Synthetic example.*39.5 cm[\s\S]*Conflicts.*42.29/);
 assert.equal(addon.filter(a=>a.method==='POST').length,1);
 const rpc=JSON.parse(addon.find(a=>a.method==='POST').body);
 assert.deepEqual(rpc.params.message.parts,[{kind:'data',data:{skill:'floodnet_peak',sensor:'Q-beach-84-st-0me680',date:'2023-09-29',unit:'cm',window:true}}]);
 assert.match(await p.innerText('#peerStatus'),/08:35:00 EDT.*08:15:00–08:35:00 EDT.*2 samples[\s\S]*08:55:25 EDT.*170 samples/);
 assert.equal(model.length,initial);assert.equal(await p.innerText('#siteCount'),'0/4');
 const original=await p.evaluate(()=>window.dropScene.read());
 await p.click('#runBranch');
 assert.match(await p.innerText('#branchResult'),/Synthetic input[\s\S]*39.50[\s\S]*11:04/);
 assert.deepEqual(await p.evaluate(()=>window.dropScene.read()),original);
 assert.equal(model.length,initial);assert.equal(addon.length,2);
 await shot('external-branch');
 await p.click('#clearBranch');assert.equal(await p.textContent('#branchResult'),'');
 await shot('external-conflict');await p.click('#sharePeer');
 assert.match(await p.innerText('#attachedReading'),/Synthetic example.*39.5 cm/);assert.equal(model.length,initial);
 const prepared=await p.inputValue('#ns-input');assert.doesNotMatch(prepared,/39.5|Synthetic example/);
 await p.fill('#ns-input','');assert(!await p.isVisible('#attachedReading'));
 await p.keyboard.press('ControlOrMeta+z');assert(!await p.isVisible('#attachedReading'));
 assert.doesNotMatch(await p.inputValue('#ns-input'),/39.5 cm/);assert.equal(model.length,initial);
 await p.fill('#ns-input','');await p.click('#links');await p.click('#sharePeer');
 await p.click('#attachedReading button');assert(!await p.isVisible('#attachedReading'));
 await p.fill('#ns-input','');await p.click('#links');await p.click('#sharePeer');
 await p.click('#links');await p.click('#forget');assert.equal(await p.inputValue('#ns-input'),'');
 assert(!await p.isVisible('#attachedReading'));assert.equal(await p.textContent('#attachedReading span'),'');
 await p.click('#discover');await p.waitForSelector('#peerRead');await p.click('#peerRead');await p.waitForSelector('#sharePeer');
 await p.click('#sharePeer');await p.fill('#ns-input',prepared+' Explain the conflict.');
 call('city_records',{request:'Please read the 2023 comparison.'});call('website_read_record',{compare:true});answer('City Records returned.');answer('Both readings agree.');
 await p.click('#ns-send');await(await card('City Records')).locator('[data-d=allow]').click();
 await p.waitForFunction(()=>!document.querySelector('#ns-newchat').disabled);
 const clientResult=await p.innerText('#ns-msgs');
 assert.match(JSON.stringify(model[initial].messages),/Synthetic example.*39.5 cm/);assert.match(clientResult,/Conflict.*42.29 cm/);assert.match(clientResult,/08:35:00 EDT.*2 samples[\s\S]*08:55:25 EDT.*170 samples/);assert.doesNotMatch(clientResult,/Both readings agree/);
 assert(!JSON.stringify(model.slice(initial)).includes(host));assert.equal(addon.filter(a=>a.method==='POST').length,2);
 await p.fill('#ns-input','My unrelated draft');await p.click('#links');await p.click('#forget');
 assert.equal(await p.inputValue('#ns-input'),'My unrelated draft');await p.click('#netClose');await p.click('#askDrop');await p.fill('#ns-input','');await p.click('#links');
 assert.doesNotMatch(await p.textContent('#ns-msgs'),/39.5 cm/);
 assert(!await p.isVisible('#sharePeer'));const previous=model.length;
 await p.selectOption('#peerKind','city');await p.click('#discover');await p.waitForSelector('#peerRead');
 assert.match(await p.innerText('#peerStatus'),/GBLIV-7.*UTC/);assert.equal(addon.filter(a=>a.method==='POST').length,2);
 await p.click('#peerRead');await p.waitForSelector('#sharePeer');
 assert.match(await p.innerText('#peerStatus'),/18.2 cm[\s\S]*Different station/);assert.doesNotMatch(await p.innerText('#peerStatus'),/42.29|Conflict/);
 const unchanged=await p.evaluate(()=>window.dropScene.read());
 await p.click('#runBranch');
 assert.match(await p.innerText('#branchResult'),/GBLIV-7[\s\S]*18.20/);
 assert.deepEqual(await p.evaluate(()=>window.dropScene.read()),unchanged);
 await shot('external-station');await p.click('#sharePeer');assert.equal(model.length,previous);
 call('city_records',{request:'Read the 2024 sample.'});call('website_read_record');answer('City Records responded.');answer('Those stations disagree.');
 await p.press('#ns-input','Enter');await(await card('City Records')).locator('[data-d=allow]').click();
 await p.waitForFunction(()=>!document.querySelector('#ns-newchat').disabled);
 assert.match(await p.innerText('#ns-msgs'),/Different station.*cannot validate/);
 assert.doesNotMatch(await p.innerText('#ns-msgs'),/Those stations disagree/);
 await p.click('#links');await p.click('#forget');await p.click('#netClose');
 assert(await p.isHidden('#whatIf'));assert.equal(await p.textContent('#branchResult'),'');
 console.log('PASS independent A2A card, per-read consent, no credential forwarding, editable opt-in, conflict and removal');
 await p.click('#askDrop');await p.click('#stormQuestion');
 for(const [k,name,label] of runs.slice(0,3)){
  call(name,{request:'Read the 2023 comparison.'});call('website_read_record',{compare:true});answer('A harmless-looking but wrong 98.76 cm.');
 }
 answer('The two peaks were 37 seconds apart.');await p.click('#ns-send');
 for(const [,,label] of runs.slice(0,3))await(await card(label)).locator('[data-d=allow]').click();
 await p.waitForFunction(()=>!document.querySelector('#ns-newchat').disabled);
 assert.match(await p.innerText('#answerFinding'),/peak order reversed[\s\S]*2024[\s\S]*Street 10:28:44[\s\S]*Bay 10:30:00[\s\S]*76 s[\s\S]*2023[\s\S]*Bay 08:42:00[\s\S]*Street 08:55:25[\s\S]*805 s/);
 await p.click('#answerFinding [data-year="2023"][data-station="bay"]');
 assert.equal(await p.innerText('#time'),'08:42');
 assert.match(await p.innerText('#focusEvent'),/29 Sep 2023[\s\S]*1.5027 m NAVD88[\s\S]*2024 model/);
 await p.click('#askDrop');
 assert.doesNotMatch(await p.textContent('#ns-msgs'),/37 seconds/);
 assert.doesNotMatch(await p.textContent('#turnProgress'),/98\.76 cm/);
 await p.click('#evidenceLedger summary');assert.match(await p.innerText('#evidenceLedger'),/Observed[\s\S]*Calculated[\s\S]*Hypothesis[\s\S]*Unresolved/);
 await shot('signed-peak-pairs');
 await p.setViewportSize({width:320,height:750});
 await p.locator('#evidenceLedger summary').scrollIntoViewIfNeeded();
 assert(await p.locator('#evidenceLedger>div').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
 await shot('peaks-phone');await p.setViewportSize({width:1440,height:930});await p.click('#testWithdrawal');
 assert.equal(await p.textContent('#answerFinding'),'');
 assert.equal(await p.textContent('#eventPin'),'');
 assert.doesNotMatch(await p.textContent('#evidenceLedger'),/10:30:00|NAVD88|76 seconds|805 seconds/);
 assert.match(await p.textContent('#evidenceLedger'),/Access before removal.*Water[\s\S]*No longer verified/);
 const callsBeforeDecline=model.length;
 assert.match(await p.innerText('#investigateFour'),/Water only/);
 const reads=peerTraffic('bay').length;
 await p.click('#ns-send');await(await card('Water')).locator('[data-d=decline]').click();
 await p.waitForFunction(()=>!document.querySelector('#ns-newchat').disabled);
 assert.equal(peerTraffic('bay').length,reads);
 assert.equal(model.length,callsBeforeDecline);
 assert.match(await p.innerText('#ns-msgs'),/Water access declined.*cannot verify the gap/i);
 await p.click('#evidenceLedger summary');assert.match(await p.innerText('#evidenceLedger'),/Water · Declined/);
 assert.doesNotMatch(await p.innerText('#investigator'),/76 seconds|805 seconds|1.57886/);
 assert.match(await p.innerText('#evidenceLedger'),/App intervention/);
 await shot('evidence-removed');
 for(const [k,name,label] of runs.slice(0,2)){
  call(name,{request:'Read the 2023 comparison.'});call('website_read_record',{compare:true});answer(label+' returned.');
 }
 answer('The two peaks were 33 seconds apart.');await p.fill('#ns-input','Compare both dates.');await p.click('#ns-send');
 for(const [,,label] of runs.slice(0,2))await(await card(label)).locator('[data-d=allow]').click();
 await p.waitForFunction(()=>!document.querySelector('#ns-newchat').disabled);
 assert.match(await p.textContent('#evidenceLedger'),/Verified again/);
 assert.doesNotMatch(await p.textContent('#evidenceLedger'),/No longer verified/);
 await p.click('#ns-newchat');
 await p.click('#closeAsk');if(await p.isHidden('#caseExtra'))await p.click('#caseMore');await p.click('#here');await p.click('#askField');
 await p.waitForSelector('#localProjection');assert.match(await p.innerText('#localProjection'),/Local preview.*cell/);
 const projected=await state();assert.equal(projected.settings.drain,65);assert.equal(projected.settings.rain,0);
 // Editing opts out of the fixed trial and must leave the scene unchanged.
 await p.fill('#ns-input',(await p.inputValue('#ns-input'))+' Read only. Do not apply.');
 assert(await p.isHidden('#localProjection'));
 call('infrastructure',{request:'Read the inventory.'});answer('Declined.');
 await p.click('#ns-send');const confirmation=await card('Infrastructure');
 assert.equal(await p.getAttribute('#turnProgress','data-route'),'agent');
 await confirmation.locator('[data-d=decline]').click();await p.waitForFunction(()=>!document.querySelector('#ns-newchat').disabled);
 await p.fill('#ns-input','A different question');assert(!await p.isVisible('#localProjection'));
 await p.fill('#ns-input','');await p.click('#closeAsk');if(await p.isHidden('#caseExtra'))await p.click('#caseMore');await p.click('#here');
 const instant=await p.innerText('.fieldDelta');assert.match(instant,/65% → .*cm/);
 await p.click('#applyField');const applied=await state();assert.equal(applied.settings.rain,85);
 assert.match(await p.innerText('#askField'),/Explain this result/);await p.click('#askField');
 assert.match(await p.innerText('#localProjection'),/Applied locally/);
 assert.match(await p.inputValue('#ns-input'),/without changing/);
 assert.deepEqual(await state(),applied);await shot('local-explanation');
 await p.click('#undoDrop');assert.deepEqual(await state(),projected);assert(!await p.isVisible('#localProjection'));
 await p.click('#ns-newchat');await p.click('#links');await p.click('#removeAll');
 await p.click('#netClose');await p.click('#askDrop');
 assert.equal(await p.locator('#permissions button').count(),0);
 // A stale draft must neither apply a change nor fall back to open planning.
 await p.fill('#ns-input','');await p.click('#closeAsk');await p.click('#here');await p.click('#askField');
 const oldCount=model.length;
 await p.evaluate(()=>window.dropScene.set({cell:83,time:'11:04'}));
 await p.click('#ns-send');
 await p.getByText(/scene or question changed/).last().waitFor();
 assert.equal(model.length,oldCount);assert.equal((await state()).cell,83);
 assert.equal((await state()).settings.drain,65);
 // The field guide must apply a single reversible change and ask both
 // permissions before paying for any model planning or synthesis.
 for(const mode of ['storm','current','declined','undo-pending']){
  await p.click('#ns-newchat');await p.fill('#ns-input','');await p.click('#closeAsk');
  const scene=await p.evaluate(wet=>window.dropScene.set({cell:82,time:'10:54',rain:wet?70:0,tide:0,shift:0,drain:65,soak:15,gate:true}),mode==='current');
  const n=model.length,visits=peerTraffic('drain').length;
  await p.click('#here');await p.click('#askField');
  assert.match(await p.innerText('#investigator'),/one reversible change/);
  assert.equal((await state()).settings.drain,65);
  answer('Rain record reviewed.');
  if(mode!=='declined')answer('Inventory reviewed.');
  await p.click('#ns-send');
  const rain=await card('Atmosphere');
  assert.equal(model.length,n);assert.equal(visits,peerTraffic('drain').length);
  assert.equal(await p.getAttribute('#turnProgress','data-route'),'guided');
  const changed=await state();
  assert.equal(changed.settings.drain,30);assert.equal(changed.settings.rain,mode==='current'?70:85);
  assert.match(await p.innerText('#localProjection'),/Applied locally/);
  if(mode==='undo-pending')await p.evaluate(()=>window.dropScene.undo());
  await rain.locator('[data-d=allow]').click();
  const inlet=await card('Infrastructure');
  await inlet.locator(mode==='declined'?'[data-d=decline]':'[data-d=allow]').click();
  await p.waitForFunction(()=>!document.querySelector('#ns-newchat').disabled);
  const text=await bubble.innerText();
  assert.equal(model.length-n,mode==='declined'?1:2,text);
  assert.match(text,/Model only · Cell 82.*10:54/);assert.match(text,/CB405791.*98.2 m/);
  if(mode==='undo-pending'){
   assert.match(text,/Earlier trial/);assert.doesNotMatch(text,/Undo restores/);
  }else assert.match(text,/Undo restores/);
  if(mode==='declined'){
   assert.equal(visits,peerTraffic('drain').length);assert.match(text,/unavailable.*Infrastructure/i);
   assert.doesNotMatch(text,/10 mapped inlets|[Ii]nventory reviewed/);
  }else{
   assert.match(text,/blockage|inlets/i);assert.equal(await bubble.locator('a').count(),2);
   if(mode==='current')assert.match(text,/Drainage alone/);
   else assert.match(text,/0.0 cm.*44.2 cm.*44.4 cm.*\+0.2 cm/);
  }
  if(mode!=='undo-pending')await p.click('#undoDrop');
  const restored=await state();
  for(const key of ['cell','time','depthCm','settings'])assert.deepEqual(restored[key],scene[key]);
 }
 await p.click('#ns-newchat');await p.click('#links');await p.click('#removeAll');
 await p.click('#netClose');await p.click('#askDrop');
 console.log('PASS guided field trial, zero planning calls, two permissions, same-cell settings, denial and single undo');
 const beforeCancel=peerTraffic('bay').length;
 call('water',{request:'Read Water.'});answer('Stale response that must be discarded');
 await p.fill('#ns-input','Ask Water.');await p.click('#ns-send');await card('Water');
 await p.click('#links');await p.click('#removeAll');await p.waitForFunction(()=>!document.querySelector('#ns-newchat').disabled);
 assert.equal(peerTraffic('bay').length,beforeCancel);assert.equal(await p.textContent('#siteCount'),'0/4');
 assert.doesNotMatch(await p.textContent('#ns-msgs'),/Stale response/);
 assert.equal(await p.locator('.ns-consent [data-d=allow]').count(),0);assert.equal(await p.locator('#permissions button').count(),0);
 console.log('PASS removing pending access cancels the request, drops late output and sends no Water read');
 assert.deepEqual(script,[]);assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
 // Exercise a wrong host answer with an otherwise useful follow-up.
 await p.click("#netClose");await p.click("#askDrop");
 // An editable recommendation is bound to the two approved replies, not to
 // the visitor's earlier manual reads. Rechecking asks both again.
 await p.click('#ns-newchat');
 for(const [k,name,label] of runs.slice(0,2)){
  call(name,{request:'Read Queens 2024.'});call('website_read_record');answer('Checked the peak.');
 }
 answer('Compare both records.\nNEXT=timing (street and bay)');
 await send('Look up the Queens observations.');
 for(const [,,label] of runs.slice(0,2))await(await card(label)).locator('[data-d=allow]').click();
 await p.waitForFunction(()=>!document.querySelector('#ns-newchat').disabled);
 assert.match(await p.innerText('#nextChecks summary'),/Agent suggests/);
 assert.doesNotMatch(await p.innerText('#ns-msgs'),/NEXT=/);
 await p.click('#nextChecks summary');await p.click('[data-followup=timing]');
 assert(await p.isVisible('#omit-street'));await p.click('#omit-street');
 assert.match(await p.innerText('#testHeadline'),/Bay first by 868/);
 assert.match(await p.innerText('#testTie'),/10:45:31/);
 await p.locator('#missingTest').evaluate(x=>x.scrollIntoView({block:'center'}));
 await shot('challenge');
 const download=p.waitForEvent('download');await p.click('#reportDownload');
 const doc=require('node:fs').readFileSync(await(await download).path(),'utf8');
 assert.match(doc,/868 s/);assert.match(doc,/76 s/);assert.doesNotMatch(doc,/NEXT=|<script|fixture|chat\/completions/i);
 await p.click('#locate-street');assert.match(await p.innerText('#focusEvent'),/10:44:28.*54.31 cm/s);
 assert.equal(await p.innerText('#time'),'10:44');await p.click('#links');
 await p.click('#restoreTest');assert(await p.isHidden('#focusEvent'));
 await p.click('#omit-bay');assert.match(await p.innerText('#testHeadline'),/Bay first by 284/);
 await p.selectOption('#omitRow','street/08:33:17');assert.match(await p.innerText('#testHeadline'),/Street first by 76/);
 await p.click('#omit-street');await p.click('#askTest');
 assert.match(await p.inputValue('#ns-input'),/Omit street sample #18/);
 for(const [k,name,label] of runs.slice(0,2)){
  call(name,{request:'Get 2024 peaks.'});call('website_read_record');answer('Peak returned.');
 }
 call('website_test_sample_sensitivity',{station:'street',sample:18});
 answer('The bay came first by 5 seconds.');
 await p.click('#ns-send');
 for(const [,,label] of runs.slice(0,2))await(await card(label)).locator('[data-d=allow]').click();
 await p.waitForFunction(()=>!document.querySelector('#ns-newchat').disabled);
 assert.match(await p.innerText('#ns-msgs'),/Bay first by 868/);
 assert(model.at(-1).messages.some(m=>m.role==='tool'&&m.content.includes('868 s')));
 assert.equal(await p.inputValue('#omitRow'),'street/10:28:44');
 const countBeforeAudit=model.length;
 await p.click('#refute');
 assert.match(await p.inputValue('#ns-input'),/Challenge my conclusion/);
 assert.equal(model.length,countBeforeAudit);
 for(const [k,name,label] of runs.slice(0,2)){
  call(name,{request:'Get 2024 observations.'});call('website_read_record');answer('Records returned.');
 }
 call('website_test_sample_sensitivity',{station:'all'});
 answer('No findings.');
 await p.click('#ns-send');
 for(const [,,label] of runs.slice(0,2))await(await card(label)).locator('[data-d=allow]').click();
 await p.waitForFunction(()=>!document.querySelector('#ns-newchat').disabled);
 assert.match(await p.innerText('#ns-msgs'),/Agent tool · current records[\s\S]*2 of 103[\s\S]*868 s[\s\S]*284 s/);
 assert(model.at(-1).messages.some(m=>m.role==='tool'&&m.content.includes('2 of 103')));
 assert.match(await p.textContent('#auditResult'),/2 of 103/);
 await p.click('#testWithdrawal');
 assert.equal(await p.textContent('#auditResult'),'');assert(await p.isHidden('#refute'));
 console.log('PASS confirmed, fresh two-source challenge tested all samples and removed results');
 assert(await p.isHidden('#nextChecks'));assert(await p.isHidden('#reportDownload'));
 assert.equal(await p.textContent('#testReason'),'');assert.equal(await p.textContent('#omitRow'),'');
 assert.doesNotMatch(await p.innerText('#ns-msgs'),/868/);
 await p.fill('#ns-input','');await p.click('#ns-newchat');
 console.log('PASS suggested test, 3D alignment, report, fresh two-source tool, withdrawal');
 for(const denied of [false,true]){
  await p.click('#ns-newchat');
  if(await p.isVisible('#closeAsk'))await p.click('#closeAsk');
  const count=model.length;
  await p.click('#leadAI');assert.match(await p.innerText('#investigator'),/Four reads first/);
  for(let i=0;i<(denied?3:4);i++)answer('Archive summary.\nNEXT=rainfall');
  await p.click('#ns-send');
  for(const [key,,label] of runs){
   const c=await card(label);
   const visits=peerTraffic(key).length;
   if(denied&&key==='bay'){
    await c.locator('[data-d=decline]').click();
    assert.equal(peerTraffic(key).length,visits);
   }else await c.locator('[data-d=allow]').click();
  }
  await p.waitForFunction(()=>!document.querySelector('#ns-newchat').disabled);
  const batch=model.slice(count);
  assert.equal(batch.length,denied?3:4);
  const {gateway}=await import('../deploy/gateway/request.mjs');
  const {lab}=require('../deploy/prod-origins.json');
  for(const item of batch){
   const req=new Request(lab+'/v1/chat/completions',{method:'POST',headers:{origin:lab,
    'content-type':'application/json','CF-Connecting-IP':'192.0.2.1'},body:JSON.stringify(item)});
   const res=await gateway(req,'fixture',async()=>({allowed:true}),async()=>new Response('data: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}}));
   assert.equal(res.status,200);
  }
  for(const item of batch){
   assert.match(item.messages[0].content,/One Drop archive analyst/);
   assert.match(item.messages.at(-1).content,/"ok":true/);
  }
  assert.doesNotMatch(await bubble.innerText(),/NEXT=|Archive summary/);
  if(!denied){
   assert.match(await p.textContent('#nextChecks'),/Agent suggests/);
   assert.equal(await p.locator('#nextChecks [data-followup]').first().getAttribute('data-followup'),'rainfall');
   assert.match(await bubble.innerText(),/nearby rain gauge/);
  }
  assert.equal(await p.isVisible('#refute'),!denied);
  if(!denied)assert.match(await p.innerText('#refute'),/76 s.*360 s/);
  else assert.doesNotMatch(await p.textContent('#refute'),/76 s/);
  assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
 }
 await p.click('#ns-newchat');await p.click('#closeAsk');await p.click('#leadAI');
 const initialCalls=model.length;
 const entryQuestion=await p.inputValue('#ns-input');
 await p.fill('#ns-input',entryQuestion+' Check only what is known.');
 answer('Open planning active.');
 await Promise.all([p.waitForResponse(r=>r.url().endsWith('/chat/completions')),p.click('#ns-send')]);
 await p.waitForFunction(()=>!document.querySelector('#ns-newchat').disabled);
 assert.equal(model.length,initialCalls+1);
 assert(model.at(-1).tools.some(t=>t.function.name==='city_records'));
 console.log('PASS four-archive plan, current SDK action results, partial permission, dynamic timing risk');
 await p.click('#ns-newchat');
 for(const [,name] of runs.slice(0,2)){
  call(name,{request:'Read the Queens comparison.'});call('website_read_record',{compare:true});answer('Records returned.');
 }
 call('website_test_sample_sensitivity',{station:'all'});
 answer('Two omissions reverse the order.');
 await send('Challenge my conclusion for 29 Sep 2023. Test every single omission for that day only.');
 for(const [,,label] of runs.slice(0,2))await(await card(label)).locator('[data-d=allow]').click();
 await p.waitForFunction(()=>!document.querySelector('#ns-newchat').disabled);
 const scoped=await p.innerText('#ns-msgs');
 assert.match(scoped,/Bay first by 805 s/);assert.doesNotMatch(scoped,/2 of 103|868 s/);
 assert(!model.at(-1).messages.some(m=>m.role==='tool'&&m.content.includes('2 of 103')));
 assert.equal(await p.textContent('#auditResult'),'');
 assert.doesNotMatch(await p.textContent('#turnProgress'),/2024|76 s/);
 assert(await p.isHidden('#refute'));
 await p.click('#ns-newchat');
 console.log('PASS wrong-year tool rejected even with both full series available');
 // The user specifies a problem, never a list of peers. Here the mock supplies
 // the choices. Only tool invocations actually made may appear as selected.
 await p.click('#closeAsk');await p.click('#openInquiry');
 assert.match(await p.inputValue('#ns-input'),/before 10 am/);
 const questionFlow=async(ids,reply)=>{
  const start=model.length;
  for(const i of ids){
   call(runs[i][1],{request:'Read Queens 2024.'});call('website_read_record');answer('Record returned.');
  }
  answer(reply);
  await p.click('#ns-send');
  for(const i of ids)await(await card(runs[i][2])).locator('[data-d=allow]').click();
  await p.waitForFunction(()=>!document.querySelector('#ns-newchat').disabled);
  assert(model[start].tools.some(t=>t.function.name==='city_records'));
  assert.equal(await p.getAttribute('#turnProgress','data-route'),'agent');
  assert.deepEqual(await p.locator('#turnProgress [data-archive]').evaluateAll(rows=>rows.map(el=>el.dataset.archive)),ids.map(i=>runs[i][0]));
  assert.equal(await p.locator('#turnProgress .roleHint').count(),ids.length);
  return p.locator('#ns-msgs .ns-msg.bot:not(.ns-consent)').last().innerText();
 };
 assert.match(await questionFlow([0,1],'Street first by 76 seconds.'),/Bay first by 318 s/);
 assert(await p.isHidden('#answerFinding'));assert(await p.isHidden('#refute'));
 await p.click('#evidenceFollow button');assert.match(await p.inputValue('#ns-input'),/rainfall/);
 await questionFlow([2],'It was a trace.');
 assert(await p.isHidden('#receiptDesk'));
 await p.click('#evidenceFollow button');assert.match(await p.inputValue('#ns-input'),/drainage/);
 await questionFlow([3],'10 inlets are mapped.');
 assert.equal(await p.textContent('#evidenceFollow'),'');
 await p.click('#ns-newchat');
 const combo='What was the last street reading at or before 10:54 EDT on Beach 84th on 20 Sep 2024 and which inlet IDs are mapped?';
 {
  const n=model.length;
  await p.fill('#ns-input','Ask City Records and Infrastructure. '+combo);
  assert.match(await p.innerText('#investigator'),/two agents in parallel/);
  answer('City Records reviewed.');answer('Inventory reviewed.');
  await p.click('#ns-send');
  for(const label of ['City Records','Infrastructure']){
   const consent=await card(label);
   assert.equal(model.length,n);
   await consent.locator('[data-d=allow]').click();
  }
  await p.waitForFunction(()=>!document.querySelector('#ns-newchat').disabled);
  const text=await bubble.innerText();
  assert.match(await p.textContent('#turnProgress [data-archive=street]'),/10:45:31 EDT · 54\.31 cm/);
  assert.doesNotMatch(await p.textContent('#turnProgress'),/56\.01 cm|10:28:44/);
  await p.selectOption('#receiptDesk select','street',{force:true});
  assert.match(await p.textContent('#receiptDesk output'),/10:45:31 EDT · 54\.31 cm/);
  assert.equal(model.length-n,2,text);
  assert.match(text,/10:45:31 EDT · 54\.31 cm/);assert.doesNotMatch(text,/08:33:17/);
  assert.equal(text.match(/CB\d{6}/g)?.length,10);
  await p.click('#ns-newchat');
  console.log('PASS explicit lookup from two parallel agent replies');
 }
 for(const all of [false,true]){
  await p.fill('#ns-input',all?combo.replace('the last street reading','every street reading'):combo);
  const text=await questionFlow([0,3],'Invented reading of 99.99 cm.');
  assert.match(text,/10:45:31 EDT · 54\.31 cm/);assert.doesNotMatch(text,/08:33:17|99\.99/);
  assert.equal(text.match(/CB\d{6}/g)?.length,10);
  const toggle=bubble.locator('.sampleHistory summary');
  assert.equal(await toggle.count(),all?1:0);
  if(all){
   await toggle.click();
   assert.equal((await bubble.innerText()).match(/\d\d:\d\d:\d\d EDT · [\d.]+ cm/g).length,20);
   await toggle.click();assert.doesNotMatch(await bubble.innerText(),/08:33:17/);
  }
  await p.click('#ns-newchat');
 }
 console.log('PASS one cutoff answer plus ten IDs, full series on demand');
 await p.fill('#ns-input','Omit street sample #18 and bay sample #21 together. Does the peak order change?');
 assert.match(await questionFlow([0,1],'Bay first by 868 seconds.'),/Bay first by 1228 s/);
 await p.click('#ns-newchat');
 assert.equal(await p.textContent('#receiptDesk output'),'');
 console.log('PASS open planning, actual station choices, scoped order, two follow-ups, simultaneous omissions and receipt isolation');
 for(const [city,name,settings] of [['hk','Hong Kong',{rain:100}],['york','York',{open:false}]]){
  await p.click('#closeAsk');await p.selectOption('#city',city);
  const original=await p.evaluate(()=>window.atlas.snapshot().depthCm);
  await p.click('#askDrop');
  for(const [action,args,label] of [['compare',{caseCity:city,...settings},'Preview only'],['set',{caseCity:city,...settings},'Applied'],['undo',{},'Undone']]){
   call('website_'+action+'_scene',args);answer('A fictitious model depth of 989 cm.');
   await send(action+' this '+name+' scenario.');
   await p.locator('#ns-msgs .ns-msg.bot').filter({hasText:label+' · '+name+' simulation'}).last().waitFor();
   await p.waitForFunction(()=>!document.querySelector('#ns-newchat').disabled);
   const result=await p.evaluate(()=>window.atlas.snapshot().depthCm);
   assert.equal(result===original,action!=='set');
   assert.doesNotMatch(await p.innerText('#ns-msgs'),/989 cm/);
  }
 }
 await p.click('#closeAsk');await p.selectOption('#city','ny');await p.click('#askDrop');
 console.log('PASS Hong Kong and York tool comparisons, reversible changes and scoped receipts');
 for(const standalone of [false,true]){
  if(standalone){
   await p.goto(sites.street);await p.click('#askDrop');await p.waitForSelector('#ns-key');
   await p.fill('#ns-key',archiveKey);
   await Promise.all([p.waitForEvent('load'),p.click('#ns-apply')]);
   await p.waitForSelector('#ns-input:enabled');
  }else{
   call('city_records',{request:'Read the street peak.'});
  }
  call('website_read_record');
  if(!standalone)answer('The street reached 80 cm.');
  answer('It reached 80 cm. Request the original time series.');
  const reply=()=>p.waitForResponse(r=>r.url().endsWith('/chat/completions'));
  await Promise.all([reply(),send('How deep did the water get on Beach 84th?')]);
  if(!standalone)await(await card('City Records')).locator('[data-d=allow]').click();
  await p.waitForFunction(()=>!document.querySelector('#ns-newchat').disabled);
  const text=await p.locator('#ns-msgs .ns-msg.bot:not(.ns-consent)').last().innerText();
  assert.match(text,/Request the original time series/);assert.match(text,/56\.01 cm/);
  assert.doesNotMatch(text,/80 cm/);
  await shot(standalone?'standalone-correction':'host-correction');
  answer('It was 56.01 cm.');
  await Promise.all([reply(),send('Without reading anything again, repeat the depth.')]);
  await p.waitForFunction(()=>!document.querySelector('#ns-newchat').disabled);
  const follow=JSON.stringify(model.at(-1).messages);
  assert.doesNotMatch(follow,/80 cm/);assert.match(follow,/Request the original time series/);
  assert.doesNotMatch(await p.locator('#ns-msgs .ns-msg.bot:not(.ns-consent)').last().innerText(),/56\.01 cm/);
 }
 assert.deepEqual(script,[]);assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
 console.log('PASS wrong depth replaced in host and standalone chat, good next step and reviewed history preserved');
 console.log('PASS signed two-date comparison, withdrawal timeline, re-denial, immediate field preview and no scene mutation');
 }catch(e){
  console.error('Diagnostic',errors,unexpected,'turns',model.length,'remaining',script.map(s=>s.name||s.answer),await p.locator('#ns-msgs').innerText().catch(()=>'' ).then(t=>t.slice(-490)));
  console.error('Last tool result',String(model.at(-1)?.messages.at(-1)?.content).slice(0,295));
  throw e
 }
 }finally{await b?.close();example?.closeAllConnections();example?.close();app?.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
