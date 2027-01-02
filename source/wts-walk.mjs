import {cityMap} from './city.mjs';
export function buildWalkingDistrict(lots){
 const bounds=[-600,-550,600,550],edge=[[-600,-550],[600,-550],[600,550],[-600,550]];
 return cityMap({bounds,land:[[[edge]]],roads:[],water:[],paths:[],kerb:[],trees:[],
  lots:lots.map(([, , ,polygon])=>({geo:[polygon]}))},[],1);
}
