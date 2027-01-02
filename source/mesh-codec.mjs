// Each column of the water surface grid changes slowly in row order. Store
// byte deltas column by column, with two planes for the final distance field.
// Offsets are applied before taking deltas. No coordinates are rounded.
export function packPoints(rows){
 const planes=new Uint8Array(7*rows.length);
 const previous=new Uint8Array(7);
 rows.forEach((row,i)=>{
  if(row.length!==6)throw Error('Unexpected water point width');
  const values=[row[0]+155,row[1]+111,...row.slice(2)];
  for(const [j,n] of values.entries()){
   if(!Number.isSafeInteger(n)||n<0||n>(j===5?65535:255))throw Error('Water grid exceeds packed range');
  }
  values.push(values[5]>>>8);
  for(let j=0;j<7;j++){
   planes[j*rows.length+i]=values[j]-previous[j];
   previous[j]=values[j];
  }
 });
 return Buffer.from(planes).toString('base64');
}

export function unpackPoints(encoded){
 const planes=atob(encoded),count=planes.length/7;
 if(!Number.isInteger(count))throw Error('Invalid water grid');
 const v=new Uint8Array(7);
 return Array.from({length:count},(_,i)=>{
  for(let j=0;j<7;j++)v[j]+=planes.charCodeAt(j*count+i);
  return [v[0]-155,v[1]-111,v[2],v[3],v[4],v[5]+256*v[6]];
 });
}
