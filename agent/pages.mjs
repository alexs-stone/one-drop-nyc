import {readFile} from 'node:fs/promises';
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
export async function pages(id,{reader,sites},root='sites'){
 const home=id==='lab';
 const page=await read(home?'One-Drop-Lab.html':'stations/'+id+'.html');
 const record=home?null:JSON.parse(await read(root+'/'+id+'/record.json'));
 const sources=(await Promise.all((home?Object.keys(sites):[id]).map(async k=>{
  const r=JSON.parse(await read(root+'/'+k+'/record.json'));return [r.url,r.comparisonURL,...Object.values(r.cases||{}).map(c=>c.url)];
 }))).flat().filter(Boolean);
 const config={investigatorOrigin:reader,localStations:home?sites:{},archiveSources:sources,recordBibliography:home?[]:sources};
 const init='<script>Object.assign(window,'+JSON.stringify(config).replaceAll('<','\\u003c')+')</script>';
 const embed=home?null:page.replace('@reader@',reader);
 const html=home?page.replace('<!--STATIONS-->',()=>init):embed.replace('</head>',()=>init+'</head>');
 const shell=(await read('agent/assistant.html')).replace('@title@',home?'Investigation':record.name).replace('@tools@',home?await read('agent/commands.html'):'');
 const stylesheet=home?'<style>'+ (await read('agent/assistant.css')).replace(/<\/style/gi,'<\\/style') +'</style>':'<link rel="stylesheet" href="/assistant.css">';
 const index=html.replace('</head>',()=>stylesheet+'</head>')
   .replace(home?'<div class="actions">':'<header>',x=>x+'<button id="askDrop" aria-controls="investigator" aria-expanded="false">Ask AI</button>')
   .replace('</body>',()=>shell+'<script type="module" src="/client.js"></script></body>');
 return {index,embed};
}
