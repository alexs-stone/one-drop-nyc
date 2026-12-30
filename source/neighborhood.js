import * as T from 'three';
import {part,v,rng,ball,brick,rod,tube,hoop,batchPart,shape,mat,sticker} from './forms.js';
const {sin,cos,PI}=Math;
const chalk='#faf1dc',slate='#35515b',glass='#43636f',iron='#234547',clay='#b95c3b',honey='#db9653';
export function streetSet(scene){
 const fixed=part(scene),r=rng(3661);
 const b=(...p)=>brick(fixed,...p),sphere=(...p)=>ball(fixed,...p),post=(...p)=>rod(fixed,...p);
 const road=b('#717b81',0,-3.3,-.14,27,8,.285);
 b('#7e955f',0,5,-.095,28,5.4,.38);
 b('#ada791',0,1.41,.029,28,2.63,.12);
 for(let i=-12;i<=12;i++){
   for(let j=0;j<2;j++){
     b(['#cbbfad','#d4cab8','#c8beae','#d8cebd'][Math.floor(r()*4)],i*1.04,.823+j*1.122,.088,1.026,1.11,.063,.012);
   }
   b('#c4b6a5',i*1.04,.183,.054,1.024,.16,.129,.014);
   if(i%4!==0)b('#ecbf4c',i*1.04,.096,.079,1.015,.027,.055);
   if(i%3===0)b('#e8d9b2',i*1.17,-2.85,.006,1.97,.11,.006);
 }
 for(let i=0;i<3500;i++){
   let x=(r()-.5)*15,y=r()*5-4;
   if(y>.105)continue;
   b(i%2?'#8b9394':'#626d74',x,y,.004,.007+r()*.019,.012,.003);
 }
 for(let n=0;n<25;n++){
   let x=(r()-.5)*17;
   for(let j=0;j<4;j++){
     let dx=(r()-.5)*.54;
     post('#5b6669',[x,-j*.5,.005],[x+dx,-(j+1)*.5,.005],.006,.004,4);x+=dx;
   }
 }
 function plant(x,y,z,s,flowers=true){
   post('#a25435',[x,y,z],[x,y,z+.34*s],.12*s,.201*s);
   post('#d17d53',[x,y,z+.312*s],[x,y,z+.379*s],.215*s,.212*s);
   post('#654530',[x,y,z+.37*s],[x,y,z+.388*s],.189*s,.189*s);
   for(let i=0;i<18;i++){
     let a=i*2.4,X=x+cos(a)*s*r()*.21,Y=y+sin(a)*s*r()*.18,Z=z+(.41+r()*.19)*s;
     sphere(['#5e935a','#8baf52','#366a52'][i%3],X,Y,Z,.053*s,.041*s,.152*s,6).rotation.set(.93*cos(a),.86*sin(a),0);
     if(flowers&&i%3===0){
      for(let j=0;j<5;j++)sphere(i%2?'#ffac31':'#e46348',X+.038*s*cos(j*1.257),Y+.038*s*sin(j*1.257),Z+.109*s,.033*s,.034*s,.022*s,6);
      sphere('#ffe2a2',X,Y,Z+.13*s,.024*s,.024*s,.025*s,6);
     }
   }
 }
 function facade(x,palette,detail){
  const [paint,shade,door,trim]=palette;
  b(paint,x,5.7,2.7,5.8,3.4,5.4);
  for(let i=0;i<39;i++)b(i%2?shade:paint,x,3.983,.38+i*.136,5.79,.066,.131).rotation.x=-.094;
  for(let side of [-1,1])b(chalk,x+side*2.837,3.956,2.71,.144,.153,5.4);
  b('#a29382',x,3.919,.255,5.83,.21,.308);
  for(let row=0;row<2;row++)for(let j=0;j<19;j++)b(j%4?clay:'#b76a43',x-2.72+(j+row*.5)*.292,3.804,.208+row*.127,.28,.045,.118);
  // Recesses around sash windows, a glazed front door, and a small covered porch.
  function windowAt(X,Z){
   b(shade,X,3.89,Z,1.37,.18,1.84);
   b(chalk,X,3.83,Z,1.269,.196,1.72);
   b(glass,X,3.703,Z,1.083,.092,1.54);
   b('#86a2a7',X,3.647,Z+.38,1.058,.025,.72);
   for(let i of [-1,1]){
     b('#e6d4b2',X+i*.391,3.633,Z,.219,.022,1.51);
     b(trim,X+i*.787,3.778,Z,.261,.107,1.64);
     if(detail)for(let j=0;j<15;j++)b(iron,X+i*.787,3.722,Z-.719+j*.101,.224,.044,.047).rotation.x=.351;
   }
   for(let j of [-1,0,1])b(chalk,X,3.596,Z+j*.39,1.12,.055,j===0?.081:.031);
   for(let j of [-1,1])b(chalk,X+j*.181,3.597,Z,.033,.049,1.63);
   for(let j of [-1,1])b(chalk,X,3.691,Z+j*.881,1.423,.372,.109,.013);
   b(trim,X,3.54,Z-.974,1.213,.341,.234,.026);
   if(detail)for(let j=0;j<22;j++){
    let X1=X-.53+r()*1.055,Y=3.45+r()*.164;
    sphere(j%2?'#397858':'#729240',X1,Y,Z-.817+r()*.13,.075,.096,.098,7);
    if(j%2===0)sphere(j%4?'#ff7448':'#f4d28c',X1,Y,Z-.687+r()*.11,.049,.051,.064,7)
   }
  }
  for(let i of [-1,1]){windowAt(x+i*1.79,1.81);windowAt(x+i*1.76,4.41)}
  b(chalk,x,3.777,1.616,1.47,.368,2.49);
  b(door,x,3.565,1.593,1.228,.117,2.316);
  for(let i of [-1,1]){
   b(trim,x+i*.27,3.482,.978,.432,.053,.748,.019);
   b(door,x+i*.27,3.456,.978,.352,.043,.657,.012);
  }
  b(chalk,x,3.478,2.038,.918,.041,1.03);
  b('#51737b',x,3.442,2.038,.841,.041,.96);
  for(let i of [-1,1])b(chalk,x+i*.143,3.411,2.038,.031,.042,.975);
  b(chalk,x,3.417,2.037,.863,.047,.037);
  sphere('#dda849',x+.469,3.38,1.468,.052);
  b('#8e522e',x,3.404,1.436,.31,.032,.044);
  b(slate,x,3.074,2.882,2.52,1.854,.136,.021);
  b(chalk,x,2.185,2.76,2.465,.142,.159);
  for(let i=0;i<3;i++){
    b('#a68e73',x,2.13+i*.295,.181+.068*i,1.671,1.52,.134+i*.134);
    b('#e2cfaa',x,2.13+i*.295,.249+.135*i,1.745,1.556,.064,.018);
  }
  for(let j=0;j<7;j++)b('#c4ac8c',x,2.019+j*.217,.568,2.159,.206,.074);
  for(let s of [-1,1]){
   b(chalk,x+s*1.032,2.334,1.569,.147,.167,2.34,.011);
   for(let z of [.626,2.635])b(chalk,x+s*1.032,2.334,z,.23,.24,.152,.012);
   for(let i=0;i<7;i++)b(chalk,x+s*1.006,2.37+i*.213,.966,.053,.057,.84,.005);
   b(chalk,x+s*1.006,2.94,1.392,.129,1.455,.082,.012);
   b(iron,x+s*.859,3.45,2.146,.061,.231,.106);
   b('#ffcc6b',x+s*.859,3.343,2.121,.136,.144,.251,.013);
   for(let z of [2.003,2.253])b(iron,x+s*.859,3.343,z,.178,.164,.052);
   if(detail)plant(x+s*1.271,2.491,.141,.84);
  }
  if(detail){
   for(let side of [-1,1]){
    for(let i=0;i<13;i++){
     let X=x+side*(1.67+i*.089);
     b(chalk,X,2.34,.482,.066,.078,.751,.012);
     post(chalk,[X,2.34,.852],[X,2.34,.917],.046,.002,4)
    }
    for(let z of [.369,.715])b(chalk,x+side*2.212,2.378,z,1.26,.064,.055);
    for(let i=0;i<12;i++){
      const rr=.16+r()*.21;
      sphere(i%2?'#598459':'#87a14f',x+side*(1.525+r()*1.116),2.821+r()*.41,.486+r()*.22,rr,rr,rr,8);
    }
   }
  }
 }
 const colors=[['#ac6851','#b36d53','#854735','#31656b'],['#70a198','#79aa9f','#ad4626','#22565c'],['#e4b264','#e7b868','#185b69','#39716f'],['#80a4b1','#8badb4','#aa4b32','#385c6e']];
 // Keep four palettes for the center house without rebuilding the geometry.
 const houseParts=[],painted=[];
 for(let i=-2;i<=2;i++){
   const before=fixed.children.length;
   facade(.49+5.84*i,colors[i+1<0?3:i+1],Math.abs(i)<2);
   if(i===0)houseParts.push(...fixed.children.slice(before));
 }
 const house=part(scene);
 for(const obj of houseParts)house.add(obj);
 const surface=batchPart(house).geometry.attributes.color;
 const paints=[1,2,0,3].map(i=>colors[i].map(c=>new T.Color(c)));
 const tone=new T.Color();
 for(let j=0;j<surface.count;j++){
   tone.fromBufferAttribute(surface,j);
   const index=paints[0].findIndex(c=>Math.abs(c.r-tone.r)+Math.abs(c.g-tone.g)+Math.abs(c.b-tone.b)<1e-5);
   if(index>=0)painted.push([j,index]);
 }
 function repaint(index){
   for(const [j,k] of painted){
     const tint=paints[index][k];surface.setXYZ(j,tint.r,tint.g,tint.b)
   }
   surface.needsUpdate=true;
 }
 function tree(x,y,s){
   const trunk='#74553b';
   post(trunk,[x,y,.12],[x-.17,y,2.28*s],.184*s,.101*s,11);
   for(let i=0;i<7;i++){
     let a=i*2.36,X=x+cos(a)*(.55+r()*.61)*s,Y=y+sin(a)*(.49+r()*.54)*s,Z=(2.94+r()*.858)*s;
     post(trunk,[x-.114,y,1.47*s],[X,Y,Z],.106*s,.041*s,8);
     sphere(['#57915e','#66934f','#76a452'][i%3],X,Y,Z,.81*s,.793*s,.714*s,9);
     for(let j=0;j<35;j++){
       const phi=r()*6.28,R=.67+r()*.35,z=r()*1.6-.8;
       let leaf=sphere(['#91ae4d','#639056','#7f9c3a','#a2b855','#5c8c53'][j%5],X+R*cos(phi)*s,Y+R*sin(phi)*s,Z+z*s,.24*s,.17*s,.13*s,6);
       leaf.rotation.set(z,phi,phi)
     }
   }
 }
 tree(-3.54,.802,1.12);tree(4.16,1.298,1.08);tree(8.25,.694,1.13);tree(-8.14,.87,1.16);
 for(let j=0;j<52;j++){
   let x=r()*12-6,y=r()*3.4-1.9;
   sphere(j%2?'#b79b45':'#b26835',x,y,y<.105?.014:.139,.05,.021,.009,6).rotation.z=r()*PI;
 }
 // Enamel street sign and painted depth staff, both stylized props.
 const poleX=-2.48;
 post(iron,[poleX,.526,.12],[poleX,.526,3.32],.058,.037);
 for(let z of [.149,.515,2.58,2.724,3.21])post(iron,[poleX,.526,z],[poleX,.526,z+.082],.099,.082);
 post(iron,[poleX,.526,.13],[poleX,.526,.54],.121,.084);
 sphere('#fff4c5',poleX,.526,3.39,.189,.188,.26);
 post(iron,[poleX,.526,3.528],[poleX,.526,3.705],.228,.061);
 sphere(iron,poleX,.526,3.737,.041);
 b('#164d46',poleX+.446,.489,2.69,1.29,.051,.351,.018);
 const sign=sticker(scene,'BEACH 84 ST',poleX+.446,.461,2.692,1.275,.338,chalk,'#14604f');
 function hydrant(x,y){
   post('#bd3b1c',[x,y,.15],[x,y,.878],.163,.134,20);
   for(let z of [.15,.24,.73,.84])post('#e35025',[x,y,z],[x,y,z+.054],.199,.191,20);
   sphere('#e35628',x,y,.882,.149,.149,.136);
   post('#f1d6a3',[x,y,1.016],[x,y,1.081],.054,.054,6);
   for(let i=0;i<3;i++){
     let a=i*PI/2+PI;
     post('#cf431f',[x,y,.589],[x+.207*cos(a),y+.207*sin(a),.589],.094,.084);
     post('#493f34',[x+.21*cos(a),y+.21*sin(a),.589],[x+.244*cos(a),y+.244*sin(a),.589],.098,.087,8);
   }
   for(let i=0;i<8;i++)sphere('#f5bd71',x+.17*cos(i*PI/4),y+.17*sin(i*PI/4),.901,.013);
   tube(fixed,'#573c32',[[x,y-.221,.573],[x+.133,y-.224,.36],[x+.219,y-.071,.563]],.008);
 }
 hydrant(2.144,.389);
 for(let x of [-1.52,3.38]){
   b('#333c3a',x,-.146,.017,.749,.394,.021,.007);
   for(let j=0;j<11;j++)b('#626663',x-.324+j*.064,-.146,.033,.026,.394,.022);
 }
 for(let i=-2;i<=2;i++)if(i!==0)plant(i*2.938,1.671,.129,1.19);
 const staff=part(scene,2.796,.089,0);
 brick(staff,'#f9f1c9',0,0,.912,.121,.068,1.83,.007);
 for(let j=0;j<=18;j++)brick(staff,j%5?'#325159':'#c54525',-.012,-.037,.012+j*.1,.097,.012,.034);
 batchPart(staff);
 // A curbside brass scale with enamel numbers. Marks are 10 cm apart.
 for(let j=1;j<=3;j++){
   sticker(scene,String(j*50),2.891,.038,j*.5+.012,.126,.077,'#fff9dd','#b34322');
 }
 // Street-side correspondence box with an enamel flag and clasp.
 const mx=-1.34,my=1.16;
 post('#584e40',[mx,my,.128],[mx,my,1.092],.052,.052,8);
 b('#6c5847',mx,my,1.041,.19,.411,.056,.011);
 b('#33585c',mx,my,1.17,.31,.427,.246,.078);
 b('#497576',mx,my-.207,1.17,.304,.056,.24,.061);
 b('#e8b062',mx,my-.24,1.23,.085,.015,.032);
 b('#d7502d',mx+.167,my-.063,1.294,.02,.02,.24);
 b('#db482b',mx+.171,my-.015,1.399,.02,.112,.079);
 sphere('#ffdb8d',mx+.174,my-.061,1.172,.027);
 // Porch millwork, cable, hanging basket, chain and pipe elbows.
 for(let side of [-1,1]){
   let xx=.49+side*1.032;
   for(let z of [.637,.733,2.42,2.57])b('#dfd6bc',xx,2.334,z,.201,.196,.05,.008);
   post('#dfd4b7',[xx,2.28,2.23],[xx-.44*side,2.28,2.73],.039,.036,8);
   const px=.49+side*1.215;
   post('#526468',[px,2.21,2.772],[px,3.69,2.772],.057,.057,12);
   post('#637377',[px,3.69,2.772],[px,3.69,.279],.052);
   post('#526468',[px,3.69,.284],[px,3.39,.149],.051);
   b('#f8e6c6',xx,2.197,2.707,.2,.108,.06);
 }
 for(let j=0;j<16;j++){
   let x=-.632+j*.15;
   b(j%2?'#7a9d91':'#688e87',x,2.076,2.678,.143,.063,.135,.023);
 }
 for(let j=0;j<3;j++){
    let a=j*2.094;
    post('#755441',[1.749,2.188,2.807],[1.76+.173*cos(a),2.127+.154*sin(a),1.938],.009);
 }
 plant(1.76,2.127,1.623,.84);
 for(let j=0;j<13;j++){
   let a=j*2.4;
   for(let i=0;i<5;i++)sphere(i%2?'#6b9f56':'#3a7852',1.76+.18*cos(a),2.127+.2*sin(a),1.908-i*(.037+.013*sin(j)),.058,.055,.049,7);
 }
 for(let i=0;i<8;i++){
   let x=-.32+i*.231;
   b('#917856',x,1.598,.416,.148,.321,.012,.004);
 }
 let fixedMesh=batchPart(fixed);
 return {sign,staff,fixed:fixedMesh,house:house.children[0],repaint};
}
