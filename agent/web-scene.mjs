import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {resolve,basename} from 'node:path';
import {deepStrictEqual} from 'node:assert';
import {packPoints,unpackPoints} from '../source/mesh-codec.mjs';
const {build}=createRequire(new URL('../source/package.json',import.meta.url))('esbuild');

const options={bundle:true,format:'esm',target:'es2022',minify:true,metafile:true,write:false};
const isThree=name=>name.includes('node_modules/three/');

function singleOutput(result){
 const outputs=Object.values(result.metafile.outputs);
 if(outputs.length!==1||result.outputFiles.length!==1)throw Error('Expected one browser module');
 return outputs[0];
}

// The URL build has separate renderers. The portable build uses its own entry.
export async function webScene(asset){
 const city=await build({...options,entryPoints:['source/hong-kong.js']});
 if(singleOutput(city).imports.length)throw Error('Hong Kong must be self-contained');
 const hk=asset(city.outputFiles[0].contents);

 const src=resolve('source');
 const meshPath=resolve(src,'mesh.json');
 const {pts,...mesh}=JSON.parse(readFileSync(meshPath,'utf8'));
 const packed=packPoints(pts);
 deepStrictEqual(unpackPoints(packed),pts);
 const renderer=await build({...options,entryPoints:['source/renderers.js'],
  plugins:[{name:'renderer-models',setup(builder){
   builder.onResolve({filter:/^\.\/mesh\.json$/},({importer})=>{
    if(basename(importer)==='weather.js')return {path:'surface',namespace:'geometry'};
   });
   builder.onLoad({filter:/^surface$/,namespace:'geometry'},()=>({loader:'js',resolveDir:src,
    contents:"import mesh from './mesh.json';import {unpackPoints} from './mesh-codec.mjs';export default {...mesh,pts:unpackPoints("+JSON.stringify(packed)+")}"
   }));
   builder.onLoad({filter:/[/\\](district|mesh)\.json$/},({path})=>{
    const field=basename(path,'.json');
    return {loader:'js',contents:"export default document.getElementById('sceneScript')."+field};
   });
  }}]
 });
 const renderOutput=singleOutput(renderer);
 const rendererInputs=Object.keys(renderOutput.inputs);
 if(renderOutput.imports.length||!rendererInputs.some(isThree)||!rendererInputs.includes('geometry:surface'))throw Error('Graphics must be a self-contained lazy module');

 const graphics=asset(renderer.outputFiles[0].contents);
 const page=await build({...options,entryPoints:['source/app.js'],
  plugins:[{name:'inline-map',setup(builder){
   builder.onResolve({filter:/^\.\/hong-kong\.js$/},()=>({path:hk,external:true}));
   builder.onResolve({filter:/^\.\/renderers\.js$/},({kind})=>{
    if(kind==='dynamic-import')return {path:graphics,external:true};
   });
   builder.onResolve({filter:/^\.\/(lab-view|case-view)\.js$/},({importer})=>{
    if(['app.js','atlas.js'].includes(basename(importer)))return {path:resolve(src,'progressive-map.js')};
   });
   // Both views must mutate the same nodes. Only the two shared objects
   // cross this boundary. The dense surface stays in the renderer.
   builder.onLoad({filter:/[/\\](district|mesh)\.json$/},({path})=>{
    const field=basename(path,'.json'),json=path===meshPath?JSON.stringify(mesh):readFileSync(path,'utf8');
    return {loader:'js',contents:"export default document.getElementById('sceneScript')."+field+"="+json};
   });
  }}]
 });
 const initial=singleOutput(page);
 if(initial.imports.some(edge=>edge.kind!=='dynamic-import')||
    ![hk,graphics].every(path=>initial.imports.some(edge=>edge.path===path&&edge.external))||
    Object.keys(initial.inputs).some(isThree))throw Error('Invalid inline map import graph');

 const sources=['source/wts.json','source/wts.mjs','source/case-lab.js','source/observed.mjs'];
 if(!sources.every(name=>Object.hasOwn(city.metafile.inputs,name)&&
    !Object.hasOwn(page.metafile.inputs,name)&&!Object.hasOwn(renderer.metafile.inputs,name))||
    Object.keys(city.metafile.inputs).some(isThree))throw Error('Hong Kong data escaped its lazy entry');

 const inline=page.outputFiles[0].text;
 if(/<\/script|<!--/i.test(inline))throw Error('Unsafe inline module');
 return {inline,graphics,hk};
}
