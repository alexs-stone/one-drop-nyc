// Standalone Node 22+ publisher. No packages, network access or repository imports.
import {readFile, mkdir, writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const sensor='Q-beach-84-st-0me680',date='2023-09-29';
const validTime=/^2023-09-29T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d-04:00$/;
export function summarize(rows){
 if(!Array.isArray(rows)||!rows.length)throw Error('Supply at least one reading.');
 const times=new Set();
 let peak=0;
 for(const row of rows){
  if(!row||row.sensor!==sensor||typeof row.at!=='string'||!validTime.test(row.at)||
     !Number.isFinite(row.cm)||row.cm<0||row.cm>1000)throw Error('Expected Beach 84th readings on 29 Sep 2023 EDT in centimetres.');
  if(times.has(row.at))throw Error('Duplicate timestamp. Resolve it before publishing.');
  times.add(row.at);
  peak=Math.max(peak,row.cm);
 }
 return {sensor,date,unit:'cm',peak};
}
export async function generate(input,folder){
 const result=summarize(JSON.parse(await readFile(input,'utf8')));
 await mkdir(folder); // A fresh output directory is required. Do not overwrite archives.
 await mkdir(join(folder,'.well-known'));
 const save=(path,object)=>writeFile(join(folder,path),JSON.stringify(object)+'\n',{flag:'wx'});
 await save('.well-known/one-drop.json',{format:'one-drop/1',path:'/comparison.json'});
 await save('comparison.json',result);
 return result;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv.length!==4)throw Error('Usage: node generate.mjs readings.json new-directory');
 const result=await generate(process.argv[2],process.argv[3]);
 console.log('Exported sample maximum',result.peak,'cm. Verify that the full day is covered before publishing.');
}
