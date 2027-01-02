import {createRequire} from 'node:module';
import {readFileSync,writeFileSync} from 'node:fs';
import {dirname,resolve,basename} from 'node:path';
import {deepStrictEqual} from 'node:assert';
import {packPoints,unpackPoints} from '../source/mesh-codec.mjs';
const {build}=createRequire(new URL('../source/package.json',import.meta.url))('esbuild');

// Only the URL build has separate renderers. The portable HTML retains its
// single synchronous entry. All web chunks share one model and one Three.
export async function webScene(out,asset){
 // Keep the district self-contained. Splitting its small pure helpers across
 // the two maps would turn one optional fetch into a chain of shared chunks.
 const city=await build({entryPoints:['source/hong-kong.js'],bundle:true,
  format:'esm',target:'es2022',minify:true,write:false,metafile:true});
 const hk=asset(city.outputFiles[0].contents);
 const src=resolve('source');
 const {pts,...mesh}=JSON.parse(readFileSync(src+'/mesh.json','utf8'));
 const packed=packPoints(pts);
 deepStrictEqual(unpackPoints(packed),pts);
 const result=await build({
  entryPoints:['source/app.js'],outdir:out+'assets',entryNames:'model-[hash]',chunkNames:'part-[hash]',
  bundle:true,splitting:true,format:'esm',target:'es2022',minify:true,metafile:true,write:false,
  plugins:[{name:'progressive-map',setup(builder){
   builder.onResolve({filter:/^\.\/hong-kong\.js$/},()=>({path:hk,external:true}));
   builder.onResolve({filter:/^\.\/(lab-view|case-view)\.js$/},({importer})=>{
    if(['app.js','atlas.js'].includes(basename(importer)))return {path:src+'/progressive-map.js'};
   });
   // Only the renderer needs the full surface. Its nodes stay identical
   // by reference to the nodes used by the sliders and the action bridge.
   builder.onResolve({filter:/^\.\/mesh\.json$/},({importer})=>{
    if(basename(importer)==='weather.js')return {path:'surface',namespace:'geometry'};
   });
   builder.onLoad({filter:/^surface$/,namespace:'geometry'},()=>({loader:'js',resolveDir:src,
    contents:"import mesh from './mesh.json';import {unpackPoints} from './mesh-codec.mjs';export default {...mesh,pts:unpackPoints("+JSON.stringify(packed)+")}"
   }));
   builder.onLoad({filter:/[/\\]mesh\.json$/},({path})=>({loader:'json',resolveDir:dirname(path),contents:JSON.stringify(mesh)}));
  }}]
 });
 for(const f of result.outputFiles)writeFileSync(f.path,f.contents);
 const files=result.metafile.outputs,entries=Object.keys(files);
 const root=entries.find(name=>files[name].entryPoint==='source/app.js');
 const graphics=entries.find(name=>files[name].entryPoint==='source/renderers.js');
 if(!root||!graphics||!files[root].imports.some(i=>i.path===hk&&i.kind==='dynamic-import'))throw Error('Missing browser entry');
 const initial=new Set();
 function visit(file){
  if(initial.has(file))return;
  initial.add(file);
  for(const edge of files[file].imports)if(edge.kind!=='dynamic-import')visit(edge.path);
 }
 visit(root);
 const rendererInputs=Object.keys(files[graphics].inputs);
 if(initial.has(graphics)||!rendererInputs.some(n=>n.includes('node_modules/three/'))||
    !rendererInputs.includes('geometry:surface')||
    [...initial].some(f=>Object.keys(files[f].inputs).some(n=>n.includes('node_modules/three/'))))
  throw Error('Graphics must be outside the initial import graph');
 // Neither New York's model nor its 3D path may pull in the Hong Kong bundle.
 const sources=['source/wts.json','source/wts.mjs','source/case-lab.js','source/observed.mjs'];
 if(!sources.every(n=>Object.hasOwn(city.metafile.inputs,n)&&!Object.hasOwn(result.metafile.inputs,n))||
    Object.keys(city.metafile.inputs).some(n=>n.includes('node_modules/three/')))throw Error('Hong Kong data escaped its lazy entry');
 const url=name=>'/assets/'+basename(name);
 return {entry:url(root),initial:[...initial].map(url),graphics:url(graphics),hk};
}
