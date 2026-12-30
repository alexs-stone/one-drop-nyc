import * as T from 'three';

// Cut a small window through scenery only where it would hide the walker.
// Use world coordinates so rotating, zooming and panning preserve the opening.
export function walkingScene(scene,model){
 const subject={value:new T.Vector4(0,0,0,0)};
 for(const mesh of model.items.slice(0,3)){
   const m=mesh.material,compile=m.onBeforeCompile,key=m.customProgramCacheKey();
   m.customProgramCacheKey=()=>key+'-walk';
   m.onBeforeCompile=shader=>{
     compile(shader);
     shader.uniforms.walker=subject;
     shader.fragmentShader='uniform vec4 walker;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
       if(walker.w>0. && odP.z>.30){
         vec3 sight = normalize(vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]));
         vec3 rel=odP-walker.xyz;
         float toward=dot(rel,sight);
         float r=length(rel-toward*sight)/walker.w;
         
         if(toward>.37 && r<.92)discard;
       }
       #include <opaque_fragment>`);
   };
 }
 const trails=new T.Group();scene.add(trails);
 const dot=new T.InstancedMesh(new T.SphereGeometry(.098,8,6),new T.MeshBasicMaterial({color:0xffeeb6}),420);
 dot.frustumCulled=false;trails.add(dot);
 const matrix=new T.Matrix4();
 const beacon=new T.Mesh(new T.RingGeometry(.41,.56,36),new T.MeshBasicMaterial({color:0xffaf4e,side:T.DoubleSide}));
 trails.add(beacon);
 const shadow=new T.Mesh(new T.CircleGeometry(.42,28),new T.MeshBasicMaterial({color:0x183228,transparent:true,depthWrite:false,opacity:.24}));
 shadow.scale.y=.7;scene.add(shadow);
 function hide(){subject.value.w=0;shadow.visible=trails.visible=false}
 hide();
 function update(player,z,ground){
   if(!player)return hide();
   const {x,y,steps,base,waterAt}=player;
   subject.value.set(x,y,base+1.05,z>4.5?0:Math.max(2.13,z-1.24));
   shadow.visible=true;shadow.position.set(x,y,base+.009);
   trails.visible=steps.length>0;
   if(!steps.length)return;
   let n=0,u=x,v=y,remainder=.57;
   for(const [tx,ty] of steps){
     const len=Math.hypot(tx-u,ty-v);
     for(;remainder<len&&n<420;remainder+=.86){
       const a=u+(tx-u)*remainder/len,b=v+(ty-v)*remainder/len;
       matrix.makeTranslation(a,b,Math.max(ground(a,b),waterAt(a,b))+.092);
       dot.setMatrixAt(n++,matrix);
     }
     remainder-=len;u=tx;v=ty;
   }
   dot.count=n;dot.instanceMatrix.needsUpdate=true;
   beacon.position.set(u,v,Math.max(ground(u,v),waterAt(u,v))+.07);
 }
 return {update,hide,trails,shadow};
}
