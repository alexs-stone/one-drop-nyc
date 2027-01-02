import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
import {dirname} from 'node:path';
import {deepStrictEqual} from 'node:assert';
import {packPoints,unpackPoints} from './mesh-codec.mjs';

// Keep the scientific input and Node tools on plain JSON. Only the browser
// build carries the compact surface. Reject any loss before emitting JS.
await build({
 entryPoints:['app.js'],format:'iife',bundle:true,minify:true,outfile:'bundle.js',
 plugins:[{name:'water-grid',setup(builder){
  builder.onLoad({filter:/[/\\]mesh\.json$/},({path})=>{
   const {pts,...mesh}=JSON.parse(readFileSync(path,'utf8'));
   const packed=packPoints(pts);
   deepStrictEqual(unpackPoints(packed),pts);
   return {resolveDir:dirname(path),loader:'js',contents:
    "import {unpackPoints} from './mesh-codec.mjs';export default {..."+JSON.stringify(mesh)+",pts:unpackPoints("+JSON.stringify(packed)+")}"};
  });
 }}]
});
