// Simulated input only. Intercept every network request and keep exports in memory.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
 try{
  const p=await b.newPage({viewport:{width:360,height:800},acceptDownloads:true});
  const url='https://trial.example/trial',errors=[],requests=[];
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(6000);
  await p.context().route('**/*',r=>{
   if(r.request().url().startsWith('file:'))return r.continue();
   if(r.request().url()===url)return r.fulfill({path:'dist/lab/trial.html',contentType:'text/html'});
   requests.push(r.request().url());return r.abort();
  });
  await p.goto(url);await p.click('#begin');assert(await p.isVisible('#intro'));
  const fill=async (group,values)=>{for(const [i,v] of values.entries())await p.check('input[name="'+group+i+'"][value="'+v+'"]')};
  await fill('before',[0,0,2]);await p.check('#consent');await p.click('#begin');
  assert(await p.isVisible('#tasks'));assert.equal(await p.getAttribute('#launch','href'),'/?trial=1');
  await p.evaluate(()=>document.querySelector('#launch').addEventListener('click',e=>e.preventDefault()));
  await p.click('#launch');await p.click('#finish');
  await fill('after',[1,0,1]);await fill('tasks',[0,1,2]);
  const [download]=await Promise.all([p.waitForEvent('download'),p.click('#save')]);
  const stream=await download.createReadStream(),chunks=[];for await(const part of stream)chunks.push(part);
  const data=JSON.parse(Buffer.concat(chunks));await download.delete();
  assert.deepEqual(Object.keys(data),['version','code','elapsed','before','after','tasks']);
  assert.equal(data.version,2);assert(Number.isFinite(data.elapsed));
  await p.goto(pathToFileURL(path.resolve('trial/analyze.html')).href);
  assert.match(await p.innerText('#report'),/尚未/);
  const old={version:1,observer:'P01',tasks:[{status:'完成'},{status:''},{status:'需提示'}],ratings:{single:Array(12).fill({score:'错误'}),multi:Array(12).fill({score:'正确'})}};
  const files=[data,data,old,{...data,elapsed:-1},{version:0}].map((v,i)=>({name:'fixture-'+i+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(v))}));
  await p.setInputFiles('#files',files);
  await p.waitForFunction(()=>document.getElementById('status').textContent.includes('新增 2 份，重复 1 份，无效 2 份'));
  const results=await p.locator('tbody').allInnerTexts();
  assert.match(results[1],/采样与传播时间\s+0\s+1\s+1\s+0/);
  assert.match(results[1],/机场与街角降雨\s+1\s+1\s+0\s+0/);
  assert.match(results[3],/多站\s+12\s+0/);
  await p.click('#clear');assert.match(await p.innerText('#report'),/尚未/);
  assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
  console.log('PASS consent, anonymous export, paired outcomes, v1 separation, duplicate/invalid exclusion, no outgoing data. Synthetic only.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
